/* ── Helpers ──────────────────────────────────────────────── */
const uid=()=>(window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
/* Month cycles: state.monthStartDay (1–28) is the day each "month" begins (e.g. 23 → 23 Nov–22 Dec).
   A month key 'YYYY-MM' names the calendar month the cycle STARTS in. With start day 1 this is the
   plain calendar month. */
const monthStartDay=()=>{const d=Math.floor(Number(typeof state!=='undefined'&&state&&state.monthStartDay));return d>=1&&d<=28?d:1;};
const mkOf=s=>{
  const sd=monthStartDay();
  if(sd===1||Number(s.slice(8,10))>=sd)return s.slice(0,7);
  const y=Number(s.slice(0,4)),m=Number(s.slice(5,7));
  return m===1?`${y-1}-12`:`${y}-${pad(m-1)}`;
};
const curMK=()=>mkOf(today());
const shiftMK=(k,n)=>{const[y,m]=k.split('-').map(Number);const d=new Date(y,m-1+n,1);return`${d.getFullYear()}-${pad(d.getMonth()+1)}`;};
const mkRange=k=>{const[y,m]=k.split('-').map(Number),sd=monthStartDay();return{from:dateToStr(new Date(y,m-1,sd)),to:dateToStr(new Date(y,m,sd-1))};};
const mkLabel=k=>{
  const[y,m]=k.split('-');
  if(monthStartDay()===1)return new Date(+y,+m-1,1).toLocaleDateString('en-IN',{month:'long',year:'numeric'});
  const{from,to}=mkRange(k),f=new Date(from+'T00:00:00'),t=new Date(to+'T00:00:00');
  const dm=d=>d.toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  return f.getFullYear()===t.getFullYear()?`${dm(f)} – ${dm(t)} ${t.getFullYear()}`:`${dm(f)} ${f.getFullYear()} – ${dm(t)} ${t.getFullYear()}`;
};
/* Compact label for chart axes: "Nov 26", or "23 Nov 26" when months start on a custom day */
const mkShortLabel=k=>{
  const[y,m]=k.split('-').map(Number),sd=monthStartDay();
  const s=new Date(y,m-1,1).toLocaleDateString('en-IN',{month:'short',year:'2-digit'});
  return sd===1?s:`${sd} ${s}`;
};
/* Years are built from the same month cycles: the FY is the April cycle through the March cycle,
   a calendar year the January cycle through the December cycle (plain dates when months start on 1st) */
const fyOf=s=>{const k=mkOf(s),y=Number(k.slice(0,4)),m=Number(k.slice(5,7));return String(m>=4?y:y-1);};
const curFY=()=>fyOf(today());
const fyLabel=fy=>`FY ${fy}-${String(Number(fy)+1).slice(-2)}`;
const fyRange=fy=>({from:mkRange(`${fy}-04`).from,to:mkRange(`${Number(fy)+1}-03`).to});
const yearRange=y=>({from:mkRange(`${y}-01`).from,to:mkRange(`${y}-12`).to});
/* How many budget months a date range covers. Whole cycles count 1 each; a partly covered cycle
   counts the share of its days, so monthly budgets scale correctly for any range. */
function monthsInRange(from,to){
  if(!from||!to||from>to)return 0;
  const days=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000)+1;
  let n=0;
  for(let k=mkOf(from),end=mkOf(to);k<=end;k=shiftMK(k,1)){
    const r=mkRange(k),a=from>r.from?from:r.from,b=to<r.to?to:r.to;
    n+=days(a,b)/days(r.from,r.to);
  }
  return Math.round(n*1000)/1000;
}
const fmt=n=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
/* Rounded amounts: used ONLY on the Analytics page (whole rupees with Indian grouping, ₹48,100, the exact
   amount on hover). Everywhere else (transactions, bank balances, card dues, budgets, investments, the
   sidebar) amounts stay exact to the paisa with fmt. */
const fmtN=(n,d=0)=>Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
const fmtX=v=>{const n=Number(v)||0;return`${n<-0.004?'−':''}${fmt(Math.abs(n))}`;}; // exact, with a proper minus
const fmtR=v=>{const n=Math.round(Number(v)||0);return`${n<0?'−':''}₹${fmtN(Math.abs(n))}`;};
/* Short Indian units where space is tight: ₹950 · ₹4.5K · ₹61K · ₹4.35L · ₹1.2Cr (half-up rounding) */
function fmtK(v){
  const n=Number(v)||0,a=Math.abs(n),s=n<0&&a>=0.5?'−':'';
  const units=[[1e7,'Cr'],[1e5,'L'],[1e3,'K']];
  let i=units.findIndex(([u])=>a>=u);
  if(i<0)return Math.round(a)>=1000?`${s}₹1K`:`${s}₹${Math.round(a)}`;
  for(;;){
    const[u,suf]=units[i],x=a/u,d=suf==='K'?(x<10?1:0):(x<10?2:x<100?1:0),r=Math.round(a*10**d/u)/10**d;
    if(i>0&&r*u>=units[i-1][0]){i--;continue;} // ₹99,990 → ₹1L, not ₹100K
    return`${s}₹${r.toLocaleString('en-IN',{maximumFractionDigits:d})}${suf}`;
  }
}
const _roundedAway=v=>Math.abs(Math.round(Number(v)||0)-(Number(v)||0))>0.004;
const inrR=v=>`<span class="num"${_roundedAway(v)?` title="${fmtX(v)}"`:''}>${fmtR(v)}</span>`; // HTML: rounded, exact on hover
const inrK=v=>`<span class="num" title="${fmtX(v)}">${fmtK(v)}</span>`;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const ordSuffix=n=>{const v=n%100;return(v>=11&&v<=13)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th');};
const dateToStr=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
/* Shared-expense helpers:
   realAmount  = money that actually left a real bank/cash/CC account (for balances & cash flow)
   shareAmount = your true personal cost regardless of who paid (for category charts & budgets) */
const realAmount=t=>t.type==='expense'?(t.acType==='shared'?0:Number(t.amount)||0):Number(t.amount)||0;
/* Spread expenses: t.spreadMonths = N (2–24) splits one expense's cost evenly across N consecutive
   month cycles in analytics & budgets (e.g. quarterly maintenance → 3). Balances, cash flow of real
   accounts and the transaction log still use the real date and full amount. */
const spreadN=t=>{const n=Math.floor(Number(t.spreadMonths));return(t.type==='expense'||t.type==='income')&&n>=2&&n<=24?n:1;};
const shiftDateMonths=(s,n)=>{
  const y=Number(s.slice(0,4)),m=Number(s.slice(5,7))-1+n,d=Number(s.slice(8,10));
  return dateToStr(new Date(y,m,Math.min(d,new Date(y,m+1,0).getDate())));
};
/* Replace each spread expense/income with N virtual parts (one per month, amount/N each). Read-only: never save these. */
function expandSpread(list){
  const out=[];
  list.forEach(t=>{
    const n=spreadN(t);
    if(n===1){out.push(t);return;}
    const amt=Number(t.amount)||0,sh=shareAmount(t);
    for(let i=0;i<n;i++)out.push({...t,date:shiftDateMonths(t.date,i),origDate:t.date,amount:amt/n,...(t.type==='expense'?{myShare:sh/n}:{}),spreadPart:i+1});
  });
  return out;
}
const shareAmount=t=>t.type==='expense'?Number(t.myShare!==undefined&&t.myShare!==null&&t.myShare!==''?t.myShare:t.amount)||0:Number(t.amount)||0;
/* "Paid for others" (t.forOthers = true): a gift, family members' tickets or other money you don't expect
   back. It still leaves the account or card (balances use every expense), but it is not your spending.
   isSpend = the expenses that budgets, charts and analytics count: not a Splitwise settlement
   (its cost is already on the original bill) and not paid for others. */
const isSpend=t=>t.type==='expense'&&!t.splitSettle&&!t.forOthers;
const isForOthers=t=>t.type==='expense'&&!!t.forOthers;

/* ── Toast ────────────────────────────────────────────────── */
/* With an action (Undo), a ring on the button runs down over the time left; pointing at or focusing the
   toast pauses it, so there's time to decide. */
let _tt=null,_ttLeft=0,_ttStart=0;
function _toastHide(){const el=document.getElementById('toast');_tt=null;el.classList.add('hiding');setTimeout(()=>{if(el.classList.contains('hiding'))el.classList.add('hidden');},200);}
function toast(msg,ms=2400,action=null){
  const el=document.getElementById('toast');document.getElementById('toast-msg').textContent=msg;
  const actionBtn=document.getElementById('toast-action');
  if(action&&actionBtn){
    actionBtn.innerHTML=`<svg class="toast-ring" width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" class="tr-bg"/><circle cx="10" cy="10" r="8" class="tr-fg"/></svg><span></span>`;
    actionBtn.lastChild.textContent=action.label;
    actionBtn.style.setProperty('--ring-ms',ms+'ms');
    actionBtn.classList.remove('hidden');
    actionBtn.onclick=()=>{clearTimeout(_tt);_tt=null;el.classList.add('hidden');action.onClick();}; // onClick may show its own toast, so hide first
  }else if(actionBtn){
    actionBtn.classList.add('hidden');
    actionBtn.onclick=null;
  }
  el.classList.remove('hidden','hiding','paused');clearTimeout(_tt);
  _ttLeft=ms;_ttStart=Date.now();_tt=setTimeout(_toastHide,ms);
}
(function(){
  const el=document.getElementById('toast');if(!el)return;
  const pause=()=>{if(!_tt)return;clearTimeout(_tt);_tt=null;_ttLeft=Math.max(600,_ttLeft-(Date.now()-_ttStart));el.classList.add('paused');};
  const resume=()=>{if(_tt||!el.classList.contains('paused')||el.matches(':hover')||el.contains(document.activeElement))return;el.classList.remove('paused');_ttStart=Date.now();_tt=setTimeout(_toastHide,_ttLeft);};
  el.addEventListener('mouseenter',pause);el.addEventListener('focusin',pause);
  el.addEventListener('mouseleave',()=>setTimeout(resume,0));el.addEventListener('focusout',()=>setTimeout(resume,0));
})();
/* Generic "Deleted. Undo?" pattern — the item is already removed & saved;
   restoreFn puts it back if the user clicks Undo within the toast window. */
function showUndoToast(msg,restoreFn){
  // The action was just saved, so it is the newest Ctrl/Cmd+Z step: drop that step when the
  // toast's own Undo is used, and don't record the restore as a new step
  const step=typeof undoLatestStep==='function'?undoLatestStep():null;
  toast(msg,5000,{label:'Undo',onClick:()=>{
    if(typeof undoForget==='function')undoForget(step);
    if(typeof undoMuted==='function')undoMuted(restoreFn);else restoreFn();
  }});
}
/* XIRR: the yearly rate r at which the cash flows' present value is zero (actual/365 days).
   flows: [{date:'YYYY-MM-DD', amount}] — money paid in is negative, money received is positive.
   Returns a fraction (0.12 = 12% a year), or null if there is no sign change or no answer. */
function xirr(flows){
  const fl=flows.filter(f=>f&&f.date&&Number(f.amount)).map(f=>({t:Date.parse(f.date+'T00:00:00'),a:Number(f.amount)}));
  if(fl.length<2||!fl.some(f=>f.a<0)||!fl.some(f=>f.a>0))return null;
  const t0=Math.min(...fl.map(f=>f.t)),yrs=fl.map(f=>(f.t-t0)/(365*864e5));
  const npv=r=>fl.reduce((s,f,i)=>s+f.a/Math.pow(1+r,yrs[i]),0);
  const dnpv=r=>fl.reduce((s,f,i)=>s-yrs[i]*f.a/Math.pow(1+r,yrs[i]+1),0);
  let r=0.1;
  for(let i=0;i<60;i++){
    const v=npv(r),d=dnpv(r);
    if(!isFinite(v)||!isFinite(d)||d===0)break;
    const nr=r-v/d;
    if(!isFinite(nr)||nr<=-0.999)break;
    if(Math.abs(nr-r)<1e-9)return nr;
    r=nr;
  }
  // Newton didn't settle: bisect over -99.9% … +1000%
  let lo=-0.999,hi=10,flo=npv(lo),fhi=npv(hi);
  if(!isFinite(flo)||!isFinite(fhi)||flo*fhi>0)return null;
  for(let i=0;i<200;i++){
    const mid=(lo+hi)/2,fm=npv(mid);
    if(Math.abs(fm)<1e-7||hi-lo<1e-10)return mid;
    if(flo*fm<0){hi=mid;}else{lo=mid;flo=fm;}
  }
  return(lo+hi)/2;
}
/* Categories the user can pick: everything except deleted (hidden) ones. ctx is 'expense' or 'income'. */
const isHiddenCat=(ctx,c)=>!!(state.hiddenCategories&&(state.hiddenCategories[ctx]||[]).includes(c));
const activeCats=ctx=>(state.categories[ctx]||[]).filter(c=>!isHiddenCat(ctx,c));
/* Color for a category: by its position in the full list, so deleting one doesn't recolor the rest */
const catCol=(ctx,c)=>{const i=(state.categories[ctx]||[]).indexOf(c);return cpal(i>=0?i:0);};
/* An investment log entry whose holding no longer exists (e.g. left behind by a sync race).
   It still moves money in the balances, so it must be deletable from the log. */
const isOrphanInvest=t=>t.type==='invest'&&!state.investments.holdings.some(h=>h.id===t.holdingId);
/* ── Confirm dialog: one modal, re-labelled per use so the title and button
   always name the action that will actually happen ─────────────────────── */
const _CONFIRM_ICONS={
  danger:'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  warn:'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z'
};
function prepConfirm(title,okLabel,tone='danger'){
  document.getElementById('confirm-title').textContent=title;
  const ok=document.getElementById('confirm-ok-btn');if(typeof holdRelease==='function')holdRelease(ok);ok.onclick=null;ok.textContent=okLabel;
  document.getElementById('confirm-icon').className='confirm-icon '+tone;
  document.getElementById('confirm-icon-path').setAttribute('d',_CONFIRM_ICONS[tone]||_CONFIRM_ICONS.danger);
}

/* ── Inline field errors: message sits under the field, field is marked invalid
   and focused; cleared as soon as the user edits it ──────────────────────── */
function _fieldBox(el){return el.closest('.fw')||(el.type==='hidden'?el.previousElementSibling:null)||el;}
function clearFieldError(el){
  if(typeof el==='string')el=document.getElementById(el);if(!el)return;
  const box=_fieldBox(el);box.classList.remove('is-invalid');el.removeAttribute('aria-invalid');
  const msg=el.id&&document.getElementById(el.id+'-err');if(msg)msg.remove();
  if(el.getAttribute('aria-describedby')===el.id+'-err')el.removeAttribute('aria-describedby');
}
function fieldError(id,msg){
  const el=document.getElementById(id);
  if(!el||el.offsetParent===null&&el.type!=='hidden'){toast(msg);return false;}
  clearFieldError(el);
  const box=_fieldBox(el);
  box.classList.add('is-invalid');el.setAttribute('aria-invalid','true');
  const p=document.createElement('p');p.className='field-err';p.setAttribute('role','alert');p.id=id+'-err';p.textContent=msg;
  // In a horizontal row (input + button) put the message under the whole row
  const par=box.parentElement,cs=par&&getComputedStyle(par);
  const anchor=cs&&cs.display==='flex'&&cs.flexDirection==='row'&&par.children.length>1?par:box;
  anchor.insertAdjacentElement('afterend',p);
  el.setAttribute('aria-describedby',p.id);
  const off=()=>{clearFieldError(el);box.removeEventListener('input',off);box.removeEventListener('change',off);box.removeEventListener('click',off);};
  box.addEventListener('input',off);box.addEventListener('change',off);
  if(box!==el||el.classList.contains('ef-chips'))box.addEventListener('click',off);
  const focusEl=box.matches('input,select,textarea,[tabindex]')?box:box.querySelector('input:not([type=hidden]),select,button,[tabindex]');
  if(focusEl&&focusEl.focus)focusEl.focus();
  return false;
}
/* Close the dialog-specific errors when a modal is reopened */
function clearErrorsIn(root){root.querySelectorAll('.field-err').forEach(p=>p.remove());root.querySelectorAll('.is-invalid').forEach(b=>b.classList.remove('is-invalid'));root.querySelectorAll('[aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid'));}

let _modalReturnFocus=[];
function openModal(id){
  const el=document.getElementById(id);
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  if(!el.hasAttribute('aria-labelledby')&&!el.hasAttribute('aria-label')){
    const h=el.querySelector('h3');if(h){if(!h.id)h.id=id+'-title';el.setAttribute('aria-labelledby',h.id);}
  }
  const trigger=document.activeElement;
  _modalReturnFocus.push({id,el:trigger});
  clearErrorsIn(el);
  el.classList.remove('hidden');
  if(typeof originFor==='function')originFor(el,trigger); // grow out of the button that opened it
  const first=el.querySelector('input:not([type=hidden]),select,textarea,button.btn-p');
  if(first&&first.focus)setTimeout(()=>first.focus(),30);
}
function closeModal(id){
  document.getElementById(id).classList.add('hidden');
  const i=_modalReturnFocus.map(m=>m.id).lastIndexOf(id);
  if(i>=0){const[{el}]=_modalReturnFocus.splice(i,1);if(el&&el.focus&&document.contains(el))el.focus();}
}
/* Keep Tab / Shift+Tab inside the top-most open dialog */
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const open=[...document.querySelectorAll('.mo:not(.hidden)')];if(!open.length)return;
  const box=open[open.length-1].querySelector('.mb,.confirm-box')||open[open.length-1];
  const f=[...box.querySelectorAll('button,input:not([type=hidden]),select,textarea,a[href],[tabindex]:not([tabindex="-1"]),summary')].filter(x=>!x.disabled&&x.offsetParent!==null);
  if(!f.length)return;
  const first=f[0],last=f[f.length-1];
  if(!box.contains(document.activeElement)){e.preventDefault();first.focus();}
  else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
});
