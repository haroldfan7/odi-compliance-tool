# AGENTS.md — 中国对外投资（ODI）全维度合规可视化判断系统 AI 协作宪章

本文件为 `/Users/harold/Documents/法律项目工作区/ODI判断工具` 工作区内所有 AI Agent（含主控 Agent、法研子 Agent、编码子 Agent）的强制行为准则。开始任何调研、文档编写或代码修改前，**必须先完整阅读本文件**与 [DEVELOPMENT.md](./DEVELOPMENT.md)。

---

## 一、权威上下文索引（Single Source of Truth）

按优先级依次阅读：

1. **精细化开发方案与任务执行卡**：[DEVELOPMENT.md](./DEVELOPMENT.md)（任务拆解 `T00`–`T09`、冻结的 JS 数据契约、Owned Files 边界与客观验收命令）
2. **产品愿景与高层看板**：[backlog.md](./backlog.md)（产品定位、视觉气质与整体路线）
3. **法规基线与真值表（Stage 1 产出后生效）**：
   - `docs/现行ODI全量法规汇编-2026.12.md`（`T01d` 产出、`T02r` 复核定稿，唯一法规原文与 `statuteId` 基准）
   - `docs/规则逻辑真值表与边界规范.md`（`T02` 产出、`T02r` 复核定稿，唯一业务规则与 `Rule ID` 基准）
   - `docs/法规与逻辑跨模型复核报告.md`（`T02r` 产物，`GPT 6.3 astra` `high` 模式独立复核记录）
4. **下游挂载规范（只读参考）**：
   - [律师工作站/AGENTS.md](../律师工作站/AGENTS.md)
   - [律师工作站/scripts/verify-build.mjs](../律师工作站/scripts/verify-build.mjs)
   - [律师工作站/scripts/sync-tools.mjs](../律师工作站/scripts/sync-tools.mjs)

---

## 二、六条不可逾越的开发红线（Hard Guardrails）

### 1. 2026.12 现行法规口径红线（零编造、清零废止旧规）
- **严禁凭记忆编造条款号、门槛金额或办理时限**。所有写入 `statutes-data.js` 与 `rules-engine.js` 的规则必须可精确溯源至 `docs/现行ODI全量法规汇编-2026.12.md` 中经核验的官方文号与条号。
- **彻底清零已废止旧规**：国家发改委 2017 年第 11 号令已于 **2026 年 12 月 1 日** 被 **发改委令第 49 号** 废止。严禁将原 11 号令条文（如“非敏感境外再投资仅 ≥ 3 亿美元需大额报告”“仅限企业不含自然人”）当作现行规则写入引擎；原 11 号令仅允许在「新旧对比预警」中明确标注为“原 11 号令（已废止）”。
- **如实标注实务衔接边界**：对于截至 2026.12 仍处于配套细则过渡期或窗口实操存在差异的事项（例如商务部配套修订衔接、自然人非返程纯对外直投外汇通道现状），必须以“实务衔接提示”形式明确提示，**严禁自行拍板定性为“确定可办”或“确定免办”**。

### 2. 纯静态、零依赖与离线 `file://` 直开红线
- 产物目录 `odi-compliance/` 必须 100% 为原生 HTML + CSS + Vanilla JS，整目录总体积严格 **`< 180KB`**（远低于律师工作站 `L1-app` 2MB 门禁上限）。
- **严禁引入构建框架或第三方包**：禁止 React/Vue/Tailwind/Vite/Webpack 等前端框架，禁止 `node_modules` 运行时依赖。
- **严禁引入任何外部网络资源**：禁止引用 `fonts.googleapis.com`、`unpkg.com`、`cdn.jsdelivr.net`、`cdnjs.cloudflare.com` 等外部 CDN、远程字体或外网图标；禁止添加任何埋点或外发请求。
- **严禁破坏 `file://` 双击离线运行**：
  - 禁止在 `odi-compliance/` 内使用 `fetch()` 或 `XMLHttpRequest` 加载本地 JSON/HTML 文件（本地 `file://` 打开会触发浏览器 CORS 拦截）；
  - 禁止在 `odi-compliance/index.html` 中使用 `<script type="module">`（本地 `file://` 打开同样会触发 CORS 拦截）；
  - 所有 JS 文件必须通过普通 `<script src="js/..."></script>` 按依赖顺序同步加载，且数据与引擎模块必须采用 **UMD 双环境导出**（浏览器挂载至 `window.ODI_*`，Node 测试通过 `module.exports` 导入）。

### 3. 数据、引擎与 UI 严格解耦红线
- `js/rules-engine.js` 必须保持 **100% 纯函数、零 DOM/window 读写依赖**，确保可在 Node 环境下直接运行全量单元测试。
- 禁止在 `ui-*.js` 或 `app.js` 中编写业务合规判定逻辑，UI 层仅消费 `ODIRuleEngine.evaluate(input)` 的结构化输出。
- 禁止将大段法条原文硬编码在 UI 渲染代码中，法条正文统一从 `js/statutes-data.js` 按 `statuteId` 索引读取。

### 4. 「章法」极简博客风审美克制红线
- 严格对齐律师工作站视觉 Token：暖白底色 `#FDFDFC`、近黑正文 `#252525`、次级文字 `#666666`、弱化说明 `#888888`、细分隔线 `#E8E8E6`、深灰绿强调 `#345D52`、仅在核准/红线预警处克制使用低饱和琥珀/砖红语义色。
- 全站仅用系统原生宋体栈（标题）+ 系统黑体栈（正文/表单/表格）；严禁大色块卡片墙、毛玻璃、花哨渐变、厚重阴影或花哨动画。
- 保持桌面端可读字号与留白，手机端及微信内置浏览器零横向溢出，`@media print` 输出清爽 A4 初筛核查底稿。

### 5. 公开仓库隐私脱敏与律师执业合规红线
- **全仓公开脱敏**：本仓库（`haroldfan7/odi-compliance-tool`）为 GitHub **Public 公开仓库**。严禁在任何代码、文档（含 `docs/` 法研汇编与核验报告）、测试用例或 Git 提交信息中写入真实客户名称、具体项目代码、真实律师姓名、律所名称或个人微信号；所有案例与预设必须基于公开法律法规抽象。
- `odi-compliance/index.html` 必须显式包含 **`规则基准 2026.12`** 与字面量 **`免责提示`**（满足 `律师工作站/scripts/verify-build.mjs` 静态门禁检查）。
- `docs/` 与 `tests/` 为研发与核验资产，绝不纳入 `tool-manifest.json` 发布白名单，绝不进入公开站点的静态工具目录。

### 6. 客观门禁放行、反对抗审查铁律与唯一法规跨模型复核
- **客观机器核验为唯一合并准绳（Objective Gates Only）**：
  - 除下述 Stage 1 法规基线复核外，所有任务是否合格 **100% 以确定性客观门禁为准**（本地 `npm run verify` 退出码 `0` + 远端 GitHub Actions CI `verify` Job 绿灯）。
  - **达到客观标准立即自动推进下一步（Commit → Push → PR → Auto-Merge），严禁反复重复验证**；在未产生新修改的情况下，严禁重复跑已通过的测试或校验命令。
- **严禁多 Agent 之间对抗式审查（No Adversarial AI Review）**：
  - 严禁派生“Code Reviewer / 审查 Agent / 挑刺子 Agent”对已通过客观门禁的代码或文档进行主观风格挑剔、吹毛求疵的审美争论或打回重写；
  - 严禁主 Agent 与子 Agent 之间陷入“提主观意见 → 返工辩解 → 再审查”的多轮拉锯（Ping-Pong Loops）；
  - 任何需要防范的真实工程缺陷（如体积超标、断链、外链 CDN、悬空 `statuteId`、误用 `fetch`/`type="module"`），一律沉淀为 `scripts/verify-odi.mjs` 中的确定性机器断言。
- **唯一法定实质复核例外（`T02r`）**：对法律合规工具而言，法规检索的准确性、完整性与规则逻辑整合判断是产品生命线。完成 `T01d`（法规总汇编）与 `T02`（规则逻辑真值表）后、进入编码阶段前，**启动单轮独立子代理（指定 `GPT 6.3 astra` · `high` 推理模式）执行一次深度法规与逻辑复核完善**，核查结果一次性回写基线文档，绝不拉锯；随后在 **`T02r` 后设立唯一 1 处律师口径确认门禁（Human Gate）**，确认后 Stage 2～Stage 4 全自动连续推进至上架。

---

## 三、核心 ODI 合规引擎防错铁律

任何修改 `rules-engine.js` 或 `statutes-data.js` 的 Agent，必须逐项核验以下 6 条防错红线不得退化：

1. **敏感类一票升格核准**：只要命中敏感国家/地区或敏感行业，无论金额大小、无论直接投资还是受控境外再投资，发改线一律升格为**事前核准**（触及特大额则叠加报国务院核准提示），商务线同步升格为**核准**。
2. **发改委 49 号令境外再投资零门槛事前报告**：通过受控境外企业开展非敏感境外再投资，**不论金额是否达到 3 亿美元**，均须在项目实施前至少 **10 个工作日** 提交境外再投资报告；严禁残留原 11 号令“< 3 亿美元免报告”的过时逻辑。
3. **实质控制穿透认定**：即便境内主体在境外企业中表决权 `< 50%`，只要勾选“实质控制穿透”，即认定为受控境外企业，适用境外再投资事前报告与相关义务。
4. **自然人发改备案 × 外汇通道错位预警**：境内居民个人对外直接投资虽纳入 837 号令及 49 号令监管（向户籍地或经常居住地省级发改备案），但外汇端须严格区分 **37 号文返程投资 SPV 登记** 与 **非返程纯个人对外直投**，非返程场景必须弹出高优先级外汇通道瓶颈预警。
5. **外汇第一层级原则 ≠ 免除年度例行报送**：集团内部境外下层股权无偿划转且境外第一层级企业未变化、无境内资金出境时，不触发外汇单次变更登记，但**每年 1 月 1 日–6 月 30 日直接投资存量权益登记**及发改/商务年度例行报告仍须照常显示。
6. **已出资未登记红线拦截**：只要勾选“已先出资/已设立但未办理登记”，外汇线（及对应发改/商务合规提示）必须立即标红预警，指向外汇局个案集体审议补登记（而非银行常规通道）与 837 号令/49 号令补救及罚则风险提示。

---

## 四、全自动 GitOps 持续交付闭环（End-to-End Automated Pipeline）

远端 GitHub 公开仓库 `haroldfan7/odi-compliance-tool` 已完成自动化基线配置：**`allow_auto_merge = true`**、**`delete_branch_on_merge = true`**、**`allow_squash_merge = true`**，且 `main` 分支保护仅要求 GitHub Actions 必检项 **`verify`** 绿灯、**零人工审批**。

每个任务严格按以下 6 步全自动执行（已获用户常驻授权，客观门禁一绿即推进，不反复验证）：

```mermaid
flowchart LR
    Branch["1. 切出任务分支<br/>feat/T0x-..."] --> Build["2. 在 Owned Files 内实现<br/>并勾选 DEVELOPMENT.md"]
    Build --> Verify["3. 单次本地客观门禁<br/>npm run verify (Exit 0)"]
    Verify --> PushPR["4. 自动 Commit & Push<br/>gh pr create + auto-merge"]
    PushPR --> CI["5. GitHub Actions CI<br/>verify 门禁绿灯"]
    CI --> Merge["6. 服务端自动 Squash Merge<br/>并自动删除临时分支"]
```

### 标准自动化执行协议

1. **确认前置依赖并切出隔离分支**：
   - 保持本地 `main` 最新：`git checkout main && git pull --ff-only`。
   - 打开 [DEVELOPMENT.md](./DEVELOPMENT.md) 进度总表，仅认领所有前置依赖均为 `[x]` 的任务，从 `main` 切出分支（命名规范：`feat/T0x-<slug>`、`docs/T0x-<slug>`、`fix/<slug>`）。
2. **严守文件边界与冻结契约**：
   - 仅创建或修改该任务卡 `Owned Files` 列出的文件，并**在同一分支内**将 [DEVELOPMENT.md](./DEVELOPMENT.md) 对应任务状态从 `[ ]` 勾选为 `[x]`（避免合并后再产生多余文档提交）。
   - 严格遵守 `DEVELOPMENT.md` 第一章冻结的 `OdiInput`、`OdiResult`、`StatuteEntry`、`PresetEntry` 接口名称与枚举值。
3. **单次本地客观门禁（Verify Once）**：
   - 运行任务卡指定的客观验收命令（默认 `npm run verify`；如属单测任务可先 `npm test` 再 `npm run verify`）。
   - 若失败则直接定位修复直至退出码 `0`；**一旦退出码 `0`，立即进入提交与开 PR 流程，严禁再做主观审查或无意义重跑**。
4. **自动 Commit、Push 与创建 PR**：
   - `git add -A && git commit -m "feat(T0x): <concise summary>"`
   - `git push -u origin HEAD`
   - `gh pr create --base main --fill`（在 T3 Code 环境中同步调用 `link_pull_request` 关联 PR）。
5. **开启服务端自动 Squash Merge 并清理分支**：
   - 创建 PR 后立即执行：`gh pr merge --auto --squash --delete-branch`。
   - GitHub Actions 自动运行 `verify` 客观门禁，变绿瞬间由 GitHub 服务端自动 Squash Merge 合入 `main` 并删除远端临时分支（如需等待合并完成再推进下一依赖任务，使用环境原生 `watch_pull_request`，**严禁使用 `sleep` 循环或 `gh pr checks --watch` 阻塞轮询**）。
6. **切回最新 `main` 推进下一任务**：
   - 合并完成后执行 `git checkout main && git pull --ff-only`，无缝认领下一可执行任务。
   - **安全底线**：严禁向 `main` 直接 `git push` 或 `--force` 强推；严禁跳过本地 `npm run verify` 或 CI 门禁。
