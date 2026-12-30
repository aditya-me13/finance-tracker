/* ── Month list ───────────────────────────────────────────── */
function buildMonthList(){
  const keys=new Set([curMK()]);
  state.transactions.forEach(t=>keys.add(mkOf(t.date)));
  const sorted=Array.from(keys).sort().reverse();
  const sel=document.getElementById('month-sel'),prev=sel.value;
  sel.innerHTML=sorted.map(k=>`<option value="${k}">${mkLabel(k)}</option>`).join('');
  sel.value=(prev&&sorted.includes(prev))?prev:curMK();
  viewMK=sel.value;
  buildFYList();
  updateViewLabel();
}
function buildFYList(){
  const cur=Number(curFY());
  const keys=new Set();
  for(let y=cur-5;y<=cur;y++)keys.add(String(y));
  state.transactions.forEach(t=>keys.add(fyOf(t.date)));
  const sorted=Array.from(keys).sort().reverse();
  const sel=document.getElementById('fy-sel'),prev=sel.value;
  sel.innerHTML=sorted.map(k=>`<option value="${k}">${fyLabel(k)}</option>`).join('');
  sel.value=(prev&&sorted.includes(prev))?prev:curFY();
  viewFY=sel.value;
}
function updateViewLabel(){
  document.getElementById('log-month-label').textContent=viewMode==='fy'?fyLabel(viewFY):mkLabel(viewMK);
}
function onMonthChange(){
  viewMK=document.getElementById('month-sel').value;
  updateViewLabel();
  renderBudget();renderCumulativeCategoryWidget();
  bulkSelectedIds.clear();renderTxnLog();if(activeTab==='charts')renderQuickCharts();
}
function onFYChange(){
  viewFY=document.getElementById('fy-sel').value;
  updateViewLabel();
  renderBudget();renderCumulativeCategoryWidget();
  bulkSelectedIds.clear();renderTxnLog();if(activeTab==='charts')renderQuickCharts();
}
function setViewMode(mode){
  viewMode=mode;
  document.getElementById('vmode-month').classList.toggle('active',mode==='month');
  document.getElementById('vmode-fy').classList.toggle('active',mode==='fy');
  document.getElementById('month-sel').classList.toggle('hidden',mode!=='month');
  document.getElementById('fy-sel').classList.toggle('hidden',mode!=='fy');
  updateViewLabel();
  renderBudget();renderCumulativeCategoryWidget();
  bulkSelectedIds.clear();renderTxnLog();if(activeTab==='charts')renderQuickCharts();
}

/* ── View switching ───────────────────────────────────────── */
function scrollToAccounts(){
  const sb=document.getElementById('sidebar');
  if(sb)sb.scrollIntoView({behavior:'smooth',block:'start'});
}
/* Mobile + button: opens Quick add (type or say an entry); without it, jumps to the expense form */
function quickAdd(){
  if(typeof qaOpen==='function'&&document.getElementById('modal-qa')){qaOpen();return;}
  switchView('dashboard');
  setTxn('expense');
  const f=document.getElementById('form-expense');
  if(f)f.scrollIntoView({behavior:'smooth',block:'center'});
  setTimeout(()=>{const a=document.getElementById('e-amt');if(a)a.focus({preventScroll:true});},250);
}
function switchView(v){
  activeView=v;
  if(v!=='analytics'&&typeof closeAnDrill==='function')closeAnDrill();
  document.getElementById('view-dashboard').classList.toggle('hidden',v!=='dashboard');
  document.getElementById('view-invest').classList.toggle('hidden',v!=='invest');
  document.getElementById('view-analytics').classList.toggle('hidden',v!=='analytics');
  document.getElementById('nav-dash').classList.toggle('active',v==='dashboard');
  document.getElementById('nav-invest').classList.toggle('active',v==='invest');
  document.getElementById('nav-analytics').classList.toggle('active',v==='analytics');
  if(v==='analytics')renderAnalytics();
  if(v==='invest')renderInvestments();
}
function switchTab(tab){
  activeTab=tab;
  document.getElementById('tab-log').classList.toggle('active',tab==='log');
  document.getElementById('tab-charts').classList.toggle('active',tab==='charts');
  document.getElementById('view-log').style.display=tab==='log'?'':'none';
  const cv=document.getElementById('view-charts');
  cv.style.display=tab==='charts'?'flex':'none';cv.style.flexDirection='column';
  if(tab==='charts')renderQuickCharts();
}

/* ── Txn Log ──────────────────────────────────────────────── */
function txnsForMK(mk){return state.transactions.filter(t=>mkOf(t.date)===mk);}
function txnsForFY(fy){const{from,to}=fyRange(fy);return state.transactions.filter(t=>t.date>=from&&t.date<=to);}
function txnsInRange(from,to){return state.transactions.filter(t=>t.date>=from&&t.date<=to);}
function curViewTxns(){return viewMode==='fy'?txnsForFY(viewFY):txnsForMK(viewMK);}
/* Analytics variants: spread expenses are split into monthly parts (see expandSpread) */
function analyticsTxns(){return expandSpread(state.transactions);}
function aTxnsForMK(mk){return analyticsTxns().filter(t=>mkOf(t.date)===mk);}
function aTxnsInRange(from,to){return analyticsTxns().filter(t=>t.date>=from&&t.date<=to);}
function curViewATxns(){
  if(viewMode==='fy'){const{from,to}=fyRange(viewFY);return aTxnsInRange(from,to);}
  return aTxnsForMK(viewMK);
}

/* Log order: newest day first; within a day expenses on top, then transfers, then income,
   and within each group the most recently added first */
const TXN_TYPE_RANK={expense:0,invest:1,transfer:2,divest:3,income:4};
function cmpTxnLog(a,b){
  return b.date.localeCompare(a.date)
    ||(TXN_TYPE_RANK[a.type]??2)-(TXN_TYPE_RANK[b.type]??2)
    ||(Number(b.createdAt)||0)-(Number(a.createdAt)||0)
    ||b.id.localeCompare(a.id);
}

/* Category + date-range filter for the transaction log */
function fillTxnFilterCatOpts(){
  const sel=document.getElementById('txn-filter-cat');
  if(!sel)return;
  const prev=sel.value;
  let html='<option value="">All Categories</option>';
  const ex=activeCats('expense'),inc=activeCats('income');
  if(ex.length)html+='<optgroup label="Expense">'+ex.map(c=>`<option value="exp:${esc(c)}">${esc(c)}</option>`).join('')+'</optgroup>';
  if(inc.length)html+='<optgroup label="Income">'+inc.map(c=>`<option value="inc:${esc(c)}">${esc(c)}</option>`).join('')+'</optgroup>';
  sel.innerHTML=html;
  if(prev&&Array.from(sel.options).some(o=>o.value===prev))sel.value=prev;
}
function fillTxnFilterTagOpts(){
  const sel=document.getElementById('txn-filter-tag');
  if(!sel)return;
  const prev=sel.value;
  sel.innerHTML='<option value="">All Tags</option>'+state.tags.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('');
  if(prev&&Array.from(sel.options).some(o=>o.value===prev))sel.value=prev;
}
/* Payment method keys use the same 'cash' / 'bank:<id>' / 'cc:<id>' form as transfer keys, plus 'shared' */
function fillTxnFilterAccOpts(){
  const sel=document.getElementById('txn-filter-acc');
  if(!sel)return;
  const prev=sel.value;
  let html='<option value="">All Payment Methods</option><option value="cash">Cash</option>';
  if(state.banks.length)html+='<optgroup label="Bank / UPI">'+state.banks.map(b=>`<option value="bank:${esc(b.id)}">${esc(b.name)}</option>`).join('')+'</optgroup>';
  if(state.cards.length)html+='<optgroup label="Credit Cards">'+state.cards.map(c=>`<option value="cc:${esc(c.id)}">${esc(c.name)}</option>`).join('')+'</optgroup>';
  if((state.epf||[]).length)html+='<optgroup label="Provident Fund">'+state.epf.map(a=>`<option value="epf:${esc(a.id)}">${esc(a.name)}</option>`).join('')+'</optgroup>';
  html+='<option value="shared">Roommate Split</option>';
  sel.innerHTML=html;
  if(prev&&Array.from(sel.options).some(o=>o.value===prev))sel.value=prev;
}
function txnAccKeys(t){
  const key=(type,id)=>type==='cash'?'cash':type==='shared'?'shared':type?`${type}:${id}`:'';
  if(t.type==='expense')return[key(t.acType,t.acId)];
  if(t.type==='income')return[key(t.destType,t.destId)];
  if(t.type==='invest')return[t.sourceKey||''];
  if(t.type==='divest')return[t.destKey||''];
  if(t.type==='epf')return['epf:'+t.epfId];
  if(t.type==='epfw')return['epf:'+t.epfId,t.destKey||''];
  return[t.fromKey||'',t.toKey||''];
}
/* Type checkboxes (Expense / Income / Transfer / Investment) apply to every log view; remembered on this device */
const txnKind=t=>t.type==='divest'||t.type==='invest'||t.type==='epf'||t.type==='epfw'?'invest':t.type;
const txnTypeShown=t=>txnTypesShown[txnKind(t)]!==false;
function onTxnTypeToggle(){
  document.querySelectorAll('.type-filter input[data-type]').forEach(cb=>{txnTypesShown[cb.dataset.type]=cb.checked;});
  try{localStorage.setItem('ft-txn-types',JSON.stringify(txnTypesShown));}catch(e){}
  bulkSelectedIds.clear();
  renderTxnLog();
}
function syncTxnTypeCheckboxes(){
  document.querySelectorAll('.type-filter input[data-type]').forEach(cb=>{
    cb.checked=txnTypesShown[cb.dataset.type]!==false;
    cb.parentElement.classList.toggle('off',!cb.checked);
  });
}
function clearTxnSearch(){
  const el=document.getElementById('txn-filter-search');if(!el)return;
  el.value='';applyTxnFilter();el.focus();
}
function isTxnFilterActive(){return!!(txnFilter.calc||txnFilter.category||txnFilter.from||txnFilter.to||txnFilter.tag||txnFilter.search||txnFilter.account);}
/* Budget drill-down (txnFilter.calc): the expenses a budget/spend figure counts — Splitwise settlements
   and "paid for others" excluded (isSpend), and a spread expense included when any of its monthly parts falls in the range */
function calcMatches(t){
  const{cats}=txnFilter.calc,{from,to}=txnFilter;
  if(!isSpend(t)||(cats&&!cats.includes(t.category)))return false;
  const n=spreadN(t);
  for(let i=0;i<n;i++){const d=n>1?shiftDateMonths(t.date,i):t.date;if(d>=from&&d<=to)return true;}
  return false;
}
function txnMatchesFilter(t){
  if(txnFilter.calc)return calcMatches(t);
  const{category,from,to,tag,search,account}=txnFilter;
  if(!txnTypeShown(t))return false;
  if(account&&!txnAccKeys(t).includes(account))return false;
  if(category){
    const idx=category.indexOf(':'),kind=category.slice(0,idx),name=category.slice(idx+1);
    if(kind==='exp'){if(t.type!=='expense'||t.category!==name)return false;}
    else if(kind==='inc'){if(t.type!=='income'||t.category!==name)return false;}
  }
  if(from&&t.date<from)return false;
  if(to&&t.date>to)return false;
  if(tag&&!(t.tags||[]).includes(tag))return false;
  if(search){
    const q=search.toLowerCase();
    const haystack=[t.category,t.desc,String(t.amount),...(t.tags||[]),isForOthers(t)?'paid for others':''].filter(Boolean).join(' ').toLowerCase();
    if(!haystack.includes(q))return false;
  }
  return true;
}
/* Transactions matching the filter. With no explicit From/To the filter searches inside the
   month cycle (or FY) picked in the selector, not all time. */
function filteredTxns(){
  const hasRange=!!(txnFilter.from||txnFilter.to);
  return(hasRange?state.transactions:curViewTxns()).filter(txnMatchesFilter);
}
function applyTxnFilter(){
  txnFilter={
    category:document.getElementById('txn-filter-cat').value,
    from:document.getElementById('txn-filter-from').value,
    to:document.getElementById('txn-filter-to').value,
    tag:document.getElementById('txn-filter-tag')?document.getElementById('txn-filter-tag').value:'',
    search:document.getElementById('txn-filter-search')?document.getElementById('txn-filter-search').value.trim():'',
    account:document.getElementById('txn-filter-acc')?document.getElementById('txn-filter-acc').value:'',
  };
  bulkSelectedIds.clear();
  renderTxnLog();
}
function toggleAdvFilters(force){
  const box=document.getElementById('adv-filters'),btn=document.getElementById('adv-filters-btn');
  const open=typeof force==='boolean'?force:box.classList.contains('hidden');
  box.classList.toggle('hidden',!open);btn.setAttribute('aria-expanded',String(open));
}
function syncFilterControls(){
  const adv=['category','tag','account','from','to'].filter(k=>txnFilter[k]).length;
  const typesOff=Object.values(txnTypesShown).some(v=>v===false);
  const cnt=document.getElementById('adv-filters-cnt');if(cnt)cnt.textContent=adv?String(adv):'';
  const clr=document.getElementById('txn-clear-filter');if(clr)clr.classList.toggle('hidden',!(adv||txnFilter.search||typesOff));
  if(adv)toggleAdvFilters(true);
}
function clearTxnFilter(){
  document.getElementById('txn-filter-cat').value='';
  setDateVal('txn-filter-from','');
  document.getElementById('txn-filter-from-disp').textContent='From';
  setDateVal('txn-filter-to','');
  document.getElementById('txn-filter-to-disp').textContent='To';
  if(document.getElementById('txn-filter-tag'))document.getElementById('txn-filter-tag').value='';
  if(document.getElementById('txn-filter-search'))document.getElementById('txn-filter-search').value='';
  txnTypesShown={expense:true,income:true,transfer:true,invest:true};
  try{localStorage.removeItem('ft-txn-types');}catch(e){}
  if(document.getElementById('txn-filter-acc'))document.getElementById('txn-filter-acc').value='';
  txnFilter={category:'',from:'',to:'',tag:'',search:'',account:'',calc:null};
  bulkSelectedIds.clear();
  renderTxnLog();
}

/* Amount a log row shows: Splitwise "owed" expenses show your share (you paid nothing), the rest the full amount paid */
const logAmt=t=>t.type==='expense'&&t.acType==='shared'?shareAmount(t):Number(t.amount)||0;
function renderTxnLog(){
  const list=document.getElementById('txn-list');
  const filterActive=isTxnFilterActive();
  const summaryEl=document.getElementById('txn-filter-summary');
  const label=document.getElementById('log-month-label');
  let txns;
  if(filterActive){
    txns=filteredTxns().sort(cmpTxnLog);
    const catSel=document.getElementById('txn-filter-cat');
    const cc=txnFilter.calc&&txnFilter.calc.cats;
    const catText=txnFilter.calc?(cc?cc.join(', '):'All expenses'):txnFilter.category?catSel.options[catSel.selectedIndex].textContent:'All Categories';
    const rangeText=(txnFilter.from||txnFilter.to)?`${txnFilter.from?fmtDate(txnFilter.from):'…'} – ${txnFilter.to?fmtDate(txnFilter.to):'…'}`:(viewMode==='fy'?fyLabel(viewFY):mkLabel(viewMK));
    const tagText=txnFilter.tag?` · #${txnFilter.tag}`:'';
    const searchText=txnFilter.search?` · "${txnFilter.search}"`:'';
    const accSel=document.getElementById('txn-filter-acc');
    const accText=txnFilter.account&&accSel?` · ${accSel.options[accSel.selectedIndex].textContent}`:'';
    label.textContent=`Filtered: ${catText} · ${rangeText}${tagText}${accText}${searchText}`;
    const exps=txns.filter(t=>t.type==='expense'&&!t.splitSettle);
    const expSum=exps.reduce((s,t)=>s+logAmt(t),0),shareSum=exps.reduce((s,t)=>s+shareAmount(t),0);
    const incSum=txns.filter(t=>t.type==='income'&&!t.splitSettle).reduce((s,t)=>s+Number(t.amount),0);
    const othersSum=txns.filter(isForOthers).reduce((s,t)=>s+realAmount(t),0);
    const parts=[];
    if(expSum)parts.push(`Expenses: ${fmt(expSum)}`);
    if(othersSum&&!txnFilter.calc)parts.push(`Paid for others: ${fmt(othersSum)}`);
    if(txnFilter.calc){
      // The figure on the budget/spend card: your share, spread parts in this range only
      const counted=sumShare(calcExps(txnFilter.calc.cats,txnFilter.from,txnFilter.to));
      if(Math.abs(counted-expSum)>0.004||!expSum)parts.push(`Counted toward budget: ${fmt(counted)}`);
    }else if(Math.abs(shareSum-expSum)>0.004)parts.push(`Your share: ${fmt(shareSum)}`);
    if(incSum)parts.push(`Income: ${fmt(incSum)}`);
    document.getElementById('txn-filter-summary-text').textContent=`${txns.length} transaction(s) found`+(parts.length?' · '+parts.join(' · '):'');
    summaryEl.classList.remove('hidden');
  }else{
    txns=curViewTxns().filter(txnTypeShown).sort(cmpTxnLog);
    label.textContent=viewMode==='fy'?fyLabel(viewFY):mkLabel(viewMK);
    summaryEl.classList.add('hidden');
    bulkSelectedIds.clear();
  }
  updateBulkBar();
  syncSelectAllCheckbox();
  syncFilterControls();
  syncTxnTypeCheckboxes();
  const sc=document.getElementById('txn-search-clear');
  if(sc)sc.classList.toggle('hidden',!txnFilter.search);
  if(!txns.length){
    const someHidden=Object.values(txnTypesShown).some(v=>v===false);
    list.innerHTML=`<div style="text-align:center;padding:26px 0;font-size:.82rem;color:var(--text-muted)">No transactions ${filterActive?'match this filter':`this ${viewMode==='fy'?'financial year':'month'}`}${someHidden?' for the selected types':''}.</div>`;
    return;
  }
  const grouped={};txns.forEach(t=>{if(!grouped[t.date])grouped[t.date]=[];grouped[t.date].push(t);});
  const dates=Object.keys(grouped).sort().reverse();
  list.innerHTML='';
  dates.forEach(date=>{
    const dayExps=grouped[date].filter(t=>t.type==='expense'&&!t.splitSettle).reduce((s,t)=>s+logAmt(t),0);
    const dayInc=grouped[date].filter(t=>t.type==='income'&&!t.splitSettle).reduce((s,t)=>s+Number(t.amount),0);
    const hdr=document.createElement('div');
    hdr.style.cssText='display:flex;align-items:center;justify-content:space-between;padding:5px 11px 3px';
    hdr.innerHTML=`<span class="slabel">${fmtDate(date)}</span><div style="display:flex;gap:8px">
      ${dayInc?`<span class="num" style="font-size:.72rem;color:#166534">+${fmt(dayInc)}</span>`:''}
      ${dayExps?`<span class="num" style="font-size:.72rem;color:var(--text-muted)">${fmt(dayExps)}</span>`:''}
    </div>`;
    list.appendChild(hdr);
    // Zebra stripes restart under each date header
    grouped[date].forEach((t,i)=>{const r=buildRow(t,true,filterActive);if(i%2)r.classList.add('alt');list.appendChild(r);});
  });
}

function buildRow(t,canDel,selectable){
  const row=document.createElement('div');row.className='txnrow';row.dataset.id=t.id;
  let iconBg,iconTxt,mainLabel,subLabel,amtStr,amtCol;
  if(t.type==='expense'){
    const ci=state.categories.expense.indexOf(t.category),col=cpal(ci>=0?ci:0);
    iconBg=col.bg;iconTxt=t.category.slice(0,2).toUpperCase();mainLabel=esc(t.category);
    let splitNote='';
    let displayAmt=t.amount;
    const settledNote=t.shared?(t.settled?` <span style="color:var(--text-muted)">(settled)</span>`:''):'';
    if(t.acType==='shared'){
      const totalNote=Number(t.amount)&&Number(t.amount)!==Number(t.myShare)?` &middot; total bill ${fmt(t.amount)}`:'';
      splitNote=` &middot; <span style="color:#7c3aed;font-weight:600">Owed via Splitwise</span>${totalNote}${settledNote}`;
      displayAmt=t.myShare;
    }else if(t.shared&&Number(t.myShare)<Number(t.amount)){
      splitNote=` &middot; <span style="color:#7c3aed;font-weight:600">your share ${fmt(t.myShare)}</span>${settledNote}`;
    }
    if(t.shared&&!t.settled){
      const al=(typeof buildSplitAllocMap==='function'?buildSplitAllocMap()[t.id]:0)||0;
      if(al>0.004)splitNote+=` <span style="color:#166534">(${fmt(al)} settled)</span>`;
    }
    if(t.splitSettle)splitNote=` &middot; <span style="color:#7c3aed;font-weight:600">Split settlement — you paid</span>${t.settled?' <span style="color:var(--text-muted)">(settled)</span>':''}`;
    if(t.forOthers)splitNote+=` &middot; <span style="color:#c2410c;font-weight:600" title="Paid from this account, but not counted in your spending, budgets or charts">paid for others</span>`;
    const sn=spreadN(t);
    if(sn>1)splitNote+=` &middot; <span style="color:#0e7490;font-weight:600" title="Budgets &amp; analytics count ${fmt(shareAmount(t)/sn)} in each of ${sn} months">spread over ${sn} months</span>`;
    subLabel=acLabel(t.acType,t.acId)+splitNote+(t.desc?' &middot; '+esc(t.desc):'');
    amtStr='&minus;'+fmt(displayAmt);amtCol='#ef4444';
  }else if(t.type==='income'){
    iconBg='#f0fdf4';iconTxt='IN';mainLabel=esc(t.category);
    const isn=spreadN(t);
    subLabel=acLabel(t.destType,t.destId)+(isn>1?` &middot; <span style="color:#0e7490;font-weight:600" title="Analytics count ${fmt(Number(t.amount)/isn)} in each of ${isn} months">spread over ${isn} months</span>`:'')+(t.splitSettle?` &middot; <span style="color:#7c3aed;font-weight:600">Split settlement — received</span>${t.settled?' <span style="color:var(--text-muted)">(settled)</span>':''}`:'')+(t.desc?' &middot; '+esc(t.desc):'');
    amtStr='+'+fmt(t.amount);amtCol='#166534';
  }else if(t.type==='invest'){
    const orphan=isOrphanInvest(t);
    iconBg='#ede9fe';iconTxt='IV';mainLabel='Invested — '+esc(t.name||'Holding');
    subLabel=(orphan?`<span style="color:#b45309;font-weight:600" title="The holding this entry belonged to was deleted. Delete this entry to fix your balances.">Holding no longer exists</span> &middot; `:'')+trLabel('inv:'+t.accountId)+(t.sourceKey?` &middot; paid from ${trLabel(t.sourceKey)}`:'')+(t.units?` &middot; ${fmtUnits(t.units)} units @ ${fmt(t.buyPrice)}`:'')+(t.sipNo?` &middot; SIP installment ${t.sipNo}`:'');
    amtStr=fmt(t.amount);amtCol='#7c3aed';canDel=canDel&&orphan;
  }else if(t.type==='divest'){
    iconBg='#dcfce7';iconTxt='SL';mainLabel='Sold — '+esc(t.name||'Holding');
    subLabel=`${t.units} units @ ${fmt(t.sellPrice)} &middot; credited to ${trLabel(t.destKey)}`+(typeof t.costBasis==='number'?` &middot; ${(t.amount-t.costBasis)>=0?'gain':'loss'} ${fmt(Math.abs(t.amount-t.costBasis))}`:'');
    amtStr='+'+fmt(t.amount);amtCol='#166534';canDel=false;
  }else if(t.type==='epf'){
    iconBg='#fef3c7';iconTxt='PF';
    mainLabel=t.kind==='interest'?'EPF interest':'EPF contribution';
    const split=t.kind==='monthly'&&(Number(t.employer)>0)?` &middot; you ${fmt(t.employee)} + employer ${fmt(t.employer)}`:'';
    subLabel=trLabel('epf:'+t.epfId)+(t.kind==='monthly'?' &middot; auto-credited':'')+split+(t.desc&&!['Monthly contribution','Interest','Contribution'].includes(t.desc)?' &middot; '+esc(t.desc):'');
    amtStr='+'+fmt(t.amount);amtCol='#b45309';
  }else if(t.type==='epfw'){
    iconBg='#fef3c7';iconTxt='PF';mainLabel='EPF withdrawal';
    subLabel=trLabel('epf:'+t.epfId)+' &rarr; '+trLabel(t.destKey)+(t.desc&&t.desc!=='Withdrawal'?' &middot; '+esc(t.desc):'');
    amtStr=fmt(t.amount);amtCol='#1d4ed8';
  }else{
    iconBg='#eff6ff';iconTxt='TR';mainLabel='Transfer';
    subLabel=trLabel(t.fromKey)+' &rarr; '+trLabel(t.toKey)+(t.note?' &middot; '+esc(t.note):'');
    amtStr=fmt(t.amount);amtCol='#1d4ed8';
  }
  const bulkCheckbox=(selectable&&BULK_SELECTABLE(t))
    ?`<input type="checkbox" ${bulkSelectedIds.has(t.id)?'checked':''} onchange="toggleBulkSelect('${t.id}',this.checked)" style="accent-color:#1c1917;cursor:pointer;flex-shrink:0" title="Select for bulk actions"/>`
    :'';
  row.innerHTML=`
    ${bulkCheckbox}
    <div class="txnico" style="background:${iconBg};color:#57534e">${iconTxt}</div>
    <div style="flex:1;min-width:0">
      <div style="font-size:.82rem;color:#292524;font-weight:500">${mainLabel}${tagPillsHtml(t.tags)}</div>
      <div style="font-size:.72rem;color:var(--text-muted);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${subLabel}</div>
    </div>
    <span class="num" style="font-size:.82rem;font-weight:500;color:${amtCol};flex-shrink:0">${amtStr}</span>
    ${canDel&&EDITABLE_TXN(t)?`<button class="btn-i" onclick="openEditTxn('${t.id}')" title="Edit" style="flex-shrink:0;margin-left:2px">
      <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
    </button>`:''}
    ${canDel?`<button class="btn-i danger" onclick="confirmDelete('${t.id}')" title="Delete" style="flex-shrink:0;margin-left:2px">
      <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
    </button>`:''}`;
  return row;
}

function acLabel(type,id){
  if(type==='cash')return'Cash';
  if(type==='bank'){const b=state.banks.find(x=>x.id===id);return b?esc(b.name):'Bank';}
  if(type==='cc'){const c=state.cards.find(x=>x.id===id);return c?esc(c.name):'Card';}
  if(type==='shared')return'Roommate Split';
  return'';
}
function trLabel(key){
  if(!key)return'?';if(key==='cash')return'Cash';
  const[k,id]=key.split(':');
  if(k==='bank'){const b=state.banks.find(x=>x.id===id);return b?esc(b.name):'Bank';}
  if(k==='cc'){const c=state.cards.find(x=>x.id===id);return c?esc(c.name):'Card';}
  if(k==='inv'){const a=state.investments.accounts.find(x=>x.id===id);return a?esc(a.name):'Investment';}
  if(k==='epf'){const a=(state.epf||[]).find(x=>x.id===id);return a?esc(a.name):'EPF';}
  return key;
}
function fmtDate(s){
  const td=today();if(s===td)return'Today';
  const yd=new Date();yd.setDate(yd.getDate()-1);
  const ys=`${yd.getFullYear()}-${pad(yd.getMonth()+1)}-${pad(yd.getDate())}`;
  if(s===ys)return'Yesterday';
  return new Date(s+'T00:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
}

