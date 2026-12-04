<a id="readme-top"></a>

<div align="right">
<a href="README.md">English</a> | <strong>简体中文</strong>
</div>

<div align="center">

<h1>1 in 100 Billion · 1000亿分之一</h1>

<p><strong>本地优先的人类历史抽卡网页游戏 —— 深度定制十连动画、图鉴模糊检索与「群友限定包」</strong><br />
<sub>从地球历史上的所有人类中抽一张卡，或通过趣味问卷召唤出属于你们群的专属像素限定卡</sub></p>

<p>
<a href="https://github.com/WALKERKILLER/100bcards/stargazers"><img height="22" src="https://m3-markdown-badges.vercel.app/stars/3/3/WALKERKILLER/100bcards" alt="Stars" /></a>
&nbsp;
<a href="https://developer.mozilla.org/en-US/docs/Web/HTML"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/HTML5/html53.svg" alt="HTML5" /></a>
&nbsp;
<a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/JavaScript/javascript3.svg" alt="JavaScript" /></a>
&nbsp;
<a href="https://nodejs.org"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/NodeJS/nodejs3.svg" alt="Node.js" /></a>
&nbsp;
<a href="LICENSE"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/LicenceMIT/licencemit3.svg" alt="MIT" /></a>
</p>

<a href="assets/preview.png">
<img src="assets/preview.png" alt="1 in 100 Billion 预览" width="92%" />
</a>

<p>
<sub><em>阅读<a href="docs/architecture.md">架构文档</a> · 浏览<a href="docs/decisions/README.md">决策记录</a> · 查看<a href="docs/testing.md">测试策略</a> · <a href="CONTRIBUTING.md">参与贡献</a> · 上游仓库 <a href="https://github.com/eric-thy/100bcards">eric-thy/100bcards</a></em></sub>
</p>
<br />

</div>

> **版本说明**：本仓库精简并强化了**连抽版**，直接部署在**根路径 `/`**（无需 `/multi` 路由），底部依然保留单抽/连抽快速切换开关。当前所有玩法均可纯离线本地运行，并已按照 [`repo-seed`](https://github.com/EricSanchezok/repo-seed) 规范完成治理沉淀，为后续的**账号系统与云同步**做好架构与契约铺垫。

## 核心特色

- **二游美学单抽 / 十连体验**：
  - 档案票签式卡包余量铭牌 + 象牙白单抽与皇家锻金十连双联祈愿按钮。
  - 重制三幕式十连仪式（星穹充能与高稀有度变色演出 → 桌面 `5×2` / 移动端 `2×5` 3D 翻牌悬念大阵 → 完整结算），支持跳过、一键全翻与单卡放大。
  - **移动端黏性悬浮底栏**：十连结算页的「返回主页」与「再抽十连」按钮始终悬浮吸附于视口底部，无需滑动到页面最下方即可直接操作。
- **「群友限定包」完整系统**：
  - **星夜鎏金卡包与市场展示**：独立设计的 3D WebGL 星夜鎏金卡包外观，在市场中拥有专属限定展示位并实时显示 **`✦ 包内 N 张`**。
  - **20 题趣味人格问卷**：填表前附免责与隐私授权说明，前端忠实呈现原题且**不暴露任何维度、分值或校准潜台词**，由本地规则引擎自动生成六维属性、群友专属天赋与稀有度。
  - **像素形象工坊**：支持输入 QQ 号一键将头像像素化融入动态像素场景（附本地传图兜底），或使用原生像素捏脸自由定制发型、肤色、服装、头饰、手持道具与天色场景；卡片支持填写「此刻的愿望」及选填**生日 / MBTI**（群友卡不显示寿命栏，未填则自动隐藏）。
  - **二游星穹召唤动画**：提交问卷后立即播放全屏星穹召唤仪式（流星坠落、双环星轨、高稀有度异彩跃迁、破界斩光），随后 3D 翻转显化填表人自己的专属完整卡面，支持悬停立体光效、点击查看天赋详情与重播动画。
  - **普通用户与管理员双界面隔离**：普通用户默认只看到纯粹的问卷填写与只读卡池计数；群友名单维护、单卡预览、JSON 导入导出、移除、清空与修改口令全部收拢在**口令门禁保护的管理员工作台**中，已预留云同步与账号鉴权扩展点。
- **高效图鉴模糊检索**：内置内存缓存归一化索引与空闲预热，支持 Unicode / 全半角 / 简繁互转、四层匹配（前缀 → 子串 → 子序列 → 有限编辑距离）、多词 `AND`、稀有度精确过滤、关键词高亮与中文输入法组合态防抖。
- **回归平衡的轮换市场**：沿用原版 3 列 6 格随机货架与基础包 `×5`（5 分钟冷却）规则，仅将随机货架重置周期缩短为 **3 分钟**；`群友限定包` 与 `黄金名人包` 共享同等黄金池刷新概率及等级里程碑免费领取曲线。
- **离线优先与存档迁移**：全部核心逻辑凝聚于根目录单文件 `index.html`，支持 17 种界面语言与整份存档 JSON 导出 / 导入 / 清除（`localStorage` 键 `human-archive-pixel-2`）。

## 快速开始

无需构建步骤，也没有任何第三方前端运行依赖：

```bash
git clone https://github.com/WALKERKILLER/100bcards.git
cd 100bcards

# 在根路径启动本地静态预览（访问 http://127.0.0.1:8080/）
python3 -m http.server 8080 --bind 127.0.0.1
```

也可以直接用现代浏览器打开根目录的 `index.html`，或直接通过 GitHub Pages 静态托管。

> **本地管理员模式预览**：进入首页「群友问卷」后，点击右上角 **管理员** 按钮即可弹出验证框。本地预览默认口令为 `100b-admin`（可在管理台内修改；后续接入账号与云同步后将切换为服务端身份鉴权）。

## 目录结构

```text
100bcards/
├── index.html                  # 根路径单文件游戏主程序（HTML + CSS + WebGL/Canvas + JS）
├── privacy.html                # 配套静态页面与样式
├── terms.html
├── contact.html
├── site.css
├── .nojekyll                   # GitHub Pages 静态托管标记
├── assets/                     # 仓库预览图与视觉资源
├── questionnaire/              # 「群友限定包」问卷与规则设计文档
├── .agents/skills/             # 仓内常驻 Agent 技能（repo-review / repo-decisions / repo-governance）
├── .github/                    # CI 工作流、Issue 与 PR 模板
├── .repo-seed/                 # repo-seed 治理清单与升级策略
├── docs/
│   ├── architecture.md         # 模块地图、边界接口与云同步扩展点
│   ├── development.md          # 日常开发工作流与外部来源溯源规范
│   ├── testing.md              # 风险驱动测试策略与分层拓扑
│   ├── decisions/              # 架构与流程决策记录（MADR）
│   ├── specs/                  # 风险边界变更契约（Draft → Approved → Implemented）
│   └── postmortems/            # 故障复盘与永久防护措施
└── scripts/                    # repo-seed 治理门禁脚本与 verify-app.mjs 校验脚本
```

模块边界与后续云同步接入点详见 [docs/architecture.md](docs/architecture.md)。

## 仓库治理与 Agent 开发规范

本仓库遵循 [`repo-seed`](https://github.com/EricSanchezok/repo-seed) 智能体原生（Agent-native）仓库沉淀标准：

- 根目录 [AGENTS.md](AGENTS.md)（并由 [CLAUDE.md](CLAUDE.md) 镜像引用）是人类开发者与 AI Agent 共同遵循的唯一入口规范。
- 关键架构与流程取舍沉淀在 [docs/decisions/](docs/decisions/README.md)（MADR），涉及风险边界的重大演进（如下一步的账号系统与云同步）先在 [docs/specs/](docs/specs/README.md) 形成契约再实现。
- 每次提交前运行治理门禁与应用静态校验：

```bash
node scripts/run-gates.mjs
node scripts/verify-app.mjs
```

## 致谢与版权声明

衷心感谢游戏原作者与上游开源项目作者的精彩创作：

- **游戏原作者与卡面素材**：[**100bcards.com**](https://100bcards.com/)（**Shenhu Xiaode**）—— 《1000亿分之一 / 1 in 100 Billion》游戏创意、人物档案、文案与美术设计的原作者。
- **上游离线开源代码库**：[**eric-thy/100bcards**](https://github.com/eric-thy/100bcards)（**eric-thy**）—— 本项目基于该 MIT 开源单文件离线版本进行二次开发与功能扩展。
- **仓库治理规范**：[**EricSanchezok/repo-seed**](https://github.com/EricSanchezok/repo-seed) —— 提供自治理 Agent 原生仓库规范与验证门禁。

## 许可证与免责声明

- **代码许可**：本仓库中的页面代码、脚本、治理工具与二次开发修改部分以 [MIT 许可证](LICENSE) 开源（`Copyright (c) 2026 WALKERKILLER` 及上游 `Copyright (c) 2026 eric-thy`）。
- **游戏内容与素材版权**：原版历史人物资料、文案及卡面视觉素材来源于 [100bcards.com](https://100bcards.com/)（Shenhu Xiaode），版权归原作者所有，**不在 MIT 许可范围内**；本仓库仅用于个人学习、群内娱乐互动与非商业展示。
- **免责声明**：游戏内历史人物资料、群友问卷计算结果、属性、天赋与稀有度均为程序生成与娱乐设定，不构成任何历史学术依据或心理学评估，请勿用于商业用途。

---

<div align="right">
<a href="#readme-top">↑ 回到顶部</a>
</div>
