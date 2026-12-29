/* ── Analytics tabs + Overview cards ──────────────────────────
   The Analytics page is split into tabs (Overview · Spending · Cash Flow); the date range and the
   summary tiles stay above them. All numbers come from js/analytics-engine.js. */
const AN_TABS=['overview','spending','cashflow'];
let anTab=(()=>{try{const t=localStorage.getItem('ft-an-tab');return AN_TABS.includes(t)?t:'overview';}catch(e){return'overview';}})();
function setAnTab(t){
  if(!AN_TABS.includes(t))return;
  anTab=t;
  try{localStorage.setItem('ft-an-tab',t);}catch(e){}
  applyAnTab();
}
function applyAnTab(){
  document.querySelectorAll('.an-tab').forEach(b=>{
    const on=b.dataset.tab===anTab;
    b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;
  });
  document.querySelectorAll('.an-panel').forEach(p=>p.classList.toggle('hidden',p.dataset.tab!==anTab));
  // charts drawn while their tab was hidden have no size yet: let Chart.js measure again
  requestAnimationFrame(()=>Object.values(CH).forEach(c=>{try{c.resize();}catch(e){}}));
}
/* Arrow keys / Home / End move between tabs (tablist pattern) */
function anTabKey(e){
  const i=AN_TABS.indexOf(anTab);let n=-1;
  if(e.key==='ArrowRight')n=(i+1)%AN_TABS.length;
  else if(e.key==='ArrowLeft')n=(i-1+AN_TABS.length)%AN_TABS.length;
  else if(e.key==='Home')n=0;else if(e.key==='End')n=AN_TABS.length-1;
  if(n<0)return;
  e.preventDefault();setAnTab(AN_TABS[n]);
  const b=document.querySelector(`.an-tab[data-tab="${AN_TABS[n]}"]`);if(b)b.focus();
}

const anPct=(v,d=0)=>v===null||v===undefined||!isFinite(v)?'—':`${(v*100).toFixed(d)}%`;
const anGo='<svg class="an-go" width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M8 7h9v9"/></svg>';
/* A figure that opens the payments panel */
const anLink=(spec,html,title)=>`<button type="button" class="an-link" onclick='openAnDrill(${JSON.stringify(spec)})' title="${esc(title||'Show what this is made of')}">${html}${anGo}</button>`;

function renderAnalyticsOverview(){
  renderRunwayCard();
  renderCompositionCard();
  renderAllocCard();
}

/* ── A1. Financial runway & emergency fund ── */
function setEmergencyMonths(n){
  state.analyticsPrefs.emergencyMonths=n;
  saveState();renderAnalytics();
}
function renderRunwayCard(){
  const el=document.getElementById('an-runway');if(!el)return;
  const r=aeRunway(),e=r.ess,mo=r.months;
  const target=r.targetMonths;
  const col=mo===null?'#78716c':mo>=target?'#166534':mo>=3?'#b45309':'#ef4444';
  const ringCol=r.progress>=1?'#22c55e':r.progress>=.5?'#d97706':'#ef4444';
  const circ=2*Math.PI*34;
  const ring=`<svg class="rw-ring" width="88" height="88" viewBox="0 0 88 88" role="img" aria-label="Emergency fund ${Math.round(r.progress*100)}% of the ${target}-month target">
    <circle cx="44" cy="44" r="34" fill="none" stroke="#efedeb" stroke-width="8"/>
    <circle cx="44" cy="44" r="34" fill="none" stroke="${ringCol}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(circ*r.progress).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 44 44)"/>
    <text x="44" y="48" text-anchor="middle" class="rw-ring-pct">${Math.round(r.progress*100)}%</text></svg>`;
  const basis=r.estimate?'estimated from this month so far':e.months.length>1?`average of ${mkShortLabel(e.months[0])} – ${mkShortLabel(e.months[e.months.length-1])}`:`from ${mkShortLabel(e.months[0])}`;
  const btns=[3,6,12].map(n=>`<button type="button" class="tp${n===target?' active':''}" onclick="setEmergencyMonths(${n})" aria-pressed="${n===target}">${n} mo</button>`).join('');
  const parts=[['Fixed',e.fixed,'#7c3aed'],['Essential',e.essential,'#3b82f6'],['EMIs',e.debt,'#64748b'],['Discretionary',e.discretionary,'#d6d3d1']];
  const tot=parts.reduce((s,p)=>s+p[1],0);
  const split=tot>0.004?`<div class="rw-split" aria-hidden="true">${parts.map(p=>p[1]>0?`<i style="width:${(p[1]/tot*100).toFixed(2)}%;background:${p[2]}"></i>`:'').join('')}</div>
    <div class="rw-split-leg">${parts.map(p=>`<span><b style="background:${p[2]}"></b>${p[0]} ${fmt(p[1])}${p[0]==='Discretionary'?' <em>(not counted)</em>':''}</span>`).join('')}</div>`:'';
  el.innerHTML=`
    <div class="an-card-head">
      <div><div class="an-card-title">Financial runway</div>
        <div class="an-card-sub">How long your liquid money would cover essentials if income stopped</div></div>
      <div class="tg tg-sm" role="group" aria-label="Emergency fund target">${btns}</div>
    </div>
    ${mo===null?`<div class="chart-empty" style="height:auto;padding:26px 8px">No essential spending recorded yet. Runway needs at least a few days of fixed or essential expenses.</div>`:`
    <div class="rw-main">
      <div><div class="rw-big num" style="color:${col}">${mo>=100?'99+':mo.toFixed(1)}<span>months</span></div>
        <div class="rw-lines">
          <div>${anLink({kind:'accounts',group:'liquid'},`Liquid money <b class="num">${fmt(r.liquid)}</b>`,'Bank + cash − card dues')}</div>
          <div>${anLink({kind:'essentials'},`Essentials <b class="num">${fmt(e.avg)}</b> / month`,'Fixed + essential spending (your share) + EMIs')} <span class="rw-note">${basis}</span></div>
        </div></div>
      ${ring}
    </div>
    <div class="rw-fund">${target}-month emergency fund: <b class="num">${fmt(r.target)}</b> · ${r.shortfall>0.004?`<span style="color:#b45309">${fmt(r.shortfall)} to go</span>`:'<span style="color:#166534">fully funded</span>'}</div>
    ${split}
    <div class="rw-trend"><canvas id="an-runway-trend" aria-label="Runway at each month end"></canvas></div>`}
    <button type="button" class="btn-link an-classify" onclick="openCatClassModal()">Classify categories (fixed / essential / discretionary)</button>`;
  if(mo!==null)drawRunwayTrend(target);else destroyChart('rwTrend');
}
function drawRunwayTrend(target){
  const pts=aeRunwayTrend();
  destroyChart('rwTrend');
  const cv=document.getElementById('an-runway-trend');if(!cv||pts.length<2){if(cv)cv.parentElement.classList.add('hidden');return;}
  CH.rwTrend=new Chart(cv.getContext('2d'),{
    type:'line',
    data:{labels:pts.map(p=>mkShortLabel(p.mk)),datasets:[
      {label:'Runway',data:pts.map(p=>p.months===null?null:Math.round(p.months*10)/10),borderColor:'#1c1917',borderWidth:2,pointRadius:2.5,tension:.3,spanGaps:true},
      {label:'Target',data:pts.map(()=>target),borderColor:'#22c55e',borderWidth:1.2,borderDash:[4,4],pointRadius:0}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,
      plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c.datasetIndex?` Target: ${c.raw} months`:` Runway: ${c.raw} months`}}},
      scales:{x:{grid:{display:false},ticks:{font:{family:'DM Sans',size:9},color:'#a8a29e',maxRotation:0,autoSkip:true}},
        y:{beginAtZero:true,grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:9},color:'#a8a29e',maxTicksLimit:4,callback:v=>`${v} mo`}}}}
  });
}

/* ── A2. Net worth composition ── */
const AN_ASSET_COL={bank:'#3b82f6',cash:'#22c55e',MF:'#7c3aed',Stock:'#0ea5e9',ETF:'#f59e0b',invcash:'#a78bfa',epf:'#b45309',cardcredit:'#14b8a6'};
const AN_LIAB_COL={cards:'#ef4444',loans:'#be123c',overdrawn:'#f97316'};
function renderCompositionCard(){
  const el=document.getElementById('an-composition');if(!el)return;
  const c=aeComposition();
  const cur=curMK(),prev=aeNetWorthAt(shiftMK(cur,-1)),now=aeNetWorthAt(cur);
  const hasPrev=aeFirstMK()<cur,chg=now.total-prev.total;
  const row=(g,col,side)=>`<button type="button" class="cmp-row" onclick='openAnDrill(${JSON.stringify({kind:'accounts',group:g.key})})' title="Show the accounts">
      <span class="cmp-dot" style="background:${col}"></span><span class="cmp-name">${esc(g.label)}</span>
      <span class="cmp-pct">${side==='a'&&c.totA>0?Math.round(g.total/c.totA*100)+'%':''}</span><span class="cmp-amt num">${fmt(g.total)}</span></button>`;
  const max=Math.max(c.totA,c.totL,1);
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Net worth composition</div>
      <div class="an-card-sub">What you own and owe today (investments at today's prices)</div></div></div>
    ${!c.assets.length&&!c.liabilities.length?'<div class="chart-empty" style="height:auto;padding:26px 8px">Add accounts or balances to see what your net worth is made of.</div>':`
    <div class="cmp-top">
      <div class="cmp-donut"><canvas id="an-comp-donut" aria-label="Assets by type"></canvas></div>
      <div class="cmp-list">${c.assets.map(g=>row(g,AN_ASSET_COL[g.key]||'#a8a29e','a')).join('')}</div>
    </div>
    <div class="cmp-bars">
      <div class="cmp-bar"><span>Assets</span><div><i style="width:${(c.totA/max*100).toFixed(2)}%;background:#22c55e"></i></div><b class="num">${fmt(c.totA)}</b></div>
      <div class="cmp-bar"><span>Liabilities</span><div><i style="width:${(c.totL/max*100).toFixed(2)}%;background:#ef4444"></i></div><b class="num">${fmt(c.totL)}</b></div>
    </div>
    ${c.liabilities.length?`<div class="cmp-list cmp-liab">${c.liabilities.map(g=>row(g,AN_LIAB_COL[g.key]||'#ef4444','l')).join('')}</div>`:''}
    <div class="cmp-net">Net worth <b class="num" style="color:${c.netWorth>=0?'#166534':'#ef4444'}">${fmt(c.netWorth)}</b>
      ${hasPrev?`<span class="cmp-chg" title="Change since the end of last month. Last month counts investments at what you paid, so part of this can be market gains.">${chg>=0?'▲':'▼'} ${fmt(Math.abs(chg))} since last month end</span>`:''}</div>`}`;
  destroyChart('compDonut');
  const cv=document.getElementById('an-comp-donut');if(!cv)return;
  CH.compDonut=new Chart(cv.getContext('2d'),{
    type:'doughnut',
    data:{labels:c.assets.map(g=>g.label),datasets:[{data:c.assets.map(g=>g.total),backgroundColor:c.assets.map(g=>AN_ASSET_COL[g.key]||'#a8a29e'),borderColor:'#fff',borderWidth:2,hoverOffset:4}]},
    options:anClickable({cutout:'64%',animation:false,responsive:true,maintainAspectRatio:true,
      plugins:{legend:{display:false},tooltip:{callbacks:{label:x=>` ${fmt(x.raw)} · ${c.totA>0?Math.round(x.raw/c.totA*100):0}%`}}}},
      i=>openAnDrill({kind:'accounts',group:c.assets[i].key}))
  });
}

/* ── A3. Where your income goes ── */
const AN_ALLOC=[['spend','Personal spending','#ef4444'],['others','Paid for others','#f97316'],['debt','EMIs','#64748b'],['invested','Invested','#7c3aed'],['kept','Kept as cash','#22c55e']];
function renderAllocCard(){
  const el=document.getElementById('an-alloc');if(!el)return;
  const{from,to}=getRangeDates(),f=aeFlows(from,to),s=aeAllocSeries(from,to);
  const prevRow=s.rows.length>1?s.rows[s.rows.length-2]:null,last=s.rows[s.rows.length-1];
  const kpi=(label,val,sub,spec)=>`<div class="al-kpi">${spec?anLink(spec,`<span class="al-l">${label}</span><b class="num">${val}</b>`):`<span class="al-l">${label}</span><b class="num">${val}</b>`}<span class="al-s">${sub||''}</span></div>`;
  const delta=(a,b)=>a===null||b===null||a===undefined||b===undefined?'':`${a>=b?'▲':'▼'} ${Math.abs((a-b)*100).toFixed(1)} pts vs ${mkShortLabel(prevRow.mk)} · `;
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Where your income goes</div>
      <div class="an-card-sub">Income split into your spending, EMIs, investing and what you kept${s.extended?' · showing the last 6 months for context':''}</div></div></div>
    <div class="al-kpis">
      ${kpi('Income',fmt(f.income),'this period',f.income>0?{kind:'alloc',bucket:'income',from,to}:null)}
      ${kpi('Savings rate',anPct(f.savingsRate,1),'kept + invested')}
      ${kpi('Invested',anPct(f.investRate,1),fmt(f.invested),Math.abs(f.invested)>0.004?{kind:'alloc',bucket:'invested',from,to}:null)}
      ${kpi('Spent',anPct(f.spendRatio,1),fmt(f.spend+f.others),f.spend+f.others>0?{kind:'alloc',bucket:'spend',from,to}:null)}
      ${kpi(last?mkShortLabel(last.mk):'Latest month',anPct(last?last.savingsRate:null,1),`${prevRow?delta(last.savingsRate,prevRow.savingsRate):''}3-mo avg ${anPct(last?last.rolling:null,1)}`)}
    </div>
    <div class="al-chart"><canvas id="an-alloc-chart" aria-label="Income split by month"></canvas>
      <div id="an-alloc-empty" class="chart-empty hidden">No income or spending recorded in these months</div></div>
    <div class="al-note">Only your share of split bills counts as spending; money roommates pay back isn't income. Click a bar to see its payments.</div>`;
  const has=s.rows.some(r=>r.income||r.spend||r.invested||r.debt||r.others);
  document.getElementById('an-alloc-empty').classList.toggle('hidden',has);
  document.getElementById('an-alloc-chart').classList.toggle('hidden',!has);
  destroyChart('alloc');
  if(!has)return;
  CH.alloc=new Chart(document.getElementById('an-alloc-chart').getContext('2d'),{
    type:'bar',
    data:{labels:s.rows.map(r=>mkShortLabel(r.mk)),datasets:[
      ...AN_ALLOC.map(([k,label,col])=>({label,key:k,data:s.rows.map(r=>r[k]),backgroundColor:col+'cc',borderColor:col,borderWidth:1,borderRadius:3,stack:'a'})),
      {type:'line',label:'Income',key:'income',data:s.rows.map(r=>r.income),borderColor:'#1c1917',borderWidth:2,pointRadius:3,pointBackgroundColor:'#1c1917',tension:.25,order:-1}]},
    options:anClickable({responsive:true,maintainAspectRatio:false,animation:false,
      plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:10,boxHeight:10,font:{family:'DM Sans',size:10},color:'#78716c'}},
        tooltip:{mode:'index',intersect:false,callbacks:{
          label:c=>{const r=s.rows[c.dataIndex],v=c.raw;return` ${c.dataset.label}: ${fmt(v)}${c.dataset.key!=='income'&&r.income>0?` (${Math.round(v/r.income*100)}%)`:''}`;},
          footer:items=>{const r=s.rows[items[0].dataIndex];return r.savingsRate===null?'No income this month':`Savings rate ${anPct(r.savingsRate,1)} · 3-month ${anPct(r.rolling,1)}`;}}}},
      scales:{x:{stacked:true,grid:{display:false},ticks:{font:{family:'DM Sans',size:10},color:'#a8a29e'}},
        y:{stacked:true,grid:{color:'#f4f3f0'},ticks:{font:{family:'DM Mono',size:10},color:'#78716c',callback:(v,i,t)=>anAxisINR(v,i,t)}}}},
      (i,di)=>{const ds=CH.alloc.data.datasets[di];if(!ds||ds.key==='kept')return;const{from:f2,to:t2}=mkRange(s.rows[i].mk);openAnDrill({kind:'alloc',bucket:ds.key,from:f2,to:t2,mk:s.rows[i].mk});})
  });
}

/* ₹ axis in Indian units (₹950, ₹45k, ₹3.2L, ₹1.5Cr), one unit per axis, decimals just enough to keep
   neighbouring ticks apart */
function anAxisINR(v,i,ticks){
  if(!v)return'₹0';
  const max=Math.max(...ticks.map(t=>Math.abs(t.value))),[unit,suf]=max>=1e7?[1e7,'Cr']:max>=1e5?[1e5,'L']:max>=1e3?[1e3,'k']:[1,''];
  const step=ticks.length>1?Math.abs(ticks[1].value-ticks[0].value)/unit:1;
  let d=0;while(d<3&&Math.abs(Math.round(step*10**d)-step*10**d)>1e-6)d++;
  return`${v<0?'−':''}₹${Number((Math.abs(v)/unit).toFixed(d))}${suf}`;
}

/* ── Category classes (fixed / essential / discretionary / saving) ── */
function openCatClassModal(){
  const cats=activeCats('expense').filter(c=>c!=='Settlement'&&c!=='Loan EMI'); // EMIs always count as EMIs
  const m=state.analyticsPrefs.categoryClass||{};
  document.getElementById('cat-class-list').innerHTML=cats.map((c,i)=>{
    const cur=aeCatClass(c),guessed=!AE_CLASS_LABEL[m[c]];
    return`<div class="cc-class-row"><label for="ccl-${i}">${esc(c)}${guessed?' <span class="cc-guess" title="Not set yet: guessed from the name">guessed</span>':''}</label>
      <select id="ccl-${i}" class="pl" data-cat="${esc(c)}">${Object.entries(AE_CLASS_LABEL).map(([k,l])=>`<option value="${k}"${k===cur?' selected':''}>${l}</option>`).join('')}</select></div>`;
  }).join('')||'<div style="font-size:.82rem;color:var(--text-muted)">No expense categories yet.</div>';
  openModal('modal-cat-class');
}
function saveCatClass(){
  const m={};
  document.querySelectorAll('#cat-class-list select[data-cat]').forEach(s=>{m[s.dataset.cat]=s.value;});
  state.analyticsPrefs.categoryClass={...(state.analyticsPrefs.categoryClass||{}),...m};
  saveState();closeModal('modal-cat-class');renderAnalytics();toast('Category classes saved');
}
