import json
import pathlib
import sys
import unittest

PLUGIN_DIR = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PLUGIN_DIR.parent))

from astrbot_plugin_100bcards.card_renderer import (  # noqa: E402
    build_draw_template_context,
    build_portrait_svg,
    build_radar_svg,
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
        self.assertNotIn("{{", rendered)


if __name__ == "__main__":
    unittest.main()
