#!/usr/bin/env node
/**
 * 客观机器验收门禁裁判（Zero Dependencies）
 *
 * 用法：
 *   node scripts/verify-odi.mjs                 # 默认 auto：按已存在产物自动执行对应阶段全部检查
 *   node scripts/verify-odi.mjs --stage s1      # 校验 Stage 1 分卷法研文档
 *   node scripts/verify-odi.mjs --stage s1d     # 校验法规总汇编与 statuteId 唯一性
 *   node scripts/verify-odi.mjs --stage s2doc   # 校验规则真值表与 6 预设金标准
 *   node scripts/verify-odi.mjs --stage engine  # 校验 UMD 数据层、规则引擎与 Node 单测
 *   node scripts/verify-odi.mjs --stage ui      # 校验离线纯静态前端、体积、CDN 与合规标记
 *   node scripts/verify-odi.mjs --stage full    # 全量强制门禁（全部核心产物均须存在并通过）
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const rootDir = process.cwd();
const docsDir = path.join(rootDir, 'docs');
const appDir = path.join(rootDir, 'odi-compliance');
const jsDir = path.join(appDir, 'js');
const testsDir = path.join(rootDir, 'tests');
const testFile = path.join(testsDir, 'rules-engine.test.mjs');

const MAX_APP_BYTES = 180 * 1024; // 180 KB 硬预算（远低于律师工作站 2MB 上限）
const BLOCKED_CDNS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'cdnjs.cloudflare.com',
];

const args = process.argv.slice(2);
let stage = 'auto';
const stageIdx = args.indexOf('--stage');
if (stageIdx !== -1 && args[stageIdx + 1]) {
  stage = args[stageIdx + 1].trim().toLowerCase();
}

const VALID_STAGES = new Set(['auto', 's0', 's1', 's1d', 's2doc', 'engine', 'ui', 'full']);
if (!VALID_STAGES.has(stage)) {
  console.error(`[verify] Invalid --stage "${stage}". Expected one of: ${Array.from(VALID_STAGES).join(', ')}`);
  process.exit(1);
}

const errors = [];
const checks = [];

function pass(label, detail = '') {
  checks.push({ label, detail });
  console.log(`[PASS] ${label}${detail ? ` — ${detail}` : ''}`);
}

function fail(message) {
  errors.push(message);
  console.error(`[FAIL] ${message}`);
}

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function dirByteSize(dir) {
  let total = 0;
  for (const file of walkFiles(dir)) {
    total += fs.statSync(file).size;
  }
  return total;
}

function checkNoTodoPlaceholders(filePath, relLabel) {
  const content = fs.readFileSync(filePath, 'utf8');
  if (content.trim().length < 50) {
    fail(`${relLabel} 内容过短（< 50 字符）`);
    return;
  }
  const match = content.match(/\b(?:TODO|TBD|FIXME)\b/);
  if (match) {
    fail(`${relLabel} 存在未完成占位符 "${match[0]}"`);
    return;
  }
  pass(`文档完整性: ${relLabel}`, `${Buffer.byteLength(content, 'utf8')} B`);
}

// ---------------------------------------------------------------------------
// 1. 基础治理与工程骨架检查（所有阶段必跑）
// ---------------------------------------------------------------------------
const requiredRootDocs = ['AGENTS.md', 'DEVELOPMENT.md', 'backlog.md', 'package.json'];
for (const file of requiredRootDocs) {
  const abs = path.join(rootDir, file);
  if (!fs.existsSync(abs)) {
    fail(`缺少核心文件: ${file}`);
  } else if (fs.statSync(abs).size === 0) {
    fail(`核心文件为空: ${file}`);
  }
}

const pkgPath = path.join(rootDir, 'package.json');
if (fs.existsSync(pkgPath)) {
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const depCount =
      Object.keys(pkg.dependencies || {}).length +
      Object.keys(pkg.devDependencies || {}).length;
    if (depCount > 0) {
      fail(`package.json 必须保持零第三方依赖，当前发现 ${depCount} 个依赖`);
    } else {
      pass('工程底座检查', '核心文档齐全，package.json 零第三方依赖');
    }
  } catch (err) {
    fail(`package.json JSON 解析失败: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// 2. Stage 1 文档检查（法研分卷 / 法规总汇编 / 规则真值表）
// ---------------------------------------------------------------------------
const s1Files = [
  'statutes-01-ndrc-837.md',
  'statutes-02-mofcom.md',
  'statutes-03-safe-extended.md',
];
const s1dFile = path.join(docsDir, '现行ODI全量法规汇编-2026.12.md');
const s2docFile = path.join(docsDir, '规则逻辑真值表与边界规范.md');

if (stage === 's1') {
  const existingS1 = s1Files.filter((f) => fs.existsSync(path.join(docsDir, f)));
  if (existingS1.length === 0) {
    fail('stage=s1 但 docs/ 下尚未产出任何法研分卷 (statutes-01/02/03-*.md)');
  }
  for (const f of existingS1) {
    checkNoTodoPlaceholders(path.join(docsDir, f), `docs/${f}`);
  }
} else if (stage === 'auto' || stage === 'full') {
  for (const f of s1Files) {
    const abs = path.join(docsDir, f);
    if (fs.existsSync(abs)) {
      checkNoTodoPlaceholders(abs, `docs/${f}`);
    }
  }
}

if (stage === 's1d' || stage === 'full' || (stage === 'auto' && fs.existsSync(s1dFile))) {
  if (!fs.existsSync(s1dFile)) {
    fail('缺少法规总汇编: docs/现行ODI全量法规汇编-2026.12.md');
  } else {
    checkNoTodoPlaceholders(s1dFile, 'docs/现行ODI全量法规汇编-2026.12.md');
    const text = fs.readFileSync(s1dFile, 'utf8');
    const idMatches = text.match(/\b(?:ST837|NDRC49|MOFCOM3|MOFCOM2018|SAFE2024|SAFE37|SAFE13|SAFE29|SASAC27|SASAC70|FIN)-[A-Z0-9]+\b/g) || [];
    const uniqueIds = new Set(idMatches);
    const tableFirstColIds = [];
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\|\s*`((?:ST837|NDRC49|MOFCOM3|MOFCOM2018|SAFE2024|SAFE37|SAFE13|SAFE29|SASAC27|SASAC70|FIN)-[A-Z0-9]+)`\s*\|/);
      if (m) tableFirstColIds.push(m[1]);
    }
    const seenTableIds = new Set();
    const dupTableIds = new Set();
    for (const id of tableFirstColIds) {
      if (seenTableIds.has(id)) dupTableIds.add(id);
      seenTableIds.add(id);
    }
    if (uniqueIds.size < 10 || tableFirstColIds.length < 10) {
      fail(`法规总汇编中可识别的 statuteId 数量过少 (${uniqueIds.size} / 表格定义 ${tableFirstColIds.length})`);
    } else if (dupTableIds.size > 0) {
      fail(`法规总汇编表格首列存在重复 statuteId 定义: ${Array.from(dupTableIds).join(', ')}`);
    } else {
      pass('法规总汇编 statuteId 编码检查', `表格首列共定义 ${seenTableIds.size} 个唯一 statuteId（0 重复）`);
    }
  }
}

if (stage === 's2doc' || stage === 'full' || (stage === 'auto' && fs.existsSync(s2docFile))) {
  if (!fs.existsSync(s2docFile)) {
    fail('缺少规则逻辑真值表: docs/规则逻辑真值表与边界规范.md');
  } else {
    checkNoTodoPlaceholders(s2docFile, 'docs/规则逻辑真值表与边界规范.md');
    const text = fs.readFileSync(s2docFile, 'utf8');
    const missingPresets = ['preset_1', 'preset_2', 'preset_3', 'preset_4', 'preset_5', 'preset_6'].filter(
      (id) => !text.includes(id)
    );
    if (missingPresets.length > 0) {
      fail(`规则逻辑真值表缺少预设金标准定义: ${missingPresets.join(', ')}`);
    } else if (!/R-(?:QUAL|NDRC|MOFCOM|SAFE|EXT|WARN)-/.test(text)) {
      fail('规则逻辑真值表缺少标准 Rule ID 编号 (R-NDRC-* / R-MOFCOM-* / R-SAFE-* 等)');
    } else {
      pass('规则逻辑真值表检查', 'Rule ID 体系与 6 组预设金标准齐全');
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Stage 2 引擎与数据层检查（JS 语法 + UMD 加载 + 引证完整 + Node 单测）
// ---------------------------------------------------------------------------
const statutesJs = path.join(jsDir, 'statutes-data.js');
const presetsJs = path.join(jsDir, 'presets-data.js');
const engineJs = path.join(jsDir, 'rules-engine.js');
const allJsFiles = walkFiles(jsDir).filter((f) => f.endsWith('.js'));

const shouldRunEngineChecks =
  stage === 'engine' ||
  stage === 'full' ||
  (stage === 'auto' && (allJsFiles.length > 0 || fs.existsSync(testFile)));

if (shouldRunEngineChecks) {
  for (const jsFile of allJsFiles) {
    try {
      execFileSync(process.execPath, ['--check', jsFile], { stdio: 'pipe' });
    } catch (err) {
      fail(`JS 语法错误 (${path.relative(rootDir, jsFile)}): ${err.stderr?.toString().trim() || err.message}`);
    }
  }
  if (allJsFiles.length > 0) {
    pass('JS 语法检查 (node --check)', `${allJsFiles.length} 个脚本全部通过`);
  }

  const require = createRequire(import.meta.url);
  let statutesObj = null;
  let presetsObj = null;
  let engineObj = null;

  if (stage === 'engine' || stage === 'full') {
    for (const [label, filePath] of [
      ['odi-compliance/js/statutes-data.js', statutesJs],
      ['odi-compliance/js/presets-data.js', presetsJs],
      ['odi-compliance/js/rules-engine.js', engineJs],
    ]) {
      if (!fs.existsSync(filePath)) {
        fail(`缺少引擎/数据核心文件: ${label}`);
      }
    }
  }

  if (fs.existsSync(statutesJs)) {
    try {
      statutesObj = require(statutesJs);
      const entries = Object.values(statutesObj || {});
      if (entries.length === 0) {
        fail('statutes-data.js 导出为空对象');
      } else {
        let invalidEntries = 0;
        for (const item of entries) {
          if (!item || !item.id || !item.docNumber || !item.originalText) {
            invalidEntries += 1;
          }
        }
        if (invalidEntries > 0) {
          fail(`statutes-data.js 存在 ${invalidEntries} 条缺失必填字段 (id/docNumber/originalText) 的法条`);
        } else {
          pass('UMD 加载: statutes-data.js', `${entries.length} 条核验法条`);
        }
      }
    } catch (err) {
      fail(`statutes-data.js Node UMD 加载失败: ${err.message}`);
    }
  }

  if (fs.existsSync(presetsJs)) {
    try {
      presetsObj = require(presetsJs);
      const list = Array.isArray(presetsObj) ? presetsObj : presetsObj?.PRESETS || presetsObj?.presets;
      if (!Array.isArray(list) || list.length < 6) {
        fail('presets-data.js 必须导出不少于 6 组快捷场景预设');
      } else {
        pass('UMD 加载: presets-data.js', `${list.length} 组快捷预设`);
      }
    } catch (err) {
      fail(`presets-data.js Node UMD 加载失败: ${err.message}`);
    }
  }

  if (fs.existsSync(engineJs)) {
    try {
      engineObj = require(engineJs);
      if (engineObj?.RULE_BASELINE !== '2026.12') {
        fail(`rules-engine.js RULE_BASELINE 必须为 "2026.12"，实际为 "${engineObj?.RULE_BASELINE}"`);
      } else if (typeof engineObj.evaluate !== 'function' || typeof engineObj.normalizeInput !== 'function') {
        fail('rules-engine.js 必须导出纯函数 evaluate() 与 normalizeInput()');
      } else {
        const smoke = engineObj.evaluate({});
        const requiredKeys = ['meta', 'normalizedInput', 'overallVerdict', 'roadmapSteps', 'matrix', 'warnings', 'citedStatutes', 'appliedRules'];
        const missingKeys = requiredKeys.filter((k) => smoke?.[k] === undefined);
        if (missingKeys.length > 0) {
          fail(`rules-engine.js evaluate({}) 缺少顶层契约字段: ${missingKeys.join(', ')}`);
        } else {
          pass('UMD 加载与契约冒烟: rules-engine.js', `RULE_BASELINE=${engineObj.RULE_BASELINE}`);
        }

        // 若法条库与预设都存在，自动校验所有预设与默认场景引用的 statuteId 无悬空
        if (statutesObj) {
          const validIds = new Set(Object.keys(statutesObj));
          const engineSrc = fs.readFileSync(engineJs, 'utf8');
          const staticEngineIds = new Set(
            engineSrc.match(/\b(?:ST837|NDRC49|MOFCOM3|MOFCOM2018|SAFE2024|SAFE37|SAFE13|SAFE29|SASAC27|SASAC70|FIN)-[A-Z0-9]+\b/g) || []
          );
          const staticDangling = Array.from(staticEngineIds).filter((sid) => !validIds.has(sid));
          if (staticDangling.length > 0) {
            fail(`rules-engine.js 静态源码存在悬空 statuteId: ${staticDangling.join(', ')}`);
          } else {
            pass('引擎静态法条引用完整性', `rules-engine.js 静态引用 ${staticEngineIds.size} 个 statuteId 全部收录于 statutes-data.js`);
          }

          if (fs.existsSync(s1dFile)) {
            const s1dText = fs.readFileSync(s1dFile, 'utf8');
            const docTableIds = [];
            for (const line of s1dText.split(/\r?\n/)) {
              const m = line.match(/^\|\s*`((?:ST837|NDRC49|MOFCOM3|MOFCOM2018|SAFE2024|SAFE37|SAFE13|SAFE29|SASAC27|SASAC70|FIN)-[A-Z0-9]+)`\s*\|/);
              if (m) docTableIds.push(m[1]);
            }
            const missingInJs = docTableIds.filter((sid) => !validIds.has(sid));
            const extraInJs = Array.from(validIds).filter((sid) => !docTableIds.includes(sid));
            if (missingInJs.length > 0 || extraInJs.length > 0) {
              fail(`法规总汇编与 statutes-data.js 编码不一致 (missing=${missingInJs.join(',')}; extra=${extraInJs.join(',')})`);
            } else {
              pass('法规总汇编 × statutes-data.js 双向一致', `${validIds.size} 条 statuteId 100% 一一对应`);
            }
          }

          const testInputs = [{}];
          const presetList = Array.isArray(presetsObj)
            ? presetsObj
            : presetsObj?.PRESETS || presetsObj?.presets || [];
          for (const p of presetList) {
            if (p?.input) testInputs.push(p.input);
          }
          const dangling = new Set();
          const unionMismatch = [];
          for (let i = 0; i < testInputs.length; i += 1) {
            const res = engineObj.evaluate(testInputs[i]);
            const expectedUnion = new Set();
            for (const step of res.roadmapSteps || []) {
              for (const sid of step.statuteIds || []) expectedUnion.add(sid);
            }
            for (const row of res.matrix || []) {
              if (!row.visible) continue;
              for (const col of ['preApproval', 'preFilingOrReport', 'postEvent', 'annualRoutine']) {
                for (const item of row.columns?.[col] || []) {
                  for (const sid of item.statuteIds || []) expectedUnion.add(sid);
                }
              }
            }
            for (const warn of res.warnings || []) {
              for (const sid of warn.statuteIds || []) expectedUnion.add(sid);
            }
            const citedSet = new Set(res.citedStatutes || []);
            if (citedSet.size !== (res.citedStatutes || []).length ||
                citedSet.size !== expectedUnion.size ||
                Array.from(expectedUnion).some((sid) => !citedSet.has(sid))) {
              unionMismatch.push(`case#${i}`);
            }
            for (const sid of res.citedStatutes || []) {
              if (!validIds.has(sid)) dangling.add(sid);
            }
          }
          if (dangling.size > 0) {
            fail(`发现悬空法条引用 statuteId（未收录于 statutes-data.js）: ${Array.from(dangling).join(', ')}`);
          } else if (unionMismatch.length > 0) {
            fail(`citedStatutes 与步骤/矩阵/预警引证并集不一致: ${unionMismatch.join(', ')}`);
          } else {
            pass('法条引证交叉完整性', `已校验 ${testInputs.length} 组场景，0 个悬空 statuteId，并集一致`);
          }
        }
      }
    } catch (err) {
      fail(`rules-engine.js Node UMD 加载或执行失败: ${err.message}`);
    }
  }

  if (stage === 'full' && !fs.existsSync(testFile)) {
    fail('full 模式缺少自动化单测文件: tests/rules-engine.test.mjs');
  } else if (fs.existsSync(testFile)) {
    try {
      execFileSync(process.execPath, ['--test', testFile], { stdio: 'inherit' });
      pass('Node 原生自动化单测', 'tests/rules-engine.test.mjs 100% 通过');
    } catch {
      fail('tests/rules-engine.test.mjs 存在失败用例');
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Stage 3 & Stage 4 纯静态离线前端、体积与合规红线门禁
// ---------------------------------------------------------------------------
const indexHtml = path.join(appDir, 'index.html');
const shouldRunUiChecks =
  stage === 'ui' ||
  stage === 'full' ||
  (stage === 'auto' && fs.existsSync(indexHtml));

if (shouldRunUiChecks) {
  if (!fs.existsSync(indexHtml)) {
    fail('缺少前端入口文件: odi-compliance/index.html');
  } else {
    const appBytes = dirByteSize(appDir);
    const pct = ((appBytes / MAX_APP_BYTES) * 100).toFixed(1);
    if (appBytes >= MAX_APP_BYTES) {
      fail(`odi-compliance/ 总体积超标: ${appBytes} B >= ${MAX_APP_BYTES} B (180KB)`);
    } else {
      pass('轻量化体积预算', `odi-compliance/ = ${appBytes} B (${pct}% of 180KB)`);
    }

    const appFiles = walkFiles(appDir);
    for (const file of appFiles) {
      const rel = path.relative(rootDir, file);
      const ext = path.extname(file).toLowerCase();
      if (!['.html', '.css', '.js'].includes(ext)) continue;
      const content = fs.readFileSync(file, 'utf8');

      for (const cdn of BLOCKED_CDNS) {
        if (content.includes(cdn)) {
          fail(`禁止外部 CDN "${cdn}" 出现在 ${rel}`);
        }
      }
      if (ext === '.js') {
        if (/\bfetch\s*\(/.test(content) || /\bXMLHttpRequest\b/.test(content)) {
          fail(`离线红线违规: ${rel} 使用了 fetch() 或 XMLHttpRequest（file:// 打开会触发 CORS 阻断）`);
        }
      }
      const absMatch = content.match(/保证通过|必然获批|肯定免办|确定可办|确定免办|100%\s*通过/);
      if (absMatch) {
        fail(`执业合规红线违规: ${rel} 出现绝对化承诺用语 "${absMatch[0]}"`);
      }
    }
    pass('零外链 CDN、离线无 fetch 与执业合规用语检查', `扫描 ${appFiles.length} 个静态产物文件`);

    const html = fs.readFileSync(indexHtml, 'utf8');
    if (/<script\b[^>]*type=["']module["']/i.test(html)) {
      fail('离线红线违规: odi-compliance/index.html 禁止使用 <script type="module">');
    }
    if (!html.includes('规则基准 2026.12')) {
      fail('合规红线缺失: odi-compliance/index.html 必须包含字面量 "规则基准 2026.12"');
    }
    if (!html.includes('免责提示')) {
      fail('合规红线缺失: odi-compliance/index.html 必须包含字面量 "免责提示"');
    }

    // 检查 index.html 本地相对路径 src / href（排除外链、锚点与指向宿主律师工作站的返回链接）
    const attrRegex = /(?:href|src)=["']([^"']+)["']/gi;
    let m;
    while ((m = attrRegex.exec(html)) !== null) {
      const ref = m[1].trim();
      if (
        !ref ||
        ref.startsWith('#') ||
        /^(https?:)?\/\/|^mailto:|^tel:|^javascript:|^data:/i.test(ref) ||
        ref.startsWith('../../tools/')
      ) {
        continue;
      }
      const cleanRef = ref.split('#')[0].split('?')[0];
      const target = path.resolve(appDir, cleanRef);
      if (!fs.existsSync(target)) {
        fail(`odi-compliance/index.html 存在断链资源引用: "${ref}"`);
      }
    }
    pass('HTML 离线直开与合规标记检查', '零 type="module"，含规则基准 2026.12 与免责提示，零断链');

    if (stage === 'full') {
      for (const relReq of [
        'css/styles.css',
        'css/print.css',
        'js/ui-form.js',
        'js/ui-views.js',
        'js/ui-drawer-export.js',
        'js/app.js',
        'README.md',
      ]) {
        if (!fs.existsSync(path.join(appDir, relReq))) {
          fail(`full 模式缺少必要产物: odi-compliance/${relReq}`);
        }
      }
      const manifestFile = path.join(rootDir, 'tool-manifest.json');
      if (!fs.existsSync(manifestFile)) {
        fail('full 模式缺少发布清单: tool-manifest.json');
      } else {
        try {
          const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
          const allInc = [...(mf.webIncludes || []), ...(mf.zipIncludes || [])];
          if (allInc.some((x) => /^(?:docs|tests|scripts)(?:\/|$)/.test(String(x)))) {
            fail('tool-manifest.json 白名单违规：严禁纳入 docs/tests/scripts');
          } else {
            pass('发布清单白名单检查', `tool-manifest.json entryDir=${mf.entryDir}`);
          }
        } catch (err) {
          fail(`tool-manifest.json JSON 解析失败: ${err.message}`);
        }
      }
      const auditReportFile = path.join(docsDir, '规则与法条独立核验报告.md');
      if (!fs.existsSync(auditReportFile)) {
        fail('full 模式缺少独立核验报告: docs/规则与法条独立核验报告.md');
      } else {
        checkNoTodoPlaceholders(auditReportFile, 'docs/规则与法条独立核验报告.md');
      }
    }
  }
}

console.log('');
if (errors.length > 0) {
  console.error(`Objective verification FAILED (${errors.length} issue(s)).`);
  process.exit(1);
}

console.log(`All objective verification gates PASSED (stage=${stage}, ${checks.length} check(s)).`);
