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

/* ── Spending (part 2) ── */
const AE_PERSONAL=['fixed','essential','discretionary'];
const aeIsPersonal=t=>isSpend(t)&&AE_PERSONAL.includes(aeExpClass(t)); // personal spending entry (your share)
const aeAddDays=(iso,n)=>{const d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return dateToStr(d);};
const aeDaysBetween=(a,b)=>Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/864e5);
/* First and last day with data inside [from, to]: from your first entry, up to today */
function aeObserved(from,to){
  let first='';state.transactions.forEach(t=>{if(t.date&&(!first||t.date<first))first=t.date;});
  const t=today(),a=first&&first>from?first:from,b=to<t?to:t;
  return first&&a<=b?{from:a,to:b,days:aeDaysBetween(a,b)+1}:null;
}
/* Value at quantile q (0..1) of a sorted array, linear between neighbours */
function aeQuantile(sorted,q){
  if(!sorted.length)return 0;
  const p=(sorted.length-1)*q,lo=Math.floor(p),hi=Math.ceil(p);
  return sorted[lo]+(sorted[hi]-sorted[lo])*(p-lo);
}
/* Personal spending per day in [from, to]: {date: {amt, n}} (days with none are absent) */
function aePersonalDaily(from,to){
  return aeMemo(`pday|${from}|${to}`,()=>{
    const m={};
    aTxnsInRange(from,to).forEach(t=>{if(!aeIsPersonal(t))return;const d=m[t.date]=m[t.date]||{amt:0,n:0};d.amt+=shareAmount(t);d.n++;});
    Object.values(m).forEach(d=>d.amt=aeR2(d.amt));
    return m;
  });
}
/* Daily spending statistics over the observed days of [from, to] (days without spending count as ₹0) */
function aeDailyStats(from,to){
  return aeMemo(`dstat|${from}|${to}`,()=>{
    const ob=aeObserved(from,to);if(!ob)return null;
    const m=aePersonalDaily(ob.from,ob.to),vals=[];
    for(let d=ob.from,i=0;d<=ob.to&&i<4000;d=aeAddDays(d,1),i++)vals.push(m[d]?m[d].amt:0);
    const s=vals.slice().sort((a,b)=>a-b),total=aeSum(vals,v=>v);
    let maxDay='',max=0;Object.entries(m).forEach(([d,v])=>{if(d>=ob.from&&d<=ob.to&&v.amt>max){max=v.amt;maxDay=d;}});
    return{days:vals.length,total:aeR2(total),avg:aeR2(total/vals.length),median:aeR2(aeQuantile(s,.5)),p25:aeR2(aeQuantile(s,.25)),p75:aeR2(aeQuantile(s,.75)),
      zeroDays:vals.filter(v=>v<0.005).length,max:aeR2(max),maxDay};
  });
}

/* Spending by class per month (fixed, EMIs, essential, discretionary) and income, for the months of a
   range (a range under 3 months shows the 6 months up to its end, like aeAllocSeries) */
function aeClassSeries(from,to){
  return aeMemo(`cls|${from}|${to}`,()=>{
    const s=aeAllocSeries(from,to);
    return{months:s.months,extended:s.extended,rows:s.rows.map(r=>({mk:r.mk,fixed:r.fixed,debt:r.debt,essential:r.essential,discretionary:r.discretionary,income:r.income,
      total:aeR2(r.fixed+r.debt+r.essential+r.discretionary)}))};
  });
}

/* Category change, like for like: the last month cycle of the range against the previous one. If the
   last cycle is still running, both are cut to the same number of days (1st–29th vs 1st–29th), so a
   half-finished month isn't compared with a full one. Also the average of the 3 complete cycles before.
   Personal spending only (your share; EMIs and "Saving / investing" left out). */
function aeCategoryChange(from,to){
  return aeMemo(`catchg|${from}|${to}`,()=>{
    const mk=mkOf(to),cur=mkRange(mk),prevMK=shiftMK(mk,-1),prev=mkRange(prevMK),t=today();
    const curTo=cur.to<t?cur.to:t,partial=curTo<cur.to;
    const n=aeDaysBetween(cur.from,curTo);
    const prevTo=partial?(aeAddDays(prev.from,n)<prev.to?aeAddDays(prev.from,n):prev.to):prev.to;
    const byCat=(a,b)=>{const m={};aTxnsInRange(a,b).forEach(x=>{if(aeIsPersonal(x))m[x.category]=(m[x.category]||0)+shareAmount(x);});return m;};
    const c=byCat(cur.from,curTo),p=byCat(prev.from,prevTo);
    const avgMs=[1,2,3].map(i=>shiftMK(mk,-i)).filter(x=>x>=aeFirstMK());
    const avgs={};avgMs.forEach(x=>{const r=mkRange(x),m=byCat(r.from,r.to);Object.entries(m).forEach(([k,v])=>avgs[k]=(avgs[k]||0)+v);});
    const cats=[...new Set([...Object.keys(c),...Object.keys(p)])];
    const rows=cats.map(cat=>{const now=aeR2(c[cat]||0),before=aeR2(p[cat]||0);return{cat,now,before,change:aeR2(now-before),pct:before>0.004?(now-before)/before:null,avg3:avgMs.length?aeR2((avgs[cat]||0)/avgMs.length):null};})
      .sort((a,b)=>Math.max(b.now,b.before)-Math.max(a.now,a.before));
    // fastest growing: biggest rise in ₹ among categories that had at least ₹500 before (no tiny-base %)
    const grow=rows.filter(r=>r.before>=500&&r.change>0).sort((a,b)=>b.change-a.change)[0]||null;
    // steadiest: lowest variation (std ÷ mean) over the last 6 complete cycles, needing spending in 4+ of them
    const six=[1,2,3,4,5,6].map(i=>shiftMK(mk,-i)).filter(x=>x>=aeFirstMK());
    const per=six.map(x=>{const r=mkRange(x);return byCat(r.from,r.to);});
    let stable=null;
    if(six.length>=4)[...new Set(per.flatMap(m=>Object.keys(m)))].forEach(cat=>{
      const v=per.map(m=>m[cat]||0);if(v.filter(x=>x>0).length<4)return;
      const mean=aeSum(v,x=>x)/v.length,sd=Math.sqrt(aeSum(v,x=>(x-mean)**2)/v.length),cv=mean>0?sd/mean:Infinity;
      if(!stable||cv<stable.cv)stable={cat,cv,mean:aeR2(mean)};
    });
    return{mk,prevMK,cur:{from:cur.from,to:curTo},prev:{from:prev.from,to:prevTo},partial,rows,grow,stable,avgMonths:avgMs.length};
  });
}

/* Average personal spending per weekday over the observed days of the range: total on that weekday ÷
   how many of that weekday there were (days without spending count). wd 0 = Sunday. */
function aeWeekday(from,to){
  return aeMemo(`wday|${from}|${to}`,()=>{
    const ob=aeObserved(from,to);if(!ob)return null;
    const tot=[0,0,0,0,0,0,0],cnt=[0,0,0,0,0,0,0],catWk={},catWe={};
    for(let d=ob.from,i=0;d<=ob.to&&i<4000;d=aeAddDays(d,1),i++)cnt[new Date(d+'T00:00:00').getDay()]++;
    aTxnsInRange(ob.from,ob.to).forEach(t=>{
      if(!aeIsPersonal(t))return;
      const wd=new Date(t.date+'T00:00:00').getDay(),a=shareAmount(t),we=wd===0||wd===6;
      tot[wd]+=a;(we?catWe:catWk)[t.category]=((we?catWe:catWk)[t.category]||0)+a;
    });
    const wkDays=cnt[1]+cnt[2]+cnt[3]+cnt[4]+cnt[5],weDays=cnt[0]+cnt[6];
    const wkTot=tot[1]+tot[2]+tot[3]+tot[4]+tot[5],weTot=tot[0]+tot[6];
    const cats=[...new Set([...Object.keys(catWk),...Object.keys(catWe)])].map(cat=>({cat,
      weekday:wkDays?aeR2((catWk[cat]||0)/wkDays):0,weekend:weDays?aeR2((catWe[cat]||0)/weDays):0}))
      .sort((a,b)=>(b.weekday+b.weekend)-(a.weekday+a.weekend)).slice(0,6);
    return{from:ob.from,to:ob.to,avg:tot.map((v,i)=>cnt[i]?aeR2(v/cnt[i]):0),total:tot.map(aeR2),count:cnt,
      weekday:wkDays?aeR2(wkTot/wkDays):0,weekend:weDays?aeR2(weTot/weDays):0,wkDays,weDays,cats};
  });
}

/* Recurring commitments today: recurring expense rules (monthly cost: weekly ×52/12, daily ×365/12, your
   share), loan EMIs still running, and ongoing SIPs. Subscriptions are told apart by name / category. */
const AE_SUBS=/netflix|spotify|prime|hotstar|disney|youtube|apple|icloud|google one|zee5|sonyliv|jiocinema|gaana|wynk|audible|kindle|subscription|ott|membership|chatgpt|claude|notion|canva|adobe|microsoft|office 365|dropbox/i;
function aeCommitments(){
  return aeMemo('commit',()=>{
    const items=[],t=today(),horizon=aeAddDays(t,30),perMonth={monthly:1,weekly:52/12,daily:365/12};
    (state.recurring||[]).filter(r=>r.active&&r.type==='expense').forEach(r=>{
      const amt=Number(r.myShare!==undefined?r.myShare:r.amount)||0;
      const kind=AE_SUBS.test(`${r.name||''} ${r.category||''} ${r.desc||''}`)?'subscription':'fixed';
      const next=nextRecurDate(r,r.lastGeneratedDate||r.startDate);
      items.push({kind,name:r.name||r.category,category:r.category,each:amt,freq:r.frequency,monthly:aeR2(amt*(perMonth[r.frequency]||1)),next,forOthers:!!r.forOthers,id:r.id});
    });
    (state.loans||[]).filter(l=>(Number(l.outstanding)||0)>0.004&&(Number(l.emiAmount)||0)>0).forEach(l=>{
      const ds=getDueDateStatus(l);
      items.push({kind:'emi',name:l.name,each:Number(l.emiAmount),freq:'monthly',monthly:aeR2(Number(l.emiAmount)),next:ds&&ds.due?dateToStr(ds.due):'',id:l.id});
    });
    (state.investments.holdings||[]).filter(h=>h.sipAuto).forEach(h=>{
      const nx=sipAutoNext(h);if(!nx)return;
      items.push({kind:'sip',name:h.name,each:Number(h.monthlyAmount)||0,freq:'monthly',monthly:aeR2(Number(h.monthlyAmount)||0),next:nx.date,id:h.id});
    });
    const sum=k=>aeR2(aeSum(items.filter(i=>k.includes(i.kind)),i=>i.monthly));
    const upcoming=items.filter(i=>i.next&&i.next>=t&&i.next<=horizon).sort((a,b)=>a.next.localeCompare(b.next));
    return{items:items.sort((a,b)=>b.monthly-a.monthly),subs:sum(['subscription']),fixed:sum(['fixed']),emi:sum(['emi']),sip:sum(['sip']),
      spendMonthly:sum(['subscription','fixed','emi']),upcoming};
  });
}
/* What recurring rules, EMIs and SIP installments actually took per month (last 6 cycles up to the range end) */
function aeRecurringHistory(to){
  return aeMemo(`rech|${to}`,()=>{
    const end=mkOf(to),first=aeFirstMK(),out=[];
    for(let i=5;i>=0;i--){
      const mk=shiftMK(end,-i);if(mk<first)continue;
      const{from:a,to:b}=mkRange(mk);let rec=0,emi=0,sip=0;
      state.transactions.forEach(t=>{
        if(t.date<a||t.date>b)return;
        if(t.type==='expense'&&t.loanId)emi+=realAmount(t);
        else if(t.type==='expense'&&t.recurringId)rec+=t.forOthers?realAmount(t):shareAmount(t);
        else if(t.type==='invest'&&t.sipNo)sip+=Number(t.amount)||0;
      });
      out.push({mk,rec:aeR2(rec),emi:aeR2(emi),sip:aeR2(sip)});
    }
    return out;
  });
}

/* ── Cash flow & accounts (part 3) ── */
/* Budget burn rate for the month cycle containing `to`, on the budget's own rules (calcExps: your share,
   spread parts in their own cycle, settlements and "paid for others" left out) so it matches the
   Monthly Budget card. Month-end projection: commitments already paid (fixed + EMIs) stay as they are,
   and the rest is extended at its daily rate so far. Category budgets get the same projection. */
function aeBurnRate(to){
  return aeMemo(`burn|${to}`,()=>{
    const mk=mkOf(to),{from:cf,to:ct}=mkRange(mk),t=today();
    const totalDays=aeDaysBetween(cf,ct)+1,asOf=t<cf?null:t<ct?t:ct,elapsed=asOf?aeDaysBetween(cf,asOf)+1:0;
    const exps=asOf?calcExps(null,cf,asOf):[];
    const committed=x=>['fixed','debt'].includes(aeExpClass(x));
    const project=list=>{
      const c=aeSum(list.filter(committed),shareAmount),v=aeSum(list.filter(x=>!committed(x)),shareAmount);
      return aeR2(elapsed>=totalDays||!elapsed?c+v:c+v/elapsed*totalDays);
    };
    const byDay={};exps.forEach(x=>{byDay[x.date]=(byDay[x.date]||0)+shareAmount(x);});
    const series=[];let cum=0;
    for(let d=cf,i=0;asOf&&d<=asOf&&i<40;d=aeAddDays(d,1),i++){cum+=byDay[d]||0;series.push({d,cum:aeR2(cum)});}
    const budget=Number(state.monthlyBudget)||0,spent=aeR2(aeSum(exps,shareAmount)),projected=project(exps);
    const cats=Object.keys(state.categoryBudgets||{}).filter(k=>state.categoryBudgets[k]>0).map(cat=>{
      const list=exps.filter(x=>x.category===cat),b=Number(state.categoryBudgets[cat])||0,s=aeR2(aeSum(list,shareAmount)),p=project(list);
      return{cat,budget:b,spent:s,projected:p,status:s>b+0.004?'over':p>b+0.004?'likely':'ok'};
    }).sort((a,b)=>({over:0,likely:1,ok:2}[a.status]-{over:0,likely:1,ok:2}[b.status])||b.projected/b.budget-a.projected/a.budget);
    return{mk,from:cf,to:ct,asOf,elapsed,totalDays,budget,spent,projected,
      ideal:budget&&elapsed?aeR2(budget*elapsed/totalDays):0,series,cats,complete:elapsed>=totalDays};
  });
}

/* Credit cards: for each card, spending per month cycle (real charges on the card), outstanding,
   limit / available / utilisation (a shared limit counts the whole group), bill and due days, the
   outstanding at each month end, and payments (transfers to the card). Last 6 cycles up to `to`. */
function aeCards(to){
  return aeMemo(`cards|${to}`,()=>{
    const end=mkOf(to),cur=curMK(),first=aeFirstMK(),b=computeBal(),months=[];
    for(let i=5;i>=0;i--){const m=shiftMK(end,-i);if(m>=first)months.push(m);}
    if(!months.length)months.push(end);
    const ends=months.map(m=>m>=cur?b:computeBal(mkRange(m).to));
    const rows=state.cards.map(c=>{
      const li=cardLimitInfo(c,b),di=getCardDueInfo(c,b);
      const spendIn=m=>{const r=mkRange(m);return aeR2(aeSum(state.transactions.filter(t=>t.type==='expense'&&t.acType==='cc'&&t.acId===c.id&&t.date>=r.from&&t.date<=r.to),realAmount));};
      const pays=state.transactions.filter(t=>t.type==='transfer'&&t.toKey===`cc:${c.id}`).sort((x,y)=>y.date.localeCompare(x.date));
      return{id:c.id,name:c.name,spend:months.map(spendIn),spendNow:spendIn(end),outstanding:aeR2(b.cd[c.id]||0),
        limit:li.limit,avail:aeR2(li.avail),util:li.limit>0?li.used/li.limit:null,shared:li.shared,group:li.group.map(x=>x.name),
        billDay:cardBillDay(c),dueDay:Number(c.dueDay)||0,nextDue:di.ds&&di.ds.due?dateToStr(di.ds.due):'',billed:aeR2(di.billed),overdue:aeR2(di.overdue||0),
        outTrend:ends.map(x=>aeR2(x.cd[c.id]||0)),lastPay:pays[0]||null,
        paid6:aeR2(aeSum(pays.filter(p=>p.date>=mkRange(months[0]).from),p=>p.amount))};
    });
    return{months,end,rows};
  });
}

/* Roommate settlements (all roommates together: splits don't record who):
   - fronted: what roommates owed you on bills you paid (bill − your share), all time
   - recovered: money roommates paid you back (settlements received), all time
   - owedToYou / youOwe / net: what's still open, as in the sidebar
   - aging of what's still owed to you, by the bill's date
   - days to settle: from each bill to the payment that cleared it (allocated payments, or the
     "Settle Up" that marked it settled), weighted by amount */
function aeRoommates(to){
  return aeMemo(`rm|${to}`,()=>{
    const alloc=buildSplitAllocMap(),sb=computeSplitwiseBalance(),t=today();
    const fronted=state.transactions.filter(x=>x.type==='expense'&&x.shared&&x.acType!=='shared');
    const recv=state.transactions.filter(x=>x.splitSettle==='received');
    const rec=x=>Math.max(0,(Number(x.amount)||0)-splitShareOf(x));
    const open=splitFrontedEntries(alloc);
    const buckets=[[0,7,'0–7 days'],[8,15,'8–15 days'],[16,30,'16–30 days'],[31,1e9,'30+ days']].map(([a,b,label],i)=>{
      const es=open.filter(e=>{const d=aeDaysBetween(e.t.date,t);return d>=a&&d<=b;});
      return{i,label,amount:aeR2(aeSum(es,e=>e.out)),count:es.length,ids:es.map(e=>e.t.id)};
    });
    // days to settle
    const byId=new Map(fronted.map(x=>[x.id,x]));let wDays=0,wAmt=0;
    recv.forEach(p=>(p.allocations||[]).forEach(a=>{const bill=byId.get(a.id),amt=Number(a.amt)||0;if(!bill||amt<=0)return;wDays+=Math.max(0,aeDaysBetween(bill.date,p.date))*amt;wAmt+=amt;}));
    const settleUps=state.transactions.filter(x=>x.splitSettle&&!(x.allocations||[]).length&&x.settled).sort((a,b)=>a.date.localeCompare(b.date));
    fronted.filter(x=>x.settled).forEach(x=>{
      const rest=rec(x)-(alloc[x.id]||0);if(rest<=0.004)return;
      const su=settleUps.find(s=>s.date>=x.date);if(!su)return;
      wDays+=aeDaysBetween(x.date,su.date)*rest;wAmt+=rest;
    });
    const oldest=open.slice().sort((a,b)=>a.t.date.localeCompare(b.t.date))[0]||null;
    const end=mkOf(to),first=aeFirstMK(),months=[];
    for(let i=5;i>=0;i--){const m=shiftMK(end,-i);if(m>=first)months.push(m);}
    const monthly=months.map(m=>{const r=mkRange(m),inR=x=>x.date>=r.from&&x.date<=r.to;
      return{mk:m,fronted:aeR2(aeSum(fronted.filter(inR),rec)),recovered:aeR2(aeSum(recv.filter(inR),x=>x.amount))};});
    return{totalFronted:aeR2(aeSum(fronted,rec)),recovered:aeR2(aeSum(recv,x=>x.amount)),
      owedToYou:aeR2(sb.fronted+sb.paid),youOwe:aeR2(sb.owed+sb.received),net:aeR2(sb.net),
      buckets,avgDays:wAmt>0?wDays/wAmt:null,oldest:oldest?{date:oldest.t.date,days:aeDaysBetween(oldest.t.date,t),out:aeR2(oldest.out),desc:oldest.t.desc||oldest.t.category}:null,
      openCount:open.length,monthly,outById:Object.fromEntries(open.map(e=>[e.t.id,e.out]))};
  });
}
