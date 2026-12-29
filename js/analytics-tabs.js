/* ── Analytics tabs + cards ───────────────────────────────────
   The Analytics page is split into tabs (Overview · Spending · Cash Flow · Accounts · Wealth); the date range and the
   summary tiles stay above them. All numbers come from js/analytics-engine.js. */
const AN_TABS=['overview','spending','cashflow','accounts','wealth'];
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

/* ── Numbers on the Analytics page ──
   Indian digit grouping everywhere (₹12,34,567). Figures on the page are rounded: whole rupees (anINR), or
   short Indian units where space is tight or a round figure says enough (anK: ₹950 · ₹4.5K · ₹61K · ₹4.35L
   · ₹1.2Cr). Hovering shows the exact amount. Chart tooltips and the payments panel show exact amounts. */
const anNumIN=(n,d=0)=>Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
const anCount=n=>anNumIN(n);
const anExact=v=>{const n=Number(v)||0;return`${n<-0.004?'−':''}${fmt(Math.abs(n))}`;};
const anINRs=v=>{const n=Math.round(Number(v)||0);return`${n<0?'−':''}₹${anNumIN(Math.abs(n))}`;};
function anKs(v){
  const n=Number(v)||0,a=Math.abs(n),s=n<0&&a>=0.5?'−':'';
  const units=[[1e7,'Cr'],[1e5,'L'],[1e3,'K']];
  let i=units.findIndex(([u])=>a>=u);
  if(i<0)return Math.round(a)>=1000?`${s}₹1K`:`${s}₹${Math.round(a)}`;
  for(;;){
    const[u,suf]=units[i],x=a/u,d=suf==='K'?(x<10?1:0):(x<10?2:x<100?1:0),r=Math.round(a*10**d/u)/10**d; // half up (toFixed turns 1.95 into 1.9)
    if(i>0&&r*u>=units[i-1][0]){i--;continue;} // ₹99,990 → ₹1L, not ₹100K
    return`${s}₹${r.toLocaleString('en-IN',{maximumFractionDigits:d})}${suf}`;
  }
}
const anTitleAttr=v=>Math.abs(Math.round(Number(v)||0)-(Number(v)||0))>0.004?` title="${anExact(v)}"`:'';
const anINR=v=>`<span class="num"${anTitleAttr(v)}>${anINRs(v)}</span>`;
const anK=v=>`<span class="num" title="${anExact(v)}">${anKs(v)}</span>`;
const anPct=(v,d=0)=>v===null||v===undefined||!isFinite(v)?'—':`${(v*100).toFixed(d)}%`;

/* ── One look for every card and chart ── */
const AN_INK='#1c1917',AN_GRID='#f4f3f0',AN_TICK='#78716c',AN_MUTED='#78716c';
const AN_GOOD='#166534',AN_BAD='#dc2626',AN_WARN='#b45309';           // text: good / bad / watch
const AN_F={good:'#22c55e',bad:'#ef4444',warn:'#f59e0b',none:'#e7e5e4'}; // fills
/* What each colour means, on every tab */
const AN_PAL={income:'#22c55e',spend:'#ef4444',others:'#f97316',debt:'#64748b',invested:'#7c3aed',kept:'#22c55e',
  fixed:'#0891b2',essential:'#3b82f6',discretionary:'#f59e0b',subscription:'#db2777',
  bank:'#3b82f6',cash:'#22c55e',cc:'#f59e0b',shared:'#a855f7',epf:'#b45309',settled:'#94a3b8'};
const AN_SERIES=['#3b82f6','#f59e0b','#7c3aed','#14b8a6','#ef4444','#0ea5e9','#db2777','#64748b'];
const anSignCol=v=>v>0.004?AN_GOOD:v<-0.004?AN_BAD:'inherit';
if(window.Chart){Chart.defaults.font.family="'DM Sans',sans-serif";Chart.defaults.color=AN_MUTED;}
const anTicks={font:{family:'DM Sans',size:10},color:AN_TICK};
const anMono={font:{family:'DM Mono',size:10},color:AN_TICK};
const anChartOpts=(extra={})=>({responsive:true,maintainAspectRatio:false,animation:false,...extra});
const anLegend=(show=true,lines=false)=>({display:show,position:'bottom',labels:{boxWidth:10,boxHeight:lines?2:10,font:{family:'DM Sans',size:10},color:AN_MUTED}});
const anX=(o={})=>({grid:{display:false},...o,ticks:{...anTicks,maxRotation:0,autoSkip:true,...(o.ticks||{})}});
const anY=(o={})=>({grid:{color:AN_GRID},...o,ticks:{...anMono,maxTicksLimit:6,callback:anAxisINR,...(o.ticks||{})}});
const anBar=(label,data,col,extra={})=>({label,data,backgroundColor:col+'cc',borderColor:col,borderWidth:1,borderRadius:3,...extra});
const anLine=(label,data,col,extra={})=>({type:'line',label,data,borderColor:col,backgroundColor:col,borderWidth:2,pointRadius:2.5,tension:.25,...extra});
/* ₹ axis in Indian units (₹950, ₹45K, ₹3.2L, ₹1.5Cr), one unit per axis, decimals just enough to keep
   neighbouring ticks apart */
function anAxisINR(v,i,ticks){
  if(!v)return'₹0';
  const max=Math.max(...ticks.map(t=>Math.abs(t.value))),[unit,suf]=max>=1e7?[1e7,'Cr']:max>=1e5?[1e5,'L']:max>=1e3?[1e3,'K']:[1,''];
  const step=ticks.length>1?Math.abs(ticks[1].value-ticks[0].value)/unit:1;
  let d=0;while(d<3&&Math.abs(Math.round(step*10**d)-step*10**d)>1e-6)d++;
  return`${v<0?'−':''}₹${Number((Math.abs(v)/unit).toFixed(d)).toLocaleString('en-IN',{maximumFractionDigits:d})}${suf}`;
}

const anGo='<svg class="an-go" width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M8 7h9v9"/></svg>';
/* A figure that opens the payments panel */
const anLink=(spec,html,title)=>`<button type="button" class="an-link" onclick='openAnDrill(${JSON.stringify(spec)})' title="${esc(title||'Show what this is made of')}">${html}${anGo}</button>`;
/* "How this is counted": a small ⓘ that opens on click / tap (works on touch, unlike a hover tooltip) */
const anInfo=text=>`<details class="an-info"><summary aria-label="How this is counted" title="How this is counted">i</summary><div class="an-info-pop">${text}</div></details>`;
document.addEventListener('click',e=>{document.querySelectorAll('details.an-info[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;});});
/* Card header: title (+ ⓘ), one short line under it, controls on the right */
const anHead=(title,sub,info,right='')=>`<div class="an-card-head"><div><div class="an-card-title">${title}${info?anInfo(info):''}</div>${sub?`<div class="an-card-sub">${sub}</div>`:''}</div>${right}</div>`;
const anEmpty=msg=>`<div class="chart-empty an-empty">${msg}</div>`;
/* A headline figure: label, value, one muted line; optionally opens its payments */
const anKpi=(label,val,sub,spec,col)=>{
  const inner=`<span class="al-l">${label}</span><b class="num"${col?` style="color:${col}"`:''}>${val}</b>`;
  return`<div class="al-kpi">${spec?anLink(spec,inner):inner}<span class="al-s">${sub||''}</span></div>`;
};
const anRowKeys=`onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}"`;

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
  const col=mo===null?AN_MUTED:mo>=target?AN_GOOD:mo>=3?AN_WARN:AN_BAD;
  const ringCol=r.progress>=1?AN_F.good:r.progress>=.5?AN_F.warn:AN_F.bad;
  const circ=2*Math.PI*34;
  const ring=`<svg class="rw-ring" width="88" height="88" viewBox="0 0 88 88" role="img" aria-label="Emergency fund ${Math.round(r.progress*100)}% of the ${target}-month target">
    <circle cx="44" cy="44" r="34" fill="none" stroke="#efedeb" stroke-width="8"/>
    <circle cx="44" cy="44" r="34" fill="none" stroke="${ringCol}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(circ*r.progress).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 44 44)"/>
    <text x="44" y="48" text-anchor="middle" class="rw-ring-pct">${Math.round(r.progress*100)}%</text></svg>`;
  const basis=r.estimate?'estimated from this month so far':e.months.length>1?`average of ${mkShortLabel(e.months[0])} – ${mkShortLabel(e.months[e.months.length-1])}`:`from ${mkShortLabel(e.months[0])}`;
  const btns=`<div class="tg tg-sm" role="group" aria-label="Emergency fund target">${[3,6,12].map(n=>`<button type="button" class="tp${n===target?' active':''}" onclick="setEmergencyMonths(${n})" aria-pressed="${n===target}">${n} mo</button>`).join('')}</div>`;
  const parts=[['Fixed',e.fixed,AN_PAL.fixed],['Essential',e.essential,AN_PAL.essential],['EMIs',e.debt,AN_PAL.debt],['Discretionary',e.discretionary,AN_PAL.discretionary]];
  const tot=parts.reduce((s,p)=>s+p[1],0);
  const split=tot>0.004?`<div class="rw-split" aria-hidden="true">${parts.map(p=>p[1]>0?`<i style="width:${(p[1]/tot*100).toFixed(2)}%;background:${p[2]};${p[0]==='Discretionary'?'opacity:.35':''}"></i>`:'').join('')}</div>
    <div class="an-leg">${parts.map(p=>`<span${p[0]==='Discretionary'?' title="Not counted in runway"':''}><b style="background:${p[2]};${p[0]==='Discretionary'?'opacity:.35':''}"></b>${p[0]} ${anK(p[1])}</span>`).join('')}</div>`:'';
  el.innerHTML=`
    ${anHead('Financial runway','Months your liquid money covers essentials',`Liquid money (bank + cash − card dues) ÷ essentials a month: fixed + essential spending at your share, plus EMIs (${basis}). Discretionary spending isn't counted.`,btns)}
    ${mo===null?anEmpty('No essential spending recorded yet. Runway needs at least a few days of fixed or essential expenses.'):`
    <div class="rw-main">
      <div><div class="rw-big num" style="color:${col}">${mo>=100?'99+':mo.toFixed(1)}<span>months</span></div>
        <div class="rw-lines">
          <div>${anLink({kind:'accounts',group:'liquid'},`Liquid money <b>${anINR(r.liquid)}</b>`,'Bank + cash − card dues')}</div>
          <div>${anLink({kind:'essentials'},`Essentials <b>${anINR(e.avg)}</b> / month`,'Fixed + essential spending (your share) + EMIs')}</div>
        </div></div>
      ${ring}
    </div>
    <div class="rw-fund">${target}-month fund <b>${anINR(r.target)}</b> · ${r.shortfall>0.004?`<span style="color:${AN_WARN}">${anK(r.shortfall)} to go</span>`:`<span style="color:${AN_GOOD}">fully funded</span>`}</div>
    ${split}
    <div class="rw-trend"><canvas id="an-runway-trend" aria-label="Runway at each month end"></canvas></div>`}
    <button type="button" class="btn-link an-classify" onclick="openCatClassModal()">Classify categories</button>`;
  if(mo!==null)drawRunwayTrend(target);else destroyChart('rwTrend');
}
function drawRunwayTrend(target){
  const pts=aeRunwayTrend();
  destroyChart('rwTrend');
  const cv=document.getElementById('an-runway-trend');if(!cv||pts.length<2){if(cv)cv.parentElement.classList.add('hidden');return;}
  CH.rwTrend=new Chart(cv.getContext('2d'),{
    type:'line',
    data:{labels:pts.map(p=>mkShortLabel(p.mk)),datasets:[
      anLine('Runway',pts.map(p=>p.months===null?null:Math.round(p.months*10)/10),AN_INK,{spanGaps:true,tension:.3}),
      anLine('Target',pts.map(()=>target),AN_F.good,{borderWidth:1.2,borderDash:[4,4],pointRadius:0})]},
    options:anChartOpts({plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c.datasetIndex?` Target: ${c.raw} months`:` Runway: ${c.raw} months`}}},
      scales:{x:anX({ticks:{font:{family:'DM Sans',size:9}}}),y:anY({beginAtZero:true,ticks:{font:{family:'DM Mono',size:9},maxTicksLimit:4,callback:v=>`${v} mo`}})}})
  });
}

/* ── A2. Net worth composition ── */
const AN_ASSET_COL={bank:AN_PAL.bank,cash:AN_PAL.cash,MF:'#7c3aed',Stock:'#0ea5e9',ETF:'#f59e0b',invcash:'#a78bfa',epf:AN_PAL.epf,cardcredit:'#14b8a6'};
const AN_LIAB_COL={cards:'#ef4444',loans:'#be123c',overdrawn:'#f97316'};
function renderCompositionCard(){
  const el=document.getElementById('an-composition');if(!el)return;
  const c=aeComposition();
  const cur=curMK(),prev=aeNetWorthAt(shiftMK(cur,-1)),now=aeNetWorthAt(cur);
  const hasPrev=aeFirstMK()<cur,chg=now.total-prev.total;
  const row=(g,col,side)=>`<button type="button" class="cmp-row" onclick='openAnDrill(${JSON.stringify({kind:'accounts',group:g.key})})' title="Show the accounts">
      <span class="cmp-dot" style="background:${col}"></span><span class="cmp-name">${esc(g.label)}</span>
      <span class="cmp-pct">${side==='a'&&c.totA>0?Math.round(g.total/c.totA*100)+'%':''}</span><span class="cmp-amt">${anINR(g.total)}</span></button>`;
  const max=Math.max(c.totA,c.totL,1);
  el.innerHTML=`
    ${anHead('Net worth composition','What you own and owe today','Investments at today\'s prices. Click a row or a slice to see its accounts.')}
    ${!c.assets.length&&!c.liabilities.length?anEmpty('Add accounts or balances to see what your net worth is made of.'):`
    <div class="cmp-top">
      <div class="cmp-donut"><canvas id="an-comp-donut" aria-label="Assets by type"></canvas></div>
      <div class="cmp-list">${c.assets.map(g=>row(g,AN_ASSET_COL[g.key]||'#a8a29e','a')).join('')}</div>
    </div>
    <div class="cmp-bars">
      <div class="cmp-bar"><span>Assets</span><div><i style="width:${(c.totA/max*100).toFixed(2)}%;background:${AN_F.good}"></i></div><b>${anINR(c.totA)}</b></div>
      <div class="cmp-bar"><span>Liabilities</span><div><i style="width:${(c.totL/max*100).toFixed(2)}%;background:${AN_F.bad}"></i></div><b>${anINR(c.totL)}</b></div>
    </div>
    ${c.liabilities.length?`<div class="cmp-list cmp-liab">${c.liabilities.map(g=>row(g,AN_LIAB_COL[g.key]||'#ef4444','l')).join('')}</div>`:''}
    <div class="cmp-net">Net worth <b style="color:${c.netWorth>=0?AN_GOOD:AN_BAD}">${anINR(c.netWorth)}</b>
      ${hasPrev?`<span class="cmp-chg" title="Change since the end of last month. Last month counts investments at what you paid, so part of this can be market gains.">${chg>=0?'▲':'▼'} ${anK(Math.abs(chg))} since last month end</span>`:''}</div>`}`;
  destroyChart('compDonut');
  const cv=document.getElementById('an-comp-donut');if(!cv)return;
  CH.compDonut=new Chart(cv.getContext('2d'),{
    type:'doughnut',
    data:{labels:c.assets.map(g=>g.label),datasets:[{data:c.assets.map(g=>g.total),backgroundColor:c.assets.map(g=>AN_ASSET_COL[g.key]||'#a8a29e'),borderColor:'#fff',borderWidth:2,hoverOffset:4}]},
    options:anClickable({cutout:'64%',animation:false,responsive:true,maintainAspectRatio:true,
      plugins:{legend:{display:false},tooltip:{callbacks:{label:x=>` ${anExact(x.raw)} · ${c.totA>0?Math.round(x.raw/c.totA*100):0}%`}}}},
      i=>openAnDrill({kind:'accounts',group:c.assets[i].key}))
  });
}

/* ── A3. Where your income goes ── */
const AN_ALLOC=[['spend','Personal spending'],['others','Paid for others'],['debt','EMIs'],['invested','Invested'],['kept','Kept as cash']];
function renderAllocCard(){
  const el=document.getElementById('an-alloc');if(!el)return;
  const{from,to}=getRangeDates(),f=aeFlows(from,to),s=aeAllocSeries(from,to);
  const prevRow=s.rows.length>1?s.rows[s.rows.length-2]:null,last=s.rows[s.rows.length-1];
  const delta=(a,b)=>a===null||b===null||a===undefined||b===undefined?'':`${a>=b?'▲':'▼'} ${Math.abs((a-b)*100).toFixed(1)} pts · `;
  el.innerHTML=`
    ${anHead('Where your income goes',`Income split into spending, EMIs, investing and cash kept${s.extended?' · last 6 months':''}`,'Only your share of split bills counts as spending; money roommates pay back isn\'t income. Invested = money moved from a bank or cash into investments, less money taken back out. Click a bar to see its payments.')}
    <div class="al-kpis">
      ${anKpi('Income',anINR(f.income),'this period',f.income>0?{kind:'alloc',bucket:'income',from,to}:null)}
      ${anKpi('Savings rate',anPct(f.savingsRate,1),'kept + invested')}
      ${anKpi('Invested',anPct(f.investRate,1),anK(f.invested),Math.abs(f.invested)>0.004?{kind:'alloc',bucket:'invested',from,to}:null)}
      ${anKpi('Spent',anPct(f.spendRatio,1),anK(f.spend+f.others),f.spend+f.others>0?{kind:'alloc',bucket:'spend',from,to}:null)}
      ${anKpi(last?mkShortLabel(last.mk):'Latest month',anPct(last?last.savingsRate:null,1),`${prevRow?delta(last.savingsRate,prevRow.savingsRate):''}3-mo avg ${anPct(last?last.rolling:null,1)}`)}
    </div>
    <div class="al-chart"><canvas id="an-alloc-chart" aria-label="Income split by month"></canvas>
      <div id="an-alloc-empty" class="chart-empty hidden">No income or spending recorded in these months</div></div>`;
  const has=s.rows.some(r=>r.income||r.spend||r.invested||r.debt||r.others);
  document.getElementById('an-alloc-empty').classList.toggle('hidden',has);
  document.getElementById('an-alloc-chart').classList.toggle('hidden',!has);
  destroyChart('alloc');
  if(!has)return;
  CH.alloc=new Chart(document.getElementById('an-alloc-chart').getContext('2d'),{
    type:'bar',
    data:{labels:s.rows.map(r=>mkShortLabel(r.mk)),datasets:[
      ...AN_ALLOC.map(([k,label])=>anBar(label,s.rows.map(r=>r[k]),AN_PAL[k],{key:k,stack:'a'})),
      anLine('Income',s.rows.map(r=>r.income),AN_INK,{key:'income',pointRadius:3,order:-1})]},
    options:anClickable(anChartOpts({
      plugins:{legend:anLegend(),
        tooltip:{mode:'index',intersect:false,callbacks:{
          label:c=>{const r=s.rows[c.dataIndex],v=c.raw;return` ${c.dataset.label}: ${anExact(v)}${c.dataset.key!=='income'&&r.income>0?` (${Math.round(v/r.income*100)}%)`:''}`;},
          footer:items=>{const r=s.rows[items[0].dataIndex];return r.savingsRate===null?'No income this month':`Savings rate ${anPct(r.savingsRate,1)} · 3-month ${anPct(r.rolling,1)}`;}}}},
      scales:{x:anX({stacked:true}),y:anY({stacked:true})}}),
      (i,di)=>{const ds=CH.alloc.data.datasets[di];if(!ds||ds.key==='kept')return;const{from:f2,to:t2}=mkRange(s.rows[i].mk);openAnDrill({kind:'alloc',bucket:ds.key,from:f2,to:t2,mk:s.rows[i].mk});})
  });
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

/* ════ Spending tab ════ */
function renderAnalyticsSpending(){
  renderSpendCalendar();
  renderClassCard();
  renderWeekdayCard();
  renderCatChangeCard();
  renderCommitCard();
}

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
    return`<button type="button" class="hm-c hm-${level(v.amt)}" title="${fmtDMY(d)} · ${anExact(v.amt)} · ${v.n} payment${v.n===1?'':'s'}" aria-label="${fmtDMY(d)}: ${anExact(v.amt)}" onclick='openAnDrill(${JSON.stringify({kind:'alloc',bucket:'spend',from:d,to:d})})'>${big?`<i>${Number(d.slice(8))}</i><b>${anKs(v.amt)}</b>`:''}</button>`;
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
    ${anHead('Spending calendar',anCalView==='year'?`12 months to ${mkLabel(end)}`:mkLabel(end),'Your personal spending each day, at your share (EMIs and saving left out). Colours split the days you spent on into four equal groups. Click a day to see its payments.',
      `<div class="tg tg-sm" role="group" aria-label="Calendar view"><button type="button" class="tp${anCalView==='month'?' active':''}" onclick="setCalView('month')">Month</button><button type="button" class="tp${anCalView==='year'?' active':''}" onclick="setCalView('year')">Year</button></div>`)}
    ${grid}
    <div class="hm-foot">
      <div class="hm-leg"><span>No data</span>${sw('hm-nd')}<span>No spend</span>${sw('hm-0')}<span>Less</span>${sw('hm-1')}${sw('hm-2')}${sw('hm-3')}${sw('hm-4')}<span>More</span></div>
      ${st?`<div class="hm-stats">
        <span>Typical day <b>${anINR(st.median)}</b></span>
        <span title="Half of all days fall in this range">Middle half <b>${anK(st.p25)} – ${anK(st.p75)}</b></span>
        <span>Average <b>${anINR(st.avg)}</b></span>
        <span>No-spend days <b class="num">${anCount(st.zeroDays)} / ${anCount(st.days)}</b></span>
        ${st.maxDay?`<span>${anLink({kind:'alloc',bucket:'spend',from:st.maxDay,to:st.maxDay},`Highest <b>${anINR(st.max)}</b> · ${fmtDMY(st.maxDay)}`)}</span>`:''}
      </div>`:''}
    </div>`;
}

/* ── B2. Fixed, EMIs, essential, discretionary ── */
const AN_CLASSES=[['fixed','Fixed'],['debt','EMIs'],['essential','Essential'],['discretionary','Discretionary']];
function renderClassCard(){
  const el=document.getElementById('an-classes');if(!el)return;
  const{from,to}=getRangeDates(),s=aeClassSeries(from,to),f=aeFlows(from,to);
  const tot=f.fixed+f.debt+f.essential+f.discretionary;
  const last=s.rows[s.rows.length-1],prev=s.rows.length>1?s.rows[s.rows.length-2]:null;
  const chg=k=>{if(!prev)return'';const v=r=>k.split('+').reduce((s,x)=>s+r[x],0),d=v(last)-v(prev);return Math.abs(d)<0.5?`same as ${mkShortLabel(prev.mk)}`:`${d>0?'▲':'▼'} ${anK(Math.abs(d))} vs ${mkShortLabel(prev.mk)}`;};
  const pc=v=>tot>0?anPct(v/tot):'—';
  el.innerHTML=`
    ${anHead('Fixed vs variable',`Commitments against day-to-day spending${s.extended?' · last 6 months':''}`,'Fixed = categories you classed as fixed, plus anything a recurring rule logs. EMIs = loan payments. Essential and discretionary come from your category classes. Your share of split bills.')}
    <div class="al-kpis">
      ${anKpi('Fixed + EMIs',pc(f.fixed+f.debt),`of spending · ${chg('fixed+debt')}`)}
      ${anKpi('Discretionary',pc(f.discretionary),chg('discretionary'))}
      ${anKpi('Committed income',f.income>0?anPct((f.fixed+f.debt)/f.income):'—','fixed + EMIs ÷ income')}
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
    data:{labels:s.rows.map(r=>mkShortLabel(r.mk)),datasets:AN_CLASSES.map(([k,label])=>anBar(label,s.rows.map(r=>r[k]),AN_PAL[k],{key:k,stack:'c'}))},
    options:anClickable(anChartOpts({
      plugins:{legend:anLegend(),
        tooltip:{mode:'index',intersect:false,callbacks:{label:c=>{const r=s.rows[c.dataIndex];return` ${c.dataset.label}: ${anExact(c.raw)}${r.total>0?` (${Math.round(c.raw/r.total*100)}%)`:''}`;},
          footer:it=>{const r=s.rows[it[0].dataIndex];return`Total ${anExact(r.total)}${r.income>0?` · committed ${anPct((r.fixed+r.debt)/r.income)} of income`:''}`;}}}},
      scales:{x:anX({stacked:true}),y:anY({stacked:true})}}),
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
    ${anHead('Weekday vs weekend',w?anRangeLabel(w.from,w.to):'','Average personal spending per day of the week: everything spent on that weekday ÷ how many of that weekday the range had (days without spending count). Click a bar for its payments.')}
    ${!w?anEmpty('No spending recorded in this range yet.'):`
    <div class="al-kpis">
      ${anKpi('Weekday',anINR(w.weekday),`a day · ${anCount(w.wkDays)} days`)}
      ${anKpi('Weekend',anINR(w.weekend),`a day${diff===null?'':` · ${diff>=0?'+':''}${Math.round(diff*100)}% vs weekdays`}`)}
    </div>
    <div class="al-chart" style="height:170px"><canvas id="an-weekday-chart" aria-label="Average spending by weekday"></canvas></div>
    ${w.cats.length?`<table class="an-tbl"><thead><tr><th>Category</th><th class="r">Weekday / day</th><th class="r">Weekend / day</th></tr></thead><tbody>
      ${w.cats.map(c=>`<tr><td>${esc(c.cat)}</td><td class="r">${anINR(c.weekday)}</td><td class="r"${c.weekend>c.weekday*1.25?` style="color:${AN_WARN}"`:''}>${anINR(c.weekend)}</td></tr>`).join('')}</tbody></table>`:''}`}`;
  destroyChart('weekday');if(!w)return;
  CH.weekday=new Chart(document.getElementById('an-weekday-chart').getContext('2d'),{
    type:'bar',
    data:{labels:AN_WD_ORDER.map(i=>AN_WD[i]),datasets:[{data:AN_WD_ORDER.map(i=>w.avg[i]),backgroundColor:AN_WD_ORDER.map(i=>i===0||i===6?AN_PAL.discretionary+'cc':AN_PAL.essential+'cc'),borderRadius:3}]},
    options:anClickable(anChartOpts({plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>{const i=AN_WD_ORDER[c.dataIndex];return` ${anExact(c.raw)} a day · ${anExact(w.total[i])} over ${w.count[i]} ${AN_WD_FULL[i]}s`;}}}},
      scales:{x:anX(),y:anY()}}),
      i=>openAnDrill({kind:'wday',wd:AN_WD_ORDER[i],from:w.from,to:w.to}))
  });
}

/* ── B3. Category change ── */
function renderCatChangeCard(){
  const el=document.getElementById('an-catchg');if(!el)return;
  const{from,to}=getRangeDates(),c=aeCategoryChange(from,to);
  const lbl=r=>anRangeLabel(r.from,r.to);
  const head=c.partial?`${mkShortLabel(c.mk)} so far vs the same days of ${mkShortLabel(c.prevMK)}`:`${mkShortLabel(c.mk)} vs ${mkShortLabel(c.prevMK)}`;
  const pct=p=>p===null?'<span class="an-muted">new</span>':`${p>=0?'+':''}${Math.round(p*100)}%`;
  const col=v=>v>0.5?AN_WARN:v<-0.5?AN_GOOD:'inherit';
  el.innerHTML=`
    ${anHead('Category changes',head,`Personal spending at your share: ${lbl(c.cur)} against ${lbl(c.prev)}. A month still running is compared with the same number of days, not a full month. Fastest growing needs at least ₹500 before; steadiest varies least over the last 6 complete months. Click a row for its payments.`)}
    ${!c.rows.length?anEmpty('No personal spending in these two periods.'):`
    <div class="cc-chips">
      ${c.grow?`<span class="cc-chip up">▲ Fastest growing <b>${esc(c.grow.cat)}</b> +${anK(c.grow.change)}${c.grow.pct!==null?` (${pct(c.grow.pct)})`:''}</span>`:''}
      ${c.stable?`<span class="cc-chip ok" title="Least variation over the last 6 complete months">● Steadiest <b>${esc(c.stable.cat)}</b> ~${anK(c.stable.mean)} / month</span>`:''}
    </div>
    <div class="an-tbl-wrap"><table class="an-tbl an-tbl-click"><thead><tr><th>Category</th><th class="r">${mkShortLabel(c.prevMK)}</th><th class="r">${mkShortLabel(c.mk)}</th><th class="r">Change</th><th class="r">%</th>${c.avgMonths?`<th class="r" title="Average of the ${c.avgMonths} complete months before ${mkShortLabel(c.mk)}">${c.avgMonths}-mo avg</th>`:''}</tr></thead><tbody>
      ${c.rows.slice(0,12).map(r=>`<tr tabindex="0" role="button" aria-label="${esc(r.cat)}: show payments" onclick='openAnDrill(${JSON.stringify({kind:'cat',cat:r.cat,from:c.cur.from,to:c.cur.to})})' ${anRowKeys}>
        <td>${esc(r.cat)}</td><td class="r">${anINR(r.before)}</td><td class="r">${anINR(r.now)}</td>
        <td class="r" style="color:${col(r.change)}">${r.change>0?'+':''}${anINR(r.change)}</td><td class="r num" style="color:${col(r.change)}">${pct(r.pct)}</td>
        ${c.avgMonths?`<td class="r an-muted">${anINR(r.avg3)}</td>`:''}</tr>`).join('')}</tbody></table></div>`}`;
}

/* ── B5. Recurring commitments ── */
const AN_COMMIT_KIND={subscription:['Subscription',AN_PAL.subscription],fixed:['Fixed',AN_PAL.fixed],emi:['EMI',AN_PAL.debt],sip:['SIP',AN_PAL.invested]};
function renderCommitCard(){
  const el=document.getElementById('an-commit');if(!el)return;
  const c=aeCommitments(),{to}=getRangeDates(),h=aeRecurringHistory(to);
  const freq={monthly:'a month',weekly:'a week',daily:'a day'};
  const badge=k=>`<span class="badge-sm" style="background:${AN_COMMIT_KIND[k][1]}1f;color:${AN_COMMIT_KIND[k][1]}">${AN_COMMIT_KIND[k][0]}</span>`;
  el.innerHTML=`
    ${anHead('Recurring commitments','What goes out every month','Active recurring payments (your share; weekly ×52÷12, daily ×365÷12), loan EMIs still running and ongoing SIPs. Subscriptions are told apart by name or category.',
      '<button type="button" class="btn-g an-btn-sm" onclick="openRecurringModal()">Manage recurring</button>')}
    ${!c.items.length?anEmpty('No recurring payments, EMIs or SIPs yet.'):`
    <div class="al-kpis">
      ${anKpi('Spending commitments',anINR(c.spendMonthly),`a month · ${anK(c.spendMonthly*12)} a year`)}
      ${anKpi('Subscriptions',anINR(c.subs),`a month · ${anK(c.subs*12)} a year`)}
      ${anKpi('Other fixed + EMIs',anINR(c.fixed+c.emi),'a month')}
      ${anKpi('SIPs',anINR(c.sip),'a month · investing')}
    </div>
    <div class="stack-sm cm-grid">
      <div class="an-tbl-wrap"><table class="an-tbl"><thead><tr><th>Commitment</th><th class="r">Each</th><th class="r">Per month</th><th class="r">Next</th></tr></thead><tbody>
        ${c.items.map(i=>`<tr><td><div class="cm-name">${esc(i.name)} ${badge(i.kind)}${i.forOthers?' <span class="an-muted" title="Paid for others">· for others</span>':''}</div></td>
          <td class="r">${anINR(i.each)} <span class="an-muted">${freq[i.freq]||''}</span></td><td class="r">${anINR(i.monthly)}</td><td class="r an-muted">${i.next?fmtDMY(i.next):'—'}</td></tr>`).join('')}</tbody></table></div>
      <div>
        <div class="al-l" style="margin-bottom:6px">Next 30 days</div>
        ${c.upcoming.length?`<div class="cm-up">${c.upcoming.map(i=>`<div><span class="an-muted">${fmtDMY(i.next)}</span><span class="cm-up-n">${esc(i.name)}</span><b>${anINR(i.each)}</b></div>`).join('')}</div>`:'<div class="an-muted" style="font-size:.78rem">Nothing due in the next 30 days.</div>'}
        <div class="al-l" style="margin:12px 0 6px">Paid each month</div>
        <div style="height:130px;position:relative"><canvas id="an-commit-chart" aria-label="Recurring payments, EMIs and SIPs paid each month"></canvas></div>
      </div>
    </div>`}`;
  destroyChart('commit');
  const cv=document.getElementById('an-commit-chart');if(!cv||!h.length)return;
  CH.commit=new Chart(cv.getContext('2d'),{
    type:'bar',
    data:{labels:h.map(r=>mkShortLabel(r.mk)),datasets:[['rec','Recurring',AN_PAL.fixed],['emi','EMIs',AN_PAL.debt],['sip','SIPs',AN_PAL.invested]].map(([k,l,col])=>anBar(l,h.map(r=>r[k]),col,{stack:'r'}))},
    options:anChartOpts({plugins:{legend:anLegend(),tooltip:{mode:'index',intersect:false,callbacks:{label:c=>` ${c.dataset.label}: ${anExact(c.raw)}`}}},
      scales:{x:anX({stacked:true}),y:anY({stacked:true,ticks:{maxTicksLimit:4}})}})
  });
}

/* ════ Cash Flow + Accounts ════ */
function renderAnalyticsAccounts(){
  renderBurnCard();
  renderCatBudgetCard();
  renderBanksCard();
  renderCardsCard();
  renderRoommatesCard();
}
const AN_STATUS={over:['Over budget',AN_F.bad,AN_BAD],likely:['Likely over',AN_F.warn,AN_WARN],ok:['On track',AN_F.good,AN_GOOD]};

/* ── C2. Budget burn rate ── */
function renderBurnCard(){
  const el=document.getElementById('an-burn');if(!el)return;
  const{to}=getRangeDates(),b=aeBurnRate(to);
  const over=b.budget>0&&b.projected>b.budget,diff=b.budget-b.projected;
  const dayTxt=!b.asOf?'not started yet':b.complete?`all ${b.totalDays} days`:`day ${b.elapsed} of ${b.totalDays}`;
  el.innerHTML=`
    ${anHead('Budget burn rate',`${mkLabel(b.mk)} · ${dayTxt}`,'Spending as your budgets count it (your share). Projection: fixed costs and EMIs as already paid, the rest at its pace so far.')}
    ${!b.asOf?anEmpty('This month cycle hasn\'t started yet.'):`
    <div class="al-kpis">
      ${anKpi('Spent so far',anINR(b.spent),b.budget>0?`${anPct(b.spent/b.budget)} of ${anK(b.budget)}`:'no monthly budget set',{kind:'budget',from:b.from,to:b.asOf})}
      ${b.budget>0&&!b.complete?anKpi('Ideal by today',anINR(b.ideal),b.spent<=b.ideal?`${anK(b.ideal-b.spent)} under pace`:`<span style="color:${AN_WARN}">${anK(b.spent-b.ideal)} ahead of pace</span>`):''}
      ${anKpi(b.complete?'Month total':'Projected',anINR(b.projected),b.complete?'cycle complete':'at the current pace',null,over?AN_BAD:null)}
      ${b.budget>0?anKpi(b.complete?'Result':'Expected',anINR(Math.abs(diff)),diff>=0?'under budget':'over budget',null,diff>=0?AN_GOOD:AN_BAD):''}
    </div>
    <div class="al-chart" style="height:220px"><canvas id="an-burn-chart" aria-label="Cumulative spending against the budget"></canvas></div>
    ${b.budget<=0?'<div class="al-note">Set a monthly budget (Dashboard → Monthly Budget → Edit budgets) to compare against an ideal pace.</div>':''}`}`;
  destroyChart('burn');
  const cv=document.getElementById('an-burn-chart');if(!cv)return;
  const labels=[],act=[],ideal=[],proj=[];
  for(let i=0;i<b.totalDays;i++){
    const d=aeAddDays(b.from,i);labels.push(Number(d.slice(8)));
    act.push(i<b.series.length?b.series[i].cum:null);
    ideal.push(b.budget>0?aeR2(b.budget*(i+1)/b.totalDays):null);
    proj.push(!b.complete&&i>=b.elapsed-1?aeR2(b.spent+(b.projected-b.spent)*(i-(b.elapsed-1))/Math.max(1,b.totalDays-b.elapsed)):null);
  }
  const sets=[anLine('Spent',act,AN_INK,{backgroundColor:'rgba(28,25,23,.06)',fill:true,pointRadius:0,tension:.2})];
  if(!b.complete)sets.push(anLine('Projected',proj,over?AN_F.bad:AN_MUTED,{borderDash:[5,4],borderWidth:1.8,pointRadius:0}));
  if(b.budget>0)sets.push(anLine('Ideal pace',ideal,AN_F.good,{borderDash:[3,3],borderWidth:1.4,pointRadius:0}),anLine('Budget',labels.map(()=>b.budget),AN_F.bad,{borderWidth:1.2,pointRadius:0}));
  CH.burn=new Chart(cv.getContext('2d'),{type:'line',data:{labels,datasets:sets},
    options:anChartOpts({interaction:{mode:'index',intersect:false},
      plugins:{legend:anLegend(true,true),
        tooltip:{filter:c=>c.raw!==null,callbacks:{title:it=>`${it[0].label} ${mkLabel(b.mk).split(' ')[0]}`,label:c=>` ${c.dataset.label}: ${anExact(c.raw)}`}}},
      scales:{x:anX({ticks:{maxTicksLimit:10}}),y:anY({beginAtZero:true})}})});
}

/* ── Category budgets: one ring per budget ──
   The ring fills with what's spent (green on track, amber likely over, red over); the faint part runs on to
   the month-end projection; the tick marks where an even pace would be today; an inner red arc shows how
   far past the budget it went. */
function anBudgetRing(c,pace){
  const S=84,cx=S/2,R=33,C=2*Math.PI*R,p=c.budget>0?c.spent/c.budget:0,pp=c.budget>0?c.projected/c.budget:0;
  const st=AN_STATUS[c.status],col=st[1];
  const arc=(r,a,b,stroke,w,op=1)=>{const L=2*Math.PI*r;return b>a+0.001?`<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${op}" stroke-dasharray="${(L*(b-a)).toFixed(2)} ${L.toFixed(2)}" stroke-dashoffset="${(-L*a).toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>`:'';};
  let tick='';
  if(pace!==null){const th=pace*2*Math.PI-Math.PI/2,x=r=>(cx+r*Math.cos(th)).toFixed(2),y=r=>(cx+r*Math.sin(th)).toFixed(2);
    tick=`<line x1="${x(R-7)}" y1="${y(R-7)}" x2="${x(R+7)}" y2="${y(R+7)}" stroke="${AN_INK}" stroke-width="2" stroke-linecap="round"/>`;}
  return`<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" aria-hidden="true">
    <circle cx="${cx}" cy="${cx}" r="${R}" fill="none" stroke="#efedeb" stroke-width="9"/>
    ${arc(R,Math.min(p,1),Math.min(pp,1),col,9,.3)}${arc(R,0,Math.min(p,1),col,9)}${p>1?arc(R-9,0,Math.min(p-1,1),AN_F.bad,4,.9):''}${tick}
    <text x="${cx}" y="${cx+5}" text-anchor="middle" class="bg-pct" fill="${st[2]}">${p>=10?'999+':Math.round(p*100)}%</text></svg>`;
}
function renderCatBudgetCard(){
  const el=document.getElementById('an-catbud');if(!el)return;
  const{to}=getRangeDates(),b=aeBurnRate(to);
  const right='<button type="button" class="btn-g an-btn-sm" onclick="openBudgetModal()">Edit budgets</button>';
  if(!b.cats.length){el.innerHTML=anHead('Category budgets',mkLabel(b.mk),'',right)+anEmpty('No category budgets set yet.');return;}
  const pace=b.asOf&&!b.complete?b.elapsed/b.totalDays:null;
  const n=k=>b.cats.filter(c=>c.status===k).length;
  const tiles=b.cats.map(c=>{
    const left=c.budget-c.spent,st=AN_STATUS[c.status];
    const tip=`${c.cat} · ${anExact(c.spent)} of ${anExact(c.budget)}${b.complete?'':` · on pace for ${anExact(c.projected)}`} · ${st[0]}`;
    return`<button type="button" class="bg-tile" title="${esc(tip)}" aria-label="${esc(tip)}. Show payments" onclick='openAnDrill(${JSON.stringify({kind:'budget',cat:c.cat,from:b.from,to:b.asOf||b.from})})'>
      ${anBudgetRing(c,pace)}
      <span class="bg-name">${esc(c.cat)}</span>
      <span class="bg-left num" style="color:${left<-0.004?AN_BAD:AN_MUTED}">${left<-0.004?`${anKs(-left)} over`:`${anKs(left)} left`}</span></button>`;
  }).join('');
  el.innerHTML=`
    ${anHead('Category budgets',`${mkLabel(b.mk)}${b.asOf?` · day ${b.elapsed} of ${b.totalDays}`:''}`,'Each ring is one category budget for this month cycle, as your budgets count it (your share). Solid = spent · faint = projected month end · tick = an even pace today · inner red arc = past the budget. Click a ring for its payments.',right)}
    <div class="bg-sum">
      ${[['over','over'],['likely','at risk'],['ok','on track']].map(([k,l])=>n(k)?`<span><i style="background:${AN_STATUS[k][1]}"></i><b class="num">${n(k)}</b> ${l}</span>`:'').join('')}
      <span class="bg-key"><i class="bg-k-solid"></i>spent<i class="bg-k-faint"></i>projected${pace!==null?'<i class="bg-k-tick"></i>today\'s pace':''}</span>
    </div>
    <div class="bg-grid">${tiles}</div>`;
}

/* ── Bank accounts & cash ── */
function anSpark(vals,col){
  if(vals.length<2)return'';
  const W=120,H=28,lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;
  const pts=vals.map((v,i)=>[(i/(vals.length-1)*W).toFixed(1),(H-3-(v-lo)/span*(H-6)).toFixed(1)]);
  const line=pts.map(p=>p.join(',')).join(' ');
  return`<svg class="bk-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <polygon points="0,${H} ${line} ${W},${H}" fill="${col}" fill-opacity=".12"/>
    <polyline points="${line}" fill="none" stroke="${col}" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <circle cx="${pts[pts.length-1][0]}" cy="${pts[pts.length-1][1]}" r="2.6" fill="${col}"/></svg>`;
}
function renderBanksCard(){
  const el=document.getElementById('an-banks');if(!el)return;
  const{from,to}=getRangeDates(),r=aeBanks(from,to);
  if(!r.rows.length){el.innerHTML=anHead('Bank accounts & cash')+anEmpty('No bank accounts or cash entries yet.');destroyChart('bankSize');return;}
  const col=(x,i)=>x.kind==='cash'?AN_PAL.cash:AN_SERIES[i%AN_SERIES.length];
  r.rows.forEach((x,i)=>x.col=col(x,i));
  const maxIO=Math.max(1,...r.rows.map(x=>Math.max(x.inAmt,x.outAmt)));
  const io=(x,dir)=>{const v=dir==='in'?x.inAmt:x.outAmt;
    const inner=`<span>${dir==='in'?'In':'Out'}</span><div><i style="width:${(v/maxIO*100).toFixed(1)}%;background:${dir==='in'?AN_F.good:AN_F.bad}"></i></div><b>${anK(v)}</b>`;
    return v>0.004?`<button type="button" class="bk-io-row" onclick='openAnDrill(${JSON.stringify({kind:'bank',key:x.key,dir})})' title="Show money ${dir==='in'?'in':'out'}">${inner}</button>`:`<div class="bk-io-row is-off">${inner}</div>`;};
  const months=r.months.map(mkShortLabel);
  const tiles=r.rows.map(x=>`
    <div class="bk-tile">
      <div class="bk-top"><span class="cmp-dot" style="background:${x.col}"></span><span class="bk-name" title="${esc(x.name)}">${esc(x.name)}</span>${x.inNW?'':'<span class="badge-sm" style="background:#f4f3f0;color:#78716c" title="Not counted in net worth">not in net worth</span>'}</div>
      <div class="bk-bal" style="color:${x.bal<-0.004?AN_BAD:AN_INK}">${anINR(x.bal)}</div>
      <div title="Balance at each month end: ${esc(x.trend.map((v,i)=>`${months[i]} ${anINRs(v)}`).join(' · '))}">${anSpark(x.trend,x.col)}</div>
      <div class="bk-io">${io(x,'in')}${io(x,'out')}</div>
      <div class="bk-foot"><span><b class="num">${anCount(x.n)}</b> entries</span>${x.pays?`<span title="${anCount(x.pays)} payments · largest ${anExact(x.payMax)}">avg payment <b>${anK(x.payAvg)}</b></span>`:''}</div>
    </div>`).join('');
  // where each account's money went: darker = a bigger share of that account's money out
  const outRows=r.rows.filter(x=>x.outAmt>0.004);
  const lvl=s=>s<=0?0:s<.05?1:s<.15?2:s<.3?3:s<.5?4:5;
  const grid=outRows.length&&r.groups.length?`
    <div class="al-l" style="margin:4px 0 6px">Where the money went</div>
    <div class="an-tbl-wrap"><table class="bk-mx"><thead><tr><th></th>${r.groups.map(g=>`<th title="${esc(g)}"><span>${esc(g)}</span></th>`).join('')}</tr></thead><tbody>
      ${outRows.map(x=>`<tr><th><span class="cmp-dot" style="background:${x.col}"></span>${esc(x.name)}</th>${x.cells.map((v,j)=>{const s=v/x.outAmt,g=r.groups[j];
        return v>0.004?`<td><button type="button" class="bk-c bk-l${lvl(s)}" title="${esc(`${x.name} → ${g}: ${anExact(v)} · ${Math.round(s*100)}% of its money out`)}" onclick='openAnDrill(${JSON.stringify({kind:'bank',key:x.key,dir:'out',group:g})})'>${anKs(v)}</button></td>`:'<td><span class="bk-c bk-l0"></span></td>';}).join('')}</tr>`).join('')}
    </tbody></table></div>`:'';
  const payRows=r.rows.filter(x=>x.pays);
  el.innerHTML=`
    ${anHead('Bank accounts & cash',`${anRangeLabel(from,to)} · balances today`,'In and out count everything that moved the balance in this range, transfers between your own accounts included. Entries = everything that touched the account. Payments = expenses paid from it. Card bills = transfers to a credit card. The line shows the balance at each month end. Click any bar or square for its entries.')}
    <div class="bk-grid">${tiles}</div>
    ${grid}
    ${payRows.length?`<div class="al-l" style="margin:4px 0 6px">Payment sizes</div><div style="height:170px;position:relative"><canvas id="an-bank-size" aria-label="How many payments of each size each account made"></canvas></div>`:''}`;
  destroyChart('bankSize');
  const cv=document.getElementById('an-bank-size');if(!cv)return;
  CH.bankSize=new Chart(cv.getContext('2d'),{type:'bar',
    data:{labels:AE_SIZES.map(s=>s[2]),datasets:payRows.map(x=>anBar(x.name,x.sizes,x.col,{key:x.key}))},
    options:anClickable(anChartOpts({plugins:{legend:anLegend(payRows.length>1),tooltip:{callbacks:{label:t=>` ${t.dataset.label}: ${anCount(t.raw)} payment${t.raw===1?'':'s'}`}}},
      scales:{x:anX(),y:anY({beginAtZero:true,ticks:{precision:0,maxTicksLimit:5,callback:v=>anCount(v)}})}}),
      (i,di)=>openAnDrill({kind:'bank',key:payRows[di].key,dir:'out',size:i}))});
}

/* ── D1. Credit cards ── */
function renderCardsCard(){
  const el=document.getElementById('an-cards');if(!el)return;
  const{to}=getRangeDates(),c=aeCards(to);
  if(!c.rows.length){el.innerHTML=anHead('Credit cards')+anEmpty('No credit cards added.');destroyChart('cardSpend');destroyChart('cardOut');return;}
  const r=mkRange(c.end),col=i=>AN_SERIES[i%AN_SERIES.length];
  const util=x=>x.util===null?'<span class="an-muted">no limit</span>':`<div class="cd-util"><i style="width:${Math.min(100,x.util*100).toFixed(1)}%;background:${x.util>.8?AN_F.bad:x.util>.3?AN_F.warn:AN_F.good}"></i></div><span class="num">${anPct(x.util)}</span>`;
  el.innerHTML=`
    ${anHead('Credit cards',`Spending for ${mkLabel(c.end)} · dues today`,'Spending, dues, limits and payments per card. A shared limit counts every card on it. Rewards and fees aren\'t tracked.')}
    <div class="an-tbl-wrap"><table class="an-tbl an-tbl-first-nowrap"><thead><tr><th>Card</th><th class="r">Spent (${mkShortLabel(c.end)})</th><th class="r">Outstanding</th><th class="r">Available</th><th style="min-width:130px">Utilisation</th><th class="r">Bill / due</th><th class="r">Last payment</th></tr></thead><tbody>
      ${c.rows.map((x,i)=>`<tr>
        <td><span class="cmp-dot" style="background:${col(i)};display:inline-block;margin-right:6px"></span>${esc(x.name)}${x.shared?` <span class="an-muted" title="Shared limit with ${esc(x.group.join(', '))}">· shared</span>`:''}${x.overdue>0.004?` <span class="badge-sm" style="background:#fee2e2;color:${AN_BAD}">overdue ${anINRs(x.overdue)}</span>`:''}</td>
        <td class="r">${x.spendNow>0?anLink({kind:'card',cardId:x.id,from:r.from,to:r.to},anINR(x.spendNow)):'<span class="num an-muted">₹0</span>'}</td>
        <td class="r" style="color:${x.outstanding>0.004?AN_BAD:'inherit'}">${anINR(x.outstanding)}</td>
        <td class="r">${x.limit>0?anINR(x.avail):'—'}</td>
        <td><div class="cd-u">${util(x)}</div></td>
        <td class="r an-muted">${x.billDay?`${x.billDay}${ordSuffix(x.billDay)}`:'—'} / ${x.dueDay?`${x.dueDay}${ordSuffix(x.dueDay)}`:'—'}${x.nextDue?`<div style="font-size:.66rem">next ${fmtDMY(x.nextDue)}</div>`:''}</td>
        <td class="r">${x.lastPay?anLink({kind:'cardpay',cardId:x.id},`${anINR(x.lastPay.amount)} <span class="an-muted">${fmtDMY(x.lastPay.date)}</span>`,'All payments to this card'):'<span class="an-muted">none yet</span>'}</td></tr>`).join('')}</tbody></table></div>
    <div class="stack-sm" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px">
      <div><div class="al-l" style="margin-bottom:6px">Spending per month</div><div style="height:180px;position:relative"><canvas id="an-card-spend" aria-label="Spending per card each month"></canvas></div></div>
      <div><div class="al-l" style="margin-bottom:6px">Outstanding at month end</div><div style="height:180px;position:relative"><canvas id="an-card-out" aria-label="Outstanding per card at each month end"></canvas></div></div>
    </div>`;
  const labels=c.months.map(mkShortLabel),legend=anLegend(c.rows.length>1);
  destroyChart('cardSpend');
  CH.cardSpend=new Chart(document.getElementById('an-card-spend').getContext('2d'),{type:'bar',
    data:{labels,datasets:c.rows.map((x,i)=>anBar(x.name,x.spend,col(i)))},
    options:anClickable(anChartOpts({plugins:{legend,tooltip:{callbacks:{label:t=>` ${t.dataset.label}: ${anExact(t.raw)}`}}},
      scales:{x:anX(),y:anY({beginAtZero:true,ticks:{maxTicksLimit:5}})}}),
      (i,di)=>{const m=mkRange(c.months[i]);openAnDrill({kind:'card',cardId:c.rows[di].id,from:m.from,to:m.to});})});
  destroyChart('cardOut');
  CH.cardOut=new Chart(document.getElementById('an-card-out').getContext('2d'),{type:'line',
    data:{labels,datasets:c.rows.map((x,i)=>anLine(x.name,x.outTrend,col(i),{pointRadius:3}))},
    options:anChartOpts({plugins:{legend,tooltip:{callbacks:{label:t=>` ${t.dataset.label}: ${anExact(t.raw)}`}}},
      scales:{x:anX(),y:anY({beginAtZero:true,ticks:{maxTicksLimit:5}})}})});
}

/* ── D2. Roommate balance: the one net amount left to settle ── */
function renderRoommatesCard(){
  const el=document.getElementById('an-roommates');if(!el)return;
  const{to}=getRangeDates(),r=aeRoommates(to);
  const has=Math.abs(r.net)>0.004||r.last||r.monthly.some(m=>m.you||m.they||m.settled);
  if(!has){el.innerHTML=anHead('Roommate balance')+anEmpty('No split bills yet.');destroyChart('rm');return;}
  const dir=r.net>0.004?'in':r.net<-0.004?'out':'sq';
  const label={in:'Roommates owe you',out:'You owe roommates',sq:'All square'}[dir];
  const col={in:AN_GOOD,out:AN_BAD,sq:AN_MUTED}[dir];
  const w=Math.min(50,Math.abs(r.net)/r.maxAbs*50);
  const big=`<span class="al-l">${label}</span><b class="rm-big num" style="color:${col}">${anINR(Math.abs(r.net))}</b>`;
  el.innerHTML=`
    ${anHead('Roommate balance','The net amount left to settle, as in the sidebar','Bills you paid add their part; bills a roommate paid take off your share; money paid either way moves it back. Splits aren\'t recorded per roommate, so this is all roommates together. Click the amount for the entries since you were last square, or a bar for that month.')}
    <div class="rm-head">
      <div class="rm-now">${dir==='sq'?big:anLink({kind:'rm',part:'open'},big,'The entries since you were last all square')}</div>
      <div class="rm-meter" title="Centre = all square; the scale is the largest balance in the last 12 months">
        <span>You owe</span><div class="rm-track"><i class="rm-fill" style="left:${dir==='out'?50-w:50}%;width:${w}%;background:${dir==='out'?AN_F.bad:AN_F.good}"></i><i class="rm-zero"></i></div><span>They owe you</span></div>
      <div class="rm-facts">
        ${r.since?`<span><i style="background:${AN_F.warn}"></i>Open since <b>${fmtDMY(r.since)}</b> · ${anCount(r.sinceDays)} day${r.sinceDays===1?'':'s'}</span>`:''}
        ${r.last?`<span><i style="background:${AN_PAL.settled}"></i>Last settled <b>${fmtDMY(r.last.date)}</b> · ${anK(r.last.amount)} ${r.last.dir==='received'?'received':'paid'}</span>`:'<span><i style="background:#e7e5e4"></i>No settlements yet</span>'}
      </div>
    </div>
    <div class="al-chart" style="height:220px"><canvas id="an-rm-chart" aria-label="Roommate balance at each month end, and what moved it"></canvas></div>`;
  destroyChart('rm');
  const m=r.monthly;
  CH.rm=new Chart(document.getElementById('an-rm-chart').getContext('2d'),{type:'bar',
    data:{labels:m.map(x=>mkShortLabel(x.mk)),datasets:[
      anLine('Balance at month end',m.map(x=>x.bal),AN_INK,{pointRadius:3,tension:0,order:-1,part:null}),
      anBar('You paid their part',m.map(x=>x.you),AN_PAL.bank,{stack:'r',part:'you'}),
      anBar('They paid your share',m.map(x=>x.they),AN_PAL.cc,{stack:'r',part:'they'}),
      anBar('Settled',m.map(x=>x.settled),AN_PAL.settled,{stack:'r',part:'settled'})]},
    options:anClickable(anChartOpts({interaction:{mode:'index',intersect:false},
      plugins:{legend:anLegend(),tooltip:{filter:t=>t.dataset.part===null||Math.abs(t.raw)>0.004,callbacks:{label:t=>{const v=t.raw;if(t.dataset.part===null)return` Balance: ${v>0.004?'they owe you':v<-0.004?'you owe':'all square'} ${anExact(Math.abs(v))}`;return` ${t.dataset.label}: ${v>0?'+':'−'}${fmt(Math.abs(v))}`;}}}},
      scales:{x:anX({stacked:true}),y:anY({stacked:true})}}),
      (i,di)=>{const ds=CH.rm.data.datasets[di];if(!ds||!ds.part)return;const x=m[i];openAnDrill({kind:'rm',part:ds.part,from:x.from,to:x.to,mk:x.mk});})});
}

/* ════ Wealth ════ */
function renderAnalyticsWealth(){
  renderFireCard();
  renderWaterfallCard();
  renderPortfolioCard();
}

/* ── A4. FIRE projection ── */
const AN_FIRE_FIELDS=[['age','Your age','yrs',0],['retireAge','Retire by age','yrs',0],['corpus','Invested today','₹',1],['monthly','Invested a month','₹',1],
  ['stepUp','Raise it yearly','%',0],['expenses','Spending a month','₹',1],['inflation','Inflation','%',0],['swr','Withdrawal rate','%',0]];
function anFireInputs(){
  const def=aeFireDefaults(),saved=(state.analyticsPrefs&&state.analyticsPrefs.fire)||{};
  return{...def,...saved,returns:Array.isArray(saved.returns)&&saved.returns.length===3?saved.returns:def.returns};
}
/* ₹ fields show Indian grouping while you type (1,91,200); the caret stays after the same digit */
function anMoneyInput(el){
  const raw=el.value,caret=el.selectionStart===null?raw.length:el.selectionStart;
  const keep=raw.slice(0,caret).replace(/[^0-9.]/g,'').length;
  let v=raw.replace(/[^0-9.]/g,'');const dot=v.indexOf('.');
  if(dot>=0)v=v.slice(0,dot+1)+v.slice(dot+1).replace(/\./g,'').slice(0,2);
  const[i,d]=v.split('.'),txt=(i?Number(i).toLocaleString('en-IN'):dot>=0?'0':'')+(dot>=0?'.'+(d||''):'');
  el.value=txt;
  let pos=0,n=0;while(pos<txt.length&&n<keep){if(/[0-9.]/.test(txt[pos]))n++;pos++;}
  try{el.setSelectionRange(pos,pos);}catch(e){}
  return v===''||v==='.'?'':Number(v);
}
let _fireSaveT=null;
function onFireInput(el){
  const f={...(state.analyticsPrefs.fire||{})},k=el.dataset.k;
  const val=el.dataset.money?anMoneyInput(el):el.value===''?'':Number(el.value);
  if(k.startsWith('ret')){const r=anFireInputs().returns.slice();r[Number(k.slice(3))]=val;f.returns=r;}
  else f[k]=val;
  state.analyticsPrefs.fire=f;
  drawFireResults();
  clearTimeout(_fireSaveT);_fireSaveT=setTimeout(()=>saveState(),700); // synced, without saving on every keystroke
}
function resetFire(){state.analyticsPrefs.fire={};saveState();renderFireCard();toast('Back to figures from your records');}
function renderFireCard(){
  const el=document.getElementById('an-fire');if(!el)return;
  if(el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT'){drawFireResults();return;} // don't rebuild under the cursor
  const p=anFireInputs(),d=aeFireDefaults();
  const shown=(k,money)=>{const v=p[k];if(v===''||v===undefined||v===null)return'';return money?Number(v).toLocaleString('en-IN',{maximumFractionDigits:2}):v;};
  const fld=([k,label,unit,money])=>`<label class="fi-f"><span>${label}</span><div class="fw"><input class="fi no-spin" ${money?'type="text" data-money="1"':`type="number" step="${k==='age'||k==='retireAge'?1:.5}" min="0"`} inputmode="decimal" data-k="${k}" value="${shown(k,money)}" placeholder="${k==='age'||k==='retireAge'?'optional':''}" oninput="onFireInput(this)"/><span class="fi-u">${unit}</span></div></label>`;
  el.innerHTML=`
    ${anHead('Financial independence (FIRE)',`When investments could cover your spending · from your last ${d.basisMonths||0} complete months`,'Pre-filled from your records; change anything. Invested today = investments + Provident Fund. Target each year = that year\'s spending (today\'s, grown by inflation) ÷ withdrawal rate. Investments grow monthly at each return, with your monthly amount raised every year. All amounts in future rupees. Estimates, not guaranteed returns.',
      '<button type="button" class="btn-g an-btn-sm" onclick="resetFire()">Use my records</button>')}
    <div class="fi-grid">${AN_FIRE_FIELDS.map(fld).join('')}
      ${['Conservative','Base','Optimistic'].map((n,i)=>`<label class="fi-f"><span>${n} return</span><div class="fw"><input class="fi no-spin" type="number" inputmode="decimal" step=".5" data-k="ret${i}" value="${p.returns[i]}" oninput="onFireInput(this)"/><span class="fi-u">%/yr</span></div></label>`).join('')}
    </div>
    <div id="an-fire-res"></div>
    <div class="al-chart" style="height:260px"><canvas id="an-fire-chart" aria-label="Projected investments against the independence target"></canvas></div>`;
  drawFireResults();
}
function drawFireResults(){
  const p=anFireInputs(),r=aeFireProject(p),y0=new Date().getFullYear(),age=Number(p.age)||0,ret=Number(p.retireAge)||0;
  const names=['Conservative','Base','Optimistic'],cols=[AN_F.warn,AN_PAL.essential,AN_F.good];
  const res=document.getElementById('an-fire-res');
  if(res)res.innerHTML=r.exp<=0?'<div class="al-note">Add your monthly spending to see a target.</div>':`<div class="fi-res">${r.scen.map((s,i)=>{
    const at=ret&&age&&ret>age?ret-age:null,atV=at!==null&&at<s.series.length?s.series[at]:null,tg=at!==null&&at<r.target.length?r.target[at]:null;
    return`<div class="fi-sc" style="border-top-color:${cols[i]}"><span class="al-l">${names[i]} · ${s.r}%</span>
      <b class="num">${s.fiYear===null?'Not in 50 yrs':s.fiYear===0?'Already there':`${y0+s.fiYear}`}</b>
      <span class="al-s">${s.fiYear===null?'':s.fiYear===0?'investments already cover the target':`in ${s.fiYear} year${s.fiYear===1?'':'s'}${age?` · age ${age+s.fiYear}`:''} · ${anK(s.fiCorpus)}`}
      ${atV!==null?`<br>At ${ret}: ${anK(atV)} of ${anK(tg)} ${atV>=tg?'✓':''}`:''}</span></div>`;}).join('')}</div>`;
  destroyChart('fire');
  const cv=document.getElementById('an-fire-chart');if(!cv)return;
  const labels=r.years.map(y=>y0+y);
  CH.fire=new Chart(cv.getContext('2d'),{type:'line',
    data:{labels,datasets:[...r.scen.map((s,i)=>anLine(`${names[i]} (${s.r}%)`,s.series,cols[i],{pointRadius:s.series.map((_,k)=>k===s.fiYear?5:0),tension:.2})),
      anLine('Target',r.target,AN_INK,{borderDash:[5,4],borderWidth:1.5,pointRadius:0})]},
    options:anChartOpts({interaction:{mode:'index',intersect:false},
      plugins:{legend:anLegend(true,true),
        tooltip:{callbacks:{title:it=>`${it[0].label}${age?` · age ${age+it[0].dataIndex}`:''}`,label:c=>` ${c.dataset.label}: ${anKs(c.raw)}  (${anINRs(c.raw)})`}}},
      scales:{x:anX({ticks:{maxTicksLimit:12}}),y:anY({beginAtZero:true})}})});
}

/* ── E1. Net worth waterfall ── */
function renderWaterfallCard(){
  const el=document.getElementById('an-waterfall');if(!el)return;
  const{from,to}=getRangeDates(),w=aeWaterfall(from,to);
  const chg=w.end-w.start;
  el.innerHTML=`
    ${anHead('What changed your net worth',`${mkShortLabel(w.startMK)} end → ${w.endMarket?'today':`${mkShortLabel(w.endMK)} end`} · <b style="color:${anSignCol(chg)}">${chg>=0?'+':''}${anINR(chg)}</b>`,
      `Moving money into investments isn't a change; EMIs lower cash and the loan alike. Roommates = bill parts you fronted − money paid back + your share of bills others paid. Saved elsewhere = spending in "Saving / investing" categories.${w.startAtCost?` ${mkLabel(w.startMK)} counts investments at what you paid${w.endMarket?'; "Market gains" includes all gains on what you hold today':''}.`:''}`)}
    <div class="al-chart" style="height:250px"><canvas id="an-wf-chart" aria-label="Net worth change, step by step"></canvas></div>`;
  destroyChart('wf');
  const labels=['Start'],data=[],cols=[];let run=w.start;
  data.push([0,w.start]);cols.push('#78716c');
  w.parts.forEach(([l,v])=>{labels.push(l);data.push([run,run+v]);cols.push(v>=0?AN_F.good:AN_F.bad);run+=v;});
  labels.push('End');data.push([0,w.end]);cols.push(AN_INK);
  // zoom the axis to where the changes happen (the Start / End bars run off the bottom)
  const pts=data.slice(1,-1).flat().concat([w.start,w.end]),lo0=Math.min(...pts),hi0=Math.max(...pts),pad=Math.max((hi0-lo0)*.3,Math.abs(hi0)*.02,1);
  const nice=x=>{const p=Math.pow(10,Math.floor(Math.log10(x))),f=x/p;return(f<=1?1:f<=2?2:f<=5?5:10)*p;},step=nice((hi0-lo0+2*pad)/5);
  const lo=Math.floor((lo0-pad)/step)*step,hi=Math.ceil((hi0+pad)/step)*step;
  const two=l=>{if(l.length<=9||!l.includes(' '))return l;const sp=[...l.matchAll(/ /g)].map(m=>m.index),m=sp.reduce((a,b)=>Math.abs(b-l.length/2)<Math.abs(a-l.length/2)?b:a);return[l.slice(0,m),l.slice(m+1)];};
  CH.wf=new Chart(document.getElementById('an-wf-chart').getContext('2d'),{type:'bar',
    data:{labels:labels.map(two),datasets:[{data,backgroundColor:cols.map(c=>c+'cc'),borderColor:cols,borderWidth:1,borderRadius:3,borderSkipped:false}]},
    options:anChartOpts({plugins:{legend:{display:false},tooltip:{callbacks:{title:it=>[].concat(labels[it[0].dataIndex]).join(' '),label:c=>{const[a,b]=c.raw;const i=c.dataIndex;return i===0||i===labels.length-1?` ${anExact(b)}`:` ${b-a>=0?'+':'−'}${fmt(Math.abs(b-a))} → ${anExact(b)}`;}}}},
      scales:{x:anX({ticks:{autoSkip:false,font:{family:'DM Sans',size:9}}}),y:anY({min:lo,max:hi,ticks:{stepSize:step,maxTicksLimit:undefined}})}})});
}

/* ── E2. Portfolio contributions and growth ── */
function renderPortfolioCard(){
  const el=document.getElementById('an-portfolio');if(!el)return;
  const{to}=getRangeDates(),p=aePortfolio(to);
  const has=p.totalBuys>0||p.value>0;
  el.innerHTML=`
    ${anHead('Portfolio: money in vs growth','What you put in, what it cost, what it\'s worth','Bought = money put into holdings each month (from any source); total cost = what the holdings you still have cost at each month end. Past months are at cost: past prices aren\'t stored.')}
    ${!has?anEmpty('No holdings yet.'):`
    <div class="al-kpis">
      ${anKpi('Capital invested',anINR(p.cost),'cost of what you hold')}
      ${anKpi('Value today',anINR(p.value),'at the latest prices')}
      ${anKpi('Market gain',`${p.gain>=0?'+':''}${anINR(p.gain)}`,`${p.gainPct===null?'':anPct(p.gainPct,1)} unrealised`,null,p.gain>=0?AN_GOOD:AN_BAD)}
      ${anKpi('Taken out',anINR(p.withdrawn),`sales, all time${p.realised?` · ${p.realised>=0?'+':''}${anK(p.realised)} realised`:''}`)}
    </div>
    <div class="al-chart" style="height:230px"><canvas id="an-pf-chart" aria-label="Money into holdings each month and their total cost"></canvas></div>`}`;
  destroyChart('pf');if(!has)return;
  const labels=p.rows.map(r=>mkShortLabel(r.mk));
  CH.pf=new Chart(document.getElementById('an-pf-chart').getContext('2d'),{type:'bar',
    data:{labels,datasets:[
      anLine('Total cost',p.rows.map(r=>r.cost),AN_PAL.invested,{pointRadius:2,tension:.2,order:-2}),
      anLine('Value today',p.rows.map((r,i)=>i===p.rows.length-1?p.value:null),AN_F.good,{pointRadius:6,pointStyle:'rectRot',showLine:false,order:-3}),
      anBar('Bought',p.rows.map(r=>r.buys),AN_PAL.essential,{stack:'f'}),
      anBar('Sold',p.rows.map(r=>-r.sales),AN_F.warn,{stack:'f'})]},
    options:anChartOpts({interaction:{mode:'index',intersect:false},
      plugins:{legend:anLegend(),
        tooltip:{filter:c=>c.raw!==null,callbacks:{label:c=>` ${c.dataset.label}: ${anExact(Math.abs(c.raw))}`}}},
      scales:{x:anX({stacked:true}),y:anY({stacked:false})}})});
}
