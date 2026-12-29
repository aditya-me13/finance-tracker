/* ── Analytics tabs + Overview cards ──────────────────────────
   The Analytics page is split into tabs (Overview · Spending · Cash Flow · Accounts); the date range and the
   summary tiles stay above them. All numbers come from js/analytics-engine.js. */
const AN_TABS=['overview','spending','cashflow','accounts'];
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

/* ════ Spending tab (part 2) ════ */
function renderAnalyticsSpending(){
  renderSpendCalendar();
  renderClassCard();
  renderWeekdayCard();
  renderCatChangeCard();
  renderCommitCard();
}
const anChartOpts=(extra={})=>({responsive:true,maintainAspectRatio:false,animation:false,...extra});
const anTicks={font:{family:'DM Sans',size:10},color:'#a8a29e'};
const anMono={font:{family:'DM Mono',size:10},color:'#78716c'};

/* ── B1. Spending calendar ── */
let anCalView=(()=>{try{return localStorage.getItem('ft-cal-view')==='year'?'year':'month';}catch(e){return'month';}})();
function setCalView(v){anCalView=v;try{localStorage.setItem('ft-cal-view',v);}catch(e){}renderSpendCalendar();}
function renderSpendCalendar(){
  const el=document.getElementById('an-cal');if(!el)return;
  const{to}=getRangeDates(),end=mkOf(to);
  const span=anCalView==='year'?{from:mkRange(shiftMK(end,-11)).from,to:mkRange(end).to}:mkRange(end);
  const ob=aeObserved(span.from,span.to),daily=aePersonalDaily(span.from,span.to),st=aeDailyStats(span.from,span.to);
  // colour levels from the quartiles of the days that had spending
  const amts=Object.entries(daily).filter(([d])=>ob&&d>=ob.from&&d<=ob.to).map(([,v])=>v.amt).filter(v=>v>0).sort((a,b)=>a-b);
  const q=[aeQuantile(amts,.25),aeQuantile(amts,.5),aeQuantile(amts,.75)];
  const level=v=>v<=q[0]?1:v<=q[1]?2:v<=q[2]?3:4;
  const cell=(d,big)=>{
    if(!ob||d<ob.from||d>ob.to)return`<span class="hm-c hm-nd" title="${fmtDMY(d)} · no data"></span>`;
    const v=daily[d];
    if(!v)return`<span class="hm-c hm-0" title="${fmtDMY(d)} · no spending">${big?`<i>${Number(d.slice(8))}</i>`:''}</span>`;
    return`<button type="button" class="hm-c hm-${level(v.amt)}" title="${fmtDMY(d)} · ${fmt(v.amt)} · ${v.n} payment${v.n===1?'':'s'}" aria-label="${fmtDMY(d)}: ${fmt(v.amt)}" onclick='openAnDrill(${JSON.stringify({kind:'alloc',bucket:'spend',from:d,to:d})})'>${big?`<i>${Number(d.slice(8))}</i><b>${anShortINR(v.amt)}</b>`:''}</button>`;
  };
  const mon=iso=>(new Date(iso+'T00:00:00').getDay()+6)%7; // Monday = 0
  let grid='';
  if(anCalView==='month'){
    const lead=mon(span.from);
    grid=`<div class="hm-month"><div class="hm-wd">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<span>${x}</span>`).join('')}</div><div class="hm-days">`+
      '<span class="hm-c hm-pad"></span>'.repeat(lead);
    for(let d=span.from,i=0;d<=span.to&&i<40;d=aeAddDays(d,1),i++)grid+=cell(d,true);
    grid+='</div></div>';
  }else{
    let start=span.from;start=aeAddDays(start,-mon(start));
    let cols='',labels='',col=0,lastM='';
    for(let w=start;w<=span.to&&col<60;w=aeAddDays(w,7),col++){
      let c='';for(let k=0;k<7;k++){const d=aeAddDays(w,k);c+=d<span.from||d>span.to?'<span class="hm-c hm-pad"></span>':cell(d,false);}
      cols+=`<div class="hm-col">${c}</div>`;
      const m=(w<span.from?span.from:w).slice(0,7);labels+=`<span>${m!==lastM?mkShortLabel(m).split(' ')[0]:''}</span>`;lastM=m;
    }
    grid=`<div class="hm-year"><div class="hm-ylab">${labels}</div><div class="hm-ygrid">${cols}</div></div>`;
  }
  const sw=c=>`<span class="hm-c ${c}"></span>`;
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Spending calendar</div>
      <div class="an-card-sub">Your personal spending each day (your share; EMIs and saving left out) · ${anCalView==='year'?`12 months to ${mkLabel(end)}`:mkLabel(end)}. Click a day to see its payments.</div></div>
      <div class="tg tg-sm" role="group" aria-label="Calendar view"><button type="button" class="tp${anCalView==='month'?' active':''}" onclick="setCalView('month')">Month</button><button type="button" class="tp${anCalView==='year'?' active':''}" onclick="setCalView('year')">Year</button></div></div>
    ${grid}
    <div class="hm-foot">
      <div class="hm-leg"><span>No data</span>${sw('hm-nd')}<span>No spend</span>${sw('hm-0')}<span>Less</span>${sw('hm-1')}${sw('hm-2')}${sw('hm-3')}${sw('hm-4')}<span>More</span></div>
      ${st?`<div class="hm-stats">
        <span>Typical day <b class="num">${fmt(st.median)}</b></span>
        <span title="Half of all days fall in this range">Middle half <b class="num">${fmt(st.p25)} – ${fmt(st.p75)}</b></span>
        <span>Average <b class="num">${fmt(st.avg)}</b></span>
        <span>No-spend days <b class="num">${st.zeroDays} of ${st.days}</b></span>
        ${st.maxDay?`<span>${anLink({kind:'alloc',bucket:'spend',from:st.maxDay,to:st.maxDay},`Highest <b class="num">${fmt(st.max)}</b> on ${fmtDMY(st.maxDay)}`)}</span>`:''}
      </div>`:''}
    </div>`;
}
/* ₹ amount in a tiny space: ₹950, ₹4.5k, ₹1.2L */
const anShortINR=v=>v>=1e5?`₹${(v/1e5).toFixed(v>=1e6?0:1)}L`:v>=1e3?`₹${(v/1e3).toFixed(v>=1e4?0:1)}k`:`₹${Math.round(v)}`;

/* ── B2. Fixed, EMIs, essential, discretionary ── */
const AN_CLASSES=[['fixed','Fixed','#7c3aed'],['debt','EMIs','#64748b'],['essential','Essential','#3b82f6'],['discretionary','Discretionary','#f59e0b']];
function renderClassCard(){
  const el=document.getElementById('an-classes');if(!el)return;
  const{from,to}=getRangeDates(),s=aeClassSeries(from,to),f=aeFlows(from,to);
  const tot=f.fixed+f.debt+f.essential+f.discretionary;
  const last=s.rows[s.rows.length-1],prev=s.rows.length>1?s.rows[s.rows.length-2]:null;
  const chg=k=>{if(!prev)return'';const v=r=>k.split('+').reduce((s,x)=>s+r[x],0),d=v(last)-v(prev);return Math.abs(d)<0.5?`same as ${mkShortLabel(prev.mk)}`:`${d>0?'▲':'▼'} ${fmt(Math.abs(d))} vs ${mkShortLabel(prev.mk)}`;};
  const pc=v=>tot>0?anPct(v/tot):'—';
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Fixed vs variable spending</div>
      <div class="an-card-sub">Commitments (fixed + EMIs) against day-to-day essentials and optional spending${s.extended?' · last 6 months':''}</div></div></div>
    <div class="al-kpis">
      <div class="al-kpi"><span class="al-l">Fixed + EMIs</span><b class="num">${pc(f.fixed+f.debt)}</b><span class="al-s">of spending · ${chg('fixed+debt')}</span></div>
      <div class="al-kpi"><span class="al-l">Discretionary</span><b class="num">${pc(f.discretionary)}</b><span class="al-s">${chg('discretionary')}</span></div>
      <div class="al-kpi"><span class="al-l">Committed income</span><b class="num">${f.income>0?anPct((f.fixed+f.debt)/f.income):'—'}</b><span class="al-s">fixed + EMIs ÷ income</span></div>
    </div>
    <div class="al-chart" style="height:auto;flex:1;min-height:240px"><canvas id="an-classes-chart" aria-label="Spending by class each month"></canvas>
      <div id="an-classes-empty" class="chart-empty hidden">No spending in these months</div></div>
    <button type="button" class="btn-link an-classify" style="margin-top:auto" onclick="openCatClassModal()">Classify categories</button>`;
  const has=s.rows.some(r=>r.total>0);
  document.getElementById('an-classes-empty').classList.toggle('hidden',has);
  document.getElementById('an-classes-chart').classList.toggle('hidden',!has);
  destroyChart('classes');if(!has)return;
  CH.classes=new Chart(document.getElementById('an-classes-chart').getContext('2d'),{
    type:'bar',
    data:{labels:s.rows.map(r=>mkShortLabel(r.mk)),datasets:AN_CLASSES.map(([k,label,col])=>({label,key:k,data:s.rows.map(r=>r[k]),backgroundColor:col+'cc',borderColor:col,borderWidth:1,borderRadius:3,stack:'c'}))},
    options:anClickable(anChartOpts({
      plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:10,boxHeight:10,font:{family:'DM Sans',size:10},color:'#78716c'}},
        tooltip:{mode:'index',intersect:false,callbacks:{label:c=>{const r=s.rows[c.dataIndex];return` ${c.dataset.label}: ${fmt(c.raw)}${r.total>0?` (${Math.round(c.raw/r.total*100)}%)`:''}`;},
          footer:it=>{const r=s.rows[it[0].dataIndex];return`Total ${fmt(r.total)}${r.income>0?` · committed ${anPct((r.fixed+r.debt)/r.income)} of income`:''}`;}}}},
      scales:{x:{stacked:true,grid:{display:false},ticks:anTicks},y:{stacked:true,grid:{color:'#f4f3f0'},ticks:{...anMono,callback:anAxisINR}}}}),
      (i,di)=>{const k=AN_CLASSES[di][0],r=mkRange(s.rows[i].mk);openAnDrill({kind:'alloc',bucket:k,from:r.from,to:r.to,mk:s.rows[i].mk});})
  });
}

/* ── B4. Weekday vs weekend ── */
const AN_WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],AN_WD_ORDER=[1,2,3,4,5,6,0];
const AN_WD_FULL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function renderWeekdayCard(){
  const el=document.getElementById('an-weekday');if(!el)return;
  const{from,to}=getRangeDates(),w=aeWeekday(from,to);
  const diff=w&&w.weekday>0?(w.weekend-w.weekday)/w.weekday:null;
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Weekday vs weekend</div>
      <div class="an-card-sub">Average personal spending per day of the week${w?` · ${anRangeLabel(w.from,w.to)}`:''}</div></div></div>
    ${!w?'<div class="chart-empty" style="height:auto;padding:26px 8px">No spending recorded in this range yet.</div>':`
    <div class="al-kpis">
      <div class="al-kpi"><span class="al-l">Weekday</span><b class="num">${fmt(w.weekday)}</b><span class="al-s">a day · ${w.wkDays} days</span></div>
      <div class="al-kpi"><span class="al-l">Weekend</span><b class="num">${fmt(w.weekend)}</b><span class="al-s">a day · ${w.weDays} days${diff===null?'':` · ${diff>=0?'+':''}${Math.round(diff*100)}% vs weekdays`}</span></div>
    </div>
    <div class="al-chart" style="height:170px"><canvas id="an-weekday-chart" aria-label="Average spending by weekday"></canvas></div>
    ${w.cats.length?`<table class="an-tbl"><thead><tr><th>Category</th><th class="r">Weekday / day</th><th class="r">Weekend / day</th></tr></thead><tbody>
      ${w.cats.map(c=>`<tr><td>${esc(c.cat)}</td><td class="r num">${fmt(c.weekday)}</td><td class="r num"${c.weekend>c.weekday*1.25?' style="color:#b45309"':''}>${fmt(c.weekend)}</td></tr>`).join('')}</tbody></table>`:''}`}`;
  destroyChart('weekday');if(!w)return;
  CH.weekday=new Chart(document.getElementById('an-weekday-chart').getContext('2d'),{
    type:'bar',
    data:{labels:AN_WD_ORDER.map(i=>AN_WD[i]),datasets:[{data:AN_WD_ORDER.map(i=>w.avg[i]),backgroundColor:AN_WD_ORDER.map(i=>i===0||i===6?'#f59e0bcc':'#3b82f6b3'),borderRadius:4}]},
    options:anClickable(anChartOpts({plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>{const i=AN_WD_ORDER[c.dataIndex];return` ${fmt(c.raw)} a day · ${fmt(w.total[i])} over ${w.count[i]} ${AN_WD_FULL[i]}s`;}}}},
      scales:{x:{grid:{display:false},ticks:anTicks},y:{grid:{color:'#f4f3f0'},ticks:{...anMono,callback:anAxisINR}}}}),
      i=>openAnDrill({kind:'wday',wd:AN_WD_ORDER[i],from:w.from,to:w.to}))
  });
}

/* ── B3. Category change ── */
function renderCatChangeCard(){
  const el=document.getElementById('an-catchg');if(!el)return;
  const{from,to}=getRangeDates(),c=aeCategoryChange(from,to);
  const lbl=r=>anRangeLabel(r.from,r.to);
  const head=c.partial?`${mkShortLabel(c.mk)} so far (${lbl(c.cur)}) vs the same days of ${mkShortLabel(c.prevMK)} (${lbl(c.prev)})`:`${mkShortLabel(c.mk)} vs ${mkShortLabel(c.prevMK)}`;
  const pct=p=>p===null?'<span class="an-muted">new</span>':`${p>=0?'+':''}${Math.round(p*100)}%`;
  const col=v=>v>0.5?'#b45309':v<-0.5?'#166534':'inherit';
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Category changes</div>
      <div class="an-card-sub">${head}. Personal spending at your share. Click a row for its payments.</div></div></div>
    ${!c.rows.length?'<div class="chart-empty" style="height:auto;padding:22px 8px">No personal spending in these two periods.</div>':`
    <div class="cc-chips">
      ${c.grow?`<span class="cc-chip up">Fastest growing: <b>${esc(c.grow.cat)}</b> +${fmt(c.grow.change)}${c.grow.pct!==null?` (${pct(c.grow.pct)})`:''}</span>`:''}
      ${c.stable?`<span class="cc-chip ok" title="Least variation over the last 6 complete months">Steadiest: <b>${esc(c.stable.cat)}</b> ~${fmt(c.stable.mean)} a month</span>`:''}
    </div>
    <div class="an-tbl-wrap"><table class="an-tbl an-tbl-click"><thead><tr><th>Category</th><th class="r">${mkShortLabel(c.prevMK)}</th><th class="r">${mkShortLabel(c.mk)}</th><th class="r">Change</th><th class="r">%</th>${c.avgMonths?`<th class="r" title="Average of the ${c.avgMonths} complete months before ${mkShortLabel(c.mk)}">${c.avgMonths}-mo avg</th>`:''}</tr></thead><tbody>
      ${c.rows.slice(0,12).map(r=>`<tr tabindex="0" role="button" aria-label="${esc(r.cat)}: show payments" onclick='openAnDrill(${JSON.stringify({kind:'cat',cat:r.cat,from:c.cur.from,to:c.cur.to})})' onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}">
        <td>${esc(r.cat)}</td><td class="r num">${fmt(r.before)}</td><td class="r num">${fmt(r.now)}</td>
        <td class="r num" style="color:${col(r.change)}">${r.change>0?'+':r.change<0?'−':''}${fmt(Math.abs(r.change))}</td><td class="r num" style="color:${col(r.change)}">${pct(r.pct)}</td>
        ${c.avgMonths?`<td class="r num an-muted">${fmt(r.avg3)}</td>`:''}</tr>`).join('')}</tbody></table></div>`}`;
}

/* ── B5. Recurring commitments ── */
const AN_COMMIT_KIND={subscription:['Subscription','#db2777'],fixed:['Fixed','#7c3aed'],emi:['EMI','#64748b'],sip:['SIP','#166534']};
function renderCommitCard(){
  const el=document.getElementById('an-commit');if(!el)return;
  const c=aeCommitments(),{to}=getRangeDates(),h=aeRecurringHistory(to);
  const freq={monthly:'a month',weekly:'a week',daily:'a day'};
  const badge=k=>`<span class="badge-sm" style="background:${AN_COMMIT_KIND[k][1]}1f;color:${AN_COMMIT_KIND[k][1]}">${AN_COMMIT_KIND[k][0]}</span>`;
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Recurring commitments</div>
      <div class="an-card-sub">What's set to go out every month: recurring payments, EMIs and SIPs</div></div>
      <button type="button" class="btn-g" style="padding:5px 10px;font-size:.75rem" onclick="openRecurringModal()">Manage recurring</button></div>
    ${!c.items.length?'<div class="chart-empty" style="height:auto;padding:22px 8px">No recurring payments, EMIs or SIPs yet.</div>':`
    <div class="al-kpis">
      <div class="al-kpi"><span class="al-l">Spending commitments</span><b class="num">${fmt(c.spendMonthly)}</b><span class="al-s">a month · ${fmt(c.spendMonthly*12)} a year</span></div>
      <div class="al-kpi"><span class="al-l">Subscriptions</span><b class="num">${fmt(c.subs)}</b><span class="al-s">a month · ${fmt(c.subs*12)} a year</span></div>
      <div class="al-kpi"><span class="al-l">Other fixed + EMIs</span><b class="num">${fmt(c.fixed+c.emi)}</b><span class="al-s">a month</span></div>
      <div class="al-kpi"><span class="al-l">SIPs</span><b class="num">${fmt(c.sip)}</b><span class="al-s">a month · investing</span></div>
    </div>
    <div class="stack-sm cm-grid">
      <div class="an-tbl-wrap"><table class="an-tbl"><thead><tr><th>Commitment</th><th class="r">Each</th><th class="r">Per month</th><th class="r">Next</th></tr></thead><tbody>
        ${c.items.map(i=>`<tr><td><div class="cm-name">${esc(i.name)} ${badge(i.kind)}${i.forOthers?' <span class="an-muted" title="Paid for others">· for others</span>':''}</div></td>
          <td class="r num">${fmt(i.each)} <span class="an-muted">${freq[i.freq]||''}</span></td><td class="r num">${fmt(i.monthly)}</td><td class="r an-muted">${i.next?fmtDMY(i.next):'—'}</td></tr>`).join('')}</tbody></table></div>
      <div>
        <div class="al-l" style="margin-bottom:6px">Next 30 days</div>
        ${c.upcoming.length?`<div class="cm-up">${c.upcoming.map(i=>`<div><span class="an-muted">${fmtDMY(i.next)}</span><span class="cm-up-n">${esc(i.name)}</span><b class="num">${fmt(i.each)}</b></div>`).join('')}</div>`:'<div class="an-muted" style="font-size:.78rem">Nothing due in the next 30 days.</div>'}
        <div class="al-l" style="margin:12px 0 6px">Paid each month</div>
        <div style="height:130px;position:relative"><canvas id="an-commit-chart" aria-label="Recurring payments, EMIs and SIPs paid each month"></canvas></div>
      </div>
    </div>`}`;
  destroyChart('commit');
  const cv=document.getElementById('an-commit-chart');if(!cv||!h.length)return;
  CH.commit=new Chart(cv.getContext('2d'),{
    type:'bar',
    data:{labels:h.map(r=>mkShortLabel(r.mk)),datasets:[['rec','Recurring','#7c3aed'],['emi','EMIs','#64748b'],['sip','SIPs','#166534']].map(([k,l,col])=>({label:l,data:h.map(r=>r[k]),backgroundColor:col+'cc',borderRadius:3,stack:'r'}))},
    options:anChartOpts({plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:8,boxHeight:8,font:{family:'DM Sans',size:9},color:'#78716c'}},tooltip:{mode:'index',intersect:false,callbacks:{label:c=>` ${c.dataset.label}: ${fmt(c.raw)}`}}},
      scales:{x:{stacked:true,grid:{display:false},ticks:{...anTicks,font:{family:'DM Sans',size:9}}},y:{stacked:true,grid:{color:'#f4f3f0'},ticks:{...anMono,font:{family:'DM Mono',size:9},maxTicksLimit:4,callback:anAxisINR}}}})
  });
}

/* ════ Cash Flow + Accounts (part 3) ════ */
function renderAnalyticsAccounts(){
  renderBurnCard();
  renderCardsCard();
  renderRoommatesCard();
}
const anNum=s=>Number(String(s).replace(/[^0-9.\-]/g,''))||0;

/* ── C2. Budget burn rate ── */
function renderBurnCard(){
  const el=document.getElementById('an-burn');if(!el)return;
  const{to}=getRangeDates(),b=aeBurnRate(to);
  const over=b.budget>0&&b.projected>b.budget,diff=b.budget-b.projected;
  const st={over:['Over budget','#ef4444'],likely:['Likely over','#d97706'],ok:['On track','#166534']};
  const dayTxt=!b.asOf?'not started yet':b.complete?`all ${b.totalDays} days`:`day ${b.elapsed} of ${b.totalDays}`;
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Budget burn rate</div>
      <div class="an-card-sub">${mkLabel(b.mk)} · ${dayTxt}. Spending as your budgets count it (your share). Projection: fixed costs and EMIs as paid, the rest at its pace so far.</div></div></div>
    ${!b.asOf?'<div class="chart-empty" style="height:auto;padding:22px 8px">This month cycle hasn\'t started yet.</div>':`
    <div class="al-kpis">
      <div class="al-kpi">${anLink({kind:'budget',from:b.from,to:b.asOf},`<span class="al-l">Spent so far</span><b class="num">${fmt(b.spent)}</b>`)}<span class="al-s">${b.budget>0?`${anPct(b.spent/b.budget)} of ${fmt(b.budget)}`:'no monthly budget set'}</span></div>
      ${b.budget>0&&!b.complete?`<div class="al-kpi"><span class="al-l">Ideal by today</span><b class="num">${fmt(b.ideal)}</b><span class="al-s">${b.spent<=b.ideal?`${fmt(b.ideal-b.spent)} under pace`:`<span style="color:#d97706">${fmt(b.spent-b.ideal)} ahead of pace</span>`}</span></div>`:''}
      <div class="al-kpi"><span class="al-l">${b.complete?'Month total':'Projected month end'}</span><b class="num" style="color:${over?'#ef4444':'inherit'}">${fmt(b.projected)}</b><span class="al-s">${b.complete?'cycle complete':'at the current pace'}</span></div>
      ${b.budget>0?`<div class="al-kpi"><span class="al-l">${b.complete?'Result':'Expected'}</span><b class="num" style="color:${diff>=0?'#166534':'#ef4444'}">${diff>=0?'':'−'}${fmt(Math.abs(diff))}</b><span class="al-s">${diff>=0?'under budget':'over budget'}</span></div>`:''}
    </div>
    <div class="al-chart" style="height:220px"><canvas id="an-burn-chart" aria-label="Cumulative spending against the budget"></canvas></div>
    ${b.budget<=0?'<div class="al-note">Set a monthly budget (Dashboard → Monthly Budget → Edit budgets) to compare against an ideal pace.</div>':''}
    ${b.cats.length?`<div class="an-tbl-wrap"><table class="an-tbl an-tbl-click"><thead><tr><th>Category budget</th><th class="r">Budget</th><th class="r">Spent</th><th class="r">${b.complete?'Total':'Projected'}</th><th class="r">Status</th></tr></thead><tbody>
      ${b.cats.map(c=>`<tr tabindex="0" role="button" aria-label="${esc(c.cat)}: show payments" onclick='openAnDrill(${JSON.stringify({kind:'budget',cat:c.cat,from:b.from,to:b.asOf})})' onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}">
        <td>${esc(c.cat)}</td><td class="r num">${fmt(c.budget)}</td><td class="r num">${fmt(c.spent)}</td><td class="r num">${fmt(c.projected)}</td>
        <td class="r"><span class="badge-sm" style="background:${st[c.status][1]}1f;color:${st[c.status][1]}">${st[c.status][0]}</span></td></tr>`).join('')}</tbody></table></div>`:''}`}`;
  destroyChart('burn');
  const cv=document.getElementById('an-burn-chart');if(!cv)return;
  const labels=[],act=[],ideal=[],proj=[];
  for(let i=0;i<b.totalDays;i++){
    const d=aeAddDays(b.from,i);labels.push(Number(d.slice(8)));
    act.push(i<b.series.length?b.series[i].cum:null);
    ideal.push(b.budget>0?aeR2(b.budget*(i+1)/b.totalDays):null);
    proj.push(!b.complete&&i>=b.elapsed-1?aeR2(b.spent+(b.projected-b.spent)*(i-(b.elapsed-1))/Math.max(1,b.totalDays-b.elapsed)):null);
  }
  const sets=[{label:'Spent',data:act,borderColor:'#1c1917',backgroundColor:'rgba(28,25,23,.06)',fill:true,borderWidth:2,pointRadius:0,tension:.2}];
  if(!b.complete)sets.push({label:'Projected',data:proj,borderColor:over?'#ef4444':'#78716c',borderDash:[5,4],borderWidth:1.8,pointRadius:0});
  if(b.budget>0)sets.push({label:'Ideal pace',data:ideal,borderColor:'#22c55e',borderDash:[3,3],borderWidth:1.4,pointRadius:0},{label:'Budget',data:labels.map(()=>b.budget),borderColor:'#ef4444',borderWidth:1.2,pointRadius:0});
  CH.burn=new Chart(cv.getContext('2d'),{type:'line',data:{labels,datasets:sets},
    options:anChartOpts({interaction:{mode:'index',intersect:false},
      plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:10,boxHeight:2,font:{family:'DM Sans',size:10},color:'#78716c'}},
        tooltip:{filter:c=>c.raw!==null,callbacks:{title:it=>`${it[0].label} ${mkLabel(b.mk).split(' ')[0]}`,label:c=>` ${c.dataset.label}: ${fmt(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{...anTicks,maxTicksLimit:10}},y:{beginAtZero:true,grid:{color:'#f4f3f0'},ticks:{...anMono,callback:anAxisINR}}}})});
}

/* ── D1. Credit cards ── */
const AN_CARD_COL=['#3b82f6','#f59e0b','#7c3aed','#14b8a6','#ef4444','#0ea5e9'];
function renderCardsCard(){
  const el=document.getElementById('an-cards');if(!el)return;
  const{to}=getRangeDates(),c=aeCards(to);
  if(!c.rows.length){el.innerHTML=`<div class="an-card-head"><div><div class="an-card-title">Credit cards</div></div></div><div class="chart-empty" style="height:auto;padding:22px 8px">No credit cards added.</div>`;destroyChart('cardSpend');destroyChart('cardOut');return;}
  const r=mkRange(c.end);
  const util=x=>x.util===null?'<span class="an-muted">no limit</span>':`<div class="cd-util"><i style="width:${Math.min(100,x.util*100).toFixed(1)}%;background:${x.util>.8?'#ef4444':x.util>.3?'#f59e0b':'#22c55e'}"></i></div><span class="num">${anPct(x.util)}</span>`;
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Credit cards</div>
      <div class="an-card-sub">Spending, dues, limits and payments per card · spending for ${mkLabel(c.end)}. Rewards and fees aren't tracked.</div></div></div>
    <div class="an-tbl-wrap"><table class="an-tbl an-tbl-first-nowrap"><thead><tr><th>Card</th><th class="r">Spent (${mkShortLabel(c.end)})</th><th class="r">Outstanding</th><th class="r">Available</th><th style="min-width:130px">Utilisation</th><th class="r">Bill / due</th><th class="r">Last payment</th></tr></thead><tbody>
      ${c.rows.map((x,i)=>`<tr>
        <td><span class="cmp-dot" style="background:${AN_CARD_COL[i%AN_CARD_COL.length]};display:inline-block;margin-right:6px"></span>${esc(x.name)}${x.shared?` <span class="an-muted" title="Shared limit with ${esc(x.group.join(', '))}">· shared</span>`:''}${x.overdue>0.004?` <span class="badge-sm" style="background:#fee2e2;color:#b91c1c">overdue ${fmt(x.overdue)}</span>`:''}</td>
        <td class="r">${x.spendNow>0?anLink({kind:'card',cardId:x.id,from:r.from,to:r.to},`<span class="num">${fmt(x.spendNow)}</span>`):'<span class="num an-muted">₹0.00</span>'}</td>
        <td class="r num" style="color:${x.outstanding>0.004?'#ef4444':'inherit'}">${fmt(x.outstanding)}</td>
        <td class="r num">${x.limit>0?fmt(x.avail):'—'}</td>
        <td><div class="cd-u">${util(x)}</div></td>
        <td class="r an-muted">${x.billDay?`${x.billDay}${ordSuffix(x.billDay)}`:'—'} / ${x.dueDay?`${x.dueDay}${ordSuffix(x.dueDay)}`:'—'}${x.nextDue?`<div style="font-size:.66rem">next ${fmtDMY(x.nextDue)}</div>`:''}</td>
        <td class="r">${x.lastPay?anLink({kind:'cardpay',cardId:x.id},`<span class="num">${fmt(x.lastPay.amount)}</span> <span class="an-muted">${fmtDMY(x.lastPay.date)}</span>`,'All payments to this card'):'<span class="an-muted">none yet</span>'}</td></tr>`).join('')}</tbody></table></div>
    <div class="stack-sm" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px">
      <div><div class="al-l" style="margin-bottom:6px">Spending per month</div><div style="height:180px;position:relative"><canvas id="an-card-spend" aria-label="Spending per card each month"></canvas></div></div>
      <div><div class="al-l" style="margin-bottom:6px">Outstanding at month end</div><div style="height:180px;position:relative"><canvas id="an-card-out" aria-label="Outstanding per card at each month end"></canvas></div></div>
    </div>`;
  const labels=c.months.map(mkShortLabel),col=i=>AN_CARD_COL[i%AN_CARD_COL.length];
  const legend={display:c.rows.length>1,position:'bottom',labels:{boxWidth:8,boxHeight:8,font:{family:'DM Sans',size:10},color:'#78716c'}};
  destroyChart('cardSpend');
  CH.cardSpend=new Chart(document.getElementById('an-card-spend').getContext('2d'),{type:'bar',
    data:{labels,datasets:c.rows.map((x,i)=>({label:x.name,data:x.spend,backgroundColor:col(i)+'cc',borderRadius:3}))},
    options:anClickable(anChartOpts({plugins:{legend,tooltip:{callbacks:{label:t=>` ${t.dataset.label}: ${fmt(t.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:anTicks},y:{beginAtZero:true,grid:{color:'#f4f3f0'},ticks:{...anMono,maxTicksLimit:5,callback:anAxisINR}}}}),
      (i,di)=>{const m=mkRange(c.months[i]);openAnDrill({kind:'card',cardId:c.rows[di].id,from:m.from,to:m.to});})});
  destroyChart('cardOut');
  CH.cardOut=new Chart(document.getElementById('an-card-out').getContext('2d'),{type:'line',
    data:{labels,datasets:c.rows.map((x,i)=>({label:x.name,data:x.outTrend,borderColor:col(i),backgroundColor:col(i),borderWidth:2,pointRadius:3,tension:.25}))},
    options:anChartOpts({plugins:{legend,tooltip:{callbacks:{label:t=>` ${t.dataset.label}: ${fmt(t.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:anTicks},y:{beginAtZero:true,grid:{color:'#f4f3f0'},ticks:{...anMono,maxTicksLimit:5,callback:anAxisINR}}}})});
}

/* ── D2. Roommate settlements ── */
function renderRoommatesCard(){
  const el=document.getElementById('an-roommates');if(!el)return;
  const{to}=getRangeDates(),r=aeRoommates(to);
  const hasAny=r.totalFronted>0.004||r.recovered>0.004||r.youOwe>0.004;
  const maxB=Math.max(1,...r.buckets.map(b=>b.amount));
  el.innerHTML=`
    <div class="an-card-head"><div><div class="an-card-title">Roommate settlements</div>
      <div class="an-card-sub">Money you fronted on split bills and how fast it comes back. Splits aren't recorded per roommate, so this covers all roommates together.</div></div></div>
    ${!hasAny?'<div class="chart-empty" style="height:auto;padding:22px 8px">No split bills yet.</div>':`
    <div class="al-kpis">
      <div class="al-kpi"><span class="al-l">Owed to you</span><b class="num" style="color:${r.owedToYou>0.004?'#166534':'inherit'}">${fmt(r.owedToYou)}</b><span class="al-s">${r.openCount} open bill${r.openCount===1?'':'s'}</span></div>
      <div class="al-kpi"><span class="al-l">You owe</span><b class="num" style="color:${r.youOwe>0.004?'#ef4444':'inherit'}">${fmt(r.youOwe)}</b><span class="al-s">net ${r.net>=0?'+':'−'}${fmt(Math.abs(r.net))}</span></div>
      <div class="al-kpi"><span class="al-l">Fronted · recovered</span><b class="num">${fmt(r.totalFronted)}</b><span class="al-s">${fmt(r.recovered)} paid back, all time</span></div>
      <div class="al-kpi"><span class="al-l">Days to settle</span><b class="num">${r.avgDays===null?'—':r.avgDays.toFixed(1)}</b><span class="al-s">${r.avgDays===null?'no settled bills yet':'average, weighted by amount'}</span></div>
    </div>
    ${r.oldest?`<div class="rm-oldest">Oldest open: <b>${esc(r.oldest.desc)}</b> · ${fmtDMY(r.oldest.date)} · ${r.oldest.days} days · <b class="num">${fmt(r.oldest.out)}</b> still owed</div>`:''}
    <div class="stack-sm" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px">
      <div><div class="al-l" style="margin-bottom:8px">Still owed to you, by age</div>
        <div class="rm-age">${r.buckets.map(b=>`<button type="button" class="rm-bucket"${b.count?` onclick='openAnDrill(${JSON.stringify({kind:'split',bucket:b.i})})'`:' disabled'} title="${b.count?'Show these bills':'Nothing in this range'}">
          <span>${b.label}</span><div><i style="width:${(b.amount/maxB*100).toFixed(1)}%;background:${['#22c55e','#84cc16','#f59e0b','#ef4444'][b.i]}"></i></div><b class="num">${fmt(b.amount)}</b><em>${b.count}</em></button>`).join('')}</div></div>
      <div><div class="al-l" style="margin-bottom:6px">Fronted vs paid back, per month</div><div style="height:170px;position:relative"><canvas id="an-rm-chart" aria-label="Money fronted and paid back each month"></canvas></div></div>
    </div>`}`;
  destroyChart('rm');
  const cv=document.getElementById('an-rm-chart');if(!cv||!r.monthly.length)return;
  CH.rm=new Chart(cv.getContext('2d'),{type:'bar',
    data:{labels:r.monthly.map(m=>mkShortLabel(m.mk)),datasets:[{label:'Fronted',data:r.monthly.map(m=>m.fronted),backgroundColor:'#3b82f6b3',borderRadius:3},{label:'Paid back',data:r.monthly.map(m=>m.recovered),backgroundColor:'#22c55eb3',borderRadius:3}]},
    options:anChartOpts({plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:8,boxHeight:8,font:{family:'DM Sans',size:10},color:'#78716c'}},tooltip:{callbacks:{label:t=>` ${t.dataset.label}: ${fmt(t.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:anTicks},y:{beginAtZero:true,grid:{color:'#f4f3f0'},ticks:{...anMono,maxTicksLimit:5,callback:anAxisINR}}}})});
}
