/* ── Chart helpers ────────────────────────────────────────── */
function destroyChart(key){if(CH[key]){CH[key].destroy();delete CH[key];}}
const baseOpts=(extra={})=>({responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},...extra.plugins},...extra});

function renderBarChart(mk,exps){
  const{from,to}=mkRange(mk),dates=[];
  for(const c=new Date(from+'T00:00:00'),end=new Date(to+'T00:00:00');c<=end;c.setDate(c.getDate()+1))dates.push(dateToStr(c));
  const idx={};dates.forEach((d,i)=>idx[d]=i);
  const data=Array(dates.length).fill(0);
  exps.forEach(e=>{if(idx[e.date]!==undefined)data[idx[e.date]]+=shareAmount(e);});
  document.getElementById('bar-label').textContent=mkLabel(mk);
  destroyChart('bar');
  CH.bar=new Chart(document.getElementById('chart-bar').getContext('2d'),{
    type:'bar',
    data:{labels:dates.map(d=>String(Number(d.slice(8,10)))),datasets:[{data,backgroundColor:'#e7e5e4',borderRadius:3,hoverBackgroundColor:'#a8a29e'}]},
    options:{...baseOpts({plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+fmt(c.raw)}}}}),
      scales:{x:{grid:{display:false},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',maxTicksLimit:10}},
        y:{grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:v=>v>=1000?`₹${(v/1000).toFixed(0)}k`:`₹${v}`}}}}
  });
}

function renderBarChartFY(fy,exps){
  const fyStartYear=Number(fy);
  const data=Array(12).fill(0);
  exps.forEach(e=>{
    const em=Number(mkOf(e.date).slice(5,7)); // budget month, so bars match the month view
    const idx=em>=4?em-4:em+8;
    data[idx]+=shareAmount(e);
  });
  document.getElementById('bar-label').textContent=fyLabel(fy);
  const labels=['Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar'];
  destroyChart('bar');
  CH.bar=new Chart(document.getElementById('chart-bar').getContext('2d'),{
    type:'bar',
    data:{labels,datasets:[{data,backgroundColor:'#e7e5e4',borderRadius:3,hoverBackgroundColor:'#a8a29e'}]},
    options:{...baseOpts({plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+fmt(c.raw)}}}}),
      scales:{x:{grid:{display:false},ticks:{font:{family:'DM Mono',size:10},color:'#78716c'}},
        y:{grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:v=>v>=1000?`₹${(v/1000).toFixed(0)}k`:`₹${v}`}}}}
  });
}

function buildDonut(key,canvasId,legId,labels,data,bgs,fgs,emptyMsg,onPick){
  const empty=!labels.length;
  const leg=document.getElementById(legId);
  leg.innerHTML=empty?`<span style="font-size:.78rem;color:var(--text-muted)">${emptyMsg}</span>`:
    (()=>{const tot=data.reduce((a,b)=>a+b,0);return labels.map((l,i)=>`<div class="${onPick?'an-pick':''}" data-i="${i}" ${onPick?`role="button" tabindex="0" title="See payments: ${esc(l)}"`:''} style="display:flex;align-items:center;gap:5px;margin-bottom:2px"><span style="width:8px;height:8px;border-radius:2px;background:${fgs[i]};flex-shrink:0"></span><span style="font-size:.78rem;color:#57534e;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l)}</span><span class="num" style="font-size:.72rem;color:var(--text-muted)">${tot>0?((data[i]/tot)*100).toFixed(0):0}%</span></div>`).join('');})();
  destroyChart(key);
  CH[key]=new Chart(document.getElementById(canvasId).getContext('2d'),{
    type:'doughnut',
    data:{labels,datasets:[{data:empty?[1]:data,backgroundColor:empty?['#f4f3f0']:bgs,borderColor:empty?['#e7e5e4']:fgs,borderWidth:2,hoverOffset:4}]},
    options:anClickable({cutout:'67%',plugins:{legend:{display:false},tooltip:{enabled:!empty,callbacks:{label:c=>' '+fmt(c.raw)}}},responsive:true,maintainAspectRatio:true},empty?null:onPick)
  });
  if(onPick&&!empty)anBindPickList(leg,i=>onPick(i,0));
}

function renderQuickCharts(){
  const exps=curViewATxns().filter(isSpend);
  if(viewMode==='fy')renderBarChartFY(viewFY,exps);else renderBarChart(viewMK,exps);
  const et={};exps.forEach(e=>{et[e.category]=(et[e.category]||0)+shareAmount(e);});
  const el=Object.keys(et),ed=el.map(l=>et[l]);
  buildDonut('qDonut','chart-donut','donut-leg',el,ed,
    el.map((_,i)=>{const idx=state.categories.expense.indexOf(_);return cpal(idx>=0?idx:i).bg;}),
    el.map((_,i)=>{const idx=state.categories.expense.indexOf(_);return cpal(idx>=0?idx:i).fg;}),'No expenses');
  const bkT=exps.filter(e=>e.acType==='bank').reduce((s,e)=>s+shareAmount(e),0);
  const caT=exps.filter(e=>e.acType==='cash').reduce((s,e)=>s+shareAmount(e),0);
  const ccT=exps.filter(e=>e.acType==='cc').reduce((s,e)=>s+shareAmount(e),0);
  const shT=exps.filter(e=>e.acType==='shared').reduce((s,e)=>s+shareAmount(e),0);
  const me=[['Bank',bkT,'#dbeafe','#3b82f6'],['Cash',caT,'#dcfce7','#22c55e'],['Credit Card',ccT,'#fef3c7','#f59e0b'],['Roommate Split',shT,'#ede9fe','#7c3aed']].filter(e=>e[1]>0);
  const ml=document.getElementById('mode-leg');
  if(!me.length){ml.innerHTML='<span style="font-size:.78rem;color:var(--text-muted)">No data</span>';}
  else{const tot=me.reduce((s,e)=>s+e[1],0);ml.innerHTML=me.map(([l,v,,fg])=>`<div style="display:flex;align-items:center;gap:5px"><span style="width:8px;height:8px;border-radius:2px;background:${fg};flex-shrink:0"></span><span style="font-size:.78rem;color:#57534e;flex:1">${l}</span><span class="num" style="font-size:.72rem;color:var(--text-muted)">${((v/tot)*100).toFixed(0)}%</span></div>`).join('');}
  destroyChart('qMode');
  CH.qMode=new Chart(document.getElementById('chart-mode').getContext('2d'),{
    type:'doughnut',
    data:{labels:me.map(e=>e[0]),datasets:[{data:me.length?me.map(e=>e[1]):[1],backgroundColor:me.length?me.map(e=>e[2]):['#f4f3f0'],borderColor:me.length?me.map(e=>e[3]):['#e7e5e4'],borderWidth:2,hoverOffset:4}]},
    options:{cutout:'67%',plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+fmt(c.raw)}}},responsive:true,maintainAspectRatio:true}
  });
}

/* ── Analytics Date Range ─────────────────────────────────── */
function getRangeDates(){
  const mk=curMK(),cur=mkRange(mk);
  let from,to;
  switch(anRange.mode){
    case'this_month':({from,to}=cur);break;
    case'last_month':({from,to}=mkRange(shiftMK(mk,-1)));break;
    case'3_months':from=mkRange(shiftMK(mk,-2)).from;to=cur.to;break;
    case'6_months':from=mkRange(shiftMK(mk,-5)).from;to=cur.to;break;
    case'this_year':({from,to}=yearRange(mk.slice(0,4)));break;
    case'this_fy':({from,to}=fyRange(curFY()));break;
    case'custom':from=anRange.from||cur.from;to=anRange.to||cur.to;break;
    default:({from,to}=cur);
  }
  return{from,to};
}

function setRange(mode){
  anRange.mode=mode;
  ['this','last','3m','6m','yr','fy','custom'].forEach(k=>document.getElementById('rng-'+k)?.classList.remove('active'));
  const map={this_month:'rng-this',last_month:'rng-last','3_months':'rng-3m','6_months':'rng-6m',this_year:'rng-yr',this_fy:'rng-fy',custom:'rng-custom'};
  document.getElementById(map[mode])?.classList.add('active');
  const crow=document.getElementById('custom-range-row');
  if(mode==='custom'){crow.classList.remove('hidden');crow.style.display='flex';}
  else crow.classList.add('hidden');
  updateRangeDisplay();
  renderAnalytics();
}
function applyCustomRange(){
  anRange.from=document.getElementById('rng-from').value;
  anRange.to=document.getElementById('rng-to').value;
  if(anRange.from&&anRange.to)renderAnalytics();
}
function updateRangeDisplay(){
  const{from,to}=getRangeDates();
  const f=new Date(from+'T00:00:00'),t=new Date(to+'T00:00:00');
  document.getElementById('rng-display').textContent=
    f.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})+' — '+
    t.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
}

/* ── ANALYTICS RENDER ─────────────────────────────────────── */
function renderAnalytics(){
  aeReset(); // one calculation cache per render (js/analytics-engine.js)
  updateRangeDisplay();
  const{from,to}=getRangeDates();
  const allTxns=aTxnsInRange(from,to);
  const exps=allTxns.filter(isSpend); // spending only: settlements and "paid for others" left out
  const incs=allTxns.filter(t=>t.type==='income'&&!t.splitSettle);
  const others=allTxns.filter(isForOthers),othersAmt=others.reduce((s,t)=>s+realAmount(t),0);
  const totalSpent=exps.reduce((s,t)=>s+realAmount(t),0);
  const totalInc=incs.reduce((s,t)=>s+Number(t.amount),0);
  const surplus=totalInc-totalSpent;
  const trueSpent=exps.reduce((s,t)=>s+shareAmount(t),0);
  const frontedForOthers=exps.filter(t=>t.shared&&t.acType!=='shared').reduce((s,t)=>s+Math.max(0,(Number(t.amount)||0)-shareAmount(t)),0);
  const owedToOthers=exps.filter(t=>t.acType==='shared').reduce((s,t)=>s+shareAmount(t),0);

  renderStatTiles(totalSpent,totalInc,surplus,exps,incs,trueSpent,frontedForOthers,owedToOthers,others.length,othersAmt);
  renderAnalyticsOverview();
  renderAnalyticsSpending();
  renderAnalyticsAccounts();
  renderBvaChart(exps,from,to);
  renderAnExpDonut(exps);
  renderAnIncDonut(incs);
  renderCashflowChart(from,to,surplus);
  renderHistChart();
  renderTrendChart(exps,from,to);
  renderTopCategories(exps);
  renderNetWorthChart();
  renderSavingsRate();
  applyAnTab();
  if(anDrillSpec)renderAnDrill(); // keep an open payments panel in step with the range / new data
}

/* Days in the analytics range (Avg Daily Spend divides by this) */
const anRangeDays=()=>{const{from,to}=getRangeDates();return Math.max(1,Math.round((new Date(to)-new Date(from))/86400000)+1);};
function renderStatTiles(totalSpent,totalInc,surplus,exps,incs,trueSpent,frontedForOthers,owedToOthers,othersN,othersAmt){
  const avgDay=exps.length?totalSpent/anRangeDays():0;
  // Each tile opens the payments panel with the transactions its figure is made of (see anDrillData),
  // when there are any; the panel total equals the figure
  const nReal=exps.filter(t=>realAmount(t)>0).length;
  const nShare=exps.filter(t=>shareAmount(t)>0).length;
  const nFront=exps.filter(t=>t.shared&&t.acType!=='shared'&&(Number(t.amount)||0)-shareAmount(t)>0).length;
  const nOwed=exps.filter(t=>t.acType==='shared').length;
  const pick=n=>kind=>n?{kind}:null; // no 'via': the panel title already names the tile
  const tiles=[
    {label:'Actual Bank Spend',val:fmt(totalSpent),color:'#ef4444',sub:`${nReal} transactions · real money out`,pick:pick(nReal)('spend')},
    {label:'Total Income',val:fmt(totalInc),color:'#166534',sub:`${incs.length} transactions`,pick:pick(incs.length)('income')},
    {label:'Net Surplus',val:fmt(surplus),color:surplus>=0?'#166534':'#ef4444',sub:surplus>=0?'Savings':'Deficit',pick:pick(nReal+incs.length)('surplus')},
    {label:'Avg Daily Spend',val:fmt(avgDay),color:'#57534e',sub:'Over the period',pick:pick(nReal)('avgDay')},
    {label:'True Personal Spend',val:fmt(trueSpent),color:'#7c3aed',sub:'Your share, incl. owed to roommates',pick:pick(nShare)('share')},
    {label:'Fronted for Roommates',val:fmt(frontedForOthers),color:'#1d4ed8',sub:'Paid by you, not yet settled',pick:pick(nFront)('fronted')},
    {label:'Owed via Splitwise',val:fmt(owedToOthers),color:'#d97706',sub:'Their spend — still your share',pick:pick(nOwed)('owed')},
  ];
  // Gifts, family tickets etc.: left out of every figure above. Shown only when the range has some; click to list them
  if(othersN)tiles.push({label:'Paid for Others',val:fmt(othersAmt),color:'#c2410c',sub:`${othersN} payment${othersN===1?'':'s'} · not counted above`,
    pick:{kind:'others'}});
  const wrap=document.getElementById('an-stat-tiles');
  const go='<svg class="tile-go" width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M8 7h9v9"/></svg>';
  wrap.innerHTML=tiles.map(({label,val,color,sub,pick},i)=>`
    <div class="stat-tile${pick?' an-pick':''}"${pick?` data-i="${i}" role="button" tabindex="0" title="Show the payments behind this figure" aria-label="${label}: ${val}. Show the payments"`:''}>
      ${pick?go:''}<div class="slabel">${label}</div>
      <div class="val" style="color:${color}">${val}</div>
      <div class="delta" style="color:var(--text-muted)">${sub}</div>
    </div>`).join('');
  anBindPickList(wrap,i=>openAnDrill(tiles[i].pick));
}

function renderBvaChart(exps,from,to){
  const budCats=state.categories.expense.filter(cat=>state.categoryBudgets[cat]>0);
  const spentCats=new Set(exps.map(e=>e.category));
  const allCats=[...new Set([...budCats,...Array.from(spentCats)])];
  const wrap=document.getElementById('an-bva-wrap'),empty=document.getElementById('an-bva-empty');
  if(!allCats.length){destroyChart('bva');empty.classList.remove('hidden');wrap.style.height='80px';return;}
  empty.classList.add('hidden');
  wrap.style.height=Math.max(allCats.length*48+70,220)+'px';
  // Category budgets are per budget month; scale by how many budget months (cycles) the range covers,
  // so "This month" is exactly 1× even when months start mid-month
  const months=monthsInRange(from,to)||1;
  const budData=allCats.map(cat=>(state.categoryBudgets[cat]||0)*months);
  const actData=allCats.map(cat=>exps.filter(e=>e.category===cat).reduce((s,e)=>s+shareAmount(e),0));
  destroyChart('bva');
  CH.bva=new Chart(document.getElementById('an-bva').getContext('2d'),{
    type:'bar',
    data:{labels:allCats,datasets:[
      {label:'Budget',data:budData,backgroundColor:'#e7e5e4',borderRadius:4,barPercentage:.55,categoryPercentage:.75},
      {label:'Spent',data:actData,backgroundColor:actData.map((v,i)=>{const b=budData[i];if(!b)return'#a8a29e';if(v>=b)return'#fca5a5';if(v>=b*.8)return'#fcd34d';return'#86efac';}),borderRadius:4,barPercentage:.55,categoryPercentage:.75},
    ]},
    options:anClickable({indexAxis:'y',responsive:true,maintainAspectRatio:false,
      plugins:{legend:{display:true,position:'top',labels:{font:{family:'DM Sans',size:11},color:'#78716c',boxWidth:10,boxHeight:10}},
        tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${fmt(c.raw)}`}}},
      scales:{
        x:{grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:v=>v>=1000?`₹${(v/1000).toFixed(0)}k`:`₹${v}`}},
        y:{grid:{display:false},ticks:{font:{family:'DM Sans',size:11},color:'#57534e'}}
      }},i=>openAnDrill({kind:'expCat',cat:allCats[i],via:'Budget vs actual'}))
  });
}

function renderAnExpDonut(exps){
  const t={};exps.forEach(e=>{t[e.category]=(t[e.category]||0)+shareAmount(e);});
  const labels=Object.keys(t),data=labels.map(l=>t[l]);
  const bgs=labels.map((_,i)=>{const idx=state.categories.expense.indexOf(_);return cpal(idx>=0?idx:i).bg;});
  const fgs=labels.map((_,i)=>{const idx=state.categories.expense.indexOf(_);return cpal(idx>=0?idx:i).fg;});
  document.getElementById('an-exp-empty').classList.toggle('hidden',labels.length>0);
  buildDonut('anExpD','an-exp-donut','an-exp-leg',labels,data,bgs,fgs,'No expenses this period',i=>openAnDrill({kind:'expCat',cat:labels[i],via:'Expenses by category'}));
}

function renderAnIncDonut(incs){
  const t={};incs.forEach(e=>{t[e.category]=(t[e.category]||0)+Number(e.amount);});
  const labels=Object.keys(t),data=labels.map(l=>t[l]);
  const INC_PAL=[{bg:'#dcfce7',fg:'#166534'},{bg:'#d1fae5',fg:'#065f46'},{bg:'#a7f3d0',fg:'#064e3b'},{bg:'#6ee7b7',fg:'#065f46'},{bg:'#bbf7d0',fg:'#14532d'},{bg:'#4ade80',fg:'#14532d'}];
  const bgs=labels.map((_,i)=>INC_PAL[i%INC_PAL.length].bg);
  const fgs=labels.map((_,i)=>INC_PAL[i%INC_PAL.length].fg);
  document.getElementById('an-inc-empty').classList.toggle('hidden',labels.length>0);
  buildDonut('anIncD','an-inc-donut','an-inc-leg',labels,data,bgs,fgs,'No income this period',i=>openAnDrill({kind:'incCat',cat:labels[i],via:'Income by category'}));
}

function renderCashflowChart(from,to,surplus){
  const all=analyticsTxns(),byMK={};
  all.forEach(t=>{const k=mkOf(t.date);(byMK[k]=byMK[k]||[]).push(t);});
  const mkSet=new Set();
  all.filter(t=>t.date>=from&&t.date<=to).forEach(t=>mkSet.add(mkOf(t.date)));
  const months=Array.from(mkSet).sort();
  const incData=months.map(mk=>(byMK[mk]||[]).filter(t=>t.type==='income'&&!t.splitSettle).reduce((s,t)=>s+Number(t.amount),0));
  const expData=months.map(mk=>(byMK[mk]||[]).filter(isSpend).reduce((s,t)=>s+Number(t.amount),0));
  const empty=document.getElementById('an-cashflow-empty');
  const surEl=document.getElementById('cashflow-surplus');
  surEl.textContent=`Net: ${fmt(surplus)}`;surEl.style.color=surplus>=0?'#166534':'#ef4444';
  if(!months.length){empty.classList.remove('hidden');destroyChart('cashflow');return;}
  empty.classList.add('hidden');
  const shortLbl=mkShortLabel;
  destroyChart('cashflow');
  CH.cashflow=new Chart(document.getElementById('an-cashflow').getContext('2d'),{
    type:'bar',
    data:{labels:months.map(shortLbl),datasets:[
      {label:'Income',data:incData,backgroundColor:'rgba(34,197,94,.7)',borderColor:'#22c55e',borderWidth:1.5,borderRadius:4,barPercentage:.55,categoryPercentage:.7},
      {label:'Expenses',data:expData,backgroundColor:'rgba(239,68,68,.65)',borderColor:'#ef4444',borderWidth:1.5,borderRadius:4,barPercentage:.55,categoryPercentage:.7},
    ]},
    options:anClickable({responsive:true,maintainAspectRatio:false,
      plugins:{legend:{display:true,position:'top',labels:{font:{family:'DM Sans',size:11},color:'#78716c',boxWidth:10,boxHeight:10}},
        tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${fmt(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{font:{family:'DM Sans',size:10},color:'#a8a29e'}},
        y:{grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:v=>v>=1000?`₹${(v/1000).toFixed(0)}k`:`₹${v}`}}}},
      (i,d)=>openAnDrill({kind:'cashflow',mk:months[i],flow:d===0?'income':'expense',via:'Cash flow'}))
  });
}

function renderHistChart(){
  const all=analyticsTxns();
  const allMKs=new Set();
  all.filter(isSpend).forEach(t=>allMKs.add(mkOf(t.date)));
  const months=Array.from(allMKs).sort();
  const empty=document.getElementById('an-hist-empty');
  if(!months.length){empty.classList.remove('hidden');destroyChart('hist');return;}
  empty.classList.add('hidden');
  const showBank=document.getElementById('hf-bank').checked;
  const showCash=document.getElementById('hf-cash').checked;
  const showCC=document.getElementById('hf-cc').checked;
  const showShared=document.getElementById('hf-shared')?.checked;
  const mkExps=mk=>all.filter(t=>isSpend(t)&&mkOf(t.date)===mk);
  const shortLbl=mkShortLabel;
  const ds=[];
  if(showBank)ds.push({acType:'bank',label:'Bank/UPI',data:months.map(mk=>mkExps(mk).filter(e=>e.acType==='bank').reduce((s,t)=>s+shareAmount(t),0)),backgroundColor:'rgba(59,130,246,.75)',borderColor:'#3b82f6',borderWidth:2,borderRadius:4,stack:'s'});
  if(showCash)ds.push({acType:'cash',label:'Cash',data:months.map(mk=>mkExps(mk).filter(e=>e.acType==='cash').reduce((s,t)=>s+shareAmount(t),0)),backgroundColor:'rgba(34,197,94,.75)',borderColor:'#22c55e',borderWidth:2,borderRadius:4,stack:'s'});
  if(showCC)  ds.push({acType:'cc',label:'CC',data:months.map(mk=>mkExps(mk).filter(e=>e.acType==='cc').reduce((s,t)=>s+shareAmount(t),0)),backgroundColor:'rgba(245,158,11,.75)',borderColor:'#f59e0b',borderWidth:2,borderRadius:4,stack:'s'});
  if(showShared)ds.push({acType:'shared',label:'Roommate Split',data:months.map(mk=>mkExps(mk).filter(e=>e.acType==='shared').reduce((s,t)=>s+shareAmount(t),0)),backgroundColor:'rgba(124,58,237,.75)',borderColor:'#7c3aed',borderWidth:2,borderRadius:4,stack:'s'});
  destroyChart('hist');
  CH.hist=new Chart(document.getElementById('an-hist').getContext('2d'),{
    type:'bar',data:{labels:months.map(shortLbl),datasets:ds},
    options:anClickable({responsive:true,maintainAspectRatio:false,
      plugins:{legend:{display:true,position:'top',labels:{font:{family:'DM Sans',size:11},color:'#78716c',boxWidth:10,boxHeight:10}},
        tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${fmt(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{font:{family:'DM Sans',size:10},color:'#a8a29e'}},
        y:{grid:{color:'#f4f3f0'},stacked:true,ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:v=>v>=1000?`₹${(v/1000).toFixed(0)}k`:`₹${v}`}}}},
      (i,d)=>openAnDrill({kind:'hist',mk:months[i],acType:ds[d].acType,label:ds[d].label,via:'Spending history'}))
  });
}

function renderTrendChart(exps,from,to){
  const empty=document.getElementById('an-trend-empty');
  if(!exps.length){empty.classList.remove('hidden');destroyChart('trend');return;}
  empty.classList.add('hidden');
  const byDate={};
  exps.forEach(e=>{byDate[e.date]=(byDate[e.date]||0)+shareAmount(e);});
  const dates=[],data=[];
  const cur=new Date(from+'T00:00:00'),end=new Date(to+'T00:00:00');
  while(cur<=end){const k=dateToStr(cur);dates.push(k);data.push(byDate[k]||0);cur.setDate(cur.getDate()+1);}
  const avg=data.map((_,i)=>{const w=data.slice(Math.max(0,i-3),i+4);return w.reduce((a,b)=>a+b,0)/w.length;});
  const shortD=d=>{const[,,day]=d.split('-');return parseInt(day,10);};
  destroyChart('trend');
  CH.trend=new Chart(document.getElementById('an-trend').getContext('2d'),{
    type:'bar',
    data:{labels:dates.map(shortD),datasets:[
      {type:'bar',label:'Daily',data,backgroundColor:'#e7e5e4',borderRadius:2,barPercentage:.8,order:2},
      {type:'line',label:'7d Avg',data:avg,borderColor:'#1c1917',borderWidth:2,pointRadius:0,tension:.4,fill:false,order:1},
    ]},
    options:anClickable({responsive:true,maintainAspectRatio:false,
      plugins:{legend:{display:true,position:'top',labels:{font:{family:'DM Sans',size:10},color:'#78716c',boxWidth:10,boxHeight:8}},
        tooltip:{callbacks:{title:items=>items.length?fmtDMY(dates[items[0].dataIndex]):'',label:c=>`${c.dataset.label}: ${fmt(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',maxTicksLimit:12}},
        y:{grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:v=>v>=1000?`₹${(v/1000).toFixed(0)}k`:`₹${v}`}}}},
      i=>openAnDrill({kind:'day',date:dates[i],via:'Daily spending'}))
  });
}

function renderTopCategories(exps){
  const totals={};exps.forEach(e=>{totals[e.category]=(totals[e.category]||0)+shareAmount(e);});
  const sorted=Object.entries(totals).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const maxV=sorted[0]?.[1]||1;
  const wrap=document.getElementById('an-top-cats');
  if(!sorted.length){wrap.innerHTML='<div style="font-size:.82rem;color:var(--text-muted);text-align:center;padding:20px 0">No data</div>';return;}
  wrap.innerHTML=sorted.map(([cat,val],i)=>{
    const ci=state.categories.expense.indexOf(cat),col=cpal(ci>=0?ci:0);
    const pct=(val/maxV)*100;
    return`<div class="an-pick" data-i="${i}" role="button" tabindex="0" title="See payments: ${esc(cat)}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
        <div style="display:flex;align-items:center;gap:5px">
          <span style="width:7px;height:7px;border-radius:50%;background:${col.fg};flex-shrink:0;display:inline-block"></span>
          <span style="font-size:.82rem;color:#292524">${esc(cat)}</span>
        </div>
        <span class="num" style="font-size:.78rem;color:#57534e">${fmt(val)}</span>
      </div>
      <div class="pt"><div class="pf" style="width:${pct}%;background:${col.fg};opacity:.7"></div></div>
    </div>`;
  }).join('');
  anBindPickList(wrap,i=>openAnDrill({kind:'expCat',cat:sorted[i][0],via:'Top categories'}));
}

/* What the holdings were worth at the end of a past month, at cost: the money put into holdings that
   still exist, less the cost of the units sold by then. Older holdings without a buy entry count their
   own cost from their date. Past prices aren't stored, so past months can't use market prices. */
function holdingsCostAt(upto){
  const hs=new Map(state.investments.holdings.map(h=>[h.id,h])),withBuy=new Set();
  state.transactions.forEach(t=>{if(t.type==='invest'&&hs.has(t.holdingId))withBuy.add(t.holdingId);});
  let v=0;
  state.transactions.forEach(t=>{
    if(t.date>upto||!withBuy.has(t.holdingId))return;
    if(t.type==='invest')v+=Number(t.amount)||0;
    else if(t.type==='divest')v-=typeof t.costBasis==='number'?t.costBasis:(Number(t.units)||0)*(Number(hs.get(t.holdingId).buyPrice)||0);
  });
  state.investments.holdings.forEach(h=>{if(!withBuy.has(h.id)&&h.date&&h.date<=upto)v+=holdMetrics(h).invested;});
  return Math.max(0,v);
}
/* Net worth at the end of each month cycle (aeNetWorthAt): liquid cash + investments + Provident Fund
   − loans, the sidebar's Net Worth sum. The current month values holdings at today's prices, so its
   point equals the sidebar; earlier months at what was paid. "Breakdown" stacks the parts as bars. */
let nwMode=(()=>{try{return localStorage.getItem('ft-nw-mode')==='parts'?'parts':'total';}catch(e){return'total';}})();
function setNwMode(m){nwMode=m;try{localStorage.setItem('ft-nw-mode',m);}catch(e){}renderNetWorthChart();}
function renderNetWorthChart(){
  const cur=curMK();
  const allMKs=new Set([cur]);
  state.transactions.forEach(t=>allMKs.add(mkOf(t.date)));
  const months=Array.from(allMKs).sort();
  document.querySelectorAll('#nw-mode .tp').forEach(b=>{const on=b.dataset.m===nwMode;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  const empty=document.getElementById('an-nw-empty');
  if(months.length<1){empty.classList.remove('hidden');destroyChart('nw');return;}
  empty.classList.add('hidden');
  const parts=months.map(aeNetWorthAt);
  const nwData=parts.map(p=>p.total);
  const colors=nwData.map(v=>v>=0?'rgba(34,197,94,.7)':'rgba(239,68,68,.7)');
  const line={type:'line',label:'Net Worth',data:nwData,borderColor:'#1c1917',borderWidth:2,pointBackgroundColor:colors,pointRadius:4,tension:.3,order:-1,
    ...(nwMode==='total'?{fill:true,backgroundColor:'rgba(28,25,23,.05)'}:{})};
  const bar=(label,key,col,sign=1)=>({type:'bar',label,data:parts.map(p=>sign*p[key]),backgroundColor:col+'b3',borderColor:col,borderWidth:1,borderRadius:3,stack:'nw'});
  const sets=nwMode==='parts'?[line,bar('Liquid cash','liquid','#3b82f6'),bar('Investments','inv','#7c3aed'),bar('Provident Fund','epf','#b45309'),bar('Loans','loans','#ef4444',-1)]:[line];
  destroyChart('nw');
  CH.nw=new Chart(document.getElementById('an-networth').getContext('2d'),{
    type:'bar', // mixed: the net worth line over (in Breakdown) stacked bars of its parts
    data:{labels:months.map(mkShortLabel),datasets:sets},
    options:{responsive:true,maintainAspectRatio:false,animation:false,
      plugins:{legend:{display:nwMode==='parts',position:'bottom',labels:{boxWidth:10,boxHeight:10,font:{family:'DM Sans',size:10},color:'#78716c'}},
        tooltip:{filter:c=>c.datasetIndex===0,callbacks:{
        label:c=>`Net Worth: ${fmt(c.raw)}`,
        afterLabel:c=>{const p=parts[c.dataIndex];return[`Liquid cash: ${fmt(p.liquid)}`,`Investments: ${fmt(p.inv)}${p.market?'':' (at cost)'}`,...(p.epf?[`Provident Fund: ${fmt(p.epf)}`]:[]),...(p.loans?[`Loans: −${fmt(p.loans)}`]:[])];}}}},
      scales:{x:{stacked:true,grid:{display:false},ticks:{font:{family:'DM Sans',size:10},color:'#a8a29e'}},
        y:{stacked:nwMode==='parts',grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:anAxisINR}}}}
  });
}

/* Savings rate for the range, on the same definitions as "Where your income goes" (aeFlows):
   (kept as cash + invested) ÷ income, where spending is your share and EMIs are debt */
function renderSavingsRate(){
  const wrap=document.getElementById('an-savings-content');
  const{from,to}=getRangeDates(),f=aeFlows(from,to);
  const rate=f.savingsRate===null?0:f.savingsRate*100;
  const saved=f.kept+f.invested;
  const pct=Math.max(0,Math.min(rate,100));
  const color=rate>=30?'#166534':rate>=10?'#d97706':'#ef4444';
  const label=f.savingsRate===null?'No income':rate>=50?'Excellent':rate>=30?'Good':rate>=10?'Fair':'Low';
  wrap.innerHTML=`
    <div>
      <div style="font-size:2rem;font-weight:700;font-family:'DM Mono',monospace;color:${color};letter-spacing:-.03em">${f.savingsRate===null?'—':rate.toFixed(1)+'%'}</div>
      <div style="font-size:.78rem;color:var(--text-muted);margin-top:2px">Savings Rate · <span style="color:${color};font-weight:500">${label}</span></div>
    </div>
    <div class="pt" style="margin-top:4px"><div class="pf" style="width:${pct}%;background:${color};opacity:.7;transition:width .5s ease"></div></div>
    <div style="display:flex;justify-content:space-between;gap:8px;font-size:.72rem;color:var(--text-muted);margin-top:2px;flex-wrap:wrap">
      <span>Saved: ${fmt(Math.max(0,saved))} <span title="Kept as cash ${fmt(f.kept)} + invested ${fmt(f.invested)}">(kept + invested)</span></span>
      <span>Income: ${fmt(f.income)}</span>
    </div>
    <div style="background:#f4f3f0;border-radius:8px;padding:10px 12px;font-size:.78rem;color:#78716c;line-height:1.5">
      ${f.savingsRate===null?'Add income for this period to see your savings rate.':rate>=30?'Great discipline. Keep building your emergency fund.':rate>=10?'Decent savings. Try to cut one category to improve.':'Consider reviewing your largest expense categories.'}
    </div>`;
}


/* ── Payments panel: click a chart bar / slice / category to list the transactions behind it ──
   View only. Each spec rebuilds its list with the same rules (and amounts) as its chart, so the
   panel total equals the figure clicked, and it follows the date range and live data. */
let anDrillSpec=null;
/* Chart options + click-to-drill: pointer cursor over data, a hint in the tooltip, onPick(index, datasetIndex) */
function anClickable(opts,onPick){
  if(!onPick)return opts;
  const tip=opts.plugins.tooltip=opts.plugins.tooltip||{};
  tip.callbacks={...(tip.callbacks||{}),footer:()=>'Click to see payments'};
  tip.footerFont={family:'DM Sans',size:10,weight:'normal'};tip.footerColor='#d6d3d1';
  opts.onHover=(e,els)=>{const c=e.native&&e.native.target;if(c)c.style.cursor=els.length?'pointer':'default';};
  opts.onClick=(e,els)=>{if(els.length)onPick(els[0].index,els[0].datasetIndex);};
  return opts;
}
/* Clickable HTML rows (donut legends, top categories): .an-pick[data-i] by click or Enter/Space */
function anBindPickList(wrap,onPick){
  wrap.querySelectorAll('.an-pick').forEach(el=>{
    const go=()=>onPick(Number(el.dataset.i));
    el.onclick=go;
    el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}};
  });
}
const anRangeLabel=(from,to)=>from===to?fmtDMY(from):`${fmtDMY(from)} – ${fmtDMY(to)}`;
/* {title, sub, txns, amt, basis} for a spec, using each chart's own rules */
function anDrillData(sp){
  const{from,to}=getRangeDates();
  const exp=isSpend;
  const spends=()=>aTxnsInRange(from,to).filter(isSpend),incomes=()=>aTxnsInRange(from,to).filter(t=>t.type==='income'&&!t.splitSettle);
  const range=anRangeLabel(from,to),income=t=>Number(t.amount)||0;
  // The stat tiles: same filters and amounts as renderAnalytics / renderStatTiles
  if(sp.kind==='spend')return{title:'Actual bank spend',sub:range,amt:realAmount,basis:'real money out',
    txns:spends().filter(t=>realAmount(t)>0)};
  if(sp.kind==='avgDay'){
    const tx=spends().filter(t=>realAmount(t)>0),days=anRangeDays(),tot=tx.reduce((s,t)=>s+realAmount(t),0);
    return{title:'Average daily spend',sub:range,amt:realAmount,basis:`real money out · ${fmt(tot/days)} a day over ${days} day${days===1?'':'s'}`,txns:tx};
  }
  if(sp.kind==='income')return{title:'Total income',sub:range,amt:income,basis:'amount received',txns:incomes()};
  if(sp.kind==='surplus')return{title:'Net surplus',sub:range,amt:t=>t.type==='income'?income(t):-realAmount(t),basis:'income − real money out',
    txns:incomes().concat(spends().filter(t=>realAmount(t)>0))};
  if(sp.kind==='share')return{title:'True personal spend',sub:range,amt:shareAmount,basis:'your share',
    txns:spends().filter(t=>shareAmount(t)>0)};
  if(sp.kind==='fronted'){
    const fr=t=>Math.max(0,(Number(t.amount)||0)-shareAmount(t));
    return{title:'Fronted for roommates',sub:range,amt:fr,basis:'the bill minus your share',txns:spends().filter(t=>t.shared&&t.acType!=='shared'&&fr(t)>0)};
  }
  if(sp.kind==='owed')return{title:'Owed via Splitwise',sub:range,amt:shareAmount,basis:'your share of bills others paid',
    txns:spends().filter(t=>t.acType==='shared')};
  // Overview cards
  if(sp.kind==='accounts')return anAccountsDrill(sp.group);
  if(sp.kind==='alloc'){
    const f=sp.from||from,tt=sp.to||to,b=aeBucketTxns(f,tt,sp.bucket);
    const names={income:'Income',spend:'Personal spending',others:'Paid for others',debt:'EMIs',invested:'Invested'};
    const basis={income:'amount received',spend:'your share',others:'full amount paid',debt:'EMI paid',invested:'money into investments, less money taken out'};
    return{title:names[sp.bucket]||'Payments',sub:sp.mk?`${mkShortLabel(sp.mk)} · ${anRangeLabel(f,tt)}`:anRangeLabel(f,tt),amt:b.amt,basis:basis[sp.bucket]||'',txns:b.txns};
  }
  if(sp.kind==='cat'){ // a category's personal spending over a period (Category changes)
    const tx=aTxnsInRange(sp.from,sp.to).filter(t=>aeIsPersonal(t)&&t.category===sp.cat);
    return{title:sp.cat,sub:anRangeLabel(sp.from,sp.to),amt:shareAmount,basis:'your share',txns:tx};
  }
  if(sp.kind==='wday'){ // personal spending on one weekday over a period (Weekday vs weekend)
    const w=aeWeekday(sp.from,sp.to),n=w?w.count[sp.wd]:0;
    const tx=aTxnsInRange(sp.from,sp.to).filter(t=>aeIsPersonal(t)&&new Date(t.date+'T00:00:00').getDay()===sp.wd);
    const tot=tx.reduce((s,t)=>s+shareAmount(t),0),name=AN_WD_FULL[sp.wd];
    return{title:`${name}s`,sub:anRangeLabel(sp.from,sp.to),amt:shareAmount,basis:`your share · ${fmt(n?tot/n:0)} a ${name} over ${n} ${name}s`,txns:tx};
  }
  if(sp.kind==='budget'){ // what a budget counts so far this cycle (Budget burn rate)
    const tx=calcExps(sp.cat?[sp.cat]:null,sp.from,sp.to);
    return{title:sp.cat?`${sp.cat} budget`:'Budget spending',sub:anRangeLabel(sp.from,sp.to),amt:shareAmount,basis:'your share, as budgets count it',txns:tx};
  }
  if(sp.kind==='card'){ // charges on one card in a period
    const c=state.cards.find(x=>x.id===sp.cardId);
    const tx=state.transactions.filter(t=>t.type==='expense'&&t.acType==='cc'&&t.acId===sp.cardId&&t.date>=sp.from&&t.date<=sp.to);
    return{title:c?c.name:'Card',sub:anRangeLabel(sp.from,sp.to),amt:realAmount,basis:'charged to the card',txns:tx};
  }
  if(sp.kind==='cardpay'){ // every payment made to one card
    const c=state.cards.find(x=>x.id===sp.cardId);
    return{title:`Payments to ${c?c.name:'card'}`,sub:'All time',amt:t=>Number(t.amount)||0,basis:'paid to the card',txns:state.transactions.filter(t=>t.type==='transfer'&&t.toKey===`cc:${sp.cardId}`)};
  }
  if(sp.kind==='split'){ // open split bills in one age bucket (Roommate settlements)
    const r=aeRoommates(to),b=r.buckets[sp.bucket]||{ids:[],label:''};
    return{title:`Owed to you · ${b.label}`,sub:'Bills you paid that roommates haven\'t settled',amt:t=>r.outById[t.id]||0,basis:'still owed to you',
      txns:state.transactions.filter(t=>b.ids.includes(t.id))};
  }
  if(sp.kind==='essentials'){
    const r=aeRunway(),ms=r.ess.months,f=mkRange(ms[0]).from,tt=ms.length?mkRange(ms[ms.length-1]).to:to,b=aeBucketTxns(f,tt,'essentials');
    return{title:'Essentials',sub:anRangeLabel(f,tt),amt:b.amt,basis:`fixed + essential (your share) + EMIs · ${fmt(r.ess.avg)} a month over ${r.estimate?'this month so far, scaled':ms.length+' month'+(ms.length===1?'':'s')}`,txns:b.txns};
  }
  if(sp.kind==='others')return{title:'Paid for others',sub:anRangeLabel(from,to),amt:realAmount,basis:'full amount paid · not counted as your spending',
    txns:aTxnsInRange(from,to).filter(isForOthers)};
  if(sp.kind==='expCat')return{title:sp.cat,sub:anRangeLabel(from,to),amt:shareAmount,basis:'your share',
    txns:aTxnsInRange(from,to).filter(t=>exp(t)&&t.category===sp.cat)};
  if(sp.kind==='incCat')return{title:sp.cat+' income',sub:anRangeLabel(from,to),amt:t=>Number(t.amount)||0,basis:'amount received',
    txns:aTxnsInRange(from,to).filter(t=>t.type==='income'&&!t.splitSettle&&t.category===sp.cat)};
  if(sp.kind==='day')return{title:'Spending on '+fmtDMY(sp.date),sub:'',amt:shareAmount,basis:'your share',
    txns:aTxnsInRange(sp.date,sp.date).filter(exp)};
  const r=mkRange(sp.mk),mkLbl=`${mkShortLabel(sp.mk)} · ${anRangeLabel(r.from,r.to)}`;
  if(sp.kind==='cashflow'){
    const inc=sp.flow==='income';
    return{title:inc?'Income':'Expenses',sub:mkLbl,amt:t=>Number(t.amount)||0,basis:inc?'amount received':'full amount paid',
      txns:analyticsTxns().filter(t=>mkOf(t.date)===sp.mk&&(inc?t.type==='income'&&!t.splitSettle:isSpend(t)))};
  }
  if(sp.kind==='hist')return{title:sp.label+' spending',sub:mkLbl,amt:shareAmount,basis:'your share',
    txns:analyticsTxns().filter(t=>mkOf(t.date)===sp.mk&&exp(t)&&t.acType===sp.acType)};
  return{title:'',sub:'',amt:()=>0,basis:'',txns:[]};
}
function openAnDrill(spec){
  // Clicking the same bar / slice / row again closes the panel
  if(anDrillSpec&&JSON.stringify(anDrillSpec)===JSON.stringify(spec)){closeAnDrill();return;}
  const fresh=!anDrillSpec;
  anDrillSpec=spec;
  anDrillApplyWidth();
  renderAnDrill();
  const p=document.getElementById('an-drill');
  p.classList.remove('hidden');
  requestAnimationFrame(()=>p.classList.add('open'));
  if(fresh)document.getElementById('an-drill-close').focus({preventScroll:true});
}
function closeAnDrill(){
  if(!anDrillSpec)return false;
  anDrillSpec=null;
  const p=document.getElementById('an-drill');
  p.classList.remove('open');
  setTimeout(()=>{if(!anDrillSpec)p.classList.add('hidden');},200);
  return true;
}
function renderAnDrill(){
  if(!anDrillSpec)return;
  const d=anDrillData(anDrillSpec);
  if(d.rows)return renderAnDrillRows(d);
  const txns=d.txns.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||0)-(a.createdAt||0));
  const total=txns.reduce((s,t)=>s+d.amt(t),0);
  document.getElementById('an-drill-title').textContent=d.title;
  document.getElementById('an-drill-sub').textContent=[anDrillSpec.via,d.sub].filter(Boolean).join(' · ');
  document.getElementById('an-drill-total').innerHTML=`<span class="num">${fmt(total)}</span><span>${txns.length} payment${txns.length===1?'':'s'} · ${d.basis}</span>`;
  const list=document.getElementById('an-drill-list');
  list.innerHTML='';
  if(!txns.length){list.innerHTML='<div class="an-drill-empty">No payments here for this range</div>';return;}
  let day='',i=0;
  txns.forEach(t=>{
    if(t.date!==day){
      day=t.date;i=0;
      const dayTot=txns.filter(x=>x.date===day).reduce((s,x)=>s+d.amt(x),0);
      const h=document.createElement('div');h.className='an-drill-day';
      h.innerHTML=`<span>${fmtDMY(day)}</span><span class="num">${fmt(dayTot)}</span>`;
      list.appendChild(h);
    }
    const row=buildRow(t,false,false); // canDel=false: no edit / delete buttons
    if(i++%2)row.classList.add('alt');
    list.appendChild(row);
  });
}

/* Accounts behind a balance (liquid money, or a Net worth composition group): rows, not payments */
function anAccountsDrill(group){
  const b=computeBal(),row=(name,amount,sub)=>({name,amount,sub});
  if(group==='liquid'){
    const rows=state.banks.filter(x=>x.includeInNetWorth!==false).map(x=>row(x.name,b.bk[x.id]||0,'Bank account'))
      .concat([row('Cash',b.ca,'Cash')])
      .concat(state.cards.filter(c=>Math.abs(b.cd[c.id]||0)>0.004).map(c=>row(c.name,-(b.cd[c.id]||0),'Card dues (subtracted)')));
    return{title:'Liquid money',sub:'Banks counted in net worth + cash − card dues',rows,basis:'liquid money'};
  }
  const c=aeComposition(),g=c.assets.concat(c.liabilities).find(x=>x.key===group);
  if(!g)return{title:'Accounts',sub:'',rows:[],basis:''};
  const liab=c.liabilities.includes(g);
  return{title:g.label,sub:liab?'Owed today':'Held today'+(['MF','Stock','ETF'].includes(group)?' · at the latest price':''),rows:g.items.map(i=>row(i.name,i.amount,'')),basis:liab?'owed':'value'};
}
function renderAnDrillRows(d){
  const total=d.rows.reduce((s,r)=>s+r.amount,0);
  document.getElementById('an-drill-title').textContent=d.title;
  document.getElementById('an-drill-sub').textContent=d.sub||'';
  document.getElementById('an-drill-total').innerHTML=`<span class="num">${fmt(total)}</span><span>${d.rows.length} account${d.rows.length===1?'':'s'} · ${d.basis}</span>`;
  const list=document.getElementById('an-drill-list');
  list.innerHTML=d.rows.length?d.rows.slice().sort((a,b)=>b.amount-a.amount).map((r,i)=>`<div class="an-acc-row${i%2?' alt':''}">
    <div style="min-width:0"><div class="an-acc-name">${esc(r.name)}</div>${r.sub?`<div class="an-acc-sub">${esc(r.sub)}</div>`:''}</div>
    <span class="num" style="color:${r.amount<0?'#ef4444':'inherit'}">${r.amount<0?'−':''}${fmt(Math.abs(r.amount))}</span></div>`).join(''):'<div class="an-drill-empty">No accounts here</div>';
}

/* Resizable width: drag the left edge (or arrow keys on it), double-click to reset; kept per device */
const AN_DRILL_W_KEY='ft-an-drill-w',AN_DRILL_W_DEF=400,AN_DRILL_W_MIN=300;
const anDrillMaxW=()=>Math.max(AN_DRILL_W_MIN,Math.min(1000,window.innerWidth-80));
function anDrillApplyWidth(w){
  if(w===undefined){w=Number(localStorage.getItem(AN_DRILL_W_KEY))||AN_DRILL_W_DEF;}
  w=Math.round(Math.max(AN_DRILL_W_MIN,Math.min(anDrillMaxW(),w)));
  document.getElementById('an-drill').style.setProperty('--an-drill-w',w+'px');
  const r=document.getElementById('an-drill-resizer');
  if(r){r.setAttribute('aria-valuenow',w);r.setAttribute('aria-valuemin',AN_DRILL_W_MIN);r.setAttribute('aria-valuemax',anDrillMaxW());}
  return w;
}
function anDrillSaveWidth(w){try{localStorage.setItem(AN_DRILL_W_KEY,String(w));}catch(e){}}
(function(){
  const r=document.getElementById('an-drill-resizer');if(!r)return;
  let dragging=false;
  r.addEventListener('pointerdown',e=>{
    dragging=true;r.setPointerCapture(e.pointerId);
    document.body.classList.add('an-drill-resizing');e.preventDefault();
  });
  r.addEventListener('pointermove',e=>{if(dragging)anDrillApplyWidth(window.innerWidth-e.clientX);});
  const end=e=>{
    if(!dragging)return;dragging=false;
    document.body.classList.remove('an-drill-resizing');
    anDrillSaveWidth(anDrillApplyWidth(window.innerWidth-e.clientX));
  };
  r.addEventListener('pointerup',end);r.addEventListener('pointercancel',end);
  r.addEventListener('dblclick',()=>{anDrillSaveWidth(anDrillApplyWidth(AN_DRILL_W_DEF));});
  r.addEventListener('keydown',e=>{
    const cur=Number(r.getAttribute('aria-valuenow'))||AN_DRILL_W_DEF,step=e.shiftKey?80:20;
    const w=e.key==='ArrowLeft'?cur+step:e.key==='ArrowRight'?cur-step:e.key==='Home'?AN_DRILL_W_DEF:null;
    if(w===null)return;e.preventDefault();anDrillSaveWidth(anDrillApplyWidth(w));
  });
  window.addEventListener('resize',()=>{if(anDrillSpec)anDrillApplyWidth();});
})();
