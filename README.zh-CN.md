<a id="readme-top"></a>

<div align="right">
<a href="README.md">English</a> | <strong>简体中文</strong>
</div>

<div align="center">

<h1>1 in 100 Billion · 1000亿分之一</h1>

<p><strong>本地优先的人类历史抽卡网页游戏 —— 深度定制十连动画、图鉴模糊检索、「群友限定包」与现代化 Vite + React + TypeScript 模块架构</strong><br />
<sub>从地球历史上的所有人类中抽一张卡，或通过趣味问卷召唤出属于你们群的专属像素限定卡</sub></p>

<p>
<a href="https://github.com/WALKERKILLER/100bcards/stargazers"><img height="22" src="https://m3-markdown-badges.vercel.app/stars/3/3/WALKERKILLER/100bcards" alt="Stars" /></a>
&nbsp;
<a href="https://react.dev"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/React/react3.svg" alt="React" /></a>
&nbsp;
<a href="https://www.typescriptlang.org"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/TypeScript/typescript3.svg" alt="TypeScript" /></a>
&nbsp;
<a href="https://developer.mozilla.org/en-US/docs/Web/HTML"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/HTML/html3.svg" alt="HTML" /></a>
&nbsp;
<a href="https://developer.mozilla.org/en-US/docs/Web/CSS"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/CSS/css3.svg" alt="CSS" /></a>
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

> **版本与架构说明**：连抽版直接运行在根路径 `/`，前端采用 Vite、TypeScript、React 和 Zustand（详见 [ADR-0005](docs/decisions/0005-vite-react-typescript-modular-architecture.md)）。默认构建为纯静态本地版。启用云模式后，通过单进程 Node.js / Hono、Better Auth 和 SQLite 提供邀请码注册、跨设备存档和群友卡实时更新，部署方法见[自托管指南](docs/deployment.md)。

## 核心特色

- **现代化前端模块与缓存分层**：采用 **Vite 6 + TypeScript 5 + React 19 + Zustand + Vitest**，外置可独立缓存的 `.woff` 字体、按领域拆分的 CSS 样式、按需分包的历史人物与 17 语种本地化数据、带完整单元测试的纯 TypeScript 业务核心（`src/core/`），以及隔离的 60fps WebGL / Canvas / Web Audio 渲染引擎（`src/engine/`）。
- **二游美学单抽 / 十连体验**：
  - 档案票签式卡包余量铭牌 + 象牙白单抽与皇家锻金十连双联祈愿按钮。
  - 重制三幕式十连仪式（星穹充能与高稀有度变色演出 → 桌面 `5×2` / 移动端 `2×5` 3D 翻牌悬念大阵 → 完整结算），支持跳过、一键全翻与单卡放大。
  - **移动端黏性悬浮底栏**：十连结算页的「返回主页」与「再抽十连」按钮始终悬浮吸附于视口底部，无需滑动到页面最下方即可直接操作。
- **「群友限定包」完整系统**：
  - **星夜鎏金卡包与市场展示**：独立设计的 3D WebGL 星夜鎏金卡包外观，在市场中拥有专属限定展示位并实时显示 **`✦ 包内 N 张`**。
  - **20 题趣味人格问卷**：填表前附免责与隐私授权说明，前端忠实呈现原题且**不暴露任何维度、分值或校准潜台词**，由纯 TypeScript 规则引擎自动生成六维属性、群友专属天赋与稀有度。
  - **像素形象工坊**：支持输入 QQ 号一键将头像像素化融入动态像素场景（附本地传图兜底），或使用原生像素捏脸自由定制发型、肤色、服装、头饰、手持道具与天色场景；卡片支持填写「此刻的愿望」及选填**生日 / MBTI**（群友卡不显示寿命栏，未填则自动隐藏）。
  - **二游星穹召唤动画**：提交问卷后立即播放全屏星穹召唤仪式（流星坠落、双环星轨、高稀有度异彩跃迁、破界斩光），随后 3D 翻转显化填表人自己的专属完整卡面，支持悬停立体光效、点击查看天赋详情与重播动画。
  - **自助维护云端群友卡**：登录后可修改自己的资料、单道问卷答案和像素形象。草稿保持私密，点击保存后自动更新共享卡池，无需管理员审核。撤回和重新发布沿用同一卡片身份，修改昵称或形象不会重新随机属性。本地版保留口令保护的卡池管理台。
- **高效图鉴模糊检索**：内置内存缓存归一化索引与空闲预热，支持 Unicode / 全半角 / 简繁互转、四层匹配（前缀 → 子串 → 子序列 → 有限编辑距离）、多词 `AND`、稀有度精确过滤、关键词高亮与中文输入法组合态防抖。
- **回归平衡的轮换市场**：沿用原版 3 列 6 格随机货架与基础包 `×5`（5 分钟冷却）规则，仅将随机货架重置周期缩短为 **3 分钟**；`群友限定包` 与 `黄金名人包` 共享同等黄金池刷新概率及等级里程碑免费领取曲线。
- **本地优先与存档恢复**：支持 17 种界面语言和 JSON 存档迁移。本地版使用 `human-archive-pixel-2`；云模式保留旧存档原件，按游客和账号分别存储。两台设备都产生新进度时，需要明确选择保留哪份，并在覆盖前留下恢复副本。

## 快速开始

需要 Node.js >= 22.13.0，以及 `package.json` 指定版本的 pnpm：

```bash
git clone https://github.com/WALKERKILLER/100bcards.git
cd 100bcards

pnpm install --frozen-lockfile

# 启动 Vite 开发服务器（支持热更新，访问 http://127.0.0.1:8080/）
pnpm dev

# 或构建纯静态产物到 dist/ 并本地预览
pnpm build
pnpm preview
```

启用邀请码注册和共享卡池时，按[自托管指南](docs/deployment.md)设置 `VITE_CLOUD_ENABLED=true`，配置后端环境、执行迁移并生成首个邀请码。管理员可在面板批量发码，也可使用限定权限的 API 凭证调用接口。[OpenAPI 与生成类型](docs/api/README.md)覆盖全部后端操作。默认构建无需后端。

> **本地管理台预览**：本地版默认预览口令为 `100b-admin`，可在管理台修改。这个口令不授予云端权限；云模式通过已验证账号维护自己的卡片。

## 目录结构

```text
100bcards/
├── index.html                  # 极简 Vite HTML 入口
├── package.json                # pnpm 脚本与依赖（Vite 6 / React 19 / TS 5 / Zustand 5 / Vitest）
├── vite.config.ts              # 相对路径静态构建（base: './'）与分包配置
├── public/                     # 配套静态页面与资源（privacy/terms/contact/site.css/.nojekyll）
├── src/
│   ├── main.tsx                # React 19 挂载入口与模块化 CSS 引入
│   ├── App.tsx                 # 应用外壳，连接 Zustand 状态与游戏引擎生命周期
│   ├── assets/fonts/           # 外置 Archive WOFF 字体文件
│   ├── styles/                 # 按领域拆分的样式与账号弹窗样式
│   ├── components/             # React 19 界面外壳与仪式遮罩组件
│   ├── stores/                 # Zustand 响应式状态层（云同步扩展接缝）
│   ├── sync/                   # 按账号隔离的本地存储与 HTTP / SSE 同步
│   ├── core/                   # 纯 TypeScript 核心规则 + Vitest 单元测试（__tests__/）
│   ├── data/                   # 独立分包的历史人物、17 语种本地化与问卷数据
│   └── engine/                 # 隔离的 WebGL / Canvas / Web Audio 命令式引擎
├── server/                     # 认证接口、SQLite 迁移、卡片发布、事件通知与测试
├── assets/                     # 仓库预览图与视觉资源
├── questionnaire/              # 「群友限定包」问卷与规则设计文档
├── .agents/skills/             # 仓内常驻 Agent 技能（repo-review / repo-decisions / repo-governance）
├── .github/                    # CI 工作流、Issue 与 PR 模板
├── .repo-seed/                 # repo-seed 治理清单与升级策略
├── docs/                       # 架构、开发、测试、MADR 决策、Spec 契约与复盘文档
└── scripts/                    # repo-seed 治理门禁脚本与 verify-app.mjs 校验脚本
```

模块边界详见 [docs/architecture.md](docs/architecture.md)，后端运维见 [docs/deployment.md](docs/deployment.md)。

## 仓库治理与 Agent 开发规范

本仓库遵循 [`repo-seed`](https://github.com/EricSanchezok/repo-seed) 智能体原生（Agent-native）仓库沉淀标准：

- 根目录 [AGENTS.md](AGENTS.md)（并由 [CLAUDE.md](CLAUDE.md) 镜像引用）是人类开发者与 AI Agent 共同遵循的唯一入口规范。
- 关键架构与流程取舍记录在 [docs/decisions/](docs/decisions/README.md)（MADR），涉及风险边界的变更先在 [docs/specs/](docs/specs/README.md) 形成契约再实现。
- 每次提交前运行完整校验流水线（治理门禁 + 单元测试 + 类型构建 + 产物校验）：

```bash
pnpm verify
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
