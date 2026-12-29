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

/* Roommate balance. Bills are split with all roommates together (splits don't record who) and you settle
   the net, so everything here follows the one number the sidebar shows: computeSplitwiseBalance().net,
   + when roommates owe you, − when you owe them. Each entry moves it (aeSplitDelta):
   a bill you paid: + their part (bill − your share) · a bill a roommate paid: − your share ·
   money you paid them: + · money they paid you: −.
   History is counted back from today's net (net then = net now − every change since), so the line ends
   exactly at the sidebar figure. */
function aeSplitDelta(t){
  const a=Number(t.amount)||0;
  if(t.splitSettle==='received')return -a;
  if(t.splitSettle==='paid')return a;
  if(t.type!=='expense')return 0;
  if(t.acType==='shared')return -splitShareOf(t);
  return t.shared?Math.max(0,a-splitShareOf(t)):0;
}
function aeRoommates(to){
  return aeMemo(`rm|${to}`,()=>{
    const net=aeR2(computeSplitwiseBalance().net),t=today();
    const moves=state.transactions.filter(x=>x.date&&Math.abs(aeSplitDelta(x))>0.004).sort((a,b)=>a.date.localeCompare(b.date));
    const netAt=d=>aeR2(net-aeSum(moves.filter(x=>x.date>d),aeSplitDelta));
    // the balance has been open since the first entry after the last day it closed at ~₹0
    let bal=net,since=moves.length?moves[0].date:'';
    const days=[...new Set(moves.map(x=>x.date))].reverse();
    for(let i=0;i<days.length;i++){
      if(Math.abs(bal)<1){since=i?days[i-1]:'';break;}
      bal-=aeSum(moves.filter(x=>x.date===days[i]),aeSplitDelta);
    }
    if(Math.abs(net)<1)since='';
    const settles=moves.filter(x=>x.splitSettle),last=settles[settles.length-1]||null;
    const end=mkOf(to),first=aeFirstMK(),months=[];
    for(let i=11;i>=0;i--){const m=shiftMK(end,-i);if(m>=first)months.push(m);}
    if(!months.length)months.push(end);
    const monthly=months.map(m=>{
      const r=mkRange(m),inR=moves.filter(x=>x.date>=r.from&&x.date<=r.to),sum=f=>aeR2(aeSum(inR.filter(f),aeSplitDelta));
      return{mk:m,from:r.from,to:r.to,
        you:sum(x=>!x.splitSettle&&x.acType!=='shared'),      // their part of bills you paid (+)
        they:sum(x=>!x.splitSettle&&x.acType==='shared'),     // your share of bills they paid (−)
        settled:sum(x=>!!x.splitSettle),                       // money paid either way (±)
        bal:netAt(r.to<t?r.to:t)};
    });
    return{net,since,sinceDays:since?aeDaysBetween(since,t):0,
      last:last?{date:last.date,amount:aeR2(Number(last.amount)||0),dir:last.splitSettle}:null,
      monthly,maxAbs:Math.max(1,...monthly.map(m=>Math.abs(m.bal)),Math.abs(net))};
  });
}
/* The entries behind the roommate balance: since it was last ~₹0 (part 'open'), or one month's part
   ('you' / 'they' / 'settled'). amt = how much each moved the balance (+ they owe you more). */
function aeRoommateTxns(sp){
  const r=aeRoommates(today());
  let list=state.transactions.filter(x=>x.date&&Math.abs(aeSplitDelta(x))>0.004);
  if(sp.part==='open')list=list.filter(x=>r.since&&x.date>=r.since);
  else{
    list=list.filter(x=>x.date>=sp.from&&x.date<=sp.to);
    if(sp.part==='you')list=list.filter(x=>!x.splitSettle&&x.acType!=='shared');
    else if(sp.part==='they')list=list.filter(x=>!x.splitSettle&&x.acType==='shared');
    else if(sp.part==='settled')list=list.filter(x=>!!x.splitSettle);
  }
  return list;
}

/* ── Bank accounts & cash ──
   For each bank account and cash: the balance today and at recent month ends; over the range, money in and
   out (anything that moves its balance, transfers between your own accounts included), how many entries
   touched it, payments (expenses) with their average and largest, where its money went (spending by
   category, card bills, investing, moved to your other accounts) and payment sizes. Uses each entry's own
   date (a payment spread over months still left the account on its day). */
const AE_SIZES=[[0,200,'Under ₹200'],[200,1000,'₹200 – 1K'],[1000,5000,'₹1K – 5K'],[5000,20000,'₹5K – 20K'],[20000,Infinity,'₹20K +']];
/* Signed change an entry makes to account key ('bank:<id>' or 'cash'), as computeBal counts it */
function aeAcctDelta(t,key){
  const a=Number(t.amount)||0;
  const on=(type,id)=>type==='cash'?key==='cash':!!type&&key===`${type}:${id}`;
  if(t.type==='expense')return on(t.acType,t.acId)?-a:0;
  if(t.type==='income')return on(t.destType,t.destId)?a:0;
  if(t.type==='transfer')return t.fromKey===t.toKey?0:(t.toKey===key?a:0)-(t.fromKey===key?a:0);
  if(t.type==='invest')return key!=='cash'&&t.sourceKey===key?-a:0;
  if(t.type==='divest')return t.destKey===key?a:0;
  if(t.type==='epfw')return key!=='cash'&&t.destKey===key?a:0;
  return 0;
}
/* What an entry is, seen from the account it moved (d = its delta there) */
function aeAcctGroup(t,d){
  if(t.type==='expense'||t.type==='income')return t.category||(d<0?'Other':'Income');
  if(t.type==='transfer'){
    const k=(d<0?t.toKey:t.fromKey)||'';
    if(/^cc:/.test(k))return d<0?'Card bills':'From cards';
    if(/^inv:/.test(k))return d<0?'Investing':'From investments';
    return d<0?'To your accounts':'From your accounts';
  }
  if(t.type==='invest')return'Investing';
  if(t.type==='divest')return'From investments';
  if(t.type==='epfw')return'Provident Fund';
  return'Other';
}
const aeSizeOf=a=>AE_SIZES.findIndex(([lo,hi])=>a>=lo&&a<hi);
function aeBanks(from,to){
  return aeMemo(`banks|${from}|${to}`,()=>{
    const b=computeBal(),cur=curMK(),end=mkOf(to),first=aeFirstMK(),months=[];
    for(let i=5;i>=0;i--){const m=shiftMK(end,-i);if(m>=first)months.push(m);}
    if(!months.length)months.push(end);
    const ends=months.map(m=>m>=cur?b:computeBal(mkRange(m).to));
    const accts=state.banks.map(x=>({key:`bank:${x.id}`,id:x.id,name:x.name,kind:'bank',inNW:x.includeInNetWorth!==false,bal:b.bk[x.id]||0,
      trend:ends.map(e=>aeR2(e.bk[x.id]||0))}))
      .concat([{key:'cash',id:'cash',name:'Cash',kind:'cash',inNW:true,bal:b.ca,trend:ends.map(e=>aeR2(e.ca))}]);
    const tx=state.transactions.filter(t=>t.date>=from&&t.date<=to);
    const rows=accts.map(a=>{
      let inAmt=0,outAmt=0,n=0;const out={},pays=[],sizes=AE_SIZES.map(()=>0);
      tx.forEach(t=>{
        const d=aeAcctDelta(t,a.key);if(Math.abs(d)<0.005)return;
        n++;
        if(d>0)inAmt+=d;
        else{outAmt-=d;const g=aeAcctGroup(t,d);out[g]=(out[g]||0)-d;}
        if(t.type==='expense'&&d<0){pays.push(-d);sizes[aeSizeOf(-d)]++;}
      });
      Object.keys(out).forEach(k=>out[k]=aeR2(out[k]));
      return{...a,bal:aeR2(a.bal),inAmt:aeR2(inAmt),outAmt:aeR2(outAmt),n,pays:pays.length,
        payAvg:pays.length?aeR2(aeSum(pays,x=>x)/pays.length):0,payMax:pays.length?aeR2(Math.max(...pays)):0,out,sizes};
    }).filter(r=>r.n||Math.abs(r.bal)>0.004||r.trend.some(v=>Math.abs(v)>0.004));
    // columns of the "where the money went" grid: the biggest outflows across accounts, the rest as Other
    const tot={};rows.forEach(r=>Object.entries(r.out).forEach(([g,v])=>tot[g]=(tot[g]||0)+v));
    const ranked=Object.keys(tot).sort((x,y)=>tot[y]-tot[x]),top=ranked.slice(0,ranked.length>8?7:8);
    const groups=top.concat(ranked.length>top.length?['Other']:[]);
    rows.forEach(r=>{
      r.cells=groups.map(g=>g==='Other'?aeR2(aeSum(Object.entries(r.out).filter(([k])=>!top.includes(k)),e=>e[1])):r.out[g]||0);
    });
    return{from,to,months,rows,groups,top};
  });
}
/* Entries behind one figure of aeBanks: {key, dir 'in' | 'out' | 'all', group?, size?} */
function aeBankTxns(sp,from,to){
  const r=aeBanks(from,to),top=r.top;
  return state.transactions.filter(t=>{
    if(t.date<from||t.date>to)return false;
    const d=aeAcctDelta(t,sp.key);if(Math.abs(d)<0.005)return false;
    if(sp.dir==='in'&&d<0||sp.dir==='out'&&d>0)return false;
    if(sp.group){const g=aeAcctGroup(t,d);if(sp.group==='Other'?top.includes(g):g!==sp.group)return false;}
    if(sp.size!==undefined&&(t.type!=='expense'||aeSizeOf(-d)!==sp.size))return false;
    return true;
  });
}

/* ── Wealth (part 4) ── */
/* Complete month cycles before the current one, newest last (up to n, from your first entry) */
function aeCompleteMonths(n){
  const cur=curMK(),first=aeFirstMK(),out=[];
  for(let i=n;i>=1;i--){const m=shiftMK(cur,-i);if(m>=first)out.push(m);}
  return out;
}
const aeEpfIn=(from,to)=>aeSum(state.transactions.filter(t=>t.type==='epf'&&t.date>=from&&t.date<=to),t=>t.amount);

/* FIRE inputs from your data: corpus = investments + Provident Fund today; monthly investing = average
   money moved into investments + Provident Fund credits over the last 6 complete months; monthly
   expenses = average personal spending + paid for others over the same months (EMIs left out: loans end
   before retirement). Everything else is a common default the user can change. */
function aeFireDefaults(){
  const b=computeBal(),ms=aeCompleteMonths(6),n=ms.length||1;
  let inv=0,epf=0,exp=0;
  ms.forEach(m=>{const r=mkRange(m),f=aeFlows(r.from,r.to);inv+=f.invested;exp+=f.spend+f.others;epf+=aeEpfIn(r.from,r.to);});
  // whole rupees: an estimate doesn't need paise
  return{age:'',retireAge:'',corpus:Math.round(b.investWorth+b.totEPF),monthly:Math.round(Math.max(0,(inv+epf)/n)),stepUp:5,
    expenses:Math.round(exp/n),inflation:6,swr:4,returns:[8,10,12],basisMonths:ms.length};
}
/* Projection, year by year: the corpus grows monthly at each scenario's return with the monthly
   investment added (raised by stepUp % every year); the target each year is that year's expenses
   (today's, grown by inflation) ÷ the withdrawal rate. FI = the first year the corpus reaches the target.
   Amounts are in future rupees. */
function aeFireProject(p){
  const num=(v,d)=>{const x=Number(v);return isFinite(x)&&v!==''&&v!==null?x:d;};
  const corpus0=Math.max(0,num(p.corpus,0)),monthly=Math.max(0,num(p.monthly,0)),step=num(p.stepUp,0)/100;
  const exp=Math.max(0,num(p.expenses,0)),infl=num(p.inflation,6)/100,swr=Math.max(.005,num(p.swr,4)/100);
  const H=50,target=[],years=[];
  for(let y=0;y<=H;y++){years.push(y);target.push(exp*12*Math.pow(1+infl,y)/swr);}
  const scen=(p.returns||[8,10,12]).map(r=>{
    const i=Math.pow(1+num(r,10)/100,1/12)-1,series=[corpus0];let c=corpus0,m=monthly;
    for(let y=1;y<=H;y++){for(let k=0;k<12;k++)c=c*(1+i)+m;m*=1+step;series.push(c);}
    const fi=series.findIndex((v,y)=>v>=target[y]&&target[y]>0);
    return{r:num(r,10),series,fiYear:fi<0?null:fi,fiCorpus:fi<0?null:series[fi]};
  });
  const hits=scen.map(s=>s.fiYear).filter(x=>x!==null);
  const show=Math.min(H,Math.max(15,hits.length?Math.max(...hits)+5:30));
  return{years:years.slice(0,show+1),target:target.slice(0,show+1),scen:scen.map(s=>({...s,series:s.series.slice(0,show+1)})),exp,swr};
}

/* Net worth change between the end of the month before `from` and the end of the month containing `to`,
   explained (each bar from the transactions in between; whatever isn't covered lands in "Other", so the
   bars always add up exactly):
   income · spending (your share + paid for others) · roommates (bill parts you fronted − money paid back
   + your share of bills others paid) · saved elsewhere (spending in "Saving / investing" categories) ·
   Provident Fund credits · market gains (gains realised on sales in the period, plus, when the end is this
   month, today's value − cost of the holdings: past prices aren't stored) · loans (new borrowing; EMIs
   lower cash and the loan alike, so they net to zero) · other. Moving money into investments doesn't
   change net worth. */
function aeWaterfall(from,to){
  return aeMemo(`wf|${from}|${to}`,()=>{
    const startMK=shiftMK(mkOf(from),-1),endMK=mkOf(to),cur=curMK();
    const a=mkRange(startMK).to,bEnd=mkRange(endMK).to,s=aeNetWorthAt(startMK),e=aeNetWorthAt(endMK);
    const tx=state.transactions.filter(t=>t.date>a&&t.date<=bEnd);
    let income=0,spend=0,room=0,epf=0,emi=0,outside=0,realised=0;
    tx.forEach(t=>{
      if(t.type==='income'){if(t.splitSettle)room+=Number(t.amount)||0;else income+=Number(t.amount)||0;}
      else if(t.type==='expense'){
        if(t.splitSettle){room-=Number(t.amount)||0;return;}
        if(aeIsEmi(t)){emi+=realAmount(t);return;}
        if(!t.forOthers&&aeExpClass(t)==='invest'){outside+=realAmount(t);return;}
        const sh=t.forOthers?realAmount(t):shareAmount(t);spend+=sh;room-=realAmount(t)-sh;
      }else if(t.type==='epf')epf+=Number(t.amount)||0;
      else if(t.type==='divest'&&typeof t.costBasis==='number')realised+=(Number(t.amount)||0)-t.costBasis;
    });
    const market=aeR2(realised+(endMK>=cur?computeBal().totHoldingsValue-holdingsCostAt(today()):0));
    // an EMI lowers cash and the loan by the same amount; what's left is new borrowing (or a loan edited)
    const parts=[['Income',aeR2(income)],['Spending',-aeR2(spend)],['Roommates',aeR2(room)],['Saved elsewhere',-aeR2(outside)],
      ['Provident Fund',aeR2(epf)],['Market gains',market],['Loans',aeR2(-(e.loans-s.loans)-emi)]];
    const known=aeSum(parts,p=>p[1]),other=aeR2(e.total-s.total-known);
    if(Math.abs(other)>=1)parts.push(['Other',other]);
    return{startMK,endMK,start:aeR2(s.total),end:aeR2(e.total),parts:parts.filter(p=>Math.abs(p[1])>=0.5),emi:aeR2(emi),startAtCost:startMK<cur,endMarket:endMK>=cur};
  });
}

/* Portfolio: per month, money put into holdings (buys from any source) and taken out (sale proceeds),
   and what the holdings cost at each month end; today: current value. Last 12 cycles up to `to`. */
function aePortfolio(to){
  return aeMemo(`pf|${to}`,()=>{
    const end=mkOf(to),first=aeFirstMK(),cur=curMK(),b=computeBal(),months=[];
    for(let i=11;i>=0;i--){const m=shiftMK(end,-i);if(m>=first)months.push(m);}
    if(!months.length)months.push(end);
    const rows=months.map(m=>{const r=mkRange(m),inR=t=>t.date>=r.from&&t.date<=r.to;
      return{mk:m,buys:aeR2(aeSum(state.transactions.filter(t=>t.type==='invest'&&inR(t)),t=>t.amount)),
        sales:aeR2(aeSum(state.transactions.filter(t=>t.type==='divest'&&inR(t)),t=>t.amount)),
        cost:aeR2(holdingsCostAt(m>=cur?today():r.to))};});
    const cost=aeR2(holdingsCostAt(today())),value=aeR2(b.totHoldingsValue);
    const realised=aeR2(aeSum(state.transactions.filter(t=>t.type==='divest'&&typeof t.costBasis==='number'),t=>t.amount-t.costBasis));
    return{rows,cost,value,gain:aeR2(value-cost),gainPct:cost>0?(value-cost)/cost:null,
      withdrawn:aeR2(aeSum(state.transactions.filter(t=>t.type==='divest'),t=>t.amount)),realised,
      totalBuys:aeR2(aeSum(state.transactions.filter(t=>t.type==='invest'),t=>t.amount))};
  });
}
