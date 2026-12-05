from __future__ import annotations

import html
import json
import math
import re
from pathlib import Path
from typing import Any

RARITY_META: dict[int, dict[str, str]] = {
    0: {"key": "N", "label": "常见", "accent": "#8d8678"},
    1: {"key": "R", "label": "稀有", "accent": "#2f62b8"},
    2: {"key": "SR", "label": "超稀有", "accent": "#6b3fc0"},
    3: {"key": "SSR", "label": "极稀有", "accent": "#b77a12"},
    4: {"key": "UR", "label": "至臻", "accent": "#8a63d2"},
}

# Exact radar geometry from src/engine/bootstrap-game.js
RADAR_SLOPE = math.sqrt(3) / 2.0
RADAR_DIRECTIONS: list[tuple[float, float]] = [
    (0.0, -1.0),
    (RADAR_SLOPE, -0.5),
    (RADAR_SLOPE, 0.5),
    (0.0, 1.0),
    (-RADAR_SLOPE, 0.5),
    (-RADAR_SLOPE, -0.5),
]
RADAR_LABELS: list[tuple[float, float]] = [
    (50.0, 5.5),
    (87.0, 31.0),
    (87.0, 69.0),
    (50.0, 94.5),
    (13.0, 69.0),
    (13.0, 31.0),
]
RADAR_ATTRIBUTE_ORDER: list[int] = [0, 1, 2, 3, 5, 4]

# Western Zodiac signs synced with src/core/zodiac.ts (12 fine-line 20x20 astronomical glyphs)
ZODIAC_SIGNS: list[dict[str, Any]] = [
    {"id": "aries", "name": "白羊座", "short": "白羊", "en": "aries", "element": "fire", "start": (3, 21), "end": (4, 19),
     "paths": '<path d="M10 17V8.2c0-2.8-2-4.7-4.3-4.7a3.2 3.2 0 0 0-3 3.2c0 1.4.8 2.4 1.9 2.7M10 8.2c0-2.8 2-4.7 4.3-4.7a3.2 3.2 0 0 1 3 3.2c0 1.4-.8 2.4-1.9 2.7"/>'},
    {"id": "taurus", "name": "金牛座", "short": "金牛", "en": "taurus", "element": "earth", "start": (4, 20), "end": (5, 20),
     "paths": '<path d="M4.5 3.6c.4 3 2.5 5 5.5 5s5.1-2 5.5-5"/><circle cx="10" cy="13.2" r="4.3"/>'},
    {"id": "gemini", "name": "双子座", "short": "双子", "en": "gemini", "element": "air", "start": (5, 21), "end": (6, 21),
     "paths": '<path d="M4 4.2c3.8 1.5 8.2 1.5 12 0M4 15.8c3.8-1.5 8.2-1.5 12 0M7.5 5.2v9.6M12.5 5.2v9.6"/>'},
    {"id": "cancer", "name": "巨蟹座", "short": "巨蟹", "en": "cancer", "element": "water", "start": (6, 22), "end": (7, 22),
     "paths": '<circle cx="6.2" cy="7.2" r="2.4"/><path d="M6.2 4.8c4.6-.5 8.4 1 10.6 3.5"/><circle cx="13.8" cy="12.8" r="2.4"/><path d="M13.8 15.2c-4.6.5-8.4-1-10.6-3.5"/>'},
    {"id": "leo", "name": "狮子座", "short": "狮子", "en": "leo", "element": "fire", "start": (7, 23), "end": (8, 22),
     "paths": '<circle cx="6.4" cy="12.8" r="2.6"/><path d="M8.6 11.4c-.6-3.5.7-7.4 3.8-7.4 2.4 0 3.7 1.9 3 4.5-.6 2.2-1.8 4.4-1.6 6.2.2 1.4 1.3 2 2.5 1.7.9-.2 1.4-.9 1.5-1.7"/>'},
    {"id": "virgo", "name": "处女座", "short": "处女", "en": "virgo", "element": "earth", "start": (8, 23), "end": (9, 22),
     "paths": '<path d="M3.2 4.5c1 0 1.4.8 1.4 2v8.2M4.6 7.5c0-2 1.2-3 2.3-3s2.1 1 2.1 2.9v7.3M9 7.5c0-2 1.2-3 2.3-3s2.1 1 2.1 2.9v5.4c0 2.1 1.1 3.7 3 4.4M13.4 9.5c1.2-1.6 3.2-1.4 3.3.5.1 2.2-1.6 4.7-4.8 6.4"/>'},
    {"id": "libra", "name": "天秤座", "short": "天秤", "en": "libra", "element": "air", "start": (9, 23), "end": (10, 23),
     "paths": '<path d="M3 15.8h14M3 12.2h3.6a3.7 3.7 0 1 1 6.8 0H17"/>'},
    {"id": "scorpio", "name": "天蝎座", "short": "天蝎", "en": "scorpio", "element": "water", "start": (10, 24), "end": (11, 22),
     "paths": '<path d="M3 4.6c1 0 1.5.8 1.5 2v7.8M4.5 7.4c0-1.9 1.2-2.9 2.3-2.9s2.1 1 2.1 2.9v7M8.9 7.4c0-1.9 1.2-2.9 2.3-2.9s2.1 1 2.1 2.9v5.8c0 1.6 1 2.5 2.2 2.5 1 0 1.8-.8 2.2-1.9M15.4 12.6l2.3 1.2-.5 2.4"/>'},
    {"id": "sagittarius", "name": "射手座", "short": "射手", "en": "sagittarius", "element": "fire", "start": (11, 23), "end": (12, 21),
     "paths": '<path d="M4.2 15.8 15.8 4.2M9.6 4.2h6.2v6.2M6.2 9.4l4.4 4.4"/>'},
    {"id": "capricorn", "name": "摩羯座", "short": "摩羯", "en": "capricorn", "element": "earth", "start": (12, 22), "end": (1, 19),
     "paths": '<path d="M3.2 5.4c1.1 0 1.6.7 2 1.8l2.5 7.4 2.5-7.4c.5-1.5 1.8-2.2 3-1.4 1.2.8 1.5 2.6.9 4.5-.6 2-1.8 4.3-.4 5.7 1.1 1.1 3 .7 3.5-.8.5-1.4-.4-3-2-3.1-1.6-.1-2.8 1.2-3.2 2.8-.4 1.3-1.4 2.3-2.8 2.5"/>'},
    {"id": "aquarius", "name": "水瓶座", "short": "水瓶", "en": "aquarius", "element": "air", "start": (1, 20), "end": (2, 18),
     "paths": '<path d="M2.6 8.2 5.4 5.6l2.8 2.6 2.8-2.6 2.8 2.6 3.6-2.6M2.6 13.8l2.8-2.6 2.8 2.6 2.8-2.6 2.8 2.6 3.6-2.6"/>'},
    {"id": "pisces", "name": "双鱼座", "short": "双鱼", "en": "pisces", "element": "water", "start": (2, 19), "end": (3, 20),
     "paths": '<path d="M5 3.6c2.6 3.6 2.6 9.2 0 12.8M15 3.6c-2.6 3.6-2.6 9.2 0 12.8M3.4 10h13.2"/>'},
]
_ZODIAC_DAYS = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
_ZODIAC_BY_ALIAS: dict[str, dict[str, Any]] = {}
for _z in ZODIAC_SIGNS:
    _ZODIAC_BY_ALIAS[_z["name"]] = _z
    _ZODIAC_BY_ALIAS[_z["short"]] = _z
    _ZODIAC_BY_ALIAS[_z["id"]] = _z
    _ZODIAC_BY_ALIAS[_z["en"]] = _z
for _alias, _zid in {
    "牧羊座": "aries", "牧羊": "aries",
    "魔羯座": "capricorn", "魔羯": "capricorn", "山羊座": "capricorn", "山羊": "capricorn",
    "天平座": "libra", "天平": "libra",
    "宝瓶座": "aquarius", "宝瓶": "aquarius",
    "人马座": "sagittarius", "人马": "sagittarius",
    "室女座": "virgo", "室女": "virgo",
}.items():
    if _zid in _ZODIAC_BY_ALIAS:
        _ZODIAC_BY_ALIAS[_alias] = _ZODIAC_BY_ALIAS[_zid]


def _zodiac_from_md(month: int, day: int) -> dict[str, Any] | None:
    if month < 1 or month > 12 or day < 1 or day > _ZODIAC_DAYS[month]:
        return None
    md = month * 100 + day
    for z in ZODIAC_SIGNS:
        s = z["start"][0] * 100 + z["start"][1]
        e = z["end"][0] * 100 + z["end"][1]
        if (s <= e and s <= md <= e) or (s > e and (md >= s or md <= e)):
            return z
    return None


def resolve_zodiac(raw: str | None) -> dict[str, Any] | None:
    if not isinstance(raw, str):
        return None
    trimmed = raw.strip()
    if not trimmed:
        return None
    direct = _ZODIAC_BY_ALIAS.get(trimmed) or _ZODIAC_BY_ALIAS.get(trimmed.lower())
    if direct:
        return direct
    for z in ZODIAC_SIGNS:
        if z["name"] in trimmed:
            return z
    m = re.search(r"(?:^|\D)(?:(?:19|20)\d{2}\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?(?:\D|$)", trimmed)
    if m:
        return _zodiac_from_md(int(m.group(1)), int(m.group(2)))
    m = re.search(r"(?:^|\D)(?:19|20)\d{2}\s*[-/._\s]\s*(\d{1,2})\s*[-/._\s]\s*(\d{1,2})(?:\D|$)", trimmed)
    if m:
        return _zodiac_from_md(int(m.group(1)), int(m.group(2)))
    m = re.match(r"^(\d{1,2})\s*[-/._]\s*(\d{1,2})$", trimmed)
    if m:
        return _zodiac_from_md(int(m.group(1)), int(m.group(2)))
    m = re.match(r"^(?:19|20)\d{2}(\d{2})(\d{2})$", trimmed)
    if m:
        return _zodiac_from_md(int(m.group(1)), int(m.group(2)))
    m = re.match(r"^(\d{2})(\d{2})$", trimmed)
    if m:
        return _zodiac_from_md(int(m.group(1)), int(m.group(2)))
    return None


def zodiac_svg_markup(sign: dict[str, Any]) -> str:
    return (
        '<svg class="zodiac-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" '
        'stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        f'{sign["paths"]}</svg>'
    )

# Pure magenta chroma-key outside #crop-root (never appears in warm-paper card chrome)
CHROMA_HEX = "#ff00ff"
CHROMA_RGB = (255, 0, 255)
MIN_RENDERED_IMAGE_BYTES = 128
IMAGE_MAGIC_PREFIXES = (
    b"\x89PNG\r\n\x1a\n",  # PNG
    b"\xff\xd8\xff",       # JPEG
    b"GIF87a",             # GIF87a
    b"GIF89a",             # GIF89a
    b"RIFF",               # WEBP (RIFF....WEBP)
)


class RenderedImageError(ValueError):
    """Raised when the T2I renderer produces a missing, corrupt, or non-image file."""

_PX_ENGINE_CACHE: str | None = None


def _load_px_portrait_engine() -> str:
    global _PX_ENGINE_CACHE
    if _PX_ENGINE_CACHE is None:
        engine_path = Path(__file__).resolve().parent / "px_portrait_engine.js"
        if engine_path.exists():
            _PX_ENGINE_CACHE = engine_path.read_text(encoding="utf-8")
        else:
            _PX_ENGINE_CACHE = ""
    return _PX_ENGINE_CACHE


def stack_drawn_cards(drawn_items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Collapse duplicate pulls in a batch into stacked cards (gacha dupe design).

    Preserves `isNew=True` if any copy in the batch was newly collected, tracks
    `stackCount`, and orders cards from highest rarity & score downward.
    """
    grouped: dict[int, dict[str, Any]] = {}
    order: list[int] = []
    for item in drawn_items:
        card = item.get("card") or {}
        cid = int(card.get("id", 0))
        if cid not in grouped:
            grouped[cid] = {
                "card": card,
                "isNew": bool(item.get("isNew")),
                "tagsResolved": list(item.get("tagsResolved") or []),
                "stackCount": 1,
            }
            order.append(cid)
        else:
            grouped[cid]["stackCount"] += 1
            if item.get("isNew"):
                grouped[cid]["isNew"] = True

    entries = [grouped[cid] for cid in order]
    entries.sort(
        key=lambda e: (
            int((e["card"] or {}).get("tier", 0)),
            int((e["card"] or {}).get("score", 0)),
            int(e["stackCount"]),
        ),
        reverse=True,
    )
    return entries


def _choose_grid_columns(unique_count: int) -> int:
    """Choose balanced column count to avoid awkward orphan gaps."""
    if unique_count <= 1:
        return 1
    if unique_count == 2:
        return 2
    if unique_count == 3:
        return 3
    if unique_count == 4:
        return 2
    if unique_count <= 9:
        return 3
    return 4


def build_portrait_svg(card: dict[str, Any]) -> str:
    """Lightweight SVG fallback portrait (also kept for unit test compatibility)."""
    avatar = card.get("avatar") or {}
    serial = html.escape(f"NO.{card.get('id', '')}")
    px_grid = avatar.get("pxGrid")
    if isinstance(px_grid, list) and len(px_grid) == 676:
        bx, by, sz = 29, 8, 26
        rects = [
            f'<rect x="{bx-2}" y="{by-2}" width="{sz+4}" height="{sz+4}" fill="#221b25"/>',
            f'<rect x="{bx-1}" y="{by-1}" width="{sz+2}" height="{sz+2}" fill="#f0ca6a"/>',
            f'<rect x="{bx}" y="{by}" width="{sz}" height="{sz}" fill="#2c2448"/>',
        ]
        for y in range(26):
            row_off = y * 26
            x = 0
            while x < 26:
                col = px_grid[row_off + x]
                if not col:
                    x += 1
                    continue
                end = x + 1
                while end < 26 and px_grid[row_off + end] == col:
                    end += 1
                rects.append(
                    f'<rect x="{bx + x}" y="{by + y}" width="{end - x}" height="1" fill="{html.escape(str(col))}"/>'
                )
                x = end
        subject = "".join(rects)
    else:
        skin = html.escape(str(avatar.get("skin") or "#ffe0c4"))
        hair = html.escape(str(avatar.get("hair") or "#2a2228"))
        cloth = html.escape(str(avatar.get("cloth") or "#3d528c"))
        subject = (
            f'<rect x="36" y="23" width="12" height="10" fill="{cloth}"/>'
            f'<rect x="36" y="13" width="12" height="10" fill="{skin}"/>'
            f'<rect x="35" y="11" width="14" height="4" fill="{hair}"/>'
        )
    return (
        f'<svg viewBox="0 0 84 44" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">'
        f'<rect width="84" height="44" fill="#2a2740"/>{subject}'
        f'<text x="3" y="41.5" fill="#ffffff" font-size="3.4" font-weight="700">{serial}</text></svg>'
    )


def build_radar_svg(attributes: list[dict[str, Any]], compact: bool = False) -> str:
    """Build exact web radar markup (240x160 SVG + HTML labels with rarity chips)."""
    del compact
    if len(attributes) < 6:
        return ""
    axes_attrs = [attributes[i] for i in RADAR_ATTRIBUTE_ORDER]
    peak = max(float(a.get("score", 0)) for a in axes_attrs)
    full = 45.0 if peak > 100.0 else 58.0

    def reach(score: float) -> float:
        if score <= 100.0:
            return full * max(0.0, score) / 100.0
        return full + (58.0 - full) * min(1.0, (score - 100.0) / 80.0)

    def pt(axis: int, score: float) -> tuple[str, str]:
        dx, dy = RADAR_DIRECTIONS[axis]
        r = reach(score)
        return f"{120.0 + dx * r:.2f}", f"{80.0 + dy * r:.2f}"

    def ring_pts(value: float) -> str:
        return " ".join(f"{pt(i, value)[0]},{pt(i, value)[1]}" for i in range(6))

    grids = "".join(
        f'<polygon class="radar-grid{" radar-limit" if val == 100 else ""}" points="{ring_pts(float(val))}"/>'
        for val in (25, 50, 75, 100)
    )
    axes_lines = "".join(
        f'<line class="radar-axis" x1="120" y1="80" x2="{pt(i, max(100.0, float(axes_attrs[i].get("score", 0))))[0]}" '
        f'y2="{pt(i, max(100.0, float(axes_attrs[i].get("score", 0))))[1]}"/>'
        for i in range(6)
    )
    vertices = [pt(i, float(axes_attrs[i].get("score", 0))) for i in range(6)]
    poly_points = " ".join(f"{x},{y}" for x, y in vertices)

    dots_parts: list[str] = []
    labels_parts: list[str] = []
    for i, attr in enumerate(axes_attrs):
        tier = int(attr.get("tier", 0))
        rk = RARITY_META.get(tier, RARITY_META[0])["key"]
        x, y = vertices[i]
        radius = "3.4" if tier else "2.4"
        dots_parts.append(f'<circle class="radar-dot {rk}" cx="{x}" cy="{y}" r="{radius}"/>')

        lx, ly = RADAR_LABELS[i]
        attr_idx = RADAR_ATTRIBUTE_ORDER[i]
        name = html.escape(str(attr.get("name", "")))
        score_str = str(int(round(float(attr.get("score", 0)))))
        badge_html = f'<span class="rarity {rk}">{rk}</span>' if tier > 0 else ""
        labels_parts.append(
            f'<div class="radar-label {rk}" data-attribute="{attr_idx}" '
            f'style="left:{lx}%;top:{ly}%">'
            f"<span>{name}</span>"
            f'<span class="radar-readout"><b>{score_str}</b>{badge_html}</span>'
            f"</div>"
        )

    return (
        f'<div class="attributes"><div class="radar">'
        f'<svg viewBox="0 0 240 160" xmlns="http://www.w3.org/2000/svg">'
        f'{grids}{axes_lines}<polygon class="radar-shape" points="{poly_points}"/>{"".join(dots_parts)}'
        f'</svg>{"".join(labels_parts)}</div></div>'
    )


def _normalize_card_for_px_engine(card: dict[str, Any]) -> dict[str, Any]:
    """Build compact JSON payload for the web pixel-art portrait engine."""
    avatar = dict(card.get("avatar") or {})
    px_grid = avatar.get("pxGrid")
    if isinstance(px_grid, list) and len(px_grid) == 676 and not avatar.get("mode"):
        avatar["mode"] = "qq"
    elif not avatar.get("mode"):
        avatar["mode"] = "custom"
    # Never expose remote URLs for headless fetch; pxGrid is already embedded
    avatar.pop("qqUrl", None)
    return {
        "id": int(card.get("id", 0)),
        "isGroup": True,
        "age": int(card.get("age", 240) or 240),
        "role": str(card.get("role") or ""),
        "avatar": avatar,
    }


def _ssr_twinkles_html() -> str:
    # Deterministic static gold 4-point sparkles matching web setupTwinkles()
    pts = [
        (9, 7, 13), (90, 9, 11), (6, 48, 12), (94, 44, 14),
        (11, 92, 11), (88, 93, 13), (50, 3, 10), (93, 72, 10),
    ]
    return (
        '<div class="twinkles">'
        + "".join(f'<i style="left:{x}%;top:{y}%;--s:{s}px"></i>' for x, y, s in pts)
        + "</div>"
    )


def _ur_motes_html() -> str:
    # Deterministic iridescent stars & motes matching web UR_MOTES
    motes = [
        (10, 12, 1.0, 330, True), (88, 10, 0.9, 45, True),
        (16, 42, 0.75, 165, False), (86, 48, 1.05, 210, True),
        (8, 76, 0.85, 280, False), (92, 82, 0.95, 15, True),
        (46, 5, 0.8, 195, False), (74, 94, 0.85, 305, False),
    ]
    return (
        '<div class="ur-motes">'
        + "".join(
            f'<i class="{"star" if star else ""}" '
            f'style="left:{x}%;top:{y}%;--s:{s};--h:{h}deg"></i>'
            for x, y, s, h, star in motes
        )
        + "</div>"
    )


def build_draw_template_context(
    result: dict[str, Any],
    sender_name: str,
) -> dict[str, Any]:
    """Build layout & card view-model context for single or stacked multi-card pulls."""
    drawn = list(result.get("drawn") or [])
    stacked = stack_drawn_cards(drawn)
    total_pulls = len(drawn)
    unique_count = len(stacked)
    new_count = sum(1 for item in stacked if item["isNew"])
    has_dupes = unique_count < total_pulls

    tier_counts: dict[str, int] = {}
    for item in drawn:
        t = int((item.get("card") or {}).get("tier", 0))
        key = RARITY_META.get(t, RARITY_META[0])["key"]
        tier_counts[key] = tier_counts.get(key, 0) + 1
    summary_chips = [
        {"key": k, "count": tier_counts[k]}
        for k in ("UR", "SSR", "SR", "R", "N")
        if k in tier_counts
    ]

    single_mode = unique_count == 1
    columns = _choose_grid_columns(unique_count)
    card_width = 360 if single_mode else (324 if columns <= 3 else 304)
    card_height = card_width * 2  # Exact 1:2 web collector card ratio
    gap_x = 0 if single_mode else 24
    pad_x = 22 if single_mode else 26
    max_stack = max((int(e["stackCount"]) for e in stacked), default=1)
    stack_pad = 14 if max_stack >= 3 else (9 if max_stack == 2 else 0)
    canvas_width = columns * (card_width + stack_pad) + max(0, columns - 1) * gap_x + pad_x * 2

    cards_vm = []
    for idx, entry in enumerate(stacked):
        card = entry["card"]
        tier = int(card.get("tier", 0))
        meta = RARITY_META.get(tier, RARITY_META[0])
        tags = [
            {
                "name": str(t.get("name", "")),
                "tier_key": RARITY_META.get(int(t.get("tier", 0)), RARITY_META[0])["key"],
            }
            for t in entry["tagsResolved"][:4]
        ]
        cards_vm.append(
            {
                "canvas_id": f"px-card-{idx}",
                "serial": f"NO.{card.get('id', '')}",
                "px_payload": _normalize_card_for_px_engine(card),
                "name": str(card.get("name", "群友")),
                "role": str(card.get("role") or ""),
                "wish": str(card.get("wish") or ""),
                "birthday": str(card.get("birthday") or ""),
                "mbti": str(card.get("mbti") or ""),
                "score": int(card.get("score", 0)),
                "tier": tier,
                "tier_key": meta["key"],
                "tier_label": meta["label"],
                "is_new": bool(entry["isNew"]),
                "stack_count": int(entry["stackCount"]),
                "radar_html": build_radar_svg(list(card.get("attributes") or [])),
                "tags": tags,
            }
        )

    return {
        "username": str(result.get("username") or sender_name),
        "sender_name": sender_name or str(result.get("username") or ""),
        "total_pulls": total_pulls,
        "unique_count": unique_count,
        "new_count": new_count,
        "has_dupes": has_dupes,
        "remaining": int(result.get("remaining", 0)),
        "daily_limit": int(result.get("dailyLimit", 3)),
        "pool_size": int(result.get("poolSize", 0)),
        "summary_chips": summary_chips,
        "cards": cards_vm,
        "single_mode": single_mode,
        "columns": columns,
        "card_width": card_width,
        "card_height": card_height,
        "gap_x": gap_x,
        "pad_x": pad_x,
        "stack_pad": stack_pad,
        "canvas_width": canvas_width,
    }


def recommended_scale_level(result: dict[str, Any]) -> str:
    """Pick ultra DPI for 1-2 unique cards, high DPI for larger collages."""
    unique = len(stack_drawn_cards(list(result.get("drawn") or [])))
    return "ultra" if unique <= 2 else "high"


def render_draw_html(result: dict[str, Any], sender_name: str) -> str:
    """Render the complete HTML document faithfully matching the 100bcards web UI."""
    ctx = build_draw_template_context(result, sender_name=sender_name)
    esc = html.escape
    single_mode = ctx["single_mode"]
    card_w = ctx["card_width"]
    card_h = ctx["card_height"]
    canvas_w = ctx["canvas_width"]
    pad_x = ctx["pad_x"]
    gap_x = ctx["gap_x"]
    stack_pad = ctx["stack_pad"]

    px_items = [{"canvasId": c["canvas_id"], "card": c["px_payload"]} for c in ctx["cards"]]
    px_json = json.dumps(px_items, ensure_ascii=False).replace("</", "<\\/")
    px_engine_js = _load_px_portrait_engine().replace("</", "<\\/")

    cards_html_parts: list[str] = []
    for c in ctx["cards"]:
        tk = esc(c["tier_key"])
        stack_count = int(c["stack_count"])

        ghosts = ""
        if stack_count >= 3:
            ghosts += f'<div class="stack-ghost g2 rarity-frame {tk}"></div>'
        if stack_count >= 2:
            ghosts += f'<div class="stack-ghost g1 rarity-frame {tk}"></div>'

        badges = ""
        if c["is_new"] or stack_count > 1:
            inner = ""
            if c["is_new"]:
                inner += '<span class="new-pill">NEW</span>'
            if stack_count > 1:
                inner += f'<span class="stack-pill">×{stack_count}</span>'
            badges = f'<div class="badges-overlay">{inner}</div>'

        aura_html = f'<div class="card-aura {tk}"></div>' if c["tier"] >= 1 else ""
        fx_html = ""
        if c["tier"] == 3:
            fx_html = _ssr_twinkles_html()
        elif c["tier"] == 4:
            fx_html = _ur_motes_html()

        role_suffix = f" · {esc(c['role'])}" if c["role"] else ""
        origin_html = f'<p class="origin">群友限定{role_suffix}</p>'

        life_items: list[str] = []
        if c["birthday"]:
            z_sign = resolve_zodiac(c["birthday"])
            if z_sign:
                life_items.append(
                    f'<div class="zodiac-cell"><dt>星座</dt><dd>'
                    f'<span class="zodiac-val el-{esc(z_sign["element"])}">'
                    f'<span class="zodiac-ico">{zodiac_svg_markup(z_sign)}</span>'
                    f'<strong>{esc(z_sign["name"])}</strong>'
                    f'</span></dd></div>'
                )
            else:
                life_items.append(f'<div><dt>生日</dt><dd><strong>{esc(c["birthday"])}</strong></dd></div>')
        if c["mbti"]:
            life_items.append(
                f'<div><dt>MBTI</dt><dd><strong class="mbti-val">{esc(c["mbti"])}</strong></dd></div>'
            )
        life_html = ""
        if life_items:
            single_cls = " single" if len(life_items) == 1 else ""
            life_html = f'<dl class="life group-life{single_cls}">{"".join(life_items)}</dl>'

        wish_html = (
            f'<p class="wish"><b>此时的愿望</b>「{esc(c["wish"])}」</p>'
            if c["wish"]
            else ""
        )

        if c["tags"]:
            tag_pills = "".join(
                f'<span class="ability-tag {esc(t["tier_key"])}"><b>{esc(t["tier_key"])}</b><span>{esc(t["name"])}</span></span>'
                for t in c["tags"]
            )
            tags_block = f'<div class="tags-heading"><strong>天赋</strong></div><div class="tag-row two">{tag_pills}</div>'
        else:
            tags_block = '<div class="tags-heading"><strong>天赋</strong></div><p class="no-rare">无</p>'

        slot_pad_style = ""
        if stack_count >= 3:
            slot_pad_style = "padding: 0 14px 14px 0;"
        elif stack_count == 2:
            slot_pad_style = "padding: 0 9px 9px 0;"
        elif not single_mode and stack_pad > 0:
            slot_pad_style = f"padding: 0 {stack_pad}px {stack_pad}px 0;"

        cards_html_parts.append(
            f'<div class="card-slot" style="{slot_pad_style}">'
            f"{aura_html}{ghosts}"
            f'<div class="card rarity-frame {tk}">'
            f"{badges}"
            f'<div class="card-shell">'
            f'<div class="card-inner">{fx_html}'
            f'<div class="portrait">'
            f'<canvas id="{esc(c["canvas_id"])}" width="84" height="44"></canvas>'
            f'<div class="portrait-meta"><span class="serial">{esc(c["serial"])}</span></div>'
            f"</div>"
            f'<div class="record"><div class="record-content">'
            f'<div class="name-row">'
            f'<span class="rarity name-grade {tk}">{tk}</span>'
            f'<h2>{esc(c["name"])}</h2>'
            f'<span class="card-score">{int(c["score"])}</span>'
            f"</div>"
            f"{origin_html}{life_html}{wish_html}"
            f'{c["radar_html"]}'
            f"{tags_block}"
            f"</div></div></div></div></div></div>"
        )

    header_html = ""
    footer_html = ""
    if not single_mode:
        summary_html = "".join(
            f'<span class="rarity sum-chip {esc(c["key"])}">{esc(c["key"])} ×{int(c["count"])}</span>'
            for c in ctx["summary_chips"]
        )
        if ctx["new_count"] > 0:
            summary_html += f'<span class="sum-new">NEW ×{int(ctx["new_count"])}</span>'
        dupe_note = " · 重复已叠放" if ctx["has_dupes"] else ""
        header_html = (
            f'<header class="board-head">'
            f'<div class="head-brand"><span class="head-mark">✦</span>'
            f'<span class="head-title">1000亿分之一 · 群友限定</span>'
            f'<span class="head-meta">{esc(ctx["sender_name"])} · {int(ctx["total_pulls"])} 抽{dupe_note}</span></div>'
            f'<div class="head-chips">{summary_html}</div>'
            f"</header>"
        )
        footer_html = (
            f'<footer class="board-foot">'
            f'<span class="foot-sync">✓ 已实时同步至网页图鉴（不消耗网页卡包库存）</span>'
            f'<span class="foot-quota">今日免费余量 {int(ctx["remaining"])}/{int(ctx["daily_limit"])} · 群友池 {int(ctx["pool_size"])} 人</span>'
            f"</footer>"
        )

    stage_pad = f"{pad_x}px {pad_x}px {pad_x + 4}px" if single_mode else f"20px {pad_x}px 18px"

    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    margin: 0;
    padding: 0;
    background: {CHROMA_HEX};
    font-family: "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }}
  #crop-root {{
    display: inline-block;
    width: {canvas_w}px;
    padding: {stage_pad};
    position: relative;
    overflow: hidden;
    color: #221b25;
    background:
      linear-gradient(#221b2508 1px, transparent 1px) 0 0 / 100% 36px,
      linear-gradient(90deg, #221b2508 1px, transparent 1px) 0 0 / 36px 100%,
      radial-gradient(130% 85% at 50% 0%, #ffffff 0%, #f5f4f0 42%, #e3e1da 100%);
  }}

  /* ---- rarity tokens (exact match to 01-fonts-and-base.css & 02-cards-and-ceremonies.css) ---- */
  .N {{
    --rc: #b4ad9f; --rd: #8d8678; --chip-ink: #6a6256;
    --chip: linear-gradient(90deg, #d9d1c1, #f3ede1, #d9d1c1);
    --glow: #b9c4d8; --glow2: #eef2f8;
  }}
  .R {{
    --rc: #6ea8ff; --rd: #2f62b8; --chip-ink: #eef6ff;
    --chip: linear-gradient(120deg, #1d4590, #4a86e6 55%, #1d4590);
    --glow: #2f7bff; --glow2: #bcd9ff;
  }}
  .SR {{
    --rc: #b78cff; --rd: #6b3fc0; --chip-ink: #f8efff;
    --chip: linear-gradient(120deg, #4f2796, #9c6cf0 55%, #4f2796);
    --glow: #8b4dff; --glow2: #e2ceff;
  }}
  .SSR {{
    --rc: #f1c253; --rd: #b77a12; --chip-ink: #3a2500;
    --chip: linear-gradient(120deg, #a86c0d, #f6d470 50%, #a86c0d);
    --glow: #ff9f0a; --glow2: #ffe59a;
  }}
  .UR {{
    --rc: #ffd9ec; --rd: #d6338a; --chip-ink: #ffffff;
    --chip: linear-gradient(110deg, #ff3d7f, #ff9f0a, #f5c400, #18c98f, #2f9bff, #a855f7, #ff3d7f);
    --glow: #ff3d9a; --glow2: #fff0a8;
  }}

  .rarity-frame {{ --slab: linear-gradient(160deg, #e4dccb, #cfc5b0); }}
  .rarity-frame.R {{ --slab: linear-gradient(160deg, #4b82dc, #2a56a8); }}
  .rarity-frame.SR {{ --slab: linear-gradient(160deg, #8d62e0, #5631a6); }}
  .rarity-frame.SSR {{ --slab: linear-gradient(115deg, #a8720e, #f3cf68 22%, #fff3c2 36%, #d99f2a 52%, #f7dc86 70%, #a8720e); }}
  .rarity-frame.UR {{ --slab: linear-gradient(115deg, #ff5fa2, #ffb74d 16%, #ffe76a 30%, #5fe3b0 46%, #56a8ff 62%, #b07bff 78%, #ff5fa2); }}

  /* ---- multi-card archival header & footer ---- */
  .board-head {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 15px;
    margin-bottom: 18px;
    border-radius: 14px;
    background: linear-gradient(180deg, #fffdf9, #f4eee1);
    border: 1px solid #ddd0b7;
    box-shadow: 0 2px 0 #d4c6ab, 0 10px 18px -14px #3a2a1a66, inset 0 1px 0 #ffffff;
  }}
  .head-brand {{
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    white-space: nowrap;
  }}
  .head-mark {{
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    color: #a7772f;
    background: #ffffff;
    border: 1px solid #a7772f44;
    box-shadow: 0 1px 4px #00000014;
    flex: none;
  }}
  .head-title {{
    font-size: 14px;
    font-weight: 800;
    letter-spacing: .08em;
    color: #221b25;
  }}
  .head-meta {{
    font-size: 12px;
    font-weight: 600;
    color: #7b7384;
    letter-spacing: .03em;
    padding-left: 8px;
    border-left: 1px solid #221b251c;
  }}
  .head-chips {{
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }}
  .sum-chip {{
    font-size: 11px !important;
    padding: 3px 9px !important;
    border-radius: 99px !important;
  }}
  .sum-new {{
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 99px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: .04em;
    color: #2d1a05;
    background: linear-gradient(108deg, #e0a943, #ffe9a6, #f0b83c);
    box-shadow: inset 0 1px 0 #ffffff88, 0 1px 3px #00000022;
  }}

  .board-foot {{
    margin-top: 16px;
    padding: 8px 14px;
    border-radius: 11px;
    background: #fffdf8cc;
    border: 1px solid #e1d5bd;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 11.5px;
    white-space: nowrap;
  }}
  .foot-sync {{ color: #246842; font-weight: 700; }}
  .foot-quota {{ color: #6a5d48; font-weight: 700; font-variant-numeric: tabular-nums; }}

  /* ---- card layout ---- */
  .cards-stage {{
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 24px {gap_x}px;
  }}
  .card-slot {{
    position: relative;
    isolation: isolate;
    flex: none;
  }}

  /* rarity aura glow */
  .card-aura {{
    position: absolute;
    inset: -10px;
    z-index: 0;
    border-radius: 26px;
    pointer-events: none;
    filter: blur(18px);
  }}
  .card-aura.R {{ background: radial-gradient(closest-side, #2f7bff88, transparent 80%); opacity: .34; }}
  .card-aura.SR {{ background: radial-gradient(closest-side, #8b4dff99, transparent 80%); opacity: .44; }}
  .card-aura.SSR {{ background: radial-gradient(closest-side, #ffaa1a99, transparent 80%); opacity: .56; }}
  .card-aura.UR {{ background: conic-gradient(from 30deg, #ff3d7f80, #ffb30080, #22d39a80, #2f9bff80, #a855f780, #ff3d7f80); opacity: .52; }}

  /* stacked duplicate ghost cards */
  .stack-ghost {{
    position: absolute;
    top: 0;
    left: 0;
    width: {card_w}px;
    height: {card_h}px;
    border-radius: 13px;
    background: var(--slab);
    box-shadow: inset 0 0 0 1px #ffffff55, 0 8px 16px -10px #2a1c1070;
    pointer-events: none;
  }}
  .stack-ghost.g1 {{ z-index: 1; transform: translate(7px, 7px) rotate(1.15deg); opacity: .88; }}
  .stack-ghost.g2 {{ z-index: 0; transform: translate(13px, 13px) rotate(2.15deg); opacity: .60; }}

  /* ---- exact 1:2 web collector card ---- */
  .card {{
    position: relative;
    z-index: 2;
    width: {card_w}px;
    height: {card_h}px;
    container-type: inline-size;
    --card-font-scale: 1;
    --ink: #221b25;
    --muted: #221b25a6;
    --bronze: #96672c;
  }}
  .card-shell {{
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 13px;
    box-shadow:
      0 2px 0 #f6f3ec,
      0 4px 0 #c9c3b6,
      0 20px 26px -12px #2a1c1075,
      0 3px 7px #2a1c1030;
  }}
  .card-inner {{
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    border-radius: 13px;
    overflow: hidden;
    color: var(--ink);
    background: var(--slab);
    box-shadow:
      inset 0 0 0 1px #ffffff40,
      inset 1px 1.5px 0 #ffffff8c,
      inset -1px -1.5px 1px #00000047;
  }}
  /* linen emboss crosshatch */
  .card-inner:before {{
    content: "";
    position: absolute;
    inset: 0;
    z-index: 6;
    pointer-events: none;
    border-radius: inherit;
    background:
      repeating-linear-gradient(0deg, #00000009 0 1px, transparent 1px 3px),
      repeating-linear-gradient(90deg, #00000009 0 1px, transparent 1px 3px);
    mix-blend-mode: multiply;
  }}
  /* metallic specular foil sheen */
  .card-inner:after {{
    content: "";
    position: absolute;
    inset: 0;
    z-index: 5;
    pointer-events: none;
    border-radius: inherit;
    background: linear-gradient(112deg, transparent 28%, #ffffff38 42%, #ffffff10 49%, transparent 57%);
  }}
  .card.SSR .card-inner:after {{
    background:
      linear-gradient(112deg, transparent 28%, #ffffff52 42%, #ffffff14 49%, transparent 57%),
      repeating-linear-gradient(58deg, #ffffff00 0 3px, #ffffff18 3px 4px, #ffffff00 4px 7px);
  }}
  .card.UR .card-inner:after {{
    background:
      linear-gradient(112deg, transparent 26%, #ff7ab855 36%, #ffd36e66 41%, #7ff0c466 46%, #7ab8ff66 51%, #c08bff55 56%, transparent 64%),
      repeating-linear-gradient(58deg, #ff7ab814 0 10px, #7ab8ff14 10px 20px);
  }}

  /* SSR twinkles */
  .twinkles {{ position: absolute; inset: 0; z-index: 7; pointer-events: none; overflow: hidden; border-radius: inherit; }}
  .twinkles i {{
    position: absolute;
    width: var(--s, 12px);
    height: var(--s, 12px);
    margin: calc(var(--s, 12px) / -2);
    filter: drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 4px #ffb52e);
    opacity: .92;
  }}
  .twinkles i:before {{
    content: "";
    position: absolute;
    inset: 0;
    background: #fffbe8;
    clip-path: polygon(50% 0, 57% 43%, 100% 50%, 57% 57%, 50% 100%, 43% 57%, 0 50%, 43% 43%);
  }}
  .twinkles i:after {{
    content: "";
    position: absolute;
    inset: 33%;
    border-radius: 50%;
    background: #fff;
  }}

  /* UR motes */
  .ur-motes {{ position: absolute; inset: 0; z-index: 7; pointer-events: none; overflow: hidden; border-radius: inherit; }}
  .ur-motes i {{
    position: absolute;
    width: calc(6px * var(--s));
    height: calc(6px * var(--s));
    border-radius: 50%;
    background: hsl(var(--h) 95% 72%);
    opacity: .82;
    box-shadow: 0 0 6px hsl(var(--h) 95% 70%);
  }}
  .ur-motes i.star {{
    width: calc(12px * var(--s));
    height: calc(12px * var(--s));
    border-radius: 0;
    clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);
  }}

  /* NEW / stack badges */
  .badges-overlay {{
    position: absolute;
    top: -10px;
    right: -8px;
    z-index: 12;
    display: flex;
    align-items: center;
    gap: 5px;
  }}
  .new-pill {{
    padding: 3px 10px;
    border-radius: 99px;
    font-size: 11px;
    font-weight: 900;
    letter-spacing: .1em;
    color: #2d1a05;
    background: linear-gradient(108deg, #e0a943, #ffe9a6, #f0b83c);
    border: 1.5px solid #fff8df;
    box-shadow: 0 4px 10px -3px rgba(130, 82, 10, 0.65);
  }}
  .stack-pill {{
    padding: 3px 10px;
    border-radius: 99px;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .04em;
    font-variant-numeric: tabular-nums;
    color: #ffe7a0;
    background: linear-gradient(180deg, #3d315a, #1d1633);
    border: 1.5px solid #f3cf7a;
    box-shadow: 0 5px 12px -3px rgba(24, 16, 48, 0.72);
  }}

  /* portrait (exact web double-bordered frame) */
  .portrait {{
    flex: 0 0 49cqi;
    margin: 4cqi 4cqi 0;
    border-radius: 2.4cqi;
    position: relative;
    overflow: hidden;
    background: #2a2740;
    box-shadow:
      0 0 0 .7cqi #1c161f,
      0 0 0 1.25cqi #ffffff8c,
      0 1cqi 1.6cqi #00000059;
  }}
  .portrait canvas {{
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
    image-rendering: crisp-edges;
    image-rendering: pixelated;
  }}
  .portrait:after {{
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    box-shadow: inset 0 2px 6px #00000080, inset 0 -1px 2px #ffffff40;
    background: linear-gradient(120deg, #ffffff2e 0%, #ffffff0d 20%, transparent 36%);
  }}
  .portrait-meta {{
    position: absolute;
    z-index: 2;
    left: 3.4cqi;
    bottom: 2.6cqi;
    pointer-events: none;
  }}
  .serial {{
    font-size: clamp(7px, 2.9cqi, 9.5px);
    font-weight: 750;
    letter-spacing: .14em;
    color: #ffffff;
    text-shadow: 0 1px 3px #000000cc;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }}

  /* record sheet (exact web archival card stock) */
  .record {{
    display: flex;
    flex: 1;
    min-width: 0;
    min-height: 0;
    position: relative;
    margin: 3.2cqi 4cqi 4cqi;
    border-radius: 2.4cqi;
    background: linear-gradient(180deg, #fbf6ea, #f1e7d3);
    box-shadow:
      0 0 0 .7cqi #1c161f,
      0 0 0 1.25cqi #ffffff8c,
      0 1cqi 1.6cqi #00000059,
      inset 0 0 3cqi #7a5a2a26;
  }}
  .card.SSR .record {{
    background: linear-gradient(180deg, #fff8de, #f7e6b6);
  }}
  .card.UR .record {{
    background: linear-gradient(135deg, #ffe3ef, #fff5d2 30%, #dcf8ea 55%, #dce8ff 78%, #eedfff);
  }}
  .record-content {{
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    position: relative;
    padding: 3cqi 4cqi 3cqi;
    isolation: isolate;
  }}
  .record-content > * {{ flex-shrink: 0; }}

  /* rarity chip */
  .rarity {{
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: .35em;
    padding: .22em .5em;
    border-radius: .32em;
    font-size: 10px;
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: .06em;
    white-space: nowrap;
    color: var(--chip-ink);
    background: var(--chip);
    box-shadow: inset 0 1px 0 #ffffff66, inset 0 -1px 0 #00000026;
  }}
  .rarity.UR {{
    color: #ffffff;
    text-shadow: 0 1px 1.5px #00000080;
  }}

  /* name row */
  .name-row {{
    display: flex;
    align-items: flex-start;
    gap: 2cqi;
  }}
  .name-grade {{
    flex: none;
    font-size: calc(clamp(13px, 6.2cqi, 20px) * var(--card-font-scale));
    padding: .16em .42em .14em;
    border-radius: .26em;
    letter-spacing: .03em;
    line-height: 1.05;
    margin-top: .18em;
    box-shadow: inset 0 1px 0 #ffffff80, inset 0 -1.5px 0 #00000026, 0 1.5px 3px #00000040;
  }}
  .record h2 {{
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: calc(clamp(18px, 8.2cqi, 27px) * var(--card-font-scale));
    line-height: 1.14;
    font-weight: 800;
    letter-spacing: .01em;
    color: var(--ink);
    overflow-wrap: anywhere;
  }}
  .card-score {{
    flex: none;
    font-size: calc(clamp(18px, 8.2cqi, 27px) * var(--card-font-scale));
    line-height: 1.12;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    padding: 0 .1em;
    border-bottom: 2px dotted #221b2550;
  }}
  .card.N .card-score {{ color: #5b5048; }}
  .card.R .card-score {{ color: #2459b8; }}
  .card.SR .card-score {{ color: #6a3cc9; }}
  .card.SSR .card-score {{ color: #a66b06; }}
  .card.UR .card-score {{
    background: linear-gradient(110deg, #e11d74, #e07a00, #0f9d6e, #2563eb, #8b3df0, #e11d74);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }}

  .origin {{
    margin: 1.5cqi 0 0;
    font-size: calc(clamp(9.5px, 3.85cqi, 12px) * var(--card-font-scale));
    line-height: 1.45;
    color: var(--muted);
  }}

  /* group birthday / MBTI bar */
  .life {{
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin: 2.8cqi 0 0;
    border-top: 1px solid #221b2526;
    border-bottom: 1px solid #221b2526;
  }}
  .life.single {{ grid-template-columns: 1fr; }}
  .life div {{
    padding: 1.9cqi 0 1.7cqi;
    text-align: center;
    min-width: 0;
  }}
  .life div + div {{ border-left: 1px solid #221b251c; }}
  .life dt {{
    font-size: calc(clamp(8px, 3.2cqi, 10px) * var(--card-font-scale));
    letter-spacing: .14em;
    color: var(--muted);
  }}
  .life dd {{
    margin: .45cqi 0 0;
    font-size: calc(clamp(9.5px, 4.1cqi, 13px) * var(--card-font-scale));
    font-weight: 800;
    line-height: 1.25;
    white-space: nowrap;
  }}
  .life dd strong {{ font-size: 1.12em; font-variant-numeric: tabular-nums; }}
  .life .mbti-val {{ letter-spacing: .12em; color: #8a5a1c; }}
  .el-fire {{ --z-ink: #a44825; --z-bg: linear-gradient(155deg, #fff4e8, #f5dac2); --z-ring: #c9693b48; }}
  .el-earth {{ --z-ink: #6e591c; --z-bg: linear-gradient(155deg, #faf4df, #eadcb5); --z-ring: #9d7f2e4a; }}
  .el-air {{ --z-ink: #2c5577; --z-bg: linear-gradient(155deg, #edf4fa, #d5e4f0); --z-ring: #4b7da548; }}
  .el-water {{ --z-ink: #5a3c7c; --z-bg: linear-gradient(155deg, #f4eefb, #e1d3f2); --z-ring: #7c5aa348; }}
  .life .zodiac-cell dd {{ display: flex; align-items: center; justify-content: center; }}
  .zodiac-val {{ display: inline-flex; align-items: center; justify-content: center; gap: .36em; max-width: 100%; }}
  .zodiac-val strong {{ font-size: 1.06em; letter-spacing: .04em; color: var(--ink); }}
  .zodiac-ico {{
    width: 1.42em; height: 1.42em; border-radius: 50%; flex: none;
    display: inline-grid; place-items: center;
    background: var(--z-bg); color: var(--z-ink);
    box-shadow: inset 0 0 0 1px var(--z-ring), inset 0 1px 0 #ffffffc0, 0 1px 2px #221b2514;
  }}
  .zodiac-ico .zodiac-svg {{ width: 74%; height: 74%; display: block; }}

  /* wish */
  .wish {{
    margin: 2.8cqi 0 0;
    padding-left: 2.6cqi;
    border-left: 2px solid #96672c88;
    color: #3c3140;
    font-size: calc(clamp(10px, 4.1cqi, 12.5px) * var(--card-font-scale));
    line-height: 1.48;
    overflow-wrap: anywhere;
  }}
  .wish b {{
    display: block;
    font-size: .8em;
    letter-spacing: .16em;
    color: var(--bronze);
    margin-bottom: 1px;
  }}

  /* exact web radar with HTML overlay labels */
  .attributes {{
    flex: 1 0 auto;
    display: flex;
    align-items: center;
    margin: 1.8cqi 0 0;
  }}
  .radar {{
    position: relative;
    flex: 1;
    width: 100%;
    aspect-ratio: 240 / 160;
    margin: 0 auto;
  }}
  .radar svg {{
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }}
  .radar-grid, .radar-axis {{
    fill: none;
    stroke: #221b25;
    stroke-opacity: .13;
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }}
  .radar-limit {{ stroke-opacity: .34; }}
  .radar-shape {{
    fill: #96672c26;
    stroke: #7d5220;
    stroke-width: 1.45;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }}
  .radar-dot {{
    fill: var(--rd, #7d5220);
    stroke: #fffdf6;
    stroke-width: 1;
  }}
  .radar-dot.N {{ fill: #7d5220; }}

  .radar-label {{
    position: absolute;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    white-space: nowrap;
    font-size: calc(clamp(8.5px, 3.6cqi, 11px) * var(--card-font-scale));
    line-height: 1.15;
    color: var(--muted);
    letter-spacing: .06em;
  }}
  .radar-label[data-attribute="0"],
  .radar-label[data-attribute="3"] {{
    flex-direction: row;
    gap: 4px;
  }}
  .radar-readout {{
    display: flex;
    align-items: center;
    gap: 3px;
    letter-spacing: 0;
  }}
  .radar-label b {{
    color: var(--ink);
    font-size: 1.24em;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }}
  .radar-label:not(.N) b {{ color: var(--rd); }}
  .radar-label.UR b {{
    background: linear-gradient(110deg, #e11d74, #e07a00, #0f9d6e, #2563eb, #8b3df0, #e11d74);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }}
  .radar-readout .rarity {{
    font-size: .76em;
    padding: .12em .34em;
    letter-spacing: .03em;
  }}

  /* exact web talents section & full-metallic ability chips */
  .tags-heading {{
    display: flex;
    align-items: center;
    gap: 2.4cqi;
    margin-top: 1.6cqi;
    font-size: calc(clamp(8px, 3.2cqi, 10px) * var(--card-font-scale));
    letter-spacing: .2em;
    color: var(--muted);
  }}
  .tags-heading strong {{ font-weight: 500; }}
  .tags-heading:after {{ content: ""; flex: 1; height: 1px; background: #221b2520; }}

  .tag-row {{
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.8cqi;
    margin-top: 1.8cqi;
  }}
  .tag-row.two {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
  .no-rare {{ margin: 1.4cqi 0 0; color: var(--muted); font-size: 11px; }}

  .ability-tag {{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.5cqi;
    min-width: 0;
    width: 100%;
    padding: 1.3cqi 1.8cqi;
    border-radius: 1.8cqi;
    font-size: calc(clamp(10px, 4.1cqi, 13px) * var(--card-font-scale));
    font-weight: 800;
    line-height: 1.15;
    color: var(--chip-ink);
    background:
      linear-gradient(105deg, transparent 28%, #ffffff75 46%, #ffffff22 52%, transparent 66%),
      var(--chip);
    box-shadow: inset 0 1px 0 #ffffff66, inset 0 -1.5px 0 #00000030, 0 1.5px 3px #0000002e;
    overflow: hidden;
  }}
  .ability-tag.SSR {{ text-shadow: 0 1px 1px #0000004d; }}
  .ability-tag.UR {{ color: #ffffff; text-shadow: 0 1px 2px #00000099; }}
  .ability-tag b {{
    flex: none;
    background: linear-gradient(#00000038, #00000038), var(--chip);
    color: #ffffff;
    text-shadow: 0 1px 1px #00000059;
    padding: .18em .38em;
    border-radius: .32em;
    font-size: .72em;
    letter-spacing: .04em;
    box-shadow: inset 0 0 0 1px #ffffff40, 0 1px 2px #00000033;
  }}
  .ability-tag span {{
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: inherit;
  }}
</style>
</head>
<body>
  <div id="crop-root">
    {header_html}
    <main class="cards-stage">{"".join(cards_html_parts)}</main>
    {footer_html}
  </div>
  <script>{px_engine_js}</script>
  <script>
    (function(){{
      var cards = {px_json};
      if (typeof window.__render100bPortraits === 'function') {{
        window.__render100bPortraits(cards);
      }}
      // Auto-scale card record text if wish/name is extra long so 1:2 card never clips
      document.querySelectorAll('.card').forEach(function(cardEl){{
        var content = cardEl.querySelector('.record-content');
        if (!content || !content.clientHeight) return;
        var last = content.lastElementChild;
        if (!last) return;
        var cs = getComputedStyle(content);
        var limit = content.clientHeight - (parseFloat(cs.paddingBottom) || 0);
        if (last.offsetTop + last.offsetHeight <= limit + 2) return;
        var low = 17, high = 25;
        while (high - low > 1) {{
          var step = Math.floor((low + high) / 2);
          cardEl.style.setProperty('--card-font-scale', Math.max(0.68, step / 25).toFixed(3));
          if (last.offsetTop + last.offsetHeight <= limit + 2) low = step;
          else high = step;
        }}
        cardEl.style.setProperty('--card-font-scale', Math.max(0.68, low / 25).toFixed(3));
      }});
    }})();
  </script>
</body>
</html>"""


def _validate_image_file_header(path: Path) -> None:
    """Reject missing, tiny, or plain-text error files (e.g. 'no available server') before send."""
    if not path.exists() or not path.is_file():
        raise RenderedImageError(f"rendered image missing: {path}")
    size = path.stat().st_size
    if size < MIN_RENDERED_IMAGE_BYTES:
        snippet = ""
        try:
            snippet = path.read_bytes()[:80].decode("utf-8", errors="replace").strip()
        except Exception:
            snippet = ""
        path.unlink(missing_ok=True)
        detail = f": {snippet!r}" if snippet else ""
        raise RenderedImageError(f"rendered output too small ({size} bytes{detail})")
    head = path.read_bytes()[:16]
    if not any(head.startswith(prefix) for prefix in IMAGE_MAGIC_PREFIXES):
        snippet = head.decode("utf-8", errors="replace").strip()
        path.unlink(missing_ok=True)
        raise RenderedImageError(f"rendered output is not an image ({snippet!r})")


def crop_rendered_image(image_path: str) -> str:
    """Validate rendered image and trim pure chroma-key (#ff00ff) margins around #crop-root.

    Raises RenderedImageError (and deletes the corrupt temp file) if the T2I renderer
    returned non-image data such as 'no available server'.
    """
    path = Path(image_path)
    _validate_image_file_header(path)

    try:
        from PIL import Image
    except ImportError:
        return image_path

    try:
        with Image.open(path) as img:
            img.load()
            rgb = img.convert("RGB")
            w, h = rgb.size
            if w < 32 or h < 32:
                raise RenderedImageError(f"rendered image dimensions too small ({w}x{h})")
            px = rgb.load()
            if px is None:
                raise RenderedImageError("failed to access rendered image pixels")

            def is_chroma(r: int, g: int, b: int) -> bool:
                return r >= 242 and g <= 14 and b >= 242

            # Fast scan from each edge using 64-line sampling probes
            left = 0
            while left < w:
                if any(not is_chroma(*px[left, y]) for y in range(0, h, max(1, h // 64))):
                    break
                left += 1
            right = w - 1
            while right > left:
                if any(not is_chroma(*px[right, y]) for y in range(0, h, max(1, h // 64))):
                    break
                right -= 1
            top = 0
            while top < h:
                if any(not is_chroma(*px[x, top]) for x in range(left, right + 1, max(1, (right - left) // 64))):
                    break
                top += 1
            bottom = h - 1
            while bottom > top:
                if any(not is_chroma(*px[x, bottom]) for x in range(left, right + 1, max(1, (right - left) // 64))):
                    break
                bottom -= 1

            # Shave 1px inward on edges that touched chroma to eliminate any subpixel magenta fringe
            if left > 0 and right - left > 4:
                left += 1
            if right < w - 1 and right - left > 4:
                right -= 1
            if top > 0 and bottom - top > 4:
                top += 1
            if bottom < h - 1 and bottom - top > 4:
                bottom -= 1

            needs_crop = right - left >= 32 and bottom - top >= 32 and (
                left > 0 or top > 0 or right < w - 1 or bottom < h - 1
            )
            out_img = rgb.crop((left, top, right + 1, bottom + 1)) if needs_crop else rgb
            out_path = path if path.suffix.lower() == ".png" else path.with_suffix(".png")
            if needs_crop or out_path != path:
                out_img.save(out_path, format="PNG", optimize=True)
                if out_path != path:
                    path.unlink(missing_ok=True)
            return str(out_path)
    except RenderedImageError:
        path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        path.unlink(missing_ok=True)
        raise RenderedImageError(f"failed to decode rendered image: {exc}") from exc
