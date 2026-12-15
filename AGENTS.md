# SaguaLab · 电气工程虚拟实验台 AI 协作规则

本仓库是面向电气工程课程的纯静态虚拟实验台，支持 GitHub Pages 部署。电机学实验覆盖实验五～九；数字电子技术实验覆盖实验十四（74LS151）与实验二十六（74LS20 表决电路）；电力电子技术实验覆盖实验一、三、九、十。

## 协作工作流（Plan → Execute → Review）

本仓库纳入全局 `workflow-skills`（`plan` / `execute` / `review`）双代理协作体系：

1. **规划（AGY / `plan`）**：所有新功能、重构或非 trivial 修复须先在 `plans/YYYY-MM-DD-<task-slug>.md` 建立 `DRAFT` 计划，经用户明确确认后更新为 `READY_FOR_EXECUTE` 并调度 Codex 执行。规划阶段严禁修改业务代码。
2. **执行（Codex / `execute`）**：严格按已批准计划实施并完成本地验证，在计划文件第 6 节追加 `Execution Log` 后将状态更新为 `READY_FOR_REVIEW`。
3. **审查（AGY / `review`）**：独立核对真实 `git diff`、验收标准与本地验证结果，将结论写入第 7 节。通过后更新为 `APPROVED`，未经用户明确授权严禁执行 `git push`。

## 架构与模块边界

项目为**零构建、纯原生 HTML/CSS/JS 静态站点**，通过 IIFE 挂载到 `globalThis` 并严格依赖 `index.html` 中的加载顺序。严禁未经计划批准引入打包工具（Vite/Webpack 等）或外部 CDN 运行时依赖。

| 文件 | 职责与全局接口 |
| --- | --- |
| `index.html` | 主页面结构、基础样式、实验六内联仿真（`globalThis.machineLabSimulation`）与全部外部资源加载顺序 |
| `disciplines.js` | `globalThis.SaguaLabDisciplines`：一级学科元数据、板块状态、筹备方向与哈希解析 |
| `digital-logic.js` | `globalThis.DigitalLab`：74LS151 / 74LS20 逻辑仿真、分频序列波形与数电实验配置 |
| `digital-wiring.js` | `globalThis.DigitalLabWiring`：DIP-16 / DIP-14 逐引脚接线拓扑、示范线与校验 |
| `digital-workbench.js` | `globalThis.DigitalWorkbench`：数电接线台、0/1 开关、LED、逻辑示波器与导出控制器 |
| `pe-models.js` | `globalThis.PowerElectronicsLab`：单相与三相半波整流、有源逆变、直流斩波、单相 SPWM 波形和实验配置 |
| `pe-wiring.js` | `globalThis.PowerElectronicsWiring`：DJK 挂件逐端子拓扑、接线分组、示范线与校验 |
| `pe-workbench.js` | `globalThis.PowerElectronicsWorkbench`：挂件接线、上电互锁、仪表、双踪示波器、记录与导出 |
| `workbench.css`、`instrument-panel.css` | 工作台布局、仪表盘与响应式样式 |
| `machines.js` | `globalThis.MachineLab`：同步发电机与异步电动机物理仿真模型、额定参数与拟真扰动算法 |
| `excel.js` | 纯前端 `.xlsx`（OpenXML/ZIP）与表格导出工具，零外部依赖 |
| `lab-ui.js` | `globalThis.MachineLabUi`：特性曲线与通用仪表/表格 UI 渲染 |
| `wiring.js` | `globalThis.MachineLabWiring`：并查集连通判定、五色导线配色及 D34-3 瓦特表 `U1`/`U2` 独立蓝孔端子定义 |
| `experiment-settings.js` | `globalThis.MachineLabSettings`：实验五、七、八、九分项配置、限值与绕组元数据 |
| `experiment-wiring.js` | `globalThis.MachineExperimentWiring`：实验五、七、八、九各分项接线拓扑、校验与示范线定义 |
| `experiment-session.js` | `globalThis.MachineExperimentSession`：实验五、七、八、九运行状态机、采样记录与数据来源标注 |
| `lab-assist.js` | `globalThis.MachineLabAssist`：原理说明、步骤导航与「跳过此步」前置补齐逻辑 |
| `unit-wiring.js` | 实验五、七、八、九逐端子交互接线台 UI 控制器 |
| `workbench.js` | 一级学科视图与电机学实验切换、拟真度滑块、本地状态存储与渲染循环 |
| `arcade.js` | 开发者名片弹窗与隐藏演示数据生成入口 |
| `.nojekyll`、`assets/` | GitHub Pages 静态部署标记与静态图片资源 |

## 核心红线与技术约定

1. **路由与部署兼容**：
   - 保持 `.nojekyll` 存在，确保直接打开 `index.html` 或通过 GitHub Pages 根路径/子路径访问均正常。
   - 保持旧链接默认进入实验六，`#lab-5`、`#lab-6`、`#lab-7`、`#lab-8`、`#lab-9` 可直达对应实验。
   - `#machines` 进入当前电机实验（首次默认实验六）；`#digital`、`#digital-14`、`#digital-26` 进入数字电子技术实验；`#power-electronics` 默认进入实验一，`#pe-1`、`#pe-3`、`#pe-9`、`#pe-10` 进入对应电力电子实验。
2. **缓存刷新约定**：
   - `index.html` 引入外部 `.css` / `.js` 时统一携带版本查询参数（如 `?v=20261208.5`）。凡修改外部脚本或样式并准备发布时，须同步递增 `index.html` 中对应的 `?v=` 参数，避免 GitHub Pages 浏览器缓存导致脚本版本错配。
3. **物理模型与教学口径**：
   - 同步发电机额定线电压 `220 V`、额定线电流 `0.45 A`（工作演示上限 `0.44 A`）、同步转速 `1500 r/min`、`50 Hz`；实验六教学有功基准 `150 W`、V 形曲线约 `75 W`。
   - 实验八按 `220 V`、Δ 接、4 极、`100 W`、`0.50 A` 计算，内部采用 Y 等效电路并在堵转数据按 Δ 接换回每相量。
   - 实验九 DJ17 按 `220 V`、Y 接、4 极、`100 W`、`0.55 A` 计算，转子外串电阻为 0 / 2 / 5 / 15 Ω，堵转测力臂为 0.10 m，DJ23 励磁校正档为 50 mA。
   - 两瓦特表读数保留符号，总有功取两表代数和 `P = PⅠ + PⅡ`；D34-3 电压端子 `U1` 与 `U2` 蓝孔独立接线规则不可退化。
   - 拟真度 `0%`（理想模型）至 `100%`（`50%` 扰动系数的 1.6 倍）标定逻辑及记录表/导出文件中的拟真度与数据来源标注不可丢失。
4. **代码风格**：
   - 保持 `'use strict'` 与 IIFE 封装，不污染未约定的全局变量；遵守系统 `prefers-reduced-motion` 设置。

## 本地验证标准（强制）

本仓库无 `package.json` 构建脚本，每次 `execute` 完成前与 `review` 复核时须执行以下本地验证：

1. **JS 语法检查**：
   ```bash
   for f in *.js; do node --check "$f" || exit 1; done
   ```
2. **本地静态运行检查**：
   - 启动本地服务（如 `python3 -m http.server 8765`），在浏览器（优先使用 `ego-browser`）验证三个一级学科路由及 `#lab-5`～`#lab-9`、`#pe-1`、`#pe-3`、`#pe-9`、`#pe-10` 实验入口。
   - 确认开发者控制台无 JS 报错、无 404 资源请求。
   - 针对本次改动涉及的实验，实测对应核心链路（逐端子接线与检查、上电与参数调节、手动/辅助采样、特性曲线绘制、`.xlsx` 与 CSV 导出）。

## 版本迭代规范（SemVer）

站点公开的哈希路由（`#machines`、`#digital`、`#digital-14`、`#digital-26`、`#power-electronics`、`#pe-1`、`#pe-3`、`#pe-9`、`#pe-10`、`#lab-5`～`#lab-9`）、导出表格列结构与核心实验流程属于版本兼容范围。同一版本包含多类变更时，按影响最高的级别递增：

| 版本级别 | 判定标准 |
| --- | --- |
| Patch `x.y.Z` | 向后兼容的修复：接线判定纠错、仿真数值修正、样式/文案修复、缓存版本号修复等。 |
| Minor `x.Y.0` | 向后兼容的扩展：新增实验分项、交互辅助功能、新图表或导出能力。递增次版本时修订号归零。 |
| Major `X.0.0` | 不兼容变更：改变哈希路由结构、重构导出数据格式或重大交互架构变更。递增主版本时次版本和修订号归零。 |

每次发布须在 `CHANGELOG.md` 记录同版本的日期与变更，完成本地验证并通过 Review 后，在发布提交上创建附注 Git 标签 `vX.Y.Z`；未经用户明确授权，不得执行 `git push` 或推送标签。
