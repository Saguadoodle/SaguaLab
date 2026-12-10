---
task_id: 2026-12-10-sagualab-multi-discipline
title: 升级更名为 SaguaLab（电气工程虚拟实验台）并新增数字电子技术与电力电子技术板块（v2.0.0）
status: APPROVED
owner: user
branch: main
updated_at: 2026-12-10
---

# 升级更名为 SaguaLab（电气工程虚拟实验台）并新增数字电子技术与电力电子技术板块

## 1. 背景与目标（Goal）
- **要解决什么问题**：当前仓库仅以「电机学虚拟实验台」单课程视角组织页面与文档，缺乏多学科顶层导航与扩展骨架，无法直接承接后续要加入的数字电子技术、电力电子技术等电气工程课程实验。
- **本次目标**：
  1. 将项目品牌全面升级更名为 **SaguaLab（电气工程虚拟实验台）**，把现有实验五～九整体收拢为一级板块「**电机学实验**」。
  2. 新增「**数字电子技术实验**」与「**电力电子技术实验**」两个一级学科板块，建立统一的多学科注册表（`disciplines.js`）、一级学科切换栏、板块视图与可扩展接入骨架，方便后续补充实验指导书后快速落地具体实验。
  3. 保持既有全部电机学实验（`#lab-5`～`#lab-9`）功能、物理仿真、接线台与导出完全无回归；补齐 `.gitignore` 清理 `.DS_Store`；同步更新 `README.md`、`AGENTS.md`、`CHANGELOG.md` 与 `index.html` 缓存版本号。
- **非目标（Non-Goals）**：
  - 本次不虚构数字电子技术或电力电子技术的具体实验电路/仿真模型（待用户提供实验指导书后再按单独计划逐一实施）。
  - 本次不在脚本内强行重命名本地文件夹或 GitHub 远端仓库名（避免路径中断，可在上线后通过 GitHub Settings 一键改名并同步 remote）。
  - 不引入构建工具或外部第三方运行时依赖，保持纯静态网页与 GitHub Pages 部署。
  - 未经用户明确授权不执行 `git push`。

## 2. 验收标准（Acceptance Criteria）
> 每条必须客观、可核查。
- [x] AC-1: 页面标题、顶栏品牌、`<meta name="description">`、`README.md` 与 `AGENTS.md` 均统一更名为 **SaguaLab · 电气工程虚拟实验台**。
- [x] AC-2: 顶部具备清晰的一级学科导航栏，包含 3 个平级板块：
  - `电机学实验`（`#machines`，内含二级导航 `#lab-5`～`#lab-9`）；
  - `数字电子技术实验`（`#digital`）；
  - `电力电子技术实验`（`#power-electronics`）。
- [x] AC-3: 路由与旧链接完全兼容：
  - 访问 `#lab-5`～`#lab-9` 自动激活「电机学实验」板块并切换到对应实验；
  - 访问 `#machines` 进入「电机学实验」板块（默认/保持当前电机实验）；
  - 访问 `#digital`、`#power-electronics` 展示对应学科板块的定位说明、筹备状态卡片与后续实验接入规划，且正确隐藏电机学专属的拟真度滑块、帮助/重置按钮与电机实验区。
- [x] AC-4: 抽象出独立的数据源 `disciplines.js`（`globalThis.SaguaLabDisciplines`），统一管理学科元数据、路由与板块状态，后续新增学科或具体实验无需大改 `index.html` 与 `workbench.js` 骨架。
- [x] AC-5: 电机学实验五～九全部功能无回归（逐端子接线、仿真、拟真度滑块、步骤辅助、隐藏演示入口、曲线、`.xlsx` / CSV 导出均正常）；`.gitignore` 已添加并移除已跟踪的 `.DS_Store`。
- [x] AC-6: `index.html` 全部外部资源查询参数同步更新（`?v=20261210.2`），`CHANGELOG.md` 新增本次版本记录；本地全量 `node --check *.js` 与浏览器实测（`#machines`、`#lab-5`～`#lab-9`、`#digital`、`#power-electronics`，桌面端 1280 px 与移动端 390 px）控制台零报错、无 404。

## 3. 实施步骤（Execution Plan）
> 按依赖顺序拆分为原子步骤，每步写清目标文件、改动要点和验证方式。

- [x] **Step 1: 建立多学科元数据注册表（`disciplines.js`）**
  - **涉及文件**：`disciplines.js`（新建）
  - **改动要点**：
    - 遵循 `'use strict'` + IIFE 规范，挂载 `globalThis.SaguaLabDisciplines`。
    - 定义 3 个一级学科：`machines`（电机学实验，状态 `active`，包含实验 5～9）、`digital`（数字电子技术实验，状态 `planned`，含学科简介与待补充实验方向说明）、`power-electronics`（电力电子技术实验，状态 `planned`，含学科简介与待补充实验方向说明）。
    - 提供哈希解析辅助函数（将 `#lab-5`～`#lab-9`、`#machines`、`#digital`、`#power-electronics` 与无哈希入口解析为 `{ discipline, lab }`）。
  - **验证方式**：`node --check disciplines.js`。

- [x] **Step 2: 升级主页面结构与样式（`index.html`、`workbench.css`）**
  - **涉及文件**：`index.html`、`workbench.css`
  - **改动要点**：
    - `index.html`：
      - 将 `<title>`、`<meta name="description">` 及顶部品牌区更新为 **SaguaLab · 电气工程虚拟实验台**；
      - 在 `.lab-nav` 上方新增一级学科导航 `<nav class="discipline-nav" id="discipline-nav" aria-label="学科板块">`；
      - 新增通用待建设学科视图容器 `<section id="discipline-hub" hidden>`，展示学科标题、简介、状态标签、待补充实验方向卡片及「返回电机学实验」快捷入口；
      - 引入 `<script src="./disciplines.js?v=20261210.2"></script>`，并将全部外部 `.css` / `.js` 查询参数统一升级为 `?v=20261210.2`。
    - `workbench.css`：
      - 为 `.discipline-nav` 与 `#discipline-hub` 编写与现有深色仪器台风格一致的样式，适配 1280 px 桌面端与 390 px 移动端，尊重 `prefers-reduced-motion`。
  - **验证方式**：检查 HTML 结构语义、`aria-current` 属性与 CSS 响应式规则。

- [x] **Step 3: 适配顶层工作台路由与学科切换（`workbench.js`）**
  - **涉及文件**：`workbench.js`
  - **改动要点**：
    - 引入 `globalThis.SaguaLabDisciplines`，扩展 `navigate()` 支持学科级与实验级双重路由；
    - 切换到 `digital` 或 `power-electronics` 时：渲染 `#discipline-hub`、隐藏 `#lab-six`、`#unit-lab`、电机二级 `.lab-nav` 以及电机专属的顶栏控制项（拟真度滑块、实验概览/步骤/重置按钮）；
    - 切换回 `machines` 或任意 `#lab-5`～`#lab-9` 时：恢复电机二级导航、顶栏控制项及对应实验状态，确保实验五～九无任何回归；
    - 保留 `arcade.js` 依赖的 `.lab-nav [data-lab-link]` DOM 结构不变。
  - **验证方式**：`node --check workbench.js`，浏览器实测 3 个学科与 5 个电机实验来回切换。

- [x] **Step 4: 清理仓库卫生并更新文档与变更日志（`.gitignore`、`README.md`、`AGENTS.md`、`CHANGELOG.md`）**
  - **涉及文件**：`.gitignore`（新建）、`README.md`、`AGENTS.md`、`CHANGELOG.md`
  - **改动要点**：
    - 创建 `.gitignore` 忽略 `.DS_Store`、临时日志与编辑器缓存，并执行 `git rm --cached .DS_Store` 移除已误入库的 `.DS_Store`；
    - 更新 `README.md`：标题与定位升级为 **SaguaLab（电气工程虚拟实验台）**，列出三大一级板块（电机学实验已上线、数字电子技术实验与电力电子技术实验待补充指导书），保留电机学实验五～九完整说明与仿真参数口径；
    - 更新 `AGENTS.md`：更新项目名、多学科目录/模块说明（新增 `disciplines.js`）、路由兼容范围（`#machines`、`#digital`、`#power-electronics`、`#lab-5`～`#lab-9`）；
    - 更新 `CHANGELOG.md`：新增 `## [2.0.0] - 2026-12-10` 里程碑大版本记录。
  - **验证方式**：全量 `node --check *.js`、`git diff --check`，本地静态服务 + 浏览器完整核验控制台零报错、无 404。

## 4. 约束与边界（Constraints & Guardrails）
- **禁止修改**：
  - 不得修改 `machines.js`、`wiring.js`、`experiment-settings.js`、`experiment-wiring.js`、`experiment-session.js`、`lab-assist.js`、`lab-ui.js`、`unit-wiring.js`、`excel.js`、`arcade.js`、`instrument-panel.css`、`assets/saguadoodle.jpg`、`.nojekyll` 及 `index.html` 中实验六内联仿真核心逻辑。
- **技术与规范要求**：
  - 严格遵守零构建原生 JS（`'use strict'` + IIFE）规范与缓存 `?v=` 统一更新约定。
- **Git 规则**：严格先在本地完成测试验证，未经用户明确授权不得 `git push`。

## 5. 待确认问题（Open Questions）
> `DRAFT` 阶段记录需要用户拍板的问题；进入 `READY_FOR_EXECUTE` 前必须全部解决。
- [x] Q1（默认入口 & 版本号）：**已确认**——无哈希打开站点时直接进入「电机学实验 · 实验六」（顶部常驻三大一级学科切换栏），保证旧链接 100% 兼容；版本号确定为里程碑大版本 **`v2.0.0`**。
- [x] Q2（GitHub 仓库名与本地文件夹重命名）：**已确认（分两步）**——本次先在代码与文档内全面更名为 `SaguaLab`；推送稳定后再在 GitHub Settings 中将仓库改名为 `SaguaLab` 并同步本地目录与 `git remote`。
- [x] Q3（数字电子技术 & 电力电子技术占位板块呈现方式）：**已确认**——展示清晰的学科简介、筹备中的典型实验方向列表（明确标注“待补充实验指导书”）及统一接入架构，不放假数据或不可用的空交互控件。

---

## 6. 执行记录（Execution Log — 由 `codex` 填写）
> 每次执行或返工追加一轮记录，不覆盖历史。

### Run 1（2026-12-10，由 `codex` 完成实施，`agy` 接手收尾验证）
- **实际改动文件**：
  - `disciplines.js`（新建）：挂载 `globalThis.SaguaLabDisciplines`，定义 `machines`、`digital`、`power-electronics` 三个一级学科与 `parseHash()`。
  - `.gitignore`（新建）并 `git rm --cached .DS_Store`：忽略 `.DS_Store`、`*.log`、IDE 缓存。
  - `index.html`、`workbench.css`、`workbench.js`：品牌更名为 `SaguaLab · 电气工程虚拟实验台`，新增一级学科导航栏、`#discipline-hub` 筹备视图与学科/实验双层路由；外部资源统一升级为 `?v=20261210.2`。
  - `README.md`、`AGENTS.md`、`CHANGELOG.md`：同步升级为 SaguaLab `v2.0.0`。
- **异常说明**：`codex` 在完成全部文件改动后、执行最后一步浏览器脚本时触发用量上限退出；经用户确认后由 `agy`（Gemini 4 Neon Medium）接手完成全量验证与收尾记录。

---

## 7. 审查记录（Review Log — 由 `agy` 填写）
> 每次审查追加一轮记录，问题按严重级别编号，便于 `codex` 逐项修复。

### Review Round 1（2026-12-10）
- **审查结论**：`APPROVED`
- **核对摘要**：
  - **边界合规**：逐文件审查全部改动，禁止修改的所有电机仿真、接线、导出及实验六内联仿真逻辑均未触碰。
  - **AC-1 ~ AC-6 核验**：全部达成；全量 `node --check *.js` 通过；通过本地 HTTP 服务 + `ego-browser` 实测无哈希默认入口（实验六）、`#lab-5`～`#lab-9`、`#digital`、`#power-electronics` 与 `#machines` 往返状态保留，控制台零报错、无 HTTP 404。
- **问题清单**：无 `[Blocker]`。
