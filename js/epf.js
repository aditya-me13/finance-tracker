/* ── Employees' Provident Fund (EPF) ──────────────────────────
   An EPF account is locked savings: it counts in Net Worth but never in Liquid Cash, and it is not
   offered in the expense / income / transfer forms, so it can't be used for daily spending.
   Money comes in through the monthly auto-credit (employee + employer share) or a manual credit
   such as the yearly interest: type 'epf' entries. It leaves only as a lump-sum withdrawal to a
   bank account: type 'epfw' entries.
   state.epf: [{ id, name, startBalance (balance before the first auto-credit), createdAt,
                 monthly:{ enabled, employee, employer, day, lastRunDate,
                           startMonth: 'YYYY-MM' the contributions began in, '' = from setup on } }]
   'epf'  entry: { id, type:'epf', epfId, date, amount, kind:'monthly'|'interest'|'contribution',
                   employee, employer (monthly only), desc }
   'epfw' entry: { id, type:'epfw', epfId, date, amount, destKey:'bank:<id>', desc } */

const epfMonthlyTotal=a=>{const m=(a&&a.monthly)||{};return(Number(m.employee)||0)+(Number(m.employer)||0);};
const epfName=id=>{const a=(state.epf||[]).find(x=>x.id===id);return a?a.name:'EPF';};
const round2=n=>Math.round((Number(n)||0)*100)/100;

/* Balance of one EPF account at the end of dateStr (all entries when dateStr is omitted) */
function epfBalanceAsOf(id,dateStr){
  const a=(state.epf||[]).find(x=>x.id===id);
  let bal=Number(a&&a.startBalance)||0;
  for(const t of state.transactions){
    if(t.epfId!==id||(dateStr&&t.date>dateStr))continue;
    if(t.type==='epf')bal+=Number(t.amount)||0;
    else if(t.type==='epfw')bal-=Number(t.amount)||0;
  }
  return bal;
}

/* The day before the first credit of a start month: the schedule's lastRunDate for a backfill */
function epfBeforeMonth(ym){const[y,mo]=ym.split('-').map(Number);return dateToStr(new Date(y,mo-1,0));}
const epfMonthlyId=(acctId,date)=>`epf_${acctId}_${date}`;
/* Credit dates from the day after lastRunDate up to today (what generateDueEPF would add) */
function epfDueDates(day,lastRunDate){
  const out=[],todayStr=today();
  let cursor=nextAutoDebitDate(day,lastRunDate),guard=0;
  while(cursor<=todayStr&&guard<240){out.push(cursor);cursor=nextAutoDebitDate(day,cursor);guard++;}
  return out;
}

/* Logs each monthly contribution on its credit day. Runs on app open and catches up on every
   month missed since lastRunDate; with a start month in the past that is a backfill of every
   month since then. Ids are deterministic and a month already credited is skipped, so neither a
   second device nor moving the start month earlier credits a month twice. */
function generateDueEPF(){
  const todayStr=today();
  let count=0,changed=false;
  const have=new Set(state.transactions.map(t=>t.id));
  (state.epf||[]).forEach(a=>{
    const m=a.monthly;
    if(!m||!m.enabled||!m.day||epfMonthlyTotal(a)<=0)return;
    if(!m.lastRunDate){m.lastRunDate=todayStr;changed=true;return;}
    epfDueDates(m.day,m.lastRunDate).forEach(cursor=>{
      const id=epfMonthlyId(a.id,cursor);
      if(!have.has(id)){
        const employee=round2(m.employee),employer=round2(m.employer);
        state.transactions.push({id,date:cursor,type:'epf',epfId:a.id,amount:round2(employee+employer),
          kind:'monthly',employee,employer,desc:'Monthly contribution',tags:[]});
        have.add(id);count++;
      }
      m.lastRunDate=cursor;changed=true;
    });
  });
  if(!changed)return;
  saveState({undo:false});
  if(count)toast(`${count} EPF contribution${count>1?'s':''} credited`);
}

/* ── Sidebar widget ───────────────────────────────────────── */
function renderEPFWidget(bal){
  const wrap=document.getElementById('sb-epf');if(!wrap)return;
  const list=state.epf||[];
  bal=bal||computeBal();
  const tot=bal.totEPF||0;
  setFoldSum('epf',list.length?fmt(tot):'');
  const stat=document.getElementById('sb-epf-stat');
  if(stat){stat.classList.toggle('hidden',!list.length);document.getElementById('sb-epf-secondary').textContent=fmt(tot);}
  if(!list.length){wrap.innerHTML='<div style="font-size:.78rem;color:var(--text-muted);padding:3px 8px">No EPF account yet</div>';return;}
  const pill=(fn,label)=>`<button class="sb-add" style="width:auto;height:auto;padding:4px 9px;border-radius:7px;display:inline-flex;gap:5px;align-items:center;border-style:dashed" onclick="${fn}"><span style="font-size:.72rem;font-weight:500">${label}</span></button>`;
  wrap.innerHTML=list.map((a,i)=>{
    const v=bal.ep[a.id]||0,m=a.monthly||{},per=epfMonthlyTotal(a);
    const sched=m.enabled&&m.day&&per>0
      ?`<span title="You ${fmt(m.employee)} + employer ${fmt(m.employer)}">${fmt(per)}/month on the ${m.day}${ordSuffix(m.day)}</span>`
      :'Auto-credit off';
    return`<div class="sb-item" style="flex-direction:column;align-items:flex-start;gap:5px">
      <div style="display:flex;align-items:center;gap:8px;width:100%">
        <span class="sb-dot" style="background:${IDOTS[(i+3)%IDOTS.length]};flex-shrink:0"></span>
        <span class="sb-name" style="flex:1" title="${esc(a.name)}">${esc(a.name)}</span>
        <span class="sb-amt" title="EPF balance">${fmt(v)}</span>
        <button class="btn-i" onclick="openEPFModal('${a.id}')" title="Edit" style="padding:2px;flex-shrink:0"><svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
        <button class="btn-i danger" onclick="confirmDeleteEPF('${a.id}')" title="Delete" style="padding:2px;flex-shrink:0"><svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
      </div>
      <div style="padding-left:15px;font-size:.68rem;color:var(--text-muted);display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span class="badge-sm" style="background:#f4f3f0;color:var(--text-muted)" title="Counted in Net Worth, not in Liquid Cash. Can't be used for daily transactions.">Locked</span>${sched}</div>
      <div style="padding-left:15px;display:flex;gap:6px;flex-wrap:wrap">
        ${pill(`openEPFWithdrawModal('${a.id}')`,'Withdraw')}
        ${pill(`openEPFCreditModal('${a.id}')`,'Add interest / credit')}
      </div>
    </div>`;
  }).join('');
}

/* ── Add / edit an EPF account ────────────────────────────── */
function toggleEPFAutoFields(){
  document.getElementById('epf-auto-fields').classList.toggle('hidden',!document.getElementById('epf-auto-on').checked);
  updateEPFTotal();
}
const epfMonthLabel=ym=>{const[y,m]=ym.split('-').map(Number);return`${MONTH_NAMES[m-1].slice(0,3)} ${y}`;};
/* "Contributions started in": from now on, or one of the last 5 years' months (for a backfill) */
function fillEPFFromOpts(stored){
  const sel=document.getElementById('epf-from'),now=new Date(),opts=['<option value="">From the next credit day</option>'];
  const months=[];
  for(let i=0;i<60;i++){const d=new Date(now.getFullYear(),now.getMonth()-i,1);months.push(`${d.getFullYear()}-${pad(d.getMonth()+1)}`);}
  if(stored&&!months.includes(stored))months.push(stored);
  months.forEach(ym=>opts.push(`<option value="${ym}">${epfMonthLabel(ym)}</option>`));
  sel.innerHTML=opts.join('');sel.value=stored||'';
}
/* Live summary under the contribution fields, and what the balance field means */
function updateEPFTotal(){
  const e=Number(document.getElementById('epf-employee').value)||0,r=Number(document.getElementById('epf-employer').value)||0;
  const on=document.getElementById('epf-auto-on').checked,from=on?document.getElementById('epf-from').value:'';
  const day=Math.floor(Number(document.getElementById('epf-day').value))||0;
  let txt=e+r>0?`${fmt(e+r)} credited every month`:'';
  if(from&&e+r>0&&day>=1&&day<=31){
    const id=document.getElementById('epf-id').value;
    const have=new Set(state.transactions.map(t=>t.id));
    const add=epfDueDates(day,epfBeforeMonth(from)).filter(d=>!id||!have.has(epfMonthlyId(id,d)));
    if(add.length)txt+=` · adds ${add.length} past contribution${add.length>1?'s':''} (${epfMonthLabel(add[0].slice(0,7))}${add.length>1?' – '+epfMonthLabel(add[add.length-1].slice(0,7)):''}) = ${fmt(add.length*(e+r))}`;
  }
  document.getElementById('epf-auto-total').textContent=txt;
  document.getElementById('epf-start-lbl').textContent=from?`Balance Before ${epfMonthLabel(from)} (INR)`:'Current Balance (INR)';
  document.getElementById('epf-start-hint').textContent=from
    ?`What the account held before the ${epfMonthLabel(from)} contribution. Enter 0 if your EPF started then. Contributions from ${epfMonthLabel(from)} on are added for you, so don't include them here.`
    :'Your EPF balance today, from the passbook. Contributions are credited from the next credit day.';
}
function openEPFModal(id){
  const a=id?(state.epf||[]).find(x=>x.id===id):null;
  document.getElementById('epf-id').value=a?a.id:'';
  document.getElementById('modal-epf-title').textContent=a?'Edit EPF Account':'Add EPF Account';
  document.getElementById('epf-save-btn').textContent=a?'Save Changes':'Add';
  const m=(a&&a.monthly)||{};
  document.getElementById('epf-name').value=a?a.name:'EPF';
  document.getElementById('epf-start').value=a&&a.startBalance?a.startBalance:'';
  document.getElementById('epf-auto-on').checked=a?!!m.enabled:true;
  document.getElementById('epf-employee').value=m.employee||'';
  document.getElementById('epf-employer').value=m.employer||'';
  document.getElementById('epf-day').value=m.day||'';
  fillEPFFromOpts(m.startMonth||'');
  toggleEPFAutoFields();
  openModal('modal-epf');
}
function saveEPF(){
  const id=document.getElementById('epf-id').value;
  const name=document.getElementById('epf-name').value.trim();
  if(!name){fieldError('epf-name','Enter a name');return;}
  const startBalance=Number(document.getElementById('epf-start').value)||0;
  if(startBalance<0){fieldError('epf-start','The balance cannot be negative');return;}
  const on=document.getElementById('epf-auto-on').checked;
  const employee=round2(document.getElementById('epf-employee').value);
  const employer=round2(document.getElementById('epf-employer').value);
  const day=Math.floor(Number(document.getElementById('epf-day').value))||0;
  const startMonth=on?document.getElementById('epf-from').value:'';
  if(on){
    if(employee<0||employer<0){fieldError('epf-employee','Contributions cannot be negative');return;}
    if(employee+employer<=0){fieldError('epf-employee','Enter your monthly contribution');return;}
    if(day<1||day>31){fieldError('epf-day','Enter a credit day between 1 and 31');return;}
  }
  const prev=id?(state.epf||[]).find(x=>x.id===id):null;
  const pm=(prev&&prev.monthly)||{};
  // A newly picked start month backfills every month since then (months already credited are
  // skipped). Otherwise the schedule starts from today only when it is turned on or its day
  // changes, so editing the name or the amounts never re-credits past months.
  const sameSchedule=pm.enabled&&on&&pm.day===day;
  const yesterday=dateToStr(new Date(Date.now()-864e5));
  const backfill=on&&startMonth&&(startMonth!==(pm.startMonth||'')||!pm.enabled);
  const lastRunDate=backfill?epfBeforeMonth(startMonth):sameSchedule?(pm.lastRunDate||yesterday):yesterday;
  const monthly={enabled:on,employee,employer,day:on?day:(pm.day||0),startMonth:on?startMonth:(pm.startMonth||''),lastRunDate};
  if(!state.epf)state.epf=[];
  if(prev){prev.name=name;prev.startBalance=startBalance;prev.monthly=monthly;}
  else state.epf.push({id:uid(),name,startBalance,createdAt:today(),monthly});
  saveState();closeModal('modal-epf');
  generateDueEPF(); // credits today's contribution if the credit day is today
  rebuildAll();
  toast(`EPF account ${prev?'updated':'added'}`);
}
function confirmDeleteEPF(id){
  const a=(state.epf||[]).find(x=>x.id===id);if(!a)return;
  const used=state.transactions.filter(t=>t.epfId===id).length;
  prepConfirm('Delete EPF account?','Delete account');
  document.getElementById('confirm-body').textContent=used
    ?`Delete "${a.name}"? Its ${used} entr${used>1?'ies':'y'} stay in the log but no longer count toward Net Worth. Withdrawals already paid into a bank stay in that bank's balance. You can undo this right after.`
    :`Delete "${a.name}"? You can undo this right after.`;
  document.getElementById('confirm-ok-btn').onclick=()=>{
    state.epf=state.epf.filter(x=>x.id!==id);
    saveState();rebuildAll();
    showUndoToast('EPF account deleted',()=>{state.epf.push(a);saveState();rebuildAll();toast('Restored');});
    closeModal('modal-confirm');
  };
  openModal('modal-confirm');
}

/* ── Lump-sum withdrawal (the only way money leaves EPF) ──── */
function openEPFWithdrawModal(id){
  const a=(state.epf||[]).find(x=>x.id===id);if(!a)return;
  if(!state.banks.length){toast('Add a bank account first: EPF withdrawals are paid into a bank');return;}
  document.getElementById('epfw-id').value=id;
  document.getElementById('epfw-info').textContent=`${a.name}: balance ${fmt(epfBalanceAsOf(id))}`;
  document.getElementById('epfw-amt').value='';
  document.getElementById('epfw-note').value='';
  setDateVal('epfw-date',today());
  const sel=document.getElementById('epfw-bank'),def=(state.defaultAccounts||{}).bank;
  sel.innerHTML=state.banks.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('');
  if(def&&state.banks.some(b=>b.id===def))sel.value=def;
  openModal('modal-epf-wd');
}
function fillEPFWithdrawAll(){
  const id=document.getElementById('epfw-id').value;
  document.getElementById('epfw-amt').value=Math.max(0,round2(epfBalanceAsOf(id))).toFixed(2);
}
function confirmEPFWithdraw(){
  const id=document.getElementById('epfw-id').value;
  const a=(state.epf||[]).find(x=>x.id===id);if(!a){toast('EPF account not found');return;}
  const amount=round2(document.getElementById('epfw-amt').value);
  const date=document.getElementById('epfw-date').value;
  const bankId=document.getElementById('epfw-bank').value;
  if(!(amount>0)){fieldError('epfw-amt','Enter the amount withdrawn');return;}
  if(!date){fieldError('epfw-date','Select a date');return;}
  if(!state.banks.some(b=>b.id===bankId)){fieldError('epfw-bank','Choose the bank it was paid into');return;}
  // Can't take out more than the account held on that date, or holds now
  const avail=Math.min(epfBalanceAsOf(id,date),epfBalanceAsOf(id));
  if(amount>avail+0.004){fieldError('epfw-amt',`Only ${fmt(Math.max(0,avail))} is available to withdraw`);return;}
  const note=document.getElementById('epfw-note').value.trim();
  state.transactions.push({id:uid(),date,type:'epfw',epfId:id,amount,destKey:'bank:'+bankId,desc:note||'Withdrawal',tags:[]});
  saveState();closeModal('modal-epf-wd');rebuildAll();
  toast(`Withdrew ${fmt(amount)} from ${a.name}`);
}

/* ── Manual credit: yearly interest, or a contribution the auto-credit missed ── */
function openEPFCreditModal(id){
  const a=(state.epf||[]).find(x=>x.id===id);if(!a)return;
  document.getElementById('epfc-id').value=id;
  document.getElementById('epfc-info').textContent=`${a.name}: balance ${fmt(epfBalanceAsOf(id))}`;
  document.getElementById('epfc-kind').value='interest';
  document.getElementById('epfc-amt').value='';
  document.getElementById('epfc-note').value='';
  setDateVal('epfc-date',today());
  openModal('modal-epf-credit');
}
function confirmEPFCredit(){
  const id=document.getElementById('epfc-id').value;
  const a=(state.epf||[]).find(x=>x.id===id);if(!a){toast('EPF account not found');return;}
  const kind=document.getElementById('epfc-kind').value==='contribution'?'contribution':'interest';
  const amount=round2(document.getElementById('epfc-amt').value);
  const date=document.getElementById('epfc-date').value;
  if(!(amount>0)){fieldError('epfc-amt','Enter the amount credited');return;}
  if(!date){fieldError('epfc-date','Select a date');return;}
  const note=document.getElementById('epfc-note').value.trim();
  state.transactions.push({id:uid(),date,type:'epf',epfId:id,amount,kind,desc:note||(kind==='interest'?'Interest':'Contribution'),tags:[]});
  saveState();closeModal('modal-epf-credit');rebuildAll();
  toast(`${kind==='interest'?'Interest':'Contribution'} of ${fmt(amount)} added to ${a.name}`);
}
