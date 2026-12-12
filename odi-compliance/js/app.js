(function(r){
'use strict';
var currentResult=null;

function openStatute(statuteId){
  if(r.ODIDrawerExport&&typeof r.ODIDrawerExport.openStatute==='function'){
    r.ODIDrawerExport.openStatute(statuteId);
  }
}

function evaluateAndRender(input){
  if(!r.ODIRuleEngine||!r.ODIViews)return null;
  currentResult=r.ODIRuleEngine.evaluate(input);
  r.ODIViews.render(currentResult,{onStatuteClick:openStatute});
  if(r.ODIDrawerExport&&typeof r.ODIDrawerExport.setResult==='function'){
    r.ODIDrawerExport.setResult(currentResult);
  }
  return currentResult;
}

function getCurrentResult(){return currentResult}

function boot(){
  if(typeof location!=='undefined'&&location.protocol==='file:'){
    var bk=document.getElementById('back-hub-link');if(bk)bk.style.display='none';
  }
  if(!r.ODIForm||!r.ODIRuleEngine||!r.ODIViews)return;
  if(r.ODIDrawerExport&&typeof r.ODIDrawerExport.init==='function'){
    r.ODIDrawerExport.init({getResult:getCurrentResult});
  }
  r.ODIForm.init({onChange:evaluateAndRender});
  if(!r.ODIForm.applyPreset('preset_1')){
    evaluateAndRender(r.ODIForm.getInput());
  }
}

r.ODIApp={boot:boot,getCurrentResult:getCurrentResult,evaluateAndRender:evaluateAndRender};

if(typeof document!=='undefined'){
  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',boot);
  }else{
    boot();
  }
}
})(typeof window!=='undefined'?window:this);
