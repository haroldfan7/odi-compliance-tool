import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const STATUTES = require('../odi-compliance/js/statutes-data.js');
const PRESETS = require('../odi-compliance/js/presets-data.js');
const Engine = require('../odi-compliance/js/rules-engine.js');

const evaluatedResults = [];

function evalCase(rawInput) {
  const res = Engine.evaluate(rawInput);
  evaluatedResults.push(res);
  return res;
}

function getPreset(id) {
  const found = PRESETS.find((p) => p.id === id);
  assert.ok(found, `Preset ${id} must exist in presets-data.js`);
  return found;
}

function getRow(res, deptId) {
  const row = res.matrix.find((r) => r.deptId === deptId);
  assert.ok(row, `Matrix row ${deptId} must exist`);
  return row;
}

function getStep(res, stepId) {
  const step = res.roadmapSteps.find((s) => s.id === stepId);
  assert.ok(step, `Roadmap step ${stepId} must exist`);
  return step;
}

function stepStatuses(res) {
  return res.roadmapSteps.map((s) => s.status);
}

function rowAllItems(row) {
  return [
    ...row.columns.preApproval,
    ...row.columns.preFilingOrReport,
    ...row.columns.postEvent,
    ...row.columns.annualRoutine,
  ];
}

function findItem(row, itemId) {
  return rowAllItems(row).find((item) => item.id === itemId);
}

function findWarning(res, warnId) {
  return res.warnings.find((w) => w.id === warnId);
}

function assertCitationIntegrity(res, label = 'result') {
  assert.equal(res.meta.ruleBaseline, '2026.12', `${label}: ruleBaseline must be 2026.12`);
  assert.ok(Array.isArray(res.citedStatutes), `${label}: citedStatutes must be an array`);
  assert.equal(
    res.citedStatutes.length,
    new Set(res.citedStatutes).size,
    `${label}: citedStatutes must be deduplicated`
  );

  const expectedUnion = new Set();

  for (const step of res.roadmapSteps) {
    assert.ok(Array.isArray(step.statuteIds), `${label}: step ${step.id} statuteIds must be array`);
    if (step.status !== 'bypass') {
      assert.ok(step.statuteIds.length > 0, `${label}: non-bypass step ${step.id} missing statuteIds`);
    }
    for (const sid of step.statuteIds) {
      assert.ok(STATUTES[sid], `${label}: step ${step.id} cites missing statuteId ${sid}`);
      expectedUnion.add(sid);
    }
  }

  for (const row of res.matrix) {
    if (!row.visible) continue;
    for (const item of rowAllItems(row)) {
      assert.ok(Array.isArray(item.statuteIds) && item.statuteIds.length > 0, `${label}: item ${item.id} missing statuteIds`);
      assert.ok(Array.isArray(item.ruleIds) && item.ruleIds.length > 0, `${label}: item ${item.id} missing ruleIds`);
      for (const sid of item.statuteIds) {
        assert.ok(STATUTES[sid], `${label}: item ${item.id} cites missing statuteId ${sid}`);
        expectedUnion.add(sid);
      }
    }
  }

  for (const warn of res.warnings) {
    assert.ok(Array.isArray(warn.statuteIds) && warn.statuteIds.length > 0, `${label}: warning ${warn.id} missing statuteIds`);
    assert.ok(Array.isArray(warn.ruleIds) && warn.ruleIds.length > 0, `${label}: warning ${warn.id} missing ruleIds`);
    for (const sid of warn.statuteIds) {
      assert.ok(STATUTES[sid], `${label}: warning ${warn.id} cites missing statuteId ${sid}`);
      expectedUnion.add(sid);
    }
  }

  for (const sid of res.citedStatutes) {
    assert.ok(STATUTES[sid], `${label}: citedStatutes contains unknown statuteId ${sid}`);
  }

  assert.deepEqual(
    new Set(res.citedStatutes),
    expectedUnion,
    `${label}: citedStatutes must equal the exact deduplicated union of step/matrix/warning statuteIds`
  );
}

// ============================================================================
// 组 1（6 组）：preset_1 .. preset_6 全字段金标准断言
// ============================================================================

test('组1-01 preset_1：地方民企非敏感出海（<3亿美元）全字段金标准', () => {
  const res = evalCase(getPreset('preset_1').input);
  assert.equal(res.overallVerdict.qualifiesAsOdi, true);
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.deepEqual(stepStatuses(res), ['required', 'required', 'required', 'required', 'required']);

  const ndrc = getRow(res, 'ndrc');
  const mofcom = getRow(res, 'mofcom');
  const safe = getRow(res, 'safe');
  const ext = getRow(res, 'extended');

  assert.match(ndrc.authority.name, /省级发改/);
  assert.equal(ndrc.columns.preApproval.length, 0);
  assert.ok(findItem(ndrc, 'ndrc-filing-provincial'));
  assert.equal(findItem(ndrc, 'ndrc-prework-100m'), undefined);
  assert.ok(findItem(ndrc, 'ndrc-annual-0630'));

  assert.match(mofcom.authority.name, /省级商务/);
  assert.equal(mofcom.columns.preApproval.length, 0);
  const mofCert = findItem(mofcom, 'mofcom-filing-cert');
  assert.ok(mofCert);
  assert.match(mofCert.detail, /3 个工作日/);
  assert.match(mofCert.detail, /2 年/);
  assert.ok(findItem(mofcom, 'mofcom-post-consular'));
  assert.ok(findItem(mofcom, 'mofcom-annual-reports'));

  assert.match(safe.authority.name, /银行/);
  const safeInit = findItem(safe, 'safe-bank-odi-init');
  assert.ok(safeInit);
  assert.match(safeInit.detail, /15%/);
  assert.ok(findItem(safe, 'safe-annual-equity'));
  assert.equal(ext.visible, false);

  assert.ok(findWarning(res, 'warn-49-new-obligations'));
  assert.equal(res.warnings.some((w) => w.severity === 'critical'), false);
  for (const rid of ['R-QUAL-ODI-TRUE', 'R-NDRC-FILING-PROVINCIAL', 'R-NDRC-ANNUAL-0630', 'R-MOFCOM-FILING-CERT', 'R-SAFE-BANK-ODI-INIT', 'R-SAFE-ANNUAL-EQUITY']) {
    assert.ok(res.appliedRules.includes(rid), `Missing appliedRule ${rid}`);
  }
});

test('组1-02 preset_2：央企大额海外并购（≥3亿美元、非敏感）全字段金标准', () => {
  const res = evalCase(getPreset('preset_2').input);
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.deepEqual(stepStatuses(res), ['verify', 'required', 'required', 'required', 'required']);

  const ndrc = getRow(res, 'ndrc');
  const mofcom = getRow(res, 'mofcom');
  const ext = getRow(res, 'extended');

  assert.equal(ndrc.authority.name, '国家发展改革委');
  assert.ok(findItem(ndrc, 'ndrc-filing-central-or-300m'));
  const prework = findItem(ndrc, 'ndrc-prework-100m');
  assert.ok(prework);
  assert.equal(prework.status, 'required');

  assert.equal(mofcom.authority.name, '商务部');
  const mofPost = findItem(mofcom, 'mofcom-post-consular');
  assert.ok(mofPost);
  assert.match(mofPost.detail, /重点督查/);
  assert.ok(mofPost.statuteIds.includes('MOFCOM2018-18'));
  assert.match(findItem(mofcom, 'mofcom-annual-reports').detail, /半年报告表（三）/);

  assert.equal(ext.visible, true);
  assert.ok(findItem(ext, 'ext-sasac-pre'));
  assert.equal(findItem(ext, 'ext-sasac-annual').status, 'required');
  for (const rid of ['R-EXT-SASAC', 'R-NDRC-FILING-CENTRAL-OR-300M', 'R-NDRC-PREWORK-100M', 'R-MOFCOM-FILING-CERT', 'R-MOFCOM-POST-CONSULAR', 'R-SAFE-BANK-ODI-INIT']) {
    assert.ok(res.appliedRules.includes(rid), `Missing appliedRule ${rid}`);
  }
});

test('组1-03 preset_3：敏感国别（未建交）与敏感行业（双核准与安审技术红线）全字段金标准', () => {
  const res = evalCase(getPreset('preset_3').input);
  assert.equal(res.overallVerdict.level, 'approval');
  assert.deepEqual(stepStatuses(res), ['verify', 'approval', 'required', 'required', 'required']);

  const ndrc = getRow(res, 'ndrc');
  const mofcom = getRow(res, 'mofcom');
  const ext = getRow(res, 'extended');

  assert.equal(ndrc.authority.name, '国家发展改革委');
  assert.equal(findItem(ndrc, 'ndrc-sensitive-approval')?.status, 'approval');
  assert.equal(findItem(ndrc, 'ndrc-filing-provincial'), undefined);

  assert.equal(mofcom.authority.name, '省级商务初审 → 商务部核准');
  assert.equal(findItem(mofcom, 'mofcom-sensitive-approval')?.status, 'approval');

  assert.equal(ext.visible, true);
  assert.ok(findItem(ext, 'ext-sasac-pre'));
  assert.ok(findItem(ext, 'ext-security-review'));
  assert.ok(findItem(ext, 'ext-tech-data'));

  const secWarn = findWarning(res, 'warn-security-tech');
  assert.ok(secWarn);
  assert.equal(secWarn.severity, 'critical');
  for (const rid of ['R-NDRC-SENSITIVE-APPROVAL', 'R-MOFCOM-SENSITIVE-APPROVAL', 'R-EXT-SASAC', 'R-EXT-SECURITY-REVIEW', 'R-EXT-TECH-DATA', 'R-WARN-SECURITY-TECH']) {
    assert.ok(res.appliedRules.includes(rid), `Missing appliedRule ${rid}`);
  }
});

test('组1-04 preset_4：受控境外子公司留存利润再投资（49号令新规）全字段金标准', () => {
  const res = evalCase(getPreset('preset_4').input);
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.deepEqual(stepStatuses(res), ['required', 'required', 'bypass', 'required', 'required']);

  const ndrc = getRow(res, 'ndrc');
  const mofcom = getRow(res, 'mofcom');
  const safe = getRow(res, 'safe');

  assert.equal(findItem(ndrc, 'ndrc-reinvest-pre10d')?.status, 'required');
  assert.equal(findItem(ndrc, 'ndrc-mixed-filing'), undefined);
  assert.equal(findItem(ndrc, 'ndrc-filing-provincial'), undefined);

  assert.equal(findItem(mofcom, 'mofcom-reinvest-post')?.status, 'required');
  assert.equal(findItem(safe, 'safe-reinvest-exempt')?.status, 'bypass');
  assert.equal(findItem(safe, 'safe-annual-equity')?.status, 'required');

  const reinvestWarn = findWarning(res, 'warn-49-reinvest');
  assert.ok(reinvestWarn);
  assert.equal(reinvestWarn.tag, '49号令新规');
  for (const rid of ['R-QUAL-CONTROL-PENETRATION', 'R-NDRC-REINVEST-PRE10D', 'R-MOFCOM-REINVEST-POST', 'R-SAFE-REINVEST-EXEMPT', 'R-WARN-49-REINVEST']) {
    assert.ok(res.appliedRules.includes(rid), `Missing appliedRule ${rid}`);
  }
});

test('组1-05 preset_5：集团内部境外下层股权无偿划转（第一层不变）全字段金标准', () => {
  const res = evalCase(getPreset('preset_5').input);
  assert.equal(res.overallVerdict.level, 'routine_only');
  assert.deepEqual(stepStatuses(res), ['required', 'bypass', 'bypass', 'verify', 'required']);

  const ndrc = getRow(res, 'ndrc');
  const mofcom = getRow(res, 'mofcom');
  const safe = getRow(res, 'safe');

  assert.equal(findItem(ndrc, 'ndrc-restructure-bypass')?.status, 'bypass');
  assert.equal(findItem(ndrc, 'ndrc-annual-0630')?.status, 'required');
  assert.equal(findItem(mofcom, 'mofcom-post-standby')?.status, 'verify');
  assert.equal(findItem(mofcom, 'mofcom-annual-reports')?.status, 'required');
  assert.equal(findItem(safe, 'safe-first-tier-bypass')?.status, 'bypass');
  assert.equal(findItem(safe, 'safe-annual-equity')?.status, 'required');

  const routineWarn = findWarning(res, 'warn-routine-remains');
  assert.ok(routineWarn);
  assert.equal(routineWarn.tag, '定期义务');
  for (const rid of ['R-NDRC-RESTRUCTURE-CHECK', 'R-SAFE-FIRST-TIER-BYPASS', 'R-SAFE-ANNUAL-EQUITY', 'R-WARN-ROUTINE-REMAINS']) {
    assert.ok(res.appliedRules.includes(rid), `Missing appliedRule ${rid}`);
  }
});

test('组1-06 preset_6：境内居民个人红筹SPV返程投资（49号令×37号文）全字段金标准', () => {
  const res = evalCase(getPreset('preset_6').input);
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.deepEqual(stepStatuses(res), ['verify', 'required', 'required', 'required', 'required']);

  const ndrc = getRow(res, 'ndrc');
  const mofcom = getRow(res, 'mofcom');
  const safe = getRow(res, 'safe');

  assert.match(ndrc.authority.name, /户籍所在地或经常居住地/);
  assert.equal(findItem(ndrc, 'ndrc-filing-individual')?.status, 'required');
  assert.equal(findItem(ndrc, 'ndrc-roundtrip-followup')?.status, 'verify');

  const mofGap = findItem(mofcom, 'mofcom-individual-gap');
  assert.equal(mofGap?.status, 'verify');
  assert.match(mofGap.title, /\[待实务衔接\]/);

  assert.equal(findItem(safe, 'safe-37-spv')?.status, 'required');
  assert.equal(findItem(safe, 'safe-annual-equity')?.status, 'required');
  assert.equal(findWarning(res, 'warn-individual-fx-gap'), undefined);
  assert.equal(findWarning(res, 'warn-retro-redline'), undefined);
  for (const rid of ['R-NDRC-INDIVIDUAL', 'R-NDRC-ROUNDTRIP-FOLLOWUP', 'R-MOFCOM-INDIVIDUAL-GAP', 'R-SAFE-37-SPV', 'R-SAFE-ANNUAL-EQUITY']) {
    assert.ok(res.appliedRules.includes(rid), `Missing appliedRule ${rid}`);
  }
});

// ============================================================================
// 组 2（7 组）：主体维度全覆盖
// ============================================================================

test('组2-01 主体维度：央企（central_soe）触发35号令负面清单/27号令/70号文及国家部委直报', () => {
  const res = evalCase({
    investorType: 'central_soe',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 3000,
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(getRow(res, 'ndrc').authority.name, '国家发展改革委');
  assert.equal(getRow(res, 'mofcom').authority.name, '商务部');
  const ext = getRow(res, 'extended');
  assert.equal(ext.visible, true);
  const sasacPre = findItem(ext, 'ext-sasac-pre');
  assert.ok(sasacPre);
  assert.match(sasacPre.detail, /35 号令/);
  assert.match(sasacPre.detail, /27 号令/);
  assert.match(sasacPre.detail, /70 号文/);
  assert.equal(findItem(ext, 'ext-sasac-annual')?.status, 'required');
});

test('组2-02 主体维度：地方国企（local_soe）省级发改/商务管辖与地方国资参照核查', () => {
  const res = evalCase({
    investorType: 'local_soe',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 3000,
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(getRow(res, 'ndrc').authority.name, '注册地省级发改部门');
  assert.equal(getRow(res, 'mofcom').authority.name, '所在地省级商务主管部门');
  const ext = getRow(res, 'extended');
  assert.equal(ext.visible, true);
  assert.match(findItem(ext, 'ext-sasac-pre').detail, /地方国资/);
  assert.equal(findItem(ext, 'ext-sasac-annual')?.status, 'verify');
});

test('组2-03 主体维度：民企及外企（private_or_fdi）省级备案且不触发延伸监管行', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'capital_increase',
    amountTier: 'under_300m',
    amountUsdWan: 1500,
    fundingMode: 'domestic_fx_or_rmb',
    details: { firstTierChanged: true },
  });
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.equal(getRow(res, 'extended').visible, false);
  assert.ok(findItem(getRow(res, 'ndrc'), 'ndrc-filing-provincial'));
  assert.ok(findItem(getRow(res, 'mofcom'), 'mofcom-filing-cert'));
  assert.ok(findItem(getRow(res, 'safe'), 'safe-bank-odi-init'));
});

test('组2-04 主体维度：合伙企业及其他组织（partnership_or_other）49号令备案与商务有限合伙/社会团体边界', () => {
  const res = evalCase({
    investorType: 'partnership_or_other',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 2000,
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.ok(res.appliedRules.includes('R-NDRC-FILING-PROVINCIAL'));
  const mofCert = findItem(getRow(res, 'mofcom'), 'mofcom-filing-cert');
  assert.ok(mofCert);
  assert.match(mofCert.detail, /有限合伙/);
  assert.match(mofCert.detail, /社会团体/);
  assert.ok(findItem(getRow(res, 'safe'), 'safe-bank-odi-init'));
});

test('组2-05 主体维度：居民个人返程SPV两阶段披露与后续§14(2)及176号文返投豁免', () => {
  const res = evalCase({
    investorType: 'resident_individual',
    transactionType: 'round_trip_spv',
    amountTier: 'under_300m',
    amountUsdWan: 800,
    fundingMode: 'domestic_non_cash',
    details: { firstTierChanged: true, deFactoControl: true },
  });
  const ndrc = getRow(res, 'ndrc');
  assert.match(findItem(ndrc, 'ndrc-filing-individual').detail, /附件 6/);
  assert.match(findItem(ndrc, 'ndrc-roundtrip-followup').detail, /§14\(2\)/);
  assert.match(findItem(getRow(res, 'mofcom'), 'mofcom-individual-gap').detail, /176 号文第 12 项/);
  assert.match(findItem(getRow(res, 'mofcom'), 'mofcom-annual-reports').detail, /679 号文/);
  assert.ok(findItem(getRow(res, 'safe'), 'safe-37-spv')?.statuteIds.includes('SAFE37-03'));
});

test('组2-06 主体维度：居民个人非返程直投触发外汇通道瓶颈 critical 预警', () => {
  const res = evalCase({
    investorType: 'resident_individual',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 200,
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(res.overallVerdict.level, 'review_needed');
  assert.equal(getStep(res, 'qualify').status, 'verify');
  assert.equal(getStep(res, 'fx_funding').status, 'verify');
  const fxGapWarn = findWarning(res, 'warn-individual-fx-gap');
  assert.ok(fxGapWarn);
  assert.equal(fxGapWarn.severity, 'critical');
  assert.equal(fxGapWarn.tag, '自然人通道');

  const safe = getRow(res, 'safe');
  assert.equal(findItem(safe, 'safe-individual-non-rt-block')?.status, 'verify');
  assert.equal(safe.columns.annualRoutine.length, 0);
  assert.equal(getStep(res, 'annual_routine').status, 'required');
});

test('组2-07 主体维度：金融机构（financial_institution）分业许可与境内银行由外汇局办理', () => {
  const res = evalCase({
    investorType: 'financial_institution',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 5000,
    fundingMode: 'domestic_fx_or_rmb',
  });
  const ext = getRow(res, 'extended');
  assert.equal(ext.visible, true);
  const finItem = findItem(ext, 'ext-fin-pre');
  assert.ok(finItem);
  assert.match(finItem.detail, /金融监管总局/);
  assert.match(finItem.detail, /5\s*个?工作日内证监会备案/);
  assert.match(finItem.detail, /2026 年第 2 号令仅管许可证/);
  assert.match(getRow(res, 'safe').authority.name, /所在地外汇局（银行自身 §2\.1\/2\.2）/);
  assert.match(findItem(getRow(res, 'safe'), 'safe-bank-odi-init').detail, /境内银行由外汇局/);
});

// ============================================================================
// 组 3（7 组）：发改委 49 号令核心新规与 T02r 纠偏专项断言
// ============================================================================

test('组3-01 49号令新规：纯<3亿美元受控境外再投资触发§14事前≥10工作日报告（无§13备案）', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'offshore_reinvestment',
    amountTier: 'under_300m',
    amountUsdWan: 1000,
    fundingMode: 'offshore_funds',
    details: { deFactoControl: false },
  });
  assert.ok(res.appliedRules.includes('R-NDRC-REINVEST-PRE10D'));
  assert.equal(res.appliedRules.includes('R-NDRC-FILING-PROVINCIAL'), false);
  assert.equal(res.appliedRules.includes('R-NDRC-MIXED-FILING'), false);
  const item = findItem(getRow(res, 'ndrc'), 'ndrc-reinvest-pre10d');
  assert.ok(item);
  assert.equal(item.status, 'required');
  assert.match(item.deadline, /10 个工作日/);
  assert.ok(item.statuteIds.includes('NDRC49-14'));
});

test('组3-02 T02r纠偏（A1）：混合出资 offshore_reinvestment + 境内出资/内保外贷走§13备案而不报§14', () => {
  for (const fundingMode of ['domestic_fx_or_rmb', 'domestic_non_cash', 'neibaowaidai']) {
    const res = evalCase({
      investorType: 'private_or_fdi',
      transactionType: 'offshore_reinvestment',
      amountTier: 'under_300m',
      amountUsdWan: 5000,
      fundingMode,
      details: { deFactoControl: true },
    });
    assert.ok(res.appliedRules.includes('R-NDRC-MIXED-FILING'), `${fundingMode}: must trigger R-NDRC-MIXED-FILING`);
    assert.ok(res.appliedRules.includes('R-WARN-MIXED-FUNDING'), `${fundingMode}: must trigger R-WARN-MIXED-FUNDING`);
    assert.equal(res.appliedRules.includes('R-NDRC-REINVEST-PRE10D'), false, `${fundingMode}: must NOT trigger R-NDRC-REINVEST-PRE10D`);
    assert.ok(findItem(getRow(res, 'ndrc'), 'ndrc-mixed-filing'));
    assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-reinvest-pre10d'), undefined);
  }
});

test('组3-03 T02r纠偏（A1）：直接以自有境外资金投资 direct_new_or_ma + offshore_funds 走§13备案', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 4000,
    fundingMode: 'offshore_funds',
  });
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.ok(res.appliedRules.includes('R-NDRC-FILING-PROVINCIAL'));
  assert.ok(res.appliedRules.includes('R-SAFE-BANK-ODI-INIT'));
  assert.equal(res.appliedRules.includes('R-NDRC-REINVEST-PRE10D'), false);
  assert.equal(res.appliedRules.includes('R-SAFE-REINVEST-EXEMPT'), false);
});

test('组3-04 49号令：表决权<50%实质控制穿透（deFactoControl: true）触发穿透认定与核查/报告', () => {
  const reinvestRes = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'offshore_reinvestment',
    amountTier: 'under_300m',
    amountUsdWan: 500,
    fundingMode: 'offshore_funds',
    details: { deFactoControl: true },
  });
  assert.ok(reinvestRes.appliedRules.includes('R-QUAL-CONTROL-PENETRATION'));
  assert.ok(reinvestRes.appliedRules.includes('R-NDRC-REINVEST-PRE10D'));

  const restructureRes = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'internal_restructure',
    amountTier: 'zero',
    amountUsdWan: 0,
    fundingMode: 'zero_consideration',
    details: { firstTierChanged: false, deFactoControl: true },
  });
  assert.ok(restructureRes.appliedRules.includes('R-QUAL-CONTROL-PENETRATION'));
  assert.equal(restructureRes.overallVerdict.level, 'review_needed');
  assert.equal(findItem(getRow(restructureRes, 'ndrc'), 'ndrc-restructure-verify')?.status, 'verify');
  assert.equal(findItem(getRow(restructureRes, 'ndrc'), 'ndrc-restructure-bypass'), undefined);
});

test('组3-05 49号令分级：地方企业≥3亿美元（30000万美元）由国家发改委备案且触发§41前期工作报告', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 30000,
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(res.normalizedInput.amountTier, 'gte_300m');
  assert.equal(getRow(res, 'ndrc').authority.name, '国家发展改革委');
  assert.ok(res.appliedRules.includes('R-NDRC-FILING-CENTRAL-OR-300M'));
  assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-prework-100m')?.status, 'required');
});

test('组3-06 T02r纠偏（B1）：mega特大额仅作§11咨询核实，不改变个人省级发改机关且不自动升格核准', () => {
  const res = evalCase({
    investorType: 'resident_individual',
    transactionType: 'round_trip_spv',
    amountTier: 'mega',
    amountUsdWan: 250000,
    fundingMode: 'domestic_non_cash',
    details: { firstTierChanged: true },
  });
  assert.equal(res.normalizedInput.amountTier, 'mega');
  assert.equal(res.overallVerdict.level, 'review_needed');
  assert.match(getRow(res, 'ndrc').authority.name, /户籍所在地或经常居住地.*省级发改部门/);
  assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-mega-consult')?.status, 'verify');
  assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-sensitive-approval'), undefined);
  assert.ok(findWarning(res, 'warn-mega-practice'));
});

test('组3-07 49号令：6.30年度报告必现与§44分级（地方敏感核准项目仍按§13(2)分级信息报告）', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 5000,
    destinationType: 'sensitive',
    sensitiveDestReason: 'no_diplomatic_ties',
    fundingMode: 'domestic_fx_or_rmb',
  });
  const ndrc = getRow(res, 'ndrc');
  assert.equal(ndrc.authority.name, '国家发展改革委');
  assert.match(ndrc.authority.timeline, /§44 按 §13\(2\) 分级/);
  const annual = findItem(ndrc, 'ndrc-annual-0630');
  assert.ok(annual);
  assert.equal(annual.status, 'required');
  assert.match(annual.deadline, /6 月 30 日前/);
  assert.ok(annual.statuteIds.includes('NDRC49-54'));
  assert.ok(annual.statuteIds.includes('NDRC49-44'));
  assert.ok(findItem(ndrc, 'ndrc-post-completion')?.statuteIds.includes('NDRC49-44'));
});

// ============================================================================
// 组 4（6 组）：敏感两线解耦与安全管制
// ============================================================================

test('组4-01 两线敏感：未建交国（no_diplomatic_ties）触发发改+商务双核准', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 1000,
    destinationType: 'sensitive',
    sensitiveDestReason: 'no_diplomatic_ties',
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(res.overallVerdict.level, 'approval');
  assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-sensitive-approval')?.status, 'approval');
  assert.equal(findItem(getRow(res, 'mofcom'), 'mofcom-sensitive-approval')?.status, 'approval');
  assert.equal(findItem(getRow(res, 'mofcom'), 'mofcom-sensitive-verify'), undefined);
});

test('组4-02 两线解耦（A2）：战争内乱/制裁/发改目录9项触发发改核准 + 商务verify独立核实', () => {
  for (const patch of [
    { destinationType: 'sensitive', sensitiveDestReason: 'war_or_unrest', industryCategory: 'general', sensitiveIndustryTags: [] },
    { destinationType: 'sensitive', sensitiveDestReason: 'sanctions_or_treaty', industryCategory: 'general', sensitiveIndustryTags: [] },
    { destinationType: 'general', sensitiveDestReason: 'none', industryCategory: 'sensitive', sensitiveIndustryTags: ['hotel'] },
  ]) {
    const res = evalCase({
      investorType: 'private_or_fdi',
      transactionType: 'direct_new_or_ma',
      amountTier: 'under_300m',
      amountUsdWan: 2000,
      fundingMode: 'domestic_fx_or_rmb',
      ...patch,
    });
    assert.equal(res.overallVerdict.level, 'approval');
    assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-sensitive-approval')?.status, 'approval');
    assert.equal(findItem(getRow(res, 'mofcom'), 'mofcom-sensitive-verify')?.status, 'verify');
    assert.equal(findItem(getRow(res, 'mofcom'), 'mofcom-sensitive-approval'), undefined);
    assert.ok(findItem(getRow(res, 'mofcom'), 'mofcom-filing-cert'));
  }
});

test('组4-03 敏感一票升格：敏感行业+受控境外再投资升格发改核准而非§14报告', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'offshore_reinvestment',
    amountTier: 'under_300m',
    amountUsdWan: 1500,
    industryCategory: 'sensitive',
    sensitiveIndustryTags: ['real_estate'],
    fundingMode: 'offshore_funds',
    details: { deFactoControl: true },
  });
  assert.equal(res.overallVerdict.level, 'approval');
  assert.ok(res.appliedRules.includes('R-NDRC-SENSITIVE-APPROVAL'));
  assert.equal(res.appliedRules.includes('R-NDRC-REINVEST-PRE10D'), false);
  assert.equal(findWarning(res, 'warn-49-reinvest'), undefined);
  assert.ok(findItem(getRow(res, 'mofcom'), 'mofcom-reinvest-post'));
});

test('组4-04 境外金融标的（offshore_finance）：商务不自动发证且保留金融提示（叠加敏感标签亦不丢失）', () => {
  const pureFin = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 5000,
    industryCategory: 'offshore_finance',
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(pureFin.overallVerdict.level, 'review_needed');
  assert.equal(findItem(getRow(pureFin, 'mofcom'), 'mofcom-finance-scope')?.status, 'verify');
  assert.equal(findItem(getRow(pureFin, 'mofcom'), 'mofcom-filing-cert'), undefined);
  assert.equal(getRow(pureFin, 'extended').visible, true);
  assert.ok(findItem(getRow(pureFin, 'extended'), 'ext-fin-pre'));

  const finPlusSensitive = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 5000,
    industryCategory: 'offshore_finance',
    sensitiveIndustryTags: ['offshore_pe_platform'],
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.equal(finPlusSensitive.normalizedInput.industryCategory, 'offshore_finance');
  assert.equal(finPlusSensitive.overallVerdict.level, 'approval');
  assert.ok(findItem(getRow(finPlusSensitive, 'mofcom'), 'mofcom-finance-scope'));
  assert.ok(findItem(getRow(finPlusSensitive, 'ndrc'), 'ndrc-sensitive-approval'));
  assert.ok(findItem(getRow(finPlusSensitive, 'extended'), 'ext-fin-pre'));
});

test('组4-05 国家安全审查§15独立触发（敏感项目不默认推定已启动独立安审）', () => {
  const withSec = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 3000,
    securityFlags: { nationalSecurity: true, techExportControl: false, importantData: false },
  });
  assert.equal(withSec.overallVerdict.level, 'review_needed');
  assert.equal(getRow(withSec, 'extended').visible, true);
  assert.ok(findItem(getRow(withSec, 'extended'), 'ext-security-review')?.statuteIds.includes('ST837-15'));
  assert.equal(findWarning(withSec, 'warn-security-tech')?.severity, 'critical');

  const sensitiveWithoutSec = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 3000,
    destinationType: 'sensitive',
    sensitiveDestReason: 'war_or_unrest',
    securityFlags: { nationalSecurity: false, techExportControl: false, importantData: false },
  });
  assert.equal(sensitiveWithoutSec.appliedRules.includes('R-EXT-SECURITY-REVIEW'), false);
});

test('组4-06 关键技术出口管制§13与重要数据出境§2/§7各自独立触发', () => {
  const techOnly = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 3000,
    securityFlags: { nationalSecurity: false, techExportControl: true, importantData: false },
  });
  assert.equal(techOnly.overallVerdict.level, 'review_needed');
  assert.ok(techOnly.appliedRules.includes('R-EXT-TECH-DATA'));
  assert.ok(techOnly.appliedRules.includes('R-MOFCOM-SENSITIVE-VERIFY'));
  const techItem = findItem(getRow(techOnly, 'extended'), 'ext-tech-data');
  assert.match(techItem.detail, /837 号令 §13/);
  assert.match(techItem.detail, /30 工作日/);
  assert.match(techItem.detail, /2026-10-16/);

  const dataOnly = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 3000,
    securityFlags: { nationalSecurity: false, techExportControl: false, importantData: true },
  });
  assert.equal(dataOnly.overallVerdict.level, 'review_needed');
  assert.ok(dataOnly.appliedRules.includes('R-EXT-TECH-DATA'));
  assert.equal(dataOnly.appliedRules.includes('R-MOFCOM-SENSITIVE-VERIFY'), false);
  const dataItem = findItem(getRow(dataOnly, 'extended'), 'ext-tech-data');
  assert.match(dataItem.detail, /§2、§7/);
  assert.match(dataItem.detail, /安全评估/);
  assert.doesNotMatch(dataItem.detail, /30 工作日取意向书/);
});

// ============================================================================
// 组 5（6 组）：交易形态与外汇边界
// ============================================================================

test('组5-01 内部下层无偿划转（firstTierChanged: false）：旁路外汇单次变更但保留1.1–6.30存量权益登记', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'internal_restructure',
    amountTier: 'zero',
    amountUsdWan: 0,
    fundingMode: 'zero_consideration',
    details: { firstTierChanged: false, mofcomCertChanged: false, ndrcMajorChanged: false, deFactoControl: false },
  });
  assert.equal(getStep(res, 'fx_funding').status, 'bypass');
  assert.equal(getStep(res, 'annual_routine').status, 'required');
  assert.equal(findItem(getRow(res, 'safe'), 'safe-first-tier-bypass')?.status, 'bypass');
  assert.equal(findItem(getRow(res, 'safe'), 'safe-annual-equity')?.status, 'required');
});

test('组5-02 第一层级变化（firstTierChanged: true）即便零对价仍触发外汇变更登记', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'internal_restructure',
    amountTier: 'zero',
    amountUsdWan: 0,
    fundingMode: 'zero_consideration',
    details: { firstTierChanged: true },
  });
  assert.equal(res.overallVerdict.level, 'review_needed');
  assert.equal(getStep(res, 'fx_funding').status, 'required');
  assert.equal(findItem(getRow(res, 'safe'), 'safe-first-tier-bypass'), undefined);
  assert.equal(findItem(getRow(res, 'safe'), 'safe-change-or-cancel')?.status, 'required');
  assert.ok(res.appliedRules.includes('R-SAFE-CHANGE-OR-CANCEL'));
});

test('组5-03 增资（capital_increase）触发商务换证（mofcomCertChanged）与银行外汇登记', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'capital_increase',
    amountTier: 'under_300m',
    amountUsdWan: 6000,
    fundingMode: 'domestic_fx_or_rmb',
    details: { firstTierChanged: true, mofcomCertChanged: true },
  });
  assert.equal(res.overallVerdict.level, 'filing_or_report');
  assert.ok(findItem(getRow(res, 'mofcom'), 'mofcom-filing-cert'));
  assert.equal(findItem(getRow(res, 'mofcom'), 'mofcom-cert-change')?.status, 'required');
  assert.equal(findItem(getRow(res, 'safe'), 'safe-bank-odi-init')?.status, 'required');
  assert.equal(findItem(getRow(res, 'safe'), 'safe-change-or-cancel')?.status, 'required');
});

test('组5-04 内保外贷（neibaowaidai）：15工作日登记与反担保履约占0.6额度', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 5000,
    fundingMode: 'neibaowaidai',
  });
  const safe = getRow(res, 'safe');
  assert.match(safe.authority.name, /内保外贷 §3\.5/);
  assert.equal(findItem(safe, 'safe-neibaowaidai-pre')?.status, 'verify');
  const postItem = findItem(safe, 'safe-neibaowaidai-post');
  assert.equal(postItem?.status, 'required');
  assert.match(postItem.detail, /15 个工作日/);
  assert.match(postItem.detail, /0\.6/);
  assert.equal(findItem(safe, 'safe-bank-odi-init'), undefined);
});

test('组5-05 存量重大变更/延期（无一次限制）/终止（10工作日）全分支', () => {
  const changeRes = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'change_or_termination',
    amountTier: 'under_300m',
    amountUsdWan: 2000,
    details: { firstTierChanged: true, changeSubType: 'change' },
  });
  assert.equal(changeRes.overallVerdict.level, 'filing_or_report');
  assert.equal(findItem(getRow(changeRes, 'ndrc'), 'ndrc-change-application')?.status, 'required');
  assert.equal(findItem(getRow(changeRes, 'mofcom'), 'mofcom-cert-change')?.status, 'required');
  assert.equal(findItem(getRow(changeRes, 'safe'), 'safe-change-or-cancel')?.status, 'required');

  const extendRes = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'change_or_termination',
    destinationType: 'sensitive',
    sensitiveDestReason: 'no_diplomatic_ties',
    details: { firstTierChanged: false, changeSubType: 'extend' },
  });
  assert.equal(extendRes.overallVerdict.level, 'filing_or_report');
  const extNdrc = findItem(getRow(extendRes, 'ndrc'), 'ndrc-extend-application');
  assert.equal(extNdrc?.status, 'required');
  assert.match(extNdrc.detail, /30 个工作日/);
  assert.match(extNdrc.detail, /无“一次”限制/);
  assert.equal(findItem(getRow(extendRes, 'ndrc'), 'ndrc-sensitive-approval'), undefined);
  assert.equal(findItem(getRow(extendRes, 'mofcom'), 'mofcom-cert-no-extend')?.status, 'verify');
  assert.equal(findItem(getRow(extendRes, 'safe'), 'safe-change-or-cancel'), undefined);

  const termRes = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'change_or_termination',
    details: { firstTierChanged: true, changeSubType: 'terminate' },
  });
  assert.equal(termRes.overallVerdict.level, 'filing_or_report');
  const termNdrc = findItem(getRow(termRes, 'ndrc'), 'ndrc-terminate-report');
  assert.equal(termNdrc?.status, 'required');
  assert.match(termNdrc.deadline, /10 个工作日/);
  assert.equal(findItem(getRow(termRes, 'mofcom'), 'mofcom-cert-terminate')?.status, 'required');
  assert.equal(findItem(getRow(termRes, 'safe'), 'safe-change-or-cancel')?.status, 'required');
});

test('组5-06 商务176号文时限：并购5自然日 / ≥1亿美元半年表三30自然日 / 突发24小时', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 15000,
    fundingMode: 'domestic_fx_or_rmb',
  });
  const mofcom = getRow(res, 'mofcom');
  const cert = findItem(mofcom, 'mofcom-filing-cert');
  assert.match(cert.detail, /5 个自然日/);
  assert.ok(cert.statuteIds.includes('MOFCOM2018-176'));
  const post = findItem(mofcom, 'mofcom-post-consular');
  assert.match(post.detail, /10 个自然日/);
  assert.match(post.detail, /24 小时内/);
  const annual = findItem(mofcom, 'mofcom-annual-reports');
  assert.match(annual.detail, /半年报告表（三）/);
  assert.match(annual.detail, /30 个自然日内/);
});

// ============================================================================
// 组 6（7 组）：红线拦截、鲁棒性边界与全量引证完整性
// ============================================================================

test('组6-01 红线拦截：个人返程SPV已出资未登记触发指引2.3外汇局个案集体审议补登记', () => {
  const res = evalCase({
    investorType: 'resident_individual',
    transactionType: 'round_trip_spv',
    amountTier: 'under_300m',
    amountUsdWan: 500,
    fundingMode: 'domestic_non_cash',
    details: { firstTierChanged: true, alreadyInvestedWithoutReg: true },
  });
  assert.equal(res.overallVerdict.level, 'review_needed');
  assert.equal(getStep(res, 'fx_funding').status, 'verify');
  assert.equal(getStep(res, 'fx_funding').badge, '先暂停补救');
  const safe = getRow(res, 'safe');
  assert.match(safe.authority.name, /个案集体审议补登记/);
  const retro = findItem(safe, 'safe-retro-spv');
  assert.equal(retro?.status, 'approval');
  assert.ok(retro.statuteIds.includes('SAFE2024-23'));
  assert.ok(retro.statuteIds.includes('SAFE37-12'));
  assert.equal(findItem(safe, 'safe-retro-general'), undefined);
  assert.equal(res.warnings[0].id, 'warn-retro-redline');
  assert.equal(res.warnings[0].severity, 'critical');
});

test('组6-02 红线拦截：机构或非返程个人已出资未登记严禁套用37号文补登记，走依法补救+critical置顶', () => {
  const corpRes = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 1000,
    fundingMode: 'domestic_fx_or_rmb',
    details: { alreadyInvestedWithoutReg: true },
  });
  assert.equal(corpRes.overallVerdict.level, 'review_needed');
  assert.equal(findItem(getRow(corpRes, 'safe'), 'safe-retro-general')?.status, 'verify');
  assert.equal(findItem(getRow(corpRes, 'safe'), 'safe-retro-spv'), undefined);
  assert.equal(corpRes.warnings[0].id, 'warn-retro-redline');
  assert.equal(corpRes.warnings[0].severity, 'critical');
  assert.match(corpRes.warnings[0].message, /严禁套用 37 号文/);

  const nonRtIndRes = evalCase({
    investorType: 'resident_individual',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 300,
    fundingMode: 'domestic_fx_or_rmb',
    details: { alreadyInvestedWithoutReg: true },
  });
  assert.equal(findItem(getRow(nonRtIndRes, 'safe'), 'safe-retro-general')?.status, 'verify');
  assert.equal(findItem(getRow(nonRtIndRes, 'safe'), 'safe-retro-spv'), undefined);
  assert.equal(nonRtIndRes.warnings[0].id, 'warn-retro-redline');
  assert.equal(nonRtIndRes.warnings[0].severity, 'critical');
  assert.equal(findWarning(nonRtIndRes, 'warn-individual-fx-gap')?.severity, 'critical');
});

test('组6-03 红线叠加敏感：已出资未登记+未建交国锁定approval且headline置顶暂停补救', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 1000,
    destinationType: 'sensitive',
    sensitiveDestReason: 'no_diplomatic_ties',
    fundingMode: 'domestic_fx_or_rmb',
    details: { alreadyInvestedWithoutReg: true },
  });
  assert.equal(res.overallVerdict.level, 'approval');
  assert.match(res.overallVerdict.headline, /^已出资未登记/);
  assert.equal(getStep(res, 'fx_funding').status, 'verify');
  assert.ok(findItem(getRow(res, 'ndrc'), 'ndrc-sensitive-approval'));
  assert.ok(findItem(getRow(res, 'mofcom'), 'mofcom-sensitive-approval'));
  assert.ok(findItem(getRow(res, 'safe'), 'safe-retro-general'));
});

test('组6-04 鲁棒性边界：空对象{}、null、undefined与畸形枚举零崩溃零undefined', () => {
  for (const emptyLike of [{}, null, undefined, 'bad', []]) {
    const res = evalCase(emptyLike);
    assert.equal(res.meta.ruleBaseline, '2026.12');
    assert.equal(res.overallVerdict.level, 'review_needed');
    assert.equal(res.roadmapSteps.length, 5);
    assert.equal(res.matrix.length, 4);
    assert.ok(res.overallVerdict.headline);
    assert.ok(res.overallVerdict.summary);
    assert.equal(JSON.stringify(res).includes('undefined'), false);
  }

  const badEnumRes = evalCase({
    investorType: 'alien',
    transactionType: 123,
    amountTier: 'trillion',
    industryCategory: 'crypto',
    destinationType: 'mars',
    sensitiveDestReason: 'unknown',
    fundingMode: 'cash_bag',
  });
  assert.equal(badEnumRes.meta.ruleBaseline, '2026.12');
  assert.equal(badEnumRes.overallVerdict.level, 'filing_or_report');
  assert.deepEqual(badEnumRes.normalizedInput, Engine.DEFAULT_INPUT);
  assert.equal(JSON.stringify(badEnumRes).includes('undefined'), false);
});

test('组6-05 鲁棒性边界：字符串"false"不强转为真、负金额归null、非法amountTier兜底与数值推算', () => {
  const norm = Engine.normalizeInput({
    amountUsdWan: -500,
    amountTier: 'invalid_tier',
    fundingMode: 'zero_consideration',
    securityFlags: {
      nationalSecurity: 'false',
      techExportControl: 1,
      importantData: 'true',
    },
    details: {
      firstTierChanged: 'false',
      mofcomCertChanged: 'false',
      ndrcMajorChanged: 'false',
      alreadyInvestedWithoutReg: 'false',
      deFactoControl: 'false',
      changeSubType: 'not_valid',
    },
  });
  assert.equal(norm.amountUsdWan, null);
  assert.equal(norm.amountTier, 'zero');
  assert.deepEqual(norm.securityFlags, { nationalSecurity: false, techExportControl: false, importantData: false });
  assert.equal(norm.details.firstTierChanged, false);
  assert.equal(norm.details.alreadyInvestedWithoutReg, false);
  assert.equal(norm.details.deFactoControl, false);
  assert.equal(norm.details.changeSubType, 'none');

  assert.equal(Engine.normalizeInput({ amountUsdWan: NaN, amountTier: 'bad' }).amountTier, 'under_300m');
  assert.equal(Engine.normalizeInput({ amountUsdWan: 0 }).amountTier, 'zero');
  assert.equal(Engine.normalizeInput({ amountUsdWan: 250000 }).amountTier, 'gte_300m');
  assert.equal(Engine.normalizeInput({ amountUsdWan: 250000, amountTier: 'mega' }).amountTier, 'mega');

  const res = evalCase({
    securityFlags: { nationalSecurity: 'false', techExportControl: 'false', importantData: 'false' },
    details: { alreadyInvestedWithoutReg: 'false' },
    amountUsdWan: -1,
  });
  assert.equal(findWarning(res, 'warn-retro-redline'), undefined);
  assert.equal(findWarning(res, 'warn-security-tech'), undefined);
});

test('组6-06 鲁棒性边界：敏感行业白名单过滤去重与changeSubType===none不默认注销', () => {
  const norm = Engine.normalizeInput({
    industryCategory: 'general',
    sensitiveIndustryTags: ['real_estate', 'unknown_tag', 'real_estate', 99, 'weapons'],
  });
  assert.deepEqual(norm.sensitiveIndustryTags, ['real_estate', 'weapons']);
  assert.equal(norm.industryCategory, 'sensitive');

  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'change_or_termination',
    details: { changeSubType: 'none' },
  });
  assert.equal(res.overallVerdict.level, 'review_needed');
  assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-change-subtype-verify')?.status, 'verify');
  assert.equal(findItem(getRow(res, 'mofcom'), 'mofcom-change-verify')?.status, 'verify');
  assert.equal(findItem(getRow(res, 'ndrc'), 'ndrc-terminate-report'), undefined);
  assert.equal(findItem(getRow(res, 'mofcom'), 'mofcom-cert-terminate'), undefined);
});

test('组6-07 全量引证完整性：全部测试结果、预设与交叉矩阵的citedStatutes为步骤/矩阵/预警的精确去重并集且100%存在', () => {
  assert.ok(evaluatedResults.length >= 38, `Expected >= 38 evaluated cases before final audit, got ${evaluatedResults.length}`);

  for (let i = 0; i < evaluatedResults.length; i += 1) {
    assertCitationIntegrity(evaluatedResults[i], `evaluatedResults[${i}]`);
  }

  for (const preset of PRESETS) {
    assertCitationIntegrity(Engine.evaluate(preset.input), preset.id);
  }

  const investors = ['central_soe', 'local_soe', 'private_or_fdi', 'partnership_or_other', 'resident_individual', 'financial_institution'];
  const transactions = ['direct_new_or_ma', 'capital_increase', 'internal_restructure', 'offshore_reinvestment', 'round_trip_spv', 'change_or_termination'];
  const fundings = ['domestic_fx_or_rmb', 'offshore_funds', 'neibaowaidai', 'zero_consideration'];
  let sweepCount = 0;

  for (const investorType of investors) {
    for (const transactionType of transactions) {
      for (const fundingMode of fundings) {
        const res = Engine.evaluate({
          investorType,
          transactionType,
          fundingMode,
          amountTier: investorType === 'central_soe' ? 'gte_300m' : 'under_300m',
          destinationType: fundingMode === 'neibaowaidai' ? 'sensitive' : 'general',
          sensitiveDestReason: fundingMode === 'neibaowaidai' ? 'war_or_unrest' : 'none',
          details: {
            firstTierChanged: fundingMode !== 'zero_consideration',
            alreadyInvestedWithoutReg: transactionType === 'round_trip_spv' && fundingMode === 'domestic_fx_or_rmb',
            deFactoControl: transactionType === 'offshore_reinvestment',
            changeSubType: transactionType === 'change_or_termination' ? 'terminate' : 'none',
          },
        });
        assertCitationIntegrity(res, `sweep(${investorType},${transactionType},${fundingMode})`);
        sweepCount += 1;
      }
    }
  }
  assert.equal(sweepCount, 144);
});

// ============================================================================
// 组 7：T08 后代码审计（Codex 6.3 astra high）最小化修复回归断言
// ============================================================================

test('组7-01 P0-02回归：纯境外再投资（及零对价再投资）勾选第一层变化时，总评与外汇路线图一致提示变更登记', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'offshore_reinvestment',
    amountTier: 'under_300m',
    amountUsdWan: 1500,
    fundingMode: 'offshore_funds',
    details: { firstTierChanged: true },
  });
  assert.doesNotMatch(res.overallVerdict.headline, /外汇免单次备案/);
  assert.match(res.overallVerdict.headline, /外汇变更登记/);
  assert.equal(getStep(res, 'fx_funding').status, 'required');
  assert.ok(findItem(getRow(res, 'safe'), 'safe-change-or-cancel'));
  assert.equal(findItem(getRow(res, 'safe'), 'safe-reinvest-exempt'), undefined);

  const zeroFirstTier = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'offshore_reinvestment',
    amountTier: 'zero',
    amountUsdWan: 0,
    fundingMode: 'zero_consideration',
    details: { firstTierChanged: true },
  });
  assert.ok(findItem(getRow(zeroFirstTier, 'safe'), 'safe-change-or-cancel'));
  assert.equal(getStep(zeroFirstTier, 'fx_funding').status, 'required');
});

test('组7-02 P0-03回归：地方企业≥3亿美元时，总评准确区分国家发改委+省级商务（不误升商务部）', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'gte_300m',
    amountUsdWan: 30000,
    fundingMode: 'domestic_fx_or_rmb',
  });
  assert.match(res.overallVerdict.headline, /国家发改委 \+ 省级商务/);
  assert.doesNotMatch(res.overallVerdict.headline, /商务部/);
  assert.match(getRow(res, 'ndrc').authority.name, /国家发展改革委/);
  assert.match(getRow(res, 'mofcom').authority.name, /省级商务/);
});

test('组7-03 P1-02回归：内部重组非零对价/非零金额不得误判为routine_only', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'internal_restructure',
    amountTier: 'under_300m',
    amountUsdWan: 2000,
    fundingMode: 'offshore_funds',
    details: { firstTierChanged: false },
  });
  assert.equal(res.overallVerdict.level, 'review_needed');
  assert.equal(getStep(res, 'qualify').status, 'verify');
  assert.ok(findItem(getRow(res, 'ndrc'), 'ndrc-restructure-verify'));
});

test('组7-04 P1-03回归：存量终止外汇路线图一致必办、延期叠加变更不覆盖、个人终止不误弹购汇瓶颈', () => {
  const termRes = evalCase({
    investorType: 'resident_individual',
    transactionType: 'change_or_termination',
    amountTier: 'zero',
    fundingMode: 'zero_consideration',
    details: { firstTierChanged: false, changeSubType: 'terminate' },
  });
  assert.equal(getStep(termRes, 'fx_funding').status, 'required');
  assert.equal(findWarning(termRes, 'warn-individual-fx-gap'), undefined);

  const extChgRes = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'change_or_termination',
    amountTier: 'under_300m',
    fundingMode: 'zero_consideration',
    details: { changeSubType: 'extend', ndrcMajorChanged: true, mofcomCertChanged: true },
  });
  assert.ok(findItem(getRow(extChgRes, 'ndrc'), 'ndrc-extend-application'));
  assert.ok(findItem(getRow(extChgRes, 'ndrc'), 'ndrc-change-application'));
  assert.ok(findItem(getRow(extChgRes, 'mofcom'), 'mofcom-cert-no-extend'));
  assert.ok(findItem(getRow(extChgRes, 'mofcom'), 'mofcom-cert-change'));
});

test('组7-05 P1-05回归：单勾重要数据出境时，延伸行时限仅提示数据安全评估（不误套技术许可30/15工作日）', () => {
  const res = evalCase({
    investorType: 'private_or_fdi',
    transactionType: 'direct_new_or_ma',
    amountTier: 'under_300m',
    amountUsdWan: 2000,
    securityFlags: { nationalSecurity: false, techExportControl: false, importantData: true },
    fundingMode: 'domestic_fx_or_rmb',
  });
  const ext = getRow(res, 'extended');
  assert.equal(ext.visible, true);
  assert.match(ext.authority.timeline, /数据出境前安全评估/);
  assert.doesNotMatch(ext.authority.timeline, /限制技术初审 30 工作日/);
});
