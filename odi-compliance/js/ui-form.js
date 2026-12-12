(function(r){
'use strict';
var cb=null,ok=false;
var SEL=['investorType','transactionType','amountTier','industryCategory','destinationType','sensitiveDestReason','fundingMode','changeSubType'];
var SEC=['nationalSecurity','techExportControl','importantData'];
var DET=['firstTierChanged','mofcomCertChanged','ndrcMajorChanged','deFactoControl','alreadyInvestedWithoutReg'];
var $=function(id){return document.getElementById(id)};
var F=function(k){return $('f-'+k)};
var presets=function(){var s=r.ODI_PRESETS;return Array.isArray(s)?s:(s&&s.PRESETS)||[]};
var indOpts=function(){return r.ODI_SENSITIVE_INDUSTRY_OPTIONS||(r.ODI_PRESETS&&r.ODI_PRESETS.SENSITIVE_INDUSTRY_OPTIONS)||[]};
var tagsHost=function(){return $('sensitive-industry-list')};

function syncHint(){
  var v=F('amountUsdWan').value.trim(),n=Number(v);
  $('amount-yi-hint').textContent=!v?'未填写具体金额，按分档估算':(Number.isFinite(n)&&n>=0?'折合 '+((n/10000).toFixed(6).replace(/\.?0+$/,'')||'0')+' 亿美元':'请输入非负数字（当前按右侧分档估算）');
}
function syncVis(){
  $('sensitive-industry-group').classList.toggle('is-hidden',F('industryCategory').value==='general');
  $('sensitive-dest-group').classList.toggle('is-hidden',F('destinationType').value!=='sensitive');
  $('change-subtype-group').classList.toggle('is-hidden',F('transactionType').value!=='change_or_termination');
}
function setPill(p,msg){
  $('preset-pills').querySelectorAll('.preset-pill').forEach(function(el){
    var on=Boolean(p&&el.dataset.presetId===p.id);
    el.classList.toggle('is-active',on);
    el.setAttribute('aria-pressed',on?'true':'false');
  });
  $('preset-desc').textContent=p?(p.description||''):msg;
}
function renderLists(){
  $('preset-pills').innerHTML=presets().map(function(p){
    return '<button type="button" class="preset-pill" data-preset-id="'+p.id+'" aria-pressed="false">'+p.label+'</button>';
  }).join('');
  var box=tagsHost();box.innerHTML='';
  indOpts().forEach(function(o){
    var l=document.createElement('label');
    if(o.note)l.title=o.note;
    l.innerHTML='<input type="checkbox" value="'+o.value+'"><span>'+o.label+'</span>';
    box.appendChild(l);
  });
}
function getInput(){
  var v=F('amountUsdWan').value.trim(),n=v===''?null:Number(v),tx=F('transactionType').value,tags=[],sec={},det={};
  if(F('industryCategory').value!=='general')tagsHost().querySelectorAll('input:checked').forEach(function(el){tags.push(el.value)});
  SEC.forEach(function(k){sec[k]=F(k).checked});
  DET.forEach(function(k){det[k]=F(k).checked});
  det.changeSubType=tx==='change_or_termination'?F('changeSubType').value:'none';
  return{
    investorType:F('investorType').value,transactionType:tx,amountTier:F('amountTier').value,
    amountUsdWan:(n!==null&&Number.isFinite(n)&&n>=0)?n:null,
    industryCategory:F('industryCategory').value,sensitiveIndustryTags:tags,securityFlags:sec,
    destinationType:F('destinationType').value,
    sensitiveDestReason:F('destinationType').value==='sensitive'?F('sensitiveDestReason').value:'none',
    fundingMode:F('fundingMode').value,details:det
  };
}
function setInput(inp){
  var m=r.ODIRuleEngine.normalizeInput(inp),dt=m.details,tx=m.transactionType;
  SEL.forEach(function(k){F(k).value=k==='changeSubType'?dt.changeSubType:m[k]});
  F('amountUsdWan').value=m.amountUsdWan===null?'':String(m.amountUsdWan);
  tagsHost().querySelectorAll('input').forEach(function(el){el.checked=m.sensitiveIndustryTags.indexOf(el.value)!==-1});
  SEC.forEach(function(k){F(k).checked=m.securityFlags[k]});
  DET.forEach(function(k){F(k).checked=dt[k]});
  $('details-accordion').open=Boolean(tx==='internal_restructure'||tx==='offshore_reinvestment'||tx==='change_or_termination'||dt.mofcomCertChanged||dt.ndrcMajorChanged||dt.alreadyInvestedWithoutReg||dt.deFactoControl||dt.changeSubType!=='none');
  syncVis();syncHint();
}
function emit(){if(typeof cb==='function')cb(getInput())}
function onMutate(e){
  var t=e.target,a=F('amountUsdWan'),tr=F('amountTier');
  if(!t)return;
  if(t===a){
    var raw=a.value.trim(),v=Number(raw);
    if(raw!==''&&Number.isFinite(v)&&v>=0)tr.value=v===0?'zero':(v<30000?'under_300m':(tr.value==='mega'?'mega':'gte_300m'));
    syncHint();
  }else if(t===tr){
    var tier=tr.value,s=a.value.trim(),n=Number(s);
    if(s!==''&&(!Number.isFinite(n)||n<0||(tier==='zero'&&n!==0)||(tier==='under_300m'&&(n===0||n>=30000))||((tier==='gte_300m'||tier==='mega')&&n<30000)))a.value='';
    syncHint();
  }else if(t===F('industryCategory')){
    if(t.value==='general')tagsHost().querySelectorAll('input').forEach(function(el){el.checked=false});
    syncVis();
  }else if(t===F('destinationType')){
    if(t.value!=='sensitive')F('sensitiveDestReason').value='none';
    syncVis();
  }else if(t===F('transactionType')){
    var tx=t.value;
    if(tx==='internal_restructure'||tx==='offshore_reinvestment'||tx==='change_or_termination')$('details-accordion').open=true;
    F('changeSubType').value=tx==='change_or_termination'?(F('changeSubType').value==='none'?'change':F('changeSubType').value):'none';
    syncVis();
  }
  setPill(null,'已自定义调整参数（当前结果实时重算）');emit();
}
function applyPreset(id){
  var p=presets().filter(function(x){return x.id===id})[0];
  if(!p)return false;
  setInput(p.input);setPill(p);emit();return true;
}
function reset(){
  setInput(r.ODIRuleEngine.DEFAULT_INPUT);$('details-accordion').open=false;
  setPill(null,'已重置为默认基准条件，可点击上方预设或按需调整');emit();
}
function init(opts){
  cb=opts&&typeof opts.onChange==='function'?opts.onChange:null;
  if(ok)return;
  renderLists();
  $('preset-pills').addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.preset-pill');if(b)applyPreset(b.dataset.presetId)});
  $('reset-form-btn').addEventListener('click',reset);
  $('odi-form').addEventListener('submit',function(e){e.preventDefault()});
  $('odi-form').addEventListener('input',function(e){if(e.target===F('amountUsdWan'))onMutate(e)});
  $('odi-form').addEventListener('change',function(e){if(e.target!==F('amountUsdWan'))onMutate(e)});
  setInput(r.ODIRuleEngine.DEFAULT_INPUT);ok=true;
}
r.ODIForm={init:init,getInput:getInput,setInput:setInput,applyPreset:applyPreset,reset:reset};
})(typeof window!=='undefined'?window:this);
