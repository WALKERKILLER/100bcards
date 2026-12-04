from __future__ import annotations

import asyncio
import datetime as dt
import re
from typing import Any

from astrbot.api import AstrBotConfig, logger
from astrbot.api.event import AstrMessageEvent, filter
import astrbot.api.message_components as Comp
from astrbot.api.star import Context, Star, register

try:
    from astrbot.api.util import SessionController, SessionFilter, session_waiter
except ImportError:
    from astrbot.core.utils.session_waiter import SessionController, SessionFilter, session_waiter

from .api_client import CardsApiClient, CardsApiConfig, CardsApiError
from .card_renderer import (
    RenderedImageError,
    build_draw_template_context,
    crop_rendered_image,
    recommended_scale_level,
    render_draw_html,
)

ACCOUNT_RE = re.compile(r"^[A-Za-z0-9_]{3,32}$")
QQ_RE = re.compile(r"^[1-9][0-9]{4,11}$")
CANCEL_WORDS = {"取消", "退出", "算了", "cancel", "quit", "exit"}
ALL_WORDS = {"全部", "全抽", "梭哈", "all"}
# Prevents AstrBot v4.29+ from injecting 1.2 MB Shiki JS and avoids Jinja parsing user card text
SAFE_HTML_WRAPPER = "<!-- astrbot-t2i-shiki-runtime -->{{ html | safe }}"
RENDER_MAX_ATTEMPTS = 3
RENDER_RETRY_DELAYS = (0.6, 1.4)
IMAGE_SEND_MAX_ATTEMPTS = 2
IMAGE_SEND_RETRY_DELAY = 0.6


def _clean_code_token(raw: str) -> str:
    return raw.strip().strip("`\"'「」【】[]<> \u200b\ufeff")


class SenderScopedSessionFilter(SessionFilter):
    """Strictly isolates multi-turn sessions by (chat_origin, sender_qq) to prevent group chat cross-talk."""

    def filter(self, event: AstrMessageEvent) -> str:
        origin = str(getattr(event, "unified_msg_origin", "") or event.get_group_id() or "private")
        sender = str(event.get_sender_id() or "").strip()
        return f"100bcards:bind:{origin}:{sender}"


@register(
    "astrbot_plugin_100bcards",
    "WALKERKILLER",
    "1000亿分之一群友限定抽卡、QQ 凭证绑定与邀请码插件",
    "1.0.3",
    "https://github.com/WALKERKILLER/100bcards",
)
class HundredBillionCardsPlugin(Star):
    def __init__(self, context: Context, config: AstrBotConfig) -> None:
        super().__init__(context)
        self.config = config
        self.api = CardsApiClient()
        self._active_bind_tasks: dict[str, asyncio.Task[Any]] = {}
        self._active_draws: set[str] = set()

    async def terminate(self) -> None:
        tasks = list(self._active_bind_tasks.values())
        self._active_bind_tasks.clear()
        for task in tasks:
            if not task.done():
                task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        await self.api.close()

    def _api_config(self) -> CardsApiConfig:
        return CardsApiConfig(
            base_url=str(self.config.get("base_url") or ""),
            admin_token=str(self.config.get("admin_token") or ""),
            timeout_seconds=int(self.config.get("request_timeout_seconds") or 15),
        )

    def _daily_limit(self) -> int:
        raw = int(self.config.get("daily_draw_limit") or 3)
        return max(1, min(30, raw))

    def _bind_timeout(self) -> int:
        raw = int(self.config.get("bind_timeout_seconds") or 120)
        return max(30, min(300, raw))

    def _invite_days(self) -> int:
        raw = int(self.config.get("invite_expires_days") or 7)
        return max(1, min(30, raw))

    def _sender_qq(self, event: AstrMessageEvent) -> str | None:
        sender = str(event.get_sender_id() or "").strip()
        return sender if QQ_RE.fullmatch(sender) else None

    def _mention_prefix(self, event: AstrMessageEvent, qq: str | None) -> list[Any]:
        if qq and event.get_group_id():
            return [Comp.At(qq=qq), Comp.Plain(" ")]
        return []

    def _reply_text(self, event: AstrMessageEvent, text: str, qq: str | None = None):
        prefix = self._mention_prefix(event, qq)
        if not prefix:
            return event.plain_result(text)
        return event.chain_result([*prefix, Comp.Plain(text)])

    def _extract_args(self, event: AstrMessageEvent, command_name: str) -> list[str]:
        raw = (event.message_str or "").strip()
        parts = raw.split()
        while parts and parts[0].startswith("@"):
            parts = parts[1:]
        if parts and parts[0].lstrip("/!！").lower() == command_name.lower():
            return parts[1:]
        return parts[1:] if len(parts) > 1 else []

    def _site_hint(self, cfg: CardsApiConfig) -> str:
        url = cfg.normalized_base_url
        return f"\n网页入口：{url}" if url else ""

    @filter.command("群友卡帮助", alias={"抽卡帮助", "100b帮助"})
    async def help_command(self, event: AstrMessageEvent):
        cfg = self._api_config()
        daily = self._daily_limit()
        perm = "所有人可用" if str(self.config.get("invite_permission") or "admin") == "all" else "仅管理员可用"
        lines = [
            "✦ 1000亿分之一 · 群友卡指令",
            "• /绑定 — 绑定网页账号（同步 QQ 实时头像）",
            f"• /抽卡 [次数|全部] — 抽群友限定卡（每日免费 {daily} 次，同步至网页图鉴）",
            f"• /邀请码 [数量] — 生成注册邀请码（{perm}，默认 1 个）",
        ]
        if cfg.normalized_base_url:
            lines.append(f"• 网页版：{cfg.normalized_base_url}")
        yield event.plain_result("\n".join(lines))

    @filter.command("邀请码")
    async def invite_command(self, event: AstrMessageEvent):
        cfg = self._api_config()
        qq = self._sender_qq(event)
        perm = str(self.config.get("invite_permission") or "admin").strip().lower()
        if perm != "all" and not event.is_admin():
            yield self._reply_text(event, "邀请码目前仅限 Bot 管理员生成，请联系群管理获取～", qq)
            return

        if not cfg.is_configured:
            yield self._reply_text(event, "插件还没配置线上地址或管理凭证，请先在 AstrBot WebUI 中填写。", qq)
            return

        args = self._extract_args(event, "邀请码")
        count = 1
        if args:
            if not args[0].isdigit():
                yield self._reply_text(event, "用法：/邀请码 或 /邀请码 5（单次 1–20 个）。", qq)
                return
            count = int(args[0])
            if count < 1 or count > 20:
                yield self._reply_text(event, "单次最多生成 20 个邀请码，请输入 1–20 之间的数字。", qq)
                return

        try:
            data = await self.api.create_invitations(cfg, count=count, expires_in_days=self._invite_days())
        except CardsApiError as exc:
            yield self._reply_text(event, f"生成邀请码失败：{exc.message}", qq)
            return

        codes: list[str] = list(data.get("codes") or [])
        expires_at = int(data.get("expiresAt") or 0)
        exp_str = (
            dt.datetime.fromtimestamp(expires_at / 1000, tz=dt.timezone(dt.timedelta(hours=8))).strftime("%m-%d %H:%M")
            if expires_at
            else f"{self._invite_days()} 天内"
        )
        header = f"✦ 已生成 {len(codes)} 个注册邀请码（有效期至 {exp_str}）："
        body = "\n".join(codes)
        tail = f"\n前往网页「云存档 → 邀请码注册」即可使用{self._site_hint(cfg)}"
        yield self._reply_text(event, f"{header}\n{body}{tail}", qq)

    @filter.command("绑定")
    async def bind_command(self, event: AstrMessageEvent):
        cfg = self._api_config()
        qq = self._sender_qq(event)
        if not qq:
            await event.send(event.plain_result("当前消息无法识别为有效 QQ 号，请在 QQ 聊天中使用 /绑定。"))
            event.stop_event()
            return
        if not cfg.is_configured:
            await event.send(
                self._reply_text(event, "插件还没配置线上地址或管理凭证，请先联系管理员在 AstrBot WebUI 完成配置。", qq)
            )
            event.stop_event()
            return

        # Support quick one-line syntax: /绑定 <username> <code>
        args = self._extract_args(event, "绑定")
        if len(args) >= 2:
            username, code = args[0].strip(), _clean_code_token(args[1])
            if not ACCOUNT_RE.fullmatch(username):
                await event.send(
                    self._reply_text(event, "账号名格式不正确（需为 3–32 位字母、数字或下划线）。", qq)
                )
                event.stop_event()
                return
            try:
                res = await self.api.verify_qq_binding(cfg, username=username, code=code, qq=qq)
            except CardsApiError as exc:
                await event.send(self._reply_text(event, f"绑定失败：{exc.message}", qq))
                event.stop_event()
                return
            await event.send(
                self._reply_text(
                    event,
                    f"绑定成功！账号「{res.get('username', username)}」已与当前 QQ 关联，网页头像已实时更新。\n现在可以直接发 /抽卡 领取每日免费群友卡啦～",
                    qq,
                )
            )
            event.stop_event()
            return

        existing_note = ""
        try:
            existing = await self.api.lookup_qq_binding(cfg, qq)
            if existing:
                existing_note = f"\n（当前 QQ 已绑定账号「{existing['username']}」，继续验证可切换绑定）"
        except CardsApiError as exc:
            await event.send(self._reply_text(event, f"暂时无法发起绑定：{exc.message}", qq))
            event.stop_event()
            return

        timeout_sec = self._bind_timeout()
        state: dict[str, str | None] = {"step": "username", "username": None}
        if len(args) == 1:
            first_arg = args[0].strip()
            cleaned_first = _clean_code_token(first_arg)
            if ACCOUNT_RE.fullmatch(first_arg):
                state["step"] = "code"
                state["username"] = first_arg
                intro = (
                    f"已记录账号「{first_arg}」{existing_note}\n"
                    f"请直接发送网页「云存档 → QQ 绑定」生成的一次性凭证（如 QQ-XXXX-XXXX）。{self._site_hint(cfg)}\n"
                    "（发「取消」可退出，仅接收你本人的消息）"
                )
            elif cleaned_first.upper().startswith("QQ-"):
                intro = (
                    f"先告诉我你的【网页账号名】，再发凭证哦～\n"
                    f"也可以直接发：/绑定 账号名 {cleaned_first}{existing_note}\n"
                    "（发「取消」可退出）"
                )
            else:
                intro = (
                    f"账号名「{first_arg}」格式不正确（需为 3–32 位字母、数字或下划线）。\n"
                    f"请直接发送你的【网页账号名】{existing_note}\n"
                    "（发「取消」可退出）"
                )
        else:
            intro = (
                "开始绑定 1000亿分之一 网页账号：\n"
                "1. 在网页「云存档 → QQ 绑定」点击「生成绑定凭证」\n"
                "2. 请先直接发送你的【网页账号名】给我"
                f"{existing_note}{self._site_hint(cfg)}\n"
                "（发「取消」可随时退出，全程仅接收你本人的消息）"
            )

        expected_qq = qq

        @session_waiter(timeout=timeout_sec, record_history_chains=False)
        async def waiter(controller: SessionController, ev: AstrMessageEvent):
            # Defense in depth: verify sender QQ matches even inside the isolated session
            if str(ev.get_sender_id() or "").strip() != expected_qq:
                return

            text = (ev.message_str or "").strip()
            if not text:
                return
            if text.lower().lstrip("/!！") in CANCEL_WORDS:
                await ev.send(self._reply_text(ev, "已取消绑定，需要时再发 /绑定 即可。", expected_qq))
                controller.stop()
                return

            # Allow users who re-type "/绑定 <user> [code]" while already in session
            parts = text.split()
            if parts and parts[0].lstrip("/!！") == "绑定":
                parts = parts[1:]
                text = " ".join(parts).strip()
                if not text:
                    prompt = (
                        f"当前正在绑定账号「{state['username']}」，请直接发送一次性凭证（或发「取消」退出）。"
                        if state["step"] == "code" and state["username"]
                        else "当前已在绑定流程中，请直接发送你的【网页账号名】（或发「取消」退出）。"
                    )
                    await ev.send(self._reply_text(ev, prompt, expected_qq))
                    controller.keep(timeout=timeout_sec, reset_timeout=True)
                    return

            if state["step"] == "username":
                # Allow users to paste "username code" together at step 1
                if len(parts) >= 2 and ACCOUNT_RE.fullmatch(parts[0]):
                    state["username"] = parts[0]
                    code_candidate = _clean_code_token(parts[1])
                    try:
                        res = await self.api.verify_qq_binding(
                            cfg, username=parts[0], code=code_candidate, qq=expected_qq
                        )
                    except CardsApiError as exc:
                        state["step"] = "code"
                        await ev.send(
                            self._reply_text(
                                ev,
                                f"已记录账号「{parts[0]}」，但凭证校验未通过：{exc.message}\n请发送新生成的一次性绑定凭证（或发「取消」退出）。",
                                expected_qq,
                            )
                        )
                        controller.keep(timeout=timeout_sec, reset_timeout=True)
                        return
                    await ev.send(
                        self._reply_text(
                            ev,
                            f"绑定成功！账号「{res.get('username', parts[0])}」已与当前 QQ 关联，网页头像已实时更新。\n现在可以发 /抽卡 抽群友卡啦～",
                            expected_qq,
                        )
                    )
                    controller.stop()
                    return

                if not ACCOUNT_RE.fullmatch(text):
                    await ev.send(
                        self._reply_text(
                            ev,
                            "账号名需为 3–32 位字母、数字或下划线，请重新发送你的网页账号名（或发「取消」退出）。",
                            expected_qq,
                        )
                    )
                    controller.keep(timeout=timeout_sec, reset_timeout=True)
                    return

                state["username"] = text
                state["step"] = "code"
                await ev.send(
                    self._reply_text(
                        ev,
                        f"收到账号「{text}」！请发送网页「云存档 → QQ 绑定」中生成的一次性凭证（如 QQ-XXXX-XXXX）。",
                        expected_qq,
                    )
                )
                controller.keep(timeout=timeout_sec, reset_timeout=True)
                return

            # Step 2: verify one-time credential
            username = state["username"] or ""
            code_token = _clean_code_token(text)
            try:
                res = await self.api.verify_qq_binding(cfg, username=username, code=code_token, qq=expected_qq)
            except CardsApiError as exc:
                if exc.status == 409:
                    await ev.send(self._reply_text(ev, f"绑定未完成：{exc.message}", expected_qq))
                    controller.stop()
                    return
                await ev.send(
                    self._reply_text(
                        ev,
                        f"校验未通过：{exc.message}\n请重新发送有效凭证，或发「取消」退出。",
                        expected_qq,
                    )
                )
                controller.keep(timeout=timeout_sec, reset_timeout=True)
                return

            await ev.send(
                self._reply_text(
                    ev,
                    f"绑定成功！账号「{res.get('username', username)}」已与当前 QQ 关联，网页头像已实时更新。\n现在发 /抽卡 即可抽取每日免费群友卡～",
                    expected_qq,
                )
            )
            controller.stop()

        session_filter = SenderScopedSessionFilter()
        session_key = session_filter.filter(event)
        prev_task = self._active_bind_tasks.get(session_key)
        if prev_task and not prev_task.done():
            prev_task.cancel()

        # Register session_waiter BEFORE sending intro prompt so downstream result
        # decorators (such as auto-recall plugins) cannot stop the generator early.
        task = asyncio.create_task(waiter(event, session_filter=session_filter))
        self._active_bind_tasks[session_key] = task
        await asyncio.sleep(0)
        await event.send(self._reply_text(event, intro, qq))
        event.stop_event()

        try:
            await task
        except TimeoutError:
            await event.send(self._reply_text(event, "绑定超时已自动取消，准备好凭证后再发 /绑定 即可。", qq))
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.exception("100bcards bind session failed: %s", exc)
            await event.send(self._reply_text(event, "绑定流程出现异常，请稍后重试 /绑定。", qq))
        finally:
            if self._active_bind_tasks.get(session_key) is task:
                self._active_bind_tasks.pop(session_key, None)

    async def _render_draw_image_with_retry(
        self,
        result: dict[str, Any],
        sender_name: str,
    ) -> str:
        html_doc = render_draw_html(result, sender_name=sender_name)
        scale_level = recommended_scale_level(result)
        last_exc: Exception | None = None
        for attempt in range(1, RENDER_MAX_ATTEMPTS + 1):
            try:
                rendered = await self.html_render(
                    SAFE_HTML_WRAPPER,
                    {"html": html_doc},
                    return_url=False,
                    options={
                        "full_page": True,
                        "type": "png",
                        "device_scale_factor_level": scale_level,
                    },
                )
                if not isinstance(rendered, str) or not rendered.strip():
                    raise RenderedImageError("html_render returned empty path")
                if not rendered.startswith(("http://", "https://")):
                    rendered = await asyncio.to_thread(crop_rendered_image, rendered)
                return rendered
            except Exception as exc:
                last_exc = exc
                logger.warning(
                    "100bcards html_render attempt %d/%d failed: %s",
                    attempt,
                    RENDER_MAX_ATTEMPTS,
                    exc,
                )
                if attempt < RENDER_MAX_ATTEMPTS:
                    delay = RENDER_RETRY_DELAYS[min(attempt - 1, len(RENDER_RETRY_DELAYS) - 1)]
                    await asyncio.sleep(delay)
        assert last_exc is not None
        raise last_exc

    @staticmethod
    def _build_draw_fallback_text(caption: str, ctx: dict[str, Any], note: str = "") -> str:
        lines = [caption]
        for card_vm in ctx["cards"]:
            stack = f" ×{card_vm['stack_count']}" if card_vm["stack_count"] > 1 else ""
            new_tag = " [NEW]" if card_vm["is_new"] else ""
            lines.append(
                f"• [{card_vm['tier_key']}] {card_vm['name']}{stack}{new_tag}（评分 {card_vm['score']}）"
            )
        if note:
            lines.append(note)
        return "\n".join(lines)

    @filter.command("抽卡", alias={"群友抽卡", "抽群友"})
    async def draw_command(self, event: AstrMessageEvent):
        cfg = self._api_config()
        qq = self._sender_qq(event)
        if not qq:
            await event.send(event.plain_result("当前消息无法识别为有效 QQ 号，请在 QQ 聊天中使用 /抽卡。"))
            event.stop_event()
            return
        if not cfg.is_configured:
            await event.send(
                self._reply_text(event, "插件尚未配置线上地址或管理凭证，请先联系管理员在 AstrBot WebUI 中完成配置。", qq)
            )
            event.stop_event()
            return

        daily_limit = self._daily_limit()
        args = self._extract_args(event, "抽卡")
        draw_all = False
        count = 1
        if args:
            token = args[0].strip().lower()
            if token in ALL_WORDS:
                draw_all = True
                count = daily_limit
            elif token.isdigit():
                count = int(token)
                if count < 1:
                    await event.send(self._reply_text(event, "抽卡次数至少为 1 次哦，试试 /抽卡 或 /抽卡 3。", qq))
                    event.stop_event()
                    return
                if count > daily_limit:
                    await event.send(
                        self._reply_text(
                            event,
                            f"群内每天最多免费抽 {daily_limit} 次群友卡，发 /抽卡 全部 可一次把今日剩余次数抽完～",
                            qq,
                        )
                    )
                    event.stop_event()
                    return
            else:
                await event.send(
                    self._reply_text(
                        event,
                        f"用法：/抽卡（单抽）、/抽卡 {daily_limit}（连抽）或 /抽卡 全部。",
                        qq,
                    )
                )
                event.stop_event()
                return

        if qq in self._active_draws:
            await event.send(self._reply_text(event, "上一轮抽卡正在出图结算中，请稍等几秒再抽～", qq))
            event.stop_event()
            return

        self._active_draws.add(qq)
        try:
            try:
                result = await self.api.draw_group_cards(
                    cfg,
                    qq=qq,
                    count=count,
                    daily_limit=daily_limit,
                    draw_all=draw_all,
                )
            except CardsApiError as exc:
                if exc.status == 404:
                    await event.send(
                        self._reply_text(
                            event,
                            f"你还没绑定网页账号呢～先发 /绑定 关联账号，每天可免费抽 {daily_limit} 张群友卡并自动同步到网页图鉴！",
                            qq,
                        )
                    )
                    event.stop_event()
                    return
                await event.send(self._reply_text(event, f"抽卡暂时不可用：{exc.message}", qq))
                event.stop_event()
                return

            status = str(result.get("status") or "")
            remaining = int(result.get("remaining") or 0)
            limit_used = int(result.get("dailyLimit") or daily_limit)

            if status == "empty_pool":
                await event.send(
                    self._reply_text(
                        event,
                        f"群友限定池现在还是空的！快去网页版「我的群友卡」填份问卷，成为第一位入池的群友吧～{self._site_hint(cfg)}",
                        qq,
                    )
                )
                event.stop_event()
                return

            if status == "quota_exhausted":
                await event.send(
                    self._reply_text(
                        event,
                        f"今天免费的 {limit_used} 次群友抽卡已经用完啦，明天 0 点刷新；也可以去网页版开卡包继续抽～{self._site_hint(cfg)}",
                        qq,
                    )
                )
                event.stop_event()
                return

            if status == "quota_exceeded":
                await event.send(
                    self._reply_text(
                        event,
                        f"今天还剩 {remaining} 次免费机会（共 {limit_used} 次），不够一次抽 {count} 张哦～发 /抽卡 {remaining} 可以把剩下的全抽完！",
                        qq,
                    )
                )
                event.stop_event()
                return

            drawn = list(result.get("drawn") or [])
            if not drawn:
                await event.send(self._reply_text(event, "这次没有抽到卡片，请稍后再试。", qq))
                event.stop_event()
                return

            sender_name = str(event.get_sender_name() or result.get("username") or qq)
            ctx = build_draw_template_context(result, sender_name=sender_name)

            # Build concise, engaging text summary alongside the rendered image
            summary_parts = [f"{c['key']}×{c['count']}" for c in ctx["summary_chips"]]
            new_part = f"，新收录 {ctx['new_count']} 张" if ctx["new_count"] > 0 else ""
            dupe_part = "（重复卡已叠放）" if ctx["has_dupes"] else ""
            caption = (
                f"抽出 {ctx['total_pulls']} 张群友卡{dupe_part}：{' · '.join(summary_parts)}{new_part}\n"
                f"已同步至网页图鉴｜今日剩余 {remaining}/{limit_used} 次"
            )

            rendered: str | None = None
            try:
                rendered = await self._render_draw_image_with_retry(result, sender_name)
            except Exception as exc:
                logger.exception("100bcards html_render exhausted retries, falling back to text: %s", exc)

            if rendered is not None:
                image_comp = (
                    Comp.Image.fromURL(rendered)
                    if rendered.startswith(("http://", "https://"))
                    else Comp.Image.fromFileSystem(rendered)
                )
                chain = [*self._mention_prefix(event, qq), Comp.Plain(caption), image_comp]
                for send_attempt in range(1, IMAGE_SEND_MAX_ATTEMPTS + 1):
                    try:
                        await event.send(event.chain_result(chain))
                        event.stop_event()
                        return
                    except Exception as send_exc:
                        logger.warning(
                            "100bcards image send attempt %d/%d failed: %s",
                            send_attempt,
                            IMAGE_SEND_MAX_ATTEMPTS,
                            send_exc,
                        )
                        if send_attempt < IMAGE_SEND_MAX_ATTEMPTS:
                            await asyncio.sleep(IMAGE_SEND_RETRY_DELAY)

            fallback_text = self._build_draw_fallback_text(
                caption,
                ctx,
                note=f"（当前卡图渲染服务抖动，已改为文字战报，卡片已安全存入网页图鉴{self._site_hint(cfg)}）",
            )
            await event.send(self._reply_text(event, fallback_text, qq))
            event.stop_event()
        finally:
            self._active_draws.discard(qq)
