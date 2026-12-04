from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from urllib.parse import quote, urljoin, urlparse

import aiohttp

REDIRECT_STATUSES = frozenset({301, 302, 303, 307, 308})
MAX_REDIRECTS = 3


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
        raw = self.base_url.strip(" \t\r\n\ufeff").rstrip("/")
        if not raw:
            return ""
        if not raw.startswith(("http://", "https://")):
            raw = f"https://{raw}"
        if raw.lower().endswith("/api"):
            raw = raw[:-4].rstrip("/")
        return raw

    @property
    def normalized_admin_token(self) -> str:
        token = self.admin_token.strip(" \t\r\n\ufeff")
        if token.lower().startswith("bearer "):
            token = token[7:].strip()
        return token

    @property
    def is_configured(self) -> bool:
        return bool(self.normalized_base_url and self.normalized_admin_token)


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
        orig_host = (urlparse(url).hostname or "").lower()
        req_method = method.upper()
        req_payload = payload
        headers = {
            "Authorization": f"Bearer {cfg.normalized_admin_token}",
            "Accept": "application/json",
        }
        if req_payload is not None:
            headers["Content-Type"] = "application/json"

        session = await self._ensure_session()
        timeout = aiohttp.ClientTimeout(total=max(3, int(cfg.timeout_seconds or 15)))
        try:
            for _ in range(MAX_REDIRECTS + 1):
                async with session.request(
                    req_method,
                    url,
                    json=req_payload,
                    headers=headers,
                    timeout=timeout,
                    allow_redirects=False,
                ) as resp:
                    if resp.status in REDIRECT_STATUSES and resp.headers.get("Location"):
                        next_url = urljoin(url, resp.headers["Location"])
                        next_host = (urlparse(next_url).hostname or "").lower()
                        if next_host != orig_host:
                            # Never leak Bearer credentials across origins
                            headers = {k: v for k, v in headers.items() if k.lower() != "authorization"}
                            if resp.status == 303:
                                req_method = "GET"
                                req_payload = None
                        url = next_url
                        continue

                    try:
                        data = await resp.json(content_type=None)
                    except Exception:
                        text = await resp.text()
                        data = {"error": text.strip()[:160] or f"HTTP {resp.status}"}
                    if resp.status >= 400:
                        msg = data.get("error") if isinstance(data, dict) else None
                        if resp.status == 401:
                            raise CardsApiError(
                                401,
                                "管理员 API 凭证无效或未生效（HTTP 401），请检查 WebUI 中的「管理员 API 凭证」和线上地址（请使用 https://）。",
                            )
                        raise CardsApiError(resp.status, str(msg or f"请求失败（HTTP {resp.status}）"))
                    return data if isinstance(data, dict) else {}

            raise CardsApiError(502, "100bcards 接口重定向次数过多，请检查 WebUI 中的线上地址配置（建议使用 https://）。")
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
