/* ── Balance computation ──────────────────────────────────── */
/* upto ('YYYY-MM-DD', optional): only count transactions dated on or before it (balances as of that
   day, used by the Net Worth trend). Without it every transaction counts, as the sidebar shows. */
function computeBal(upto){
  const bk={};state.banks.forEach(b=>bk[b.id]=Number(b.startBalance)||0);
  let ca=Number(state.cash.startBalance)||0;
  const cd={};state.cards.forEach(c=>cd[c.id]=Number(c.startDue)||0);
  const iv={};state.investments.accounts.forEach(a=>iv[a.id]=0);
  const ep={};(state.epf||[]).forEach(a=>ep[a.id]=Number(a.startBalance)||0); // EPF: locked savings
  for(const t of state.transactions){
    if(upto&&t.date>upto)continue;
    const a=Number(t.amount)||0;
    if(t.type==='expense'){
      if(t.acType==='bank'&&bk[t.acId]!==undefined)bk[t.acId]-=a;
      else if(t.acType==='cash')ca-=a;
      else if(t.acType==='cc'&&cd[t.acId]!==undefined)cd[t.acId]+=a;
    }else if(t.type==='income'){
      if(t.destType==='bank'&&bk[t.destId]!==undefined)bk[t.destId]+=a;
      else if(t.destType==='cash')ca+=a;
      else if(t.destType==='cc'&&cd[t.destId]!==undefined)cd[t.destId]-=a;
    }else if(t.type==='transfer'){
      const mv=(key,sign)=>{
        if(!key)return;
        if(key==='cash'){ca+=sign*a;return;}
        const[k,id]=key.split(':');
        if(k==='bank'&&bk[id]!==undefined)bk[id]+=sign*a;
        else if(k==='cc'&&cd[id]!==undefined)cd[id]-=sign*a;
        else if(k==='inv'&&iv[id]!==undefined)iv[id]+=sign*a;
      };
      mv(t.fromKey,-1);mv(t.toKey,+1);
    }else if(t.type==='invest'){
      if(t.sourceKey){
        const[k,id]=t.sourceKey.split(':');
        if(k==='bank'&&bk[id]!==undefined)bk[id]-=a;
        else if(k==='inv'&&iv[id]!==undefined)iv[id]-=a;
        else if(iv[t.accountId]!==undefined)iv[t.accountId]-=a;
      }else if(iv[t.accountId]!==undefined)iv[t.accountId]-=a;
    }else if(t.type==='divest'){
      if(t.destKey==='cash')ca+=a;
      else if(t.destKey){
        const[k,id]=t.destKey.split(':');
        if(k==='bank'&&bk[id]!==undefined)bk[id]+=a;
        else if(k==='inv'&&iv[id]!==undefined)iv[id]+=a;
      }
    }else if(t.type==='epf'){
      if(ep[t.epfId]!==undefined)ep[t.epfId]+=a;
    }else if(t.type==='epfw'){ // lump-sum withdrawal: EPF -> bank
      if(ep[t.epfId]!==undefined)ep[t.epfId]-=a;
      if(t.destKey){const[k,id]=t.destKey.split(':');if(k==='bank'&&bk[id]!==undefined)bk[id]+=a;}
    }
  }
  const totBankAll=Object.values(bk).reduce((s,v)=>s+v,0);
  const totBank=state.banks.filter(b=>b.includeInNetWorth!==false).reduce((s,b)=>s+(bk[b.id]||0),0);
  const totCC=Object.values(cd).reduce((s,v)=>s+v,0);
  const totInvCash=Object.values(iv).reduce((s,v)=>s+v,0);
  const totHoldingsValue=state.investments.holdings.reduce((s,h)=>s+(Number(h.units)||0)*(Number(h.nav)||Number(h.buyPrice)||0),0);
  const totEPF=Object.values(ep).reduce((s,v)=>s+v,0);
  const lo=loansOutstanding(upto),totLoans=Object.values(lo).reduce((s,v)=>s+v,0);
  const liquid=totBank+ca-totCC; // EPF is never liquid
  const investWorth=totInvCash+totHoldingsValue;
  return{bk,ca,cd,iv,ep,lo,totBank,totBankAll,totCC,totInvCash,totHoldingsValue,totEPF,totLoans,liquid,investWorth,netWorth:liquid+investWorth+totEPF-totLoans};
}

/* Loan outstanding per loan ({id: amount}), a liability in Net Worth. l.outstanding is today's figure
   and each EMI payment (an expense with loanId) lowered it by its amount, so the outstanding at an
   earlier date is today's plus the EMIs paid after it, capped at the principal. Loans have no start
   date, so dates before the loan was taken still show it. */
function loansOutstanding(upto){
  const out={};
  (state.loans||[]).forEach(l=>{
    let v=Number(l.outstanding)||0;
    if(upto){
      state.transactions.forEach(t=>{if(t.type==='expense'&&t.loanId===l.id&&t.date>upto)v+=Number(t.amount)||0;});
      const p=Number(l.principal)||0;if(p>0)v=Math.min(v,p);
    }
    out[l.id]=Math.max(0,v);
  });
  return out;
}

/* ── Shared (combined) credit limit ─────────────────────────
   A card can share another card's credit limit (card.limitShareWith = that card's id), as banks do
   for several cards on one account. The card it points to holds the limit; it never shares itself.
   If that card is gone, the card falls back to its own limit. */
function cardLimitRoot(c){
  if(!c||!c.limitShareWith)return c;
  const r=state.cards.find(x=>x.id===c.limitShareWith&&x.id!==c.id&&!x.limitShareWith);
  return r||c;
}
/* { limit, used, avail, group: cards sharing it (incl. this one), shared: group has 2+ cards } */
function cardLimitInfo(c,bal){
  bal=bal||computeBal();
  const root=cardLimitRoot(c);
  const group=state.cards.filter(x=>cardLimitRoot(x).id===root.id);
  const limit=Number(root.limit)||0;
  const used=group.reduce((s,x)=>s+(bal.cd[x.id]||0),0);
  return{limit,used,avail:limit-used,group,shared:group.length>1,root};
}

/* ── CC Due Date logic ────────────────────────────────────── */
function getDueDateStatus(card){
  if(!card.dueDay)return null;
  const now=new Date();
  const day=parseInt(card.dueDay,10);
  const remind=parseInt(card.remindDays,10)||5;
  // Compare whole days against the start of today (so the due day itself counts as "Due Today"),
  // and clamp the day to the month length (day 31 in a 30-day month, 29-31 in February).
  const startToday=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const dueIn=(y,m)=>new Date(y,m,Math.min(day,daysInMonth(y,m)));
  let due=dueIn(now.getFullYear(),now.getMonth());
  if(due<startToday)due=dueIn(now.getFullYear(),now.getMonth()+1);
  const diffDays=Math.round((due-startToday)/(1000*60*60*24));
  let status='ok',label='';
  if(diffDays<0){status='overdue';label=`Overdue by ${-diffDays}d`;}
  else if(diffDays===0){status='urgent';label='Due Today';}
  else if(diffDays<=remind){status='soon';label=`Due in ${diffDays}d`;}
  else{status='ok';label=`Due ${due.toLocaleDateString('en-IN',{day:'numeric',month:'short'})}`;}
  return{status,label,due,diffDays};
}

/* Card outstanding as of a date (inclusive): startDue plus card-affecting transactions up to that day.
   Same sign rules as computeBal(). */
function cardDueAsOf(cardId,dateStr){
  const c=state.cards.find(x=>x.id===cardId);
  let due=Number(c&&c.startDue)||0;
  for(const t of state.transactions){
    if(t.date>dateStr)continue;
    const a=Number(t.amount)||0;
    if(t.type==='expense'&&t.acType==='cc'&&t.acId===cardId)due+=a;
    else if(t.type==='income'&&t.destType==='cc'&&t.destId===cardId)due-=a;
    else if(t.type==='transfer'){
      if(t.toKey==='cc:'+cardId)due-=a;
      if(t.fromKey==='cc:'+cardId)due+=a;
    }
  }
  return due;
}

/* Payments that reduced a card's outstanding in (afterStr, toStr]: income credited to the card
   and transfers into it (manual bill payments and auto-debits). */
function cardPaymentsBetween(cardId,afterStr,toStr){
  let paid=0;
  for(const t of state.transactions){
    if(t.date<=afterStr||t.date>toStr)continue;
    const a=Number(t.amount)||0;
    if(t.type==='income'&&t.destType==='cc'&&t.destId===cardId)paid+=a;
    else if(t.type==='transfer'&&t.toKey==='cc:'+cardId)paid+=a;
  }
  return paid;
}
/* ── Billing cycle ───────────────────────────────────────────
   A card's bill (statement) is generated on its billing day. The bill paid on a due / auto-debit
   date is what was outstanding at the end of the billing date before it, less payments made since.
   Spends after the billing date belong to the next bill. Cards with no billing day fall back to
   the old rule: the bill is the outstanding at the end of the payment date itself. */
const cardBillDay=c=>{const d=Math.floor(Number(c&&c.billDay));return d>=1&&d<=31?d:0;};
function dayInMonthStr(y,m,day){const d=new Date(y,m,1);return dateToStr(new Date(d.getFullYear(),d.getMonth(),Math.min(day,daysInMonth(d.getFullYear(),d.getMonth()))));}
/* The billing date whose bill is paid on dateStr: the latest billing date on or before it. */
function cardStatementDate(c,dateStr){
  const bd=cardBillDay(c);
  if(!bd)return dateStr;
  const d=new Date(dateStr+'T00:00:00');
  let s=dayInMonthStr(d.getFullYear(),d.getMonth(),bd);
  if(s>dateStr)s=dayInMonthStr(d.getFullYear(),d.getMonth()-1,bd);
  return s;
}
/* Bill still unpaid as of asOfStr for the bill generated on stmtStr, never more than the card's
   outstanding at that time. */
function cardBillUnpaid(c,stmtStr,asOfStr){
  const billed=cardDueAsOf(c.id,stmtStr);
  const left=billed-cardPaymentsBetween(c.id,stmtStr,asOfStr);
  return Math.max(0,Math.min(left,cardDueAsOf(c.id,asOfStr)));
}
/* Amount to pay on a due / auto-debit date dateStr. */
function cardBillDueOn(c,dateStr){return cardBillUnpaid(c,cardStatementDate(c,dateStr),dateStr);}
/* Latest billing date on or before today, or null when the card has no billing day. */
function cardLastStatement(c){return cardBillDay(c)?cardStatementDate(c,today()):null;}

/* Full due picture for a card.
   The bill on a due date is the outstanding at the end of its billing date (or of the due date when
   no billing day is set). It is overdue when, after the due date has passed, payments made since
   the bill was generated have not cleared it. Spends after the billing date belong to the next
   bill, so they never make a card overdue.
   Returns { ds: upcoming due status | null, outstanding, overdue, overdueDays, lastDue,
             billed: unpaid amount of the bill due next (or the current bill), unbilled, stmt } */
function getCardDueInfo(c,bal){
  const outstanding=((bal||computeBal()).cd[c.id])||0;
  const ds=getDueDateStatus(c);
  const out={ds,outstanding,overdue:0,overdueDays:0,lastDue:null,billed:outstanding,unbilled:0,stmt:null};
  const t=today();
  // The bill due next: generated on the billing date before the upcoming due date. Before that
  // billing date arrives, the bill isn't out yet, so everything outstanding is still to be billed.
  if(cardBillDay(c)){
    const ref=ds?dateToStr(ds.due):t;
    const stmt=cardStatementDate(c,ref);
    if(stmt<=t){out.stmt=stmt;out.billed=cardBillUnpaid(c,stmt,t);}
    else{out.stmt=cardStatementDate(c,t);out.billed=cardBillUnpaid(c,out.stmt,t);}
    out.unbilled=Math.max(0,outstanding-out.billed);
  }
  const day=parseInt(c.dueDay,10);
  if(!day)return out;
  const now=new Date();
  let last=dayInMonthStr(now.getFullYear(),now.getMonth(),day);
  if(last>=t)last=dayInMonthStr(now.getFullYear(),now.getMonth()-1,day); // most recent due date strictly before today
  out.lastDue=last;
  const stmt=cardStatementDate(c,last);
  if(!c.createdAt||c.createdAt>=stmt)return out; // card added after that bill: nothing we can verify
  out.overdue=cardBillUnpaid(c,stmt,t);
  if(out.overdue<=0.004)out.overdue=0;
  else out.overdueDays=Math.round((new Date(t+'T00:00:00')-new Date(last+'T00:00:00'))/86400000);
  return out;
}

/* ── Splitwise / Roommate Settlement ──────────────────────── */
/* Payments recorded via "Record Payment" carry allocations [{id,amt}] against specific
   split entries, so an entry can be partly settled and the remainder carries forward. */
let _allocMemo=null;
function resetSplitAllocMemo(){_allocMemo=null;}
function buildSplitAllocMap(){
  if(_allocMemo)return _allocMemo;
  const m=_allocMemo={};
  state.transactions.forEach(p=>{if(p.splitSettle&&Array.isArray(p.allocations))p.allocations.forEach(a=>{m[a.id]=(m[a.id]||0)+(Number(a.amt)||0);});});
  return m;
}
const splitShareOf=t=>Number(t.myShare!==undefined&&t.myShare!==null&&t.myShare!==''?t.myShare:t.amount)||0;
/* entries you owe others for (someone else paid) — outstanding portion */
function splitOwedEntries(alloc){
  alloc=alloc||buildSplitAllocMap();
  return state.transactions.filter(t=>t.type==='expense'&&t.acType==='shared'&&!t.settled)
    .map(t=>({t,total:splitShareOf(t),out:Math.max(0,splitShareOf(t)-(alloc[t.id]||0))})).filter(e=>e.out>0.004);
}
/* entries you fronted that others owe you — outstanding portion */
function splitFrontedEntries(alloc){
  alloc=alloc||buildSplitAllocMap();
  return state.transactions.filter(t=>t.type==='expense'&&t.shared&&t.acType!=='shared'&&!t.settled)
    .map(t=>{const tot=Math.max(0,(Number(t.amount)||0)-splitShareOf(t));return{t,total:tot,out:Math.max(0,tot-(alloc[t.id]||0))};}).filter(e=>e.out>0.004);
}
function computeSplitwiseBalance(){
  const alloc=buildSplitAllocMap();
  const owed=splitOwedEntries(alloc).reduce((s,e)=>s+e.out,0);
  const fronted=splitFrontedEntries(alloc).reduce((s,e)=>s+e.out,0);
  /* unallocated part of payments (e.g. paid more than outstanding) still moves the balance */
  let paid=0,received=0;
  state.transactions.filter(t=>t.splitSettle&&!t.settled).forEach(p=>{
    const used=(p.allocations||[]).reduce((s,a)=>s+(Number(a.amt)||0),0);
    const rest=Math.max(0,(Number(p.amount)||0)-used);
    if(p.splitSettle==='paid')paid+=rest;else received+=rest;
  });
  return{owed,fronted,paid,received,net:fronted-owed+paid-received,pending:owed+fronted+paid+received};
}
