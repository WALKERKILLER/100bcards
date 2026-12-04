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


if __name__ == "__main__":
    unittest.main()
