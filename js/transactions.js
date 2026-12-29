/* ── Dropdowns ────────────────────────────────────────────── */
/* ── Remember the last entry's setup (per user, this device) ──
   Account type + instrument + category + date of the last saved expense/income/transfer,
   so the next entry starts pre-filled with the exact same configuration. */
const lastEntryKey=()=>currentUid?'ft_last_entry_'+currentUid:null;
function getLastEntry(ctx){try{const k=lastEntryKey();if(!k)return null;return(JSON.parse(localStorage.getItem(k)||'{}'))[ctx]||null;}catch(e){return null;}}
function rememberLastEntry(ctx,cfg){
  try{const k=lastEntryKey();if(!k)return;const all=JSON.parse(localStorage.getItem(k)||'{}');all[ctx]={...cfg,savedOn:today()};localStorage.setItem(k,JSON.stringify(all));}catch(e){}
}
const hasOpt=(sel,v)=>v!=null&&v!==''&&[...sel.options].some(o=>o.value===v);
/* Default bank / card chosen in the account settings (synced across devices) */
const defaultAccountId=acType=>{const d=state.defaultAccounts||{};return acType==='bank'?d.bank:acType==='cc'?d.card:'';};
// After an <select> is rebuilt: keep the user's current pick, else the default account, else the remembered one
function keepInstSel(s,prev,ctx,acType){
  if(hasOpt(s,prev)){s.value=prev;return;}
  const def=defaultAccountId(acType);
  if(hasOpt(s,def)){s.value=def;return;}
  const last=getLastEntry(ctx);
  if(last&&last.acType===acType&&hasOpt(s,last.inst))s.value=last.inst;
}
// Called once on boot (before rebuildAll) to pre-fill all three forms
function restoreLastEntries(){
  const e=getLastEntry('expense'),i=getLastEntry('income'),t=getLastEntry('transfer');
  // A remembered date is only reused on the same day it was saved — otherwise start on today
  const dateOk=c=>c&&c.date&&c.savedOn===today();
  if(e){
    if(['bank','cc','cash'].includes(e.acType))document.getElementById('e-actype').value=e.acType;
    if(e.category&&activeCats('expense').includes(e.category))selExpCat=e.category;
    if(dateOk(e))setDateVal('e-date',e.date);
  }
  if(i){
    if(['bank','cc','cash'].includes(i.acType))document.getElementById('i-actype').value=i.acType;
    if(i.category&&activeCats('income').includes(i.category))selIncCat=i.category;
    if(dateOk(i))setDateVal('i-date',i.date);
  }
  if(t&&dateOk(t))setDateVal('t-date',t.date);
}
function fillExpInst(){
  const t=document.getElementById('e-actype').value,s=document.getElementById('e-inst');
  const prev=s.dataset.ty===t?s.value:null;s.dataset.ty=t;
  _fillExpInst(t,s);keepInstSel(s,prev,'expense',t);
}
function _fillExpInst(t,s){
  s.innerHTML='';
  if(t==='bank'){if(!state.banks.length){s.innerHTML='<option value="">No banks added</option>';return;}state.banks.forEach(b=>s.innerHTML+=`<option value="${b.id}">${esc(b.name)}${b.id===defaultAccountId('bank')?' (default)':''}</option>`);}
  else if(t==='cc'){if(!state.cards.length){s.innerHTML='<option value="">No cards added</option>';return;}state.cards.forEach(c=>s.innerHTML+=`<option value="${c.id}">${esc(c.name)}${c.id===defaultAccountId('cc')?' (default)':''}</option>`);}
  else s.innerHTML='<option value="cash">Cash</option>';
}
function fillIncInst(){
  const t=document.getElementById('i-actype').value,s=document.getElementById('i-inst');
  const prev=s.dataset.ty===t?s.value:null;s.dataset.ty=t;
  _fillIncInst(t,s);keepInstSel(s,prev,'income',t);
}
function _fillIncInst(t,s){
  s.innerHTML='';
  if(t==='bank'){if(!state.banks.length)s.innerHTML='<option value="">No banks added</option>';else state.banks.forEach(b=>s.innerHTML+=`<option value="${b.id}">${esc(b.name)}${b.id===defaultAccountId('bank')?' (default)':''}</option>`);}
  else if(t==='cc'){if(!state.cards.length)s.innerHTML='<option value="">No cards added</option>';else state.cards.forEach(c=>s.innerHTML+=`<option value="${c.id}">${esc(c.name)}${c.id===defaultAccountId('cc')?' (default)':''}</option>`);}
  else s.innerHTML='<option value="cash">Cash</option>';
  document.getElementById('i-cc-hint')?.classList.toggle('hidden',t!=='cc');
}
function fillTransferOpts(){
  let html='';
  state.banks.forEach(b=>html+=`<option value="bank:${b.id}">${esc(b.name)} (Bank)</option>`);
  html+='<option value="cash">Cash</option>';
  state.cards.forEach(c=>html+=`<option value="cc:${c.id}">${esc(c.name)} (CC Bill)</option>`);
  state.investments.accounts.forEach(a=>html+=`<option value="inv:${a.id}">${esc(a.name)} (Investment)</option>`);
  const f=document.getElementById('t-from'),to=document.getElementById('t-to');
  const last=getLastEntry('transfer')||{};
  const pf=f.value||last.from,pt=to.value||last.to;
  f.innerHTML=html;to.innerHTML=html;
  if(hasOpt(f,pf))f.value=pf;
  if(hasOpt(to,pt))to.value=pt;
  else if(to.options.length>1)to.selectedIndex=f.selectedIndex===1?0:1;
}


/* ── Edit an existing log entry ───────────────────────────── */
const EDITABLE_TXN=t=>(t.type==='expense'||t.type==='income'||t.type==='transfer')&&!t.splitSettle;
function fillEditInst(selId){
  const t=document.getElementById('et-actype').value,s=document.getElementById('et-inst');
  if(t==='bank')s.innerHTML=state.banks.length?state.banks.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join(''):'<option value="">No banks added</option>';
  else if(t==='cc')s.innerHTML=state.cards.length?state.cards.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join(''):'<option value="">No cards added</option>';
  else s.innerHTML='<option value="cash">Cash</option>';
  if(selId)s.value=selId;
}
function openEditTxn(id){
  const t=state.transactions.find(x=>x.id===id);
  if(!t)return;
  if(!EDITABLE_TXN(t)){toast(t.splitSettle?'Split settlements can only be deleted':'Manage this from the Investments tab');return;}
  const isExp=t.type==='expense',isInc=t.type==='income',isTr=t.type==='transfer';
  const owed=isExp&&t.acType==='shared';
  document.getElementById('et-id').value=id;
  document.getElementById('et-title').textContent='Edit '+(isExp?'Expense':isInc?'Income':'Transfer');
  document.getElementById('et-amt').value=t.amount;
  document.getElementById('et-amt-label').textContent=(isExp&&t.shared)?'Total Bill Amount (INR)':'Amount (INR)';
  setDateVal('et-date',t.date);
  const shareWrap=document.getElementById('et-share-wrap');
  shareWrap.classList.toggle('hidden',!(isExp&&t.shared));
  document.getElementById('et-share').value=isExp&&t.shared?(t.myShare??t.amount):'';
  document.getElementById('et-cat-wrap').classList.toggle('hidden',isTr);
  document.getElementById('et-spread-wrap').classList.toggle('hidden',!(isExp||isInc));
  // "Paid for others" fits a normal expense; a split bill is money you expect back
  document.getElementById('et-others-wrap').classList.toggle('hidden',!(isExp&&!t.shared));
  document.getElementById('et-others').checked=isExp&&!t.shared&&!!t.forOthers;
  if(isExp||isInc){
    const sp=document.getElementById('et-spread'),n=String(spreadN(t));
    if(!Array.from(sp.options).some(o=>o.value===n))sp.insertAdjacentHTML('beforeend',`<option value="${n}">${n} months</option>`);
    sp.value=n;
  }
  document.getElementById('et-acc-wrap').classList.toggle('hidden',isTr||owed);
  document.getElementById('et-tr-wrap').classList.toggle('hidden',!isTr);
  document.getElementById('et-desc-label').textContent=isTr?'Note':'Description';
  document.getElementById('et-desc').value=(isTr?t.note:t.desc)||'';
  if(!isTr){
    const list=activeCats(isExp?'expense':'income');
    if(t.category&&!list.includes(t.category))list.unshift(t.category); // keep its own (possibly deleted) category
    document.getElementById('et-cat').innerHTML=list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
    document.getElementById('et-cat').value=t.category;
    if(!owed){
      const type=isExp?t.acType:t.destType,inst=isExp?t.acId:t.destId;
      document.getElementById('et-actype').value=type;
      fillEditInst(inst);
    }
  }else{
    let html='';
    state.banks.forEach(b=>html+=`<option value="bank:${b.id}">${esc(b.name)} (Bank)</option>`);
    html+='<option value="cash">Cash</option>';
    state.cards.forEach(c=>html+=`<option value="cc:${c.id}">${esc(c.name)} (CC Bill)</option>`);
    state.investments.accounts.forEach(a=>html+=`<option value="inv:${a.id}">${esc(a.name)} (Investment)</option>`);
    document.getElementById('et-from').innerHTML=html;document.getElementById('et-to').innerHTML=html;
    document.getElementById('et-from').value=t.fromKey;document.getElementById('et-to').value=t.toKey;
  }
  openModal('modal-txn-edit');
}
function saveEditTxn(){
  const t=state.transactions.find(x=>x.id===document.getElementById('et-id').value);
  if(!t){closeModal('modal-txn-edit');return;}
  const amt=Number(document.getElementById('et-amt').value),date=document.getElementById('et-date').value;
  const desc=document.getElementById('et-desc').value.trim();
  if(!amt||amt<=0){fieldError('et-amt','Enter a valid amount');return;}
  if(!date){fieldError('et-date','Select a date');return;}
  const accOk=(type,id)=>type==='cash'||(type==='bank'&&state.banks.some(b=>b.id===id))||(type==='cc'&&state.cards.some(c=>c.id===id));
  if(t.type==='transfer'){
    const from=document.getElementById('et-from').value,to=document.getElementById('et-to').value;
    if(!from||!to||from===to){fieldError('et-to','From and To must differ');return;}
    Object.assign(t,{amount:amt,date,fromKey:from,toKey:to,note:desc});
  }else{
    const category=document.getElementById('et-cat').value;
    if(!category){fieldError('et-cat','Select a category');return;}
    if(t.type==='expense'){
      const owed=t.acType==='shared';
      if(t.shared){
        const share=Number(document.getElementById('et-share').value);
        if(!(share>0)){fieldError('et-share','Enter your share amount');return;}
        if(share>amt){fieldError('et-share','Your share cannot exceed the total bill amount');return;}
        t.myShare=share;
      }else t.myShare=amt;
      if(!owed){
        const type=document.getElementById('et-actype').value,inst=type==='cash'?'cash':document.getElementById('et-inst').value;
        if(!accOk(type,inst)){fieldError('et-inst','No account selected');return;}
        t.acType=type;t.acId=inst;
      }
      if(!t.shared&&document.getElementById('et-others').checked)t.forOthers=true;else delete t.forOthers;
    }else{
      const type=document.getElementById('et-actype').value,inst=type==='cash'?'cash':document.getElementById('et-inst').value;
      if(!accOk(type,inst)){fieldError('et-inst','No account selected');return;}
      t.destType=type;t.destId=inst;
    }
    const sp=Number(document.getElementById('et-spread').value)||1;
    if(sp>1)t.spreadMonths=sp;else delete t.spreadMonths;
    if(t.loanId){
      const loan=state.loans.find(l=>l.id===t.loanId);
      if(loan)loan.outstanding=Math.max(0,(Number(loan.outstanding)||0)+(Number(t.amount)||0)-amt);
    }
    Object.assign(t,{amount:amt,date,category,desc});
  }
  saveState();closeModal('modal-txn-edit');rebuildAll();toast('Transaction updated');
}

/* ── Chips ────────────────────────────────────────────────── */
function renderChips(ctx){
  const id=ctx==='expense'?'e-chips':'i-chips',cats=activeCats(ctx);
  // A selected category that was since deleted is dropped from the form
  if(ctx==='expense'&&selExpCat&&!cats.includes(selExpCat))selExpCat=null;
  if(ctx==='income'&&selIncCat&&!cats.includes(selIncCat))selIncCat=null;
  const sel=ctx==='expense'?selExpCat:selIncCat,wrap=document.getElementById(id);
  wrap.innerHTML='';
  cats.forEach(cat=>{
    const col=catCol(ctx,cat),btn=document.createElement('button');
    btn.className='chip'+(cat===sel?' selected':'');
    btn.style.background=col.bg;btn.style.color=col.fg;btn.textContent=cat;
    btn.onclick=()=>{if(ctx==='expense')selExpCat=selExpCat===cat?null:cat;else selIncCat=selIncCat===cat?null:cat;renderChips(ctx);};
    wrap.appendChild(btn);
  });
  const plus=document.createElement('button');
  plus.className='chip';plus.style.background='#f4f3f0';plus.style.color='#78716c';
  plus.innerHTML=`<svg style="width:10px;height:10px;margin-right:3px" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>Add`;
  plus.onclick=()=>{document.getElementById('cat-ctx').value=ctx;document.getElementById('cat-title').textContent=ctx==='expense'?'Add Expense Category':'Add Income Category';document.getElementById('inp-cat').value='';openModal('modal-cat');};
  wrap.appendChild(plus);
  const manage=document.createElement('button');
  manage.className='chip';manage.style.background='#f4f3f0';manage.style.color='#78716c';
  manage.title=`Delete or restore ${ctx} categories`;
  manage.innerHTML=`<svg style="width:10px;height:10px;margin-right:3px" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>Manage`;
  manage.onclick=()=>openCatManager(ctx);
  wrap.appendChild(manage);
}
function saveCategory(){
  const ctx=document.getElementById('cat-ctx').value,name=document.getElementById('inp-cat').value.trim();
  if(!name){fieldError('inp-cat','Enter a name');return;}
  const existing=state.categories[ctx].find(c=>c.toLowerCase()===name.toLowerCase());
  if(existing&&isHiddenCat(ctx,existing)){ // re-adding a deleted category brings it back
    state.hiddenCategories[ctx]=state.hiddenCategories[ctx].filter(c=>c!==existing);
    saveState();closeModal('modal-cat');rebuildAll();toast(`"${existing}" restored`);return;
  }
  if(existing){fieldError('inp-cat','Already exists');return;}
  state.categories[ctx].push(name);saveState();renderChips(ctx);fillTxnFilterCatOpts();closeModal('modal-cat');toast('Category added');
}

/* ── Manage categories: delete (hide) and restore ────────────
   Deleting hides a category from every picker; records that use it keep it, and
   charts still show it. Its budget cap is removed so it stops counting. */
let _catMgrCtx='expense';
function openCatManager(ctx){_catMgrCtx=ctx;renderCatManager();openModal('modal-cat-manage');}
function catUsage(ctx,cat){
  const type=ctx==='expense'?'expense':'income';
  return{
    txns:state.transactions.filter(t=>t.type===type&&t.category===cat).length,
    recurring:(state.recurring||[]).filter(r=>(r.type==='income'?'income':'expense')===type&&r.category===cat&&r.active!==false).length
  };
}
function renderCatManager(){
  const ctx=_catMgrCtx;
  ['expense','income'].forEach(k=>document.getElementById('catm-tab-'+k).className='ttb'+(k===ctx?(k==='expense'?' ae':' ai'):''));
  const row=(cat,hidden)=>{
    const u=catUsage(ctx,cat),col=catCol(ctx,cat);
    const usage=`${u.txns} record${u.txns===1?'':'s'}`+(u.recurring?` · ${u.recurring} recurring`:'');
    const btn=hidden
      ?`<button class="btn-g" style="padding:4px 10px;font-size:.75rem" onclick="restoreCategory(${esc(JSON.stringify(cat))})">Restore</button>`
      :`<button class="btn-i danger" onclick="confirmDeleteCategory(${esc(JSON.stringify(cat))})" title="Delete ${esc(cat)}" aria-label="Delete ${esc(cat)}">
          <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>`;
    return`<div class="bud-row" style="${hidden?'opacity:.7':''}">
      <span style="width:8px;height:8px;border-radius:50%;background:${col.fg};flex-shrink:0;display:inline-block"></span>
      <span style="font-size:.82rem;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(cat)}</span>
      <span style="font-size:.72rem;color:var(--text-muted);flex-shrink:0">${usage}</span>${btn}</div>`;
  };
  const active=activeCats(ctx),hidden=(state.hiddenCategories[ctx]||[]);
  document.getElementById('catm-active').innerHTML=active.length?active.map(c=>row(c,false)).join(''):'<div style="font-size:.78rem;color:var(--text-muted)">No categories</div>';
  document.getElementById('catm-hidden-wrap').classList.toggle('hidden',!hidden.length);
  document.getElementById('catm-hidden').innerHTML=hidden.map(c=>row(c,true)).join('');
}
function confirmDeleteCategory(cat){
  const ctx=_catMgrCtx,u=catUsage(ctx,cat);
  const notes=[];
  if(u.txns)notes.push(`${u.txns} past record${u.txns===1?'':'s'} keep${u.txns===1?'s':''} this category and still show in charts.`);
  if(u.recurring)notes.push(`${u.recurring} active recurring entr${u.recurring===1?'y':'ies'} will keep logging under it — edit ${u.recurring===1?'it':'them'} to change that.`);
  if(ctx==='expense'&&state.categoryBudgets[cat])notes.push(`Its budget of ${fmt(state.categoryBudgets[cat])} will be removed.`);
  notes.push('You can restore it any time from Manage categories.');
  prepConfirm(`Delete "${cat}"?`,'Delete category');
  document.getElementById('confirm-body').textContent=`It will no longer appear when recording or picking a category. `+notes.join(' ');
  document.getElementById('confirm-ok-btn').onclick=()=>{
    closeModal('modal-confirm');
    if(!state.hiddenCategories[ctx].includes(cat))state.hiddenCategories[ctx].push(cat);
    if(ctx==='expense')delete state.categoryBudgets[cat];
    cumulativeCatSelection=cumulativeCatSelection.filter(c=>c!==cat);
    saveState();rebuildAll();renderCatManager();
    toast(`"${cat}" deleted — Ctrl/Cmd+Z to undo`,4000);
  };
  openModal('modal-confirm');
}
function restoreCategory(cat){
  const ctx=_catMgrCtx;
  state.hiddenCategories[ctx]=state.hiddenCategories[ctx].filter(c=>c!==cat);
  saveState();rebuildAll();renderCatManager();toast(`"${cat}" restored`);
}

/* ── Txn toggle ───────────────────────────────────────────── */
function setTxn(type){
  txnType=type;
  ['expense','income','transfer'].forEach(t=>{
    const btn=document.getElementById(`tt-${t}`);
    btn.className='ttb'+(t===type?(t==='expense'?' ae':t==='income'?' ai':' at'):'');
    document.getElementById(`form-${t}`)[t===type?'classList':'classList'][t===type?'remove':'add']('hidden');
  });
}

function calculateCumulativeTotal(selectedCats){
  return sumShare(spendExps(selectedCats)); // same rules as the budget cards (see spendExps)
}

function cumulativeActiveCats(){const a=activeCats('expense'),sel=cumulativeCatSelection.filter(c=>a.includes(c));return sel.length?sel:a.slice(0,1);}
function renderCumulativeCategoryWidget(){
  const wrap=document.getElementById('cumulative-cat-widget');
  if(!wrap)return;
  const cats=activeCats('expense');
  const selCats=cumulativeActiveCats();
  const total=calculateCumulativeTotal(selCats);
  const scopeLabel=viewMode==='fy'?fyLabel(viewFY):mkLabel(viewMK);
  const scopeText=viewMode==='fy'?'FY total':'Month total';
  wrap.innerHTML=`
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
      <span style="font-weight:600;font-size:.875rem">Cumulative Category Spend</span>
      <span style="display:flex;align-items:center;gap:2px"><span class="slabel">${scopeLabel}</span>
        ${calcSrcBtn("showCalcInLog(cumulativeActiveCats())",'this total')}</span>
    </div>
    <div style="margin-bottom:10px">
      <div style="font-size:.72rem;color:#78716c;margin-bottom:6px">Select categories</div>
      <div id="cumulative-cat-list" style="display:flex;flex-wrap:wrap;gap:6px"></div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:baseline">
      <span style="font-size:.72rem;color:var(--text-muted)">${scopeText}</span>
      <span class="num" id="cumulative-cat-total" style="font-size:.93rem;font-weight:600;color:#1c1917">${fmt(total)}</span>
    </div>`;
  const list=document.getElementById('cumulative-cat-list');
  if(!cats.length){
    list.innerHTML='<div style="font-size:.78rem;color:var(--text-muted)">No expense categories available</div>';
    return;
  }
  cats.forEach(cat=>{
    const col=catCol('expense',cat);
    const label=document.createElement('label');
    label.className='chip';
    label.style.background=col.bg;
    label.style.color=col.fg;
    label.style.display='inline-flex';
    label.style.alignItems='center';
    label.style.gap='6px';
    label.innerHTML=`<input type="checkbox" data-cat="${esc(cat)}" ${selCats.includes(cat)?'checked':''} style="accent-color:${col.fg};margin:0"> <span>${esc(cat)}</span>`;
    label.querySelector('input').onchange=()=>{
      cumulativeCatSelection=Array.from(list.querySelectorAll('input[data-cat]:checked')).map(inp=>inp.dataset.cat);
      renderCumulativeCategoryWidget();
    };
    list.appendChild(label);
  });
}
function quickTransferIn(accountId){
  switchView('dashboard');
  setTxn('transfer');
  fillTransferOpts();
  document.getElementById('t-to').value='inv:'+accountId;
  setTimeout(()=>document.getElementById('form-transfer').scrollIntoView({behavior:'smooth',block:'center'}),50);
}

/* ── Submit ───────────────────────────────────────────────── */
/* ── Roommate Split (shared expenses) ─────────────────────── */
let expSplitMode='fronted';
function toggleSplitPanel(){
  const on=document.getElementById('e-split-toggle').checked;
  if(on&&document.getElementById('e-others-toggle').checked){document.getElementById('e-others-toggle').checked=false;toggleForOthers();}
  document.getElementById('e-split-panel').classList.toggle('hidden',!on);
  document.getElementById('e-amt-label').textContent=on?'Total Bill Amount (₹)':'Amount (INR)';
  if(on){
    setSplitMode(expSplitMode);
    const shareInp=document.getElementById('e-my-share');
    if(!shareInp.value)shareInp.value=document.getElementById('e-amt').value||'';
  }else{
    document.getElementById('e-acc-row').classList.remove('hidden');
  }
  updateMoreOptsSummary('expense');
}
/* "Paid for others": gifts, family tickets etc. Debits the account but stays out of budgets, charts and
   analytics. A split bill is money you expect back, so the two options switch each other off. */
function toggleForOthers(){
  const on=document.getElementById('e-others-toggle').checked;
  document.getElementById('e-others-note').classList.toggle('hidden',!on);
  if(on&&document.getElementById('e-split-toggle').checked){document.getElementById('e-split-toggle').checked=false;toggleSplitPanel();}
  updateMoreOptsSummary('expense');
}
function setSplitMode(mode){
  expSplitMode=mode;
  document.getElementById('e-split-fronted-btn').classList.toggle('active',mode==='fronted');
  document.getElementById('e-split-owed-btn').classList.toggle('active',mode==='owed');
  document.getElementById('e-split-fronted-note').classList.toggle('hidden',mode!=='fronted');
  document.getElementById('e-split-owed-note').classList.toggle('hidden',mode!=='owed');
  document.getElementById('e-acc-row').classList.toggle('hidden',mode==='owed');
  updateMoreOptsSummary('expense');
}
function onExpAmtInput(){
  if(!document.getElementById('e-split-toggle').checked)return;
  const shareInp=document.getElementById('e-my-share');
  // keep "My Share" in sync with the total until the user edits it manually
  if(shareInp.dataset.touched)return;
  shareInp.value=document.getElementById('e-amt').value||'';
}
function calcEqualShare(){
  const amt=Number(document.getElementById('e-amt').value)||0;
  const n=Number(document.getElementById('e-split-people').value)||4;
  if(amt<=0||n<=0){fieldError('e-split-people','Enter the total bill amount and number of people first');return;}
  const shareInp=document.getElementById('e-my-share');
  shareInp.value=(amt/n).toFixed(2);
  shareInp.dataset.touched='1';
}
function resetSplitPanel(){
  document.getElementById('e-split-toggle').checked=false;
  const shareInp=document.getElementById('e-my-share');
  shareInp.value='';delete shareInp.dataset.touched;
  document.getElementById('e-split-people').value='';
  expSplitMode='fronted';
  toggleSplitPanel();
}

function submitExpense(){
  const n0=state.transactions.length; // entries added by this submit get highlighted in the log
  const amt=Number(document.getElementById('e-amt').value),date=document.getElementById('e-date').value;
  const desc=document.getElementById('e-desc').value.trim();
  const isSplit=document.getElementById('e-split-toggle').checked;
  const forOthers=!isSplit&&document.getElementById('e-others-toggle').checked,othersField=forOthers?{forOthers:true}:{};
  const isRecur=document.getElementById('e-recur-toggle').checked;
  const spread=Number(document.getElementById('e-spread').value)||1,spreadField=spread>1?{spreadMonths:spread}:{};
  if(!amt||amt<=0){fieldError('e-amt','Enter a valid amount');return;}
  if(!date){fieldError('e-date','Select a date');return;}
  if(!selExpCat){fieldError('e-chips','Select a category');return;}

  let myShare=amt;
  if(isSplit){
    myShare=Number(document.getElementById('e-my-share').value);
    document.getElementById('e-more').open=true; // split fields live in "Additional options"
    if(!(myShare>0)){fieldError('e-my-share','Enter your share amount');return;}
    if(myShare>amt){fieldError('e-my-share','Your share cannot exceed the total bill amount');return;}
  }

  const tags=selExpTags.slice();
  let acType,acId;
  if(isSplit&&expSplitMode==='owed'){
    acType='shared';acId=null;
    state.transactions.push({id:uid(),date,type:'expense',amount:amt,acType,acId,category:selExpCat,desc,myShare,shared:true,sharedMode:'owed',settled:false,tags,...spreadField});
  }else{
    acType=document.getElementById('e-actype').value;
    const ai=document.getElementById('e-inst').value;
    if((acType==='bank'&&!state.banks.some(b=>b.id===ai))||(acType==='cc'&&!state.cards.some(c=>c.id===ai))){fieldError('e-inst','No account selected');return;}
    acId=acType==='cash'?'cash':ai;
    state.transactions.push({id:uid(),date,type:'expense',amount:amt,acType,acId,category:selExpCat,desc,myShare,shared:isSplit,sharedMode:isSplit?'fronted':undefined,settled:isSplit?false:undefined,tags,...spreadField,...othersField});
  }
  if(isRecur){
    const freq=document.getElementById('e-recur-freq').value,remindDays=Number(document.getElementById('e-recur-remind').value);
    createRecurringFromEntry({type:'expense',amount:amt,acType,acId,category:selExpCat,desc,myShare,shared:isSplit,sharedMode:isSplit?expSplitMode:undefined,forOthers,tags,frequency:freq,remindDays,anchorDate:date});
  }
  rememberLastEntry('expense',{acType:document.getElementById('e-actype').value,inst:document.getElementById('e-inst').value,category:selExpCat,date});
  saveState();
  document.getElementById('e-amt').value='';document.getElementById('e-desc').value='';document.getElementById('e-spread').value='1';
  document.getElementById('e-others-toggle').checked=false;toggleForOthers();
  resetSplitPanel();resetRecurToggle('expense');resetTagInputs();
  rebuildAll();flashNewTxns(state.transactions.slice(n0).map(t=>t.id));btnDone(document.querySelector('#form-expense .ef-submit'),'Added');toast(isSplit?'Shared expense logged':forOthers?'Logged · not counted in your spending':'Expense logged');
}
function submitIncome(){
  const n0=state.transactions.length; // entries added by this submit get highlighted in the log
  const amt=Number(document.getElementById('i-amt').value),date=document.getElementById('i-date').value;
  const dt=document.getElementById('i-actype').value,di=document.getElementById('i-inst').value;
  const desc=document.getElementById('i-desc').value.trim();
  const isRecur=document.getElementById('i-recur-toggle').checked;
  const spread=Number(document.getElementById('i-spread').value)||1;
  if(!amt||amt<=0){fieldError('i-amt','Enter a valid amount');return;}
  if(!date){fieldError('i-date','Select a date');return;}
  if(!selIncCat){fieldError('i-chips','Select a source category');return;}
  if((dt==='bank'&&!state.banks.some(b=>b.id===di))||(dt==='cc'&&!state.cards.some(c=>c.id===di))){fieldError('i-inst','No account selected');return;}
  const destId=dt==='cash'?'cash':di;
  const tags=selIncTags.slice();
  state.transactions.push({id:uid(),date,type:'income',amount:amt,destType:dt,destId,category:selIncCat,desc,tags,...(spread>1?{spreadMonths:spread}:{})});
  if(isRecur){
    const freq=document.getElementById('i-recur-freq').value,remindDays=Number(document.getElementById('i-recur-remind').value);
    createRecurringFromEntry({type:'income',amount:amt,destType:dt,destId,category:selIncCat,desc,tags,frequency:freq,remindDays,anchorDate:date});
  }
  rememberLastEntry('income',{acType:dt,inst:di,category:selIncCat,date});
  saveState();document.getElementById('i-amt').value='';document.getElementById('i-desc').value='';document.getElementById('i-spread').value='1';
  resetRecurToggle('income');resetTagInputs();updateMoreOptsSummary('income');
  rebuildAll();flashNewTxns(state.transactions.slice(n0).map(t=>t.id));btnDone(document.querySelector('#form-income .ef-submit'),'Added');toast(dt==='cc'?'Income recorded — card due reduced':'Income recorded');
}
function submitTransfer(){
  const n0=state.transactions.length; // entries added by this submit get highlighted in the log
  const amt=Number(document.getElementById('t-amt').value),date=document.getElementById('t-date').value;
  const from=document.getElementById('t-from').value,to=document.getElementById('t-to').value;
  const note=document.getElementById('t-note').value.trim();
  if(!amt||amt<=0){fieldError('t-amt','Enter a valid amount');return;}
  if(!date){fieldError('t-date','Select a date');return;}
  if(from===to){fieldError('t-to','From and To must differ');return;}
  state.transactions.push({id:uid(),date,type:'transfer',amount:amt,fromKey:from,toKey:to,note});
  rememberLastEntry('transfer',{from,to,date});
  saveState();document.getElementById('t-amt').value='';document.getElementById('t-note').value='';
  rebuildAll();flashNewTxns(state.transactions.slice(n0).map(t=>t.id));btnDone(document.querySelector('#form-transfer .ef-submit'),'Recorded');toast('Transfer recorded');
}


/* "Additional options" accordion: the summary line shows what is set inside it (tags, repeat, spread)
   so nothing hidden there gets forgotten while it is collapsed */
function updateMoreOptsSummary(ctx){
  const p=ctx==='expense'?'e':'i';
  const el=document.getElementById(p+'-more-sum');if(!el)return;
  const parts=[];
  if(ctx==='expense'&&document.getElementById('e-split-toggle')?.checked)
    parts.push(expSplitMode==='owed'?'Split · someone else paid':'Split · I paid');
  if(ctx==='expense'&&document.getElementById('e-others-toggle')?.checked)parts.push('Paid for others');
  const tags=selTagsFor(ctx);
  if(tags.length)parts.push(tags.length===1?'#'+tags[0]:`${tags.length} tags`);
  if(document.getElementById(p+'-recur-toggle')?.checked){
    const f=document.getElementById(p+'-recur-freq');
    parts.push('Repeats '+(f?f.value:'monthly'));
  }
  const sp=Number(document.getElementById(p+'-spread')?.value)||1;
  if(sp>1)parts.push(`Spread ${sp} months`);
  el.textContent=parts.length?parts.join(' · '):(ctx==='expense'?'Split · For others · ':'')+'Tags · Repeat · Spread';
  el.classList.toggle('set',parts.length>0);
}
