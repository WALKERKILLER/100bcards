#!/usr/bin/env python3
"""Build the complete Honor of Kings skin catalog (src/data/hok-skins.json).

Combines:
  1. Official hero & skin index (pvp.qq.com/web201605/js/herolist.json)
  2. Official skin spotlight taglines, combat profiles & voice lines (pvp.qq.com / game.gtimg.cn)
  3. Structured community skin metadata (lengyibai/wzry-database)
  4. Extracted real color palettes from official skin artwork (palettes.json)
  5. Hand-authored 122-hero pixel skeletons + curated 2024-2026 rarity/tag & flagship overrides
"""
import json
import os
import re
from collections import Counter
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = os.environ.get("HOK_RAW_DIR", str(ROOT_DIR / ".cache" / "hok_raw"))
DB_DIR = os.path.join(RAW_DIR, "wzry_db")
OUT_PATH = str(ROOT_DIR / "src" / "data" / "hok-skins.json")

def norm(s: str) -> str:
    return re.sub(r"[\s·•●・\-—_：:]+", "", s or "")

def load_db(name: str):
    with open(os.path.join(DB_DIR, name), encoding="utf-8") as f:
        return json.load(f)["data"]

# Lane mapping from primary hero_type / roles
HERO_LANE_OVERRIDE = {
    105: "游走", 107: "打野", 108: "游走", 113: "游走", 114: "游走", 116: "打野",
    117: "对抗路", 118: "游走", 120: "对抗路", 121: "对抗路", 123: "对抗路", 126: "对抗路",
    128: "对抗路", 129: "打野", 130: "打野", 131: "打野", 134: "对抗路", 135: "对抗路",
    137: "打野", 139: "对抗路", 140: "对抗路", 144: "对抗路", 146: "打野", 149: "对抗路",
    150: "打野", 153: "打野", 154: "对抗路", 157: "中路", 162: "打野", 163: "打野",
    166: "对抗路", 167: "打野", 168: "游走", 170: "打野", 171: "游走", 172: "对抗路",
    173: "发育路", 175: "游走", 178: "对抗路", 180: "对抗路", 183: "打野", 184: "游走",
    186: "游走", 187: "游走", 189: "游走", 191: "游走", 193: "打野", 194: "游走",
    195: "打野", 198: "打野", 501: "游走", 502: "打野", 503: "对抗路", 505: "游走",
    506: "打野", 507: "对抗路", 509: "游走", 510: "对抗路", 511: "对抗路", 514: "对抗路",
    517: "打野", 518: "对抗路", 522: "打野", 525: "游走", 527: "对抗路", 528: "打野",
    529: "打野", 531: "打野", 533: "打野", 534: "游走", 536: "对抗路", 537: "对抗路",
    538: "打野", 542: "打野", 544: "对抗路", 550: "游走", 558: "打野", 563: "中路",
    564: "对抗路", 577: "游走", 159: "游走",
}
TYPE_TO_LANE = {1: "对抗路", 2: "中路", 3: "对抗路", 4: "打野", 5: "发育路", 6: "游走"}

# 123 Hero pixel skeletons:
# (female, head, body, item, hat, back, skinTone, defaultScene)
HERO_SKELETONS = {
    105: (False, "bald",    "armor", "hammer",     None,       "cape",   "#e4b894", "rift"),      # 廉颇
    106: (True,  "bun",     "dress", "fan",        "flower",   None,     "#ffe2cc", "changan"),   # 小乔
    107: (False, "topknot", "armor", "halberd",    None,       "cape",   "#f6d2b4", "rift"),      # 赵云
    108: (False, "helmet",  "armor", "orb",        "visor",    "mechWing","#a8b4c4","cyber"),     # 墨子
    109: (True,  "bob",     "dress", "orb",        "foxEars",  None,     "#ffe4d0", "changan"),   # 妲己
    110: (False, "topknot", "robe",  "sword",      "crown",    "swords", "#f8d8bc", "changan"),   # 嬴政
    111: (True,  "tails",   "shirt", "gun",        "ribbonHat",None,     "#ffe0c8", "rift"),      # 孙尚香
    112: (False, "short",   "armor", "gun",        "visor",    None,     "#f6e0b8", "cyber"),     # 鲁班七号
    113: (False, "long",    "robe",  "scroll",     None,       "ribbon", "#f8d8bc", "china"),     # 庄周
    114: (False, "short",   "armor", "hammer",     "visor",    None,     "#f8d8bc", "rift"),      # 刘禅
    115: (False, "short",   "shirt", "lute",       None,       None,     "#f6d2b4", "changan"),   # 高渐离
    116: (True,  "short",   "armor", "dagger",     None,       None,     "#f8d4bc", "changan"),   # 阿轲
    117: (True,  "crop",    "armor", "hammer",     None,       None,     "#edc09c", "rift"),      # 钟无艳
    118: (False, "short",   "robe",  "orb",        "tiara",    "wings",  "#ffe2cc", "changan"),   # 孙膑
    119: (False, "hood",    "robe",  "orb",        None,       None,     "#e8d4cc", "medieval"),  # 扁鹊
    167: (False, "short",   "armor", "staff",      "crown",    "cape",   "#e4b484", "china"),     # 孙悟空
    120: (False, "helmet",  "armor", "halberd",    "horns",    "cape",   "#d8c8cc", "rift"),      # 白起
    121: (True,  "bun",     "sash",  "orb",        "crown",    "ribbon", "#fce0dc", "changan"),   # 芈月
    123: (False, "helmet",  "armor", "halberd",    "plume",    "cape",   "#edc29e", "rift"),      # 吕布
    124: (False, "topknot", "robe",  "fan",        None,       "cape",   "#f8d6ba", "changan"),   # 周瑜
    126: (False, "short",   "armor", "greatsword", None,       "cape",   "#eab894", "rift"),      # 夏侯惇
    127: (True,  "long",    "sash",  "orb",        "tiara",    "ribbon", "#ffe4d4", "china"),     # 甄姬
    128: (False, "topknot", "armor", "greatsword", "crown",    "cape",   "#ecc09c", "rift"),      # 曹操
    129: (False, "helmet",  "armor", "hammer",     "horns",    None,     "#deb08c", "rift"),      # 典韦
    130: (False, "topknot", "sash",  "sword",      None,       None,     "#f0c8a4", "japan"),     # 宫本武藏
    131: (False, "topknot", "robe",  "sword",      None,       "ribbon", "#fce0c8", "changan"),   # 李白
    132: (False, "short",   "suit",  "gun",        "fedora",   "cape",   "#f6d2b4", "medieval"),  # 马可波罗
    133: (False, "topknot", "robe",  "scroll",     "ribbonHat",None,     "#f8d6ba", "changan"),   # 狄仁杰
    134: (False, "bald",    "sash",  "orb",        None,       "halo",   "#edc09c", "china"),     # 达摩
    135: (False, "topknot", "armor", "greatsword", "crown",    "cape",   "#ebb890", "rift"),      # 项羽
    136: (True,  "bun",     "robe",  "orb",        "crown",    "halo",   "#ffe0cc", "changan"),   # 武则天
    139: (False, "topknot", "robe",  "lantern",    "conical",  None,     "#e8bc98", "china"),     # 老夫子
    140: (False, "helmet",  "armor", "halberd",    None,       "cape",   "#e4ae88", "rift"),      # 关羽
    141: (True,  "long",    "sash",  "orb",        "flower",   "ribbon", "#ffe4d4", "changan"),   # 貂蝉
    142: (True,  "tails",   "dress", "lantern",    "ribbonHat",None,     "#ffe2cc", "medieval"),  # 安琪拉
    144: (False, "bald",    "bare",  "hammer",     None,       None,     "#e6b48e", "changan"),   # 程咬金
    146: (True,  "long",    "armor", "sword",      "tiara",    None,     "#ffe0d0", "rift"),      # 露娜
    148: (False, "long",    "robe",  "staff",      "crown",    "halo",   "#f0d0b4", "china"),     # 姜子牙
    149: (False, "short",   "armor", "sword",      "crown",    "cape",   "#f0c8a8", "rift"),      # 刘邦
    150: (False, "topknot", "armor", "halberd",    None,       "cape",   "#f8d6ba", "rift"),      # 韩信
    152: (True,  "long",    "dress", "staff",      "tiara",    "ribbon", "#ffe6dc", "china"),     # 王昭君
    153: (False, "hood",    "armor", "dagger",     "visor",    "cape",   "#ecc4a8", "arab"),      # 兰陵王
    154: (True,  "topknot", "armor", "greatsword", None,       "cape",   "#f8d4b8", "rift"),      # 花木兰
    156: (False, "short",   "robe",  "scroll",     None,       None,     "#fce0c8", "changan"),   # 张良
    157: (True,  "tails",   "sash",  "fan",        "ribbonHat",None,     "#ffe2cc", "japan"),     # 不知火舞
    162: (True,  "long",    "sash",  "dagger",     "ribbonHat","wings",  "#ffe2cc", "japan"),     # 娜可露露
    163: (False, "topknot", "sash",  "sword",      None,       None,     "#f6d8c0", "japan"),     # 橘右京
    166: (False, "short",   "armor", "greatsword", "crown",    "cape",   "#f6d2b4", "medieval"),  # 亚瑟
    168: (False, "helmet",  "armor", "hammer",     "horns",    None,     "#c88a64", "rift"),      # 牛魔
    169: (False, "short",   "armor", "bow",        "haloCrown","halo",   "#f6d2b4", "rift"),      # 后羿
    170: (False, "short",   "shirt", "gun",        "conical",  None,     "#f0c6a2", "changan"),   # 刘备
    171: (False, "helmet",  "armor", "halberd",    "horns",    None,     "#d89c78", "rift"),      # 张飞
    173: (False, "short",   "shirt", "dagger",     "catEars",  None,     "#ffe0c4", "changan"),   # 李元芳
    174: (True,  "long",    "sash",  "bow",        "tiara",    "ribbon", "#ffe0cc", "china"),     # 虞姬
    175: (False, "helmet",  "armor", "orb",        "horns",    "cape",   "#6a7898", "changan"),   # 钟馗
    178: (False, "topknot", "armor", "halberd",    "haloCrown","cape",   "#f4d0b2", "changan"),   # 杨戬
    183: (True,  "helmet",  "armor", "halberd",    "tiara",    "wings",  "#ffe0cc", "medieval"),  # 雅典娜
    184: (True,  "bun",     "dress", "lute",       "flower",   None,     "#ffe4d0", "changan"),   # 蔡文姬
    186: (False, "hood",    "robe",  "lantern",    None,       None,     "#d8c8b0", "china"),     # 太乙真人
    180: (False, "bun",     "armor", "halberd",    "ribbonHat","ribbon", "#fad6b8", "china"),     # 哪吒
    190: (False, "short",   "robe",  "fan",        None,       "cape",   "#fce0cc", "changan"),   # 诸葛亮
    192: (False, "bald",    "armor", "gun",        "helmet",   None,     "#e6b692", "rift"),      # 黄忠
    191: (True,  "long",    "sash",  "lantern",    "flower",   "ribbon", "#ffe4d4", "china"),     # 大乔
    187: (False, "long",    "robe",  "orb",        "horns",    "halo",   "#c4b8dc", "changan"),   # 东皇太一
    182: (False, "helmet",  "armor", "sword",      None,       "swords", "#e8ccb8", "rift"),      # 干将莫邪
    189: (False, "hood",    "robe",  "staff",      "horns",    None,     "#d8e0c8", "china"),     # 鬼谷子
    193: (False, "short",   "armor", "greatsword", None,       "cape",   "#f4d0b6", "rift"),      # 铠
    196: (False, "short",   "shirt", "gun",        "foxEars",  "cape",   "#f6d4b8", "arab"),      # 百里守约
    195: (False, "short",   "shirt", "dagger",     "foxEars",  None,     "#f8d6ba", "arab"),      # 百里玄策
    194: (False, "short",   "armor", "hammer",     None,       None,     "#e4b48e", "arab"),      # 苏烈
    198: (False, "afro",    "wrap",  "orb",        "catEars",  None,     "#f6d8e4", "china"),     # 梦奇
    179: (True,  "long",    "robe",  "orb",        "haloCrown","halo",   "#e8dcf4", "china"),     # 女娲
    501: (False, "long",    "robe",  "orb",        "flower",   "ribbon", "#fce2d0", "changan"),   # 明世隐
    199: (True,  "long",    "dress", "umbrella",   "bunnyEars","ribbon", "#ffe4d0", "changan"),   # 公孙离
    176: (True,  "bun",     "sash",  "lute",       "flower",   "ribbon", "#ffe4d4", "changan"),   # 杨玉环
    502: (False, "short",   "shirt", "orb",        None,       None,     "#f0c4a0", "changan"),   # 裴擒虎
    197: (False, "topknot", "robe",  "orb",        None,       None,     "#fce2d0", "changan"),   # 弈星
    503: (False, "short",   "armor", "hammer",     None,       None,     "#eec29e", "medieval"),  # 狂铁
    504: (True,  "bob",     "suit",  "staff",      "visor",    "cape",   "#ffe0cc", "medieval"),  # 米莱狄
    125: (False, "topknot", "robe",  "fan",        None,       "ribbon", "#fce0cc", "changan"),   # 元歌
    510: (False, "short",   "armor", "hammer",     None,       "cape",   "#f4caa8", "oceania"),   # 孙策
    137: (False, "long",    "robe",  "dagger",     None,       "cape",   "#dcd4e4", "changan"),   # 司马懿
    509: (False, "helmet",  "armor", "shield",     "visor",    None,     "#b8a890", "arab"),      # 盾山
    508: (True,  "long",    "sash",  "bow",        "tiara",    "ribbon", "#ffe2cc", "arab"),      # 伽罗
    312: (False, "short",   "shirt", "orb",        "catEars",  None,     "#f8d6ba", "changan"),   # 沈梦溪
    507: (False, "long",    "armor", "greatsword", "crown",    "cape",   "#f4d0b4", "changan"),   # 李信
    513: (True,  "topknot", "robe",  "scroll",     None,       "ribbon", "#ffe2cc", "changan"),   # 上官婉儿
    515: (True,  "long",    "sash",  "orb",        "bunnyEars","ribbon", "#ffe8e0", "china"),     # 嫦娥
    511: (False, "short",   "bare",  "hammer",     "catEars",  None,     "#f2c2a8", "china"),     # 猪八戒
    529: (False, "short",   "armor", "hammer",     "haloCrown","halo",   "#e4b28a", "china"),     # 盘古
    505: (True,  "bob",     "dress", "staff",      "horns",    None,     "#ffe4d4", "china"),     # 瑶
    506: (False, "long",    "sash",  "dagger",     None,       "wings",  "#fce2d0", "china"),     # 云中君
    522: (False, "short",   "robe",  "sword",      None,       "cape",   "#fce0c8", "changan"),   # 曜
    518: (False, "topknot", "armor", "halberd",    None,       "cape",   "#f4d0b2", "rift"),      # 马超
    523: (True,  "long",    "dress", "orb",        "flower",   "ribbon", "#ffe4d4", "china"),     # 西施
    525: (False, "short",   "suit",  "orb",        "visor",    "mechWing","#f0ccb0","cyber"),     # 鲁班大师
    524: (False, "short",   "armor", "gun",        "visor",    None,     "#f6d2b4", "rift"),      # 蒙犽
    531: (True,  "bob",     "shirt", "dagger",     None,       "swords", "#ffe2d4", "cyber"),     # 镜
    527: (False, "helmet",  "armor", "halberd",    "plume",    "cape",   "#e8ba94", "rift"),      # 蒙恬
    533: (True,  "bun",     "wrap",  "orb",        "catEars",  None,     "#ffe0c4", "china"),     # 阿古朵
    536: (True,  "long",    "suit",  "sword",      "tiara",    "cape",   "#ffe4d4", "medieval"),  # 夏洛特
    528: (False, "short",   "shirt", "dagger",     None,       "cape",   "#f4d2bc", "oceania"),   # 澜
    537: (False, "short",   "robe",  "orb",        "crown",    "halo",   "#f0ccb4", "changan"),   # 司空震
    155: (True,  "long",    "dress", "bow",        "flower",   "wings",  "#ffe8dc", "medieval"),  # 艾琳
    538: (True,  "topknot", "sash",  "halberd",    "ribbonHat",None,     "#ffe2cc", "changan"),   # 云缨
    540: (False, "bald",    "robe",  "staff",      "haloCrown","halo",   "#f4d4b8", "china"),     # 金蝉
    542: (False, "short",   "sash",  "dagger",     "tiara",    None,     "#f6d2b4", "arab"),      # 暃
    534: (False, "short",   "robe",  "sword",      "flower",   "cape",   "#fce0c8", "china"),     # 桑启
    548: (True,  "short",   "shirt", "gun",        "visor",    None,     "#f0c4a0", "arab"),      # 戈娅
    521: (True,  "long",    "sash",  "orb",        "tiara",    "halo",   "#f8e4f0", "arab"),      # 海月
    544: (False, "topknot", "robe",  "orb",        None,       "ribbon", "#f8d8be", "changan"),   # 赵怀真
    545: (False, "short",   "suit",  "gun",        None,       "cape",   "#f0c6a4", "oceania"),   # 莱西奥
    564: (True,  "short",   "shirt", "orb",        "ribbonHat",None,     "#ffe0c4", "changan"),   # 姬小满
    514: (False, "short",   "shirt", "sword",      None,       "cape",   "#fce0cc", "medieval"),  # 亚连
    159: (True,  "long",    "dress", "orb",        "tiara",    "ribbon", "#ffe6dc", "oceania"),   # 朵莉亚
    563: (False, "short",   "suit",  "staff",      None,       "cape",   "#fce0cc", "medieval"),  # 海诺
    517: (False, "long",    "robe",  "halberd",    "horns",    "ribbon", "#f4e0dc", "china"),     # 大司命
    577: (True,  "bun",     "sash",  "lantern",    "ribbonHat","ribbon", "#ffe4d4", "china"),     # 少司缘
    558: (True,  "long",    "sash",  "dagger",     "plume",    "wings",  "#ffe2d4", "china"),     # 影
    177: (False, "short",   "armor", "bow",        "horns",    "cape",   "#ecc09c", "rift"),      # 苍
    550: (False, "short",   "robe",  "orb",        "ribbonHat",None,     "#fce0c8", "changan"),   # 空空儿
    172: (True,  "long",    "armor", "halberd",    "horns",    "swords", "#fce0d0", "china"),     # 蚩奼
}

# Explicit UR skins (荣耀典藏 / 珍品无双 / 无双限定 / 珍品传说) -> (tier, tag, series)
EXACT_SKIN_TIERS = {
    # 珍品无双
    (141, "馥梦繁花"): (4, "珍品无双", "慕夏联动"),
    # 荣耀典藏
    (136, "倪克斯神谕"): (4, "荣耀典藏", "荣耀典藏"),
    (167, "全息碎影"): (4, "荣耀典藏", "荣耀典藏"),
    (111, "杀手不太冷"): (4, "荣耀典藏", "荣耀典藏"),
    (106, "天鹅之梦"): (4, "荣耀典藏", "荣耀典藏"),
    (112, "星空梦想"): (4, "荣耀典藏", "荣耀典藏"),
    (121, "大秦宣太后"): (4, "荣耀典藏", "荣耀典藏"),
    (144, "活力突击"): (4, "荣耀典藏", "荣耀典藏"),
    (126, "无限飓风号"): (4, "荣耀典藏", "荣耀典藏"),
    (131, "鸣剑曳影"): (4, "荣耀典藏", "荣耀典藏"),
    (190, "星域神启"): (4, "荣耀典藏", "荣耀典藏"),
    (140, "赤影疾锋"): (4, "荣耀典藏", "荣耀典藏"),
    (154, "九霄神辉"): (4, "荣耀典藏", "荣耀典藏"),
    (141, "幻阙歌"): (4, "荣耀典藏", "荣耀典藏"),
    (193, "银白咏叹调"): (4, "荣耀典藏", "荣耀典藏"),
    (150, "弑枪猎影"): (4, "荣耀典藏", "荣耀典藏"),
    (174, "神鉴启示录"): (4, "荣耀典藏", "荣耀典藏"),
    (505, "拾光映像"): (4, "荣耀典藏", "荣耀典藏"),
    (508, "最初的交响"): (4, "荣耀典藏", "荣耀典藏"),
    (167, "无相"): (4, "无双限定", "无双限定"),
    # 无双限定
    (136, "神器明辉仪"): (4, "无双限定", "神器传说"),
    (109, "青丘九尾"): (4, "无双限定", "青丘九尾"),
    (505, "真我赫兹"): (4, "无双限定", "真我赫兹"),
    (131, "碎月剑心"): (4, "无双限定", "无双限定"),
    (106, "时之魔女"): (4, "无双限定", "时之奇旅"),
    (150, "群星魔术团"): (4, "无双限定", "群星魔术团"),
    (157, "花合斗"): (4, "无双限定", "无双限定"),
    (199, "离恨烟"): (4, "无双限定", "墨染江湖"),
    (127, "雪境奇遇"): (4, "无双限定", "冰雪奇缘"),
    (190, "天机白泽"): (4, "无双限定", "山海奇都"),
    (522, "海苍雷引"): (4, "无双限定", "无双限定"),
    (130, "黑崎一护"): (4, "珍品传说", "死神联动"),
    # 珍品传说
    (112, "江户川柯南"): (4, "珍品传说", "柯南联动"),
    (132, "怪盗基德"): (4, "珍品传说", "柯南联动"),
    (510, "时之奇旅"): (4, "珍品传说", "时之奇旅"),
    (142, "酷洛米之心"): (4, "珍品传说", "三丽鸥联动"),
    (505, "大耳狗之梦"): (4, "珍品传说", "三丽鸥联动"),
    (542, "朽木白哉"): (4, "珍品传说", "死神联动"),
    (125, "诡秘之主"): (4, "珍品传说", "诡秘之主"),
    (137, "九山相柳"): (4, "珍品传说", "山海奇都"),
    (159, "幻珠鲛人"): (4, "珍品传说", "山海奇都"),
    (182, "千山共赴"): (4, "珍品传说", "狐妖小红娘"),
    (199, "涂山容容"): (4, "珍品传说", "狐妖小红娘"),
    (171, "兔狲蓬尾"): (4, "珍品传说", "高原三宝"),
    # 2024-2026 传说 / 传说限定 / FMVP
    (109, "愿照众生和"): (3, "蛇年限定", "蛇年限定"),
    (174, "愿照岁时盈"): (3, "蛇年限定", "蛇年限定"),
    (184, "愿照福禄聚"): (3, "蛇年限定", "蛇年限定"),
    (179, "愿照千秋盛"): (3, "蛇年限定", "蛇年限定"),
    (528, "愿照九州拓"): (3, "蛇年限定", "蛇年限定"),
    (537, "愿照山河定"): (3, "蛇年限定", "蛇年限定"),
    (107, "乘龙铭钟鼎"): (3, "龙年限定", "龙年限定"),
    (111, "乘龙问璇玑"): (3, "龙年限定", "龙年限定"),
    (110, "玄雷天君"): (3, "传说限定", "电竞纪念"),
    (113, "牧神诗旅"): (3, "传说", "牧神诗旅"),
    (123, "怒海麟威"): (3, "FMVP", "FMVP"),
    (199, "云诺千山"): (3, "FMVP", "FMVP"),
    (502, "祥瑞亨通"): (3, "FMVP", "FMVP"),
    (152, "映山客"): (3, "周年限定", "九周年限定"),
    (152, "长夜焕生"): (3, "传说", "传说"),
    (131, "谪仙醉月"): (3, "史诗限定", "文创联动"),
    (133, "绮世丹青"): (3, "传说", "神都洛阳"),
    (133, "星际治安官"): (3, "传说", "星际系列"),
    (505, "时之愿境"): (3, "情人节限定", "情人节限定"),
    (523, "续相思"): (3, "情人节限定", "情人节限定"),
    (523, "雪境奇遇"): (3, "史诗限定", "冰雪奇缘"),
    (538, "幻光神枪"): (3, "传说", "幻光系列"),
    (135, "九幽镇关"): (3, "传说限定", "传说限定"),
    (517, "死亡执政官"): (3, "传说限定", "诡秘之主"),
    (529, "冰霜神祇"): (3, "传说限定", "冰雪系列"),
    (529, "撼世英歌"): (3, "传说", "非遗联动"),
    (171, "虎魂"): (3, "五虎上将", "五虎上将"),
    (146, "命运加冕"): (3, "传说", "传说"),
    (564, "飞车小橘子"): (3, "史诗限定", "QQ飞车联动"),
    (538, "赞萌露比"): (3, "史诗限定", "赞萌露比"),
    (114, "鸭鸭历险记"): (3, "史诗限定", "B.Duck联动"),
    (312, "鸭鸭历险记"): (2, "史诗限定", "B.Duck联动"),
    (166, "布丁狗之誓"): (2, "史诗限定", "三丽鸥联动"),
    (533, "布丁狗之约"): (2, "勇者", "三丽鸥联动"),
    (124, "线条小狗"): (2, "史诗限定", "线条小狗"),
    (534, "线条小狗"): (2, "史诗限定", "线条小狗"),
    (197, "守夜人"): (2, "史诗限定", "诡秘之主"),
    (523, "织梦人"): (2, "史诗限定", "诡秘之主"),
    (189, "克喵"): (1, "勇者", "诡秘之主"),
    (169, "石田雨龙"): (2, "史诗限定", "死神联动"),
    (120, "死霸装"): (1, "勇者", "死神联动"),
    (105, "撼地雄心"): (2, "史诗", "史诗"),
    (106, "秘证寻踪"): (2, "史诗限定", "侦探系列"),
    (113, "锦麟游梦"): (2, "史诗", "史诗"),
    (116, "化蝶舞"): (2, "史诗", "史诗"),
    (117, "戍鼓铭心"): (2, "史诗", "史诗"),
    (118, "茶境仙"): (2, "战令限定", "茶韵千年"),
    (518, "访茗客"): (2, "战令限定", "茶韵千年"),
    (119, "灵蛊蚀心"): (2, "史诗", "史诗"),
    (120, "苍鳞隐世"): (2, "史诗", "史诗"),
    (121, "瑰影绮梦"): (2, "史诗", "史诗"),
    (123, "逐霄战戟"): (2, "KPL限定", "KPL"),
    (124, "百相守梦"): (2, "史诗限定", "百相守梦"),
    (139, "百相守梦"): (2, "史诗限定", "百相守梦"),
    (195, "百相守梦"): (2, "史诗限定", "百相守梦"),
    (510, "百相守梦"): (2, "史诗限定", "百相守梦"),
    (129, "铁骨偃魂"): (2, "史诗", "东方幻想"),
    (132, "星界特工"): (2, "史诗", "星界系列"),
    (134, "爆烈喵拳"): (2, "史诗", "史诗"),
    (139, "藏狐褐绒"): (2, "史诗限定", "高原三宝"),
    (196, "雪豹霜爪"): (2, "史诗限定", "高原三宝"),
    (156, "灵野札记"): (1, "勇者", "高原三宝"),
    (142, "糖果风暴"): (2, "史诗", "史诗"),
    (148, "星梦巡礼"): (2, "史诗", "史诗"),
    (153, "雾影缉谜"): (2, "史诗", "侦探系列"),
    (166, "动物派对"): (2, "史诗", "派对系列"),
    (168, "星界战将"): (2, "史诗", "王者之证"),
    (170, "浪漫序章"): (2, "史诗", "史诗"),
    (174, "溯影追猎"): (2, "史诗", "史诗"),
    (182, "雾都夜雨"): (2, "史诗", "侦探系列"),
    (184, "奇遇梦乡"): (2, "史诗", "史诗"),
    (192, "怒海冲锋"): (2, "史诗", "史诗"),
    (197, "炽奕燎原"): (2, "KPL限定", "KPL"),
    (197, "万物之道"): (2, "珍宝阁", "蔷薇珍宝阁"),
    (501, "景韶洛都"): (2, "史诗", "神都洛阳"),
    (503, "龙之律动"): (2, "史诗", "音律系列"),
    (504, "怪诞之夜"): (2, "史诗", "万圣系列"),
    (514, "破空之剑"): (2, "史诗限定", "EWC赛事"),
    (515, "暖冬兔眠"): (2, "战令限定", "战令限定"),
    (524, "顽岩魄"): (2, "史诗", "史诗"),
    (527, "苍云破阵"): (2, "史诗", "史诗"),
    (529, "敬我三分"): (2, "史诗限定", "库里联动"),
    (534, "鸣野蒿"): (2, "周年限定", "九周年限定"),
    (155, "陌上桑"): (2, "周年限定", "九周年限定"),
    (545, "踏浪烽翎"): (2, "史诗", "史诗"),
    (548, "玫蓝誓约"): (2, "史诗", "史诗"),
    (564, "战舞者"): (2, "史诗", "史诗"),
    (177, "苍林狼骑"): (2, "史诗", "史诗"),
    (112, "班班快跑"): (1, "勇者", "勇者"),
    (167, "神迹守卫"): (1, "战令限定", "战令限定"),
    (120, "乐园追猎者"): (1, "勇者", "6元秒杀"),
    (127, "逆浪荇歌"): (1, "赛季专属", "赛季专属"),
    (168, "牛运亨通"): (1, "勇者", "6元秒杀"),
    (168, "小牛鸭"): (1, "勇者", "小刘鸭联动"),
    (564, "小满鸭"): (1, "勇者", "小刘鸭联动"),
    (175, "虚灵犬护"): (1, "赛季专属", "赛季专属"),
    (183, "潮玩士官长"): (1, "勇者", "潮玩系列"),
    (186, "谧流熔炉"): (1, "赛季专属", "赛季专属"),
    (187, "金福满堂"): (1, "勇者", "新春专属"),
    (189, "谜偶窥秘"): (1, "勇者", "勇者"),
    (194, "春野闲踪"): (1, "勇者", "B.Duck联动"),
    (529, "经纬探寻者"): (1, "勇者", "6元秒杀"),
    (501, "占星术士"): (0, "伴生", "伴生"),
    (502, "街头霸王"): (0, "伴生", "伴生"),
    (558, "魅影绮裳"): (0, "伴生", "伴生"),
    (550, "戏梦巡演"): (0, "伴生", "伴生"),
    (172, "极光幻客"): (0, "伴生", "伴生"),
}

# Hand-tuned iconic & UR skin visual overrides so showcase centerpieces pop!
VISUAL_OVERRIDES = {
    (106, "天鹅之梦"): {"hair": "#f4f6fc", "cloth": "#1e2038", "trim": "#c6d8ff", "legs": "#2e3254", "back": "wings", "hat": "tiara", "scene": "changan", "sky": 4, "aura": "prism"},
    (106, "缤纷独角兽"): {"hair": "#ff8cb8", "cloth": "#ff7aa8", "trim": "#74e8ff", "legs": "#ffd866", "scene": "oceania", "sky": 0, "aura": "petal"},
    (106, "时之魔女"): {"hair": "#f8a8c8", "cloth": "#5a3288", "trim": "#ffda6a", "legs": "#341e58", "hat": "conical", "back": "halo", "scene": "cyber", "sky": 4, "aura": "prism"},
    (131, "凤求凰"): {"hair": "#f0f4fa", "cloth": "#f6f8fc", "trim": "#e63c4c", "legs": "#d4dce8", "back": "halo", "scene": "china", "sky": 3, "aura": "circle"},
    (131, "鸣剑曳影"): {"hair": "#e8f2ff", "cloth": "#242c44", "trim": "#58e8ff", "legs": "#1a2034", "hat": "visor", "back": "swords", "scene": "cyber", "sky": 4, "aura": "prism"},
    (131, "碎月剑心"): {"hair": "#f6e8c8", "cloth": "#2a4478", "trim": "#ffd868", "legs": "#1c2c52", "back": "halo", "scene": "changan", "sky": 4, "aura": "prism"},
    (136, "倪克斯神谕"): {"hair": "#e8c8ff", "cloth": "#2c1c5c", "trim": "#ffd268", "legs": "#1e1244", "hat": "haloCrown", "back": "halo", "scene": "cyber", "sky": 4, "aura": "prism"},
    (136, "神器明辉仪"): {"hair": "#fff0cc", "cloth": "#245868", "trim": "#ffd868", "legs": "#183a48", "hat": "crown", "back": "halo", "scene": "changan", "sky": 2, "aura": "prism"},
    (141, "馥梦繁花"): {"hair": "#ffe6b8", "cloth": "#f4d8e4", "trim": "#f0b848", "legs": "#b88cd4", "hat": "haloCrown", "back": "ribbon", "scene": "changan", "sky": 3, "aura": "prism"},
    (141, "幻阙歌"): {"hair": "#e8f8ff", "cloth": "#283668", "trim": "#74f0ff", "legs": "#1a2448", "hat": "visor", "back": "halo", "scene": "cyber", "sky": 4, "aura": "prism"},
    (141, "仲夏夜之梦"): {"hair": "#3a2858", "cloth": "#6a42b8", "trim": "#c494ff", "legs": "#3c2670", "back": "wings", "scene": "china", "sky": 4, "aura": "circle"},
    (109, "青丘九尾"): {"hair": "#fff0f4", "cloth": "#c82c4c", "trim": "#ffd670", "legs": "#78182e", "hat": "foxEars", "back": "ribbon", "scene": "china", "sky": 3, "aura": "prism"},
    (111, "末日机甲"): {"hair": "#2c3438", "cloth": "#223430", "trim": "#b8ff3c", "legs": "#1c2624", "hat": "visor", "back": "mechWing", "scene": "cyber", "sky": 4, "aura": "cyber"},
    (111, "杀手不太冷"): {"hair": "#2a2232", "cloth": "#2a2034", "trim": "#ff4878", "legs": "#1c1824", "hat": "fedora", "scene": "cyber", "sky": 4, "aura": "prism"},
    (112, "星空梦想"): {"hair": "#eef6ff", "cloth": "#f0f4fc", "trim": "#48c8ff", "legs": "#2e4884", "hat": "visor", "back": "mechWing", "scene": "cyber", "sky": 4, "aura": "prism"},
    (112, "江户川柯南"): {"hair": "#2a2832", "cloth": "#2858a8", "trim": "#e83848", "legs": "#3a4868", "hat": "visor", "scene": "modern", "sky": 0, "aura": "prism"},
    (132, "怪盗基德"): {"hair": "#2c2832", "cloth": "#f6f8fc", "trim": "#3878e8", "legs": "#dce2ee", "hat": "tophat", "back": "cape", "scene": "modern", "sky": 4, "aura": "prism"},
    (126, "无限飓风号"): {"hair": "#eef4fc", "cloth": "#e8eef8", "trim": "#38c8ff", "legs": "#3a4a68", "hat": "visor", "back": "mechWing", "scene": "cyber", "sky": 0, "aura": "prism"},
    (167, "全息碎影"): {"hair": "#ff7838", "cloth": "#28263c", "trim": "#48f0ff", "legs": "#1c1a2e", "hat": "visor", "back": "halo", "scene": "cyber", "sky": 4, "aura": "prism"},
    (167, "无相"): {"hair": "#f8e8c8", "cloth": "#3a221c", "trim": "#ffb838", "legs": "#241410", "hat": "haloCrown", "back": "halo", "scene": "china", "sky": 2, "aura": "prism"},
    (167, "地狱火"): {"hair": "#ff6a28", "cloth": "#2a1618", "trim": "#ff9828", "legs": "#1c0e10", "back": "wings", "scene": "rift", "sky": 2, "aura": "flame"},
    (123, "天魔缭乱"): {"hair": "#5a3288", "cloth": "#2c1c48", "trim": "#c858ff", "legs": "#1c1230", "hat": "horns", "back": "wings", "scene": "rift", "sky": 4, "aura": "circle"},
    (190, "星域神启"): {"hair": "#e8f0ff", "cloth": "#283678", "trim": "#ffd668", "legs": "#1a2452", "hat": "haloCrown", "back": "halo", "scene": "cyber", "sky": 4, "aura": "prism"},
    (190, "天机白泽"): {"hair": "#f6f8fc", "cloth": "#2c6a68", "trim": "#ffd870", "legs": "#1c4444", "hat": "horns", "back": "halo", "scene": "china", "sky": 3, "aura": "prism"},
    (193, "银白咏叹调"): {"hair": "#eef2fa", "cloth": "#dce4f4", "trim": "#a858ff", "legs": "#2e3252", "hat": "crown", "back": "cape", "scene": "medieval", "sky": 4, "aura": "prism"},
    (150, "弑枪猎影"): {"hair": "#f0e8e4", "cloth": "#2a202c", "trim": "#e83848", "legs": "#1a141c", "back": "cape", "scene": "changan", "sky": 4, "aura": "prism"},
    (150, "群星魔术团"): {"hair": "#e84858", "cloth": "#2a2850", "trim": "#ffd458", "legs": "#1c1a38", "hat": "tophat", "back": "cape", "scene": "cyber", "sky": 4, "aura": "prism"},
    (154, "九霄神辉"): {"hair": "#fff0cc", "cloth": "#f4ece0", "trim": "#ffb838", "legs": "#3a3868", "hat": "haloCrown", "back": "halo", "scene": "changan", "sky": 2, "aura": "prism"},
    (140, "赤影疾锋"): {"hair": "#2a2630", "cloth": "#222430", "trim": "#ff3c48", "legs": "#181a24", "hat": "visor", "back": "cape", "scene": "cyber", "sky": 4, "aura": "prism"},
    (174, "神鉴启示录"): {"hair": "#eef4fc", "cloth": "#283458", "trim": "#ffca58", "legs": "#1c243e", "hat": "haloCrown", "back": "wings", "scene": "medieval", "sky": 4, "aura": "prism"},
    (505, "拾光映像"): {"hair": "#f8a8c8", "cloth": "#f8f0f6", "trim": "#58c8ff", "legs": "#3c3860", "hat": "beret", "back": "halo", "scene": "modern", "sky": 3, "aura": "prism"},
    (505, "真我赫兹"): {"hair": "#ff78c8", "cloth": "#2a2048", "trim": "#58f0ff", "legs": "#1c1632", "hat": "visor", "back": "halo", "scene": "cyber", "sky": 4, "aura": "prism"},
    (505, "大耳狗之梦"): {"hair": "#dff4ff", "cloth": "#eef8ff", "trim": "#78c8ff", "legs": "#b8dcf4", "hat": "bunnyEars", "back": "wings", "scene": "oceania", "sky": 0, "aura": "prism"},
    (142, "酷洛米之心"): {"hair": "#32243c", "cloth": "#2c1e38", "trim": "#d868ff", "legs": "#1c1428", "hat": "catEars", "back": "wings", "scene": "cyber", "sky": 4, "aura": "prism"},
    (508, "最初的交响"): {"hair": "#f4f0ff", "cloth": "#302868", "trim": "#ffd670", "legs": "#201c48", "hat": "haloCrown", "back": "wings", "scene": "medieval", "sky": 4, "aura": "prism"},
    (127, "雪境奇遇"): {"hair": "#f2f6ff", "cloth": "#78c8ff", "trim": "#e4f8ff", "legs": "#3a88d8", "hat": "tiara", "back": "ribbon", "scene": "china", "sky": 0, "aura": "snow"},
    (199, "离恨烟"): {"hair": "#2a2430", "cloth": "#e8ebe8", "trim": "#d84452", "legs": "#2e3438", "hat": "bunnyEars", "back": "ribbon", "scene": "china", "sky": 2, "aura": "prism"},
    (157, "花合斗"): {"hair": "#2c2030", "cloth": "#c82840", "trim": "#ffd468", "legs": "#281828", "back": "ribbon", "scene": "japan", "sky": 2, "aura": "prism"},
    (130, "黑崎一护"): {"hair": "#ff8828", "cloth": "#22222c", "trim": "#e8f0ff", "legs": "#181820", "back": "cape", "scene": "japan", "sky": 4, "aura": "prism"},
    (542, "朽木白哉"): {"hair": "#24242c", "cloth": "#262632", "trim": "#ffb4cc", "legs": "#1a1a22", "back": "ribbon", "scene": "japan", "sky": 3, "aura": "petal"},
    (125, "诡秘之主"): {"hair": "#24242e", "cloth": "#222434", "trim": "#c898ff", "legs": "#181a26", "hat": "tophat", "back": "cape", "scene": "medieval", "sky": 4, "aura": "prism"},
    (121, "大秦宣太后"): {"hair": "#2a2024", "cloth": "#b82430", "trim": "#ffd258", "legs": "#58161c", "hat": "crown", "back": "halo", "scene": "changan", "sky": 2, "aura": "prism"},
    (144, "活力突击"): {"hair": "#3a2c24", "cloth": "#ff6838", "trim": "#ffe258", "legs": "#2c3448", "scene": "modern", "sky": 0, "aura": "prism"},
    (159, "幻珠鲛人"): {"hair": "#88e8f8", "cloth": "#2a78b8", "trim": "#ffe088", "legs": "#1c4c80", "hat": "tiara", "back": "ribbon", "scene": "oceania", "sky": 0, "aura": "prism"},
    (137, "九山相柳"): {"hair": "#d4e8e0", "cloth": "#1e3a3c", "trim": "#58f0c0", "legs": "#142628", "hat": "horns", "back": "halo", "scene": "china", "sky": 4, "aura": "prism"},
    (182, "千山共赴"): {"hair": "#2a2430", "cloth": "#f0ece0", "trim": "#ffd258", "legs": "#2c3448", "back": "swords", "scene": "china", "sky": 3, "aura": "prism"},
    (199, "涂山容容"): {"hair": "#78d898", "cloth": "#e8f8ec", "trim": "#48b878", "legs": "#2c6848", "hat": "foxEars", "back": "ribbon", "scene": "china", "sky": 0, "aura": "prism"},
    (171, "兔狲蓬尾"): {"hair": "#d8c4a4", "cloth": "#6a5848", "trim": "#f8d888", "legs": "#3c3228", "hat": "catEars", "back": "cape", "scene": "china", "sky": 1, "aura": "prism"},
    (522, "海苍雷引"): {"hair": "#dceeff", "cloth": "#243c78", "trim": "#58e8ff", "legs": "#182850", "back": "swords", "scene": "oceania", "sky": 4, "aura": "prism"},
    (510, "时之奇旅"): {"hair": "#ff9848", "cloth": "#3868d8", "trim": "#ffe058", "legs": "#243c78", "hat": "visor", "back": "cape", "scene": "cyber", "sky": 0, "aura": "prism"},
    # Fallback palettes for the 11 newest skins whose smallskin returned 404
    (112, "班班快跑"): {"hair": "#ff8848", "cloth": "#48a8f8", "trim": "#ffe258", "legs": "#2e4878", "scene": "modern", "sky": 0},
    (124, "线条小狗"): {"hair": "#f8f4ec", "cloth": "#a8d8ff", "trim": "#ffd268", "legs": "#5888c8", "hat": "catEars", "scene": "modern", "sky": 0},
    (135, "九幽镇关"): {"hair": "#d8e0f0", "cloth": "#282038", "trim": "#68e8d8", "legs": "#181424", "back": "cape", "scene": "changan", "sky": 4, "aura": "circle"},
    (142, "糖果风暴"): {"hair": "#ff88c8", "cloth": "#ff6898", "trim": "#ffe868", "legs": "#8848b8", "scene": "modern", "sky": 3, "aura": "petal"},
    (152, "长夜焕生"): {"hair": "#e8f0ff", "cloth": "#2c2458", "trim": "#ffd470", "legs": "#1c183c", "back": "ribbon", "scene": "china", "sky": 4, "aura": "circle"},
    (174, "溯影追猎"): {"hair": "#383048", "cloth": "#2c344c", "trim": "#58e8ff", "legs": "#1e2234", "hat": "visor", "scene": "cyber", "sky": 4, "aura": "cyber"},
    (184, "奇遇梦乡"): {"hair": "#ffe2a8", "cloth": "#b888f8", "trim": "#ffe878", "legs": "#7858c8", "scene": "modern", "sky": 3, "aura": "petal"},
    (189, "谜偶窥秘"): {"hair": "#c8b898", "cloth": "#4a3858", "trim": "#ffd068", "legs": "#2c2238", "scene": "medieval", "sky": 4},
    (529, "撼世英歌"): {"hair": "#2a2024", "cloth": "#c83038", "trim": "#ffd458", "legs": "#382428", "back": "halo", "scene": "changan", "sky": 2, "aura": "circle"},
    (527, "苍云破阵"): {"hair": "#322e38", "cloth": "#344868", "trim": "#e8c468", "legs": "#222e44", "back": "cape", "scene": "rift", "sky": 2},
    # Iconic sports, holiday, summer, modern, & fan-favorite skins
    (132, "激情绿茵"): {"head": "short", "body": "shirt", "hat": None, "back": None, "item": "ball", "hair": "#3a2820", "cloth": "#1a68d8", "trim": "#f8faff", "legs": "#1c2848", "scene": "pitch", "sky": 0, "aura": "none"},
    (502, "梅西"): {"head": "short", "body": "shirt", "hat": None, "back": None, "item": "ball", "hair": "#3a2822", "cloth": "#48a8f8", "trim": "#ffffff", "legs": "#1e2434", "scene": "pitch", "sky": 0, "aura": "spark"},
    (184, "舞动绿茵"): {"head": "bun", "body": "dress", "hat": "ribbonHat", "back": None, "item": "ball", "hair": "#f8a8c4", "cloth": "#ff6888", "trim": "#ffffff", "legs": "#ff9ab4", "scene": "pitch", "sky": 0, "aura": "spark"},
    (114, "天才门将"): {"head": "short", "body": "shirt", "hat": "cap", "back": None, "item": "ball", "hair": "#e88a20", "cloth": "#f0c838", "trim": "#2878d8", "legs": "#283654", "scene": "pitch", "sky": 0, "aura": "spark"},
    (154, "青春决赛季"): {"head": "topknot", "body": "shirt", "hat": "cap", "back": None, "item": "bat", "hair": "#f08828", "cloth": "#ff9828", "trim": "#ffffff", "legs": "#2e4884", "scene": "pitch", "sky": 0, "aura": "spark"},
    (112, "乒乒小将"): {"head": "short", "body": "shirt", "hat": "visor", "back": None, "item": "ball", "hair": "#3a2824", "cloth": "#e84048", "trim": "#ffe258", "legs": "#283868", "scene": "modern", "sky": 0, "aura": "spark"},
    (123, "圣诞狂欢"): {"head": "short", "body": "suit", "hat": "santaHat", "back": "cape", "item": "halberd", "hair": "#4a3228", "cloth": "#d82834", "trim": "#ffffff", "legs": "#2c2024", "scene": "modern", "sky": 1, "aura": "snow"},
    (141, "圣诞恋歌"): {"head": "long", "body": "dress", "hat": "santaHat", "back": "ribbon", "item": "orb", "hair": "#4a2c38", "cloth": "#e03044", "trim": "#ffffff", "legs": "#c8283c", "scene": "modern", "sky": 1, "aura": "snow"},
    (139, "圣诞老人"): {"head": "long", "body": "robe", "hat": "santaHat", "back": None, "item": "lantern", "hair": "#f4f4f8", "cloth": "#d82834", "trim": "#ffffff", "legs": "#382424", "scene": "modern", "sky": 4, "aura": "snow"},
    (184, "奇迹圣诞"): {"head": "bun", "body": "dress", "hat": "santaHat", "back": None, "item": "orb", "hair": "#f4d898", "cloth": "#d82c3c", "trim": "#58c878", "legs": "#ffffff", "scene": "modern", "sky": 4, "aura": "snow"},
    (129, "蓝屏警告"): {"head": "short", "body": "shirt", "hat": "glasses", "back": None, "item": "hammer", "hair": "#c88838", "cloth": "#e88828", "trim": "#48a8ff", "legs": "#2c3448", "scene": "modern", "sky": 0, "aura": "cyber"},
    (190, "黄金分割率"): {"head": "short", "body": "suit", "hat": None, "back": None, "item": "scroll", "hair": "#4a3428", "cloth": "#c89048", "trim": "#f8f4ec", "legs": "#383440", "scene": "modern", "sky": 0, "aura": "spark"},
    (150, "街头霸王"): {"head": "short", "body": "shirt", "hat": None, "back": None, "item": "halberd", "hair": "#f0f2f8", "cloth": "#24242e", "trim": "#e83848", "legs": "#1c1c26", "scene": "modern", "sky": 1, "aura": "spark"},
    (126, "乘风破浪"): {"head": "short", "body": "bare", "hat": "visor", "back": None, "item": "greatsword", "hair": "#98a8c0", "cloth": "#2898e8", "trim": "#ffe258", "legs": "#1c68b8", "scene": "oceania", "sky": 0, "aura": "petal"},
    (173, "逐浪之夏"): {"head": "short", "body": "shirt", "hat": "catEars", "back": None, "item": "orb", "hair": "#5898e8", "cloth": "#2878d8", "trim": "#ffe258", "legs": "#1e4888", "scene": "oceania", "sky": 0, "aura": "petal"},
    (199, "蜜橘之夏"): {"head": "bun", "body": "dress", "hat": "bunnyEars", "back": None, "item": "umbrella", "hair": "#ff9848", "cloth": "#ff7a30", "trim": "#ffe868", "legs": "#ff9848", "scene": "oceania", "sky": 0, "aura": "petal"},
    (117, "海滩丽影"): {"head": "bob", "body": "wrap", "hat": "flower", "back": None, "item": "hammer", "hair": "#c87838", "cloth": "#ff7848", "trim": "#ffe068", "legs": "#2888c8", "scene": "oceania", "sky": 0, "aura": "petal"},
    (510, "猫狗日记"): {"head": "short", "body": "shirt", "hat": None, "back": None, "item": "hammer", "hair": "#6a4838", "cloth": "#f4c868", "trim": "#ffffff", "legs": "#4a6898", "scene": "modern", "sky": 3, "aura": "petal"},
    (191, "猫狗日记"): {"head": "long", "body": "dress", "hat": "catEars", "back": None, "item": "lantern", "hair": "#f08898", "cloth": "#ffd8e4", "trim": "#ffffff", "legs": "#e888a8", "scene": "modern", "sky": 3, "aura": "petal"},
    (109, "女仆咖啡"): {"head": "bob", "body": "dress", "hat": "foxEars", "back": None, "item": "orb", "hair": "#f8a8c0", "cloth": "#2c2230", "trim": "#ffffff", "legs": "#f8c8d8", "scene": "modern", "sky": 3, "aura": "petal"},
    (109, "热情桑巴"): {"head": "bob", "body": "wrap", "hat": "feather", "back": "wings", "item": "orb", "hair": "#ff9838", "cloth": "#38c878", "trim": "#ffe248", "legs": "#289858", "scene": "oceania", "sky": 0, "aura": "spark"},
    (142, "魔法小厨娘"): {"head": "tails", "body": "dress", "hat": "beret", "back": None, "item": "lantern", "hair": "#f8c868", "cloth": "#e84848", "trim": "#ffffff", "legs": "#f0ece4", "scene": "modern", "sky": 0, "aura": "petal"},
    (142, "心灵骇客"): {"head": "tails", "body": "shirt", "hat": "visor", "back": None, "item": "orb", "hair": "#68e8ff", "cloth": "#242848", "trim": "#ff58c8", "legs": "#1c1e38", "scene": "cyber", "sky": 4, "aura": "cyber"},
    (166, "心灵战警"): {"head": "short", "body": "armor", "hat": "visor", "back": "mechWing", "item": "greatsword", "hair": "#48d8ff", "cloth": "#223052", "trim": "#48f0ff", "legs": "#18223c", "scene": "cyber", "sky": 4, "aura": "cyber"},
    (112, "电玩小子"): {"head": "short", "body": "shirt", "hat": "cap", "back": None, "item": "gun", "hair": "#382c28", "cloth": "#e84040", "trim": "#ffe248", "legs": "#2858c8", "scene": "cyber", "sky": 0, "aura": "cyber"},
    (112, "狮舞东方"): {"head": "short", "body": "sash", "hat": "crown", "back": None, "item": "gun", "hair": "#2a2024", "cloth": "#d82c34", "trim": "#ffd858", "legs": "#781820", "scene": "changan", "sky": 2, "aura": "spark"},
    (105, "功夫炙烤"): {"head": "bald", "body": "shirt", "hat": "beret", "back": None, "item": "hammer", "hair": "#2a2428", "cloth": "#f4f4f0", "trim": "#e84838", "legs": "#34343c", "scene": "modern", "sky": 0, "aura": "flame"},
    (167, "至尊宝"): {"head": "topknot", "body": "robe", "hat": "ribbonHat", "back": "ribbon", "item": "staff", "hair": "#2a2024", "cloth": "#384878", "trim": "#ffd258", "legs": "#222c4c", "scene": "changan", "sky": 4, "aura": "spark"},
    (167, "大圣娶亲"): {"head": "topknot", "body": "robe", "hat": "crown", "back": "ribbon", "item": "staff", "hair": "#2a2024", "cloth": "#d02430", "trim": "#ffd858", "legs": "#7a141c", "scene": "changan", "sky": 2, "aura": "petal"},
    (167, "零号赤焰"): {"head": "helmet", "body": "armor", "hat": "visor", "back": "mechWing", "item": "staff", "hair": "#eef2f8", "cloth": "#e8eef6", "trim": "#ff4838", "legs": "#2a3044", "scene": "cyber", "sky": 4, "aura": "cyber"},
    (131, "千年之狐"): {"head": "topknot", "body": "robe", "hat": "foxEars", "back": "ribbon", "item": "sword", "hair": "#dce4f8", "cloth": "#3c2878", "trim": "#b888ff", "legs": "#24184c", "scene": "china", "sky": 4, "aura": "spark"},
    (131, "诗剑行"): {"head": "topknot", "body": "robe", "hat": None, "back": "swords", "item": "sword", "hair": "#26262c", "cloth": "#eef0ec", "trim": "#3a4448", "legs": "#282e34", "scene": "china", "sky": 1, "aura": "circle"},
    (150, "白龙吟"): {"head": "topknot", "body": "armor", "hat": None, "back": "cape", "item": "halberd", "hair": "#f0f4fc", "cloth": "#e8eef8", "trim": "#58b8ff", "legs": "#304878", "scene": "china", "sky": 4, "aura": "circle"},
    (140, "冰锋战神"): {"head": "helmet", "body": "armor", "hat": "horns", "back": "cape", "item": "halberd", "hair": "#d8f0ff", "cloth": "#2868b8", "trim": "#78e8ff", "legs": "#1a3c78", "scene": "rift", "sky": 4, "aura": "snow"},
    (518, "神威"): {"head": "topknot", "body": "armor", "hat": "haloCrown", "back": "halo", "item": "halberd", "hair": "#fff2cc", "cloth": "#d8a428", "trim": "#fff088", "legs": "#483418", "scene": "rift", "sky": 2, "aura": "circle"},
    (508, "太华"): {"head": "long", "body": "sash", "hat": "tiara", "back": "ribbon", "item": "bow", "hair": "#2a2834", "cloth": "#2c78c8", "trim": "#98ecff", "legs": "#1c4884", "scene": "china", "sky": 0, "aura": "circle"},
    (111, "时之恋人"): {"head": "tails", "body": "shirt", "hat": "ribbonHat", "back": None, "item": "gun", "hair": "#5a3c32", "cloth": "#345898", "trim": "#ff88a8", "legs": "#243458", "scene": "modern", "sky": 3, "aura": "petal"},
    (170, "时之恋人"): {"head": "short", "body": "suit", "hat": None, "back": None, "item": "gun", "hair": "#4a342c", "cloth": "#3c4a68", "trim": "#ff9848", "legs": "#283044", "scene": "modern", "sky": 3, "aura": "petal"},
    (113, "云端筑梦师"): {"head": "long", "body": "robe", "hat": "haloCrown", "back": "halo", "item": "orb", "hair": "#b8d8ff", "cloth": "#243878", "trim": "#78e8ff", "legs": "#182450", "scene": "china", "sky": 4, "aura": "circle"},
    (157, "魅语"): {"head": "tails", "body": "sash", "hat": "foxEars", "back": "ribbon", "item": "fan", "hair": "#282438", "cloth": "#2c4898", "trim": "#88d8ff", "legs": "#1c2c64", "scene": "japan", "sky": 4, "aura": "spark"},
    (162, "晚萤"): {"head": "long", "body": "sash", "hat": "ribbonHat", "back": "ribbon", "item": "lantern", "hair": "#2c242c", "cloth": "#ff8848", "trim": "#ffe478", "legs": "#582834", "scene": "japan", "sky": 4, "aura": "spark"},
    (163, "修罗"): {"head": "topknot", "body": "sash", "hat": None, "back": "cape", "item": "sword", "hair": "#282028", "cloth": "#b82428", "trim": "#ff8838", "legs": "#28181c", "scene": "japan", "sky": 2, "aura": "flame"},
}

def classify_from_wzry(tinfo, price_str):
    name = (tinfo or {}).get("name", "")
    alias = (tinfo or {}).get("alias", "")
    p = str(price_str or "").strip()
    combined = f"{name} {alias} {p}"

    if "荣耀典藏" in combined or "水晶" in p and "荣耀" in p:
        return 4, "荣耀典藏", "荣耀典藏"
    if "无双" in combined:
        return 4, "无双限定", "无双限定"
    if "FMVP" in combined or "世冠" in combined:
        return 3, ("FMVP" if "FMVP" in combined else "世冠"), ("FMVP" if "FMVP" in combined else "世冠")
    if "传说" in combined or p in ("1688", "1788", "1350", "1430"):
        tag = alias if alias and alias not in ("传说", "其他限定", "其他专属", "特殊标志") else ("传说限定" if ("限定" in combined or p == "1788") else "传说")
        series = alias if alias not in ("传说", "限定", "其他限定", "其他专属") else ""
        return 3, tag, series
    if "五虎" in combined or ("生肖" in combined and p in ("1788", "1688")):
        return 3, alias or name, alias or name
    if "史诗" in combined or p in ("888", "788", "2888", "988", "998", "1188") or any(k in combined for k in ["KPL", "周年", "五五", "珍宝阁", "情侣", "正版授权", "王者之证", "赛年", "生肖"]):
        tag = alias if alias and alias not in ("史诗", "其他限定", "其他专属", "特殊标志") else (name or "史诗")
        if tag in ("限定", ""):
            tag = "史诗限定"
        series = alias if alias not in ("史诗", "限定", "其他限定", "其他专属") else ""
        return 2, tag, series
    if "战令" in combined:
        if p in ("388", ""):
            return 2, "战令限定", "战令限定"
        return 1, "战令限定", "战令限定"
    if "勇者" in combined or "赛季" in combined or "团战" in combined or p in ("60", "488", "588", "10", "王者水晶兑换", "限时免费", "活动专属"):
        tag = alias if alias and alias not in ("勇者", "其他限定", "其他专属", "特殊标志") else ("赛季专属" if "赛季" in combined else "勇者")
        series = alias if alias not in ("勇者", "其他限定", "其他专属") else ""
        return 1, tag, series
    if "伴生" in combined or p == "288":
        return 0, "伴生", ""
    # Fallback by price numeric
    if p.isdigit():
        val = int(p)
        if val >= 1500: return 3, "传说", ""
        if val >= 700: return 2, "史诗", ""
        if val >= 300: return 1, "勇者", ""
        if val == 288: return 0, "伴生", ""
        return 1, "勇者", ""
    return 1, (alias or name or "勇者"), ""

def infer_skin_theme(sname, tag, series, tier, default_scene, pal, skel):
    text = f"{sname} {tag} {series}"
    female = skel[0]
    head, body, item, hat, back = skel[1], skel[2], skel[3], skel[4], skel[5]
    scene = default_scene
    sky = pal["sky"]
    aura = "none"

    ANIMAL_HATS = {"foxEars", "catEars", "bunnyEars"}
    MODERN_HATS = {"fedora", "tophat", "visor", "cap", "beret", "glasses"}
    ANCIENT_HATS = {"helmet", "plume", "crown", "haloCrown", "conical"}

    # 1. Sports / Football / Athletics skins -> strip armor, capes, fedoras, helmets!
    if any(k in text for k in ["绿茵", "梅西", "门将", "决赛季", "乒乒", "敬我三分", "拳王", "热力回旋", "棒球", "啦啦", "拉拉队", "活力突击"]):
        head = ("tails" if female else "short") if head in ("helmet", "hood", "topknot") else head
        body = "dress" if (female and "舞动" in text) else "shirt"
        hat = "cap" if any(k in text for k in ["门将", "决赛季", "棒球"]) else (hat if hat in ANIMAL_HATS else None)
        back = None
        if any(k in text for k in ["绿茵", "梅西", "门将", "乒乒", "三分"]):
            item = "ball"
        scene = "pitch" if any(k in text for k in ["绿茵", "梅西", "门将", "决赛季", "棒球"]) else "modern"
        sky = 0
        aura = "spark" if tier >= 2 else "none"

    # 2. Christmas / Holiday skins -> Santa hat + snow!
    elif "圣诞" in text:
        head = ("long" if female else "short") if head in ("helmet", "hood") else head
        body = "dress" if female else "suit"
        hat = "santaHat"
        scene = "modern"
        aura = "snow"

    # 3. Summer / Beach / Ocean skins -> strip heavy armor, capes, fedoras!
    elif any(k in text for k in ["夏", "海滩", "冲浪", "逐浪", "乘风破浪", "沙滩", "蜜橘", "独角兽", "潜艇", "深海", "沧海", "浪一夏", "鸭鸭", "小满鸭", "小牛鸭"]):
        head = ("bun" if female else "short") if head in ("helmet", "hood") else head
        body = "dress" if female else ("bare" if body == "armor" else "shirt")
        if hat in MODERN_HATS or hat in ANCIENT_HATS:
            hat = None
        if back == "cape":
            back = None
        scene = "oceania"
        sky = 0
        aura = "petal" if tier >= 2 else "none"

    # 4. Mecha / Sci-Fi / Cyber / KPL / Space skins -> cyber armor + visor
    elif any(k in text for k in ["机甲", "零号", "飓风", "星空", "星际", "星界", "未来", "电玩", "像素", "赛博", "全息", "奇旅", "幻阙", "特工", "航天", "超时空", "引擎", "匿光", "KPL", "逐梦", "天狼", "赫兹", "心灵", "战警", "金属风暴", "进击"]):
        body = "armor" if any(k in text for k in ["机甲", "零号", "飓风", "战警", "金属", "引擎", "进击"]) else ("dress" if female and "音" in text else "shirt")
        if head in ("topknot",):
            head = "short" if not female else "bob"
        hat = hat if hat in ANIMAL_HATS else "visor"
        if back == "cape" and tier < 3:
            back = None
        if tier >= 3:
            back = back or "mechWing"
        scene = "cyber"
        aura = "cyber"

    # 5. Modern / Urban / Street / School / Cute / Collab skins -> strip helmets, plumes, robes, capes!
    elif any(k in text for k in ["街头", "教父", "黄金分割", "蓝屏", "炙烤", "女仆", "厨娘", "猫狗", "音你", "偶像", "潮玩", "派对", "线条小狗", "酷洛米", "大耳狗", "布丁狗", "三丽鸥", "恋人", "实况", "侦探", "秘证", "雾都", "雾影", "绅士", "蔬乡", "校园", "游猎", "乐园", "怪诞", "糖果", "小橘子", "赞萌", "柯南", "基德", "时尚", "嘻哈", "特工"]):
        if head in ("helmet", "hood", "topknot"):
            head = "long" if female else "short"
        if body in ("armor", "robe", "sash", "bare"):
            body = "dress" if female else ("suit" if any(k in text for k in ["教父", "黄金分割", "绅士", "基德", "雾都", "侦探"]) else "shirt")
        if hat in ANCIENT_HATS:
            hat = None
        if hat == "fedora" and not any(k in text for k in ["侦探", "教父", "雾都", "秘证", "怪盗", "基德", "杀手"]):
            hat = None
        if back == "cape" and not any(k in text for k in ["基德", "怪诞", "暗影"]):
            back = None
        scene = "modern"
        aura = "petal" if any(k in text for k in ["恋人", "猫狗", "三丽鸥", "酷洛米", "大耳狗", "布丁狗", "糖果", "女仆", "派对", "音你"]) else ("spark" if tier >= 2 else "none")

    # 6. Snow / Ice skins
    elif any(k in text for k in ["雪", "冰", "霜", "冬", "寒", "梅"]):
        if hat in MODERN_HATS:
            hat = None
        scene = "china"
        aura = "snow"

    # 7. Chinese Mythology / Tang / Ink / Zodiac / Wuxia skins -> strip modern fedoras/visors/suits!
    elif any(k in text for k in ["龙", "虎", "兔", "蛇", "牛", "鼠", "猪", "狗", "鸡", "猴", "山海", "敦煌", "胡旋", "长安", "神都", "洛阳", "戏", "青蛇", "白蛇", "剑", "仙", "神", "鹤", "凤", "狐", "古", "禅", "墨", "丹青", "茶", "百相", "愿照", "五虎", "周年", "英歌", "涂山", "千山"]):
        if hat in MODERN_HATS:
            hat = None
        if body in ("suit", "shirt"):
            body = "sash" if female else "robe"
        scene = "changan" if any(k in text for k in ["长安", "洛阳", "唐", "神都", "龙", "百相", "戏", "胡旋", "愿照"]) else "china"
        if tier >= 3 and not back:
            back = "ribbon" if female else "halo"
        aura = "petal" if female else "spark"

    # 8. Fire / Dark / Demon skins
    elif any(k in text for k in ["火", "焰", "炎", "炽", "烈", "魔", "地狱", "暗", "幽", "鬼", "夜", "魅", "猎"]):
        sky = 4
        aura = "flame"

    # 9. European / Noble / Fantasy skins
    elif any(k in text for k in ["爵", "骑士", "圣", "教会", "天使", "女武神", "魔术", "诡秘", "歌剧", "交响"]):
        scene = "medieval"

    # Tier visual upgrade guarantee (skip forcing capes onto sports/summer skins)
    if tier == 4:
        aura = "prism"
        if not back:
            back = "halo"
    elif tier == 3:
        if aura == "none":
            aura = "circle"
        if not back and scene not in ("pitch", "oceania"):
            back = "ribbon" if female else "cape"
    elif tier == 2 and aura == "none":
        aura = "spark"

    return {
        "head": head,
        "body": body,
        "item": item,
        "hat": hat,
        "back": back,
        "skin": skel[6],
        "hair": pal["hair"],
        "cloth": pal["cloth"],
        "trim": pal["trim"],
        "legs": pal["legs"],
        "scene": scene,
        "sky": sky,
        "aura": aura,
    }

def main():
    herolist = json.load(open(os.path.join(RAW_DIR, "herolist.json"), encoding="utf-8"))
    xpflby = json.load(open(os.path.join(RAW_DIR, "xpflby.json"), encoding="utf-8")).get("pcblzlby_c6", [])
    palettes = json.load(open(os.path.join(RAW_DIR, "palettes.json"), encoding="utf-8"))

    type_skin = {x["id"]: x for x in load_db("typeSkin.json")}
    skin_name = {x["id"]: x["value"] for x in load_db("skinName.json")}
    skin_hero = {x["id"]: x["value"] for x in load_db("skinHero.json")}
    skin_type = {x["id"]: x["value"] for x in load_db("skinType.json")}
    skin_price = {x["id"]: x["value"] for x in load_db("skinPrice.json")}
    hero_attr = {x["id"]: x for x in load_db("heroAttr.json")}
    hero_spec = {x["id"]: x["value"] for x in load_db("heroSpecialty.json")}
    hero_pinyin = {x["id"]: x["value"] for x in load_db("heroPinyin.json")}

    # Load all 118 hero voice packs from wzry_voices/
    voices_dir = os.path.join(RAW_DIR, "wzry_voices")
    hero_voices = {}
    for hid, py in hero_pinyin.items():
        vp = os.path.join(voices_dir, f"{py}.json")
        if os.path.exists(vp):
            try:
                hero_voices[hid] = json.load(open(vp, encoding="utf-8")).get("data", [])
            except Exception:
                pass

    CURATED_WISHES = {
        (106, "天鹅之梦"): "好开心，想要旋转跳跃一整天。",
        (106, "时之魔女"): "向流星许愿——一个没有悲伤的明天！",
        (106, "纯白花嫁"): "就是想做你新娘子的那种喜欢！",
        (106, "缤纷独角兽"): "想把海边的彩虹和甜筒都装进夏天的梦里。",
        (106, "青蛇"): "想和姐姐一起，在西湖烟雨里再多留一阵。",
        (109, "青丘九尾"): "在梦里姐姐们向我招手……真想再回青丘看看。",
        (109, "愿照众生和"): "愿这盏祈福灯火，替人间留住岁岁和乐。",
        (111, "杀手不太冷"): "别太紧张，其实我也只想找个安稳地方打个盹。",
        (111, "末日机甲"): "想听见引擎轰鸣着冲破灰暗天空的那一刻。",
        (112, "星空梦想"): "再渺小的心愿，银河系都有它的容身之所。",
        (112, "江户川柯南"): "今天也想亲手解开最后一个悬而未决的谜题！",
        (121, "大秦宣太后"): "想再登一次咸阳高台，看四海归心的盛景。",
        (125, "诡秘之主"): "想在灰雾散去之后，安稳吃一顿加满蜂蜜的甜点。",
        (126, "无限飓风号"): "只要推进器还能点火，就想守住头顶这片晴空。",
        (127, "雪境奇遇"): "想用漫天飞雪，替大家搭一座永不融化的城堡。",
        (130, "黑崎一护"): "想要变得更强，强到足够守护身边每一个人。",
        (131, "凤求凰"): "永生不过是场幻梦，唯愿所爱之人岁岁安好。",
        (131, "鸣剑曳影"): "想趁月色正好，痛快再饮一壶长安烈酒。",
        (131, "碎月剑心"): "愿借峨眉一轮明月，照尽故人万里归途。",
        (132, "怪盗基德"): "今晚月色正好，想借走那颗最亮的宝石看一眼。",
        (136, "倪克斯神谕"): "想听见群星低语，见证新宇宙诞生的一瞬。",
        (136, "神器明辉仪"): "愿万象归一，让这片人间长明不夜。",
        (137, "九山相柳"): "等旧账都算清了，真想安安静静守着古玩行过日子。",
        (140, "赤影疾锋"): "想趁夜雨停前，骑车把整条海滨公路跑个痛快。",
        (141, "幻阙歌"): "梦中有人间，海上有云烟，真想再起舞一回。",
        (141, "馥梦繁花"): "愿这一刻盛放的繁花，能永远停留在画框里。",
        (142, "酷洛米之心"): "想在云端魔法屋里，给每个来玩的家伙化最酷的妆！",
        (144, "活力突击"): "今天的目标很简单——多做一组卧推，吃顿大餐！",
        (150, "弑枪猎影"): "不想被任何人定义，只想凭手里这杆枪闯出新天。",
        (150, "群星魔术团"): "想在聚光灯亮起的那一秒，变出让你惊呼的奇迹！",
        (154, "九霄神辉"): "愿手里的重剑，能一直替边关挡住风雪。",
        (157, "花合斗"): "想在灯火最盛的祭典夜，跳完最痛快的一支舞！",
        (159, "幻珠鲛人"): "希望能把南海最温柔的潮声，织进歌声送给你。",
        (167, "全息碎影"): "想把这满屏乱码的规则，全敲成最爽的节奏！",
        (167, "无相"): "放下所有执念之后，真想再回花果山吹一场晚风。",
        (171, "兔狲蓬尾"): "想在雪原晒一整个下午太阳，谁也别来吵俺。",
        (174, "神鉴启示录"): "想以手中双锋，为迷惘的人劈开一条归途。",
        (182, "千山共赴"): "哪怕跨越万水千山，也想和你一起去看遍人间风景。",
        (190, "星域神启"): "想推演完最后一道星轨，看看星海尽头的答案。",
        (190, "天机白泽"): "若能看尽世间因果，愿每一次重逢都不再擦肩。",
        (193, "银白咏叹调"): "想在理智被吞噬之前，把这一曲守望唱到终章。",
        (199, "离恨烟"): "愿江南这把油纸伞，能替远行人遮一场风雪。",
        (199, "涂山容容"): "算盘打得再精，也只愿涂山上下平平安安。",
        (505, "真我赫兹"): "想把耳机里的鼓点调到最大，带你一起逃离无聊！",
        (505, "拾光映像"): "想用这卷胶片，把今天最灿烂的笑容都定格下来。",
        (505, "大耳狗之梦"): "想在甜品坊烤一盘热乎乎的肉桂卷分给所有人~",
        (508, "最初的交响"): "愿这支大提琴曲，能抚平世界最初的喧嚣。",
        (510, "时之奇旅"): "想乘风破浪冲出漫画格，去见见真正的蓝天！",
        (522, "海苍雷引"): "想乘雷御剑出海，看看海天尽头到底藏着什么！",
        (542, "朽木白哉"): "唯愿漫天散落的樱刃，能护住值得守护的骄傲。",
    }

    WISH_GOOD = [
        ("心愿", 8), ("许愿", 8), ("希望", 7), ("想要", 7), ("真想", 7), ("好想", 7),
        ("但愿", 7), ("唯愿", 7), ("愿", 5), ("想", 4), ("梦", 4), ("一起", 4),
        ("陪伴", 4), ("陪", 3), ("守护", 4), ("重逢", 4), ("再见", 3), ("明天", 4),
        ("总有一天", 6), ("温柔", 4), ("自由", 4), ("星", 3), ("月", 2), ("花", 2),
        ("风", 2), ("光", 2), ("家", 3), ("朋友", 3), ("喜欢", 3), ("幸福", 5),
        ("晴天", 3), ("大海", 3), ("冒险", 3), ("旅途", 3), ("永远", 3),
    ]
    WISH_BAD = [
        "去死", "受死", "纳命", "杀", "毙", "揍", "滚", "蠢", "傻", "笨", "闭嘴",
        "打劫", "收人头", "五杀", "团灭", "癞蛤蟆", "屁股", "流口水", "脚", "全军出击",
        "出击", "冲冲冲", "看招", "接招", "尝尝", "别跑", "别挡道", "站住", "可笑",
        "弱小", "废物", "卑微", "跪下", "粉碎", "毁灭", "碾碎", "颤抖", "哀嚎", "诛灭", "踢馆",
    ]

    def clean_voice_text(t: str) -> str:
        t = re.sub(r"^[a-zA-Z,\s~～]+", "", (t or "").strip())
        t = re.sub(r"\s+", " ", t).strip()
        return t

    def score_wish_line(t: str) -> int:
        if not t or len(t) < 7 or len(t) > 28:
            return -999
        if re.search(r"[（()）【】\[\]：:<>]", t):
            return -999
        if any(b in t for b in WISH_BAD):
            return -999
        sc = 0
        for kw, w in WISH_GOOD:
            if kw in t:
                sc += w
        if 10 <= len(t) <= 22:
            sc += 3
        if t.endswith("！") and sc < 4:
            sc -= 3
        if "？" in t and sc < 5:
            sc -= 2
        return sc

    def pick_wish(hid, cname, sname, lane, tag, series, used_for_hero):
        key = (hid, norm(sname))
        if key in CURATED_WISHES:
            return CURATED_WISHES[key]
        packs = hero_voices.get(hid, [])
        ns = norm(sname)
        # 1. Try exact skin voice pack first
        exact_lines = []
        hero_lines = []
        for pk in packs:
            pname = norm(pk.get("name", ""))
            vlist = pk.get("voice", [])
            is_match = pname and (pname == ns or pname in ns or ns in pname)
            for v in vlist:
                txt = clean_voice_text(v.get("text", ""))
                sc = score_wish_line(txt)
                if sc > -100:
                    if is_match:
                        exact_lines.append((sc, txt))
                    else:
                        hero_lines.append((sc, txt))
        exact_lines.sort(key=lambda x: x[0], reverse=True)
        for sc, txt in exact_lines:
            if txt not in used_for_hero and sc >= 2:
                used_for_hero.add(txt)
                return txt
        for sc, txt in exact_lines:
            if txt not in used_for_hero:
                used_for_hero.add(txt)
                return txt

        # 2. Fall back to distinct, high-scoring voice line from the same hero
        hero_lines.sort(key=lambda x: x[0], reverse=True)
        for sc, txt in hero_lines:
            if txt not in used_for_hero and sc >= 2:
                used_for_hero.add(txt)
                return txt
        for sc, txt in hero_lines:
            if txt not in used_for_hero:
                used_for_hero.add(txt)
                return txt

        # 3. Last resort: warm in-character first-person wish based on theme & lane (never third-person copy!)
        text = f"{sname} {tag} {series}"
        if any(k in text for k in ["机甲", "星", "未来", "赛博", "电玩"]):
            pool = ["想趁信号满格，去星海更深处看一眼。", "希望能一直守住这座亮着霓虹的城市。", "想听见引擎再次鸣响、冲破云层的声音。"]
        elif any(k in text for k in ["雪", "冰", "冬", "霜"]):
            pool = ["想在初雪落下前，和想见的人喝一杯热茶。", "愿这场大雪过后，人间能迎来最暖的春天。"]
        elif any(k in text for k in ["夏", "海", "浪", "水", "鸭"]):
            pool = ["想把海风和冰镇汽水的味道留在整个夏天。", "希望今天的浪花，能载着好心情一直往前漂。"]
        elif any(k in text for k in ["蛇年", "龙年", "兔年", "虎年", "周年", "新春"]):
            pool = ["愿今夜满城灯火，能照亮每个人归家的路。", "希望新的一年，大家许下的心愿都能如约实现。"]
        elif lane == "游走":
            pool = ["希望能一直稳稳护在队友身前，一个都不落下。", "只要大家都能平安回家，再累也值得。"]
        elif lane == "打野":
            pool = ["想趁夜色未散，先把节奏牢牢攥在手里。", "希望这一趟远行归来，故人还在灯下等我。"]
        elif lane == "中路":
            pool = ["想在晚风吹起时，再看一眼漫天星光。", "愿这一缕微光，能替迷路的人指明方向。"]
        elif lane == "发育路":
            pool = ["想稳稳撑到决胜那一刻，把胜利亲手带回来。", "希望每一箭落下的地方，都是最好的答案。"]
        else:
            pool = ["想守好这条分路，让身后的人都能安心往前。", "只要手里兵器还在，就不想向任何风浪低头。"]
        idx_pick = abs(hash(f"{hid}:{sname}")) % len(pool)
        return pool[idx_pick]

    NEW_HERO_ATTR = {
        558: {"survival": 50, "attack": 70, "effect": 60, "difficulty": 70, "spec": ["突进", "收割"]},   # 影
        550: {"survival": 50, "attack": 40, "effect": 80, "difficulty": 80, "spec": ["控制", "灵活"]},   # 空空儿
        172: {"survival": 60, "attack": 80, "effect": 60, "difficulty": 60, "spec": ["爆发", "突进"]},   # 蚩奼
    }

    def compute_hero_radar(hid, lane, hero_type, attr, specs):
        if not attr and hid in NEW_HERO_ATTR:
            attr = NEW_HERO_ATTR[hid]
            specs = attr["spec"]
        surv = int((attr or {}).get("survival", 50))
        atk = int((attr or {}).get("attack", 50))
        eff = int((attr or {}).get("effect", 50))
        diff = int((attr or {}).get("difficulty", 50))
        # Mages deal AP damage via skills, so Output reflects max(AD, AP)
        output = max(atk, int(eff * 0.88)) if (lane == "中路" or hero_type == 2) else max(atk, int(eff * 0.55))
        # Mobility from lane + specialties
        mob_base = {"打野": 74, "对抗路": 56, "发育路": 54, "中路": 52, "游走": 52}.get(lane, 54)
        for sp in specs:
            if sp in ("突进", "灵活", "收割", "加速", "传送", "单带"): mob_base += 12
            elif sp in ("先手", "全图支援", "支援"): mob_base += 8
        mobility = max(25, min(95, mob_base))
        # Teamfight from lane + specialties
        tf_base = {"游走": 76, "中路": 64, "对抗路": 60, "发育路": 56, "打野": 52}.get(lane, 58)
        for sp in specs:
            if sp in ("团控", "团队增益", "全图支援", "群伤", "治疗", "护盾", "复活"): tf_base += 12
            elif sp in ("控制", "持续控制", "先手", "承伤", "回复", "减伤", "冰冻", "支援"): tf_base += 8
        teamfight = max(25, min(95, tf_base))
        return [
            max(20, min(96, surv)),
            max(20, min(96, output)),
            max(20, min(96, eff)),
            max(20, min(96, diff)),
            mobility,
            teamfight,
        ], specs

    db_by_hero_norm = {(skin_hero.get(sid), norm(sname)): sid for sid, sname in skin_name.items()}
    xp_by_key = {}
    for row in xpflby:
        bt = row.get("pcblzlbybt_d3", "")
        for part in bt.split("-"):
            if part.strip():
                xp_by_key[norm(part)] = row

    skins_out = []
    seen = set()
    tier_counts = Counter()

    for h in herolist:
        hid = h["ename"]
        cname = h["cname"]
        title = h.get("title", "")
        raw_skins = [s.strip() for s in h.get("skin_name", "").split("|") if s.strip()]
        if len(raw_skins) <= 1:
            continue
        skel = HERO_SKELETONS.get(hid, (False, "short", "armor", "sword", None, None, "#f6d2b4", "rift"))
        lane = HERO_LANE_OVERRIDE.get(hid, TYPE_TO_LANE.get(h.get("hero_type"), "对抗路"))
        base_stats, specs = compute_hero_radar(
            hid, lane, h.get("hero_type"), hero_attr.get(hid), hero_spec.get(hid, [])
        )
        used_wishes = {w for (kh, _), w in CURATED_WISHES.items() if kh == hid}

        for idx, sname in enumerate(raw_skins[1:], start=2):
            ns = norm(sname)
            key = (hid, ns)
            if key in seen:
                continue
            seen.add(key)

            # 1. Determine tier, tag, series
            if key in EXACT_SKIN_TIERS:
                tier, tag, series = EXACT_SKIN_TIERS[key]
            elif key in db_by_hero_norm:
                sid = db_by_hero_norm[key]
                tinfo = type_skin.get(skin_type.get(sid))
                tier, tag, series = classify_from_wzry(tinfo, skin_price.get(sid))
            else:
                tier, tag, series = 1, "勇者", ""

            # 2. First-person in-character wish + release date
            xp = xp_by_key.get(ns)
            release = (xp.get("sxsj_24") or "").strip() if xp else ""
            if len(release) == 8 and release.isdigit():
                release = f"{release[:4]}-{release[4:6]}-{release[6:]}"
            wish = pick_wish(hid, cname, sname, lane, tag, series, used_wishes)

            # 3. Palette & avatar recipe
            pal = palettes.get(f"{hid}:{idx}", {
                "hair": "#322c3c", "cloth": "#4868a8", "trim": "#f0ca6a", "legs": "#2c3448", "sky": 0
            })
            avatar = infer_skin_theme(sname, tag, series, tier, skel[7], pal, skel)

            # Apply hand-tuned flagship overrides
            if key in VISUAL_OVERRIDES:
                avatar.update(VISUAL_OVERRIDES[key])

            tier_counts[tier] += 1
            skins_out.append({
                "id": f"hok:{hid}:{idx}",
                "heroId": hid,
                "hero": cname,
                "heroTitle": title,
                "skinIndex": idx,
                "name": sname,
                "tier": tier,
                "tag": tag,
                "series": series,
                "lane": lane,
                "female": skel[0],
                "specialties": specs,
                "baseStats": base_stats,
                "wish": wish,
                "release": release,
                "avatar": avatar,
            })

    # Sort: UR -> SSR -> SR -> R -> N, then heroId, then skinIndex
    skins_out.sort(key=lambda x: (-x["tier"], x["heroId"], x["skinIndex"]))

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    payload = {
        "version": 1,
        "sourceDate": "2026-11-17",
        "heroCount": len(set(x["heroId"] for x in skins_out)),
        "skinCount": len(skins_out),
        "tierCounts": {str(k): tier_counts[k] for k in range(5)},
        "skins": skins_out,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Wrote {OUT_PATH} ({size_kb:.1f} KB)")
    print(f"Heroes with skins: {payload['heroCount']}, Total skins: {payload['skinCount']}")
    print("Tier breakdown (0=N, 1=R, 2=SR, 3=SSR, 4=UR):", dict(sorted(tier_counts.items())))
    ur_list = [f"{s['hero']}·{s['name']}({s['tag']})" for s in skins_out if s["tier"] == 4]
    print(f"UR skins ({len(ur_list)}):", ", ".join(ur_list))

if __name__ == "__main__":
    main()
