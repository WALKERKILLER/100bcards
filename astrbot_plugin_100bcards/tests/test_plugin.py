import asyncio
import json
import pathlib
import sys
import unittest
from unittest.mock import MagicMock

PLUGIN_DIR = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PLUGIN_DIR.parent))

try:
    import aiohttp  # noqa: F401
    HAS_AIOHTTP = True
except ImportError:
    HAS_AIOHTTP = False

try:
    from PIL import Image as _PILImage  # noqa: F401
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

from astrbot_plugin_100bcards.card_renderer import (  # noqa: E402
    RenderedImageError,
    build_draw_template_context,
    build_portrait_svg,
    build_radar_svg,
    crop_rendered_image,
    render_draw_html,
    stack_drawn_cards,
)


def sample_card(cid: int, name: str, tier: int, score: int, px: bool = False) -> dict:
    avatar = {
        "mode": "qq" if px else "custom",
        "scene": "sakura" if px else "modern",
        "sky": 3 if px else 0,
        "skin": "#ffe0c4",
        "hair": "#3d528c",
        "cloth": "#272053",
        "glasses": True,
        "hat": "cap",
    }
    if px:
        avatar["pxGrid"] = ["#f3cf7a" if (i % 7 == 0) else "#272053" for i in range(676)]
    return {
        "id": cid,
        "groupUid": cid - 900_000_000_000,
        "isGroup": True,
        "name": name,
        "role": "摸鱼专员",
        "wish": "希望明天早点下班",
        "birthday": "05月18日",
        "mbti": "INTP",
        "score": score,
        "tier": tier,
        "age": 240,
        "attributes": [
            {"name": "体质", "score": 66, "tier": 0},
            {"name": "智力", "score": 94, "tier": 2},
            {"name": "幸福", "score": 78, "tier": 1},
            {"name": "名气", "score": 82, "tier": 1},
            {"name": "相貌", "score": 71, "tier": 0},
            {"name": "运气", "score": 103, "tier": 3},
        ],
        "avatar": avatar,
    }


class TestAstrBotPlugin(unittest.TestCase):
    def test_conf_schema_and_metadata(self) -> None:
        schema = json.loads((PLUGIN_DIR / "_conf_schema.json").read_text("utf-8"))
        for key in ("base_url", "admin_token", "invite_permission", "daily_draw_limit"):
            self.assertIn(key, schema)
        self.assertEqual(schema["invite_permission"]["options"], ["admin", "all"])
        self.assertEqual(schema["daily_draw_limit"]["default"], 3)
        meta = (PLUGIN_DIR / "metadata.yaml").read_text("utf-8")
        self.assertIn("name: astrbot_plugin_100bcards", meta)

    def test_stack_drawn_cards_collapses_dupes_and_sorts_by_rarity(self) -> None:
        c1 = sample_card(900_000_000_001, "张三", tier=1, score=104)
        c2 = sample_card(900_000_000_002, "李四", tier=3, score=148, px=True)
        items = [
            {"card": c1, "isNew": True, "tagsResolved": [{"name": "电子夜猫子", "tier": 1}]},
            {"card": c2, "isNew": False, "tagsResolved": [{"name": "死线战神", "tier": 3}]},
            {"card": c1, "isNew": False, "tagsResolved": [{"name": "电子夜猫子", "tier": 1}]},
        ]
        stacked = stack_drawn_cards(items)
        self.assertEqual(len(stacked), 2)
        # Highest rarity first
        self.assertEqual(stacked[0]["card"]["name"], "李四")
        self.assertEqual(stacked[0]["stackCount"], 1)
        self.assertEqual(stacked[1]["card"]["name"], "张三")
        self.assertEqual(stacked[1]["stackCount"], 2)
        self.assertTrue(stacked[1]["isNew"])

    def test_portrait_and_radar_svg_generation(self) -> None:
        px_svg = build_portrait_svg(sample_card(900_000_000_002, "李四", tier=3, score=148, px=True))
        self.assertIn("<svg", px_svg)
        self.assertIn("#f3cf7a", px_svg)
        self.assertIn("NO.900000000002", px_svg)

        custom_svg = build_portrait_svg(sample_card(900_000_000_001, "张三", tier=1, score=104, px=False))
        self.assertIn("#ffe0c4", custom_svg)

        radar_svg = build_radar_svg(sample_card(900_000_000_001, "张三", 1, 104)["attributes"])
        self.assertIn("<polygon", radar_svg)
        self.assertIn("体质", radar_svg)
        self.assertIn("运气", radar_svg)

    def test_draw_context_layout_and_template(self) -> None:
        c1 = sample_card(900_000_000_001, "张三", tier=1, score=104)
        c2 = sample_card(900_000_000_002, "李四", tier=3, score=148, px=True)
        res = {
            "username": "walkerkiller",
            "remaining": 0,
            "dailyLimit": 3,
            "poolSize": 5,
            "drawn": [
                {"card": c1, "isNew": True, "tagsResolved": [{"name": "电子夜猫子", "tier": 1}]},
                {"card": c1, "isNew": False, "tagsResolved": [{"name": "电子夜猫子", "tier": 1}]},
                {"card": c2, "isNew": True, "tagsResolved": [{"name": "死线战神", "tier": 3}]},
            ],
        }
        ctx = build_draw_template_context(res, sender_name="测试群友")
        self.assertEqual(ctx["total_pulls"], 3)
        self.assertEqual(ctx["unique_count"], 2)
        self.assertEqual(ctx["new_count"], 2)
        self.assertTrue(ctx["has_dupes"])
        self.assertEqual(ctx["columns"], 2)
        rendered = render_draw_html(res, sender_name="测试群友")
        self.assertIn("stack-pill", rendered)
        self.assertIn("×2", rendered)
        self.assertIn("已实时同步至网页图鉴", rendered)
        self.assertIn("__render100bPortraits", rendered)
        self.assertIn("rarity-frame SSR", rendered)
        self.assertNotIn("{{", rendered)

        # Single card mode: pure collector card without bulky header/footer
        single_res = {**res, "drawn": [res["drawn"][2]]}
        single_ctx = build_draw_template_context(single_res, sender_name="测试群友")
        self.assertTrue(single_ctx["single_mode"])
        self.assertEqual(single_ctx["columns"], 1)
        single_html = render_draw_html(single_res, sender_name="测试群友")
        self.assertNotIn('<header class="board-head">', single_html)
        self.assertIn("twinkles", single_html)

        # Three unique cards: balanced 3-in-a-row grid (no orphan blank hole)
        c3 = sample_card(900_000_000_003, "王五", tier=4, score=176, px=True)
        three_res = {
            **res,
            "drawn": [
                {"card": c1, "isNew": False, "tagsResolved": []},
                {"card": c2, "isNew": True, "tagsResolved": []},
                {"card": c3, "isNew": True, "tagsResolved": []},
            ],
        }
        three_ctx = build_draw_template_context(three_res, sender_name="测试群友")
        self.assertEqual(three_ctx["columns"], 3)
        three_html = render_draw_html(three_res, sender_name="测试群友")
        self.assertIn("ur-motes", three_html)

        # Zodiac mapping + custom SVG icon on rendered card, plus custom text fallback & optional blank
        self.assertIn("<dt>星座</dt>", single_html)
        self.assertIn("金牛座", single_html)
        self.assertIn("zodiac-val el-earth", single_html)
        self.assertIn('class="zodiac-svg"', single_html)

        custom_bday_card = {**sample_card(900_000_000_004, "神秘人", tier=0, score=80), "birthday": "保密"}
        custom_html = render_draw_html(
            {**res, "drawn": [{"card": custom_bday_card, "isNew": False, "tagsResolved": []}]},
            sender_name="测试群友",
        )
        self.assertIn("<dt>生日</dt><dd><strong>保密</strong></dd>", custom_html)

        blank_bday_card = {**sample_card(900_000_000_005, "无星人", tier=0, score=80), "birthday": ""}
        blank_html = render_draw_html(
            {**res, "drawn": [{"card": blank_bday_card, "isNew": False, "tagsResolved": []}]},
            sender_name="测试群友",
        )
        self.assertNotIn("<dt>星座</dt>", blank_html)
        self.assertNotIn("<dt>生日</dt>", blank_html)
        self.assertIn("life group-life single", blank_html)

    @unittest.skipUnless(HAS_AIOHTTP, "aiohttp not installed in local python")
    def test_api_config_normalization_and_same_host_redirect_preserves_auth(self) -> None:
        from astrbot_plugin_100bcards.api_client import CardsApiClient, CardsApiConfig

        cfg = CardsApiConfig(base_url="\ufeff 100.ryusel.com/api/ ", admin_token="\ufeff Bearer 100b_adm_secret ")
        self.assertEqual(cfg.normalized_base_url, "https://100.ryusel.com")
        self.assertEqual(cfg.normalized_admin_token, "100b_adm_secret")
        self.assertTrue(cfg.is_configured)

        # Simulate http://100.ryusel.com -> 301 -> https://100.ryusel.com keeping POST + Authorization
        calls: list[tuple[str, str, dict, dict | None, bool]] = []

        class FakeResp:
            def __init__(self, status: int, headers: dict[str, str], body: dict):
                self.status = status
                self.headers = headers
                self._body = body

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def json(self, content_type=None):
                return self._body

            async def text(self):
                return json.dumps(self._body)

        class FakeSession:
            closed = False

            def request(self, method, url, json=None, headers=None, timeout=None, allow_redirects=True):
                calls.append((method, url, dict(headers or {}), json, allow_redirects))
                if len(calls) == 1:
                    return FakeResp(301, {"Location": "https://100.ryusel.com/api/admin/invitations"}, {})
                return FakeResp(200, {}, {"codes": ["INV-1234"], "expiresAt": 0})

            async def close(self):
                self.closed = True

        async def run():
            client = CardsApiClient()
            client._session = FakeSession()  # type: ignore[assignment]
            http_cfg = CardsApiConfig(base_url="http://100.ryusel.com", admin_token="100b_adm_tok")
            res = await client.create_invitations(http_cfg, count=1, expires_in_days=7)
            self.assertEqual(res["codes"], ["INV-1234"])
            self.assertEqual(len(calls), 2)
            self.assertEqual(calls[0][0], "POST")
            self.assertEqual(calls[0][1], "http://100.ryusel.com/api/admin/invitations")
            self.assertFalse(calls[0][4])
            self.assertEqual(calls[1][0], "POST")
            self.assertEqual(calls[1][1], "https://100.ryusel.com/api/admin/invitations")
            self.assertEqual(calls[1][2].get("Authorization"), "Bearer 100b_adm_tok")
            self.assertEqual(calls[1][3], {"count": 1, "expiresInDays": 7})

        asyncio.run(run())

    @unittest.skipUnless(HAS_PIL, "Pillow not installed in local python")
    def test_crop_rendered_image_removes_chroma_margins(self) -> None:
        import tempfile
        from PIL import Image

        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
            tmp_path = pathlib.Path(tf.name)
        try:
            # 1040x900 magenta canvas with a 420x740 warm-paper card stage on the left
            img = Image.new("RGB", (1040, 900), (255, 0, 255))
            stage = Image.new("RGB", (420, 740), (245, 244, 240))
            img.paste(stage, (0, 0))
            img.save(tmp_path, format="PNG")

            crop_rendered_image(str(tmp_path))
            with Image.open(tmp_path) as out:
                # 1px safety shave on right/bottom chroma edges -> 419x739
                self.assertEqual(out.size, (419, 739))
                self.assertEqual(out.getpixel((out.width - 1, out.height - 1)), (245, 244, 240))
        finally:
            tmp_path.unlink(missing_ok=True)

    def test_crop_rendered_image_rejects_no_available_server_payload(self) -> None:
        import tempfile

        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
            tf.write(b"no available server\n")
            tmp_path = pathlib.Path(tf.name)
        try:
            with self.assertRaises(RenderedImageError) as ctx:
                crop_rendered_image(str(tmp_path))
            self.assertIn("no available server", str(ctx.exception))
            self.assertFalse(tmp_path.exists())
        finally:
            tmp_path.unlink(missing_ok=True)

    @unittest.skipUnless(HAS_PIL, "Pillow not installed in local python")
    def test_crop_rendered_image_normalizes_jpg_extension_to_png(self) -> None:
        import tempfile
        from PIL import Image

        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
            jpg_path = pathlib.Path(tf.name)
        png_path = jpg_path.with_suffix(".png")
        try:
            img = Image.new("RGB", (200, 200), (245, 244, 240))
            img.save(jpg_path, format="PNG")
            out_path = pathlib.Path(crop_rendered_image(str(jpg_path)))
            self.assertEqual(out_path, png_path)
            self.assertTrue(png_path.exists())
            self.assertFalse(jpg_path.exists())
        finally:
            jpg_path.unlink(missing_ok=True)
            png_path.unlink(missing_ok=True)

    @unittest.skipUnless(HAS_PIL and HAS_AIOHTTP, "Pillow and aiohttp required for draw_command flow tests")
    def test_draw_command_retries_corrupt_t2i_falls_back_on_send_error_and_blocks_concurrent(self) -> None:
        import importlib
        import tempfile
        import types
        from PIL import Image

        # Stub minimal AstrBot runtime modules so main.py can be unit-tested offline
        saved_modules = {k: sys.modules.get(k) for k in list(sys.modules) if k == "astrbot" or k.startswith("astrbot.")}
        try:
            astrbot_mod = types.ModuleType("astrbot")
            api_mod = types.ModuleType("astrbot.api")
            event_mod = types.ModuleType("astrbot.api.event")
            comp_mod = types.ModuleType("astrbot.api.message_components")
            star_mod = types.ModuleType("astrbot.api.star")
            util_mod = types.ModuleType("astrbot.api.util")

            class DummyLogger:
                def warning(self, *a, **k): pass
                def exception(self, *a, **k): pass
                def info(self, *a, **k): pass

            class DummyFilter:
                @staticmethod
                def command(*a, **k):
                    return lambda fn: fn

            class DummyComp:
                class At:
                    def __init__(self, qq): self.qq = qq
                class Plain:
                    def __init__(self, text): self.text = text
                class Image:
                    def __init__(self, src): self.src = src
                    @classmethod
                    def fromFileSystem(cls, p): return cls(p)
                    @classmethod
                    def fromURL(cls, u): return cls(u)

            class DummyStar:
                def __init__(self, context): self.context = context

            api_mod.AstrBotConfig = dict
            api_mod.logger = DummyLogger()
            event_mod.AstrMessageEvent = object
            event_mod.filter = DummyFilter
            comp_mod.At = DummyComp.At
            comp_mod.Plain = DummyComp.Plain
            comp_mod.Image = DummyComp.Image
            star_mod.Context = object
            star_mod.Star = DummyStar
            star_mod.register = lambda *a, **k: (lambda cls: cls)
            util_mod.SessionController = object
            util_mod.SessionFilter = object
            util_mod.session_waiter = lambda **k: (lambda fn: fn)

            sys.modules["astrbot"] = astrbot_mod
            sys.modules["astrbot.api"] = api_mod
            sys.modules["astrbot.api.event"] = event_mod
            sys.modules["astrbot.api.message_components"] = comp_mod
            sys.modules["astrbot.api.star"] = star_mod
            sys.modules["astrbot.api.util"] = util_mod
            sys.modules.pop("astrbot_plugin_100bcards.main", None)

            main_mod = importlib.import_module("astrbot_plugin_100bcards.main")
            main_mod.RENDER_RETRY_DELAYS = (0.0, 0.0)
            main_mod.IMAGE_SEND_RETRY_DELAY = 0.0

            plugin = main_mod.HundredBillionCardsPlugin(
                context=MagicMock(),
                config={"base_url": "https://100.ryusel.com", "admin_token": "tok", "daily_draw_limit": 3},
            )

            sample_result = {
                "status": "ok",
                "username": "tester",
                "remaining": 2,
                "dailyLimit": 3,
                "poolSize": 5,
                "drawn": [{"card": sample_card(900_000_000_001, "张三", tier=2, score=135), "isNew": True, "tagsResolved": []}],
            }

            class FakeEvent:
                def __init__(self, qq: str, msg: str = "/抽卡", fail_image: bool = False):
                    self.qq = qq
                    self.message_str = msg
                    self.fail_image = fail_image
                    self.sent: list = []
                    self.stopped = False

                def get_sender_id(self): return self.qq
                def get_sender_name(self): return "测试群友"
                def get_group_id(self): return "123456"
                def plain_result(self, text): return [DummyComp.Plain(text)]
                def chain_result(self, chain): return list(chain)
                def stop_event(self): self.stopped = True

                async def send(self, payload):
                    if self.fail_image and any(isinstance(x, DummyComp.Image) for x in payload):
                        raise RuntimeError("rich media transfer failed")
                    self.sent.append(payload)

            async def run_scenarios():
                created_files: list[pathlib.Path] = []
                try:
                    # Scenario 1: First 2 html_render calls return 20-byte "no available server", 3rd returns valid PNG
                    render_calls = 0
                    async def flaky_render(*a, **k):
                        nonlocal render_calls
                        render_calls += 1
                        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
                            p = pathlib.Path(tf.name)
                        created_files.extend([p, p.with_suffix(".png")])
                        if render_calls < 3:
                            p.write_bytes(b"no available server\n")
                        else:
                            Image.new("RGB", (300, 400), (245, 244, 240)).save(p, format="PNG")
                        return str(p)

                    api_calls = 0
                    async def fake_draw(*a, **k):
                        nonlocal api_calls
                        api_calls += 1
                        return sample_result

                    plugin.html_render = flaky_render
                    plugin.api.draw_group_cards = fake_draw

                    ev1 = FakeEvent("2289160786")
                    await plugin.draw_command(ev1)
                    self.assertEqual(render_calls, 3)
                    self.assertEqual(api_calls, 1)
                    self.assertTrue(ev1.stopped)
                    self.assertEqual(len(ev1.sent), 1)
                    img_comps = [x for x in ev1.sent[0] if isinstance(x, DummyComp.Image)]
                    self.assertEqual(len(img_comps), 1)
                    self.assertTrue(img_comps[0].src.endswith(".png"))

                    # Scenario 2: NapCat rejects image send -> plugin falls back to text report with card details
                    render_calls = 2  # next call succeeds on first render
                    ev2 = FakeEvent("2215996292", fail_image=True)
                    await plugin.draw_command(ev2)
                    self.assertTrue(ev2.stopped)
                    self.assertEqual(len(ev2.sent), 1)
                    plain_text = "".join(x.text for x in ev2.sent[0] if isinstance(x, DummyComp.Plain))
                    self.assertIn("张三", plain_text)
                    self.assertIn("SR", plain_text)
                    self.assertIn("文字战报", plain_text)

                    # Scenario 3: Per-QQ in-flight lock blocks concurrent /抽卡 without double-calling backend
                    gate = asyncio.Event()
                    started = asyncio.Event()
                    api_calls = 0
                    async def slow_draw(*a, **k):
                        nonlocal api_calls
                        api_calls += 1
                        started.set()
                        await gate.wait()
                        return sample_result

                    plugin.api.draw_group_cards = slow_draw
                    ev_a = FakeEvent("3427250991", "/抽卡 2")
                    ev_b = FakeEvent("3427250991", "/抽卡 2")
                    task_a = asyncio.create_task(plugin.draw_command(ev_a))
                    await started.wait()
                    await plugin.draw_command(ev_b)
                    self.assertEqual(api_calls, 1)
                    self.assertEqual(len(ev_b.sent), 1)
                    busy_text = "".join(x.text for x in ev_b.sent[0] if isinstance(x, DummyComp.Plain))
                    self.assertIn("出图结算中", busy_text)
                    gate.set()
                    await task_a
                    self.assertEqual(len(ev_a.sent), 1)
                finally:
                    for p in created_files:
                        p.unlink(missing_ok=True)
                    await plugin.terminate()

            asyncio.run(run_scenarios())
        finally:
            for k in list(sys.modules):
                if k == "astrbot" or k.startswith("astrbot."):
                    sys.modules.pop(k, None)
            for k, v in saved_modules.items():
                if v is not None:
                    sys.modules[k] = v
            sys.modules.pop("astrbot_plugin_100bcards.main", None)


if __name__ == "__main__":
    unittest.main()
