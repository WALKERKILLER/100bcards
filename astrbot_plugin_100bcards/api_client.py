from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import aiohttp


class CardsApiError(Exception):
    """Structured HTTP/API failure from the 100bcards backend."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass(slots=True)
class CardsApiConfig:
    base_url: str
    admin_token: str
    timeout_seconds: int = 15

    @property
    def normalized_base_url(self) -> str:
        return self.base_url.strip().rstrip("/")

    @property
    def is_configured(self) -> bool:
        return bool(self.normalized_base_url and self.admin_token.strip())


class CardsApiClient:
    """Async HTTP client using a persistent aiohttp session with connection pooling."""

    def __init__(self) -> None:
        self._session: aiohttp.ClientSession | None = None

    async def _ensure_session(self) -> aiohttp.ClientSession:
        if self._session is None or self._session.closed:
            connector = aiohttp.TCPConnector(limit=16, ttl_dns_cache=300)
            self._session = aiohttp.ClientSession(connector=connector)
        return self._session

    async def close(self) -> None:
        if self._session is not None and not self._session.closed:
            await self._session.close()
        self._session = None

    async def _request(
        self,
        cfg: CardsApiConfig,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if not cfg.is_configured:
            raise CardsApiError(0, "插件尚未配置线上地址或管理员 API 凭证，请先在 AstrBot WebUI 中填写。")

        url = f"{cfg.normalized_base_url}{path}"
        headers = {
            "Authorization": f"Bearer {cfg.admin_token.strip()}",
            "Accept": "application/json",
        }
        if payload is not None:
            headers["Content-Type"] = "application/json"

        session = await self._ensure_session()
        timeout = aiohttp.ClientTimeout(total=max(3, int(cfg.timeout_seconds or 15)))
        try:
            async with session.request(
                method,
                url,
                json=payload,
                headers=headers,
                timeout=timeout,
            ) as resp:
                try:
                    data = await resp.json(content_type=None)
                except Exception:
                    text = await resp.text()
                    data = {"error": text.strip()[:160] or f"HTTP {resp.status}"}
                if resp.status >= 400:
                    msg = data.get("error") if isinstance(data, dict) else None
                    raise CardsApiError(resp.status, str(msg or f"请求失败（HTTP {resp.status}）"))
                return data if isinstance(data, dict) else {}
        except CardsApiError:
            raise
        except aiohttp.ClientError as exc:
            raise CardsApiError(503, f"无法连接 100bcards 服务：{exc}") from exc
        except TimeoutError as exc:
            raise CardsApiError(504, "连接 100bcards 服务超时，请稍后再试。") from exc

    async def create_invitations(
        self,
        cfg: CardsApiConfig,
        count: int,
        expires_in_days: int = 7,
    ) -> dict[str, Any]:
        return await self._request(
            cfg,
            "POST",
            "/api/admin/invitations",
            {"count": count, "expiresInDays": expires_in_days},
        )

    async def verify_qq_binding(
        self,
        cfg: CardsApiConfig,
        username: str,
        code: str,
        qq: str,
    ) -> dict[str, Any]:
        return await self._request(
            cfg,
            "POST",
            "/api/admin/qq-bindings/verify",
            {"username": username, "code": code, "qq": qq},
        )

    async def lookup_qq_binding(
        self,
        cfg: CardsApiConfig,
        qq: str,
    ) -> dict[str, Any] | None:
        try:
            return await self._request(cfg, "GET", f"/api/admin/qq-bindings/{quote(qq, safe='')}")
        except CardsApiError as exc:
            if exc.status == 404:
                return None
            raise

    async def draw_group_cards(
        self,
        cfg: CardsApiConfig,
        qq: str,
        count: int = 1,
        daily_limit: int = 3,
        draw_all: bool = False,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "qq": qq,
            "count": max(1, count),
            "dailyLimit": max(1, daily_limit),
        }
        if draw_all:
            body["drawAll"] = True
        return await self._request(cfg, "POST", "/api/admin/bot/draw-group", body)
