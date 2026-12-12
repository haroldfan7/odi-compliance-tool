(function(r){
'use strict';
var timer=null,lastCb=null;
var VERDICT_LABEL={approval:'核准 / 红线拦截',filing_or_report:'备案 / 报告路径',review_needed:'需核实 / 先补救',routine_only:'仅存量定期义务'};
var STATUS_LABEL={approval:'核准',required:'必办',verify:'核实',bypass:'旁路'};
var SVG_THEME={
  approval:{fill:'#FDF5F4',stroke:'#9A342B',sw:2,dash:'',badgeBg:'#9A342B',badgeInk:'#FFF',ink:'#252525',sub:'#5C231E'},
  required:{fill:'#F3F7F5',stroke:'#345D52',sw:1.6,dash:'',badgeBg:'#345D52',badgeInk:'#FFF',ink:'#252525',sub:'#2D4A42'},
  verify:{fill:'#FCF8F1',stroke:'#8A5A19',sw:1.6,dash:'5,3',badgeBg:'#8A5A19',badgeInk:'#FFF',ink:'#252525',sub:'#6E4815'},
  bypass:{fill:'#F7F7F5',stroke:'#C9C9C4',sw:1.2,dash:'3,3',badgeBg:'#E5E5E0',badgeInk:'#666666',ink:'#666666',sub:'#888888'}
};
var SEV_RANK={critical:3,warning:2,info:1};

function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
function statuteLabel(id){
  var db=r.ODI_STATUTES;
  return (db&&db[id]&&db[id].shortLabel)?db[id].shortLabel:id;
}
function renderPills(ids){
  if(!Array.isArray(ids)||!ids.length)return '';
  var out='<div class="pill-row">';
  for(var i=0;i<ids.length;i+=1){
    var id=ids[i];
    out+='<button type="button" class="statute-pill" data-statute-id="'+esc(id)+'" title="查看法条原文">§ '+esc(statuteLabel(id))+'</button>';
  }
  return out+'</div>';
}
function wrapSvgText(str,maxChars,maxLines){
  var s=String(str||''),lines=[],cur='',w=0;
  for(var i=0;i<s.length;i+=1){
    var ch=s.charAt(i),cw=/[\u0000-\u00ff]/.test(ch)?0.56:1;
    if(w+cw>maxChars&&cur){
      lines.push(cur);
      if(lines.length>=maxLines){
        var last=lines[maxLines-1];
        lines[maxLines-1]=last.slice(0,Math.max(1,last.length-1))+'…';
        return lines;
      }
      cur=ch;w=cw;
    }else{cur+=ch;w+=cw}
  }
  if(cur)lines.push(cur);
  return lines;
}

function renderVerdict(res){
  var host=$('verdict-banner');
  if(!host)return;
  var v=res.overallVerdict||{};
  var lvl=v.level||'review_needed';
  host.className='verdict-banner level-'+lvl;
  host.innerHTML=
    '<div class="verdict-top">'+
      '<span class="verdict-chip status-'+(lvl==='approval'?'approval':lvl==='filing_or_report'?'required':lvl==='routine_only'?'bypass':'verify')+'">'+esc(VERDICT_LABEL[lvl]||'合规初筛')+'</span>'+
      '<strong class="verdict-headline">'+esc(v.headline||'')+'</strong>'+
      '<span class="verdict-stats">命中 '+((res.appliedRules||[]).length)+' 条规则 · 引用 '+((res.citedStatutes||[]).length)+' 条法条</span>'+
    '</div>'+
    '<p class="verdict-summary">'+esc(v.summary||'')+'</p>';
}

function renderRoadmap(res){
  var host=$('roadmap-svg-host');
  if(!host)return;
  var steps=res.roadmapSteps||[];
  var nw=188,nh=112,gap=22,padX=8,padY=10;
  var totalW=padX*2+steps.length*nw+Math.max(0,steps.length-1)*gap;
  var totalH=nh+padY*2;
  var svg='<svg class="roadmap-svg" viewBox="0 0 '+totalW+' '+totalH+'" role="img" aria-label="五阶段合规路线图">';
  svg+='<defs><marker id="odi-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="#9B9B96"/></marker></defs>';

  for(var i=0;i<steps.length;i+=1){
    var st=steps[i],x=padX+i*(nw+gap),y=padY;
    var t=SVG_THEME[st.status]||SVG_THEME.verify;
    if(i>0){
      var x1=x-gap+2,x2=x-4,cy=y+nh/2;
      svg+='<line x1="'+x1+'" y1="'+cy+'" x2="'+x2+'" y2="'+cy+'" stroke="#B8B8B3" stroke-width="1.4" marker-end="url(#odi-arrow)"/>';
    }
    var targets=Array.isArray(st.targetRowIds)?st.targetRowIds.join(','):'';
    var badgeText=String(st.badge||'');
    var bw=Math.min(82,Math.max(52,badgeText.length*11+14));
    var lines=wrapSvgText(st.shortText||'',12.5,3);
    svg+='<g class="roadmap-node" role="button" tabindex="0" data-step-id="'+esc(st.id)+'" data-target-rows="'+esc(targets)+'" aria-label="'+esc(st.order+'. '+st.title+'：'+badgeText+'，'+st.shortText)+'">';
    svg+='<rect x="'+x+'" y="'+y+'" width="'+nw+'" height="'+nh+'" rx="3" fill="'+t.fill+'" stroke="'+t.stroke+'" stroke-width="'+t.sw+'"'+(t.dash?' stroke-dasharray="'+t.dash+'"':'')+'/>';
    svg+='<text x="'+(x+10)+'" y="'+(y+22)+'" font-size="12" font-weight="600" fill="'+t.ink+'">'+esc(st.order+'. '+st.title)+'</text>';
    svg+='<rect x="'+(x+nw-bw-8)+'" y="'+(y+9)+'" width="'+bw+'" height="18" rx="2" fill="'+t.badgeBg+'"/>';
    svg+='<text x="'+(x+nw-bw/2-8)+'" y="'+(y+21.5)+'" text-anchor="middle" font-size="10.5" fill="'+t.badgeInk+'">'+esc(badgeText)+'</text>';
    svg+='<line x1="'+(x+10)+'" y1="'+(y+33)+'" x2="'+(x+nw-10)+'" y2="'+(y+33)+'" stroke="#E8E8E6" stroke-width="1"/>';
    for(var l=0;l<lines.length;l+=1){
      svg+='<text x="'+(x+10)+'" y="'+(y+52+l*18)+'" font-size="11.5" fill="'+t.sub+'">'+esc(lines[l])+'</text>';
    }
    svg+='</g>';
  }
  svg+='</svg>';
  host.innerHTML=svg;
}

function renderWarnings(res){
  var host=$('warnings-list');
  if(!host)return;
  var list=(res.warnings||[]).slice().sort(function(a,b){
    return (SEV_RANK[b.severity]||0)-(SEV_RANK[a.severity]||0);
  });
  if(!list.length){
    host.innerHTML='<p class="empty-note">当前组合未触发专项红线预警，请按下方三部门矩阵办理常规程序。</p>';
    return;
  }
  var html='';
  for(var i=0;i<list.length;i+=1){
    var w=list[i],sev=w.severity||'info';
    html+='<article class="warning-item severity-'+esc(sev)+'">'+
      '<div class="warning-head">'+
        '<span class="warning-tag status-'+(sev==='critical'?'approval':sev==='warning'?'verify':'required')+'">'+esc(w.tag||'提示')+'</span>'+
        '<strong class="warning-title">'+esc(w.title||'')+'</strong>'+
      '</div>'+
      '<p class="warning-msg">'+esc(w.message||'')+'</p>'+
      renderPills(w.statuteIds)+
    '</article>';
  }
  host.innerHTML=html;
}

function renderObligationCell(items){
  if(!Array.isArray(items)||!items.length)return '<span class="cell-empty">—</span>';
  var out='';
  for(var i=0;i<items.length;i+=1){
    var it=items[i],st=it.status||'verify';
    out+='<div class="ob-item">'+
      '<div class="ob-head">'+
        '<span class="ob-badge status-'+esc(st)+'">'+esc(STATUS_LABEL[st]||st)+'</span>'+
        '<strong class="ob-title">'+esc(it.title||'')+'</strong>'+
      '</div>'+
      '<p class="ob-detail">'+esc(it.detail||'')+'</p>'+
      (it.deadline?'<div class="ob-deadline">时限：'+esc(it.deadline)+'</div>':'')+
      renderPills(it.statuteIds)+
    '</div>';
  }
  return out;
}

function renderMatrix(res){
  var host=$('matrix-table-host');
  if(!host)return;
  var rows=(res.matrix||[]).filter(function(row){return row&&row.visible});
  var html='<table class="matrix-table"><thead><tr>'+
    '<th style="width:12%">监管部门</th>'+
    '<th style="width:16%">事前审批 / 核准</th>'+
    '<th style="width:18%">事前备案 / 报告</th>'+
    '<th style="width:18%">事后偶发义务</th>'+
    '<th style="width:18%">年度 / 周期例行</th>'+
    '<th style="width:18%">管辖机关与时限</th>'+
  '</tr></thead><tbody>';
  for(var i=0;i<rows.length;i+=1){
    var row=rows[i],cols=row.columns||{},auth=row.authority||{};
    html+='<tr data-dept-id="'+esc(row.deptId)+'">'+
      '<td class="dept-cell" data-label="监管部门"><strong>'+esc(row.deptName)+'</strong><div class="dept-rule">'+esc(row.ruleLabel||'')+'</div></td>'+
      '<td data-label="事前审批 / 核准">'+renderObligationCell(cols.preApproval)+'</td>'+
      '<td data-label="事前备案 / 报告">'+renderObligationCell(cols.preFilingOrReport)+'</td>'+
      '<td data-label="事后偶发义务">'+renderObligationCell(cols.postEvent)+'</td>'+
      '<td data-label="年度 / 周期例行">'+renderObligationCell(cols.annualRoutine)+'</td>'+
      '<td class="auth-cell" data-label="管辖机关与时限"><div class="auth-name">'+esc(auth.name||'—')+'</div><div class="auth-time">'+esc(auth.timeline||'')+'</div></td>'+
    '</tr>';
  }
  html+='</tbody></table>';
  host.innerHTML=html;
}

function highlightRows(deptIds){
  var host=$('matrix-table-host');
  if(!host||!Array.isArray(deptIds)||!deptIds.length)return;
  var all=host.querySelectorAll('tbody tr');
  var first=null;
  all.forEach(function(tr){
    var hit=deptIds.indexOf(tr.getAttribute('data-dept-id'))!==-1;
    tr.classList.toggle('is-highlighted',hit);
    if(hit&&!first)first=tr;
  });
  if(first&&typeof first.scrollIntoView==='function'){
    first.scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  if(timer)clearTimeout(timer);
  timer=setTimeout(function(){
    host.querySelectorAll('tbody tr.is-highlighted').forEach(function(tr){tr.classList.remove('is-highlighted')});
    timer=null;
  },2400);
}

function bindEvents(){
  var road=$('roadmap-svg-host');
  if(road&&!road._odiBound){
    var trigger=function(el){
      var raw=el.getAttribute('data-target-rows')||'';
      var ids=raw?raw.split(',').filter(Boolean):[];
      if(ids.length)highlightRows(ids);
    };
    road.addEventListener('click',function(e){
      var node=e.target&&e.target.closest?e.target.closest('.roadmap-node'):null;
      if(node)trigger(node);
    });
    road.addEventListener('keydown',function(e){
      if(e.key!=='Enter'&&e.key!==' ')return;
      var node=e.target&&e.target.closest?e.target.closest('.roadmap-node'):null;
      if(node){e.preventDefault();trigger(node)}
    });
    road._odiBound=true;
  }
  if(!document._odiPillBound){
    document.addEventListener('click',function(e){
      var pill=e.target&&e.target.closest?e.target.closest('.statute-pill'):null;
      if(!pill)return;
      var id=pill.getAttribute('data-statute-id');
      if(id&&typeof lastCb==='function')lastCb(id);
    });
    document._odiPillBound=true;
  }
}

function render(res,opts){
  if(opts&&typeof opts.onStatuteClick==='function')lastCb=opts.onStatuteClick;
  bindEvents();
  renderVerdict(res);
  renderRoadmap(res);
  renderWarnings(res);
  renderMatrix(res);
}

r.ODIViews={render:render,highlightRows:highlightRows};
})(typeof window!=='undefined'?window:this);
