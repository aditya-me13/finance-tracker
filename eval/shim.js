/* The few app globals the Quick add engine needs, so it runs on this page without the app.
   The same definitions as js/helpers.js, js/ui-common.js, js/transactions.js and js/analytics-engine.js.
   ?today=YYYY-MM-DD pretends it is another day (for repeatable runs). */
const pad=n=>String(n).padStart(2,'0');
const dateToStr=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const EV_TODAY=(new URLSearchParams(location.search).get('today')||'').match(/^\d{4}-\d{2}-\d{2}$/)?.[0]||'';
const today=()=>EV_TODAY||dateToStr(new Date());
const fmt=n=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const aeAddDays=(iso,n)=>{const d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return dateToStr(d);};
const aeDaysBetween=(a,b)=>Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/864e5);
const MONTH_NAMES=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAY_SHORT=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const fmtDMY=iso=>{
  if(!iso)return'Select date';
  const d=new Date(iso+'T00:00:00');
  const yr=d.getFullYear()!==new Date().getFullYear()?` '${String(d.getFullYear()).slice(-2)}`:'';
  return`${DAY_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0,3)}${yr}`;
};
let state={banks:[],cards:[],cash:{startBalance:0},investments:{accounts:[],holdings:[]},categories:{expense:[],income:[]},hiddenCategories:{},transactions:[],defaultAccounts:{}};
const isHiddenCat=(ctx,c)=>!!(state.hiddenCategories&&(state.hiddenCategories[ctx]||[]).includes(c));
const activeCats=ctx=>(state.categories[ctx]||[]).filter(c=>!isHiddenCat(ctx,c));
const defaultAccountId=acType=>{const d=state.defaultAccounts||{};return acType==='bank'?d.bank:acType==='cc'?d.card:'';};
