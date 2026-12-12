(function(r){
'use strict';
var getRes=null,bound=false,fbT=null,hitId=null;
var DEPTS={state_council:'国务院',ndrc:'发改委',mofcom:'商务部',safe:'外汇局',extended:'延伸边界'};
var $=function(id){return document.getElementById(id)};
var esc=function(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')};
var mdC=function(s){return String(s||'—').replace(/\|/g,'\\|').replace(/\r?\n/g,' ')};
var db=function(){return r.ODI_STATUTES||{}};
function optTxt(k,v){
  var el=$('f-'+k),o=el&&el.options;
  if(o)for(var i=0;i<o.length;i+=1)if(o[i].value===v)return o[i].text;
  return v||'—';
}
function toast(m){
  var el=$('export-feedback');if(!el)return;
  el.textContent=m;clearTimeout(fbT);
  fbT=setTimeout(function(){el.textContent=''},2800);
}
function renderDrawer(focusId){
  var body=$('drawer-body');if(!body)return;
  var d=$('drawer-dept-filter')?$('drawer-dept-filter').value:'all';
  var q=($('drawer-search-input')?$('drawer-search-input').value:'').trim().toLowerCase();
  var map=db(),list=Object.keys(map).map(function(k){return map[k]}).filter(function(s){
    return (d==='all'||s.dept===d)&&(!q||(s.id+' '+s.lawTitle+' '+s.docNumber+' '+s.article+' '+s.shortLabel+' '+s.originalText+' '+(s.practiceNote||'')).toLowerCase().indexOf(q)!==-1);
  });
  body.innerHTML='<div class="drawer-count">共匹配 '+list.length+' 条现行法条（规则基准 2026.12）</div>'+(list.length?list.map(function(s){
    return '<article class="statute-card'+(hitId&&s.id===hitId?' is-target':'')+'" data-statute-card="'+esc(s.id)+'">'+
      '<div class="statute-head"><span class="statute-id">'+esc(s.shortLabel||s.id)+'</span><span class="statute-dept">'+esc(DEPTS[s.dept]||s.dept)+'</span>'+(s.status==='transitional_note'?'<span class="statute-trans">实务衔接</span>':'')+'</div>'+
      '<div class="statute-meta">'+esc(s.lawTitle)+' · '+esc(s.docNumber)+' · '+esc(s.article)+'（生效 '+esc(s.effectiveDate)+'）</div>'+
      '<p class="statute-text">'+esc(s.originalText)+'</p>'+(s.practiceNote?'<p class="statute-note">实务注释：'+esc(s.practiceNote)+'</p>':'')+'</article>';
  }).join(''):'<p class="empty-note">未检索到匹配法条，请调整筛选或关键词。</p>');
  if(focusId){
    var card=body.querySelector('[data-statute-card="'+focusId.replace(/"/g,'\\"')+'"]');
    if(card&&card.scrollIntoView)card.scrollIntoView({behavior:'smooth',block:'center'});
  }
}
function toggleDrawer(show){
  var dr=$('statute-drawer');if(!dr)return;
  dr.hidden=!show;dr.setAttribute('aria-hidden',show?'false':'true');
  if(show&&$('drawer-close-btn'))$('drawer-close-btn').focus();
}
function openStatute(id){
  hitId=id||null;
  if($('drawer-dept-filter'))$('drawer-dept-filter').value='all';
  if($('drawer-search-input'))$('drawer-search-input').value='';
  toggleDrawer(true);renderDrawer(hitId);
}
function openAll(){openStatute(null)}
function closeDrawer(){toggleDrawer(false)}

function indLabels(tags){
  if(!Array.isArray(tags)||!tags.length)return '';
  var opts=r.ODI_SENSITIVE_INDUSTRY_OPTIONS||(r.ODI_PRESETS&&r.ODI_PRESETS.SENSITIVE_INDUSTRY_OPTIONS)||[],m={};
  for(var i=0;i<opts.length;i+=1)m[opts[i].value]=opts[i].label;
  return '（'+tags.map(function(t){return m[t]||t}).join('、')+'）';
}

function sumInput(inp){
  var d=inp.details||{},s=inp.securityFlags||{},sec=[],det=[];
  if(s.nationalSecurity)sec.push('涉国家安全');
  if(s.techExportControl)sec.push('关键技术出口管制');
  if(s.importantData)sec.push('重要数据出境');
  if(d.firstTierChanged)det.push('第一层级变更');
  if(d.mofcomCertChanged)det.push('商务证书变更');
  if(d.ndrcMajorChanged)det.push('发改重大变更');
  if(d.deFactoControl)det.push('实质控制穿透');
  if(d.alreadyInvestedWithoutReg)det.push('已先出资未登记');
  if(inp.transactionType==='change_or_termination')det.push('子类：'+optTxt('changeSubType',d.changeSubType));
  return [
    ['投资主体',optTxt('investorType',inp.investorType)],
    ['交易形态',optTxt('transactionType',inp.transactionType)],
    ['中方投资额',optTxt('amountTier',inp.amountTier)+(inp.amountUsdWan!==null?'（'+inp.amountUsdWan+' 万美元）':'')],
    ['行业类别',optTxt('industryCategory',inp.industryCategory)+indLabels(inp.sensitiveIndustryTags)],
    ['投资目的地',optTxt('destinationType',inp.destinationType)+(inp.destinationType==='sensitive'&&inp.sensitiveDestReason!=='none'?'（'+optTxt('sensitiveDestReason',inp.sensitiveDestReason)+'）':'')],
    ['资金方式',optTxt('fundingMode',inp.fundingMode)],
    ['安全管制',sec.length?sec.join('、'):'无'],
    ['存量细项',det.length?det.join('、'):'常规无特殊项']
  ];
}
function buildMarkdown(res){
  var v=res.overallVerdict||{},map=db(),stL={approval:'[核准]',required:'[必办]',verify:'[核实]',bypass:'[旁路]'},fc=function(a){return a&&a.length?a.map(function(x){return (stL[x.status]||'')+x.title+(x.deadline?'（'+x.deadline+'）':'')}).join('；'):'—'};
  var o=['# 中国对外投资（ODI）全维度合规初筛底稿','','> **规则基准**：'+(res.meta&&res.meta.ruleBaseline||'2026.12'),'','## 一、七维输入条件','','| 维度 | 条件 |','| :--- | :--- |'];
  sumInput(res.normalizedInput||{}).forEach(function(p){o.push('| '+p[0]+' | '+mdC(p[1])+' |')});
  o.push('','## 二、总体定性','','- **核心定性**：'+(v.headline||''),'- **路径摘要**：'+(v.summary||''),'','## 三、五阶段路线图','','| 阶段 | 状态 | 核心结论 |','| :--- | :--- | :--- |');
  (res.roadmapSteps||[]).forEach(function(st){o.push('| '+st.order+'. '+st.title+' | '+mdC(st.badge)+' | '+mdC(st.shortText)+' |')});
  o.push('','## 四、三部门及延伸边界义务矩阵','','| 部门 | 事前核准 | 事前备案/报告 | 事后偶发 | 年度/周期 | 管辖机关与时限 |','| :--- | :--- | :--- | :--- | :--- | :--- |');
  (res.matrix||[]).filter(function(x){return x.visible}).forEach(function(x){
    var c=x.columns||{},a=x.authority||{};
    o.push('| '+mdC(x.deptName+'('+x.ruleLabel+')')+' | '+mdC(fc(c.preApproval))+' | '+mdC(fc(c.preFilingOrReport))+' | '+mdC(fc(c.postEvent))+' | '+mdC(fc(c.annualRoutine))+' | '+mdC((a.name||'')+'；'+(a.timeline||''))+' |');
  });
  o.push('','## 五、2026.12 新规预警与合规红线','');
  var ws=res.warnings||[];
  if(!ws.length)o.push('- 当前未触发专项预警。');
  else ws.forEach(function(w){o.push('- **['+w.tag+'] '+w.title+'**：'+w.message)});
  o.push('','## 六、引用现行法条清单','');
  (res.citedStatutes||[]).forEach(function(id){var s=map[id];o.push(s?'- **'+s.shortLabel+'**（'+s.lawTitle+' '+s.docNumber+' '+s.article+'）：'+s.originalText:'- '+id)});
  o.push('','---','','> **免责提示**：仅依截至 2026.12 中国境内公开现行法规自动初筛生成，不构成正式法律意见，不涵盖境外东道国法律及监管窗口非公开实操承诺。');
  return o.join('\n');
}
function copyMd(){
  var res=getRes&&getRes();if(!res)return;
  var txt=buildMarkdown(res),fb=function(){
    var ta=document.createElement('textarea');ta.value=txt;ta.readOnly=true;
    ta.style.cssText='position:fixed;left:-9999px;opacity:0';document.body.appendChild(ta);ta.select();
    var ok=false;try{ok=document.execCommand('copy')}catch(e){}
    document.body.removeChild(ta);toast(ok?'已复制 Markdown 底稿到剪贴板':'复制受限，请改用打印 A4 底稿');
  };
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(function(){toast('已复制 Markdown 底稿到剪贴板')},fb);
  else fb();
}
function ensurePrint(id,parent,beforeEl){
  var el=$(id);
  if(!el&&parent){el=document.createElement('section');el.id=id;el.className='panel print-only';parent.insertBefore(el,beforeEl||null)}
  return el;
}
function setResult(res){
  var main=document.querySelector('.main-layout');if(!main||!res)return;
  var sEl=ensurePrint('print-input-summary',main,$('verdict-banner'));
  if(sEl)sEl.innerHTML='<h2 class="panel-title">核查条件摘要</h2><div class="print-summary-grid">'+sumInput(res.normalizedInput||{}).map(function(p){return '<div><strong>'+esc(p[0])+'：</strong>'+esc(p[1])+'</div>'}).join('')+'</div>';
  var cEl=ensurePrint('print-statutes-list',main,$('export-bar'));
  if(cEl){
    var map=db();
    cEl.innerHTML='<h2 class="panel-title">引用现行法条（'+(res.citedStatutes||[]).length+' 条）</h2><ul class="print-citations">'+(res.citedStatutes||[]).map(function(id){var s=map[id];return s?'<li><strong>'+esc(s.shortLabel)+'</strong>（'+esc(s.docNumber)+' '+esc(s.article)+'）：'+esc(s.originalText)+'</li>':'<li>'+esc(id)+'</li>'}).join('')+'</ul>';
  }
}
function on(id,ev,fn){var el=$(id);if(el)el.addEventListener(ev,fn)}
function init(opts){
  getRes=opts&&typeof opts.getResult==='function'?opts.getResult:null;
  if(bound)return;
  on('copy-md-btn','click',copyMd);
  on('print-report-btn','click',function(){window.print()});
  on('open-all-statutes-btn','click',openAll);
  on('drawer-close-btn','click',closeDrawer);
  on('drawer-backdrop','click',closeDrawer);
  on('drawer-dept-filter','change',function(){renderDrawer(null)});
  on('drawer-search-input','input',function(){renderDrawer(null)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeDrawer()});
  bound=true;
}
r.ODIDrawerExport={init:init,setResult:setResult,openStatute:openStatute,openAll:openAll,closeDrawer:closeDrawer,buildMarkdown:buildMarkdown};
})(typeof window!=='undefined'?window:this);
