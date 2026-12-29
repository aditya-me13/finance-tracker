/* ── Analytics engine ───────────────────────────────────────────
   Pure calculations behind the Analytics tabs (no DOM). One set of definitions, used by every card:
   - Income: income entries except Splitwise settlements (money back from roommates isn't income).
   - Personal spending: your share (shareAmount) of spending (isSpend: not a settlement, not "paid for
     others"), without loan EMIs and without categories classed "Saving / investing".
   - Paid for others: "paid for others" expenses (real money out).
   - Debt repayment: loan EMIs (expenses with loanId, or the "Loan EMI" category).
   - Invested: money moved from a bank / cash into investments (buys paid from a bank, transfers to an
     investment account, spending in "Saving / investing" categories) minus money taken back out to a
     bank / cash (sales, transfers back). A buy paid from investment-account cash isn't counted again:
     that money was counted when it was transferred in.
   - Kept as cash: income − personal spending − paid for others − debt − invested.
   - Savings rate: (kept + invested) ÷ income.
   - Liquid assets: banks counted in Net Worth + cash − card dues (computeBal().liquid). Investments,
     Provident Fund and money roommates owe you are not liquid.
   - Net worth: computeBal().netWorth = liquid + investments + Provident Fund − loans.
   Roommate splits: only your share counts as spending; the part you fronted and what roommates pay back
   are neither income nor spending, they just change what roommates owe.
   Results are cached for one render: renderAnalytics() calls aeReset() first. */
let _aeCache=new Map();
function aeReset(){_aeCache=new Map();}
function aeMemo(key,fn){if(!_aeCache.has(key))_aeCache.set(key,fn());return _aeCache.get(key);}
const aeR2=n=>Math.round((Number(n)||0)*100)/100;
const aeSum=(list,f)=>list.reduce((s,x)=>s+(Number(f(x))||0),0);

/* ── Expense classes ── */
const AE_CLASS_LABEL={fixed:'Fixed',essential:'Essential',discretionary:'Discretionary',invest:'Saving / investing'};
/* A first guess from the category name; the user can change any of them (analyticsPrefs.categoryClass) */
function aeGuessClass(cat){
  const c=String(cat||'').toLowerCase();
  if(/invest|\bsip\b|mutual|stock|saving|\bppf\b|\bnps\b|\bfd\b|\brd\b|deposit/.test(c))return'invest';
  if(/rent|\bemi\b|loan|insurance|subscription|netflix|spotify|prime|\bott\b|internet|broadband|wifi|wi-fi|phone|mobile|recharge|maintenance|society|tuition|school|college|fees|gym/.test(c))return'fixed';
  if(/food|grocer|util|electric|water|\bgas\b|transport|commute|fuel|petrol|diesel|metro|\bbus\b|medic|health|pharma|doctor|hospital|bill|household|daily|essential/.test(c))return'essential';
  return'discretionary';
}
function aeCatClass(cat){const m=(state.analyticsPrefs||{}).categoryClass||{};return AE_CLASS_LABEL[m[cat]]?m[cat]:aeGuessClass(cat);}
const aeIsEmi=t=>t.type==='expense'&&(!!t.loanId||t.category==='Loan EMI');
/* How a spending entry counts: 'debt' (EMI), 'invest', 'fixed' (incl. anything a recurring rule logs),
   'essential' or 'discretionary' */
function aeExpClass(t){
  if(aeIsEmi(t))return'debt';
  const c=aeCatClass(t.category);
  if(c==='invest')return'invest';
  return t.recurringId?'fixed':c;
}

/* ── Money moving into / out of investments ── */
const aeIsLiquidKey=k=>k==='cash'||/^bank:/.test(k||'');
/* + money moved from a bank / cash into investments, − money taken back out, 0 for anything else */
function aeInvestFlow(t){
  const a=Number(t.amount)||0;
  if(t.type==='invest')return aeIsLiquidKey(t.sourceKey||'')?a:0;
  if(t.type==='transfer'){
    if(/^inv:/.test(t.toKey||'')&&aeIsLiquidKey(t.fromKey))return a;
    if(/^inv:/.test(t.fromKey||'')&&aeIsLiquidKey(t.toKey))return -a;
    return 0;
  }
  if(t.type==='divest')return aeIsLiquidKey(t.destKey)?-a:0;
  return 0;
}

/* ── Flows over a date range ── */
/* {income, spend, others, debt, invested, kept, fixed, essential, discretionary,
    savingsRate, investRate, spendRatio}   (rates are null without income) */
function aeFlows(from,to){
  return aeMemo(`flows|${from}|${to}`,()=>{
    const r={income:0,spend:0,others:0,debt:0,invested:0,fixed:0,essential:0,discretionary:0};
    aTxnsInRange(from,to).forEach(t=>{
      if(t.type==='income'){if(!t.splitSettle)r.income+=Number(t.amount)||0;}
      else if(isForOthers(t))r.others+=realAmount(t);
      else if(isSpend(t)){
        const c=aeExpClass(t);
        if(c==='debt')r.debt+=realAmount(t);
        else if(c==='invest')r.invested+=realAmount(t);
        else{const a=shareAmount(t);r.spend+=a;r[c]+=a;}
      }
    });
    state.transactions.forEach(t=>{if(t.date>=from&&t.date<=to)r.invested+=aeInvestFlow(t);});
    Object.keys(r).forEach(k=>r[k]=aeR2(r[k]));
    r.kept=aeR2(r.income-r.spend-r.others-r.debt-r.invested);
    const inc=r.income>0.004?r.income:0;
    r.savingsRate=inc?(r.kept+r.invested)/inc:null;
    r.investRate=inc?r.invested/inc:null;
    r.spendRatio=inc?(r.spend+r.others)/inc:null;
    return r;
  });
}
/* The entries behind one bucket of aeFlows, with the amount each adds: {txns, amt} */
function aeBucketTxns(from,to,bucket){
  const tx=aTxnsInRange(from,to);
  const inClass=cls=>t=>isSpend(t)&&cls.includes(aeExpClass(t));
  if(bucket==='income')return{txns:tx.filter(t=>t.type==='income'&&!t.splitSettle),amt:t=>Number(t.amount)||0};
  if(bucket==='others')return{txns:tx.filter(isForOthers),amt:realAmount};
  if(bucket==='debt')return{txns:tx.filter(inClass(['debt'])),amt:realAmount};
  if(['fixed','essential','discretionary'].includes(bucket))return{txns:tx.filter(inClass([bucket])),amt:shareAmount};
  if(bucket==='spend')return{txns:tx.filter(inClass(['fixed','essential','discretionary'])),amt:shareAmount};
  if(bucket==='essentials')return{txns:tx.filter(inClass(['fixed','essential','debt'])),amt:t=>aeExpClass(t)==='debt'?realAmount(t):shareAmount(t)};
  if(bucket==='invested'){
    const moves=state.transactions.filter(t=>t.date>=from&&t.date<=to&&aeInvestFlow(t)!==0);
    return{txns:tx.filter(inClass(['invest'])).concat(moves),amt:t=>t.type==='expense'?realAmount(t):aeInvestFlow(t)};
  }
  return{txns:[],amt:()=>0};
}

/* ── Months ── */
/* Month cycle of the earliest entry (the start of your data) */
function aeFirstMK(){return aeMemo('firstMK',()=>{let d='';state.transactions.forEach(t=>{if(t.date&&(!d||t.date<d))d=t.date;});return d?mkOf(d):curMK();});}
/* Month cycles from the one containing `from` to the one containing `to` */
function aeMonthsIn(from,to){
  const out=[],last=mkOf(to);let mk=mkOf(from),g=0;
  while(mk<=last&&g++<600){out.push(mk);mk=shiftMK(mk,1);}
  return out;
}
const aeMonthFlows=mk=>{const{from,to}=mkRange(mk);return aeFlows(from,to);};

/* Monthly income allocation for the chart: months in the range; a range shorter than 3 months shows the
   6 months up to its end instead (never before your first entry) */
function aeAllocSeries(from,to){
  return aeMemo(`alloc|${from}|${to}`,()=>{
    let months=aeMonthsIn(from,to),extended=false;
    if(months.length<3){
      const end=mkOf(to),first=aeFirstMK();months=[];
      for(let i=5;i>=0;i--){const mk=shiftMK(end,-i);if(mk>=first)months.push(mk);}
      if(!months.length)months=[end];
      extended=true;
    }
    const rows=months.map(mk=>({mk,...aeMonthFlows(mk)}));
    // savings rate over the 3 months up to each one (rolling)
    rows.forEach((r,i)=>{
      const w=rows.slice(Math.max(0,i-2),i+1),inc=aeSum(w,x=>x.income);
      r.rolling=inc>0.004?aeSum(w,x=>x.kept+x.invested)/inc:null;
    });
    return{months,rows,extended};
  });
}

/* ── Runway & emergency fund ── */
/* Essentials per month: fixed + essential spending (your share) + EMIs, averaged over up to 3 month
   cycles ending with endMK (only months since your first entry). Also the average of each class. */
function aeEssentialAvg(endMK){
  return aeMemo(`ess|${endMK}`,()=>{
    const first=aeFirstMK(),months=[];
    for(let i=2;i>=0;i--){const mk=shiftMK(endMK,-i);if(mk>=first)months.push(mk);}
    const per=months.map(mk=>{const f=aeMonthFlows(mk);return{mk,fixed:f.fixed,essential:f.essential,debt:f.debt,discretionary:f.discretionary};});
    const n=per.length||1,avg=k=>aeR2(aeSum(per,p=>p[k])/n);
    const r={months,fixed:avg('fixed'),essential:avg('essential'),debt:avg('debt'),discretionary:avg('discretionary')};
    r.avg=aeR2(r.fixed+r.essential+r.debt);
    return r;
  });
}
/* Runway today: liquid ÷ essentials per month, from the last 3 complete month cycles. With no complete
   month yet, this month so far is scaled to a full month (marked as an estimate). */
function aeRunway(){
  return aeMemo('runway',()=>{
    const cur=curMK(),targetMonths=(state.analyticsPrefs||{}).emergencyMonths||6;
    let ess=aeEssentialAvg(shiftMK(cur,-1)),estimate=false;
    if(!ess.months.length||ess.avg<=0.004){
      // no complete month with essentials: project this month so far
      const{from,to}=mkRange(cur),t=today(),f=aeFlows(from,t<to?t:to);
      const daysIn=Math.round((new Date(to)-new Date(from))/864e5)+1,daysSoFar=Math.min(daysIn,Math.round((new Date(t)-new Date(from))/864e5)+1);
      const k=daysSoFar>0?daysIn/daysSoFar:1,sc=v=>aeR2(v*k);
      ess={months:[cur],fixed:sc(f.fixed),essential:sc(f.essential),debt:sc(f.debt),discretionary:sc(f.discretionary)};
      ess.avg=aeR2(ess.fixed+ess.essential+ess.debt);estimate=true;
    }
    const liquid=aeR2(computeBal().liquid),target=aeR2(ess.avg*targetMonths);
    return{liquid,ess,estimate,targetMonths,target,
      months:ess.avg>0.004?liquid/ess.avg:null,
      progress:target>0?Math.max(0,Math.min(1,liquid/target)):0,
      shortfall:aeR2(Math.max(0,target-liquid))};
  });
}
/* Runway at the end of each of the last (up to) 12 month cycles: liquid then ÷ essentials of the
   3 cycles up to it. The current month uses today's runway. */
function aeRunwayTrend(){
  return aeMemo('runwayTrend',()=>{
    const cur=curMK(),first=aeFirstMK(),out=[];
    for(let i=11;i>=0;i--){
      const mk=shiftMK(cur,-i);if(mk<first)continue;
      if(mk===cur){out.push({mk,months:aeRunway().months});continue;}
      const ess=aeEssentialAvg(mk),liq=computeBal(mkRange(mk).to).liquid;
      out.push({mk,months:ess.avg>0.004?liq/ess.avg:null});
    }
    return out;
  });
}

/* ── Net worth ── */
/* Net worth at the end of month cycle mk, split: {liquid, inv, epf, loans, market, total}. The current
   month (and later) values holdings at today's prices, so it equals the sidebar; earlier months at
   what was paid (holdingsCostAt), since past prices aren't stored. */
function aeNetWorthAt(mk){
  return aeMemo(`nw|${mk}`,()=>{
    const cur=curMK(),end=mkRange(mk).to,market=mk>=cur;
    const b=mk===cur?computeBal():computeBal(end);
    const inv=b.totInvCash+(market?b.totHoldingsValue:holdingsCostAt(end));
    return{liquid:b.liquid,inv,epf:b.totEPF,loans:b.totLoans,market,total:b.liquid+inv+b.totEPF-b.totLoans};
  });
}
/* What you own and owe today, in groups with their accounts. Total assets − total liabilities equals
   computeBal().netWorth. A negative asset (an overdrawn bank) is listed as a liability and a negative
   liability (card paid in advance) as an asset, so both sides stay positive. */
function aeComposition(){
  return aeMemo('comp',()=>{
    const b=computeBal(),A={},L={};
    // side 'a' = an asset balance, 'l' = an amount owed; a negative one goes to the other side
    const put=(side,key,label,name,amount)=>{
      if(Math.abs(amount)<0.005)return;
      const flip=amount<0,tgt=(side==='a')!==flip?A:L;
      const k=flip?(side==='a'?'overdrawn':'cardcredit'):key;
      const lbl=k==='overdrawn'?'Overdrawn accounts':k==='cardcredit'?'Card credit balance':label;
      (tgt[k]=tgt[k]||{key:k,label:lbl,total:0,items:[]}).items.push({name,amount:Math.abs(amount)});
      tgt[k].total+=Math.abs(amount);
    };
    state.banks.filter(x=>x.includeInNetWorth!==false).forEach(x=>put('a','bank','Bank accounts',x.name,b.bk[x.id]||0));
    put('a','cash','Cash','Cash',b.ca);
    const typeLabel={MF:'Mutual funds',Stock:'Stocks',ETF:'ETFs'};
    state.investments.holdings.forEach(h=>{const k=invBucketKey(h.type);put('a',k,typeLabel[k],h.name,holdMetrics(h).currentValue);});
    state.investments.accounts.forEach(a=>put('a','invcash','Investment account cash',a.name,b.iv[a.id]||0));
    (state.epf||[]).forEach(a=>put('a','epf','Provident Fund',a.name,b.ep[a.id]||0));
    state.cards.forEach(c=>put('l','cards','Credit card dues',c.name,b.cd[c.id]||0));
    (state.loans||[]).forEach(l=>put('l','loans','Loans',l.name,b.lo[l.id]||0));
    const order=['bank','cash','MF','Stock','ETF','invcash','epf','cardcredit','cards','loans','overdrawn'];
    const list=o=>Object.values(o).map(g=>({...g,total:aeR2(g.total)})).sort((x,y)=>order.indexOf(x.key)-order.indexOf(y.key));
    const assets=list(A),liabilities=list(L);
    const totA=aeR2(aeSum(assets,g=>g.total)),totL=aeR2(aeSum(liabilities,g=>g.total));
    return{assets,liabilities,totA,totL,netWorth:aeR2(totA-totL)};
  });
}
