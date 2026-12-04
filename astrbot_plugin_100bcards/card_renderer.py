from __future__ import annotations

import html
import math
from typing import Any

RARITY_META: dict[int, dict[str, str]] = {
    0: {"key": "N", "label": "常见", "accent": "#8d8678"},
    1: {"key": "R", "label": "稀有", "accent": "#2f62b8"},
    2: {"key": "SR", "label": "超稀有", "accent": "#6b3fc0"},
    3: {"key": "SSR", "label": "极稀有", "accent": "#b77a12"},
    4: {"key": "UR", "label": "至臻", "accent": "#8a63d2"},
}

SCENE_PALETTES: dict[str, tuple[str, str, str]] = {
    "modern": ("#c5d7e8", "#7c8ca1", "#586274"),
    "sakura": ("#f9d9e6", "#d88fae", "#6c506b"),
    "jiangnan": ("#d7e5df", "#7f9d90", "#495d57"),
    "beach": ("#bfe9f7", "#f2d694", "#3d8cb8"),
    "forest": ("#c9e4c5", "#5f9364", "#355a3b"),
    "cyber": ("#24194a", "#6e2ea8", "#18d4e8"),
}

SKY_GRADIENTS: dict[int, tuple[str, str]] = {
    0: ("#87c4f2", "#e8f3ff"),
    1: ("#f08b65", "#ffd99a"),
    2: ("#202247", "#48457a"),
    3: ("#120f2b", "#2d255e"),
}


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


def build_portrait_svg(card: dict[str, Any]) -> str:
    """Render an authentic crisp pixel-art SVG portrait matching 100bcards."""
    avatar = card.get("avatar") or {}
    scene = str(avatar.get("scene") or "modern")
    sky_idx = int(avatar.get("sky") or 0)
    sky_top, sky_bot = SKY_GRADIENTS.get(sky_idx, SKY_GRADIENTS[0])
    sc_mid, sc_hi, sc_ground = SCENE_PALETTES.get(scene, SCENE_PALETTES["modern"])
    serial = html.escape(f"NO.{card.get('id', '')}")
    grad_id = f"sky_{int(card.get('id', 0))}_{int(card.get('groupUid', 0))}"

    stars = ""
    if sky_idx in (2, 3):
        star_pts = [(10, 6), (22, 10), (35, 5), (50, 9), (66, 6), (75, 12), (16, 15), (61, 14)]
        stars = "".join(
            f'<rect x="{x}" y="{y}" width="1" height="1" fill="#fff7d6" opacity="0.88"/>'
            for x, y in star_pts
        )

    # Background pixel silhouette blocks by scene
    if scene == "sakura":
        bg = (
            f'<rect x="0" y="29" width="84" height="15" fill="{sc_ground}"/>'
            f'<rect x="4" y="18" width="14" height="11" fill="{sc_hi}" opacity="0.72"/>'
            f'<rect x="64" y="16" width="16" height="13" fill="{sc_hi}" opacity="0.72"/>'
            f'<rect x="9" y="25" width="3" height="6" fill="#54383b"/>'
            f'<rect x="70" y="25" width="3" height="6" fill="#54383b"/>'
        )
    elif scene == "cyber":
        bg = (
            f'<rect x="0" y="30" width="84" height="14" fill="#171230"/>'
            f'<rect x="4" y="12" width="12" height="18" fill="#2c2257"/>'
            f'<rect x="18" y="17" width="10" height="13" fill="#241b48"/>'
            f'<rect x="58" y="10" width="11" height="20" fill="#2c2257"/>'
            f'<rect x="71" y="15" width="10" height="15" fill="#241b48"/>'
            f'<rect x="6" y="15" width="2" height="2" fill="{sc_ground}"/>'
            f'<rect x="61" y="14" width="2" height="2" fill="#ff5ca8"/>'
            f'<rect x="65" y="18" width="2" height="2" fill="{sc_ground}"/>'
        )
    else:
        bg = (
            f'<rect x="0" y="30" width="84" height="14" fill="{sc_ground}"/>'
            f'<rect x="5" y="16" width="11" height="14" fill="{sc_hi}" opacity="0.78"/>'
            f'<rect x="19" y="21" width="9" height="9" fill="{sc_mid}" opacity="0.75"/>'
            f'<rect x="58" y="14" width="12" height="16" fill="{sc_hi}" opacity="0.78"/>'
            f'<rect x="72" y="19" width="9" height="11" fill="{sc_mid}" opacity="0.75"/>'
        )

    px_grid = avatar.get("pxGrid")
    if isinstance(px_grid, list) and len(px_grid) == 676:
        # 26x26 pixel portrait in warm-gold double pixel frame
        bx, by, sz = 29, 8, 26
        rects = [
            f'<ellipse cx="42" cy="38" rx="12" ry="2.2" fill="#140e1a" opacity="0.34"/>',
            f'<rect x="{bx-2}" y="{by-2}" width="{sz+4}" height="{sz+4}" fill="#221b25"/>',
            f'<rect x="{bx-1}" y="{by-1}" width="{sz+2}" height="{sz+2}" fill="#e8c374"/>',
            f'<rect x="{bx}" y="{by}" width="{sz}" height="{sz}" fill="#1f1833"/>',
        ]
        # Run-length merge horizontal pixels of identical color to keep SVG compact and fast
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
                safe_col = html.escape(str(col))
                rects.append(f'<rect x="{bx + x}" y="{by + y}" width="{end - x}" height="1" fill="{safe_col}"/>')
                x = end
        subject = "".join(rects)
    else:
        # Custom pixel character matching studio colors
        skin = html.escape(str(avatar.get("skin") or "#ffe0c4"))
        hair = html.escape(str(avatar.get("hair") or "#2a2228"))
        cloth = html.escape(str(avatar.get("cloth") or "#3d528c"))
        glasses = bool(avatar.get("glasses"))
        hat = str(avatar.get("hat") or "")
        hat_svg = ""
        if hat:
            hat_svg = '<rect x="35" y="9" width="14" height="3" fill="#e8c374"/><rect x="37" y="7" width="10" height="2" fill="#3d315a"/>'
        glasses_svg = (
            '<rect x="37" y="18" width="4" height="2" fill="none" stroke="#221b25" stroke-width="0.9"/>'
            '<rect x="43" y="18" width="4" height="2" fill="none" stroke="#221b25" stroke-width="0.9"/>'
            '<rect x="41" y="18.6" width="2" height="0.8" fill="#221b25"/>'
            if glasses
            else ""
        )
        subject = (
            '<ellipse cx="42" cy="38" rx="9" ry="2.2" fill="#140e1a" opacity="0.34"/>'
            # legs
            '<rect x="38" y="32" width="3" height="5" fill="#282334"/>'
            '<rect x="43" y="32" width="3" height="5" fill="#282334"/>'
            # torso
            f'<rect x="36" y="23" width="12" height="10" fill="{cloth}"/>'
            '<rect x="36" y="23" width="12" height="1" fill="#ffffff44"/>'
            # arms
            f'<rect x="34" y="24" width="2" height="7" fill="{cloth}"/>'
            f'<rect x="48" y="24" width="2" height="7" fill="{cloth}"/>'
            f'<rect x="34" y="30" width="2" height="2" fill="{skin}"/>'
            f'<rect x="48" y="30" width="2" height="2" fill="{skin}"/>'
            # head & hair
            f'<rect x="36" y="13" width="12" height="10" fill="{skin}"/>'
            f'<rect x="35" y="11" width="14" height="4" fill="{hair}"/>'
            f'<rect x="35" y="14" width="2" height="5" fill="{hair}"/>'
            f'<rect x="47" y="14" width="2" height="5" fill="{hair}"/>'
            # eyes
            '<rect x="38" y="18" width="2" height="2" fill="#221b25"/>'
            '<rect x="44" y="18" width="2" height="2" fill="#221b25"/>'
            f"{glasses_svg}{hat_svg}"
        )

    return (
        f'<svg viewBox="0 0 84 44" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" class="portrait-svg">'
        f'<defs><linearGradient id="{grad_id}" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0%" stop-color="{sky_top}"/><stop offset="100%" stop-color="{sky_bot}"/>'
        f"</linearGradient></defs>"
        f'<rect width="84" height="44" fill="url(#{grad_id})"/>'
        f"{stars}{bg}{subject}"
        f'<text x="3" y="41.5" fill="#ffffff" font-size="3.4" font-weight="700" '
        f'font-family="ui-monospace,Menlo,monospace" opacity="0.92">{serial}</text>'
        f"</svg>"
    )


def build_radar_svg(attributes: list[dict[str, Any]], compact: bool = False) -> str:
    """Render the hexagonal 6-dimension attribute radar matching 100bcards."""
    cx, cy = (110.0, 66.0) if compact else (130.0, 82.0)
    radius = 40.0 if compact else 52.0
    width, height = (220, 132) if compact else (260, 164)
    angles = [-90, -30, 30, 90, 150, 210]

    def pt(angle_deg: float, r: float) -> tuple[float, float]:
        rad = math.radians(angle_deg)
        return cx + math.cos(rad) * r, cy + math.sin(rad) * r

    rings = []
    for ratio in (0.33, 0.66, 1.0):
        pts = " ".join(f"{pt(a, radius * ratio)[0]:.1f},{pt(a, radius * ratio)[1]:.1f}" for a in angles)
        opacity = "0.28" if ratio == 1.0 else "0.13"
        rings.append(f'<polygon points="{pts}" fill="none" stroke="#221b25" stroke-opacity="{opacity}" stroke-width="1"/>')

    axes = "".join(
        f'<line x1="{cx:.1f}" y1="{cy:.1f}" x2="{pt(a, radius)[0]:.1f}" y2="{pt(a, radius)[1]:.1f}" '
        f'stroke="#221b25" stroke-opacity="0.13" stroke-width="1"/>'
        for a in angles
    )

    attrs = attributes[:6]
    shape_pts = []
    dots = []
    labels = []
    label_offset = 17.0 if compact else 21.0

    for idx, attr in enumerate(attrs):
        score = float(attr.get("score", 50))
        norm = max(0.12, min(1.0, score / 115.0))
        x, y = pt(angles[idx], radius * norm)
        shape_pts.append(f"{x:.1f},{y:.1f}")
        tier = int(attr.get("tier", 0))
        dot_color = RARITY_META.get(tier, RARITY_META[0])["accent"] if tier > 0 else "#7d5220"
        dots.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.8" fill="{dot_color}" stroke="#fffdf6" stroke-width="1"/>')

        lx, ly = pt(angles[idx], radius + label_offset)
        anchor = "middle"
        if angles[idx] in (-30, 30):
            anchor = "start"
            lx -= 3
        elif angles[idx] in (150, 210):
            anchor = "end"
            lx += 3
        name = html.escape(str(attr.get("name", "")))
        score_text = str(int(round(score)))
        score_color = dot_color if tier > 0 else "#221b25"
        fs_name = 9.5 if compact else 11
        fs_val = 10.5 if compact else 12
        if angles[idx] in (-90, 90):
            dy = -2 if angles[idx] == -90 else 4
            labels.append(
                f'<text x="{lx:.1f}" y="{ly + dy:.1f}" text-anchor="middle" font-size="{fs_name}" fill="#74697b">'
                f'{name} <tspan font-weight="800" font-size="{fs_val}" fill="{score_color}">{score_text}</tspan></text>'
            )
        else:
            labels.append(
                f'<text x="{lx:.1f}" y="{ly - 2:.1f}" text-anchor="{anchor}" font-size="{fs_name}" fill="#74697b">{name}</text>'
                f'<text x="{lx:.1f}" y="{ly + 11:.1f}" text-anchor="{anchor}" font-size="{fs_val}" font-weight="800" fill="{score_color}">{score_text}</text>'
            )

    poly = (
        f'<polygon points="{" ".join(shape_pts)}" fill="#96672c2b" stroke="#7d5220" stroke-width="1.5" stroke-linejoin="round"/>'
        if shape_pts
        else ""
    )
    return (
        f'<svg viewBox="0 0 {width} {height}" xmlns="http://www.w3.org/2000/svg" class="radar-svg">'
        f'{"".join(rings)}{axes}{poly}{"".join(dots)}{"".join(labels)}</svg>'
    )


def build_draw_template_context(
    result: dict[str, Any],
    sender_name: str,
) -> dict[str, Any]:
    """Build Jinja2 template context for single-card or multi-card stacked collage."""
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
    columns = 1 if single_mode else (2 if unique_count <= 4 else 3)
    canvas_width = 430 if columns == 1 else (820 if columns == 2 else 1140)

    cards_vm = []
    for entry in stacked:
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
                "name": str(card.get("name", "群友")),
                "role": str(card.get("role") or "群友限定"),
                "wish": str(card.get("wish") or ""),
                "birthday": str(card.get("birthday") or ""),
                "mbti": str(card.get("mbti") or ""),
                "score": int(card.get("score", 0)),
                "tier_key": meta["key"],
                "tier_label": meta["label"],
                "is_new": bool(entry["isNew"]),
                "stack_count": int(entry["stackCount"]),
                "portrait_svg": build_portrait_svg(card),
                "radar_svg": build_radar_svg(list(card.get("attributes") or []), compact=not single_mode),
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
        "canvas_width": canvas_width,
    }


def render_draw_html(result: dict[str, Any], sender_name: str) -> str:
    """Render the complete HTML document for single or stacked multi-card pulls."""
    ctx = build_draw_template_context(result, sender_name=sender_name)
    esc = html.escape
    single_mode = ctx["single_mode"]
    columns = ctx["columns"]
    canvas_width = ctx["canvas_width"]

    summary_html = "".join(
        f'<span class="sum-chip {esc(c["key"])}">{esc(c["key"])} ×{int(c["count"])}</span>'
        for c in ctx["summary_chips"]
    )
    if ctx["new_count"] > 0:
        summary_html += f'<span class="sum-chip new-chip">NEW ×{int(ctx["new_count"])}</span>'

    cards_html_parts: list[str] = []
    for c in ctx["cards"]:
        tk = esc(c["tier_key"])
        ghosts = ""
        if c["stack_count"] >= 3:
            ghosts += f'<div class="stack-ghost g2 {tk}"></div>'
        if c["stack_count"] >= 2:
            ghosts += f'<div class="stack-ghost g1 {tk}"></div>'

        badges = ""
        if c["is_new"] or c["stack_count"] > 1:
            inner = ""
            if c["is_new"]:
                inner += '<span class="new-pill">NEW</span>'
            if c["stack_count"] > 1:
                inner += f'<span class="stack-pill">×{int(c["stack_count"])}</span>'
            badges = f'<div class="badges-overlay">{inner}</div>'

        meta_html = ""
        if c["birthday"] or c["mbti"]:
            single_cls = "" if (c["birthday"] and c["mbti"]) else " single"
            cells = ""
            if c["birthday"]:
                cells += f'<div class="meta-cell"><small>生日</small><strong>{esc(c["birthday"])}</strong></div>'
            if c["mbti"]:
                cells += f'<div class="meta-cell mbti"><small>MBTI</small><strong>{esc(c["mbti"])}</strong></div>'
            meta_html = f'<div class="meta-bar{single_cls}">{cells}</div>'

        wish_html = (
            f'<div class="wish"><b>此刻的愿望</b>「{esc(c["wish"])}」</div>'
            if c["wish"]
            else ""
        )

        tags_html = ""
        if c["tags"]:
            pills = "".join(
                f'<span class="ability-pill {esc(t["tier_key"])}"><b>{esc(t["tier_key"])}</b><span>{esc(t["name"])}</span></span>'
                for t in c["tags"]
            )
            tags_html = f'<div class="tags-row">{pills}</div>'

        cards_html_parts.append(
            f'<div class="card-slot">{ghosts}'
            f'<article class="slab {tk}">{badges}'
            f'<div class="portrait-frame">{c["portrait_svg"]}</div>'
            f'<div class="record">'
            f'<div class="name-row">'
            f'<div class="name-wrap"><span class="rarity-badge {tk}">{tk}</span>'
            f'<span class="card-name">{esc(c["name"])}</span></div>'
            f'<span class="card-score">{int(c["score"])}</span>'
            f'</div>'
            f'<div class="card-role">{esc(c["role"])}</div>'
            f'{meta_html}{wish_html}'
            f'<div class="radar-wrap">{c["radar_svg"]}</div>'
            f'{tags_html}'
            f'</div></article></div>'
        )

    dupe_note = " · 重复卡已叠放" if ctx["has_dupes"] else ""
    grid_gap = "0" if single_mode else "22px 18px"
    slot_pad = "" if single_mode else "padding-bottom: 10px; padding-right: 10px;"
    ghost_inset = "0" if single_mode else "0 10px 10px 0"
    rec_pad = "14px 16px 15px" if single_mode else "11px 13px 12px"
    name_fs = "22px" if single_mode else "17px"
    score_fs = "22px" if single_mode else "18px"
    wish_fs = "12px" if single_mode else "11px"
    radar_max = "256px" if single_mode else "214px"

    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: {canvas_width}px;
    padding: 24px 24px 22px;
    font-family: "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, sans-serif;
    color: #221b25;
    background: radial-gradient(120% 80% at 50% 0%, #ffffff 0%, #f5f3ec 46%, #e4e0d5 100%);
  }}
  .board-head {{
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 13px 18px; margin-bottom: 18px; border-radius: 16px;
    background: linear-gradient(150deg, #272053, #191433); color: #f7ecd0;
    box-shadow: inset 0 0 0 1px #f3cf7a66, 0 10px 22px -14px #181036cc;
  }}
  .head-left {{ display: flex; flex-direction: column; gap: 3px; }}
  .head-title {{ display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 800; letter-spacing: .08em; color: #fff6dc; }}
  .head-star {{ color: #ffe293; }}
  .head-sub {{ font-size: 11.5px; color: #d6ccee; letter-spacing: .04em; }}
  .head-chips {{ display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }}
  .sum-chip {{ display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 99px; font-size: 11px; font-weight: 800; letter-spacing: .04em; font-variant-numeric: tabular-nums; }}
  .sum-chip.N {{ background: #e4dccd; color: #5b5246; }}
  .sum-chip.R {{ background: linear-gradient(120deg,#1d4590,#3f78d6); color: #eef6ff; }}
  .sum-chip.SR {{ background: linear-gradient(120deg,#4f2796,#8d5fe0); color: #f8efff; }}
  .sum-chip.SSR {{ background: linear-gradient(120deg,#a86c0d,#f3cf68,#a86c0d); color: #3a2500; }}
  .sum-chip.UR {{ background: linear-gradient(110deg,#ffb3d1,#ffe7a3,#a8f0d2,#a9c8ff,#dcb2ff); color: #2b1c40; }}
  .sum-chip.new-chip {{ background: linear-gradient(108deg, #e0a943, #ffe9a6, #f0b83c); color: #2d1a05; }}
  .grid {{ display: grid; grid-template-columns: repeat({columns}, minmax(0, 1fr)); gap: {grid_gap}; align-items: stretch; }}
  .card-slot {{ position: relative; {slot_pad} }}
  .stack-ghost {{ position: absolute; inset: {ghost_inset}; border-radius: 18px; pointer-events: none; }}
  .stack-ghost.g1 {{ transform: translate(7px, 7px) rotate(1.1deg); opacity: 0.78; }}
  .stack-ghost.g2 {{ transform: translate(13px, 13px) rotate(2.1deg); opacity: 0.48; }}
  .stack-ghost.N {{ background: linear-gradient(160deg,#d8ccb6,#b4a68b); }}
  .stack-ghost.R {{ background: linear-gradient(160deg,#6f9be0,#3562b0); }}
  .stack-ghost.SR {{ background: linear-gradient(160deg,#8f68d6,#5c35a6); }}
  .stack-ghost.SSR {{ background: linear-gradient(150deg,#e7b54a,#a66e10); }}
  .stack-ghost.UR {{ background: linear-gradient(135deg,#f6b4d2,#ffe6a2,#a5ebd0,#b8b5f5); }}
  .slab {{
    position: relative; z-index: 2; height: 100%; border-radius: 18px; padding: 11px;
    display: flex; flex-direction: column; gap: 10px;
    box-shadow: 0 14px 26px -14px rgba(28, 20, 40, 0.42), inset 0 1.5px 0 rgba(255,255,255,0.8);
  }}
  .slab.N {{ background: linear-gradient(160deg,#fdf6e8,#e9dcc5); border: 1.5px solid #bda986; }}
  .slab.R {{ background: linear-gradient(160deg,#e9f3ff,#b7d3fa); border: 1.5px solid #5c8cd8; }}
  .slab.SR {{ background: linear-gradient(160deg,#f3e9ff,#cfb8f7); border: 1.5px solid #8258cf; }}
  .slab.SSR {{ background: linear-gradient(150deg,#fff6cf,#f8d872 56%,#efb347); border: 1.5px solid #c98a1c; }}
  .slab.UR {{ background: linear-gradient(135deg,#ffd9ea,#fff3c9 30%,#d5f7e6 55%,#d6e4ff 78%,#ecd9ff); border: 1.5px solid #9c79dc; }}
  .badges-overlay {{ position: absolute; top: -8px; right: -6px; z-index: 5; display: flex; align-items: center; gap: 5px; }}
  .new-pill {{ padding: 3px 9px; border-radius: 99px; font-size: 10.5px; font-weight: 900; letter-spacing: .1em; color: #2d1a05; background: linear-gradient(108deg, #e0a943, #ffe9a6, #f0b83c); border: 1.5px solid #fff8df; box-shadow: 0 4px 10px -4px rgba(130, 82, 10, 0.65); }}
  .stack-pill {{ padding: 3px 10px; border-radius: 99px; font-size: 12px; font-weight: 900; letter-spacing: .04em; font-variant-numeric: tabular-nums; color: #ffe7a0; background: linear-gradient(180deg, #3d315a, #1d1633); border: 1.5px solid #f3cf7a; box-shadow: 0 6px 12px -4px rgba(24, 16, 48, 0.68); }}
  .portrait-frame {{ border-radius: 12px; overflow: hidden; background: #1f1833; border: 1.5px solid #1c161f; box-shadow: 0 0 0 2px rgba(255,255,255,0.55), inset 0 2px 6px rgba(0,0,0,0.45); }}
  .portrait-svg {{ display: block; width: 100%; height: auto; }}
  .record {{
    flex: 1; display: flex; flex-direction: column; gap: 8px; padding: {rec_pad}; border-radius: 11px;
    background: linear-gradient(180deg, #fbf6ea, #f1e7d3); border: 1.5px solid #1c161f;
    box-shadow: 0 0 0 2px rgba(255,255,255,0.55), inset 0 0 18px rgba(122,90,42,0.12);
  }}
  .slab.SSR .record {{ background: linear-gradient(180deg, #fff9e2, #f6e4b4); }}
  .slab.UR .record {{ background: linear-gradient(135deg, #ffe7f1, #fff6d9 32%, #e2faee 58%, #e2ecff 82%, #f1e6ff); }}
  .name-row {{ display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }}
  .name-wrap {{ display: flex; align-items: center; gap: 7px; min-width: 0; }}
  .rarity-badge {{ flex: none; padding: 3px 8px; border-radius: 6px; font-size: 11px; font-weight: 900; letter-spacing: .06em; }}
  .rarity-badge.N {{ background: #e4dccd; color: #5b5246; }}
  .rarity-badge.R {{ background: linear-gradient(120deg,#1d4590,#3f78d6); color: #eef6ff; }}
  .rarity-badge.SR {{ background: linear-gradient(120deg,#4f2796,#8d5fe0); color: #f8efff; }}
  .rarity-badge.SSR {{ background: linear-gradient(120deg,#a86c0d,#f3cf68,#a86c0d); color: #3a2500; }}
  .rarity-badge.UR {{ background: linear-gradient(110deg,#ffb3d1,#ffe7a3,#a8f0d2,#a9c8ff,#dcb2ff); color: #2b1c40; }}
  .card-name {{ font-size: {name_fs}; font-weight: 800; line-height: 1.15; color: #221b25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
  .card-score {{ flex: none; font-size: {score_fs}; font-weight: 800; font-variant-numeric: tabular-nums; color: #221b25; border-bottom: 2px dotted rgba(34,27,37,0.35); line-height: 1.1; }}
  .card-role {{ font-size: 11px; color: #7b7082; margin-top: -3px; }}
  .meta-bar {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-top: 1px solid rgba(34,27,37,0.14); border-bottom: 1px solid rgba(34,27,37,0.14); padding: 5px 0; text-align: center; }}
  .meta-bar.single {{ grid-template-columns: 1fr; }}
  .meta-cell + .meta-cell {{ border-left: 1px solid rgba(34,27,37,0.12); }}
  .meta-cell small {{ display: block; font-size: 9.5px; color: #7b7082; letter-spacing: .12em; }}
  .meta-cell strong {{ display: block; font-size: 12px; font-weight: 800; color: #221b25; margin-top: 1px; }}
  .meta-cell.mbti strong {{ color: #8a5a1c; letter-spacing: .1em; }}
  .wish {{ padding-left: 9px; border-left: 2.5px solid rgba(150,103,44,0.58); font-size: {wish_fs}; line-height: 1.45; color: #3c3140; }}
  .wish b {{ display: block; font-size: 9.5px; color: #96672c; letter-spacing: .14em; margin-bottom: 2px; }}
  .radar-wrap {{ display: flex; justify-content: center; margin: 2px 0; }}
  .radar-svg {{ width: 100%; max-width: {radar_max}; height: auto; display: block; }}
  .tags-row {{ display: flex; flex-wrap: wrap; gap: 5px; margin-top: auto; padding-top: 4px; border-top: 1px dashed rgba(34,27,37,0.14); }}
  .ability-pill {{ display: inline-flex; align-items: stretch; border-radius: 5px; overflow: hidden; font-size: 10.5px; font-weight: 750; background: rgba(255,255,255,0.75); border: 1px solid rgba(34,27,37,0.16); }}
  .ability-pill b {{ padding: 2px 5px; font-size: 9.5px; }}
  .ability-pill.N b {{ background: #e4dccd; color: #5b5246; }}
  .ability-pill.R b {{ background: linear-gradient(120deg,#1d4590,#3f78d6); color: #eef6ff; }}
  .ability-pill.SR b {{ background: linear-gradient(120deg,#4f2796,#8d5fe0); color: #f8efff; }}
  .ability-pill.SSR b {{ background: linear-gradient(120deg,#a86c0d,#f3cf68,#a86c0d); color: #3a2500; }}
  .ability-pill.UR b {{ background: linear-gradient(110deg,#ffb3d1,#ffe7a3,#a8f0d2,#a9c8ff,#dcb2ff); color: #2b1c40; }}
  .ability-pill span {{ padding: 2px 6px; color: #221b25; }}
  .board-foot {{ margin-top: 16px; padding: 10px 14px; border-radius: 12px; background: #fffdf8; border: 1px solid #dfd1b6; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 11.5px; color: #6b5b40; }}
  .foot-sync {{ color: #246842; font-weight: 750; }}
  .foot-quota {{ font-variant-numeric: tabular-nums; font-weight: 700; color: #221b25; }}
</style>
</head>
<body>
  <header class="board-head">
    <div class="head-left">
      <div class="head-title"><span class="head-star">✦</span><span>1000亿分之一 · 群友限定</span></div>
      <div class="head-sub">{esc(ctx["sender_name"])}（{esc(ctx["username"])}） · 本次抽取 {int(ctx["total_pulls"])} 次{dupe_note}</div>
    </div>
    <div class="head-chips">{summary_html}</div>
  </header>
  <main class="grid">{"".join(cards_html_parts)}</main>
  <footer class="board-foot">
    <span class="foot-sync">✓ 已实时同步至网页图鉴（不消耗网页卡包库存）</span>
    <span class="foot-quota">今日免费余量 {int(ctx["remaining"])} / {int(ctx["daily_limit"])} · 群友池 {int(ctx["pool_size"])} 人</span>
  </footer>
</body>
</html>"""


DRAW_HTML_TEMPLATE = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: {{ canvas_width }}px;
    padding: 24px 24px 22px;
    font-family: "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, sans-serif;
    color: #221b25;
    background:
      radial-gradient(120% 80% at 50% 0%, #ffffff 0%, #f5f3ec 46%, #e4e0d5 100%);
  }
  .board-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 13px 18px;
    margin-bottom: 18px;
    border-radius: 16px;
    background: linear-gradient(150deg, #272053, #191433);
    color: #f7ecd0;
    box-shadow: inset 0 0 0 1px #f3cf7a66, 0 10px 22px -14px #181036cc;
  }
  .head-left { display: flex; flex-direction: column; gap: 3px; }
  .head-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    font-weight: 800;
    letter-spacing: .08em;
    color: #fff6dc;
  }
  .head-star { color: #ffe293; }
  .head-sub {
    font-size: 11.5px;
    color: #d6ccee;
    letter-spacing: .04em;
  }
  .head-chips {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
  }
  .sum-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 9px;
    border-radius: 99px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: .04em;
    font-variant-numeric: tabular-nums;
  }
  .sum-chip.N { background: #e4dccd; color: #5b5246; }
  .sum-chip.R { background: linear-gradient(120deg,#1d4590,#3f78d6); color: #eef6ff; }
  .sum-chip.SR { background: linear-gradient(120deg,#4f2796,#8d5fe0); color: #f8efff; }
  .sum-chip.SSR { background: linear-gradient(120deg,#a86c0d,#f3cf68,#a86c0d); color: #3a2500; }
  .sum-chip.UR { background: linear-gradient(110deg,#ffb3d1,#ffe7a3,#a8f0d2,#a9c8ff,#dcb2ff); color: #2b1c40; }
  .sum-chip.new-chip {
    background: linear-gradient(108deg, #e0a943, #ffe9a6, #f0b83c);
    color: #2d1a05;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat({{ columns }}, minmax(0, 1fr));
    gap: {% if single_mode %}0{% else %}22px 18px{% endif %};
    align-items: stretch;
  }

  .card-slot {
    position: relative;
    {% if not single_mode %}padding-bottom: 8px; padding-right: 8px;{% endif %}
  }
  .stack-ghost {
    position: absolute;
    inset: 0 {% if not single_mode %}8px 8px{% else %}0 0{% endif %} 0;
    border-radius: 18px;
    pointer-events: none;
  }
  .stack-ghost.g1 {
    transform: translate(6px, 6px) rotate(1.1deg);
    opacity: 0.72;
  }
  .stack-ghost.g2 {
    transform: translate(11px, 11px) rotate(2.1deg);
    opacity: 0.45;
  }
  .stack-ghost.N { background: linear-gradient(160deg,#d8ccb6,#b4a68b); }
  .stack-ghost.R { background: linear-gradient(160deg,#6f9be0,#3562b0); }
  .stack-ghost.SR { background: linear-gradient(160deg,#8f68d6,#5c35a6); }
  .stack-ghost.SSR { background: linear-gradient(150deg,#e7b54a,#a66e10); }
  .stack-ghost.UR { background: linear-gradient(135deg,#f6b4d2,#ffe6a2,#a5ebd0,#b8b5f5); }

  .slab {
    position: relative;
    z-index: 2;
    border-radius: 18px;
    padding: 11px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    box-shadow: 0 14px 26px -14px rgba(28, 20, 40, 0.42), inset 0 1.5px 0 rgba(255,255,255,0.8);
  }
  .slab.N { background: linear-gradient(160deg,#fdf6e8,#e9dcc5); border: 1.5px solid #bda986; }
  .slab.R { background: linear-gradient(160deg,#e9f3ff,#b7d3fa); border: 1.5px solid #5c8cd8; }
  .slab.SR { background: linear-gradient(160deg,#f3e9ff,#cfb8f7); border: 1.5px solid #8258cf; }
  .slab.SSR { background: linear-gradient(150deg,#fff6cf,#f8d872 56%,#efb347); border: 1.5px solid #c98a1c; }
  .slab.UR { background: linear-gradient(135deg,#ffd9ea,#fff3c9 30%,#d5f7e6 55%,#d6e4ff 78%,#ecd9ff); border: 1.5px solid #9c79dc; }

  .badges-overlay {
    position: absolute;
    top: -8px;
    right: -6px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .new-pill {
    padding: 3px 9px;
    border-radius: 99px;
    font-size: 10.5px;
    font-weight: 900;
    letter-spacing: .1em;
    color: #2d1a05;
    background: linear-gradient(108deg, #e0a943, #ffe9a6, #f0b83c);
    border: 1.5px solid #fff8df;
    box-shadow: 0 4px 10px -4px rgba(130, 82, 10, 0.65);
  }
  .stack-pill {
    padding: 3px 10px;
    border-radius: 99px;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .04em;
    font-variant-numeric: tabular-nums;
    color: #ffe7a0;
    background: linear-gradient(180deg, #3d315a, #1d1633);
    border: 1.5px solid #f3cf7a;
    box-shadow: 0 6px 12px -4px rgba(24, 16, 48, 0.68);
  }

  .portrait-frame {
    border-radius: 12px;
    overflow: hidden;
    background: #1f1833;
    border: 1.5px solid #1c161f;
    box-shadow: 0 0 0 2px rgba(255,255,255,0.55), inset 0 2px 6px rgba(0,0,0,0.45);
  }
  .portrait-svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .record {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: {% if single_mode %}14px 16px 15px{% else %}11px 13px 12px{% endif %};
    border-radius: 11px;
    background: linear-gradient(180deg, #fbf6ea, #f1e7d3);
    border: 1.5px solid #1c161f;
    box-shadow: 0 0 0 2px rgba(255,255,255,0.55), inset 0 0 18px rgba(122,90,42,0.12);
  }
  .slab.SSR .record { background: linear-gradient(180deg, #fff9e2, #f6e4b4); }
  .slab.UR .record { background: linear-gradient(135deg, #ffe7f1, #fff6d9 32%, #e2faee 58%, #e2ecff 82%, #f1e6ff); }

  .name-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }
  .name-wrap {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }
  .rarity-badge {
    flex: none;
    padding: 3px 8px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 900;
    letter-spacing: .06em;
  }
  .rarity-badge.N { background: #e4dccd; color: #5b5246; }
  .rarity-badge.R { background: linear-gradient(120deg,#1d4590,#3f78d6); color: #eef6ff; }
  .rarity-badge.SR { background: linear-gradient(120deg,#4f2796,#8d5fe0); color: #f8efff; }
  .rarity-badge.SSR { background: linear-gradient(120deg,#a86c0d,#f3cf68,#a86c0d); color: #3a2500; }
  .rarity-badge.UR { background: linear-gradient(110deg,#ffb3d1,#ffe7a3,#a8f0d2,#a9c8ff,#dcb2ff); color: #2b1c40; }

  .card-name {
    font-size: {% if single_mode %}22px{% else %}17px{% endif %};
    font-weight: 800;
    line-height: 1.15;
    color: #221b25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .card-score {
    flex: none;
    font-size: {% if single_mode %}22px{% else %}18px{% endif %};
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: #221b25;
    border-bottom: 2px dotted rgba(34,27,37,0.35);
    line-height: 1.1;
  }
  .card-role {
    font-size: 11px;
    color: #7b7082;
    margin-top: -3px;
  }

  .meta-bar {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    border-top: 1px solid rgba(34,27,37,0.14);
    border-bottom: 1px solid rgba(34,27,37,0.14);
    padding: 5px 0;
    text-align: center;
  }
  .meta-bar.single { grid-template-columns: 1fr; }
  .meta-cell + .meta-cell { border-left: 1px solid rgba(34,27,37,0.12); }
  .meta-cell small { display: block; font-size: 9.5px; color: #7b7082; letter-spacing: .12em; }
  .meta-cell strong { display: block; font-size: 12px; font-weight: 800; color: #221b25; margin-top: 1px; }
  .meta-cell.mbti strong { color: #8a5a1c; letter-spacing: .1em; }

  .wish {
    padding-left: 9px;
    border-left: 2.5px solid rgba(150,103,44,0.58);
    font-size: {% if single_mode %}12px{% else %}11px{% endif %};
    line-height: 1.45;
    color: #3c3140;
  }
  .wish b {
    display: block;
    font-size: 9.5px;
    color: #96672c;
    letter-spacing: .14em;
    margin-bottom: 2px;
  }

  .radar-wrap {
    display: flex;
    justify-content: center;
    margin: 2px 0;
  }
  .radar-svg {
    width: 100%;
    max-width: {% if single_mode %}256px{% else %}214px{% endif %};
    height: auto;
    display: block;
  }

  .tags-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: auto;
    padding-top: 4px;
    border-top: 1px dashed rgba(34,27,37,0.14);
  }
  .ability-pill {
    display: inline-flex;
    align-items: stretch;
    border-radius: 5px;
    overflow: hidden;
    font-size: 10.5px;
    font-weight: 750;
    background: rgba(255,255,255,0.75);
    border: 1px solid rgba(34,27,37,0.16);
  }
  .ability-pill b {
    padding: 2px 5px;
    font-size: 9.5px;
  }
  .ability-pill.N b { background: #e4dccd; color: #5b5246; }
  .ability-pill.R b { background: linear-gradient(120deg,#1d4590,#3f78d6); color: #eef6ff; }
  .ability-pill.SR b { background: linear-gradient(120deg,#4f2796,#8d5fe0); color: #f8efff; }
  .ability-pill.SSR b { background: linear-gradient(120deg,#a86c0d,#f3cf68,#a86c0d); color: #3a2500; }
  .ability-pill.UR b { background: linear-gradient(110deg,#ffb3d1,#ffe7a3,#a8f0d2,#a9c8ff,#dcb2ff); color: #2b1c40; }
  .ability-pill span { padding: 2px 6px; color: #221b25; }

  .board-foot {
    margin-top: 16px;
    padding: 10px 14px;
    border-radius: 12px;
    background: #fffdf8;
    border: 1px solid #dfd1b6;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 11.5px;
    color: #6b5b40;
  }
  .foot-sync { color: #246842; font-weight: 750; }
  .foot-quota { font-variant-numeric: tabular-nums; font-weight: 700; color: #221b25; }
</style>
</head>
<body>
  <header class="board-head">
    <div class="head-left">
      <div class="head-title"><span class="head-star">✦</span><span>1000亿分之一 · 群友限定</span></div>
      <div class="head-sub">{{ sender_name }}（{{ username }}） · 本次抽取 {{ total_pulls }} 次{% if has_dupes %} · 重复卡已叠放{% endif %}</div>
    </div>
    <div class="head-chips">
      {% for chip in summary_chips %}
        <span class="sum-chip {{ chip.key }}">{{ chip.key }} ×{{ chip.count }}</span>
      {% endfor %}
      {% if new_count > 0 %}
        <span class="sum-chip new-chip">NEW ×{{ new_count }}</span>
      {% endif %}
    </div>
  </header>

  <main class="grid">
    {% for c in cards %}
      <div class="card-slot">
        {% if c.stack_count >= 3 %}<div class="stack-ghost g2 {{ c.tier_key }}"></div>{% endif %}
        {% if c.stack_count >= 2 %}<div class="stack-ghost g1 {{ c.tier_key }}"></div>{% endif %}
        <article class="slab {{ c.tier_key }}">
          {% if c.is_new or c.stack_count > 1 %}
            <div class="badges-overlay">
              {% if c.is_new %}<span class="new-pill">NEW</span>{% endif %}
              {% if c.stack_count > 1 %}<span class="stack-pill">×{{ c.stack_count }}</span>{% endif %}
            </div>
          {% endif %}
          <div class="portrait-frame">{{ c.portrait_svg | safe }}</div>
          <div class="record">
            <div class="name-row">
              <div class="name-wrap">
                <span class="rarity-badge {{ c.tier_key }}">{{ c.tier_key }}</span>
                <span class="card-name">{{ c.name }}</span>
              </div>
              <span class="card-score">{{ c.score }}</span>
            </div>
            <div class="card-role">{{ c.role }}</div>

            {% if c.birthday or c.mbti %}
              <div class="meta-bar {% if not (c.birthday and c.mbti) %}single{% endif %}">
                {% if c.birthday %}
                  <div class="meta-cell"><small>生日</small><strong>{{ c.birthday }}</strong></div>
                {% endif %}
                {% if c.mbti %}
                  <div class="meta-cell mbti"><small>MBTI</small><strong>{{ c.mbti }}</strong></div>
                {% endif %}
              </div>
            {% endif %}

            {% if c.wish %}
              <div class="wish"><b>此刻的愿望</b>「{{ c.wish }}」</div>
            {% endif %}

            <div class="radar-wrap">{{ c.radar_svg | safe }}</div>

            {% if c.tags %}
              <div class="tags-row">
                {% for t in c.tags %}
                  <span class="ability-pill {{ t.tier_key }}"><b>{{ t.tier_key }}</b><span>{{ t.name }}</span></span>
                {% endfor %}
              </div>
            {% endif %}
          </div>
        </article>
      </div>
    {% endfor %}
  </main>

  <footer class="board-foot">
    <span class="foot-sync">✓ 已实时同步至网页图鉴（不消耗网页卡包库存）</span>
    <span class="foot-quota">今日免费余量 {{ remaining }} / {{ daily_limit }} · 群友池 {{ pool_size }} 人</span>
  </footer>
</body>
</html>
"""
