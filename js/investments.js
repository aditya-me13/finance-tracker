/* ── Investments ──────────────────────────────────────────── */
const invAccTypeLabel=t=>t==='demat'?'Demat Account':'Mutual Fund Platform';
const invHoldTypeLabel=t=>t==='mf'?'Mutual Fund':t==='etf'?'ETF':'Stock';
/* Stocks and ETFs both trade on NSE and share the symbol-based price lookup */
const isExchangeTraded=t=>t==='stock'||t==='etf';
const invBucketKey=t=>t==='stock'?'Stock':t==='etf'?'ETF':'MF';

/* Non-SIP holdings can be entered by units or by rupee amount (units = amount / price) */
function holdEntryMode(){
  const t=document.getElementById('inv-hold-type').value;
  return t==='sip'?'units':(document.getElementById('inv-hold-entry-mode').value||'units');
}
function toggleHoldEntryMode(){
  const t=document.getElementById('inv-hold-type').value;
  const m=holdEntryMode();
  document.getElementById('inv-hold-entry-mode-wrap').classList.toggle('hidden',t==='sip');
  if(t!=='sip'){
    document.getElementById('inv-hold-units-label').textContent=m==='amount'?'Amount Invested (₹)':'Units / Quantity';
    const ui=document.getElementById('inv-hold-units');
    ui.step=m==='amount'?'0.01':'0.001';
  }
  updateHoldUnitsPreview();
}
function updateHoldUnitsPreview(){
  const el=document.getElementById('inv-hold-units-preview');
  if(!el)return;
  // Live conversion under the first field: units → total amount, amount → units, SIP → total over the duration
  const val=Number(document.getElementById('inv-hold-units').value)||0;
  const price=Number(document.getElementById('inv-hold-buy').value)||0;
  const type=document.getElementById('inv-hold-type').value,mode=holdEntryMode();
  const u=n=>Number(n).toLocaleString('en-IN',{maximumFractionDigits:4});
  let msg='',ok=false;
  if(type==='sip'){
    const months=Math.floor(price);
    if(val>0&&months>0&&holdSipMode()==='auto'){
      // Ongoing SIP: only installments already due are deducted now (less those an edited SIP has logged)
      const date=document.getElementById('inv-hold-date').value;
      const editId=document.getElementById('inv-hold-id').value,eh=editId?state.investments.holdings.find(x=>x.id===editId):null;
      const due=date?sipAutoDue({date,durationMonths:months}).length:0;
      const logged=eh&&eh.sipAuto&&eh.date===date?sipLoggedCount(eh):0,dueNow=Math.max(0,due-logged);
      msg=`${fmt(val)} × ${months} months = ${fmt(val*months)} in total · ${logged?`${logged} already logged · `:''}due now: ${fmt(val*dueNow)}`;ok=true;
    }else if(val>0&&months>0){msg=`= ${fmt(val*months)} total (${fmt(val)} × ${months} month${months===1?'':'s'})`;ok=true;}
    else if(val>0)msg='Enter the duration to see the total invested.';
  }else if(mode==='amount'){
    if(val>0&&price>0){msg=`≈ ${u(val/price)} units at ${fmt(price)}/unit`;ok=true;}
    else if(val>0)msg='Enter the price/NAV (or use Fetch) to calculate units.';
  }else{
    if(val>0&&price>0){msg=`= ${fmt(val*price)} total (${u(val)} × ${fmt(price)})`;ok=true;}
    else if(val>0)msg='Enter the buy price (or use Fetch) to see the total amount.';
  }
  el.textContent=msg;
  el.style.color=ok?'#166534':'#a8a29e';
  el.style.fontWeight=ok?'600':'400';
}

function toggleHoldLookupFields(){
  const t=document.getElementById('inv-hold-type').value;
  document.getElementById('inv-hold-stock-wrap').classList.toggle('hidden',!isExchangeTraded(t));
  document.getElementById('inv-hold-mf-wrap').classList.toggle('hidden',isExchangeTraded(t));
  document.getElementById('inv-hold-buy-mode-wrap').classList.toggle('hidden',t==='sip');
  const unitsLabel=document.getElementById('inv-hold-units-label');
  const buyLabel=document.getElementById('inv-hold-buy-label');
  const unitsInput=document.getElementById('inv-hold-units');
  const buyInput=document.getElementById('inv-hold-buy');
  if(t==='sip'){
    unitsLabel.textContent='Monthly SIP Amount (₹)';
    buyLabel.textContent='Duration (months)';
    unitsInput.step='0.01';
    unitsInput.placeholder='2500';
    buyInput.step='1';
    buyInput.placeholder='36';
    document.getElementById('inv-hold-mf-wrap').classList.remove('hidden');
  }else{
    unitsLabel.textContent=holdEntryMode()==='amount'?'Amount Invested (₹)':'Units / Quantity';
    buyLabel.textContent='Avg. Buy Price (₹/unit)';
    unitsInput.step=holdEntryMode()==='amount'?'0.01':'0.001';
    unitsInput.placeholder='0';
    buyInput.step='0.01';
    buyInput.placeholder='0.00';
    document.getElementById('inv-hold-mf-wrap').classList.toggle('hidden',t!=='mf');
  }
  toggleHoldPriceMode();
  document.getElementById('inv-hold-entry-mode-wrap').classList.toggle('hidden',t==='sip');
  updateSipModeUI();
}
/* A SIP series is one of two kinds:
   'auto' = a new or running SIP: one installment a month from the first installment date. Only the
            installments that are due get logged (on app open), so the balance only has to cover those.
   'past' = installments that already happened, one a month, ending on the date picked; all deducted at once. */
const holdSipMode=()=>document.getElementById('inv-hold-type').value==='sip'?(document.getElementById('inv-hold-sip-mode').value||'auto'):'';
function updateSipModeUI(){
  const mode=holdSipMode();
  document.getElementById('inv-hold-sip-mode-wrap').classList.toggle('hidden',!mode);
  document.getElementById('lbl-42').textContent=mode==='auto'?'First Installment':mode==='past'?'Latest Installment':'Purchase Date';
  document.getElementById('inv-hold-sip-hint').textContent=mode==='auto'
    ?'One installment is deducted each month on this day, starting on this date. Your balance only needs to cover the installments that are due. To stop the SIP later, set the duration to the installments already paid.'
    :mode==='past'?'Records installments that already happened, one a month, ending on this date. The total is deducted now.':'';
  updateHoldUnitsPreview();
}

function toggleHoldPriceMode(){
  const type=document.getElementById('inv-hold-type').value;
  const modeWrap=document.getElementById('inv-hold-buy-mode-wrap');
  const mode=document.getElementById('inv-hold-buy-mode').value;
  const hint=document.getElementById('inv-hold-buy-hint');
  const fetchBtn=document.getElementById('inv-hold-buy-fetch-btn');
  const buyInput=document.getElementById('inv-hold-buy');
  if(type==='sip'){
    modeWrap.classList.add('hidden');
    hint.textContent='';
    fetchBtn.textContent='Fetch';
    buyInput.readOnly=false;
    return;
  }
  modeWrap.classList.remove('hidden');
  buyInput.readOnly=false;
  fetchBtn.textContent=mode==='auto'?'Fetch now':'Fetch';
  hint.textContent=mode==='auto'
    ?'Auto fetch uses the purchase date to fill this price. You can still edit it manually before saving.'
    :'Manual entry is enabled. Use Fetch if you want to populate the price from the purchase date.';
}

async function resolveHoldPurchasePrice(type,date,symbol,schemeCode){
  if(isExchangeTraded(type)){
    if(!symbol)throw new Error('Enter an NSE symbol first');
    return await fetchStockPrice(symbol,date);
  }
  if(type==='mf'){
    if(!schemeCode)throw new Error('Select an AMFI scheme first');
    return await fetchMFNav(schemeCode,date);
  }
  throw new Error('Price fetch is only available for stocks, ETFs and mutual funds');
}

async function fetchHoldPurchasePrice(){
  const type=document.getElementById('inv-hold-type').value;
  const date=document.getElementById('inv-hold-date').value;
  const symbol=document.getElementById('inv-hold-symbol').value.trim().toUpperCase();
  const schemeCode=document.getElementById('inv-hold-schemecode').value.trim();
  if(type==='sip'){toast('Price fetch is not used for SIP series');return;}
  if(!date){fieldError('inv-hold-date','Select a purchase date');return;}
  try{
    const price=await resolveHoldPurchasePrice(type,date,symbol,schemeCode);
    document.getElementById('inv-hold-buy').value=price;
    updateHoldUnitsPreview();
    toast(`Fetched ${type==='mf'?'NAV':'price'} for ${date}`);
  }catch(e){
    toast(e?.message||'Could not fetch price');
  }
}

async function searchMF(){
  const q=document.getElementById('inv-hold-mfsearch').value.trim();
  const wrap=document.getElementById('inv-hold-mfresults');
  if(!q){wrap.innerHTML='';return;}
  wrap.innerHTML='<div style="font-size:.78rem;color:var(--text-muted);padding:4px 2px">Searching…</div>';
  try{
    const res=await fetchMFApi(`/mf/search?q=${encodeURIComponent(q)}`);
    const list=await res.json();
    if(!Array.isArray(list)||!list.length){wrap.innerHTML='<div style="font-size:.78rem;color:var(--text-muted);padding:4px 2px">No matches</div>';return;}
    wrap.innerHTML=list.slice(0,8).map(f=>{
      const code=esc(String(f.schemeCode||''));
      const name=esc(String(f.schemeName||''));
      return `<div class="sb-item" style="cursor:pointer" role="button" tabindex="0" data-mf-code="${code}" data-mf-name="${name}"><span class="sb-name">${name}</span></div>`;
    }).join('');
    wrap.querySelectorAll('[data-mf-code]').forEach(el=>{
      el.addEventListener('click',()=>pickMF(el.dataset.mfCode||'',el.dataset.mfName||''));
      el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickMF(el.dataset.mfCode||'',el.dataset.mfName||'');}});
    });
  }catch(e){
    wrap.innerHTML='<div style="font-size:.78rem;color:#ef4444;padding:4px 2px">Search failed — try again</div>';
  }
}
function pickMF(code,name){
  document.getElementById('inv-hold-schemecode').value=code;
  if(!document.getElementById('inv-hold-name').value.trim())document.getElementById('inv-hold-name').value=name;
  document.getElementById('inv-hold-mfresults').innerHTML='';
  document.getElementById('inv-hold-mfpicked').textContent=`Linked to scheme ${code} — ${name}`;
}

/* ── NSE ticker search (Stocks & ETFs) ───────────────────── */
let _tkTimer=null;
function debouncedSearchTicker(){
  clearTimeout(_tkTimer);
  _tkTimer=setTimeout(searchTicker,350);
}
function clearPickedTicker(){
  document.getElementById('inv-hold-symbol').value='';
  document.getElementById('inv-hold-tkpicked').textContent='';
  document.getElementById('inv-hold-tkresults').innerHTML='';
  document.getElementById('inv-hold-tksearch').value='';
}
function onHoldTypeChange(){
  /* a Stock pick isn't valid for an ETF (and vice versa), so start over */
  const t=document.getElementById('inv-hold-type').value;
  const prev=document.getElementById('inv-hold-tkresults').dataset.type;
  if(isExchangeTraded(t)&&prev&&prev!==t)clearPickedTicker();
  // A SIP is debited from a bank each month: a new one starts on "Direct Bank Account" (the default
  // bank), not on investment-account cash, which is often ₹0 and would refuse the first installment
  if(t==='sip'&&!document.getElementById('inv-hold-id').value&&state.banks.length&&document.getElementById('inv-hold-fund-mode').value==='inv'){
    document.getElementById('inv-hold-fund-mode').value='bank';
    fillInvHoldBankOpts(defaultAccountId('bank')||state.banks[0].id);
    toggleHoldFundingFields();
  }
  toggleHoldLookupFields();
}
async function searchTicker(){
  clearTimeout(_tkTimer);
  const q=document.getElementById('inv-hold-tksearch').value.trim();
  const type=document.getElementById('inv-hold-type').value;
  const wrap=document.getElementById('inv-hold-tkresults');
  const msg=(t,c='#a8a29e')=>{wrap.innerHTML=`<div style="font-size:.78rem;color:${c};padding:4px 2px">${t}</div>`;};
  if(!q){wrap.innerHTML='';return;}
  msg('Searching…');
  try{
    if(!STOCK_PROXY_URL||STOCK_PROXY_URL.includes('PASTE-YOUR'))throw new Error('Stock price proxy not configured yet');
    const res=await fetchT(`${STOCK_PROXY_URL}?search=${encodeURIComponent(q)}&type=${type==='etf'?'etf':'stock'}`);
    if(!res.ok)throw new Error('search failed');
    const j=await res.json();
    const list=(j.results||[]).slice(0,8);
    /* ignore a stale response if the user switched type or edited the query meanwhile */
    if(document.getElementById('inv-hold-tksearch').value.trim()!==q||document.getElementById('inv-hold-type').value!==type)return;
    wrap.dataset.type=type;
    if(!list.length){msg(`No NSE ${type==='etf'?'ETF':'stock'} matches`);return;}
    wrap.innerHTML=list.map(x=>{
      const sym=esc(x.symbol);
      const name=esc(String(x.name||x.symbol));
      return `<div class="sb-item" style="cursor:pointer" role="button" tabindex="0" data-tk-sym="${sym}" data-tk-name="${name}"><span class="sb-name"><b>${sym}</b> &middot; ${name}</span></div>`;
    }).join('');
    wrap.querySelectorAll('[data-tk-sym]').forEach(el=>{
      const pick=()=>pickTicker(el.dataset.tkSym||'',el.dataset.tkName||'',type);
      el.addEventListener('click',pick);
      el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}});
    });
  }catch(e){
    msg('Search failed — try again','#ef4444');
  }
}
function pickTicker(sym,name,type){
  document.getElementById('inv-hold-symbol').value=sym;
  document.getElementById('inv-hold-tkresults').innerHTML='';
  document.getElementById('inv-hold-tkresults').dataset.type=type;
  document.getElementById('inv-hold-tksearch').value='';
  if(!document.getElementById('inv-hold-name').value.trim())document.getElementById('inv-hold-name').value=name;
  document.getElementById('inv-hold-tkpicked').textContent=`Linked to ${sym} — ${name}`;
}

function openInvAccModal(id){
  document.getElementById('inv-acc-id').value=id||'';
  const isEdit=!!id;
  document.getElementById('modal-inv-acc-title').textContent=isEdit?'Edit Investment Account':'Add Investment Account';
  document.getElementById('inv-acc-save-btn').textContent=isEdit?'Save Changes':'Add';
  if(isEdit){
    const a=state.investments.accounts.find(x=>x.id===id);
    if(!a)return;
    document.getElementById('inv-acc-type').value=a.type;
    document.getElementById('inv-acc-name').value=a.name;
  }else{
    document.getElementById('inv-acc-type').value='demat';
    document.getElementById('inv-acc-name').value='';
  }
  openModal('modal-inv-acc');
}

function saveInvAccount(){
  const id=document.getElementById('inv-acc-id').value;
  const type=document.getElementById('inv-acc-type').value;
  const name=document.getElementById('inv-acc-name').value.trim();
  if(!name){fieldError('inv-acc-name','Enter an account name');return;}
  if(id){
    const a=state.investments.accounts.find(x=>x.id===id);
    if(a){a.type=type;a.name=name;}
  }else{
    state.investments.accounts.push({id:uid(),type,name});
  }
  saveState();closeModal('modal-inv-acc');rebuildAll();
  toast(`Investment account ${id?'updated':'added'}`);
}

function confirmDeleteInvAccount(id){
  const a=state.investments.accounts.find(x=>x.id===id);
  const name=a?a.name:'account';
  const holdCount=state.investments.holdings.filter(h=>h.accountId===id).length;
  prepConfirm('Delete investment account?','Delete account');
  document.getElementById('confirm-body').textContent=`Delete "${name}"? This will also delete ${holdCount} holding(s) and their linked transactions. You can undo this right after.`;
  document.getElementById('confirm-ok-btn').onclick=()=>{
    const removedAccount=a;
    const removedHoldings=state.investments.holdings.filter(h=>h.accountId===id);
    const holdIds=new Set(removedHoldings.map(h=>h.id));
    const gone=t=>(t.type==='invest'&&t.accountId===id)||(t.type==='divest'&&holdIds.has(t.holdingId));
    const removedTxns=state.transactions.filter(gone);
    state.investments.accounts=state.investments.accounts.filter(x=>x.id!==id);
    state.investments.holdings=state.investments.holdings.filter(h=>h.accountId!==id);
    state.transactions=state.transactions.filter(t=>!gone(t));
    saveState();rebuildAll();
    if(removedAccount)showUndoToast('Investment account deleted',()=>{
      state.investments.accounts.push(removedAccount);
      state.investments.holdings.push(...removedHoldings);
      state.transactions.push(...removedTxns);
      saveState();rebuildAll();toast('Restored');
    });
    closeModal('modal-confirm');
  };
  openModal('modal-confirm');
}

function fillInvHoldAccOpts(selectedId){
  const s=document.getElementById('inv-hold-acc');
  if(!state.investments.accounts.length){s.innerHTML='<option value="">No accounts — add one first</option>';return;}
  s.innerHTML=state.investments.accounts.map(a=>`<option value="${a.id}">${esc(a.name)} (${invAccTypeLabel(a.type)})</option>`).join('');
  if(selectedId)s.value=selectedId;
}

function fillInvHoldBankOpts(selectedId){
  const s=document.getElementById('inv-hold-bank');
  if(!state.banks.length){s.innerHTML='<option value="">No banks added</option>';return;}
  s.innerHTML=state.banks.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('');
  if(selectedId)s.value=selectedId;
}

function toggleHoldFundingFields(){
  const fundMode=document.getElementById('inv-hold-fund-mode').value;
  document.getElementById('inv-hold-bank-wrap').classList.toggle('hidden',fundMode!=='bank');
  updateInvHoldCashHint();
}

function renderInvTopSummary(){
  const wrap=document.getElementById('inv-top-summary');
  if(!wrap)return;
  const holdings=state.investments.holdings||[];
  const buckets={MF:{invested:0,current:0},Stock:{invested:0,current:0},ETF:{invested:0,current:0}};
  holdings.forEach(h=>{
    const key=invBucketKey(h.type);
    const m=holdMetrics(h);
    buckets[key].invested+=m.invested;
    buckets[key].current+=m.currentValue;
  });
  const bal=computeBal();
  const totalInvested=buckets.MF.invested+buckets.Stock.invested+buckets.ETF.invested;
  const totalCurrent=buckets.MF.current+buckets.Stock.current+buckets.ETF.current;
  const cashValue=bal.totInvCash+bal.ca+bal.totBank-bal.totCC;
  const mode=invSummaryMode;
  const mainLabel=mode==='cash'?'Overall Cash':'Total Amount Invested';
  const mainValue=mode==='cash'?fmt(cashValue):fmt(totalInvested);
  const subLine=mode==='cash'?'Across bank, cash and investment balances':'MF + Stocks + ETFs';
  const rows=mode==='cash'
    ?[`<div class="row"><span>Investment cash</span><span class="num">${fmt(bal.totInvCash)}</span></div>`,`<div class="row"><span>Bank + cash</span><span class="num">${fmt(bal.totBank+bal.ca)}</span></div>`]
    :[`<div class="row"><span>Stocks (Equity)</span><span class="num">${fmt(buckets.Stock.invested)}</span></div>`,`<div class="row"><span>ETFs</span><span class="num">${fmt(buckets.ETF.invested)}</span></div>`,`<div class="row"><span>Mutual Funds</span><span class="num">${fmt(buckets.MF.invested)}</span></div>`];
  wrap.innerHTML=`
    <div class="stat-tile" style="padding:10px 12px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div>
          <div class="slabel" style="margin:0">${mainLabel}</div>
          <div class="val" style="color:#1c1917;font-size:clamp(.96rem,3.8vw,1.15rem);margin-top:2px">${mainValue}</div>
        </div>
        <button type="button" class="btn-g" style="padding:6px 9px;font-size:.78rem;white-space:nowrap" onclick="toggleInvSummaryMode()">${mode==='cash'?'Show invested':'Show cash'}</button>
      </div>
      <div class="delta" style="color:var(--text-muted)">${subLine}</div>
      ${mode==='cash'?'':`<div class="stat-breakdown">${rows.join('')}</div>`}
    </div>`;
}

function toggleInvSummaryMode(){
  invSummaryMode=invSummaryMode==='cash'?'invested':'cash';
  renderInvTopSummary();
}

function updateInvHoldCashHint(){
  const accId=document.getElementById('inv-hold-acc').value;
  const hint=document.getElementById('inv-hold-cash-hint');
  const bal=computeBal();
  const editId=document.getElementById('inv-hold-id').value;
  const fundMode=document.getElementById('inv-hold-fund-mode')?.value||'inv';
  const bankId=document.getElementById('inv-hold-bank')?.value||'';
  const h=editId?state.investments.holdings.find(x=>x.id===editId):null;
  if(!accId){hint.textContent='';return;}
  let avail=0,label='';
  if(fundMode==='bank'){
    if(!bankId){hint.textContent='Select a bank account';hint.style.color='#a8a29e';return;}
    avail=bal.bk[bankId]||0;
    label='Available cash in this bank account';
    if(h&&h.sourceKey===`bank:${bankId}`)avail+=(Number(h.units)||0)*(Number(h.buyPrice)||0);
  }else{
    avail=bal.iv[accId]||0;
    label='Available cash in this investment account';
    if(h&&h.accountId===accId&&(!h.sourceKey||h.sourceKey===`inv:${accId}`))avail+=(Number(h.units)||0)*(Number(h.buyPrice)||0);
  }
  hint.innerHTML=`${label}: <b>${fmt(avail)}</b>`;
  hint.style.color=avail>0?'#a8a29e':'#ef4444';
}

function openInvHoldModal(accId, holdId){
  if(!state.investments.accounts.length){toast('Add an investment account first');return;}
  document.getElementById('inv-hold-id').value=holdId||'';
  const isEdit=!!holdId;
  document.getElementById('modal-inv-hold-title').textContent=isEdit?'Edit Holding':'Add Holding';
  document.getElementById('inv-hold-save-btn').textContent=isEdit?'Save Changes':'Add';
  document.getElementById('inv-hold-mfresults').innerHTML='';
  document.getElementById('inv-hold-mfpicked').textContent='';
  document.getElementById('inv-hold-mfsearch').value='';
  document.getElementById('inv-hold-schemecode').value='';
  clearPickedTicker();
  delete document.getElementById('inv-hold-tkresults').dataset.type;
  if(isEdit){
    const h=state.investments.holdings.find(x=>x.id===holdId);
    if(!h)return;
    fillInvHoldAccOpts(h.accountId);
    const fundMode=h.sourceKey&&h.sourceKey.startsWith('bank:')?'bank':'inv';
    document.getElementById('inv-hold-fund-mode').value=fundMode;
    fillInvHoldBankOpts(h.sourceKey&&h.sourceKey.startsWith('bank:')?h.sourceKey.split(':')[1]:'');
    document.getElementById('inv-hold-type').value=h.type;
    document.getElementById('inv-hold-buy-mode').value=h.buyPriceMode||'manual';
    setDateVal('inv-hold-date',h.date||'');
    document.getElementById('inv-hold-name').value=h.name;
    document.getElementById('inv-hold-units').value=h.units;
    document.getElementById('inv-hold-buy').value=h.buyPrice;
    document.getElementById('inv-hold-nav').value=h.nav;
    document.getElementById('inv-hold-symbol').value=h.symbol||'';
    if(h.symbol){document.getElementById('inv-hold-tkpicked').textContent=`Linked to ${h.symbol}`;document.getElementById('inv-hold-tkresults').dataset.type=h.type;}
    if(h.schemeCode){
      document.getElementById('inv-hold-schemecode').value=h.schemeCode;
      document.getElementById('inv-hold-mfpicked').textContent=`Linked to scheme ${h.schemeCode}`;
    }
    if(h.type==='sip'){
      document.getElementById('inv-hold-units').value=h.monthlyAmount||'';
      document.getElementById('inv-hold-buy').value=h.durationMonths||'';
    }
  }else{
    fillInvHoldAccOpts(accId);
    document.getElementById('inv-hold-fund-mode').value='inv';
    fillInvHoldBankOpts(state.banks[0]?.id||'');
    document.getElementById('inv-hold-type').value='stock';
    document.getElementById('inv-hold-buy-mode').value='manual';
    setDateVal('inv-hold-date',today());
    document.getElementById('inv-hold-name').value='';
    document.getElementById('inv-hold-units').value='';
    document.getElementById('inv-hold-buy').value='';
    document.getElementById('inv-hold-nav').value='';
  }
  document.getElementById('inv-hold-entry-mode').value='units';
  const eh=isEdit?state.investments.holdings.find(x=>x.id===holdId):null;
  document.getElementById('inv-hold-sip-mode').value=eh&&eh.sipSeries&&!eh.sipAuto?'past':'auto'; // new SIPs default to ongoing
  toggleHoldLookupFields();
  toggleHoldFundingFields();
  openModal('modal-inv-hold');
  updateInvHoldCashHint();
}

let _savingHold=false;
/* The button says "Adding…" while the save runs (it may wait for the fund's NAV), and an unexpected
   error is shown instead of leaving the window open with no explanation */
async function saveInvHolding(){
  if(_savingHold)return;
  _savingHold=true;
  const btn=document.getElementById('inv-hold-save-btn'),label=btn.textContent;
  btn.disabled=true;btn.textContent=label==='Add'?'Adding…':'Saving…';
  try{await _saveInvHoldingImpl();}
  catch(e){console.error(e);toast('Could not save the holding: '+((e&&e.message)||e));}
  finally{_savingHold=false;btn.disabled=false;btn.textContent=label;}
}
/* "Not enough money" shown under the account the money comes from (scrolled into view), not as a toast */
function holdCashError(fundMode,msg){fieldError(fundMode==='bank'?'inv-hold-bank':'inv-hold-acc',msg);}
async function _saveInvHoldingImpl(){
  const id=document.getElementById('inv-hold-id').value;
  const accountId=document.getElementById('inv-hold-acc').value;
  const type=document.getElementById('inv-hold-type').value;
  const date=document.getElementById('inv-hold-date').value;
  const name=document.getElementById('inv-hold-name').value.trim();
  const units=Number(document.getElementById('inv-hold-units').value)||0;
  const buyPrice=Number(document.getElementById('inv-hold-buy').value)||0;
  const nav=Number(document.getElementById('inv-hold-nav').value)||0;
  const symbol=document.getElementById('inv-hold-symbol').value.trim().toUpperCase();
  const schemeCode=document.getElementById('inv-hold-schemecode').value.trim();
  const buyMode=document.getElementById('inv-hold-buy-mode').value;
  const fundMode=document.getElementById('inv-hold-fund-mode').value;
  const bankId=document.getElementById('inv-hold-bank').value;
  const sourceKey=fundMode==='bank'?`bank:${bankId}`:`inv:${accountId}`;
  if(!accountId){fieldError('inv-hold-acc','Select an account');return;}
  if(!name){fieldError('inv-hold-name','Enter a name');return;}
  if(isExchangeTraded(type)&&!symbol){fieldError('inv-hold-tksearch',`Search and select a ${type==='etf'?'ETF':'stock'} ticker from the list`);return;}
  if(units<=0){toast(type==='sip'?'Enter monthly SIP amount':(holdEntryMode()==='amount'?'Enter the amount invested':'Enter units/quantity'));return;}
  if(!date){fieldError('inv-hold-date','Select a purchase date');return;}
  const isSip=type==='sip';
  const sipAmount=isSip?units:0;
  const sipMonths=isSip?Math.max(0,Math.floor(buyPrice)):0;
  let buyPriceToSave=buyPrice;
  if(!isSip&&buyMode==='auto'){
    try{
      buyPriceToSave=await resolveHoldPurchasePrice(type,date,symbol,schemeCode);
      document.getElementById('inv-hold-buy').value=buyPriceToSave;
    }catch(e){
      toast(e?.message||'Could not fetch price');
      return;
    }
  }
  // Validate and fetch SIP data before anything is mutated, so a failure can't leave a half-edited holding
  let sipNav=0;
  if(isSip){
    if(!schemeCode){fieldError('inv-hold-mfsearch','Select an AMFI scheme for SIP series');return;}
    if(!sipMonths){fieldError('inv-hold-buy','Enter a valid SIP duration');return;}
    try{sipNav=nav||await fetchMFNav(schemeCode);}catch(e){toast(e?.message||'Could not fetch NAV');return;}
    if(!(sipNav>0)){toast('NAV unavailable for this scheme');return;}
    if(holdSipMode()==='auto'){
      saveAutoSipHolding({id,accountId,date,name,symbol,schemeCode,nav:sipNav,amount:sipAmount,months:sipMonths,sourceKey,fundMode,bankId});
      return;
    }
  }
  const amountMode=!isSip&&holdEntryMode()==='amount';
  if(amountMode&&!(buyPriceToSave>0)){toast('Enter the price/NAV per unit (or use Fetch) so units can be calculated');return;}
  const unitsFinal=amountMode?units/buyPriceToSave:units;
  const newAmount=isSip?sipAmount*sipMonths:(amountMode?units:units*buyPriceToSave);
  const bal=computeBal();
  if(id){
    const h=state.investments.holdings.find(x=>x.id===id);
    if(!h)return;
    if(state.transactions.some(x=>x.type==='divest'&&x.holdingId===h.id)){
      // Units/price/date changes would rewrite the cost of units that were already sold
      Object.assign(h,{name,nav,symbol,schemeCode});
      state.transactions.forEach(x=>{if(x.holdingId===h.id)x.name=name;});
      saveState();closeModal('modal-inv-hold');rebuildAll();
      toast('Holding has sales recorded — only name and current NAV were updated');
      return;
    }
    const oldAmount=h.sipAuto?sipLoggedAmount(h)
      :h.type==='sip'
      ?((Number(h.monthlyAmount)||0)*(Number(h.durationMonths)||0))
      :(Number(h.units)||0)*(Number(h.buyPrice)||0);
    const sameSource=(h.sourceKey||`inv:${h.accountId}`)===sourceKey;
    const availForThis=(fundMode==='bank'?(bal.bk[bankId]||0):(bal.iv[accountId]||0))+(sameSource?oldAmount:0);
    if(newAmount>availForThis){holdCashError(fundMode,`Not enough money: this needs ${fmt(newAmount)}, but only ${fmt(availForThis)} is available here.`);return;}
    if(h.type==='sip'&&h.seriesTxnIds?.length){
      state.transactions=state.transactions.filter(x=>!h.seriesTxnIds.includes(x.id));
    }else if(h.txnId){
      state.transactions=state.transactions.filter(x=>x.id!==h.txnId);
    }
    Object.assign(h,{accountId,type,date,name,units:isSip?sipAmount:unitsFinal,buyPrice:isSip?sipMonths:buyPriceToSave,nav,symbol,schemeCode,monthlyAmount:isSip?sipAmount:undefined,durationMonths:isSip?sipMonths:undefined,buyPriceMode:isSip?undefined:buyMode,sourceKey});
    delete h.sipAuto; // an ongoing SIP turned into a "past installments" series (or a single purchase)
    if(!isSip)delete h.sipSeries;
    if(isSip){
      const liveNav=sipNav;
      const series=[];
      let totalUnits=0;
      for(let i=0;i<sipMonths;i++){
        const txnDate=sipInstallmentDate(date,i); // next trading day if the market is closed
        const invested=sipAmount;
        const unitsBought=invested/liveNav;
        totalUnits+=unitsBought;
        series.push({id:uid(),type:'invest',date:txnDate,accountId,amount:invested,name,units:unitsBought,buyPrice:liveNav,holdingId:h.id,schemeCode,sipMonth:i+1,sourceKey});
      }
      series.sort((a,b)=>a.date.localeCompare(b.date));
      state.transactions.push(...series);
      Object.assign(h,{units:totalUnits,buyPrice:(sipAmount*sipMonths)/totalUnits,avgPriceFixed:true,nav:liveNav,txnId:series[series.length-1]?.id||'',seriesTxnIds:series.map(t=>t.id),monthlyAmount:sipAmount,durationMonths:sipMonths,sipSeries:true,sourceKey});
    }else{
      const txn=state.transactions.find(x=>x.id===h.txnId);
      if(txn)Object.assign(txn,{date,accountId,amount:newAmount,name,units:unitsFinal,buyPrice:buyPriceToSave,sourceKey});
      else{const tx={id:uid(),type:'invest',date,accountId,amount:newAmount,name,units:unitsFinal,buyPrice:buyPriceToSave,holdingId:h.id,sourceKey};state.transactions.push(tx);h.txnId=tx.id;}
    }
  }else{
    const avail=bal.iv[accountId]||0;
    const directAvail=fundMode==='bank'?(bal.bk[bankId]||0):avail;
    if(newAmount>directAvail){holdCashError(fundMode,`Not enough money: this needs ${fmt(newAmount)}, but only ${fmt(directAvail)} is available here.`);return;}
    if(isSip){
      const liveNav=sipNav;
      const hid=uid();
      const series=[];
      let totalUnits=0;
      for(let i=0;i<sipMonths;i++){
        const txnDate=sipInstallmentDate(date,i); // next trading day if the market is closed
        const invested=sipAmount;
        const unitsBought=invested/liveNav;
        totalUnits+=unitsBought;
        series.push({id:uid(),type:'invest',date:txnDate,accountId,amount:invested,name,units:unitsBought,buyPrice:liveNav,holdingId:hid,schemeCode,sipMonth:i+1,sourceKey});
      }
      series.sort((a,b)=>a.date.localeCompare(b.date));
      state.transactions.push(...series);
      state.investments.holdings.push({id:hid,accountId,type,date,name,units:totalUnits,buyPrice:(sipAmount*sipMonths)/totalUnits,avgPriceFixed:true,nav:liveNav,symbol,schemeCode,txnId:series[series.length-1]?.id||'',seriesTxnIds:series.map(t=>t.id),monthlyAmount:sipAmount,durationMonths:sipMonths,sipSeries:true,sourceKey});
    }else{
      const hid=uid(),tid=uid();
      state.investments.holdings.push({id:hid,accountId,type,date,name,units:unitsFinal,buyPrice:buyPriceToSave,nav,symbol,schemeCode,txnId:tid,buyPriceMode:buyMode,sourceKey});
      state.transactions.push({id:tid,type:'invest',date,accountId,amount:newAmount,name,units:unitsFinal,buyPrice:buyPriceToSave,holdingId:hid,sourceKey});
    }
  }
  saveState();closeModal('modal-inv-hold');rebuildAll();
  toast(`Holding ${id?'updated':'added'}`);
}

function confirmDeleteInvHolding(id){
  const h=state.investments.holdings.find(x=>x.id===id);
  prepConfirm('Delete holding?','Delete holding');
  document.getElementById('confirm-body').textContent=`Delete "${h?h.name:'holding'}"? The invested amount (and any sale proceeds from it) will be removed from your account balances. You can undo this right after.`;
  document.getElementById('confirm-ok-btn').onclick=()=>{
    let removedTxns=[];
    if(h){
      const ids=h.seriesTxnIds?.length?h.seriesTxnIds:[h.txnId];
      // Sales go with the holding, otherwise cash would get both the refunded cost and the proceeds
      const gone=x=>ids.includes(x.id)||((x.type==='divest'||x.type==='invest')&&x.holdingId===h.id);
      removedTxns=state.transactions.filter(gone);
      state.transactions=state.transactions.filter(x=>!gone(x));
    }
    state.investments.holdings=state.investments.holdings.filter(x=>x.id!==id);
    saveState();rebuildAll();
    if(h)showUndoToast('Holding deleted',()=>{
      state.investments.holdings.push(h);
      state.transactions.push(...removedTxns);
      saveState();rebuildAll();toast('Restored');
    });
    closeModal('modal-confirm');
  };
  openModal('modal-confirm');
}

function holdMetrics(h){
  const invested=h.units*h.buyPrice, currentValue=h.units*(Number(h.nav)||Number(h.buyPrice)||0);
  const gain=currentValue-invested, gainPct=invested>0?(gain/invested)*100:0;
  return{invested,currentValue,gain,gainPct};
}

/* ── Ongoing SIPs (h.sipAuto) ─────────────────────────────────
   h.date = first installment, h.monthlyAmount, h.durationMonths = number of installments.
   Installment n (1, 2, …) falls on that day each month, moved to the next trading day when the market
   is closed. Each one is logged only when it falls due (on app open, catching up any missed), paid from
   h.sourceKey, with a deterministic id so two devices never log the same installment twice. So the
   balance only ever has to cover the installment that is due, like a salary-funded monthly SIP.
   Units first use the latest NAV (navEst) and are corrected to that day's NAV once it is published.
   Installments carry sipNo, not sipMonth (sipMonth marks the "past installments" series, whose dates
   count backwards from h.date). */
const sipAutoDate=(h,n)=>nextMarketDay(shiftDateMonths(h.date,n-1));
const sipAutoTxnId=(h,n)=>`sip_${h.id}_${n}`;
/* Installments due up to `upto` (default today): [{n, date}] */
function sipAutoDue(h,upto=today()){
  const out=[],N=Math.floor(Number(h.durationMonths))||0;
  for(let n=1;n<=N;n++){const d=sipAutoDate(h,n);if(d>upto)break;out.push({n,date:d});}
  return out;
}
const sipBuys=h=>state.transactions.filter(t=>t.type==='invest'&&t.holdingId===h.id);
const sipLoggedCount=h=>sipBuys(h).length;
/* Amount the installments logged so far took, optionally only those paid from source key src */
const sipLoggedAmount=(h,src)=>sipBuys(h).filter(t=>!src||(t.sourceKey||`inv:${t.accountId}`)===src).reduce((s,t)=>s+(Number(t.amount)||0),0);
/* The next installment not logged yet, or null once the SIP is complete */
function sipAutoNext(h){
  const N=Math.floor(Number(h.durationMonths))||0,have=new Set(sipBuys(h).map(t=>t.id));
  for(let n=1;n<=N;n++)if(!have.has(sipAutoTxnId(h,n)))return{n,date:sipAutoDate(h,n)};
  return null;
}
/* Holdings-table line for an ongoing SIP */
function sipAutoLabel(h){
  const done=sipLoggedCount(h),N=Math.floor(Number(h.durationMonths))||0,nx=sipAutoNext(h);
  if(!nx)return`SIP · ${done}/${N} paid · completed`;
  return done?`SIP · ${done}/${N} paid · next ${fmtDate(nx.date)}`:`SIP · ${N} mo · starts ${fmtDate(nx.date)}`;
}
/* Log the installments of one ongoing SIP that are due but not logged yet. ids: Set of existing transaction ids */
function sipAutoLog(h,ids){
  const nav=Number(h.nav)||0;
  if(!h.sipAuto||!(nav>0))return 0;
  let added=0;
  sipAutoDue(h).forEach(({n,date})=>{
    const id=sipAutoTxnId(h,n);
    if(ids.has(id))return;
    const amount=Number(h.monthlyAmount)||0;
    state.transactions.push({id,type:'invest',date,accountId:h.accountId,amount,name:h.name,units:amount/nav,buyPrice:nav,holdingId:h.id,schemeCode:h.schemeCode,sipNo:n,sourceKey:h.sourceKey,navEst:true});
    ids.add(id);added++;
  });
  return added;
}
/* An ongoing SIP's totals from its installments and sales: units held, average cost, installment ids */
function sipAutoSync(h){
  const buys=sipBuys(h).sort((a,b)=>a.date.localeCompare(b.date));
  const bought=buys.reduce((s,t)=>s+(Number(t.units)||0),0),spent=buys.reduce((s,t)=>s+(Number(t.amount)||0),0);
  const sold=state.transactions.filter(t=>t.type==='divest'&&t.holdingId===h.id).reduce((s,t)=>s+(Number(t.units)||0),0);
  h.units=Math.max(0,Number((bought-sold).toFixed(6)));
  h.buyPrice=bought>0?spent/bought:0;
  h.seriesTxnIds=buys.map(t=>t.id);
  h.txnId=buys.length?buys[buys.length-1].id:'';
}
/* On app open: log every ongoing SIP installment that has fallen due since the last visit */
function generateDueSIPs(){
  const ids=new Set(state.transactions.map(t=>t.id));
  let count=0;
  (state.investments.holdings||[]).forEach(h=>{
    if(!h.sipAuto)return;
    const n=sipAutoLog(h,ids);
    if(n){count+=n;sipAutoSync(h);}
  });
  if(count){saveState({undo:false});toast(`${count} SIP installment${count>1?'s':''} auto-logged`);}
  refineSipNavs();
}
/* Installments logged at an estimated NAV get their own day's NAV once it is published (from the next
   day on). One history request per fund; a failure keeps the estimate and is retried on the next open. */
let _refiningSip=false;
async function refineSipNavs(){
  if(_refiningSip)return;
  const todayStr=today();
  const pend=state.transactions.filter(t=>t.type==='invest'&&t.navEst&&t.schemeCode&&t.date<todayStr);
  if(!pend.length)return;
  _refiningSip=true;
  try{
    const isoOf=d=>String(d).split('-').reverse().join('-'); // mfapi dates are DD-MM-YYYY, latest first
    const byCode=new Map();
    pend.forEach(t=>{if(!byCode.has(t.schemeCode))byCode.set(t.schemeCode,[]);byCode.get(t.schemeCode).push(t);});
    const fixes=[];
    for(const[code,list]of byCode){
      let hist;
      try{hist=await fetchMFHistory(code);}catch(e){continue;}
      const latest=hist.length?isoOf(hist[0].date):'';
      list.forEach(t=>{
        if(!latest||latest<t.date)return; // that day's NAV isn't out yet
        const m=hist.find(it=>isoOf(it.date)<=t.date),nav=Number(m&&m.nav);
        if(nav>0)fixes.push({id:t.id,nav});
      });
    }
    // Applied by id: a sync merge during the fetches may have replaced the state objects
    const touched=new Set();
    fixes.forEach(({id,nav})=>{
      const t=state.transactions.find(x=>x.id===id);
      if(!t||!t.navEst)return;
      t.buyPrice=nav;t.units=(Number(t.amount)||0)/nav;delete t.navEst;touched.add(t.holdingId);
    });
    if(!touched.size)return;
    state.investments.holdings.forEach(h=>{if(h.sipAuto&&touched.has(h.id))sipAutoSync(h);});
    saveState({undo:false});rebuildAll();
  }finally{_refiningSip=false;}
}
/* Add or edit an ongoing SIP. Only installments due by today are deducted now, so the check is against
   those, never the whole duration. Editing keeps installments already logged (a new amount or source
   applies from the next one); a new first-installment date, or turning a "past installments" series
   into an ongoing one, redoes the schedule. */
function saveAutoSipHolding(o){
  const bal=computeBal();
  const avail=o.fundMode==='bank'?(bal.bk[o.bankId]||0):(bal.iv[o.accountId]||0);
  const where=o.fundMode==='bank'?'bank account':'investment account';
  const ids=new Set(state.transactions.map(t=>t.id));
  const dueAll=sipAutoDue({date:o.date,durationMonths:o.months});
  let h=o.id?state.investments.holdings.find(x=>x.id===o.id):null;
  if(o.id&&!h)return;
  if(h){
    const rebuild=!h.sipAuto||h.date!==o.date;
    const logged=sipBuys(h);
    const hasSales=state.transactions.some(x=>x.type==='divest'&&x.holdingId===h.id);
    if(rebuild&&hasSales){fieldError('inv-hold-date','This SIP has sales recorded, so its schedule can\'t be redone. Keep the first installment date.');return;}
    if(!rebuild&&o.months<logged.length){fieldError('inv-hold-buy',`${logged.length} installments are already logged. Enter at least ${logged.length} (exactly ${logged.length} stops the SIP now).`);return;}
    const refund=rebuild?sipLoggedAmount(h,o.sourceKey):0;
    const dueNew=(rebuild?dueAll.length:Math.max(0,dueAll.length-logged.length))*o.amount;
    if(dueNew>0.004&&dueNew>avail+refund+0.004){holdCashError(o.fundMode,`Not enough money: ${fmt(dueNew)} is due now, but this ${where} has ${fmt(avail+refund)}. Pick a later first installment or another account.`);return;}
    if(rebuild){
      const gone=new Set(logged.map(t=>t.id).concat(h.seriesTxnIds||[]));
      state.transactions=state.transactions.filter(t=>!gone.has(t.id));
      gone.forEach(id=>ids.delete(id));
    }
    Object.assign(h,{accountId:o.accountId,type:'sip',date:o.date,name:o.name,nav:o.nav,symbol:o.symbol,schemeCode:o.schemeCode,monthlyAmount:o.amount,durationMonths:o.months,sourceKey:o.sourceKey,sipSeries:true,sipAuto:true,avgPriceFixed:true});
    delete h.buyPriceMode;
    state.transactions.forEach(t=>{if(t.holdingId===h.id)t.name=o.name;});
  }else{
    const dueNow=dueAll.length*o.amount;
    if(dueNow>0.004&&dueNow>avail+0.004){holdCashError(o.fundMode,`Not enough money: ${fmt(dueNow)} is due now (${dueAll.length} installment${dueAll.length===1?'':'s'}), but this ${where} has ${fmt(avail)}. Pick a later first installment or another account.`);return;}
    h={id:uid(),accountId:o.accountId,type:'sip',date:o.date,name:o.name,units:0,buyPrice:0,avgPriceFixed:true,nav:o.nav,symbol:o.symbol,schemeCode:o.schemeCode,txnId:'',seriesTxnIds:[],monthlyAmount:o.amount,durationMonths:o.months,sipSeries:true,sipAuto:true,sourceKey:o.sourceKey};
    state.investments.holdings.push(h);
  }
  sipAutoLog(h,ids);sipAutoSync(h);
  saveState();closeModal('modal-inv-hold');rebuildAll();
  const nx=sipAutoNext(h);
  toast(`SIP ${o.id?'updated':'added'}`+(nx?` · next installment ${fmtDate(nx.date)}`:''));
  refineSipNavs();
}

/* ── Sell Holding (cash out to bank / cash / investment account) ── */
function fillSellDestOpts(defaultVal){
  let html='<option value="cash">Cash</option>';
  state.banks.forEach(b=>html+=`<option value="bank:${b.id}">${esc(b.name)} (Bank)</option>`);
  state.investments.accounts.forEach(a=>html+=`<option value="inv:${a.id}">${esc(a.name)} (Investment Cash)</option>`);
  document.getElementById('inv-sell-dest').innerHTML=html;
  if(defaultVal)document.getElementById('inv-sell-dest').value=defaultVal;
}

function openInvSellModal(holdId){
  const h=state.investments.holdings.find(x=>x.id===holdId);
  if(!h){toast('Holding not found');return;}
  if(!(Number(h.units)>0)){toast('No units available to sell');return;}
  document.getElementById('inv-sell-hold-id').value=holdId;
  document.getElementById('inv-sell-name').textContent=`${h.name} (${invHoldTypeLabel(h.type)})`;
  document.getElementById('inv-sell-avail').textContent=`Available: ${h.units} units · Avg buy price ${fmt(h.buyPrice)} · Current NAV ${fmt(h.nav)}`;
  document.getElementById('inv-sell-units').value=h.units;
  document.getElementById('inv-sell-units').max=h.units;
  document.getElementById('inv-sell-price').value=h.nav||'';
  setDateVal('inv-sell-date',today());
  fillSellDestOpts(`inv:${h.accountId}`);
  updateSellPreview();
  openModal('modal-inv-sell');
}

function sellAllUnits(){
  const h=state.investments.holdings.find(x=>x.id===document.getElementById('inv-sell-hold-id').value);
  if(h)document.getElementById('inv-sell-units').value=h.units;
  updateSellPreview();
}

function updateSellPreview(){
  const h=state.investments.holdings.find(x=>x.id===document.getElementById('inv-sell-hold-id').value);
  const units=Number(document.getElementById('inv-sell-units').value)||0;
  const price=Number(document.getElementById('inv-sell-price').value)||0;
  const box=document.getElementById('inv-sell-preview');
  if(!h||!units||!price){box.textContent='Enter units and price to see a preview.';box.style.background='#f4f3f0';box.style.color='#57534e';return;}
  const proceeds=units*price;
  const cost=units*(Number(h.buyPrice)||0);
  const gain=proceeds-cost;
  box.style.background='#f4f3f0';box.style.color='#57534e';
  box.innerHTML=`Proceeds: <b>${fmt(proceeds)}</b> &nbsp;·&nbsp; Realized ${gain>=0?'gain':'loss'}: <b style="color:${gain>=0?'#166534':'#ef4444'}">${gain>=0?'+':''}${fmt(gain)}</b>`;
}

function saveInvSell(){
  const holdId=document.getElementById('inv-sell-hold-id').value;
  const h=state.investments.holdings.find(x=>x.id===holdId);
  if(!h){toast('Holding not found');return;}
  const units=Number(document.getElementById('inv-sell-units').value)||0;
  const price=Number(document.getElementById('inv-sell-price').value)||0;
  const date=document.getElementById('inv-sell-date').value;
  const dest=document.getElementById('inv-sell-dest').value;
  if(units<=0){fieldError('inv-sell-units','Enter units to sell');return;}
  if(units>Number(h.units)+1e-6){fieldError('inv-sell-units',`Only ${h.units} units available`);return;}
  if(price<=0){fieldError('inv-sell-price','Enter a valid sell price');return;}
  if(!date){fieldError('inv-sell-date','Select a sale date');return;}
  if(!dest){fieldError('inv-sell-dest','Select where to credit proceeds');return;}
  const amount=units*price;
  const costBasis=units*(Number(h.buyPrice)||0);
  state.transactions.push({id:uid(),type:'divest',date,accountId:h.accountId,holdingId:h.id,name:h.name,units,sellPrice:price,amount,costBasis,destKey:dest});
  h.units=Math.max(0,Number((Number(h.units)-units).toFixed(6)));
  saveState();closeModal('modal-inv-sell');rebuildAll();
  const gain=amount-costBasis;
  toast(`Sold ${units} units for ${fmt(amount)} (${gain>=0?'+':''}${fmt(gain)})`);
}

/* ── Live price fetching ──────────────────────────────────── */
function isoToDmy(iso){
  const [y,m,d]=iso.split('-');
  return `${d}-${m}-${y}`;
}

/* fetch with a timeout so a hung proxy can't freeze the UI */
function fetchT(url,ms=10000){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),ms);
  return fetch(url,{signal:ctl.signal}).catch(e=>{throw e&&e.name==='AbortError'?new Error('Request timed out'):e;}).finally(()=>clearTimeout(timer));
}
/* Share price lookups: a request already in flight for the same key is reused, and a good result is
   kept for PRICE_CACHE_MS. Failures are not kept, so a retry really retries. */
const PRICE_CACHE_MS=5*60*1000;
const _priceCache=new Map(); // key -> {at, promise}
function cachedLookup(key,fn){
  const hit=_priceCache.get(key);
  if(hit&&Date.now()-hit.at<PRICE_CACHE_MS)return hit.promise;
  const promise=fn().catch(e=>{if(_priceCache.get(key)?.promise===promise)_priceCache.delete(key);throw e;});
  _priceCache.set(key,{at:Date.now(),promise});
  return promise;
}
/* Requests to api.mfapi.in. Its server-side cache ignores the Origin header: when a non-browser client
   fetches a scheme first, the reply is cached without Access-Control-Allow-Origin and every browser
   then rejects it ("Failed to fetch") until that cache entry expires. A unique query value skips that
   cache. A network failure or server error is retried once after a short pause. */
const MF_API='https://api.mfapi.in';
async function fetchMFApi(path){
  const url=()=>`${MF_API}${path}${path.includes('?')?'&':'?'}t=${Date.now()}`;
  let res;
  try{res=await fetchT(url());if(res.status<500)return res;}catch(e){}
  await new Promise(r=>setTimeout(r,1500));
  try{return await fetchT(url());}
  catch(e){throw new Error(e&&e.message==='Request timed out'?'Mutual fund price service timed out':'Could not reach the mutual fund price service');}
}
/* Latest NAV only (a few hundred bytes): used for refreshing current prices */
function fetchMFLatest(schemeCode){
  const code=String(schemeCode).trim();
  return cachedLookup('mflatest:'+code,async()=>{
    const res=await fetchMFApi(`/mf/${encodeURIComponent(code)}/latest`);
    if(!res.ok)throw new Error('MF price request failed');
    const j=await res.json();
    const nav=Number(j?.data?.[0]?.nav);
    if(!nav)throw new Error('No NAV returned');
    return nav;
  });
}
/* One request returns a scheme's whole NAV history (latest first); any past date uses it */
function fetchMFHistory(schemeCode){
  const code=String(schemeCode).trim();
  return cachedLookup('mf:'+code,async()=>{
    const res=await fetchMFApi(`/mf/${encodeURIComponent(code)}`);
    if(!res.ok)throw new Error('MF history request failed');
    const j=await res.json();
    return Array.isArray(j?.data)?j.data:[];
  });
}
async function fetchMFNav(schemeCode,date=''){
  if(!date)return fetchMFLatest(schemeCode);
  const history=await fetchMFHistory(schemeCode);
  const target=Date.parse(`${date}T00:00:00`);
  const match=history.find(item=>Date.parse(`${item.date.split('-').reverse().join('-')}T00:00:00`)<=target);
  const nav=Number(match?.nav);
  if(!nav)throw new Error('No NAV returned for the selected date');
  return nav;
}
function fetchStockPrice(symbol,date=''){
  if(!STOCK_PROXY_URL||STOCK_PROXY_URL.includes('PASTE-YOUR'))return Promise.reject(new Error('Stock price proxy not configured yet'));
  return cachedLookup(`stock:${String(symbol).trim().toUpperCase()}|${date}`,()=>fetchStockPriceRaw(symbol,date));
}
async function fetchStockPriceRaw(symbol,date){
  const res=await fetchT(`${STOCK_PROXY_URL}?symbol=${encodeURIComponent(symbol)}${date?`&date=${encodeURIComponent(date)}`:''}`);
  if(!res.ok)throw new Error(date?'No price returned for the selected date':'Price proxy request failed');
  const j=await res.json();
  const price=Number(j.price);
  if(!price)throw new Error('No price returned');
  return price;
}
/* Which lookup a holding uses for its live price: 'mf' (AMFI NAV), 'stock' (NSE proxy) or '' (manual price) */
const holdPriceSource=h=>(h.type==='mf'||h.type==='sip')?(h.schemeCode?'mf':''):isExchangeTraded(h.type)?(h.symbol?'stock':''):'';
async function refreshAllPrices(){
  const holdings=state.investments.holdings;
  if(!holdings.length){toast('No holdings to refresh');return;}
  const btn=document.getElementById('refresh-prices-btn');
  const view=document.getElementById('view-invest');
  if(btn){btn.disabled=true;btnProgress(btn,0,'Refreshing…');}
  if(view)view.classList.add('px-loading'); // price-based figures pulse until the new prices land
  let ok=0,fail=0,manual=0,lookups=0,done=0;
  try{
    // Holdings of the same fund/stock (e.g. one per monthly SIP purchase) share a scheme code or
    // symbol: look each one up once, in small parallel batches, and give every holding that result.
    // A refresh always fetches fresh prices (the short lookup cache is cleared first).
    // Results are applied by id at the end: a sync merge during the fetches replaces the
    // state objects, and writes to the old ones would be lost.
    const keyOf=h=>holdPriceSource(h)?invGroupKey(h):''; // same grouping as the Combined tab
    const groups=new Map(); // key -> {src, code, ids}
    holdings.forEach(h=>{
      const k=keyOf(h);
      if(!k){manual++;return;}
      if(!groups.has(k))groups.set(k,{src:holdPriceSource(h),code:holdPriceSource(h)==='mf'?h.schemeCode:h.symbol,ids:[]});
      groups.get(k).ids.push(h.id);
    });
    _priceCache.clear();
    const results=new Map(); // key -> {price}|{error}
    const lookup=async([k,g])=>{
      try{results.set(k,{price:g.src==='mf'?await fetchMFNav(g.code):await fetchStockPrice(g.code),at:Date.now()});}
      catch(e){results.set(k,{error:(e&&e.message)||'Lookup failed',at:Date.now()});}
      done++;if(btn)btnProgress(btn,done/groups.size,`Refreshing ${done}/${groups.size}`); // the button fills as lookups finish
    };
    const entries=[...groups];
    for(let i=0;i<entries.length;i+=4)await Promise.all(entries.slice(i,i+4).map(lookup));
    lookups=entries.length;
    state.investments.holdings.forEach(h=>{
      const k=keyOf(h),r=k&&results.get(k);if(!r)return;
      if(r.error){h.priceError=r.error;h.priceErrorAt=r.at;fail++;}
      else{h.nav=r.price;h.priceUpdatedAt=r.at;delete h.priceError;ok++;}
    });
    state.investments.lastPriceRefresh={at:Date.now(),ok,fail,manual};
    saveState({undo:false});rebuildAll();
  }finally{
    if(btn){btn.disabled=false;btnProgressEnd(btn);btn.textContent='↻ Refresh Prices';}
    if(view)endSkeleton(view,'px-loading');
  }
  toast(`Updated ${ok} holding${ok===1?'':'s'} from ${lookups} price lookup${lookups===1?'':'s'}`+(fail?`, ${fail} failed`:'')+(manual?`, ${manual} manual`:'')+(fail?' — see the list above the table':''),3600);
}
/* "3:42 pm" for today, else "24 Nov, 3:42 pm" */
function fmtStamp(ms){
  const d=new Date(ms),t=d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
  return dateToStr(d)===today()?t:`${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0,3)}, ${t}`;
}
function priceStatusHtml(h){
  if(!holdPriceSource(h))return`<span class="px-st px-manual" title="No ${(h.type==='mf'||h.type==='sip')?'AMFI scheme code':'NSE symbol'} — edit the holding to add one, or the price stays as entered">manual</span>`;
  if(h.priceError)return`<span class="px-st px-fail" title="${esc(h.priceError)}${h.priceUpdatedAt?' · last good price '+fmtStamp(h.priceUpdatedAt):''}">failed${h.priceUpdatedAt?' · '+fmtStamp(h.priceUpdatedAt):''}</span>`;
  if(h.priceUpdatedAt)return`<span class="px-st px-ok" title="Price fetched ${fmtStamp(h.priceUpdatedAt)}">${fmtStamp(h.priceUpdatedAt)}</span>`;
  return`<span class="px-st px-manual" title="Click Refresh Prices to fetch">not fetched</span>`;
}
/* Banner under the page header: when prices were last refreshed, and which holdings failed */
function renderInvPriceStatus(){
  const el=document.getElementById('inv-price-status');if(!el)return;
  const holdings=state.investments.holdings||[],last=state.investments.lastPriceRefresh;
  if(!holdings.length){el.innerHTML='';return;}
  const failed=holdings.filter(h=>holdPriceSource(h)&&h.priceError);
  const manual=holdings.filter(h=>!holdPriceSource(h));
  const okN=holdings.filter(h=>holdPriceSource(h)&&!h.priceError&&h.priceUpdatedAt).length;
  const head=last?`Prices last refreshed <b>${fmtStamp(last.at)}</b>`:'Prices not refreshed yet';
  const counts=[`<span class="px-st px-ok">${okN} up to date</span>`];
  if(failed.length)counts.push(`<span class="px-st px-fail">${failed.length} failed</span>`);
  if(manual.length)counts.push(`<span class="px-st px-manual">${manual.length} manual</span>`);
  el.innerHTML=`<div class="inv-px-bar${failed.length?' has-fail':''}">
    <div class="inv-px-head"><span>${head}</span><span class="inv-px-counts">${counts.join('')}</span></div>
    ${failed.length?`<div class="inv-px-fails">${failed.map(h=>`<div><b>${esc(h.name)}</b> <span class="muted">${esc(h.symbol||('#'+h.schemeCode))}</span> — ${esc(h.priceError)}</div>`).join('')}</div>`:''}
  </div>`;
}

function renderInvestments(){
  const accounts=state.investments.accounts, holdings=state.investments.holdings;
  const bal=computeBal();

  let totInvested=0, totCurrent=0;
  holdings.forEach(h=>{const m=holdMetrics(h);totInvested+=m.invested;totCurrent+=m.currentValue;});
  const totGain=totCurrent-totInvested, totGainPct=totInvested>0?(totGain/totInvested)*100:0;
  const gc=totGain>=0?'#166534':'#ef4444';
  const invBuckets={MF:{invested:0,current:0,profit:0},Stock:{invested:0,current:0,profit:0},ETF:{invested:0,current:0,profit:0}};
  holdings.forEach(h=>{
    const key=invBucketKey(h.type);
    const m=holdMetrics(h);
    invBuckets[key].invested+=m.invested;
    invBuckets[key].current+=m.currentValue;
    invBuckets[key].profit+=m.gain;
  });
  const bucketReturnPct=v=>v.invested>0?(v.profit/v.invested)*100:0;
  const sgn=v=>v>=0?'+':'';
  const gcol=v=>v>=0?'#166534':'#ef4444';
  document.getElementById('inv-stat-tiles').innerHTML=[
    {label:'Invested',val:fmt(totInvested),color:'#1c1917',sub:`${holdings.length} holding(s)`},
    {label:'Current Value',val:fmt(totCurrent),color:'#1c1917',sub:'At last fetched prices'},
    {label:'Gain / Loss',val:`${sgn(totGain)}${fmt(totGain)}`,color:gc,sub:`${sgn(totGainPct)}${totGainPct.toFixed(2)}% overall return`},
    {label:'Available Cash',val:fmt(bal.totInvCash),color:'#1d4ed8',sub:'Transferred, not yet invested'},
  ].map(({label,val,color,sub})=>`
    <div class="stat-tile">
      <div class="slabel">${label}</div>
      <div class="val" style="color:${color}">${val}</div>
      <div class="delta" style="color:var(--text-muted)">${sub}</div>
    </div>`).join('');
  // One small table instead of repeating the Stock/ETF/MF breakdown inside every tile
  const typeRows=[['Stocks (Equity)',invBuckets.Stock],['ETFs',invBuckets.ETF],['Mutual Funds',invBuckets.MF]].filter(([,v])=>v.invested||v.current);
  const typeEl=document.getElementById('inv-type-table');
  if(typeEl)typeEl.innerHTML=!typeRows.length?'':`
    <div class="card" style="padding:0;margin-bottom:18px"><div class="inv-tbl-wrap"><table class="inv-tbl">
      <thead><tr><th>By asset type</th><th class="r">Invested</th><th class="r">Current value</th><th class="r">Gain / Loss</th><th class="r">Return</th><th class="r">Share of portfolio</th></tr></thead>
      <tbody>${typeRows.map(([n,v])=>{const r=bucketReturnPct(v);return`<tr>
        <td><b>${n}</b></td><td class="r num">${fmt(v.invested)}</td><td class="r num">${fmt(v.current)}</td>
        <td class="r num" style="color:${gcol(v.profit)}">${sgn(v.profit)}${fmt(v.profit)}</td>
        <td class="r num" style="color:${gcol(r)}">${sgn(r)}${r.toFixed(2)}%</td>
        <td class="r num">${totCurrent>0?((v.current/totCurrent)*100).toFixed(1):'0.0'}%</td></tr>`;}).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="r num">${fmt(totInvested)}</td><td class="r num">${fmt(totCurrent)}</td>
        <td class="r num" style="color:${gc}">${sgn(totGain)}${fmt(totGain)}</td><td class="r num" style="color:${gc}">${sgn(totGainPct)}${totGainPct.toFixed(2)}%</td><td class="r num">100%</td></tr></tfoot>
    </table></div></div>`;
  renderInvPriceStatus();

  const profitData=[
    {label:`MF ${invBuckets.MF.profit<0?'Loss':'Profit'}`,bg:'#dcfce7',fg:'#16a34a',value:Math.abs(invBuckets.MF.profit),raw:invBuckets.MF.profit},
    {bg:'#dbeafe',fg:'#2563eb',label:`Stock ${invBuckets.Stock.profit<0?'Loss':'Profit'}`,value:Math.abs(invBuckets.Stock.profit),raw:invBuckets.Stock.profit},
    {bg:'#fef3c7',fg:'#d97706',label:`ETF ${invBuckets.ETF.profit<0?'Loss':'Profit'}`,value:Math.abs(invBuckets.ETF.profit),raw:invBuckets.ETF.profit},
  ].filter(x=>x.value>0);
  const profitEmpty=!profitData.length;
  document.getElementById('inv-profit-empty').classList.toggle('hidden',!profitEmpty);
  if(profitEmpty){
    destroyChart('invProfit');
    document.getElementById('inv-profit-leg').innerHTML='';
  }else{
    const profitBgs=profitData.map(d=>d.bg);
    const profitFgs=profitData.map(d=>d.fg);
    destroyChart('invProfit');
    CH.invProfit=new Chart(document.getElementById('inv-profit-donut').getContext('2d'),{
      type:'doughnut',
      data:{labels:profitData.map(d=>d.label),datasets:[{data:profitData.map(d=>d.value),backgroundColor:profitBgs.slice(0,profitData.length),borderColor:profitFgs.slice(0,profitData.length),borderWidth:2,hoverOffset:4}]},
      options:{cutout:'67%',plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${fmt(c.raw)}`}}},responsive:true,maintainAspectRatio:true}
    });
    const totalProfit=profitData.reduce((s,d)=>s+d.value,0);
    document.getElementById('inv-profit-leg').innerHTML=profitData.map((d,i)=>`<div style="display:flex;align-items:center;gap:5px;min-width:0"><span style="width:8px;height:8px;border-radius:2px;background:${profitFgs[i]};flex-shrink:0"></span><span style="font-size:.78rem;color:#57534e;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.label)}</span><span class="num" style="font-size:.72rem;color:var(--text-muted)">${((d.value/totalProfit)*100).toFixed(0)}%</span></div>`).join('');
  }

  const allocData=[
    {label:'MF',bg:'#f0fdf4',fg:'#16a34a',value:invBuckets.MF.current},
    {label:'Stock',bg:'#eff6ff',fg:'#2563eb',value:invBuckets.Stock.current},
    {label:'ETF',bg:'#fffbeb',fg:'#d97706',value:invBuckets.ETF.current},
  ].filter(x=>x.value>0);
  const allocEmpty=!allocData.length;
  document.getElementById('inv-alloc-empty').classList.toggle('hidden',!allocEmpty);
  if(allocEmpty){
    destroyChart('invAlloc');
    document.getElementById('inv-alloc-leg').innerHTML='';
  }else{
    const allocBgs=allocData.map(d=>d.bg);
    const allocFgs=allocData.map(d=>d.fg);
    destroyChart('invAlloc');
    CH.invAlloc=new Chart(document.getElementById('inv-alloc-donut').getContext('2d'),{
      type:'doughnut',
      data:{labels:allocData.map(d=>d.label),datasets:[{data:allocData.map(d=>d.value),backgroundColor:allocBgs.slice(0,allocData.length),borderColor:allocFgs.slice(0,allocData.length),borderWidth:2,hoverOffset:4}]},
      options:{cutout:'67%',plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+fmt(c.raw)}}},responsive:true,maintainAspectRatio:true}
    });
    const totalAlloc=allocData.reduce((s,d)=>s+d.value,0);
    document.getElementById('inv-alloc-leg').innerHTML=allocData.map((d,i)=>`<div style="display:flex;align-items:center;gap:5px;min-width:0"><span style="width:8px;height:8px;border-radius:2px;background:${allocFgs[i]};flex-shrink:0"></span><span style="font-size:.78rem;color:#57534e;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.label)}</span><span class="num" style="font-size:.72rem;color:var(--text-muted)">${((d.value/totalAlloc)*100).toFixed(0)}%</span></div>`).join('');
  }

  const wrap=document.getElementById('inv-accounts-wrap');
  if(!accounts.length){
    wrap.innerHTML=`<div class="card" style="text-align:center;padding:32px 16px">
      <div style="font-size:.875rem;color:#78716c;margin-bottom:10px">No investment accounts yet</div>
      <button class="btn-p" onclick="openInvAccModal()">+ Add Your First Account</button>
    </div>`;
    return;
  }
  wrap.innerHTML=accounts.map((a,i)=>{
    const accHoldings=holdings.filter(h=>h.accountId===a.id);
    const invSum=accHoldings.reduce((s,h)=>s+holdMetrics(h).invested,0);
    const curSum=accHoldings.reduce((s,h)=>s+holdMetrics(h).currentValue,0);
    const gainSum=curSum-invSum, gainPctSum=invSum>0?(gainSum/invSum)*100:0;
    const color=IDOTS[i%IDOTS.length], gc2=gainSum>=0?'#166534':'#ef4444';
    const availCash=bal.iv[a.id]||0;
    const ui=invAccUI(a.id);
    return`<div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:11px;flex-wrap:wrap;gap:8px">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0">
          <span class="sb-dot" style="background:${color};width:9px;height:9px;flex-shrink:0"></span>
          <span style="font-weight:600;font-size:.875rem">${esc(a.name)}</span>
          <span class="badge-sm" style="background:#f4f3f0;color:#78716c">${invAccTypeLabel(a.type)}</span>
          <span class="badge-sm" style="background:#eff6ff;color:#1d4ed8" title="Uninvested cash available">${fmt(availCash)} cash</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <div style="text-align:right">
            <div class="num" style="font-size:.875rem;font-weight:600">${fmt(curSum)}</div>
            <div style="font-size:.68rem;color:${gc2}">${gainSum>=0?'+':''}${fmt(gainSum)} (${gainPctSum>=0?'+':''}${gainPctSum.toFixed(1)}%)</div>
          </div>
          <button class="btn-i" onclick="openInvAccModal('${a.id}')" title="Edit"><svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
          <button class="btn-i danger" onclick="confirmDeleteInvAccount('${a.id}')" title="Delete"><svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
        </div>
      </div>
      <div class="tg inv-tabs" role="tablist">
        ${INV_ACC_TABS.map(([k,label])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${ui.tab===k}" class="tp${ui.tab===k?' active':''}" onclick="setInvAccTab('${a.id}','${k}')">${label}</button>`).join('')}
      </div>
      <div id="inv-acc-body-${a.id}">${invAccBodyHtml(a.id)}</div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="sb-add" style="width:auto;height:auto;padding:5px 10px;border-radius:7px;display:inline-flex;gap:5px;align-items:center;border-style:dashed" onclick="quickTransferIn('${a.id}')">
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
          <span style="font-size:.78rem;font-weight:500">Transfer In</span>
        </button>
        <button class="sb-add" style="width:auto;height:auto;padding:5px 10px;border-radius:7px;display:inline-flex;gap:5px;align-items:center;border-style:dashed" onclick="openInvHoldModal('${a.id}')">
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
          <span style="font-size:.78rem;font-weight:500">Add Holding</span>
        </button>
      </div>
    </div>`;
  }).join('');
}


/* ── Holdings table ───────────────────────────────────────── */
const holdTypeBadge=h=>{
  const t=h.type==='sip'?['SIP','#dcfce7','#166534']:h.type==='mf'?['MF','#ede9fe','#5b21b6']:h.type==='etf'?['ETF','#fef3c7','#92400e']:['Stock','#dbeafe','#1e40af'];
  return`<span class="badge-sm" style="background:${t[1]};color:${t[2]}">${t[0]}</span>`;
};
const fmtUnits=n=>Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:3});
const invGcol=v=>v>=0?'#166534':'#ef4444',invSgn=v=>v>=0?'+':'';
const invIcon=d=>`<svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
/* One holding's table row (Holdings tab, and the purchases inside an open Combined group).
   extraCell: an extra cell inserted before the actions (the Combined table's XIRR column). */
function invHoldRowHtml(h,m,cls,extraCell=''){
  const code=h.symbol?esc(h.symbol):h.schemeCode?'#'+esc(h.schemeCode):'';
  const when=h.date?(h.sipAuto?sipAutoLabel(h):`${h.sipSeries?`SIP · ${h.durationMonths||'?'} mo · latest`:'Bought'} ${fmtDate(h.date)}`):'';
  return`<tr${cls?` class="${cls}"`:''}>
        <td class="inv-hold-cell"><div class="inv-hold-name" title="${esc(h.name)}">${esc(h.name)}</div>
          <div class="inv-sub">${holdTypeBadge(h)}${code?`<span>${code}</span>`:''}${when?`<span>${when}</span>`:''}</div></td>
        <td class="r num">${fmtUnits(h.units)}</td>
        <td class="r num">${fmt(h.buyPrice)}</td>
        <td class="r num">${fmt(h.nav||h.buyPrice)}<div class="inv-sub r">${priceStatusHtml(h)}</div></td>
        <td class="r num">${fmt(m.invested)}</td>
        <td class="r num"><b>${fmt(m.currentValue)}</b></td>
        <td class="r num" style="color:${invGcol(m.gain)}">${invSgn(m.gain)}${fmt(m.gain)}<div class="inv-sub r" style="color:${invGcol(m.gain)}">${invSgn(m.gainPct)}${m.gainPct.toFixed(2)}%</div></td>
        ${extraCell}<td class="r inv-act">
          ${h.units>0?`<button class="btn-i" onclick="openInvSellModal('${h.id}')" title="Sell">${invIcon('M17 7L7 17M7 17h10M7 17V7')}</button>`:''}
          <button class="btn-i" onclick="openInvHoldModal(null,'${h.id}')" title="Edit">${invIcon('M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z')}</button>
          <button class="btn-i danger" onclick="confirmDeleteInvHolding('${h.id}')" title="Delete">${invIcon('M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16')}</button>
        </td></tr>`;
}
function invHoldingsTableHtml(accHoldings){
  if(!accHoldings.length)return`<div style="font-size:.78rem;color:var(--text-muted);padding:10px 4px">No holdings yet</div>`;
  // Newest purchase first (SIPs use their latest installment date); undated holdings go last,
  // ties broken by current value
  // (an ongoing SIP sorts by its latest installment, or its first one before any is paid)
  const holdDate=h=>(h.sipAuto&&h.txnId&&state.transactions.find(t=>t.id===h.txnId)?.date)||h.date||'';
  const rows=accHoldings.map(h=>({h,m:holdMetrics(h),d:holdDate(h)})).sort((x,y)=>y.d.localeCompare(x.d)||y.m.currentValue-x.m.currentValue);
  const inv=rows.reduce((s,r)=>s+r.m.invested,0),cur=rows.reduce((s,r)=>s+r.m.currentValue,0),g=cur-inv,gp=inv>0?g/inv*100:0;
  let _stripe=0;
  return`<div class="inv-tbl-wrap"><table class="inv-tbl">
    <thead><tr><th>Holding</th><th class="r">Units</th><th class="r">Avg buy</th><th class="r">Current price</th><th class="r">Invested</th><th class="r">Current value</th><th class="r">Gain / Loss</th><th class="r" aria-label="Actions"></th></tr></thead>
    <tbody>${rows.map(({h,m,d},i)=>{
      // Coloured divider whenever the purchase month changes; stripes restart within each month
      const mk=d.slice(0,7);
      const newMonth=i===0||mk!==rows[i-1].d.slice(0,7);
      if(newMonth)_stripe=0;else _stripe++;
      const n=rows.filter(r=>r.d.slice(0,7)===mk).length;
      const sep=newMonth?`<tr class="inv-month-sep"><td colspan="8"><span>${mk?`${MONTH_NAMES[Number(mk.slice(5,7))-1]} ${mk.slice(0,4)}`:'No purchase date'}<i>${n} holding${n===1?'':'s'}</i></span></td></tr>`:'';
      return sep+invHoldRowHtml(h,m,_stripe%2?'alt':'');}).join('')}</tbody>
    <tfoot><tr><td>Total · ${rows.length} holding${rows.length===1?'':'s'}</td><td></td><td></td><td></td>
      <td class="r num">${fmt(inv)}</td><td class="r num">${fmt(cur)}</td>
      <td class="r num" style="color:${invGcol(g)}">${invSgn(g)}${fmt(g)}<div class="inv-sub r" style="color:${invGcol(g)}">${invSgn(gp)}${gp.toFixed(2)}%</div></td><td></td></tr></tfoot>
  </table></div>`;
}

/* ── Combined view: one row per fund / stock ──────────────────
   SIP installments and repeat buys are separate holdings; here they are grouped by scheme code
   or symbol (by name for manual holdings), sorted A→Z, collapsed until clicked. Return is shown
   as total % (gain ÷ invested, as in Holdings) and XIRR, which accounts for when each buy was made. */
const XIRR_MIN_DAYS=30;
function invGroupKey(h){
  const src=holdPriceSource(h);
  if(src==='mf')return'mf:'+String(h.schemeCode).trim();
  if(src==='stock')return'stock:'+String(h.symbol).trim().toUpperCase();
  return'name:'+String(h.name||'').trim().toLowerCase();
}
/* Cash flows of a set of holdings for XIRR: buys negative, sales positive, current value today */
function invFlows(holds){
  const ids=new Set(holds.map(h=>h.id)),flows=[];
  const withTxn=new Set();
  state.transactions.forEach(t=>{
    if(!ids.has(t.holdingId))return;
    if(t.type==='invest'){flows.push({date:t.date,amount:-(Number(t.amount)||0)});withTxn.add(t.holdingId);}
    else if(t.type==='divest')flows.push({date:t.date,amount:Number(t.amount)||0});
  });
  // Holdings without a buy entry (older data): use their own date and cost
  holds.forEach(h=>{if(!withTxn.has(h.id)&&h.date)flows.push({date:h.date,amount:-holdMetrics(h).invested});});
  const cur=holds.reduce((s,h)=>s+holdMetrics(h).currentValue,0);
  if(cur>0)flows.push({date:today(),amount:cur});
  return flows;
}
function invXirrCell(flows){
  const buys=flows.filter(f=>f.amount<0).map(f=>f.date).sort();
  const days=buys.length?(Date.parse(today())-Date.parse(buys[0]))/864e5:0;
  if(!buys.length||days<XIRR_MIN_DAYS)return`<td class="r num" title="Too recent for a yearly rate (needs ${XIRR_MIN_DAYS}+ days since the first purchase)" style="color:var(--text-muted)">—</td>`;
  const r=xirr(flows);
  if(r===null)return`<td class="r num" title="Could not be calculated for these cash flows" style="color:var(--text-muted)">—</td>`;
  const pct=r*100;
  return`<td class="r num" style="color:${invGcol(pct)}" title="Yearly return that accounts for when each purchase was made">${invSgn(pct)}${pct.toFixed(2)}%<div class="inv-sub r">p.a.</div></td>`;
}
function invGroups(accHoldings){
  const map=new Map();
  accHoldings.forEach(h=>{const k=invGroupKey(h);if(!map.has(k))map.set(k,[]);map.get(k).push(h);});
  return[...map].map(([key,holds])=>{
    holds.sort((a,b)=>(b.date||'').localeCompare(a.date||''));  // newest purchase first
    const ms=holds.map(holdMetrics);
    const invested=ms.reduce((s,m)=>s+m.invested,0),currentValue=ms.reduce((s,m)=>s+m.currentValue,0);
    const units=holds.reduce((s,h)=>s+(Number(h.units)||0),0),gain=currentValue-invested;
    const priced=holds.filter(h=>h.priceUpdatedAt).sort((a,b)=>b.priceUpdatedAt-a.priceUpdatedAt)[0]||holds[0];
    // First → last purchase from the buy entries themselves (a SIP's installments), else the holding's date
    const dates=holds.flatMap(h=>{const d=state.transactions.filter(t=>t.type==='invest'&&t.holdingId===h.id).map(t=>t.date);return d.length?d:[h.date];}).filter(Boolean).sort();
    return{key,holds,name:String(holds[0].name||'Holding').trim(),invested,currentValue,units,gain,gainPct:invested>0?gain/invested*100:0,
      price:Number(priced.nav)||Number(priced.buyPrice)||0,priced,first:dates[0],last:dates[dates.length-1]};
  }).sort((a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'}));
}
function invCombinedHtml(accId){
  const accHoldings=state.investments.holdings.filter(h=>h.accountId===accId);
  if(!accHoldings.length)return`<div style="font-size:.78rem;color:var(--text-muted);padding:10px 4px">No holdings yet</div>`;
  const ui=invAccUI(accId),groups=invGroups(accHoldings);
  const inv=groups.reduce((s,g)=>s+g.invested,0),cur=groups.reduce((s,g)=>s+g.currentValue,0),g=cur-inv,gp=inv>0?g/inv*100:0;
  const body=groups.map((gr,gi)=>{
    const open=!!ui.open[gr.key],h=gr.holds[0];
    const code=h.symbol?esc(h.symbol):h.schemeCode?'#'+esc(h.schemeCode):'';
    const n=gr.holds.length;
    const span=gr.first?(gr.first===gr.last?fmtDate(gr.first):`${fmtDate(gr.first)} → ${fmtDate(gr.last)}`):'';
    const keyArg=esc(JSON.stringify(gr.key));
    const row=`<tr class="inv-grp-row${open?' open':''}${gi%2?' alt':''}" onclick="toggleInvGroup('${accId}',${keyArg})">
        <td class="inv-hold-cell"><div class="inv-grp-name">
            <button type="button" class="inv-grp-chev" aria-expanded="${open}" aria-label="${open?'Hide':'Show'} purchases of ${esc(gr.name)}" onclick="event.stopPropagation();toggleInvGroup('${accId}',${keyArg})">›</button>
            <span class="inv-hold-name" title="${esc(gr.name)}">${esc(gr.name)}</span></div>
          <div class="inv-sub">${holdTypeBadge(h)}${code?`<span>${code}</span>`:''}<span>${n} purchase${n===1?'':'s'}</span>${span?`<span>${span}</span>`:''}</div></td>
        <td class="r num">${fmtUnits(gr.units)}</td>
        <td class="r num">${fmt(gr.units>0?gr.invested/gr.units:0)}</td>
        <td class="r num">${fmt(gr.price)}<div class="inv-sub r">${priceStatusHtml(gr.priced)}</div></td>
        <td class="r num">${fmt(gr.invested)}</td>
        <td class="r num"><b>${fmt(gr.currentValue)}</b></td>
        <td class="r num" style="color:${invGcol(gr.gain)}">${invSgn(gr.gain)}${fmt(gr.gain)}<div class="inv-sub r" style="color:${invGcol(gr.gain)}">${invSgn(gr.gainPct)}${gr.gainPct.toFixed(2)}%</div></td>
        ${invXirrCell(invFlows(gr.holds))}<td></td></tr>`;
    const kids=open?gr.holds.map(x=>invHoldRowHtml(x,holdMetrics(x),'inv-grp-child',invXirrCell(invFlows([x])))).join(''):'';
    return row+kids;
  }).join('');
  return`<div class="inv-tbl-wrap"><table class="inv-tbl inv-combined">
    <thead><tr><th>Fund / stock</th><th class="r">Units</th><th class="r">Avg buy</th><th class="r">Current price</th><th class="r">Invested</th><th class="r">Current value</th><th class="r">Gain / Loss</th><th class="r" title="Yearly return that accounts for when each purchase was made">XIRR</th><th class="r" aria-label="Actions"></th></tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr><td>Total · ${groups.length} fund${groups.length===1?'':'s'} / stock${groups.length===1?'':'s'}</td><td></td><td></td><td></td>
      <td class="r num">${fmt(inv)}</td><td class="r num">${fmt(cur)}</td>
      <td class="r num" style="color:${invGcol(g)}">${invSgn(g)}${fmt(g)}<div class="inv-sub r" style="color:${invGcol(g)}">${invSgn(gp)}${gp.toFixed(2)}%</div></td>
      ${invXirrCell(invFlows(accHoldings))}<td></td></tr></tfoot>
  </table></div>`;
}
function toggleInvGroup(accId,key){
  const ui=invAccUI(accId);
  if(ui.open[key])delete ui.open[key];else ui.open[key]=true;
  rerenderInvAccBody(accId);
}

/* ── Purchase calendar (per account) ──────────────────────────
   'month'   : a Mon–Sun month grid of the account's buys and sells
   'pattern' : days 1–31 across all months, to see which day each SIP / stock buy usually lands on */
const INV_ACC_TABS=[['combined','Combined'],['holdings','Holdings'],['calendar','Purchase Calendar']];
function invAccUI(id){
  if(!invAccUIState[id])invAccUIState[id]={tab:'combined',mk:today().slice(0,7),cal:'month',open:{}};
  if(!invAccUIState[id].open)invAccUIState[id].open={};
  return invAccUIState[id];
}
function invAccBodyHtml(id){
  const tab=invAccUI(id).tab;
  if(tab==='calendar')return invCalendarHtml(id);
  if(tab==='holdings')return invHoldingsTableHtml(state.investments.holdings.filter(h=>h.accountId===id));
  return invCombinedHtml(id);
}
function rerenderInvAccBody(id){
  const el=document.getElementById('inv-acc-body-'+id);if(!el)return;
  el.innerHTML=invAccBodyHtml(id);
}
function setInvAccTab(id,tab){
  invAccUI(id).tab=tab;
  const el=document.getElementById('inv-acc-body-'+id);
  el?.previousElementSibling?.querySelectorAll('.tp[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',on);});
  rerenderInvAccBody(id);
}
function setInvCalMode(id,mode){invAccUI(id).cal=mode;rerenderInvAccBody(id);}
function shiftInvCalMonth(id,n){
  const ui=invAccUI(id);
  ui.mk=n===0?today().slice(0,7):(()=>{const[y,m]=ui.mk.split('-').map(Number);const d=new Date(y,m-1+n,1);return`${d.getFullYear()}-${pad(d.getMonth()+1)}`;})();
  rerenderInvAccBody(id);
}
/* Kind of an invest/divest entry: 'mf' (incl. SIP), 'stock', 'etf' or 'sell' */
function invTxnKind(t,holdById){
  if(t.type==='divest')return'sell';
  const h=holdById[t.holdingId];
  const ty=h?h.type:(t.schemeCode?'mf':'stock');
  return ty==='sip'||ty==='mf'?'mf':ty==='etf'?'etf':'stock';
}
const INV_KIND={mf:{label:'Mutual Fund',cls:'k-mf'},stock:{label:'Direct Equity',cls:'k-stock'},etf:{label:'ETF',cls:'k-etf'},sell:{label:'Sold',cls:'k-sell'}};
function invCalendarHtml(id){
  const ui=invAccUI(id);
  const holdById={};state.investments.holdings.forEach(h=>holdById[h.id]=h);
  const txns=state.transactions.filter(t=>(t.type==='invest'||t.type==='divest')&&t.accountId===id);
  const legend=`<div class="ical-legend">${['mf','stock','etf','sell'].map(k=>`<span><i class="ical-dot ${INV_KIND[k].cls}"></i>${INV_KIND[k].label}</span>`).join('')}<span><i class="ical-dot k-off"></i>Market closed</span></div>`;
  const modeBtns=`<div class="tg ical-modes">
    <button type="button" class="tp${ui.cal==='month'?' active':''}" onclick="setInvCalMode('${id}','month')">Month</button>
    <button type="button" class="tp${ui.cal==='pattern'?' active':''}" onclick="setInvCalMode('${id}','pattern')">Day-of-month pattern</button></div>`;
  if(!txns.length)return`${modeBtns}<div style="font-size:.78rem;color:var(--text-muted);padding:14px 4px">No purchases recorded for this account yet</div>`;
  const chip=(t,showDate)=>{
    const k=invTxnKind(t,holdById);
    return`<div class="ical-chip ${INV_KIND[k].cls}" title="${INV_KIND[k].label}: ${esc(t.name||'Holding')} · ${fmt(t.amount)}${showDate?' · '+fmtDate(t.date):''}">${esc(t.name||'Holding')}</div>`;
  };
  const head=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="ical-hd">${d}</div>`).join('');

  if(ui.cal==='pattern'){
    // Group every buy by day-of-month: one row per holding per day, with how many months it happened
    const byDay={};
    txns.filter(t=>t.type==='invest').forEach(t=>{
      const d=Number(t.date.slice(8,10)),key=t.holdingId||t.name;
      byDay[d]=byDay[d]||{};
      const e=byDay[d][key]=byDay[d][key]||{t,count:0,total:0};
      e.count++;e.total+=Number(t.amount)||0;
    });
    const cells=Array.from({length:31},(_,i)=>{
      const items=Object.values(byDay[i+1]||{}).sort((a,b)=>b.total-a.total);
      const tot=items.reduce((s,e)=>s+e.total,0);
      return`<div class="ical-cell${items.length?' has':''}"><div class="ical-day"><span>${i+1}</span>${tot?`<span class="ical-amt">${fmtShort(tot)}</span>`:''}</div>
        ${items.slice(0,3).map(e=>{const k=invTxnKind(e.t,holdById);return`<div class="ical-chip ${INV_KIND[k].cls}" title="${esc(e.t.name||'Holding')} — bought on day ${i+1} in ${e.count} month(s), ${fmt(e.total)} in all">${esc(e.t.name||'Holding')}${e.count>1?` ×${e.count}`:''}</div>`;}).join('')}
        ${items.length>3?`<div class="ical-more">+${items.length-3} more</div>`:''}</div>`;
    }).join('');
    return`${modeBtns}<p class="ical-note">Every purchase in this account, grouped by the day of the month it was made (×N = number of months). SIPs moved by a market holiday show up on the next trading day.</p>
      <div class="ical-grid ical-pattern">${cells}</div>${legend}`;
  }

  const[y,m]=ui.mk.split('-').map(Number);
  const first=new Date(y,m-1,1),dim=new Date(y,m,0).getDate(),lead=(first.getDay()+6)%7;
  const inMonth=txns.filter(t=>t.date.slice(0,7)===ui.mk).sort((a,b)=>a.date.localeCompare(b.date));
  const byDate={};inMonth.forEach(t=>(byDate[t.date]=byDate[t.date]||[]).push(t));
  const td=today();
  let cells='';
  for(let i=0;i<lead;i++)cells+='<div class="ical-cell blank"></div>';
  for(let d=1;d<=dim;d++){
    const iso=`${ui.mk}-${pad(d)}`,list=byDate[iso]||[],off=marketClosedReason(iso);
    const tot=list.filter(t=>t.type==='invest').reduce((s,t)=>s+(Number(t.amount)||0),0);
    cells+=`<div class="ical-cell${list.length?' has':''}${off?' off':''}${iso===td?' today':''}" title="${fmtDMY(iso)}${off?' · market closed'+(off!=='Saturday'&&off!=='Sunday'?' ('+esc(off)+')':''):''}">
      <div class="ical-day"><span>${d}</span>${tot?`<span class="ical-amt">${fmtShort(tot)}</span>`:''}</div>
      ${list.slice(0,3).map(t=>chip(t)).join('')}${list.length>3?`<div class="ical-more">+${list.length-3} more</div>`:''}</div>`;
  }
  const buys=inMonth.filter(t=>t.type==='invest');
  const sum=k=>buys.filter(t=>invTxnKind(t,holdById)===k).reduce((s,t)=>s+(Number(t.amount)||0),0);
  const summary=buys.length?`<b>${fmt(buys.reduce((s,t)=>s+(Number(t.amount)||0),0))}</b> invested in ${buys.length} purchase${buys.length===1?'':'s'} · MF ${fmt(sum('mf'))} · Equity ${fmt(sum('stock'))}${sum('etf')?` · ETF ${fmt(sum('etf'))}`:''}`:'No purchases this month';
  const list=inMonth.length?`<table class="inv-tbl ical-list"><thead><tr><th>Date</th><th>Holding</th><th>Type</th><th class="r">Units</th><th class="r">Amount</th></tr></thead><tbody>${inMonth.map(t=>{const k=invTxnKind(t,holdById);return`<tr><td>${fmtDMY(t.date)}</td><td>${esc(t.name||'Holding')}</td><td><i class="ical-dot ${INV_KIND[k].cls}"></i>${INV_KIND[k].label}</td><td class="r num">${t.units?fmtUnits(t.units):'—'}</td><td class="r num">${fmt(t.amount)}</td></tr>`;}).join('')}</tbody></table>`:'';
  return`${modeBtns}
    <div class="ical-nav">
      <button type="button" class="btn-i" onclick="shiftInvCalMonth('${id}',-1)" aria-label="Previous month">‹</button>
      <b>${MONTH_NAMES[m-1]} ${y}</b>
      <button type="button" class="btn-i" onclick="shiftInvCalMonth('${id}',1)" aria-label="Next month">›</button>
      ${ui.mk!==td.slice(0,7)?`<button type="button" class="ical-today" onclick="shiftInvCalMonth('${id}',0)">This month</button>`:''}
    </div>
    <div class="ical-grid">${head}${cells}</div>
    <div class="ical-summary">${summary}</div>${legend}
    ${list?`<div class="inv-tbl-wrap" style="margin-top:8px">${list}</div>`:''}`;
}
/* ₹12.5k style amount for tight calendar cells */
const fmtShort=v=>v>=100000?`₹${(v/100000).toFixed(v>=1e6?0:1)}L`:v>=1000?`₹${(v/1000).toFixed(v>=1e4?0:1)}k`:`₹${Math.round(v)}`;
