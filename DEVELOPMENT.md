# 中国对外投资（ODI）全维度合规可视化判断系统 — Agent 精细化开发方案（DEVELOPMENT.md）

> **目标定位**：将 [backlog.md](./backlog.md) 的产品蓝图拆解为 **5 个阶段、15 个必选原子任务 + 1 个可选任务（`T00`–`T09`，含 `T02r` 跨模型法规与逻辑复核完善）**，明确冻结数据契约、文件所有权边界（`Owned Files`）、并行拓扑与确定性客观验收命令，确保单 Agent 串行或多 Agent 并行均可零歧义、低内耗、高质量落地。  
> **执行宪章与自动化流水线**：所有参与执行的 AI Agent 必须遵守 [AGENTS.md](./AGENTS.md) —— **本地 `npm run verify` 单次客观门禁 Exit 0 → 自动 Commit → Push → 开 PR → CI `verify` 绿灯服务端自动 Squash Merge 入 `main` 并清理分支；严禁多 Agent 之间对抗式代码审查与反复验证**。  
> **远端仓库**：`https://github.com/haroldfan7/odi-compliance-tool`（Public · 已开启 `main` 分支保护必检 `verify`、零人工审批、`Allow auto-merge` 与合并后自动删分支）  
> **规则基准**：`2026.12`（国务院令第 837 号 + 发改委令第 49 号 + 商务部令第 3 号及 2026 衔接口径 + 外汇局 2024 指引 / 37 号文 / 13 号文 + 国资/安审/金融延伸边界）  
> **挂载目标**：[律师工作站](../律师工作站) → `public/sops/odi-compliance/`（`L1-app` 目录应用，整目录预算 **`< 180KB`**）

---

## 一、架构蓝图与冻结契约（Frozen Contracts）

> **防漂移铁律**：在编写任何业务代码前，先锁定文件布局、模块导出方式与输入/输出 JSON Schema。所有下游任务（`T02`～`T08`）必须严格复用本节定义的字段名与枚举值，禁止私自改名或增删顶层字段。

### 1.1 标准目录与文件分工

```text
ODI判断工具/
├── .github/
│   └── workflows/
│       └── ci.yml                      # GitHub Actions 客观门禁（Job: verify，匹配 main 分支保护）
├── AGENTS.md                           # AI 协作红线、GitOps 自动交付流与 ODI 防错铁律
├── DEVELOPMENT.md                      # 本文件：精细化拆解、冻结契约与任务进度总表
├── backlog.md                          # 产品定位与高层蓝图
├── package.json                        # 零第三方依赖；仅定义 test / verify 脚本
├── tool-manifest.json                  # 对接律师工作站 scripts/sync-tools.mjs 的白名单清单
├── .gitignore
├── scripts/
│   └── verify-odi.mjs                  # 【客观门禁裁判】体积/离线/无CDN/无旧规/单测一键校验
├── docs/                               # 【内部法研与核验区，绝不进入公开站】
│   ├── statutes-01-ndrc-837.md         # T01a：国务院 837 号令 + 发改委 49 号令（含原 11 号令对照）
│   ├── statutes-02-mofcom.md           # T01b：商务部 3 号令 + 2018 暂行办法 + 2026 衔接核验
│   ├── statutes-03-safe-extended.md    # T01c：外汇局 2024 指引/37号文/13号文 + 国资/金融/安审边界
│   ├── 现行ODI全量法规汇编-2026.12.md   # T01d：总汇编与全局 statuteId 编码表
│   ├── 规则逻辑真值表与边界规范.md       # T02 ：7 维决策树、冲突优先级、Rule ID 与 6 预设金标准
│   ├── 法规与逻辑跨模型复核报告.md       # T02r：GPT 6.3 astra (high) 独立复核与完善记录
│   └── 规则与法条独立核验报告.md         # T07 ：法规原文 × 引擎代码逐条核验台账
├── odi-compliance/                     # 【唯一对外发布纯静态产品目录，目标 < 180KB】
│   ├── index.html                      # 主页面骨架（必须含「规则基准 2026.12」与「免责提示」）
│   ├── README.md                       # 离线双击使用说明与规则基准说明
│   ├── css/
│   │   ├── styles.css                  # 「章法」极简博客风全套样式与移动端适配
│   │   └── print.css                   # @media print A4 核查底稿打印专版样式
│   └── js/                             # 按以下顺序通过普通 <script src="..."> 同步加载（禁 type="module"）
│       ├── statutes-data.js            # [UMD] window.ODI_STATUTES    经核验的法条原文库
│       ├── presets-data.js             # [UMD] window.ODI_PRESETS     6 组快捷场景预设
│       ├── rules-engine.js             # [UMD] window.ODIRuleEngine   100% 纯函数判断引擎
│       ├── ui-form.js                  #       window.ODIForm         7 维联动表单与状态管理
│       ├── ui-views.js                 #       window.ODIViews        SVG 路线图 + 三部门矩阵 + 预警条
│       ├── ui-drawer-export.js         #       window.ODIDrawerExport 法条速查抽屉 + Markdown 导出 + 打印
│       └── app.js                      #       启动入口与模块事件总控
└── tests/
    └── rules-engine.test.mjs           # T04 ：Node 原生 node:test 零依赖单测（>= 35 组用例）
```

### 1.2 双环境 UMD 导出约定（保障 `file://` 离线直开 + Node 直接单测）

`statutes-data.js`、`presets-data.js`、`rules-engine.js` 必须采用如下零依赖 UMD 壳，确保：
- 浏览器中无需构建工具、无需 `<script type="module">`、双击 `file://.../index.html` 直接可用；
- Node 20+ 的 `tests/rules-engine.test.mjs` 可通过 `createRequire(import.meta.url)` 直接同步加载测试。

```js
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ODIRuleEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // ... 纯函数实现 ...
  return { evaluate, normalizeInput, RULE_BASELINE: '2026.12' };
});
```

### 1.3 冻结数据契约（Input / Output / Statute / Preset）

#### A. 7 维输入对象 `OdiInput`

| 维度 | 字段名 | 类型与合法枚举值 | 说明 |
| :--- | :--- | :--- | :--- |
| **1. 投资主体** | `investorType` | `'central_soe'` \| `'local_soe'` \| `'private_or_fdi'` \| `'partnership_or_other'` \| `'resident_individual'` \| `'financial_institution'` | 央企 / 地方国企 / 民企及外企 / 合伙及其他组织 / 境内居民个人 / 金融机构 |
| **2. 交易形态** | `transactionType` | `'direct_new_or_ma'` \| `'capital_increase'` \| `'internal_restructure'` \| `'offshore_reinvestment'` \| `'round_trip_spv'` \| `'change_or_termination'` | 直接新设并购 / 增资 / 内部股权划转层级调整 / 受控境外再投资 / 返程投资 SPV / 存量变更延期终止 |
| **3. 投资金额** | `amountTier` | `'zero'` \| `'under_300m'` \| `'gte_300m'` \| `'mega'` | 零对价 / `< 3 亿美元` / `≥ 3 亿美元` / 特大额（触发国务院核准门槛核实） |
| **3. 金额数值** | `amountUsdWan` | `number \| null` | 可选，中方投资额（万美元）；输入数值时自动同步推算 `amountTier` |
| **4. 行业类别** | `industryCategory` | `'general'` \| `'sensitive'` \| `'offshore_finance'` | 一般非敏感行业 / 敏感行业 / 境外金融企业 |
| **4. 敏感行业项** | `sensitiveIndustryTags` | `string[]` | 勾选的敏感行业具体项（枚举清单由 `T01a` 按发改委 49 号令配套敏感行业目录定稿） |
| **4. 安全管制** | `securityFlags` | `{ nationalSecurity: boolean, techExportControl: boolean, importantData: boolean }` | 涉国家安全 / 关键技术出口管制（含跨境人员服务）/ 重要数据出境 |
| **5. 目的地** | `destinationType` | `'general'` \| `'sensitive'` | 一般建交国家地区 / 敏感国家与地区 |
| **5. 敏感原因** | `sensitiveDestReason` | `'none'` \| `'no_diplomatic_ties'` \| `'war_or_unrest'` \| `'sanctions_or_treaty'` | 未建交 / 战争内乱 / 受国际制裁或双边条约限制 |
| **6. 资金方式** | `fundingMode` | `'domestic_fx_or_rmb'` \| `'domestic_non_cash'` \| `'offshore_funds'` \| `'neibaowaidai'` \| `'zero_consideration'` | 境内货币出境 / 境内实物股权债权利息知产出资 / 境外留存利润或融资（不出境）/ 内保外贷 / 无对价划转 |
| **7. 细项排查** | `details` | `{ firstTierChanged: boolean, mofcomCertChanged: boolean, ndrcMajorChanged: boolean, alreadyInvestedWithoutReg: boolean, deFactoControl: boolean, changeSubType: 'none' \| 'change' \| 'extend' \| 'terminate' }` | 境外第一层级变化 / 商务证书变化 / 发改重大变更 / 已先出资未登记 / 实质控制穿透 / 存量变更子类 |

#### B. 引擎输出对象 `OdiResult`

```ts
interface OdiResult {
  meta: {
    ruleBaseline: '2026.12';
    engineVersion: string;
  };
  normalizedInput: OdiInput;
  overallVerdict: {
    qualifiesAsOdi: boolean;
    level: 'approval' | 'filing_or_report' | 'review_needed' | 'routine_only';
    headline: string;        // 一句话核心定性（如“触发发改+商务双核准，并须关注国家安全审查”）
    summary: string;         // 2-3 句简明路径摘要
  };
  roadmapSteps: Array<{
    id: 'qualify' | 'pre_gate' | 'fx_funding' | 'post_event' | 'annual_routine';
    order: 1 | 2 | 3 | 4 | 5;
    title: string;
    status: 'approval' | 'required' | 'verify' | 'bypass';
    badge: string;           // 如“必办核准”“事前报告”“需核实”“本次旁路”
    shortText: string;       // 节点内精炼结论（<= 28 字）
    targetRowIds: string[];  // 点击节点时联动高亮的矩阵行 deptId 列表
    statuteIds: string[];
  }>;
  matrix: Array<{
    deptId: 'ndrc' | 'mofcom' | 'safe' | 'extended';
    deptName: string;        // 如“发改部门”
    ruleLabel: string;       // 如“49 号令”
    visible: boolean;        // extended 仅命中时为 true，其余三部门恒为 true
    authority: {
      name: string;          // 管辖机关（如“省级发改部门”“国家发改委”“注册地银行”）
      timeline: string;      // 办理/报送法定时限摘要
    };
    columns: {
      preApproval: ObligationItem[];
      preFilingOrReport: ObligationItem[];
      postEvent: ObligationItem[];
      annualRoutine: ObligationItem[];
    };
  }>;
  warnings: Array<{
    id: string;
    severity: 'critical' | 'warning' | 'info';
    tag: '49号令新规' | '自然人通道' | '合规红线' | '实务衔接' | '定期义务';
    title: string;
    message: string;
    statuteIds: string[];
    ruleIds: string[];
  }>;
  citedStatutes: string[];   // 本次结果引用的全部去重 statuteId
  appliedRules: string[];    // 命中的全部去重 Rule ID（供单测和核验报告溯源）
}

interface ObligationItem {
  id: string;
  title: string;
  detail: string;
  status: 'approval' | 'required' | 'verify' | 'bypass';
  deadline?: string;
  statuteIds: string[];
  ruleIds: string[];
}
```

#### C. 法条库条目 `StatuteEntry` & 预设条目 `PresetEntry`

```ts
// window.ODI_STATUTES: Record<string, StatuteEntry>
interface StatuteEntry {
  id: string;                // 全局唯一 ID，如 "NDRC49-18", "ST837-02", "MOFCOM3-06", "SAFE2024-8231"
  dept: 'state_council' | 'ndrc' | 'mofcom' | 'safe' | 'extended';
  lawTitle: string;          // 法规全称
  docNumber: string;         // 文号（如“国家发展改革委令第 49 号”）
  effectiveDate: string;     // 生效日期（如“2026-12-01”）
  article: string;           // 条款号（如“第 18 条”）
  shortLabel: string;        // 胶囊标签展示文案（如“49号令 §18”）
  originalText: string;      // 经 T01 核验的官方条文原文（或精准摘录）
  practiceNote: string;      // 简要实务注释 / 新旧变化提示
  status: 'effective' | 'transitional_note';
}

// window.ODI_PRESETS: PresetEntry[]
interface PresetEntry {
  id: string;                // "preset_1" .. "preset_6"
  label: string;             // 顶部胶囊短名称
  description: string;       // 一句话场景说明
  input: OdiInput;           // 完整合法的 7 维输入对象
}
```

---

## 二、精细化任务依赖拓扑与进度总表

### 2.1 任务依赖拓扑图（DAG）

```mermaid
flowchart TD
    subgraph S0["Stage 0：工程底座与自动化门禁"]
        T00["T00 工程目录、package.json<br/>与 verify-odi.mjs 基线门禁"]
    end

    subgraph S1["Stage 1：2026.12 现行全量法规研读、真值表与跨模型复核"]
        T01a["T01a 法研专线 A<br/>国务院 837 号令 + 发改委 49 号令"]
        T01b["T01b 法研专线 B<br/>商务部 3 号令 / 2018 办法 / 2026 衔接"]
        T01c["T01c 法研专线 C<br/>外汇局 2024 指引 / 37 / 13 + 国资安审"]
        T01d["T01d 法规总汇编归拢<br/>& 全局 statuteId 编码表"]
        T02["T02 7 维规则逻辑真值表<br/>& 6 预设金标准"]
        T02r["T02r 跨模型独立复核完善<br/>子代理: GPT 6.3 astra (high)"]
        GATE{"⏸️ Human Gate<br/>律师 5 分钟口径复核"}
    end

    subgraph S2["Stage 2：数据层、纯函数引擎与全场景单测"]
        T03a["T03a 法条原文数据库<br/>& 6 组预设数据 (UMD)"]
        T03b["T03b 纯函数 ODI 规则引擎<br/>rules-engine.js (UMD)"]
        T04["T04 Node 零依赖单测<br/>(>= 35 组 + 引证完整性)"]
    end

    subgraph S3["Stage 3：极简「章法」前端交互与离线导出"]
        T05a["T05a 语义骨架 + 章法 CSS<br/>+ 7 维动态显隐表单"]
        T05b["T05b SVG 可视化路线图<br/>+ 三部门矩阵 + 预警条"]
        T06["T06 法条速查抽屉 + MD 导出<br/>+ A4 打印 + 移动端/微信适配"]
    end

    subgraph S4["Stage 4：独立核验与上架「律师工作站」"]
        T07["T07 全量离线门禁升级<br/>& 规则-法条独立核验报告"]
        T08["T08 上架律师工作站<br/>& 全站 npm run verify 全绿"]
        T09["T09 (可选) 跨仓库自动同步"]
    end

    T00 --> T01a & T01b & T01c
    T01a & T01b & T01c --> T01d
    T01d --> T02 --> T02r --> GATE
    GATE --> T03a & T03b
    T03a & T03b --> T04
    T03a & T03b --> T05a
    T05a --> T05b --> T06
    T04 & T06 --> T07 --> T08
    T08 -.-> T09
```

### 2.2 任务执行进度总表（Agent 认领与勾选看板）

> **维护规则**：从最新 `main` 切出任务分支，在同一次分支提交内将已完成并通过客观验收的任务状态改为 `[x]`，经 PR + CI `verify` 绿灯自动 Squash Merge 入 `main`（不产生合并后追加勾选提交）。

| 任务 ID | 阶段 | 任务名称 | 前置依赖 | 可并行组 | 推荐执行方式 | 客观验收命令 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T00** | Stage 0 | 初始化工程底座、`verify-odi.mjs` 门禁与 GitOps CI 自动合并流 | 无 | — | 主 Agent 直接执行 | `npm run verify` + CI `verify` | `[x]` |
| **T01a** | Stage 1 | 法研专线 A：国务院 837 号令 × 发改委 49 号令 | `T00` | `T01b, T01c` | 联网法研子 Agent 1 | `node scripts/verify-odi.mjs --stage s1` | `[x]` |
| **T01b** | Stage 1 | 法研专线 B：商务部 3 号令 / 2018 办法 / 2026 衔接 | `T00` | `T01a, T01c` | 联网法研子 Agent 2 | `node scripts/verify-odi.mjs --stage s1` | `[x]` |
| **T01c** | Stage 1 | 法研专线 C：外汇局 2024 指引/37/13 + 国资/金融/安审 | `T00` | `T01a, T01b` | 联网法研子 Agent 3 | `node scripts/verify-odi.mjs --stage s1` | `[x]` |
| **T01d** | Stage 1 | 法规总汇编归拢、衔接消解与 `statuteId` 编码表 | `T01a, T01b, T01c` | — | 主 Agent 汇总校验 | `node scripts/verify-odi.mjs --stage s1d` | `[x]` |
| **T02** | Stage 1 | 7 维规则逻辑真值表、优先级与 6 预设金标准 | `T01d` | — | 主 Agent 整合建模 | `node scripts/verify-odi.mjs --stage s2doc` | `[x]` |
| **T02r** | Stage 1 | 法规检索与逻辑判断跨模型复核完善（+ ⏸️律师口径确认） | `T01d, T02` | — | **子代理：`GPT 6.3 astra` (`high` 模式)** | `node scripts/verify-odi.mjs --stage s2doc` | `[x]` |
| **T03a** | Stage 2 | 编写法条原文库 `statutes-data.js` 与 `presets-data.js` | `T02r` (已确认) | `T03b` | 编码子 Agent A | `node scripts/verify-odi.mjs --stage engine` | `[ ]` |
| **T03b** | Stage 2 | 编写纯函数规则引擎 `rules-engine.js` | `T02r` (已确认) | `T03a` | 编码子 Agent B | `node scripts/verify-odi.mjs --stage engine` | `[ ]` |
| **T04** | Stage 2 | Node 零依赖全场景单测（≥ 35 用例）与引证完整断言 | `T03a, T03b` | `T05a` | 编码子 Agent / 主 Agent | `npm test` | `[ ]` |
| **T05a** | Stage 3 | HTML 骨架、极简「章法」CSS 与 7 维联动表单 `ui-form.js` | `T03a, T03b` | `T04` | 前端编码 Agent | `node scripts/verify-odi.mjs --stage ui` | `[ ]` |
| **T05b** | Stage 3 | SVG 可视化路线图、三部门矩阵与新规预警 `ui-views.js` + `app.js` | `T05a` | — | 前端编码 Agent | `node scripts/verify-odi.mjs --stage ui` | `[ ]` |
| **T06** | Stage 3 | 法条抽屉、Markdown 导出、A4 打印与移动端/微信适配 | `T05b` | — | 前端编码 Agent | `npm run verify` | `[ ]` |
| **T07** | Stage 4 | 全量离线门禁收口与规则-法条独立核验报告 | `T04, T06` | — | 主 Agent / 核验执行 | `npm run verify` | `[ ]` |
| **T08** | Stage 4 | 生成 `tool-manifest.json`、上架律师工作站并全站门禁全绿 | `T07` | — | 主 Agent 集成 | `npm run verify` (双仓均 0) | `[ ]` |
| **T09** | Optional | 独立仓库 GitHub Actions 跨仓自动同步（按需） | `T08` | — | 按需触发 | 远端 CI 绿灯 | `[ ]` |

---

## 三、逐任务 Agent 执行卡（Atomic Task Cards）

---

### `T00`｜初始化工程底座、阶段自适应门禁脚本与 GitOps CI 自动合并流
- **前置依赖**：无
- **Owned Files**：
  - `.github/workflows/ci.yml`（Job ID 与 `name` 严格为 `verify`，匹配 `main` 分支必检项）
  - `package.json`
  - `.gitignore`
  - `scripts/verify-odi.mjs`
  - 目录占位：`docs/.gitkeep`、`odi-compliance/css/.gitkeep`、`odi-compliance/js/.gitkeep`、`tests/.gitkeep`
- **实施规格**：
  1. 远端 GitHub 仓库 `haroldfan7/odi-compliance-tool`（Public）开启 `allow_auto_merge`、`delete_branch_on_merge`、`allow_squash_merge` 及 `main` 分支保护（仅要求 `verify` CI 绿灯，零人工审批）；
  2. 创建零依赖 `package.json`（不装任何 npm 包），定义标准化脚本：
     - `"test": "node --test tests/rules-engine.test.mjs"`
     - `"verify": "node scripts/verify-odi.mjs"`
     - `"verify:full": "node scripts/verify-odi.mjs --stage full"`
  3. 编写 `.github/workflows/ci.yml`：在 `pull_request` / `push` (`main`) 触发 `verify` Job 运行 `npm run verify`；
  4. 编写 `scripts/verify-odi.mjs`，支持 `--stage <auto|s0|s1|s1d|s2doc|engine|ui|full>` 参数（默认 `auto`，根据当前已存在的文件自动执行对应阶段的全部确定性检查）：
     - **文档阶段检查**：校验对应 `docs/*.md` 存在、非空、无未替换的 `TODO`/`TBD` 占位符；
     - **引擎阶段检查**：用 `node --check` 校验 `odi-compliance/js/*.js` 语法，校验 UMD 模块可被 Node `createRequire` 正常加载、包含 `RULE_BASELINE === '2026.12'`；若 `tests/rules-engine.test.mjs` 已存在则自动执行 `node --test`；
     - **UI / 全量离线门禁检查**：
       - `odi-compliance/` 全目录字节数严格 `< 184320`（`180KB`）；
       - 扫描 `odi-compliance/**/*.{html,css,js}`：零外部 CDN（`fonts.googleapis.com`、`fonts.gstatic.com`、`unpkg.com`、`cdn.jsdelivr.net`、`cdnjs.cloudflare.com`）；
       - 扫描 `odi-compliance/**/*.js`：零 `fetch(` / `XMLHttpRequest`（保障 `file://` 离线运行）；
       - 扫描 `odi-compliance/index.html`：零 `type="module"`、必须包含字面量 `规则基准 2026.12` 与 `免责提示`、所有本地相对 `href`/`src` 目标文件真实存在；
       - 扫描 `odi-compliance/js/statutes-data.js` 与 `rules-engine.js`：校验所有被引擎声明引用的 `statuteId` 均存在于 `statutes-data.js`。
- **客观验收标准**：本地 `npm run verify` 退出码 `0`，且首个任务 PR 经 GitHub Actions `verify` 绿灯后服务端自动 Squash Merge 合入 `main` 并清理临时分支。

---

### `T01a`｜法研专线 A：国务院 837 号令 × 发改委 49 号令（核心新规深挖）
- **前置依赖**：`T00`（可与 `T01b`, `T01c` **并行执行**）
- **Owned Files**：`docs/statutes-01-ndrc-837.md`
- **只读参考**：`backlog.md`、Obsidian 现有笔记（如有）+ 全网公开权威法规检索（中国政府网、国家发改委官网等）
- **必须吃透并逐条核验的核查清单**：
  1. **《国务院关于对外投资的规定》（国务院令第 837 号，2026.07.01 施行）**：
     - 对外投资与“境内投资者”的精确法定定义（企业、其他组织、**境内居民个人**）；
     - 核准备案 + 信息报告 + **对外投资安全审查** + 境外权益保护与反制措施框架；
     - 关键技术出口管制延伸至跨境人员提供技术服务/指导的条款原文；
     - 法律责任与罚则红线（未批先投、未报先投、瞒报谎报的法律后果与条号）。
  2. **《对外投资管理办法》（发改委令第 49 号，2026.12.01 施行，废止 2017 年第 11 号令）及配套敏感行业目录/格式文本**：
     - 核实全文条款总数与精确条号；
     - **敏感类核准**：敏感国家/地区定义、最新配套《敏感行业目录》逐项清单、核准机关（国家发改委 vs 特大额项目报国务院核准的确切金额或法定条件）；
     - **非敏感类备案分级**：中央管理企业、地方企业 `≥ 3 亿美元` vs `< 3 亿美元`、**境内居民个人向户籍地或经常居住地省级发改部门备案**的精确条号与口径；
     - **境外再投资重大变革**：确认取消原 11 号令 3 亿美元门槛的具体条文、**实施前至少 10 个工作日提交境外再投资报告**的管辖层级与例外条件、**实质控制穿透认定**（表决权、董事会、协议控制等标准）原文；
     - **全生命周期义务**：前期工作报告（门槛与适用）、核准文件/备案通知书有效期及延期申请时限、重大变更触发阈值（如投资主体、投资地点、主要内容、中方投资额变动幅度等精确条款）、项目完成情况报告/终止报告、重大不利情况即时报告、**年度报告（每年 6 月 30 日前）**；
     - **49 号令 vs 原 11 号令新旧核心变化对照表**（专门用于支撑前端“49 号令新规预警”）。
- **硬约束**：每条结论必须附官方文号 + 具体条号 + 条文核心原文；如某配套格式文本/细则尚未公开或存在过渡衔接，明确标为`[待实务衔接]`，严禁编造。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage s1` 退出码 `0`，且核查清单全部 10 项均有精确文号条号落位。

---

### `T01b`｜法研专线 B：商务部线（3 号令 / 2018 暂行办法 / 2026 衔接口径）
- **前置依赖**：`T00`（可与 `T01a`, `T01c` **并行执行**）
- **Owned Files**：`docs/statutes-02-mofcom.md`
- **必须吃透并逐条核验的核查清单**：
  1. **现行效力量级核验**：核查截至 **2026 年 12 月**，商务部《境外投资管理办法》（2014 年第 3 号令）是否仍现行有效，以及是否已发布与国务院 837 号令配套的新修订版/征求意见稿或衔接通知；
  2. **核准 vs 备案**：敏感国家/地区与敏感行业核准范围、非敏感类备案管辖（央企向商务部、地方企业向省级商务主管部门）、办理法定时限（如备案 3 个工作日领证、核准 20/30 个工作日等精确条号）；
  3. **《企业境外投资证书》管理**：2 年有效期失效规则、变更事项换证触发条件、终止/注销报告义务与时限；
  4. **境外再投资与信息报告**：商务部体系下的境外企业再投资事后报告规则（对照发改 49 号令事前 10 个工作日报告的差异）、《对外投资备案（核准）报告暂行办法》（商合发〔2018〕24 号）关于月报/半年报/年报、重点督查、以及与市场监管/外汇的“多报合一”制度；
  5. **居民个人投资衔接口径**：明确商务部现行 3 号令以“企业”为主体边界，在 837 号令已纳入居民个人的背景下，现行商务端的实务衔接提示表述。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage s1` 退出码 `0`，所有条文与衔接状态均有公开来源支撑。

---

### `T01c`｜法研专线 C：外汇局线（2024 指引 / 37 号文 / 13 号文）与延伸边界
- **前置依赖**：`T00`（可与 `T01a`, `T01b` **并行执行**）
- **Owned Files**：`docs/statutes-03-safe-extended.md`
- **必须吃透并逐条核验的核查清单**：
  1. **《资本项目外汇业务指引（2024 年版）》（汇发〔2024〕12 号）+ 13 号文（汇发〔2015〕13 号）**：
     - 境内机构境外直接投资外汇登记：注册地银行直接办理、**仅登记境外第一层级特殊目的公司/企业**原则（精准引述指引小节编号）、前期费用登记（300 万美元及 15% 比例边界与期限）、变更登记（增资/减资/股权转让/划转）与注销登记触发条件、境外放款与内保外贷（汇发〔2014〕29 号等）边界、利润汇回与撤资汇回；
     - **年度例行义务**：每年 **1 月 1 日–6 月 30 日** 直接投资存量权益登记（及未按期登记的业务管控后果）；
  2. **境内居民个人 37 号文（汇发〔2014〕37 号）与外汇瓶颈**：
     - 返程投资 SPV 初始登记（境内权益地银行）、变更登记（第一层 SPV 变动）、注销登记；
     - **补登记红线**：已先设立/出资未登记的，银行无权直接办理，必须报**所在地外汇局个案集体审议（可能先处罚后补登记）**；
     - **非返程纯个人对外直投外汇现状**：与发改 49 号令个人备案的通道错位说明（目前外汇端尚无常规个人购汇直接对外投资通用通道，除 37 号文返程/股权激励等特定项下外存在实操瓶颈）；
  3. **延伸边界（轻量精准触发）**：
     - **国资线**：《中央企业境外国有产权管理暂行办法》（国资委令第 27 号）及国资发产权规〔2020〕70 号关于境外产权登记、离岸壳公司审批与年度检查的关键条文；
     - **金融线**：境内金融机构对外投资/境外设立金融企业的前置金融监管部门审批提示（金融监管总局/证监会/央行）；
     - **安全审查与技术管制线**：衔接 837 号令国家安全审查与《技术进出口管理条例》跨境人员技术服务红线。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage s1` 退出码 `0`。

---

### `T01d`｜法规总汇编归拢、衔接消解与全局 `statuteId` 编码表
- **前置依赖**：`T01a, T01b, T01c`
- **Owned Files**：`docs/现行ODI全量法规汇编-2026.12.md`
- **只读参考**：`docs/statutes-01-ndrc-837.md`、`docs/statutes-02-mofcom.md`、`docs/statutes-03-safe-extended.md`
- **实施规格**：
  1. 交叉比对三份分卷，消解跨部门衔接术语差异（例如：发改“中方投资额” vs 商务“投资总额/协议投资额”；发改事前再投资报告 vs 商务事后再投资报告 vs 外汇第一层级不重复登记）；
  2. 为所有拟录入 `statutes-data.js` 的核心条文分配**全局唯一 `statuteId`**，统一命名规则：
     - `ST837-xx`（国务院 837 号令）
     - `NDRC49-xx`（发改委 49 号令） / `NDRC49-CAT`（敏感行业目录）
     - `MOFCOM3-xx`（商务部 3 号令） / `MOFCOM2018-xx`（2018 暂行办法）
     - `SAFE2024-xxxx`（2024 资本项目指引小节） / `SAFE37-xx`（37 号文） / `SAFE13-xx`（13 号文） / `SAFE29-xx`（内保外贷）
     - `SASAC27-xx` / `SASAC70-xx` / `FIN-PRE`（延伸边界）
  3. 附一张「**关键数字与时限速查校验表**」（供 `T07` 逐项核对）及「**实务衔接提示清单**」。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage s1d` 退出码 `0`（总汇编存在、`statuteId` 格式规范且无重复 ID）。

---

### `T02`｜7 维规则逻辑真值表、优先级与 6 预设金标准
- **前置依赖**：`T01d`
- **Owned Files**：`docs/规则逻辑真值表与边界规范.md`
- **只读参考**：`docs/现行ODI全量法规汇编-2026.12.md`、`DEVELOPMENT.md`（第一章冻结契约）
- **实施规格**：
  1. **规则编号体系**：为每一条判定逻辑分配唯一 `Rule ID`（`R-QUAL-*`, `R-NDRC-*`, `R-MOFCOM-*`, `R-SAFE-*`, `R-EXT-*`, `R-WARN-*`），每条规则必须同时绑定 `statuteIds`；
  2. **冲突覆盖优先级表**（明确定义高优先级规则如何覆盖低优先级规则）：
     - P0：已出资未登记红线（`alreadyInvestedWithoutReg === true`）→ 外汇线强制标红转向外汇局集体审议补登记，发改/商务同步触发违规补救红线警告；
     - P1：敏感国家/地区或敏感行业 → 发改线 & 商务线强制升格为核准（覆盖金额分级、覆盖再投资报告）；
     - P2：自然人主体分流（返程 SPV 走 37 号文 vs 非返程触发外汇瓶颈预警；发改线均走户籍地/经常居住地省级发改备案或敏感核准）；
     - P3：受控境外再投资（含实质控制穿透）→ 发改线不论金额大小均触发事前 ≥10 个工作日报告（非敏感）或核准（敏感）；
     - P4：无境内资金出境/第一层级不变（如集团下层无偿划转）→ 外汇单次登记旁路，但年度例行存量权益登记保持必现；
  3. **四栏矩阵精确落位规则**：逐一写明哪些场景写入 `preApproval`、`preFilingOrReport`、`postEvent`、`annualRoutine` 及对应的管辖机关与法定时限；
  4. **6 组快捷场景预设金标准**：给出 `preset_1`～`preset_6` 的精确 `OdiInput` JSON 与预期输出要点（`overallVerdict.level`、各阶段 `roadmapSteps.status`、三部门核心结论、必出 `warnings`），直接作为 `T04` 自动化单测金标准。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage s2doc` 退出码 `0`（完成后立即进入 `T02r` 跨模型独立复核）。

---

### `T02r`｜跨模型法规与逻辑独立复核完善（指定 `GPT 6.3 astra` · `high` 模式）
- **前置依赖**：`T01d, T02`
- **子代理调度与模型硬约束**：
  - 必须在法规检索汇编（`T01d`）与规则逻辑整合判断（`T02`）成稿后启动独立子代理执行；
  - 严格通过 `delegate_task`（先调用 `orchestrator_capabilities` 核实可用提供商实例与参数键）启动子代理，**明确指定模型为 `GPT 6.3 astra`、推理模式为 `high`**；
  - 若目标提供商或 `GPT 6.3 astra` (`high`) 不可用，**必须立即停止并向用户报告**，严禁私自切换其他模型或跳过本复核步骤。
- **Owned Files**：
  - `docs/法规与逻辑跨模型复核报告.md`（新建：独立复核问题台账、二次检索依据与修订记录）
  - `docs/现行ODI全量法规汇编-2026.12.md`（根据复核确认的事实与条文偏差直接完善修正）
  - `docs/规则逻辑真值表与边界规范.md`（根据复核确认的逻辑漏洞与边界偏差直接完善修正）
- **只读参考**：`docs/statutes-01-ndrc-837.md`、`docs/statutes-02-mofcom.md`、`docs/statutes-03-safe-extended.md`、`AGENTS.md`、`DEVELOPMENT.md`
- **必须逐项执行的复核与完善维度**：
  1. **法规检索准确性与完整性复核（逐部交叉核验）**：
     - 独立抽查并核验截至 2026.12 的核心法规文号、生效/废止状态、关键条号与条文原文（重点核查国务院 837 号令、发改委 49 号令 76 条及配套敏感行业目录、商务部 3 号令 / 2018 暂行办法及 2026 衔接进展、外汇局 2024 指引 / 37 号文 / 13 号文 / 29 号文、国资委 27 号令 / 70 号文）；
     - 严查是否遗漏关键例外条款、过渡衔接条款或特殊主体规则（如合伙企业、外商投资企业再对外投资、金融机构、特大额报国务院核准条件、前期工作报告门槛、变更/延期/终止时限）；
     - 严查是否混入已废止的原发改委 11 号令旧口径。
  2. **法规逻辑整理、整合与边界判断复核**：
     - 审查 `T02` 真值表中 7 大维度交叉组合是否存在逻辑盲区、条件冲突、优先级覆盖失误或四栏义务（事前核准 / 事前备案报告 / 事后偶发 / 年度例行）错位；
     - 审查跨部门联动是否准确（如发改事前 10 个工作日再投资报告 vs 商务事后再投资报告 vs 外汇第一层级不重复登记；发改 49 号令居民个人备案 vs 外汇 37 号文返程/非返程通道错位；实质控制穿透认定；已出资未登记红线拦截）；
     - 逐条复核 6 组快捷场景预设的输入合理性与预期输出金标准。
  3. **单轮深度复核与回写闭环**：
     - 输出 `docs/法规与逻辑跨模型复核报告.md`，按「严重错误（必须修正）/ 重要遗漏（必须补充）/ 实务衔接口径优化 / 核验无误项」分类记录；
     - 主 Agent 吸收全部经核实的实质性发现，一次性将修正与补充回写至 `docs/现行ODI全量法规汇编-2026.12.md` 与 `docs/规则逻辑真值表与边界规范.md`（不陷入多轮拉锯）。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage s2doc` 退出码 `0`，且 `docs/法规与逻辑跨模型复核报告.md` 已落盘、全部严重错误与重要遗漏均已闭环修正。
- **⏸️ Human Gate（唯一人工确认门禁）**：本任务完成且复核修正落盘后暂停，向用户呈报**核心法规口径摘要 + `GPT 6.3 astra (high)` 复核关键修订点 + 6 组预设结论**，请律师用 5 分钟确认口径无误后，再启动 Stage 2～Stage 4 全自动编码。

---

### `T03a`｜编写经核验的法条原文数据库与 6 组预设数据
- **前置依赖**：`T02r`（且已通过 Human Gate 确认；可与 `T03b` **并行执行**）
- **Owned Files**：
  - `odi-compliance/js/statutes-data.js`
  - `odi-compliance/js/presets-data.js`
- **只读参考**：`docs/现行ODI全量法规汇编-2026.12.md`、`docs/规则逻辑真值表与边界规范.md`、`DEVELOPMENT.md`（1.2 & 1.3 契约）
- **实施规格**：
  1. 严格采用 UMD 双环境封装，分别导出 `window.ODI_STATUTES` 与 `window.ODI_PRESETS`（同时支持 `module.exports`）；
  2. `statutes-data.js` 必须完整覆盖 `T01d` 编码表中的全部 `statuteId`，字段严格符合 `StatuteEntry` 接口；条文原文须精炼忠实于官方表述，兼顾全量体积预算（建议 `statutes-data.js` 控制在 `35KB–55KB` 以内）；
  3. `presets-data.js` 严格按 `T02` 确定的 6 组金标准录入，每个预设的 `input` 100% 符合 `OdiInput` 契约，且另导出 `SENSITIVE_INDUSTRY_OPTIONS`（供表单和引擎共用，避免两处重复维护）。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage engine` 退出码 `0`（Node 语法与 UMD 加载通过、无空原文、无重复 ID）。

---

### `T03b`｜编写 100% 纯函数 ODI 合规判断规则引擎
- **前置依赖**：`T02r`（且已通过 Human Gate 确认；可与 `T03a` **并行执行**）
- **Owned Files**：`odi-compliance/js/rules-engine.js`
- **只读参考**：`docs/规则逻辑真值表与边界规范.md`、`DEVELOPMENT.md`（1.2 & 1.3 契约）
- **实施规格**：
  1. 100% 纯函数、零 DOM 依赖、UMD 双环境导出 `window.ODIRuleEngine`（暴露 `evaluate(rawInput)`、`normalizeInput(rawInput)`、`DEFAULT_INPUT`、`RULE_BASELINE: '2026.12'`）；
  2. `normalizeInput(rawInput)` 负责缺失字段补全、非法枚举兜底、以及当 `amountUsdWan` 为有效数值时自动校正 `amountTier`，确保任意畸形/不完整输入绝不抛错、绝不输出 `undefined`；
  3. 严格按 `T02` 的 `Rule ID` 优先级实现：
     - 主体定性与延伸边界判定（国企/金融机构/安全审查/技术管制）；
     - 发改委 49 号令全分支（核准/特大额/央企与 3 亿美元分级备案/个人户籍地或经常居住地省级备案/境外再投资零门槛事前 10 个工作日报告/实质控制穿透/前期报告/变更延期/完成终止/重大不利即时报告/6.30 年度报告）；
     - 商务部 3 号令与 2018 办法全分支（敏感核准/非敏感备案与 2 年有效期/央企 vs 省级/变更注销/事后再投资报告/月报半年报年报与多报合一/自然人实务衔接提示）；
     - 外汇局 2024 指引与 37/13 号文全分支（银行直办第一层级/前期费用/内保外贷/下层无偿划转旁路单次登记但保留 1.1–6.30 存量权益登记/37 号文返程 SPV/非返程纯个人外汇通道瓶颈/已出资未登记外汇局集体审议补登记红线）；
  4. 自动聚合 `roadmapSteps`（5 阶段四态）、`matrix`（三部门 + 按需延伸边界）、`warnings`（含 49 号令新旧变化提醒）、`citedStatutes`（去重）与 `appliedRules`（去重）。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage engine` 退出码 `0`。

---

### `T04`｜Node 原生零依赖全场景单元测试（≥ 35 组用例）与引证完整断言
- **前置依赖**：`T03a, T03b`（可与 `T05a` **并行执行**）
- **Owned Files**：
  - `tests/rules-engine.test.mjs`
  - `scripts/verify-odi.mjs`（如发现需增强引证断言则同步补强）
- **实施规格**：
  1. 使用 Node 原生 `node:test` + `node:assert/strict` + `createRequire`（零外部包），编写 **≥ 35 组**独立测试用例：
     - **组 1（6 组）**：6 组快捷预设的全字段金标准断言（与 `T02` 一致）；
     - **组 2（7 组）**：主体维度全覆盖（央企 / 地方国企 / 民企 / 合伙企业 / 居民个人返程 SPV / 居民个人非返程直投 / 金融机构）；
     - **组 3（6 组）**：发改委 49 号令核心新规专项断言（`< 3 亿美元` 受控境外再投资必须触发事前 10 个工作日报告；表决权 `< 50%` 但实质控制穿透同样触发；`≥ 3 亿美元` 地方企业发改分级；特大额提示国务院核准；6.30 年度报告必现；个人备案指向户籍地/经常居住地省级发改）；
     - **组 4（5 组）**：敏感类优先级与安全管制（敏感国家/地区一票升格核准；敏感行业一票升格核准；敏感 + 境外再投资依然升格核准而非仅报告；国家安全审查；关键技术出口管制含跨境人员服务）；
     - **组 5（6 组）**：交易形态与外汇边界（集团内部下层无偿划转不触发外汇单次变更但保留 1.1–6.30 存量权益登记；境外第一层级变动触发外汇变更登记；增资与商务换证；内保外贷专项提示；存量重大变更/延期/终止注销）；
     - **组 6（5+ 组）**：红线拦截与鲁棒性边界（已出资未登记必出外汇局集体审议补登记 critical 警告；空对象 `{}` / 畸形枚举 / 负金额 / 极端组合输入零崩溃零 `undefined`；**全量引用 `statuteId` 100% 存在于 `statutes-data.js` 断言**）。
- **客观验收标准**：`npm test`（`node --test tests/rules-engine.test.mjs`）100% 通过且退出码 `0`。

---

### `T05a`｜HTML 语义骨架、极简「章法」视觉样式与 7 维联动输入表单
- **前置依赖**：`T03a, T03b`（可与 `T04` **并行执行**）
- **Owned Files**：
  - `odi-compliance/index.html`
  - `odi-compliance/css/styles.css`
  - `odi-compliance/js/ui-form.js`
- **实施规格**：
  1. **`index.html` 骨架**：
     - 顶部极简页眉：返回链接（`<a id="back-hub-link" href="../../tools/04-odi-compliance">← 返回工具说明</a>`）、标题《中国对外投资（ODI）全维度合规可视化判断系统》、版本标签 `规则基准 2026.12`；
     - 快捷预设胶囊栏（6 组预设按钮 + 重置按钮）；
     - 7 维结构化输入区（按逻辑分组，第 7 维“存量状态与细项”支持折叠/按需展开，动态显隐敏感行业清单、敏感目的地原因、存量变更子类等条件项）；
     - 输出区容器：总体定性摘要条 + 视图 A（SVG 路线图容器）+ 视图 C（新规预警条容器）+ 视图 B（三部门全景矩阵容器）+ 底稿导出/打印操作栏；
     - 视图 D 法条速查抽屉 DOM 容器（支持点击遮罩或 `Esc` 关闭）；
     - 页脚固定包含 **`规则基准 2026.12`** 与完整 **`免责提示`**（明确不构成正式法律意见、不涵盖境外属地法与窗口非公开承诺）；
     - 底部按 1.1 顺序通过普通 `<script src="js/..."></script>` 加载脚本（严禁 `type="module"`）。
  2. **`css/styles.css` 视觉克制规范**：
     - 严格复刻「章法」色彩体系：`--bg: #FDFDFC`、`--surface: #FFFFFF`、`--ink: #252525`、`--secondary: #666666`、`--muted: #888888`、`--line: #E8E8E6`、`--accent: #345D52`、克制语义色（核准/红线 `#9A342B`、需核实/新规 `#8A5A19`、旁路置灰 `#9B9B96`）；
     - 纯系统宋体 + 黑体栈，细线边框、充足留白、无大色块卡片墙、无渐变阴影；
     - 宽屏阅读舒适（主容器 `max-width: 1120px` 兼顾多列表格矩阵可读性，表单与矩阵保持清晰纸感层次）。
  3. **`js/ui-form.js`**：
     - 负责初始化 6 组预设胶囊、读取/写入全部 7 维表单控件、金额数值 ↔ 分档双向联动、条件显隐无关控件，并通过 `onChange(input)` 回调通知上层重算。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage ui` 退出码 `0`。

---

### `T05b`｜可视化 SVG 合规路线图、三部门全景矩阵与新规预警渲染
- **前置依赖**：`T05a`
- **Owned Files**：
  - `odi-compliance/js/ui-views.js`
  - `odi-compliance/js/app.js`
- **实施规格**：
  1. **视图 A（纯原生内联 SVG 五阶段合规路线图）**：
     - 实时渲染 5 个串联节点（`1. 主体与定性 → 2. 事前关口 → 3. 外汇与资金 → 4. 事后偶发报告 → 5. 年度例行报送`），用清晰边框、线型与状态角标区分四态：`approval`（核准红框实线）、`required`（深灰绿实线）、`verify`（琥珀虚线）、`bypass`（浅灰置灰旁路）；
     - 点击任意 SVG 节点，下方三部门矩阵自动平滑滚动并短暂高亮对应的部门行（`targetRowIds`）。
  2. **视图 B（三部门 + 延伸边界 × 全生命周期义务矩阵）**：
     - 渲染清晰细线表格：行 = 发改部门 / 商务部门 / 外汇与银行 / 延伸边界（仅 `visible: true` 时显示）；列 = 监管部门、事前审批/核准、事前备案/事前报告、事后偶发义务、年度/周期例行义务、管辖机关与法定时限；
     - 每条义务下方自动渲染可点击的 `§ 法条胶囊`（`data-statute-id="..."`）。
  3. **视图 C（2026.12 新规预警 & 高频翻车点提示条）**：
     - 按 `critical > warning > info` 排序渲染左细线纸感 Callout，带语义标签（如 `49号令新规`、`自然人通道`、`合规红线`）与可点击法条胶囊。
  4. **`js/app.js` 串联**：
     - 初始化 `ODIForm` → 首次加载默认选中 `preset_1` 并触发 `ODIRuleEngine.evaluate` → 实时驱动 `ODIViews.render(result)`，做到表单任意字段变动零延迟重算。
- **客观验收标准**：`node scripts/verify-odi.mjs --stage ui` 退出码 `0`，且浏览器打开 `odi-compliance/index.html`（含 `file://` 直接双击）零控制台报错。

---

### `T06`｜法条速查抽屉、Markdown 底稿导出、A4 打印与移动端/微信适配
- **前置依赖**：`T05b`
- **Owned Files**：
  - `odi-compliance/js/ui-drawer-export.js`
  - `odi-compliance/css/print.css`
  - `odi-compliance/css/styles.css`（补齐抽屉样式与窄屏响应式规则）
  - `odi-compliance/js/app.js`（接入抽屉、导出、打印按钮绑定）
  - `odi-compliance/README.md`
- **实施规格**：
  1. **视图 D：法条原文速查抽屉**：
     - 点击页面任意 `§ 法条胶囊` 打开右侧抽屉（移动端为底部半屏/全屏抽屉），自动定位高亮该条文，展示文号、生效日期、官方原文与实务注释；
     - 抽屉顶部支持「全部法条浏览」「按部门筛选（国务院/发改/商务/外汇/延伸）」与「关键词实时过滤」；支持 `Esc` 键与关闭按钮收起。
  2. **一键复制 Markdown 合规初筛底稿**：
     - 根据当前 `OdiResult` 生成结构清晰的 Markdown 文本（标题、规则基准日期、输入条件摘要表、总体定性结论、五阶段路线图结论、三部门全生命周期矩阵表、重点风险与 2026.12 新规预警、引用法条清单、标准免责声明）；
     - 优先使用 `navigator.clipboard.writeText`，在 `file://` 或无剪贴板权限环境下自动降级为隐藏 `<textarea>` + `document.execCommand('copy')`，并给出“已复制到剪贴板”轻量反馈。
  3. **`css/print.css`（`@media print` A4 打印专版）**：
     - 隐藏顶部返回链接、快捷预设栏、7 维输入表单操作区、导出按钮与法条抽屉；
     - 自动展示精简版“核查条件摘要 + 总体定性 + 路线图 + 三部门矩阵 + 新规预警 + 引用法条清单 + 免责声明”，避免表格行跨页截断（`break-inside: avoid`），直接输出干净的 A4 合规初筛报告。
  4. **移动端与微信内置浏览器适配**：
     - `< 768px` 断点下，7 维表单单列化、SVG 路线图自适应缩放或纵向精简布局、三部门矩阵切换为可读性极佳的堆叠卡片表（保留列头语义标签），确保**零横向页面溢出**。
  5. **`odi-compliance/README.md`**：简明离线使用指南（双击 `index.html` 打开、规则基准 2026.12、适用边界与免责声明）。
- **客观验收标准**：`npm run verify` 退出码 `0`（整目录体积 `< 180KB`、零外链、零 `fetch`、零 `type="module"`、单测全绿）。

---

### `T07`｜全量离线门禁收口与规则-法条独立核验报告
- **前置依赖**：`T04, T06`
- **Owned Files**：
  - `scripts/verify-odi.mjs`（确保 `full` 模式覆盖全部机器断言）
  - `docs/规则与法条独立核验报告.md`
  - 如核验发现实质偏差：同步最小化修复 `odi-compliance/js/` 并增补 `tests/rules-engine.test.mjs` 回归用例
- **实施规格**：
  1. 运行完整自动化门禁 `npm run verify`，确认全部机器指标 100% 通过并记录实测字节体积（须 `< 180KB`）；
  2. 对照 `docs/现行ODI全量法规汇编-2026.12.md` 逐项核验 `statutes-data.js` 与 `rules-engine.js`，产出 `docs/规则与法条独立核验报告.md`：
     - **清零检查**：原 11 号令已废止条款清零确认表（0 处误作现行依据）；
     - **关键数字核对表**：3 亿美元分级、境外再投资取消 3 亿美元门槛 + 实施前 ≥10 个工作日、发改 6 月 30 日年度报告、商务 2 年有效期、外汇 1 月 1 日–6 月 30 日存量权益登记、37 号文补登记集体审议等逐项核实；
     - **脱敏与合规检查**：0 处客户/律所隐私残留、0 处绝对化执业承诺用语、`规则基准 2026.12` 与 `免责提示` 存在性确认。
- **客观验收标准**：`npm run verify` 退出码 `0`，且核验报告结论为 **0 处实质法条偏差、0 处脱敏违规**。

---

### `T08`｜生成发布清单、上架「律师工作站」并跑通全站门禁
- **前置依赖**：`T07`
- **Owned Files**：
  - 本项目：`tool-manifest.json`
  - 律师工作站（`../律师工作站/`）：
    - `public/sops/odi-compliance/`（仅同步白名单：`index.html`、`css/`、`js/`）
    - `public/downloads/odi-compliance-tool.zip`（含 `odi-compliance/` 下 `index.html`、`README.md`、`css/`、`js/`）
    - `content/tools/04-odi-compliance.md`（`category: 境外资本市场`、`ruleBaseline: 规则基准 2026.12`、`webUrl: /sops/odi-compliance/`、`downloadUrl: /downloads/odi-compliance-tool.zip`）
    - `config/tool-registry.json`（追加 `odi-compliance` 映射条目，配置 `localFallbackRepoDir: "../ODI判断工具"` 与 `backHref: "../../tools/04-odi-compliance"`）
- **实施规格**：
  1. 编写与 [律师工作站/scripts/sync-tools.mjs](../律师工作站/scripts/sync-tools.mjs) 完全兼容的 `tool-manifest.json`：
     - `entryDir`: `"odi-compliance"`
     - `ruleBaselinePattern`: `"规则基准\\s*(\\d{4}\\.\\d{2})"`
     - `requiredFiles`: `["index.html", "css/styles.css", "css/print.css", "js/statutes-data.js", "js/presets-data.js", "js/rules-engine.js", "js/app.js"]`
     - `webIncludes`: `["index.html", "css", "js"]`
     - `zipIncludes`: `["index.html", "README.md", "css", "js"]`
     - 严禁将 `docs/`、`tests/`、`scripts/` 纳入任何同步白名单；
  2. 同步静态产物与离线 zip 包至 `律师工作站`，创建合规的 `content/tools/04-odi-compliance.md`（含工具简介、核心核查维度与 `> [!WARNING]` 合规使用提示）；
  3. 分别在本项目与 `律师工作站` 执行客观门禁验证。
- **客观验收标准**：
  - 本项目 `npm run verify` 退出码 `0`；
  - `律师工作站` 中执行 `npm run verify` 退出码 `0`（首页首屏 `< 50KB`、`sops/odi-compliance/` `< 2MB` 且实测 `< 180KB`、零死链、零 CDN、免责提示与规则基准全绿）。

---

### `T09`｜（可选）独立仓库 GitHub Actions 跨仓自动同步
- **前置依赖**：`T08`（仅当用户决定为 `ODI判断工具` 单独建立 GitHub 仓库时执行）
- **Owned Files**：`.github/workflows/ci.yml`、`.github/workflows/notify-hub.yml`、`../律师工作站/config/tool-registry.json`（补全远端 `repo`）
- **实施规格**：复用 `减持自动化项目` 的跨仓同步触发机制，实现本仓推送 `main` 后自动通知 `律师工作站` 拉取更新并重新构建部署。

---

## 四、Agent 编排与执行建议（单 Agent / 多 Agent 均适用）

1. **推荐推进节奏（两波发车 + 唯一 1 处口径复核）**：
   - **第一波（Stage 0 → Stage 1，法规地基与跨模型复核）**：
     - 先由主 Agent 迅速完成 `T00`（约 1 轮）；
     - 紧接着**并行派发 3 个法研子 Agent** 分别执行 `T01a`、`T01b`、`T01c`（文件边界 100% 正交，大幅缩短耗时且各自上下文专注不混规）；
     - 三线完成后由主 Agent 串行完成 `T01d`（法规总汇编）→ `T02`（规则逻辑真值表与 6 预设金标准）；
     - 紧接着启动 **`T02r` 跨模型独立复核子代理（通过 `delegate_task` 指定 `GPT 6.3 astra` · `high` 模式）**，对法规检索准确性、完整性与逻辑整合判断做深度交叉复核并完成回写完善；
     - 复核闭环后，在 **⏸️ Human Gate** 向律师呈报核心口径摘要、跨模型复核修订点与 6 组预设结论，等待确认。
   - **第二波（Stage 2 → Stage 4，口径确认后全自动收官）**：
     - 并行执行 `T03a`（法条与预设数据）和 `T03b`（纯函数规则引擎）；
     - 并行执行 `T04`（35+ 组单测）和 `T05a`（HTML + 章法 CSS + 7 维表单）；
     - 串行收尾 `T05b` → `T06` → `T07` → `T08`，每一步由 `npm run verify` 客观把关，零主观拉锯直至 `律师工作站` 全站门禁全绿。
2. **上下文最小化提示**：
   - 派发子 Agent 时，只需在 Prompt 中指定：**“请阅读 `AGENTS.md` 与 `DEVELOPMENT.md` 中任务 `TXX` 的执行卡，严格在 `Owned Files` 内完成交付并跑通对应验收命令”**，无需重复粘贴整份方案。
