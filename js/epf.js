/* ── Employees' Provident Fund (EPF) ──────────────────────────
   An EPF account is locked savings: it counts in Net Worth but never in Liquid Cash, and it is not
   offered in the expense / income / transfer forms, so it can't be used for daily spending.
   Money comes in through the monthly auto-credit (employee + employer share) or a manual credit
   such as the yearly interest: type 'epf' entries. It leaves only as a lump-sum withdrawal to a
   bank account: type 'epfw' entries.
   state.epf: [{ id, name, startBalance (balance before the first auto-credit), createdAt,
                 monthly:{ enabled, day, startMonth:'YYYY-MM', endMonth:'YYYY-MM'|'' (stopped after),
                           steps:[{ from:'YYYY-MM', employee, employer }] (amounts from that month on;
                           the first starts at startMonth; ₹0 pauses), lastRunDate } }]
   'epf'  entry: { id, type:'epf', epfId, date, amount, kind:'monthly'|'interest'|'contribution',
                   employee, employer (monthly only), desc }
   'epfw' entry: { id, type:'epfw', epfId, date, amount, destKey:'bank:<id>', desc } */

const epfName=id=>{const a=(state.epf||[]).find(x=>x.id===id);return a?a.name:'EPF';};
const round2=n=>Math.round((Number(n)||0)*100)/100;
const ymAdd=(ym,n)=>{const[y,m]=ym.split('-').map(Number);const d=new Date(y,m-1+n,1);return`${d.getFullYear()}-${pad(d.getMonth()+1)}`;};
const epfMonthLabel=ym=>{const[y,m]=ym.split('-').map(Number);return`${MONTH_NAMES[m-1].slice(0,3)} ${y}`;};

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

/* ── Contribution schedule ───────────────────────────────── */
const epfSortSteps=steps=>(steps||[]).slice().sort((a,b)=>a.from<b.from?-1:a.from>b.from?1:0);
const epfStepTotal=s=>s?(Number(s.employee)||0)+(Number(s.employer)||0):0;
/* The amounts in force in month ym: the latest step starting on or before it */
function epfStepAt(sched,ym){
  const st=epfSortSteps(sched&&sched.steps);let cur=st[0]||null;
  for(const s of st){if(s.from<=ym)cur=s;else break;}
  return cur;
}
/* What is credited each month right now (0 when off, stopped or not started yet) */
function epfMonthlyTotal(a){
  const m=a&&a.monthly,ym=today().slice(0,7);
  if(!m||!m.enabled||(m.endMonth&&ym>m.endMonth)||(m.startMonth&&ym<m.startMonth))return 0;
  return epfStepTotal(epfStepAt(m,ym));
}
/* The day before the first credit of a month */
function epfBeforeMonth(ym){const[y,mo]=ym.split('-').map(Number);return dateToStr(new Date(y,mo-1,0));}
const epfMonthlyId=(acctId,date)=>`epf_${acctId}_${date}`;
/* Credit dates from the day after lastRunDate up to today */
function epfDueDates(day,lastRunDate){
  const out=[],todayStr=today();
  let cursor=nextAutoDebitDate(day,lastRunDate),guard=0;
  while(cursor<=todayStr&&guard<600){out.push(cursor);cursor=nextAutoDebitDate(day,cursor);guard++;}
  return out;
}
/* Every credit a schedule makes from its start month up to today (or its last month), with that
   month's amounts. Months whose amounts are ₹0 (a pause) make no credit. */
function epfScheduleCredits(sched){
  if(!sched||!sched.enabled||!sched.day||!sched.startMonth)return[];
  return epfDueDates(sched.day,epfBeforeMonth(sched.startMonth))
    .filter(d=>!sched.endMonth||d.slice(0,7)<=sched.endMonth)
    .map(d=>{const s=epfStepAt(sched,d.slice(0,7));return{date:d,employee:round2(s&&s.employee),employer:round2(s&&s.employer)};})
    .filter(c=>c.employee+c.employer>0);
}
const epfCreditEntry=(acctId,c,id)=>({id:id||epfMonthlyId(acctId,c.date),date:c.date,type:'epf',epfId:acctId,
  amount:round2(c.employee+c.employer),kind:'monthly',employee:c.employee,employer:c.employer,desc:'Monthly contribution',tags:[]});
/* What saving a schedule changes in an account's auto-credited months: months to add, amounts to
   correct (e.g. an increment entered after the fact) and months outside the schedule to remove
   (e.g. after it was stopped). Interest and manual contributions are never touched. */
function epfPlan(acctId,sched){
  const want=new Map(epfScheduleCredits(sched).map(c=>[c.date,c]));
  const have=acctId?state.transactions.filter(t=>t.type==='epf'&&t.kind==='monthly'&&t.epfId===acctId):[];
  const add=[],update=[],remove=[],seen=new Set();
  have.forEach(t=>{
    const c=want.get(t.date);
    if(!c||seen.has(t.date)){remove.push(t);return;}
    seen.add(t.date);
    if(round2(t.amount)!==round2(c.employee+c.employer)||round2(t.employee)!==c.employee||round2(t.employer)!==c.employer)update.push({t,c});
  });
  want.forEach((c,d)=>{if(!seen.has(d))add.push(c);});
  add.sort((a,b)=>a.date<b.date?-1:1);
  return{add,update,remove,credits:[...want.values()]};
}
function epfApplyPlan(acctId,plan){
  const rm=new Set(plan.remove.map(t=>t.id));
  if(rm.size)state.transactions=state.transactions.filter(t=>!rm.has(t.id));
  plan.update.forEach(({t,c})=>{
    const live=state.transactions.find(x=>x.id===t.id);
    if(live){live.employee=c.employee;live.employer=c.employer;live.amount=round2(c.employee+c.employer);}
  });
  const ids=new Set(state.transactions.map(t=>t.id));
  plan.add.forEach(c=>{const id=epfMonthlyId(acctId,c.date);state.transactions.push(epfCreditEntry(acctId,c,ids.has(id)?uid():id));});
}

/* Logs each month's contribution on its credit day. Runs on app open and catches up on every
   month since lastRunDate, using the amounts the schedule has for that month. Ids are
   deterministic and a month already credited is skipped, so a second device never credits it
   twice. Months before lastRunDate are left alone, so a month deleted from the log stays deleted. */
function generateDueEPF(){
  let count=0,changed=false;
  const have=new Set(state.transactions.map(t=>t.id));
  (state.epf||[]).forEach(a=>{
    const m=a.monthly;
    if(!m||!m.enabled||!m.day||!m.startMonth)return;
    if(!m.lastRunDate){m.lastRunDate=today();changed=true;return;}
    epfScheduleCredits(m).filter(c=>c.date>m.lastRunDate).forEach(c=>{
      const id=epfMonthlyId(a.id,c.date);
      if(!have.has(id)){state.transactions.push(epfCreditEntry(a.id,c,id));have.add(id);count++;}
      m.lastRunDate=c.date;changed=true;
    });
  });
  if(!changed)return;
  saveState({undo:false});
  if(count)toast(`${count} EPF contribution${count>1?'s':''} credited`);
}

/* ── Sidebar widget ───────────────────────────────────────── */
function epfScheduleText(a){
  const m=a.monthly||{},ym=today().slice(0,7);
  if(!m.enabled||!m.day||!m.startMonth)return'Auto-credit off';
  if(m.endMonth&&ym>m.endMonth)return`Stopped after ${epfMonthLabel(m.endMonth)}`;
  if(ym<m.startMonth)return`Starts ${epfMonthLabel(m.startMonth)}`;
  const cur=epfStepAt(m,ym),next=epfSortSteps(m.steps).find(s=>s.from>ym&&(!m.endMonth||s.from<=m.endMonth));
  return`<span title="You ${fmt(cur&&cur.employee)} + employer ${fmt(cur&&cur.employer)}">${fmt(epfStepTotal(cur))}/month on the ${m.day}${ordSuffix(m.day)}</span>`
    +(next?` · <span title="You ${fmt(next.employee)} + employer ${fmt(next.employer)}">${fmt(epfStepTotal(next))} from ${epfMonthLabel(next.from)}</span>`:'')
    +(m.endMonth?` · until ${epfMonthLabel(m.endMonth)}`:'');
}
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
    const v=bal.ep[a.id]||0;
    return`<div class="sb-item" style="flex-direction:column;align-items:flex-start;gap:5px">
      <div style="display:flex;align-items:center;gap:8px;width:100%">
        <span class="sb-dot" style="background:${IDOTS[(i+3)%IDOTS.length]};flex-shrink:0"></span>
        <span class="sb-name" style="flex:1" title="${esc(a.name)}">${esc(a.name)}</span>
        <span class="sb-amt" title="EPF balance">${fmt(v)}</span>
        <button class="btn-i" onclick="openEPFModal('${a.id}')" title="Edit" style="padding:2px;flex-shrink:0"><svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
        <button class="btn-i danger" onclick="confirmDeleteEPF('${a.id}')" title="Delete" style="padding:2px;flex-shrink:0"><svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
      </div>
      <div style="padding-left:15px;font-size:.68rem;color:var(--text-muted);display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span class="badge-sm" style="background:#f4f3f0;color:var(--text-muted)" title="Counted in Net Worth, not in Liquid Cash. Can't be used for daily transactions.">Locked</span><span>${epfScheduleText(a)}</span></div>
      <div style="padding-left:15px;display:flex;gap:6px;flex-wrap:wrap">
        ${pill(`openEPFWithdrawModal('${a.id}')`,'Withdraw')}
        ${pill(`openEPFCreditModal('${a.id}')`,'Add interest / credit')}
      </div>
    </div>`;
  }).join('');
}

/* ── Add / edit an EPF account ────────────────────────────── */
const EPF_CAL_ICON='<svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>';
/* Amount rows: the first applies from the start month; each further row is an increment from its month */
function epfStepRow(s,i){
  const from=i===0
    ?`<div id="epf-st-from0" style="font-size:.78rem;color:#57534e;padding-left:2px"></div>`
    :`<div><div class="date-trigger" tabindex="0" role="button" aria-label="Increment starts in – choose month" onclick="openMonthPicker('epf-st-from-${i}')"><span id="epf-st-from-${i}-disp">${fmtMonthYear(s.from)}</span>${EPF_CAL_ICON}</div><input type="hidden" id="epf-st-from-${i}" class="epf-st-from" value="${esc(s.from||'')}" onchange="updateEPFTotal()"/></div>`;
  const money=(cls,idn,v,lbl)=>`<div class="fw"><div class="fp">₹</div><input id="${idn}-${i}" class="fi ${cls}" type="number" min="0" step="0.01" value="${v||v===0?esc(String(v)):''}" placeholder="0" aria-label="${lbl}" oninput="updateEPFTotal()"/></div>`;
  return`<div class="epf-step" style="display:grid;grid-template-columns:1.2fr 1fr 1fr 26px;gap:6px;align-items:center">
    ${from}${money('epf-st-emp','epf-st-emp',s.employee,'Your share')}${money('epf-st-er','epf-st-er',s.employer,'Employer share')}
    ${i?`<button type="button" class="btn-i danger" onclick="removeEPFStep(${i})" title="Remove this increment" aria-label="Remove this increment" style="padding:3px"><svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg></button>`:'<span></span>'}
  </div>`;
}
function renderEPFSteps(steps){
  document.getElementById('epf-steps').innerHTML=(steps.length?steps:[{from:'',employee:'',employer:''}]).map(epfStepRow).join('');
}
function addEPFStep(){
  const f=readEPFForm(),last=f.steps[f.steps.length-1]||{};
  // A yearly increment is the usual case: start a year after the row above, with the same amounts
  f.steps.push({from:ymAdd(last.from||f.startMonth||today().slice(0,7),12),employee:last.employee||'',employer:last.employer||''});
  renderEPFSteps(f.steps);updateEPFTotal();
  const n=f.steps.length-1,el=document.getElementById(`epf-st-emp-${n}`);if(el)el.focus();
}
function removeEPFStep(i){
  const f=readEPFForm();f.steps.splice(i,1);renderEPFSteps(f.steps);updateEPFTotal();
}
function readEPFForm(){
  const v=id=>document.getElementById(id).value;
  const startMonth=v('epf-from');
  const rows=[...document.querySelectorAll('#epf-steps .epf-step')];
  const steps=rows.map((r,i)=>({from:i===0?startMonth:(r.querySelector('.epf-st-from')||{}).value||'',
    employee:r.querySelector('.epf-st-emp').value===''?'':round2(r.querySelector('.epf-st-emp').value),
    employer:r.querySelector('.epf-st-er').value===''?'':round2(r.querySelector('.epf-st-er').value)}));
  return{enabled:document.getElementById('epf-auto-on').checked,day:Math.floor(Number(v('epf-day')))||0,startMonth,
    endMonth:document.getElementById('epf-stop-on').checked?v('epf-to'):'',steps};
}
/* [field id, message] for the first problem in a schedule, or null */
function epfScheduleError(f){
  if(f.day<1||f.day>31)return['epf-day','Enter a credit day between 1 and 31'];
  if(!f.startMonth)return['epf-from','Pick the month contributions started'];
  for(let i=0;i<f.steps.length;i++){
    const s=f.steps[i];
    if(Number(s.employee)<0)return[`epf-st-emp-${i}`,'Amounts cannot be negative'];
    if(Number(s.employer)<0)return[`epf-st-er-${i}`,'Amounts cannot be negative'];
    if(i===0&&epfStepTotal(s)<=0)return['epf-st-emp-0','Enter your monthly contribution'];
    if(i>0){
      if(!s.from)return[`epf-st-from-${i}`,'Pick the month this amount starts'];
      if(s.from<=f.steps[i-1].from)return[`epf-st-from-${i}`,`Must start after ${epfMonthLabel(f.steps[i-1].from)}`];
      if(f.endMonth&&s.from>f.endMonth)return[`epf-st-from-${i}`,`Starts after the last contribution (${epfMonthLabel(f.endMonth)})`];
    }
  }
  if(f.endMonth&&f.endMonth<f.startMonth)return['epf-to',`Can't be before ${epfMonthLabel(f.startMonth)}`];
  return null;
}
function toggleEPFAutoFields(){
  document.getElementById('epf-auto-fields').classList.toggle('hidden',!document.getElementById('epf-auto-on').checked);
  updateEPFTotal();
}
function toggleEPFStop(){
  const on=document.getElementById('epf-stop-on').checked;
  document.getElementById('epf-stop-fields').classList.toggle('hidden',!on);
  if(on&&!document.getElementById('epf-to').value)setMonthVal('epf-to',today().slice(0,7));
  updateEPFTotal();
}
function onEPFStartPicked(){delete document.getElementById('epf-from').dataset.auto;updateEPFTotal();}
/* Live summary: amounts now and later, what saving will add / correct / remove, and what the
   balance field means (with a past start month it is the balance before that month) */
function updateEPFTotal(){
  const fromEl=document.getElementById('epf-from');
  const f0=readEPFForm();
  // New account: until a month is picked, start with the next credit day (nothing backfilled)
  if(fromEl.dataset.auto&&f0.day>=1&&f0.day<=31){
    const ym=nextAutoDebitDate(f0.day,dateToStr(new Date(Date.now()-864e5))).slice(0,7);
    if(ym!==fromEl.value)setMonthVal('epf-from',ym);
  }
  const f=readEPFForm();
  const z=document.getElementById('epf-st-from0');if(z)z.textContent=f.startMonth?`From ${epfMonthLabel(f.startMonth)}`:'From start';
  const firstCredit=f.startMonth?(f.day>=1&&f.day<=31?nextAutoDebitDate(f.day,epfBeforeMonth(f.startMonth)):f.startMonth+'-01'):'';
  const past=f.enabled&&firstCredit&&firstCredit<=today();
  document.getElementById('epf-start-lbl').textContent=past?`Balance Before ${epfMonthLabel(f.startMonth)} (INR)`:'Current Balance (INR)';
  document.getElementById('epf-start-hint').textContent=past
    ?`What the account held before the ${epfMonthLabel(f.startMonth)} contribution. Enter 0 if your EPF started then. Contributions from ${epfMonthLabel(f.startMonth)} on are added for you, so don't include them here.`
    :'Your EPF balance today, from the passbook.';
  const out=document.getElementById('epf-auto-total');
  if(!f.enabled||epfScheduleError(f)){out.textContent='';return;}
  const id=document.getElementById('epf-id').value||null;
  const plan=epfPlan(id,f);
  const ym=today().slice(0,7),parts=[];
  const cur=epfStepAt(f,ym<f.startMonth?f.startMonth:ym);
  parts.push(`${fmt(epfStepTotal(cur))}/month${ym<f.startMonth?` from ${epfMonthLabel(f.startMonth)}`:''}`);
  epfSortSteps(f.steps).filter(s=>s.from>ym&&s.from>f.startMonth).forEach(s=>parts.push(`${fmt(epfStepTotal(s))} from ${epfMonthLabel(s.from)}`));
  if(f.endMonth)parts.push(`last one ${epfMonthLabel(f.endMonth)}`);
  if(plan.add.length){
    const a=plan.add,sum=a.reduce((x,c)=>x+c.employee+c.employer,0);
    parts.push(`adds ${a.length} past contribution${a.length>1?'s':''} (${epfMonthLabel(a[0].date.slice(0,7))}${a.length>1?' – '+epfMonthLabel(a[a.length-1].date.slice(0,7)):''}) = ${fmt(sum)}`);
  }
  if(plan.update.length)parts.push(`corrects ${plan.update.length} credited month${plan.update.length>1?'s':''} to the new amounts`);
  if(plan.remove.length)parts.push(`removes ${plan.remove.length} credited month${plan.remove.length>1?'s':''} outside this schedule`);
  out.textContent=parts.join(' · ');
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
  document.getElementById('epf-day').value=m.day||'';
  const fromEl=document.getElementById('epf-from');
  setMonthVal('epf-from',m.startMonth||today().slice(0,7));
  if(a&&m.startMonth)delete fromEl.dataset.auto;else fromEl.dataset.auto='1';
  document.getElementById('epf-stop-on').checked=!!m.endMonth;
  setMonthVal('epf-to',m.endMonth||'');
  document.getElementById('epf-stop-fields').classList.toggle('hidden',!m.endMonth);
  renderEPFSteps(epfSortSteps(m.steps));
  toggleEPFAutoFields();
  openModal('modal-epf');
}
function saveEPF(){
  const id=document.getElementById('epf-id').value;
  const name=document.getElementById('epf-name').value.trim();
  if(!name){fieldError('epf-name','Enter a name');return;}
  const startBalance=Number(document.getElementById('epf-start').value)||0;
  if(startBalance<0){fieldError('epf-start','The balance cannot be negative');return;}
  const f=readEPFForm();
  if(f.enabled){const err=epfScheduleError(f);if(err){fieldError(err[0],err[1]);return;}}
  const prev=id?(state.epf||[]).find(x=>x.id===id):null;
  const acctId=prev?prev.id:uid();
  const steps=f.steps.map(s=>({from:s.from,employee:round2(s.employee),employer:round2(s.employer)}));
  const monthly={enabled:f.enabled,day:f.day,startMonth:f.startMonth,endMonth:f.endMonth,steps,lastRunDate:(prev&&prev.monthly&&prev.monthly.lastRunDate)||''};
  let plan=null;
  if(f.enabled){
    // Bring the auto-credited months in line with the schedule, then carry on from the latest one
    plan=epfPlan(prev?acctId:null,monthly);
    epfApplyPlan(acctId,plan);
    const last=plan.credits.length?plan.credits[plan.credits.length-1].date:'';
    monthly.lastRunDate=last||epfBeforeMonth(f.startMonth);
  }
  if(!state.epf)state.epf=[];
  if(prev){prev.name=name;prev.startBalance=startBalance;prev.monthly=monthly;}
  else state.epf.push({id:acctId,name,startBalance,createdAt:today(),monthly});
  saveState();closeModal('modal-epf');rebuildAll();
  const ch=plan?[plan.add.length&&`${plan.add.length} month${plan.add.length>1?'s':''} credited`,plan.update.length&&`${plan.update.length} corrected`,plan.remove.length&&`${plan.remove.length} removed`].filter(Boolean):[];
  toast(`EPF account ${prev?'updated':'added'}`+(ch.length?` · ${ch.join(', ')}`:''),ch.length?3600:undefined);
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
