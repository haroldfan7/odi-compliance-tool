/**
 * 中国对外投资（ODI）全维度合规可视化判断系统 — 纯函数规则引擎
 * 规则基准：2026.12 | UMD 双环境导出 | 零 DOM/window/fetch/第三方依赖
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ODIRuleEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var RULE_BASELINE = '2026.12';
  var ENGINE_VERSION = '1.0.0';

  var SENSITIVE_INDUSTRY_TAGS = Object.freeze([
    'weapons', 'cross_border_water', 'news_media', 'real_estate',
    'hotel', 'cinema', 'entertainment', 'sports_club', 'offshore_pe_platform'
  ]);

  function toLookup(arr) {
    var map = {};
    for (var i = 0; i < arr.length; i += 1) map[arr[i]] = true;
    return map;
  }

  var VALID_INVESTOR_TYPES = toLookup(['central_soe', 'local_soe', 'private_or_fdi', 'partnership_or_other', 'resident_individual', 'financial_institution']);
  var VALID_TRANSACTION_TYPES = toLookup(['direct_new_or_ma', 'capital_increase', 'internal_restructure', 'offshore_reinvestment', 'round_trip_spv', 'change_or_termination']);
  var VALID_AMOUNT_TIERS = toLookup(['zero', 'under_300m', 'gte_300m', 'mega']);
  var VALID_INDUSTRY_CATEGORIES = toLookup(['general', 'sensitive', 'offshore_finance']);
  var VALID_SENSITIVE_INDUSTRY_TAG_SET = toLookup(SENSITIVE_INDUSTRY_TAGS);
  var VALID_DEST_TYPES = toLookup(['general', 'sensitive']);
  var VALID_SENSITIVE_DEST_REASONS = toLookup(['none', 'no_diplomatic_ties', 'war_or_unrest', 'sanctions_or_treaty']);
  var VALID_FUNDING_MODES = toLookup(['domestic_fx_or_rmb', 'domestic_non_cash', 'offshore_funds', 'neibaowaidai', 'zero_consideration']);
  var VALID_CHANGE_SUB_TYPES = toLookup(['none', 'change', 'extend', 'terminate']);

  var DEFAULT_INPUT = Object.freeze({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: null,
    industryCategory: 'general',
    sensitiveIndustryTags: [],
    securityFlags: { nationalSecurity: false, techExportControl: false, importantData: false },
    destinationType: 'general',
    sensitiveDestReason: 'none',
    fundingMode: 'domestic_fx_or_rmb',
    details: {
      firstTierChanged: false, mofcomCertChanged: false, ndrcMajorChanged: false,
      alreadyInvestedWithoutReg: false, deFactoControl: false, changeSubType: 'none'
    }
  });

  var STATUS_RANK = { approval: 4, required: 3, verify: 2, bypass: 1 };
  var SEVERITY_RANK = { critical: 3, warning: 2, info: 1 };

  function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
  }

  function pickEnum(val, validMap, fallback) {
    return typeof val === 'string' && validMap[val] === true ? val : fallback;
  }

  function dedupeStrings(arr) {
    var seen = {}, out = [];
    if (!Array.isArray(arr)) return out;
    for (var i = 0; i < arr.length; i += 1) {
      var s = arr[i];
      if (typeof s === 'string' && s.length > 0 && !seen[s]) { seen[s] = true; out.push(s); }
    }
    return out;
  }

  function normalizeInput(rawInput) {
    var raw = isPlainObject(rawInput) ? rawInput : {};
    var rawSec = isPlainObject(raw.securityFlags) ? raw.securityFlags : {};
    var rawDet = isPlainObject(raw.details) ? raw.details : {};

    var investorType = pickEnum(raw.investorType, VALID_INVESTOR_TYPES, DEFAULT_INPUT.investorType);
    var transactionType = pickEnum(raw.transactionType, VALID_TRANSACTION_TYPES, DEFAULT_INPUT.transactionType);
    var fundingMode = pickEnum(raw.fundingMode, VALID_FUNDING_MODES, DEFAULT_INPUT.fundingMode);

    var amountUsdWan = (typeof raw.amountUsdWan === 'number' && Number.isFinite(raw.amountUsdWan) && raw.amountUsdWan >= 0) ? raw.amountUsdWan : null;
    var hasValidRawTier = typeof raw.amountTier === 'string' && VALID_AMOUNT_TIERS[raw.amountTier] === true;
    var amountTier;
    if (amountUsdWan !== null) {
      if (amountUsdWan === 0) amountTier = 'zero';
      else if (amountUsdWan < 30000) amountTier = 'under_300m';
      else amountTier = raw.amountTier === 'mega' ? 'mega' : 'gte_300m';
    } else if (hasValidRawTier) {
      amountTier = raw.amountTier;
    } else {
      amountTier = fundingMode === 'zero_consideration' ? 'zero' : DEFAULT_INPUT.amountTier;
    }

    var rawTags = Array.isArray(raw.sensitiveIndustryTags) ? raw.sensitiveIndustryTags : [];
    var filteredTags = [], tagSeen = {};
    for (var i = 0; i < rawTags.length; i += 1) {
      var tag = rawTags[i];
      if (typeof tag === 'string' && VALID_SENSITIVE_INDUSTRY_TAG_SET[tag] === true && !tagSeen[tag]) {
        tagSeen[tag] = true;
        filteredTags.push(tag);
      }
    }

    var industryCategory = pickEnum(raw.industryCategory, VALID_INDUSTRY_CATEGORIES, DEFAULT_INPUT.industryCategory);
    if (filteredTags.length > 0 && industryCategory !== 'offshore_finance') industryCategory = 'sensitive';

    var sensitiveDestReason = pickEnum(raw.sensitiveDestReason, VALID_SENSITIVE_DEST_REASONS, DEFAULT_INPUT.sensitiveDestReason);
    var destinationType = pickEnum(raw.destinationType, VALID_DEST_TYPES, DEFAULT_INPUT.destinationType);
    if (sensitiveDestReason !== 'none') destinationType = 'sensitive';
    else if (destinationType === 'general') sensitiveDestReason = 'none';

    return {
      investorType: investorType,
      transactionType: transactionType,
      amountTier: amountTier,
      amountUsdWan: amountUsdWan,
      industryCategory: industryCategory,
      sensitiveIndustryTags: filteredTags,
      securityFlags: {
        nationalSecurity: rawSec.nationalSecurity === true,
        techExportControl: rawSec.techExportControl === true,
        importantData: rawSec.importantData === true
      },
      destinationType: destinationType,
      sensitiveDestReason: sensitiveDestReason,
      fundingMode: fundingMode,
      details: {
        firstTierChanged: rawDet.firstTierChanged === true,
        mofcomCertChanged: rawDet.mofcomCertChanged === true,
        ndrcMajorChanged: rawDet.ndrcMajorChanged === true,
        alreadyInvestedWithoutReg: rawDet.alreadyInvestedWithoutReg === true,
        deFactoControl: rawDet.deFactoControl === true,
        changeSubType: pickEnum(rawDet.changeSubType, VALID_CHANGE_SUB_TYPES, DEFAULT_INPUT.details.changeSubType)
      }
    };
  }

  function deriveFlags(rawInput, input) {
    var isSensitiveDest = input.destinationType === 'sensitive' || input.sensitiveDestReason !== 'none';
    var isSensitiveIndustry = input.industryCategory === 'sensitive' || input.sensitiveIndustryTags.length > 0;
    var isNdrcSensitive = isSensitiveDest || isSensitiveIndustry;
    var isMofcomDirectSensitive = input.sensitiveDestReason === 'no_diplomatic_ties';
    var isLarge300m = input.amountTier === 'gte_300m' || input.amountTier === 'mega';
    var hasDomesticFunding = input.fundingMode === 'domestic_fx_or_rmb' || input.fundingMode === 'domestic_non_cash' || input.fundingMode === 'neibaowaidai';
    var isNoFundingBypassFx = input.transactionType === 'internal_restructure' && !input.details.firstTierChanged && !hasDomesticFunding && !input.details.alreadyInvestedWithoutReg;
    var isConfirmedRoutine = isNoFundingBypassFx && input.fundingMode === 'zero_consideration' && input.amountTier === 'zero' &&
      !input.details.mofcomCertChanged && !input.details.ndrcMajorChanged && !input.details.deFactoControl;
    return {
      isEmptyInput: !isPlainObject(rawInput) || Object.keys(rawInput).length === 0,
      isSensitiveDest: isSensitiveDest,
      isSensitiveIndustry: isSensitiveIndustry,
      isNdrcSensitive: isNdrcSensitive,
      isMofcomDirectSensitive: isMofcomDirectSensitive,
      isMofcomVerifySensitive: !isMofcomDirectSensitive && (isNdrcSensitive || input.securityFlags.techExportControl),
      isOffshoreFinanceTarget: input.industryCategory === 'offshore_finance',
      isLarge300m: isLarge300m,
      isLarge100m: (input.amountUsdWan !== null && input.amountUsdWan >= 10000) || isLarge300m,
      isAmountUnknownUnder300m: input.amountUsdWan === null && input.amountTier === 'under_300m',
      isMegaConsult: input.amountTier === 'mega',
      isIndividual: input.investorType === 'resident_individual',
      isRoundTripSpv: input.transactionType === 'round_trip_spv',
      hasDomesticFunding: hasDomesticFunding,
      isMixedReinvest: input.transactionType === 'offshore_reinvestment' && hasDomesticFunding,
      isPureOffshoreReinvest: input.transactionType === 'offshore_reinvestment' && input.fundingMode === 'offshore_funds',
      isNoFundingBypassFx: isNoFundingBypassFx,
      isConfirmedRoutine: isConfirmedRoutine
    };
  }

  function ob(id, title, detail, status, deadline, statuteIds, ruleIds) {
    var item = { id: id, title: title, detail: detail, status: status, statuteIds: dedupeStrings(statuteIds), ruleIds: dedupeStrings(ruleIds) };
    if (deadline) item.deadline = deadline;
    return item;
  }

  function makeRow(deptId, deptName, ruleLabel, visible, authName, authTimeline) {
    return {
      deptId: deptId, deptName: deptName, ruleLabel: ruleLabel, visible: visible,
      authority: { name: authName, timeline: authTimeline },
      columns: { preApproval: [], preFilingOrReport: [], postEvent: [], annualRoutine: [] }
    };
  }

  function highestStatus(items) {
    if (!Array.isArray(items) || items.length === 0) return 'bypass';
    var best = 'bypass', bestRank = 0;
    for (var i = 0; i < items.length; i += 1) {
      var st = items[i] && items[i].status;
      var r = STATUS_RANK[st] || 0;
      if (r > bestRank) { bestRank = r; best = st; }
    }
    return bestRank === 0 ? 'bypass' : best;
  }

  function collectField(items, field) {
    var out = [];
    for (var i = 0; i < items.length; i += 1) {
      var arr = items[i] && items[i][field];
      if (Array.isArray(arr)) for (var j = 0; j < arr.length; j += 1) out.push(arr[j]);
    }
    return dedupeStrings(out);
  }

  function buildNdrcRow(input, flags) {
    var isPureExtendOrTerm = input.transactionType === 'change_or_termination' && (input.details.changeSubType === 'extend' || input.details.changeSubType === 'terminate');
    var authName, authTimeline;
    if (flags.isNdrcSensitive && !isPureExtendOrTerm) {
      authName = '国家发展改革委';
      authTimeline = '补正 5 个工作日；决定 20 个工作日（可延 ≤10 个工作日，计征求意见、不计评估）；信息报告依 §44 按 §13(2) 分级';
    } else if (!flags.isIndividual && (input.investorType === 'central_soe' || flags.isLarge300m)) {
      authName = '国家发展改革委';
      authTimeline = '备案 7 个工作日（可再延 ≤7 个工作日）；纯再投资实施前 ≥10 工作日；完成/终止 10 工作日；年报 6.30 前';
    } else if (!flags.isIndividual) {
      authName = '注册地省级发改部门';
      authTimeline = '备案 7 个工作日（可再延 ≤7 个工作日）；纯再投资实施前 ≥10 工作日；完成/终止 10 工作日；年报 6.30 前';
    } else {
      authName = '户籍所在地或经常居住地（连续 ≥1 年）省级发改部门';
      authTimeline = '备案 7 个工作日（可再延 ≤7 个工作日）；后续返程实施前 ≥10 工作日；年报 6.30 前';
    }

    var row = makeRow('ndrc', '发改部门', '49 号令', true, authName, authTimeline);
    var c = row.columns;

    if (flags.isNdrcSensitive && !isPureExtendOrTerm) {
      c.preApproval.push(ob('ndrc-sensitive-approval', '敏感类对外投资项目核准',
        '命中敏感国家/地区或敏感行业，无论金额大小或是否通过受控境外企业开展，均由国家发展改革委核准（先排查禁止类红线，禁止类须停止，不得以核准规避）。20 工作日内决定（可延 ≤10 工作日，计 7 工作日征求意见、不计 30/60 工作日评估）。',
        'approval', '补正 5 工作日；决定 20 工作日（可延 ≤10 工作日）', ['NDRC49-12', 'NDRC49-CAT', 'NDRC49-34'], ['R-NDRC-SENSITIVE-APPROVAL']));
    }
    if (flags.isMegaConsult) {
      c.preApproval.push(ob('ndrc-mega-consult', '特大额项目咨询核实',
        '49 号令 §12 未设 20 亿美元报国务院条款，手选特大额依 §11 向国家发改委咨询是否因外交影响或 §15 安审触发会商（不改变个人省级机关层级）。',
        'verify', '实施前依 §11 事前咨询', ['NDRC49-12', 'NDRC49-11', 'ST837-15'], ['R-NDRC-MEGA-ESCALATION']));
    }

    var isZeroReinvest = input.transactionType === 'offshore_reinvestment' && input.fundingMode === 'zero_consideration';
    var directFiling = !flags.isNdrcSensitive && !flags.isPureOffshoreReinvest && !isZeroReinvest &&
      input.transactionType !== 'internal_restructure' && input.transactionType !== 'change_or_termination';

    if (directFiling && !flags.isIndividual && (input.investorType === 'central_soe' || flags.isLarge300m)) {
      c.preFilingOrReport.push(ob('ndrc-filing-central-or-300m', '国家发改委非敏感类项目备案',
        '央企或中方投资额 ≥3 亿美元地方企业（含混合出资）向国家发改委备案取证后方可实施；未获有效文件前结算融资担保受 §35 限制（有限合伙按企业核查，§73 金融市场投资另有豁免）。',
        'required', '补正 5 工作日；出证 7 工作日（可再延 ≤7 工作日）', ['NDRC49-13', 'NDRC49-34', 'NDRC49-11'], ['R-NDRC-FILING-CENTRAL-OR-300M']));
    } else if (directFiling && !flags.isIndividual) {
      c.preFilingOrReport.push(ob('ndrc-filing-provincial', '省级发改部门非敏感类项目备案',
        '中方投资额 <3 亿美元非央企机构向注册地省级发改备案；未取证前受 §35 结算担保限制。仅经 QDII/港股通/理财通投资金融市场且未获控制权或达 10% 整数倍，依 §73 核实豁免。',
        'required', '补正 5 工作日；出证 7 工作日（可再延 ≤7 工作日）', ['NDRC49-13', 'NDRC49-02', 'NDRC49-34'], ['R-NDRC-FILING-PROVINCIAL']));
    } else if (directFiling && flags.isIndividual) {
      c.preFilingOrReport.push(ob('ndrc-filing-individual', '居民个人省级发改备案',
        '居民个人向户籍地或经常居住地（连续 ≥1 年且为生活中心）省级发改备案（不适用 3 亿美元国家发改提级）；以境内权益设第一层 SPV 亦走本条，依 1670 号附件 6 披露返程安排。',
        'required', '补正 5 工作日；出证 7 工作日（可再延 ≤7 工作日）', ['NDRC49-13', 'NDRC49-F16', 'ST837-02'], ['R-NDRC-INDIVIDUAL']));
    }

    if (!flags.isNdrcSensitive && flags.isMixedReinvest) {
      c.preFilingOrReport.push(ob('ndrc-mixed-filing', '混合出资走 §13 备案（1670 号附件 16）',
        '同一非敏感项目兼有受控境外企业投入与境内直接出资、融资或担保的，须按 §13 履行备案，严禁仅报 §14 境外再投资报告（同笔担保与下游投入不重复计）。',
        'required', '实施前取得备案通知书', ['NDRC49-F16', 'NDRC49-13', 'NDRC49-11'], ['R-NDRC-MIXED-FILING']));
    }
    if (flags.isIndividual && flags.isRoundTripSpv && !flags.isNdrcSensitive) {
      c.preFilingOrReport.push(ob('ndrc-roundtrip-followup', '后续控制 SPV 返程前 §14(2) 报告（条件项）',
        '已设第一层受控 SPV 后续另行对境内返程投资前 ≥10 工作日按 §14(2) 报告；不对同一直接投入重复填报，边界不清依 §11 咨询。',
        'verify', '后续返程实施前 ≥10 个工作日', ['NDRC49-14', 'NDRC49-11', 'NDRC49-F16'], ['R-NDRC-ROUNDTRIP-FOLLOWUP']));
    }
    if (!flags.isNdrcSensitive && flags.isPureOffshoreReinvest) {
      c.preFilingOrReport.push(ob('ndrc-reinvest-pre10d', '纯境外再投资事前 ≥10 工作日报告（49 号令新规）',
        '仅通过受控境外企业（≥50% 表决权或实质控制穿透）投入且境内不直接出资/融资/担保时，49 号令取消原 11 号令 3 亿美元门槛，不论金额大小均须于实施前 ≥10 工作日按 §13(2) 分级报告（附件 16 列示路径不逐层重复报送）。',
        'required', '项目实施前 ≥10 个工作日', ['NDRC49-14', 'NDRC49-02', 'NDRC49-F16'], ['R-NDRC-REINVEST-PRE10D']));
    }
    if (!flags.isNdrcSensitive && isZeroReinvest) {
      c.preFilingOrReport.push(ob('ndrc-reinvest-zero-verify', '零对价再投资资金与权益穿透核实',
        '零对价不足以证明无境内直接投入权益或担保；确属纯境外投入走 §14 事前 ≥10 工作日报告，涉境内投入或担保走 §13 备案。',
        'verify', '实施前核实落位', ['NDRC49-F16', 'NDRC49-11', 'NDRC49-14'], ['R-NDRC-REINVEST-ZERO-VERIFY']));
    }
    if (input.transactionType !== 'change_or_termination' && input.transactionType !== 'internal_restructure' && (flags.isLarge100m || flags.isAmountUnknownUnder300m)) {
      c.preFilingOrReport.push(ob('ndrc-prework-100m',
        flags.isLarge100m ? '重要前期工作情况事前报告（§41）' : '前期工作报告条件核实（§41）',
        flags.isLarge100m
          ? '中方投资额 ≥1 亿美元或涉外交关系（含再投资与外方政府招投标），重要前期工作（承诺/签约/投标）前 ≥10 工作日按 §44 分级报告。'
          : '金额未填明，如实际达 1 亿美元或涉外交关系重要前期承诺/签约/投标，须提前 ≥10 工作日报告。',
        flags.isLarge100m ? 'required' : 'verify', '重要前期工作前 ≥10 个工作日', ['NDRC49-41', 'NDRC49-F16', 'NDRC49-44'], ['R-NDRC-PREWORK-100M']));
    }

    if (input.transactionType === 'internal_restructure' && !flags.isNdrcSensitive) {
      if (input.details.ndrcMajorChanged) {
        c.preFilingOrReport.push(ob('ndrc-restructure-major-change', '内部重组触发发改重大变更（§36）',
          '涉原批文主体、地点、规模或投资额变动 ≥20% 或 ≥1 亿美元等重大变更，须发生前向原机关办理（仅 §14 报告项目依实情核实）。',
          'required', '重大调整发生前办妥', ['NDRC49-36', 'NDRC49-14', 'NDRC49-02'], ['R-NDRC-RESTRUCTURE-CHECK']));
      } else if (flags.isConfirmedRoutine) {
        c.preFilingOrReport.push(ob('ndrc-restructure-bypass', '下层无偿划转旁路发改单次申报（确认无新权益）',
          '确认未新取得境外权益、无控制穿透增持且无 §36 重大变更，旁路本次发改单次申报；如实质新增控制或权益仍按 §14/§36 办理。',
          'bypass', '确认无新权益即可旁路', ['NDRC49-36', 'NDRC49-14', 'NDRC49-02'], ['R-NDRC-RESTRUCTURE-CHECK']));
      } else {
        c.preFilingOrReport.push(ob('ndrc-restructure-verify', '划转是否新取得权益或控制穿透核实',
          '核实是否新取得权益、构成实质控制穿透（§2/§71）或触及 §36 重大变更；新取得权益无境内投入按 §14 事前 10 工作日报告，涉境内投入按 §13 备案。',
          'verify', '实施前核实边界', ['NDRC49-36', 'NDRC49-14', 'NDRC49-02'], ['R-NDRC-RESTRUCTURE-CHECK']));
      }
    }

    if (input.transactionType === 'change_or_termination' || input.details.ndrcMajorChanged) {
      var subType = input.transactionType === 'change_or_termination' ? input.details.changeSubType : 'change';
      if (subType === 'change' || (subType === 'extend' && input.details.ndrcMajorChanged)) {
        (flags.isNdrcSensitive ? c.preApproval : c.preFilingOrReport).push(ob('ndrc-change-application', '已核准/备案项目重大变更申请（§36）',
          '投资者增减、地点/内容变化或投资额变动 ≥20% 或 ≥1 亿美元的，发生前向原机关办理变更（仅 §14 报告项目核实实情）。',
          flags.isNdrcSensitive ? 'approval' : 'required', '重大情形发生前办妥', ['NDRC49-36', 'NDRC49-37', 'NDRC49-42'], ['R-NDRC-CHANGE-EXTEND-TERM']));
      }
      if (subType === 'extend') {
        c.preFilingOrReport.push(ob('ndrc-extend-application', '核准文件/备案通知书延期申请（§37）',
          '有效期 2 年，届满 30 个工作日前向原机关申请延期（核准 20/备案 7 工作日决定），无“一次”限制，纯延期不新办设立核准。',
          'required', '有效期届满 30 个工作日前', ['NDRC49-37', 'NDRC49-36', 'NDRC49-42'], ['R-NDRC-CHANGE-EXTEND-TERM']));
      } else if (subType === 'terminate') {
        c.postEvent.push(ob('ndrc-terminate-report', '项目终止情况报告（§42）',
          '不再实施（未成放弃）或全部退出境外权益后 10 个工作日内依 §44 按 §13(2) 分级提交终止报告（部分转让稀释不当然触发）。',
          'required', '终止之日起 10 个工作日内', ['NDRC49-42', 'NDRC49-37', 'NDRC49-36'], ['R-NDRC-CHANGE-EXTEND-TERM']));
      } else if (subType !== 'change') {
        c.preFilingOrReport.push(ob('ndrc-change-subtype-verify', '确认存量变更、延期或终止具体情形',
          '未指定具体变更子类（不可默认注销）；请明确属 §36 重大变更、§37 届满 30 工作日前延期或 §42 10 工作日终止报告。',
          'verify', '待确认具体变更类型', ['NDRC49-36', 'NDRC49-37', 'NDRC49-42'], ['R-NDRC-CHANGE-EXTEND-TERM']));
      }
    }

    if (input.transactionType !== 'change_or_termination' && !(input.transactionType === 'internal_restructure' && !input.details.ndrcMajorChanged && !input.details.deFactoControl)) {
      c.postEvent.push(ob('ndrc-post-completion', '完成/终止情况报告（§42）及问询函回复（§43）',
        '完成（竣工/交割/支出完毕）或终止后 10 个工作日内依 §44 按 §13(2) 分级报告（未来节点触发时必办，非今日逾期）；收到问询函按函载时限回复。',
        'required', '完成/终止后 10 个工作日内', ['NDRC49-42', 'NDRC49-44', 'NDRC49-F16'], ['R-NDRC-POST-COMPLETION']));
    }
    c.postEvent.push(ob('ndrc-post-adverse', '重大不利情况即时报告（§53，如发生）',
      '发生外派重大伤亡、重大损失、损害外交关系或外方强索技术/数据/处分资产权益威胁国家利益安全的，须立即报告（§65 纠错减免限于信息报告）。',
      'verify', '触发重大不利事件时立即', ['NDRC49-53', 'NDRC49-60'], ['R-NDRC-POST-ADVERSE']));
    c.annualRoutine.push(ob('ndrc-annual-0630', '对外投资信息年度报告（§54，每年 6.30 前）',
      '每年 6 月 30 日前依 §44 按 §13(2) 分级报送（附件 21 涵控制境外主体、≥10% 第一层企业、在施及 ≥1 亿美元已完成项目、离岸信托等；未落地或 §73 豁免除外）。',
      'required', '每年 6 月 30 日前', ['NDRC49-54', 'NDRC49-44', 'NDRC49-F16'], ['R-NDRC-ANNUAL-0630']));

    return row;
  }

  function buildMofcomRow(input, flags) {
    var isPureExtendOrTerm = input.transactionType === 'change_or_termination' && (input.details.changeSubType === 'extend' || input.details.changeSubType === 'terminate');
    var authName, authTimeline;
    if (flags.isIndividual) {
      authName = '尚无常规发证机关 [待实务衔接]';
      authTimeline = '3 号令暂不含个人发证；符合条件个人依 679 号文核实年度统计';
    } else if (flags.isOffshoreFinanceTarget) {
      authName = '非 3 号令非金融发证范围（转金融监管核实）';
      authTimeline = '3 号令 §2 仅规制境外非金融企业';
    } else if (flags.isMofcomDirectSensitive && !isPureExtendOrTerm) {
      authName = input.investorType === 'central_soe' ? '商务部' : '省级商务初审 → 商务部核准';
      authTimeline = input.investorType === 'central_soe' ? '补正 3 工作日；决定 20 个工作日内' : '补正 3 工作日；省级初审 15 工作日 + 商务部 15 工作日（含使领馆 7 工作日征询）';
    } else if (flags.isMofcomVerifySensitive && !isPureExtendOrTerm) {
      authName = input.investorType === 'central_soe' ? '商务部（核实核准或备案）' : '省级商务主管部门（或初审报商务部）';
      authTimeline = input.investorType === 'central_soe' ? '命中 §7 核准 20 工作日；非敏感备案 3 工作日领《证书》' : '命中 §7 两阶段 30 工作日；非敏感备案 3 工作日领《证书》';
    } else {
      authName = input.investorType === 'central_soe' ? '商务部' : '所在地省级商务主管部门';
      authTimeline = '材料齐全 3 个工作日内领《证书》（§9）';
    }

    var row = makeRow('mofcom', '商务部门', '3 号令 / 24 号文', true, authName, authTimeline);
    var c = row.columns;

    if (flags.isIndividual) {
      c.preFilingOrReport.push(ob('mofcom-individual-gap', '商务端居民个人衔接断点 [待实务衔接]',
        '3 号令 §2 暂不含居民个人发证通道；属 176 号文第 12 项本地流出再直接返投仅报月报、免其余规程报告。统计年报不因个人身份直接豁免，依 679 号文核实 ≥10% 股权等填报标准。',
        'verify', '待配套衔接；核实 679 号文统计', ['MOFCOM3-02', 'ST837-33', 'MOFCOM2018-176', 'MOFCOM2018-679'], ['R-MOFCOM-INDIVIDUAL-GAP']));
    } else if (flags.isOffshoreFinanceTarget) {
      c.preApproval.push(ob('mofcom-finance-scope', '境外金融企业不自动颁发商务《证书》',
        '3 号令 §2 仅规制境外非金融企业，境外金融企业不自动发《证书》，须转金融监管总局/证监会前置核实（境内金融机构投境外非金融企业仍审商务适用性）。',
        'verify', '转金融监管前置核实', ['MOFCOM3-02', 'FIN-PRE'], ['R-MOFCOM-FINANCE-SCOPE']));
    } else {
      if (flags.isMofcomDirectSensitive && !isPureExtendOrTerm) {
        c.preApproval.push(ob('mofcom-sensitive-approval', '商务部敏感类境外投资核准（未建交国）',
          '未建交国家/地区境外投资统一由商务部核准（补正 3 工作日；央企 20 工作日；地方省级初审 15 工作日 + 部 15 工作日，含使领馆 7 工作日征询）；先排查 §4 禁止出口产品技术红线。',
          'approval', input.investorType === 'central_soe' ? '补正 3 工作日；决定 20 工作日' : '补正 3 工作日；省级 15 工作日 + 部 15 工作日', ['MOFCOM3-06', 'MOFCOM3-11', 'MOFCOM3-04'], ['R-MOFCOM-SENSITIVE-APPROVAL']));
      }
      if (flags.isMofcomVerifySensitive && !isPureExtendOrTerm) {
        c.preApproval.push(ob('mofcom-sensitive-verify', '商务敏感标准独立核实（§7）',
          '发改敏感目录、战争内乱或技术风险不直接推定命中商务 §7；须核实是否属受联合国制裁/另行公布名单或涉限制出口技术/影响一国以上利益：命中走商务部核准（20/30 工作日），未命中走 §9 备案（3 工作日）。',
          'verify', '命中 §7 核准 20/30 工作日；否则 3 工作日备案', ['MOFCOM3-06', 'MOFCOM3-11', 'MOFCOM3-09'], ['R-MOFCOM-SENSITIVE-VERIFY']));
      }

      var filingEligible = !flags.isMofcomDirectSensitive &&
        (input.transactionType === 'direct_new_or_ma' || input.transactionType === 'capital_increase' || input.transactionType === 'round_trip_spv' || flags.isMixedReinvest) &&
        input.transactionType !== 'change_or_termination';
      if (filingEligible) {
        var extra = (flags.isMofcomVerifySensitive ? '（未命中 §7 时适用）。' : '') + (input.investorType === 'partnership_or_other' ? '有限合伙按企业核查，社会团体核实边界。' : '');
        c.preFilingOrReport.push(ob('mofcom-filing-cert', '商务非敏感备案与《企业境外投资证书》',
          '材料齐全且无 §4 禁止情形，3 个工作日内备案并颁《企业境外投资证书》（24 号文 §2(2) 与 663 号文最终目的地原则对实体发证，空壳列路径栏；2 年未投自动失效无延期）。属境外并购的，达成意向后 5 个自然日内报前期情况（竞标/监管认可免于或延迟披露除外）。' + extra,
          'required', '备案 3 个工作日领证（并购意向 5 自然日）', ['MOFCOM3-09', 'MOFCOM3-16', 'MOFCOM3-663', 'MOFCOM2018-02', 'MOFCOM2018-176'], ['R-MOFCOM-FILING-CERT']));
      }
      if (flags.isPureOffshoreReinvest) {
        c.postEvent.push(ob('mofcom-reinvest-post', '境外企业再投资事后报告（§25）',
          '仅最终目的地企业用境外利润或自筹资金再投资，完成境外法律手续后报《境外中资企业再投资报告表》（与发改 §14 事前 ≥10 工作日存在时间差；混境内出资或涉敏感须事前核实）。',
          'required', '完成境外法律手续后事后报送', ['MOFCOM3-25', 'MOFCOM2018-02', 'MOFCOM3-663'], ['R-MOFCOM-REINVEST-POST']));
      }
      if (input.details.mofcomCertChanged || input.transactionType === 'change_or_termination') {
        var mSub = input.transactionType === 'change_or_termination' ? input.details.changeSubType : 'change';
        if (mSub === 'change' || (mSub === 'extend' && input.details.mofcomCertChanged)) {
          c.preFilingOrReport.push(ob('mofcom-cert-change', '《企业境外投资证书》变更换证（§15、§18）',
            '原《证书》载明事项变更按原程序换发新证，并将原《证书》交回原机关。', 'required', '证面事项变动时按原程序办理', ['MOFCOM3-15', 'MOFCOM3-16', 'MOFCOM3-17'], ['R-MOFCOM-CHANGE-OR-TERM']));
        }
        if (mSub === 'extend') {
          c.preFilingOrReport.push(ob('mofcom-cert-no-extend', '商务《证书》2 年失效提示（无延期程序，§16）',
            '3 号令 §16 无延期程序：领证起 2 年内未在境外开展投资的，《证书》自动失效，须交回原证重办。', 'verify', '领证满 2 年未投自动失效', ['MOFCOM3-15', 'MOFCOM3-16', 'MOFCOM3-17'], ['R-MOFCOM-CHANGE-OR-TERM']));
        } else if (mSub === 'terminate') {
          c.postEvent.push(ob('mofcom-cert-terminate', '终止注销报告与交回《证书》（§17–18）',
            '依当地法律注销后向原机关报告、交回《证书》并取《注销确认函》（无统一天数）；自注销起停报后续 176 号文报告（不抹去历史漏报）。', 'required', '境外注销完成后报告交证', ['MOFCOM3-15', 'MOFCOM3-16', 'MOFCOM3-17'], ['R-MOFCOM-CHANGE-OR-TERM']));
        } else if (mSub !== 'change') {
          c.preFilingOrReport.push(ob('mofcom-change-verify', '核实商务变更、失效重办或注销类型',
            '请明确属 §15 换证、§16 满 2 年失效重办（无延期程序）或 §17 注销交证取确认函（不可默认注销）。', 'verify', '待确认商务存量情形', ['MOFCOM3-15', 'MOFCOM3-16', 'MOFCOM3-17'], ['R-MOFCOM-CHANGE-OR-TERM']));
        }
      }

      var consularRequired = input.transactionType === 'direct_new_or_ma' || input.transactionType === 'capital_increase' ||
        input.transactionType === 'round_trip_spv' || flags.isMixedReinvest;
      var supNote = flags.isLarge300m ? ' 监管提醒：≥3 亿美元（或敏感类）依 24 号文 §18 列入重点督查（监管筛查机制，非企业另交表）。' : '';
      c.postEvent.push(ob(
        consularRequired ? 'mofcom-post-consular' : 'mofcom-post-standby',
        consularRequired ? '使领馆报到登记（§23）与突发事件 24 小时报告' : '突发/重大不利 24 小时报告及使领馆报到核实',
        (consularRequired
          ? '境外企业中方负责人向驻外使（领）馆（经商处室）报到，完成后 10 个自然日内传盖章回执（176 号文第 13–14 项）；突发/重大不利依 24 号文 §16 及 176 号文第 15 项原则上 24 小时内报告。'
          : '突发/重大不利原则上 24 小时内报告（176 号文第 15 项）；如新设或新接管境外实体须使领馆报到并于 10 个自然日内传回执（纯下层划转未新设实体不重办）。') + supNote,
        consularRequired ? 'required' : 'verify',
        consularRequired ? '报到后 10 自然日传回执；突发 24 小时内' : '突发事件 24 小时内（触发时）',
        ['MOFCOM3-23', 'MOFCOM2018-12', 'MOFCOM2018-176', 'MOFCOM2018-18'], ['R-MOFCOM-POST-CONSULAR']));
    }

    var annualStatus = (flags.isIndividual || flags.isOffshoreFinanceTarget) ? 'verify' : 'required';
    var half3Note = flags.isLarge100m
      ? '；≥1 亿美元且中方实控（≥50% 表决权或协议达到）加报《半年报告表（三）》（每半年后 30 个自然日内，第 9–10 项）'
      : '（≥1 亿美元且实控加报半年表三为 30 个自然日内）';
    c.annualRoutine.push(ob('mofcom-annual-reports',
      flags.isIndividual ? '商务统计年报条件核实（679 号文）' : '商务月报、半年报与统计年报（独立于工商多报合一）',
      flags.isIndividual
        ? '679 号文自 2025-01-01 起涵盖符合条件（如 ≥10% 股权/投票权）的居民个人，按年度通知核实报送；返程个人符合 176 号文第 12 项免其余规程报告。'
        : '持《证书》主体报统计月报（出资次月）、普通《半年报告表（一）（二）》（每半年后 10 个自然日内，第 8 项）' + half3Note + '；并依 679 号文春季报统计年报（独立于市场监管 FDI 多报合一）。',
      annualStatus, flags.isIndividual ? '次年春季依统计通知核实' : '月报次月 / 半年报 10（或 30）自然日 / 统计年报春季',
      ['MOFCOM2018-12', 'MOFCOM2018-176', 'MOFCOM2018-679'], ['R-MOFCOM-ANNUAL-REPORTS']));

    return row;
  }

  function buildSafeRow(input, flags) {
    var retroSpv = input.details.alreadyInvestedWithoutReg && flags.isIndividual && flags.isRoundTripSpv;
    var retroGeneral = input.details.alreadyInvestedWithoutReg && !retroSpv;
    var authName, authTimeline;
    if (retroSpv) {
      authName = '所在地外汇局（个案集体审议补登记）';
      authTimeline = '指引 §2.3 专案：先依法处理后补登记';
    } else if (retroGeneral) {
      authName = '有权外汇局 + 原登记银行（核实出资事实后依法补救）';
      authTimeline = '涉嫌违规依法处理（不套用个人 SPV 补登记），其余独立时钟照常';
    } else if (input.investorType === 'financial_institution') {
      authName = '所在地外汇局（银行自身 §2.1/2.2）或注册地银行（非银 §8.1/8.2）';
      authTimeline = '按金融机构牌照分别受理；年报 1.1–6.30';
    } else if (input.fundingMode === 'neibaowaidai') {
      authName = '所在地外汇局（内保外贷 §3.5）+ 注册地银行（如涉第一层出资 §8.2）';
      authTimeline = '担保签约/变更及履约对外债权均 15 个工作日内登记';
    } else if (flags.isIndividual && flags.isRoundTripSpv) {
      authName = '境内权益主要所在地或户籍地银行（§8.3）';
      authTimeline = '登记前禁止注册费外其他出资；存量年报 1.1–6.30';
    } else if (flags.isIndividual) {
      authName = '尚无常规非返程个人购汇直投通道 [待实务衔接]';
      authTimeline = '严禁 5 万美元便利化额度用于股权投资；须查 §8.6 核准';
    } else {
      authName = '注册地外汇局辖内银行（直接办理）';
      authTimeline = '出资前第一层级登记；前期费用 ≤15%（6–12 月）；年报 1.1–6.30';
    }

    var row = makeRow('safe', '外汇与银行', '2024 指引 / 37·13 号文', true, authName, authTimeline);
    var c = row.columns;

    if (retroSpv) {
      c.postEvent.push(ob('safe-retro-spv', '【红线】个人返程 SPV 外汇局个案集体审议补登记',
        '具合法或潜在返程架构且登记前已作注册费外实际出资，银行禁入，报所在地外汇局“个案业务集体审议”依法处理（条例 §48 个人 5 万元以下，涉逃汇 §39 分档）后酌情补登记（仅设空壳只付注册费不触发）。',
        'approval', '先依法处理后个案集体审议补登记', ['SAFE2024-23', 'SAFE37-12'], ['R-SAFE-RETRO-SPV']));
    } else if (retroGeneral) {
      c.postEvent.push(ob('safe-retro-general', '【红线】机构 / 非返程个人已出资未登记依法补救',
        '严禁套用 37 号文个人 SPV 补登记专案；先核出资与批文转有权外汇局依法处理（条例 §48 机构 30 万/个人 5 万以下，涉逃汇 §39 区分流出入结汇，不承诺必补成）；内保外贷及存量年报等独立时钟照常。',
        'verify', '先暂停出资并向有权外汇局核实补救', ['SAFE37-12', 'SAFE2024-8231', 'ST837-27'], ['R-SAFE-RETRO-GENERAL']));
    }

    if (!input.details.alreadyInvestedWithoutReg && flags.isIndividual && flags.isRoundTripSpv) {
      c.preFilingOrReport.push(ob('safe-37-spv', '个人 37 号文返程 SPV 初始登记（第一层级）',
        '可先设空壳但登记前禁注册费外实质出资；持境内权益控制、拟返程控制、融资目的/能力及承诺向权益地或户籍地银行办第一层登记（个人购付汇核 §8.6；非第一层收入依 §8.3.3.2(2) 分红调回）。',
        'required', '注册费外实质出资前办妥', ['SAFE37-03', 'SAFE2024-86'], ['R-SAFE-37-SPV']));
    }
    if (flags.isIndividual && !flags.isRoundTripSpv) {
      c.preFilingOrReport.push(ob('safe-individual-non-rt-block', '非返程个人直投外汇通道受阻 [待实务衔接]',
        '除 37 号文返程外，5 万美元便利化额度严禁用于境外股权投资，境内资金直投缺常规购汇通道（§8.6 须法规授权或个案核准）；既有境外资产出资另核来源与调回，不承诺获准或免办。',
        'verify', '须核实 §8.6 外汇局个案核准/合规路径', ['SAFE2024-86', 'SAFE37-03', 'ST837-33'], ['R-SAFE-INDIVIDUAL-NON-RT-BLOCK']));
    }

    if (!input.details.alreadyInvestedWithoutReg && !flags.isIndividual &&
      (input.transactionType === 'direct_new_or_ma' || input.transactionType === 'round_trip_spv' ||
        (input.transactionType === 'capital_increase' && flags.hasDomesticFunding) || flags.isMixedReinvest) &&
      input.fundingMode !== 'neibaowaidai') {
      c.preFilingOrReport.push(ob('safe-bank-odi-init', '机构 ODI 外汇初始/增资登记（第一层级原则）',
        '非银机构（含非银金融）由注册地银行直办，境内银行由外汇局（§2.1/2.2）办理；凭适用批准/备案/无异议材料登记第一层级境外企业并备注最终目的公司（境外资产直接出资仍须登记，承包工程分公司例外）。前期费用已删 300 万限制，累计 ≤15%（6–12 个月）。',
        'required', '出资前办妥（前期费用 ≤15%，6–12 个月）', ['SAFE2024-8231', 'SAFE13-02', 'SAFE2024-813'], ['R-SAFE-BANK-ODI-INIT']));
    }

    if (input.fundingMode === 'neibaowaidai') {
      c.preFilingOrReport.push(ob('safe-neibaowaidai-pre', '内保外贷资格、用途与发改前置核实',
        '核实担保人资质、用途及发改 49 号令 §35 前置文件要求；担保本身不证明第一层新增股权出资。',
        'verify', '签约前核实资格与批文', ['SAFE29-09', 'SAFE2024-24'], ['R-SAFE-NEIBAOWAIDAI']));
      c.postEvent.push(ob('safe-neibaowaidai-post', '内保外贷签约、变更及履约对外债权登记',
        '非银机构/企业担保人须于签约、条款变更及履约对外债权后 15 个工作日内向外汇局登记（银行担保走数据报送）；反担保履约占银发 63 号境外放款额度（净资产 × 0.6）；未履约解除责任依 §3.5.2 到银行注销。',
        'required', '签约/变更/履约后 15 个工作日内', ['SAFE29-09', 'SAFE2024-24'], ['R-SAFE-NEIBAOWAIDAI']));
    }

    if (!input.details.alreadyInvestedWithoutReg && flags.isPureOffshoreReinvest && !input.details.firstTierChanged && input.fundingMode !== 'neibaowaidai') {
      c.preFilingOrReport.push(ob('safe-reinvest-exempt', '纯境外再投资免外汇单次备案（13 号文 §2(2)）',
        '受控境外企业以境外资金再投资且第一层不变、无境内出资，依 13 号文 §2(2) 免外汇备案（若另涉境内非金融企业新增境外放款，依银发 63 号签约后放款前办 2 年期额度登记，上限 = 净资产 × 0.6、币种因子 0.5）。',
        'bypass', '第一层级不变即免外汇单次备案', ['SAFE13-02', 'SAFE2024-8231', 'SAFE2024-24'], ['R-SAFE-REINVEST-EXEMPT']));
    }

    if (flags.isNoFundingBypassFx) {
      c.preFilingOrReport.push(ob('safe-first-tier-bypass', '第一层级不变免单次外汇变更登记（旁路）',
        '下层无偿划转且境外第一层级企业、已登记中方出资人、权益比例及境内资金均不变时，旁路外汇单次变更登记。',
        'bypass', '第一层级及比例不变即可旁路', ['SAFE2024-8232', 'SAFE2024-8231', 'SAFE13-02'], ['R-SAFE-FIRST-TIER-BYPASS']));
    } else if (!input.details.alreadyInvestedWithoutReg && !flags.isIndividual && input.transactionType === 'internal_restructure' &&
      flags.hasDomesticFunding && !input.details.firstTierChanged && input.fundingMode !== 'neibaowaidai') {
      c.preFilingOrReport.push(ob('safe-restructure-domestic-verify', '内部重组涉境内资金出境核实',
        '虽未勾选第一层级变化，但资金方式涉境内出资，须向银行核实是否触及第一层级登记变更或汇出合规手续。',
        'verify', '出资前向银行核实', ['SAFE2024-8231', 'SAFE2024-8232'], ['R-SAFE-BANK-ODI-INIT']));
    }

    var needsSafeChange = !input.details.alreadyInvestedWithoutReg &&
      ((input.details.firstTierChanged && (input.transactionType === 'internal_restructure' || input.transactionType === 'capital_increase' ||
        input.transactionType === 'change_or_termination' || input.transactionType === 'offshore_reinvestment')) ||
        (input.transactionType === 'change_or_termination' && input.details.changeSubType !== 'extend'));

    if (needsSafeChange) {
      var unknownChange = input.transactionType === 'change_or_termination' && input.details.changeSubType === 'none' && !input.details.firstTierChanged;
      c.postEvent.push(ob('safe-change-or-cancel',
        unknownChange ? '核实外汇变更或注销登记需求' : '外汇第一层级变更 / 注销登记与资金汇回',
        unknownChange
          ? '请明确是否属第一层级权益变动（办变更）或清算终止（办注销）；纯延期如无第一层级变化不触发外汇变更。'
          : '第一层级基本信息或中方出资人、出资额、股权比例变化（即便零汇款或境内转股），仍须办变更登记（§8.2.3.2）；解散清算办注销（§8.2.3.3）。利润或减资回款前先查存量权益登记并凭登记凭证及真实性材料入经常/资本结算账户或结汇（§8.5.2–8.5.3）。',
        unknownChange ? 'verify' : 'required', '第一层级变动或清算时办理（回款前必核）',
        flags.isIndividual ? ['SAFE2024-8232', 'SAFE2024-853', 'SAFE37-03'] : ['SAFE2024-8232', 'SAFE2024-853'],
        ['R-SAFE-CHANGE-OR-CANCEL']));
    }

    if (!(flags.isIndividual && !flags.isRoundTripSpv)) {
      c.annualRoutine.push(ob('safe-annual-equity', '直接投资存量权益登记（每年 1.1–6.30 必办）',
        '机构、银行及已登记个人返程 SPV 每年 1 月 1 日–6 月 30 日（含）经数字外管平台单独申报（共同投资最大持股方申报；独立于工商 FDI 多报合一）；逾期业务管控 + 条例 §48 处罚。',
        'required', '每年 1 月 1 日–6 月 30 日（含）', ['SAFE2024-843'], ['R-SAFE-ANNUAL-EQUITY']));
    }

    return row;
  }

  function buildExtendedRow(input, flags) {
    var hasSasac = input.investorType === 'central_soe' || input.investorType === 'local_soe';
    var hasFin = input.investorType === 'financial_institution' || flags.isOffshoreFinanceTarget;
    var hasSecReview = input.securityFlags.nationalSecurity;
    var hasTechData = input.securityFlags.techExportControl || input.securityFlags.importantData;
    var visible = hasSasac || hasFin || hasSecReview || hasTechData;

    var authParts = [], timeParts = [];
    if (hasSasac) { authParts.push(input.investorType === 'central_soe' ? '国务院国资委' : '地方国资及出资人机构'); timeParts.push('负面清单/特别监管首次报国家部门前把关；SPV 书面报告与年检'); }
    if (hasFin) { authParts.push('金融监管总局 / 证监会'); timeParts.push('银行前置审批；证券决议后 5 工作日内证监会备案'); }
    if (hasSecReview) { authParts.push('国家境外投资安全审查部门'); timeParts.push('配合安审并遵守决定'); }
    if (hasTechData) {
      if (input.securityFlags.techExportControl) {
        authParts.push('省级商务(技术许可)');
        timeParts.push('限制技术初审 30 工作日 + 签约 15 工作日；2026-10-16 临时登记');
      }
      if (input.securityFlags.importantData) {
        authParts.push('网信部门(重要数据)');
        timeParts.push('数据出境前安全评估');
      }
    }

    var row = makeRow('extended', '延伸监管边界', '国资 / 金融 / 安审 / 技术数据', visible,
      visible ? authParts.join(' / ') : '未触发延伸监管线', visible ? timeParts.join('；') : '无');
    if (!visible) return row;

    var c = row.columns;
    if (hasSasac) {
      var isCentral = input.investorType === 'central_soe';
      c.preApproval.push(ob('ext-sasac-pre',
        isCentral ? '央企负面清单与特别监管前置把关（国资 35 号令）' : '地方国企参照核查负面清单与出资人审批',
        isCentral
          ? '依国资委 35 号令核查负面清单：禁止类严禁投资，特别监管类内部决策后、首次报国家部门前报国资委把关；依 27 号令及 70 号文由中央企业决定或批准离岸 SPV 并书面报告国资委，禁无故代持。'
          : '地方国企普遍参照国资 27/35 号令及 70 号文，具体层级须核对本级出资人及地方国资规定（中央金融机构另按其出资人规则核查）。',
        'verify', '内部决策后、首次报国家部门前', ['SASAC27-35', 'SASAC27-06', 'SASAC70-03'], ['R-EXT-SASAC']));
      c.annualRoutine.push(ob('ext-sasac-annual', '境外国有产权登记与年度 SPV 清理检查',
        '依国资 27 号令 §8/§17 及 70 号文办妥境外国有产权综合信息系统登记、年度检查书面报告及 SPV 存续必要性清理。',
        isCentral ? 'required' : 'verify', '年度境外国有产权检查报告', ['SASAC27-06', 'SASAC70-03'], ['R-EXT-SASAC']));
    }
    if (hasFin) {
      c.preApproval.push(ob('ext-fin-pre', '金融机构 / 境外金融标的分业前置许可与备案',
        '按牌照分业核查：银行境外设机构经金融监管总局/派出机构前置审批；证券公司决议后 5 工作日内证监会备案；基金须批准且架构可穿透；非银及险资按对应办法核查（2026 年第 2 号令仅管许可证；境内银行 ODI 由外汇局 §2.1/2.2 办理）。',
        'verify', '依分业规章前置审批或决议后 5 工作日备案', ['FIN-PRE', 'SAFE2024-8231', 'NDRC49-02'], ['R-EXT-FIN']));
    }
    if (hasSecReview) {
      c.preApproval.push(ob('ext-security-review', '对外投资国家安全审查（837 号令 §15）',
        '影响或可能影响国家安全的境外投资及后续资产权益转让处分，须配合安全审查并遵守决定（§28 拒不配合可禁投 1–3 年；专门细则待配套）。',
        'verify', '投资及后续资产权益处分阶段配合审查', ['ST837-15', 'ST837-27'], ['R-EXT-SECURITY-REVIEW']));
    }
    if (hasTechData) {
      var parts = [];
      if (input.securityFlags.techExportControl) parts.push('837 号令 §13 严禁跨境派人/技术指导/培训转移禁限技术与数据；限制技术经省级商务初审 30 工作日取意向书后方能签约，签约审查 15 工作日发证；2026 年 48 号公告附件技术出口前临时登记已自 2026-10-16 生效（拟增 40 项征求意见中）。');
      if (input.securityFlags.importantData) parts.push('重要数据单独依《促进和规范数据跨境流动规定》§2、§7 核查识别与安全评估（不可用个人信息标准合同替代，不因仅涉重要数据自动触发技术许可证或商务核准）。');
      c.preApproval.push(ob('ext-tech-data',
        input.securityFlags.techExportControl ? '关键技术出口许可/临时登记与跨境服务红线' : '重要数据出境识别与安全评估',
        parts.join(' '), 'verify', input.securityFlags.techExportControl ? '签约前省级初审 30 工作日 + 签约审查 15 工作日' : '数据出境前安全评估',
        ['ST837-13', 'ST837-12', 'FIN-TECH'], ['R-EXT-TECH-DATA']));
    }

    return row;
  }

  function buildWarnings(input, flags) {
    var list = [];

    if (input.details.alreadyInvestedWithoutReg) {
      var isRetroSpv = flags.isIndividual && flags.isRoundTripSpv;
      list.push({
        id: 'warn-retro-redline', severity: 'critical', tag: '合规红线',
        title: isRetroSpv ? '已出资未登记红线拦截：转外汇局个案集体审议补登记' : '已出资未登记红线拦截：暂停出资并转有权机关依法补救',
        message: (isRetroSpv
          ? '【个人返程 SPV】登记前已作注册费外实际出资，银行禁入，报所在地外汇局“个案集体审议”先处理后补登记（指引 §2.3）。'
          : '【机构/非返程个人】严禁套用 37 号文个人 SPV 补登记！先暂停出资核查批文，转有权外汇局依法处理（不承诺必补成），内保外贷及存量年报等独立时钟照常。') +
          ' 分行为处罚：未批未备先投依 837 号令 §27 / 49 号令 §60（1‰–5‰，拒不改正 5‰–10‰），单纯漏报信息报告仅适用 49 号令 §63（责改/警告通报，不按比例罚款）；商务虚假适用 3 号令 §28–29；外汇一般违规依条例 §48（机构 30 万/个人 5 万以下），涉逃汇方依 §39（30% 以下或 30%–等值），严禁将补登记必然等同逃汇重档。',
        statuteIds: ['SAFE2024-23', 'SAFE37-12', 'ST837-27', 'NDRC49-60', 'MOFCOM3-28'],
        ruleIds: ['R-WARN-RETRO-REDLINE']
      });
    }
    if (flags.isIndividual && !flags.isRoundTripSpv && !(input.transactionType === 'change_or_termination' && input.details.changeSubType === 'terminate')) {
      list.push({
        id: 'warn-individual-fx-gap', severity: 'critical', tag: '自然人通道',
        title: '自然人发改备案 × 商务/外汇通道错位预警 [待实务衔接]',
        message: '49 号令允许居民个人向户籍地或经常居住地（连续 ≥1 年）省级发改备案；但商务 3 号令尚无个人发证细则，外汇除 37 号文返程 SPV 外缺常规购汇直投通道（5 万美元便利化额度严禁用于境外股权投资，指引 §8.6），以自有境外资产出资须核来源与调回路径。',
        statuteIds: ['NDRC49-13', 'ST837-33', 'MOFCOM3-02', 'SAFE2024-86', 'SAFE37-03'],
        ruleIds: ['R-WARN-INDIVIDUAL-FX-GAP']
      });
    }
    if (input.securityFlags.nationalSecurity || input.securityFlags.techExportControl || input.securityFlags.importantData) {
      list.push({
        id: 'warn-security-tech', severity: 'critical', tag: '合规红线',
        title: '安全审查、技术出口临时登记与数据出境红线',
        message: '837 号令 §13 严禁跨境派人/技术指导/培训转移禁限技术与数据；限制技术经省级商务初审 30 工作日取意向书后方能签约；2026 年 48 号公告附件技术出口前临时登记已自 2026-10-16 生效（拟增 40 项征求意见中）；重要数据单独依《促进和规范数据跨境流动规定》§2、§7 安全评估（不因敏感自动推定已启动安审）。',
        statuteIds: ['ST837-13', 'ST837-15', 'FIN-TECH'],
        ruleIds: ['R-WARN-SECURITY-TECH']
      });
    }
    if (!flags.isNdrcSensitive && flags.isMixedReinvest) {
      list.push({
        id: 'warn-mixed-funding', severity: 'warning', tag: '49号令新规',
        title: '混合出资须走 §13 备案，不得仅报 §14（1670 号附件 16）',
        message: '同一非敏感项目既有受控境外主体投入又有境内投资者直接出资、融资或担保时，依 1670 号附件 16 须按项目中方投资额履行发改 §13 备案，不得仅报 §14。',
        statuteIds: ['NDRC49-F16', 'NDRC49-13', 'NDRC49-11'],
        ruleIds: ['R-WARN-MIXED-FUNDING']
      });
    }
    if (!flags.isNdrcSensitive && flags.isPureOffshoreReinvest) {
      list.push({
        id: 'warn-49-reinvest', severity: 'warning', tag: '49号令新规',
        title: '49 号令重大新规：纯境外再投资取消 3 亿美元门槛，实施前 ≥10 工作日必报',
        message: '原 11 号令（已废止）“3 亿美元以下免报告”旧规已彻底清零！纯受控境外主体（含半数以上及不足半数实质控制）非敏感再投资无论金额大小须提前 ≥10 工作日向发改报告（1670 号附件 16 避免逐层重复），并与商务 §25 事后报告、外汇第一层不变时免备案形成时间差。',
        statuteIds: ['NDRC49-14', 'NDRC49-02', 'NDRC49-F16', 'MOFCOM3-25', 'SAFE13-02'],
        ruleIds: ['R-WARN-49-REINVEST']
      });
    }
    if (flags.isMegaConsult) {
      list.push({
        id: 'warn-mega-practice', severity: 'warning', tag: '实务衔接',
        title: '特大额项目咨询核实提示 [待实务衔接]',
        message: '49 号令 §12 未设固定 20 亿美元报国务院条款，手选特大额仅作咨询提示，依 §11 向国家发改委核实是否因外交影响或 §15 安审触发会商（不改变个人省级层级或强制核准）。',
        statuteIds: ['NDRC49-12', 'NDRC49-11', 'ST837-15'],
        ruleIds: ['R-WARN-MEGA-PRACTICE']
      });
    }
    list.push({
      id: 'warn-49-new-obligations', severity: 'info', tag: '49号令新规',
      title: '49 号令全生命周期收紧提示（对比已废止原 11 号令）',
      message: '① 新增每年 6.30 前年报（§54，附件 21 涵控制主体、≥10% 第一层企业及 ≥1 亿美元已完成项目）；② 完成/终止缩紧至 10 工作日（§42）；③ 重大不利威胁国家利益安全立即报告（§53）；④ ≥1 亿美元或涉外交重要前期工作前 ≥10 工作日报告（§41）；⑤ 信息报告依 §44 按 §13(2) 分级提交。',
      statuteIds: ['NDRC49-54', 'NDRC49-42', 'NDRC49-44', 'NDRC49-53', 'NDRC49-41'],
      ruleIds: ['R-WARN-49-NEW-OBLIGATIONS']
    });
    if (flags.isNoFundingBypassFx) {
      list.push({
        id: 'warn-routine-remains', severity: 'info', tag: '定期义务',
        title: '单次外汇旁路 ≠ 免除年度及周期性定期义务',
        message: '第一层不变且无境内出资虽旁路本次外汇单次变更，但每年 1.1–6.30 外汇存量权益登记（独立于工商 FDI 多报合一）、6.30 前发改年报及适用商务月/半年/679 号文统计年报仍须履行，同时核实是否新取得权益或变更证照。',
        statuteIds: ['SAFE2024-843', 'NDRC49-54', 'MOFCOM2018-176', 'MOFCOM2018-679'],
        ruleIds: ['R-WARN-ROUTINE-REMAINS']
      });
    }

    list.sort(function (a, b) {
      return (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
    });
    return list;
  }

  function buildRoadmapSteps(input, flags, matrixRows) {
    var ndrc = matrixRows[0], mofcom = matrixRows[1], safe = matrixRows[2], ext = matrixRows[3];

    var qualifyIsVerify = ext.visible || flags.isIndividual || flags.isEmptyInput || flags.isMixedReinvest ||
      (input.transactionType === 'internal_restructure' && !flags.isConfirmedRoutine) ||
      (input.transactionType === 'offshore_reinvestment' && input.fundingMode === 'zero_consideration') ||
      (input.transactionType === 'change_or_termination' && input.details.changeSubType === 'none') || flags.isMegaConsult;

    var qualifyStatus = qualifyIsVerify ? 'verify' : 'required';
    var qualifyText = ext.visible && input.securityFlags.nationalSecurity ? 'ODI成立，叠加国资/安审边界核实'
      : ext.visible ? 'ODI成立，须前置核查延伸监管边界'
      : (flags.isIndividual && !flags.isRoundTripSpv) ? '自然人非返程直投，商务外汇待核实'
      : flags.isIndividual ? '个人返程SPV，商务发证边界待衔接'
      : flags.isEmptyInput ? '当前为默认示范输入，请补全项目要素'
      : flags.isMixedReinvest ? '混合出资须按境内直接投入定性备案'
      : (input.transactionType === 'internal_restructure' && !flags.isConfirmedRoutine) ? '存量架构调整，须核实权益与控制变化'
      : input.transactionType === 'internal_restructure' ? '确认下层无偿划转，不涉及新增权益'
      : flags.isPureOffshoreReinvest ? '受控境外再投资，纳入49号令监管'
      : '境内主体ODI定性明确，适用三线监管';

    var qualifyStatutes = ['ST837-02', 'NDRC49-02'];
    if (input.details.deFactoControl || flags.isPureOffshoreReinvest) qualifyStatutes.push('NDRC49-11');
    if (ext.visible) qualifyStatutes = qualifyStatutes.concat(collectField(ext.columns.preApproval, 'statuteIds'));
    if (flags.isIndividual) qualifyStatutes.push('MOFCOM3-02', 'ST837-33');

    var preItems = [].concat(ndrc.columns.preApproval, ndrc.columns.preFilingOrReport, mofcom.columns.preApproval, mofcom.columns.preFilingOrReport);
    if (ext.visible) preItems = preItems.concat(ext.columns.preApproval, ext.columns.preFilingOrReport);
    var preStatus = highestStatus(preItems);
    var preBadge = { approval: '必办核准', required: flags.isPureOffshoreReinvest ? '事前报告' : '必办备案', verify: '需核实', bypass: '本次旁路' }[preStatus];
    var preText = preStatus === 'approval'
      ? (flags.isMofcomDirectSensitive ? '发改委与商务部双线敏感核准' : '国家发改委敏感核准，商务端核实')
      : preStatus === 'required'
        ? (flags.isPureOffshoreReinvest ? '实施前≥10工作日发改境外再投资报告'
          : flags.isMixedReinvest ? '混合出资须走发改§13备案及商务备案'
          : (flags.isIndividual && flags.isRoundTripSpv) ? '户籍/常住省级发改备案+后续返程报告'
          : flags.isIndividual ? '户籍/常住省级发改备案（商务外汇待核）'
          : flags.isOffshoreFinanceTarget ? '发改事前备案+金融监管前置核实'
          : input.transactionType === 'internal_restructure' ? '办理发改重大变更或商务换证'
          : input.transactionType === 'change_or_termination'
            ? (input.details.changeSubType === 'extend' ? '发改届满30工作日前延期；商务无延期' : '办理发改事前重大变更及商务换证')
            : (input.investorType === 'central_soe' ? '国家发改委与商务部事前备案取证'
              : flags.isLarge300m ? '国家发改委与省级商务事前备案取证' : '省级发改备案与省级商务备案领证'))
        : preStatus === 'verify' ? '事前审批/衔接边界待确认核实' : '无新权益且无重大变更，旁路单次申报';

    var safeChangeItems = safe.columns.postEvent.filter(function (x) { return x.id === 'safe-change-or-cancel'; });
    var fxItems = [].concat(safe.columns.preApproval, safe.columns.preFilingOrReport, safeChangeItems);
    var hasSafeChange = safeChangeItems.length > 0;
    var hasSafeInit = safe.columns.preFilingOrReport.some(function (x) { return x.id === 'safe-bank-odi-init'; });
    var fxStatus = input.details.alreadyInvestedWithoutReg ? 'verify' : highestStatus(fxItems);
    var fxBadge = input.details.alreadyInvestedWithoutReg ? '先暂停补救' : ({ approval: '必办核准', required: '必办登记', verify: '需核实', bypass: '本次旁路' }[fxStatus]);
    var fxText = input.details.alreadyInvestedWithoutReg
      ? (flags.isIndividual && flags.isRoundTripSpv ? '已出资未登记，转外汇局集体审议补登' : '已出资未登记，先暂停转外汇局补救')
      : fxStatus === 'required'
        ? (flags.isIndividual && flags.isRoundTripSpv ? '37号文第一层SPV登记前禁实质出资'
          : (hasSafeChange && !hasSafeInit) ? '办理第一层级外汇变更或注销登记'
          : '银行第一层级外汇登记（前期费≤15%）')
        : fxStatus === 'verify'
          ? (flags.isIndividual ? '缺个人非返程常规购汇通道，待核实'
            : input.fundingMode === 'neibaowaidai' ? '核实内保外贷资格批文并办15日登记' : '资金用途及第一层变更需先向银行核实')
          : (flags.isPureOffshoreReinvest ? '纯境外再投资且第一层不变免外汇备案' : '第一层与资金不变，旁路单次变更登记');

    var postItems = [].concat(ndrc.columns.postEvent, mofcom.columns.postEvent, safe.columns.postEvent);
    if (ext.visible) postItems = postItems.concat(ext.columns.postEvent);
    var postStatus = highestStatus(postItems);
    var hasConsularReq = mofcom.columns.postEvent.some(function (x) { return x.id === 'mofcom-post-consular'; });
    var postBadge = { approval: '红线补办', required: '节点必办', verify: '备查触发', bypass: '本次旁路' }[postStatus];
    var postText = postStatus === 'approval' ? '转外汇局个案集体审议补登记处置'
      : postStatus === 'required'
        ? (flags.isPureOffshoreReinvest ? '发改完成10工作日报+商务事后再投资表'
          : input.fundingMode === 'neibaowaidai' ? '内保外贷15工作日登记+完成10日报告'
          : (input.transactionType === 'change_or_termination' && input.details.changeSubType === 'terminate') ? '发改10工作日终止报+商务交证+外汇注销'
          : hasConsularReq ? '完成10工作日报告+使领馆报到回执' : '按实际触发节点履行完成/注销报告')
        : postStatus === 'verify' ? '触发重大不利或事件时即时/24h报告' : '暂无事后偶发申报事项';

    var annualItems = [].concat(ndrc.columns.annualRoutine, mofcom.columns.annualRoutine, safe.columns.annualRoutine);
    if (ext.visible) annualItems = annualItems.concat(ext.columns.annualRoutine);
    var annualStatus = highestStatus(annualItems);
    var annualBadge = { approval: '必办核准', required: '定期必报', verify: '核实报送', bypass: '本次旁路' }[annualStatus];
    var annualText = annualStatus === 'required'
      ? ((flags.isIndividual && !flags.isRoundTripSpv) ? '发改6.30年报+核实679号文个人统计'
        : flags.isIndividual ? '发改6.30年报、外汇1-6月及商务统计核实' : '发改6.30年报、商务月/半年、外汇1-6月')
      : annualStatus === 'verify' ? '依实际持有权益核实年度统计报送' : '暂无需报送年度例行报告';

    var fullTarget = ext.visible ? ['ndrc', 'mofcom', 'safe', 'extended'] : ['ndrc', 'mofcom', 'safe'];
    var preTarget = ext.visible ? ['ndrc', 'mofcom', 'extended'] : ['ndrc', 'mofcom'];

    return [
      { id: 'qualify', order: 1, title: '主体与定性', status: qualifyStatus, badge: qualifyStatus === 'verify' ? '需核实' : '定性明确', shortText: qualifyText, targetRowIds: preTarget, statuteIds: dedupeStrings(qualifyStatutes) },
      { id: 'pre_gate', order: 2, title: '事前关口', status: preStatus, badge: preBadge, shortText: preText, targetRowIds: preTarget, statuteIds: collectField(preItems, 'statuteIds') },
      { id: 'fx_funding', order: 3, title: '外汇与资金', status: fxStatus, badge: fxBadge, shortText: fxText, targetRowIds: ['safe'], statuteIds: collectField(fxItems.concat(input.details.alreadyInvestedWithoutReg ? safe.columns.postEvent : []), 'statuteIds') },
      { id: 'post_event', order: 4, title: '事后偶发报告', status: postStatus, badge: postBadge, shortText: postText, targetRowIds: fullTarget, statuteIds: collectField(postItems, 'statuteIds') },
      { id: 'annual_routine', order: 5, title: '年度例行报送', status: annualStatus, badge: annualBadge, shortText: annualText, targetRowIds: fullTarget, statuteIds: collectField(annualItems, 'statuteIds') }
    ];
  }

  function buildOverallVerdict(input, flags, matrixRows) {
    var ext = matrixRows[3];
    var isPureExtendOrTerm = input.transactionType === 'change_or_termination' && (input.details.changeSubType === 'extend' || input.details.changeSubType === 'terminate');
    var hasStatutoryApproval = (flags.isNdrcSensitive || flags.isMofcomDirectSensitive) && !isPureExtendOrTerm;
    var level, headline, summary;

    if (input.details.alreadyInvestedWithoutReg) {
      level = hasStatutoryApproval ? 'approval' : 'review_needed';
      headline = hasStatutoryApproval
        ? '已出资未登记请先暂停补救，且本项目属敏感类须核准'
        : '已出资未登记触发合规红线，须先行转有权机关依法补救处理';
      summary = (flags.isIndividual && flags.isRoundTripSpv
        ? '个人返程 SPV 已作注册费外实际出资，须报所在地外汇局个案集体审议补登记；'
        : '机构或非返程个人严禁套用 37 号文补登记，须先暂停并转有权外汇局核查处置；') +
        (hasStatutoryApproval ? '同时因命中敏感范围须履行核准，各部门程序独立。' : '发改、商务未完成程序及定期报送各自独立运行。');
    } else if (hasStatutoryApproval) {
      level = 'approval';
      if (flags.isMofcomDirectSensitive && !flags.isIndividual && !flags.isOffshoreFinanceTarget) {
        headline = '触发发改委 + 商务部双核准' + (ext.visible ? '，并须同步核查延伸监管边界' : '');
        summary = '涉及敏感国家/地区（未建交）' + (flags.isSensitiveIndustry ? '及敏感行业' : '') + '，发改与商务线双线升格核准，先排查禁止类红线。' + (ext.visible ? ' 同时触发国资/金融/安审/技术数据核查。' : '');
      } else {
        headline = '触发国家发改委敏感类核准' + (flags.isMofcomVerifySensitive && !flags.isIndividual && !flags.isOffshoreFinanceTarget ? '（商务端须按 §7 独立核实）' : '');
        summary = '命中 49 号令 §12 敏感范围一律升格国家发改委核准；' +
          (flags.isIndividual ? '商务端暂缺个人发证、外汇端须核 37 号文或 §8.6 通道。' : '商务端按 3 号令 §7 独立核实核准或 3 日备案。');
      }
    } else if (
      flags.isEmptyInput || (flags.isIndividual && !flags.isRoundTripSpv) ||
      (input.transactionType === 'change_or_termination' && input.details.changeSubType === 'none') ||
      (input.transactionType === 'offshore_reinvestment' && input.fundingMode === 'zero_consideration') ||
      flags.isMegaConsult || input.securityFlags.nationalSecurity || input.securityFlags.techExportControl ||
      input.securityFlags.importantData || flags.isOffshoreFinanceTarget ||
      (input.transactionType === 'internal_restructure' && !flags.isConfirmedRoutine)
    ) {
      level = 'review_needed';
      headline = flags.isEmptyInput ? '当前为默认示范输入，请补全 7 维项目要素以生成正式初筛路径'
        : (flags.isIndividual && !flags.isRoundTripSpv) ? '发改允许居民个人省级备案，但商务发证与外汇直投通道存在瓶颈'
        : flags.isOffshoreFinanceTarget ? '境外金融标的超出商务 3 号令非金融发证范围，须前置金融监管核实'
        : (input.securityFlags.nationalSecurity || input.securityFlags.techExportControl || input.securityFlags.importantData) ? '触发安全审查 / 技术出口管制 / 重要数据跨境专项核查红线'
        : (input.transactionType === 'change_or_termination' && input.details.changeSubType === 'none') ? '已选择存量变更/延期/终止，请进一步明确具体变更子类'
        : (input.transactionType === 'offshore_reinvestment' && input.fundingMode === 'zero_consideration') ? '零对价境外再投资须穿透核实是否含境内直接投入权益或担保'
        : flags.isMegaConsult ? '特大额项目非敏感备案，须依 §11 向国家发改委咨询专项会商边界'
        : '内部股权划转存在待核实事项，须确认权益/控制变动及批文变更边界';
      summary = '本项目存在主体通道瓶颈、专项管制（国资/金融/安审/技术数据）或关键事实待明确边界，请结合矩阵“需核实”事项先行确认后再行实施。';
    } else if (flags.isConfirmedRoutine) {
      level = 'routine_only';
      headline = '确认无新取得权益且第一层级不变，本次旁路单次登记，仅履行存量定期义务';
      summary = '在确认下层无偿划转未新取得境外权益、无控制穿透增持且无发改/商务证照重大变更前提下，发改与外汇单次申报旁路；1.1–6.30 外汇存量权益登记、6.30 发改年报及商务定期义务仍须履行。';
    } else {
      level = 'filing_or_report';
      if (flags.isPureOffshoreReinvest) {
        headline = '非敏感纯受控境外再投资：发改事前 ≥10 工作日报告，' + (input.details.firstTierChanged ? '第一层变更须办外汇变更登记' : '外汇免单次备案');
        summary = '依 49 号令 §14（已废止原 11 号令 3 亿美元门槛），纯受控境外再投资须实施前 ≥10 工作日分级报告；商务事后报 §25 再投资表，' + (input.details.firstTierChanged ? '因涉及境外第一层级变化须办外汇变更登记。' : '外汇第一层不变免单次备案。');
      } else if (flags.isMixedReinvest) {
        headline = '混合出资非敏感再投资：按 1670 号附件 16 走发改 §13 备案，不得仅报 §14';
        summary = '兼有受控境外投入与境内直接出资、融资或担保，发改走 §13 备案、商务走 §9 备案、外汇办第一层级登记或内保外贷登记。';
      } else if (flags.isIndividual && flags.isRoundTripSpv) {
        headline = '个人返程 SPV 两阶段：省级发改 §13 备案 + 37 号文银行登记，后续返程 §14(2) 报告';
        summary = '居民个人设第一层 SPV 向户籍地或常住（≥1 年）省级发改备案并办 37 号文银行登记（登记前禁实质出资）；后续控制 SPV 返程前 ≥10 工作日按 §14(2) 报告。';
      } else if (input.transactionType === 'change_or_termination') {
        headline = input.details.changeSubType === 'terminate' ? '存量项目终止退出：发改 10 工作日终止报告 + 商务注销交证 + 外汇注销'
          : input.details.changeSubType === 'extend' ? '存量有效期延期：发改届满 30 工作日前申请，商务 2 年自动失效无延期'
          : '存量重大变更：发改事前变更（§36）、商务换证交旧（§15）、外汇第一层变更登记';
        summary = '三部门存量变更、延期与注销独立运行：发改设延期与 10 工作日终止报告，商务无延期满 2 年失效，外汇第一层变动零汇款亦须变更登记。';
      } else {
        var ndrcAuthLbl = (input.investorType === 'central_soe' || flags.isLarge300m) ? '国家发改委' : '省级发改';
        var mofcomAuthLbl = input.investorType === 'central_soe' ? '商务部' : '省级商务';
        headline = ndrcAuthLbl + ' + ' + mofcomAuthLbl + '非敏感备案，并办银行第一层级外汇登记';
        summary = '非敏感直接对外投资按权限办妥发改与商务事前备案取证（' + (flags.isLarge100m ? '≥1 亿美元重要前期工作前 ≥10 工作日须报 §41，' : '') +
          '）并办银行第一层级外汇登记，按期履行事后及年度报送义务。';
      }
    }

    return { qualifiesAsOdi: true, level: level, headline: headline, summary: summary };
  }

  function evaluate(rawInput) {
    var normalizedInput = normalizeInput(rawInput);
    var flags = deriveFlags(rawInput, normalizedInput);
    var matrix = [buildNdrcRow(normalizedInput, flags), buildMofcomRow(normalizedInput, flags), buildSafeRow(normalizedInput, flags), buildExtendedRow(normalizedInput, flags)];
    var warnings = buildWarnings(normalizedInput, flags);
    var roadmapSteps = buildRoadmapSteps(normalizedInput, flags, matrix);
    var overallVerdict = buildOverallVerdict(normalizedInput, flags, matrix);

    var allStatutes = [];
    var allRuleIds = ['R-QUAL-ODI-TRUE'];
    if (normalizedInput.details.deFactoControl || flags.isPureOffshoreReinvest) allRuleIds.push('R-QUAL-CONTROL-PENETRATION');

    for (var s = 0; s < roadmapSteps.length; s += 1) allStatutes = allStatutes.concat(roadmapSteps[s].statuteIds || []);

    var colNames = ['preApproval', 'preFilingOrReport', 'postEvent', 'annualRoutine'];
    for (var m = 0; m < matrix.length; m += 1) {
      var row = matrix[m];
      if (!row.visible) continue;
      for (var c = 0; c < colNames.length; c += 1) {
        var items = row.columns[colNames[c]] || [];
        allStatutes = allStatutes.concat(collectField(items, 'statuteIds'));
        allRuleIds = allRuleIds.concat(collectField(items, 'ruleIds'));
      }
    }
    for (var w = 0; w < warnings.length; w += 1) {
      allStatutes = allStatutes.concat(warnings[w].statuteIds || []);
      allRuleIds = allRuleIds.concat(warnings[w].ruleIds || []);
    }

    return {
      meta: { ruleBaseline: RULE_BASELINE, engineVersion: ENGINE_VERSION },
      normalizedInput: normalizedInput,
      overallVerdict: overallVerdict,
      roadmapSteps: roadmapSteps,
      matrix: matrix,
      warnings: warnings,
      citedStatutes: dedupeStrings(allStatutes),
      appliedRules: dedupeStrings(allRuleIds)
    };
  }

  return {
    evaluate: evaluate,
    normalizeInput: normalizeInput,
    DEFAULT_INPUT: DEFAULT_INPUT,
    RULE_BASELINE: RULE_BASELINE,
    ENGINE_VERSION: ENGINE_VERSION,
    SENSITIVE_INDUSTRY_TAGS: SENSITIVE_INDUSTRY_TAGS
  };
});
