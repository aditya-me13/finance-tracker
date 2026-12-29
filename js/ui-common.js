/* ── Auth ─────────────────────────────────────────────────── */
const AUTH_ERRORS={
  'auth/invalid-credential':'Incorrect email or password.','auth/wrong-password':'Incorrect email or password.','auth/user-not-found':'No account found for this email.',
  'auth/invalid-email':'Enter a valid email address.','auth/email-already-in-use':'An account with this email already exists. Try signing in.',
  'auth/weak-password':'Password must be at least 6 characters.','auth/too-many-requests':'Too many attempts. Wait a bit and try again.','auth/network-request-failed':'Network error. Check your connection.'
};
const authMsg=e=>AUTH_ERRORS[e&&e.code]||(e&&e.message)||'Something went wrong.';
function doResetPassword(){
  const email=document.getElementById('auth-email').value.trim();
  if(!email){showAuthErr('Enter your email above, then click "Forgot password?"');return;}
  auth.sendPasswordResetEmail(email).then(()=>{document.getElementById('auth-err').style.display='none';toast('Password reset email sent',3500);}).catch(e=>showAuthErr(authMsg(e)));
}
function showAuthErr(msg){
  const el=document.getElementById('auth-err');
  el.textContent=msg;el.style.display='block';
}
function doSignIn(){
  const email=document.getElementById('auth-email').value.trim();
  const pass=document.getElementById('auth-pass').value;
  if(!email||!pass){showAuthErr('Enter email and password');return;}
  document.getElementById('auth-err').style.display='none';
  _signedInThisLoad=true;
  withPersistence().then(()=>auth.signInWithEmailAndPassword(email,pass))
    // Re-entering the password for an account that is still signed in (this window only asked
    // because its session check failed) doesn't change the user, so onAuthStateChanged won't fire
    .then(cred=>{if(cred&&cred.user&&!currentUid)enterApp(cred.user);})
    .catch(e=>{_signedInThisLoad=false;showAuthErr(authMsg(e));});
}
function doSignUp(){
  const email=document.getElementById('auth-email').value.trim();
  const pass=document.getElementById('auth-pass').value;
  if(!email||!pass){showAuthErr('Enter email and password');return;}
  if(pass.length<6){showAuthErr('Password must be at least 6 characters');return;}
  document.getElementById('auth-err').style.display='none';
  _signedInThisLoad=true;withPersistence().then(()=>auth.createUserWithEmailAndPassword(email,pass)).catch(e=>{_signedInThisLoad=false;showAuthErr(authMsg(e));});
}
/* ── Sessions ─────────────────────────────────────────────────────────────
   "Keep me signed in" keeps Firebase's sign-in token on this device (never the password) so the app
   opens straight into your data, also offline, but only for a while: the password is asked again
   SESSION_DAYS after it was last typed, and when SESSION_EPOCH changes (bump it only when a release
   must make everyone sign in again; ordinary releases don't). Unticked, every launch asks.
   A failed check locks only the window that ran it: it never signs Firebase out, because Firebase
   shares one sign-in across all windows of the app and would throw every open window out.
   ft-auth-log     last AUTH_LOG_MAX sign-in / sign-out events on this device, for diagnosis
   ft-session      {uid,email,at,ver,keep}  the current sign-in on this device
   ft-last-account {email}                  shown as "Continue as …" until "Sign in to a different account" */
const APP_VERSION='47';   // bump together with CACHE_NAME in sw.js (recorded in the auth log)
const SESSION_EPOCH='1';  // bump only when every device must ask for the password again
const SESSION_DAYS=15;
const SESSION_KEY='ft-session',LAST_ACCT_KEY='ft-last-account',AUTH_LOG_KEY='ft-auth-log',AUTH_LOG_MAX=20;
const lsGet=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}};
const lsSet=(k,v)=>{try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
let _keepSignedIn=true,_authNotice='';
function authLog(ev,detail){
  const log=Array.isArray(lsGet(AUTH_LOG_KEY))?lsGet(AUTH_LOG_KEY):[];
  log.push({at:new Date().toISOString(),ev,detail:detail||'',ver:APP_VERSION,page:typeof activeView==='string'?activeView:''});
  lsSet(AUTH_LOG_KEY,log.slice(-AUTH_LOG_MAX));
}
/* Why a stored session can't be used any more ('' = still valid) */
function sessionProblem(user){
  const s=lsGet(SESSION_KEY);
  if(!s||!s.keep||s.uid!==user.uid)return'Enter your password to continue.';
  // Sessions from before SESSION_EPOCH existed (they have only .ver) count as the current epoch
  if(s.epoch!==undefined&&s.epoch!==SESSION_EPOCH)return'The app was updated — enter your password to continue.';
  if(Date.now()-(Number(s.at)||0)>SESSION_DAYS*864e5)return`For your security you're asked for your password every ${SESSION_DAYS} days.`;
  return'';
}
function withPersistence(){
  const box=document.getElementById('auth-remember');_keepSignedIn=!box||box.checked;
  const P=firebase.auth.Auth.Persistence;
  return auth.setPersistence(_keepSignedIn?P.LOCAL:P.NONE).catch(()=>{});
}
/* Sign-in screen: "Continue as <email>" for the last account, else the full form */
function renderAuthGate(){
  const last=lsGet(LAST_ACCT_KEY),cont=!!(last&&last.email);
  const email=document.getElementById('auth-email');
  if(cont)email.value=last.email;
  email.readOnly=cont;
  document.getElementById('auth-email-wrap').classList.toggle('readonly',cont);
  document.getElementById('auth-title').textContent=cont?'Welcome back':'Sign in';
  document.getElementById('auth-signup-btn').classList.toggle('hidden',cont);
  document.getElementById('auth-switch-btn').classList.toggle('hidden',!cont);
  const n=document.getElementById('auth-notice');n.textContent=_authNotice;n.classList.toggle('hidden',!_authNotice);
  document.getElementById('auth-err').style.display='none';
  const pass=document.getElementById('auth-pass');pass.value='';
  setTimeout(()=>(cont?pass:email).focus(),50);
}
/* "Sign in to a different account": this device forgets the last account */
function forgetAccount(){
  lsSet(LAST_ACCT_KEY,null);lsSet(SESSION_KEY,null);_authNotice='';
  document.getElementById('auth-email').value='';
  renderAuthGate();
}
let _signedInThisLoad=false,_leaving=false,_reloadOnSignIn=false;
async function leaveSession(forget){
  _leaving=true;authLog('sign-out',forget?'switch account':'menu');
  try{
    if(_saveTimer&&currentUid&&_cloudReady){clearTimeout(_saveTimer);_saveTimer=null;await pushToCloud();}
  }catch(e){}
  lsSet(SESSION_KEY,null);
  if(forget)lsSet(LAST_ACCT_KEY,null);
  try{await auth.signOut();}catch(e){}
  location.reload();
}
const doSignOut=()=>leaveSession(false);     // next launch: "Continue as <email>"
const doSwitchAccount=()=>leaveSession(true); // next launch: empty sign-in form
function stampSession(user){
  lsSet(SESSION_KEY,{uid:user.uid,email:user.email||'',at:Date.now(),epoch:SESSION_EPOCH,ver:APP_VERSION,keep:_keepSignedIn});
  lsSet(LAST_ACCT_KEY,{email:user.email||''});
}
function showAuthGate(){
  currentUid=null;
  renderAuthGate();
  document.getElementById('auth-gate').classList.remove('hidden');
  document.querySelector('.shell').style.display='none';
}
let _entered=false;
async function enterApp(user){
  if(_reloadOnSignIn===2)return; // already reloading
  if(_signedInThisLoad){stampSession(user);authLog('sign-in',user.email||'');}
  // This window was already running and lost its sign-in: start clean rather than booting twice
  if(_reloadOnSignIn){_reloadOnSignIn=2;location.reload();return;}
  if(_entered)return;
  _entered=true;
  currentUid=user.uid;
  const me=document.getElementById('acct-menu-email');if(me)me.textContent=user.email||'';
  document.getElementById('auth-gate').classList.add('hidden');
  document.querySelector('.shell').style.display='grid';
  const shell=document.querySelector('.shell');
  shell.classList.add('loading'); // skeleton shimmer until data has arrived
  await loadStateFromCloud();
  boot();
  endSkeleton(shell); // placeholders fade into the real figures
}
auth.onAuthStateChanged(async user=>{
  if(user&&!_signedInThisLoad){
    /* A stored session: use it only while it is still valid. If not, ask in this window only. */
    const why=sessionProblem(user);
    if(why){_authNotice=why;authLog('asked',why);showAuthGate();return;} // the shared session record is left for other windows
  }
  if(user){enterApp(user);return;}
  if(_leaving)return; // our own sign-out: the page is reloading
  if(_entered){
    // Signed out while in use: by another window's sign-out / account switch, or Firebase
    // rejecting the sign-in token. Say so instead of silently showing the sign-in screen.
    _authNotice='You were signed out (from another window, or your sign-in expired). Enter your password to continue.';
    authLog('signed-out','while in use');
    _reloadOnSignIn=true;_signedInThisLoad=false;
  }
  showAuthGate();
});

/* ── Date Wheel Picker ────────────────────────────────────── */
const MONTH_NAMES=['January','February','March','April','May','June','July','August','September','October','November','December'];
const WHEEL_ITEM_H=36;
const DAY_SHORT=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DAY_LONG=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const isoAddDays=(iso,n)=>{const d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return dateToStr(d);};
// Relative label for nearby dates ("Today", "Yesterday", "Tomorrow"), else ''
const relDayLabel=iso=>{const t=today();if(iso===t)return'Today';if(iso===isoAddDays(t,-1))return'Yesterday';if(iso===isoAddDays(t,1))return'Tomorrow';return'';};
// Compact field display with weekday, e.g. "Mon, 23 Nov" (year added when not the current year)
const fmtDMY=iso=>{
  if(!iso)return'Select date';
  const d=new Date(iso+'T00:00:00');
  const yr=d.getFullYear()!==new Date().getFullYear()?` '${String(d.getFullYear()).slice(-2)}`:'';
  return`${DAY_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0,3)}${yr}`;
};
function setDateVal(id,iso){
  const el=document.getElementById(id);if(el)el.value=iso||'';
  const disp=document.getElementById(id+'-disp');
  if(disp){
    disp.textContent=fmtDMY(iso);
    const rel=iso?relDayLabel(iso):'';
    const d=iso?new Date(iso+'T00:00:00'):null;
    const off=iso?marketClosedReason(iso):'';
    disp.parentElement.title=d?`${DAY_LONG[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}${rel?' · '+rel:''}${off?' · market closed':''}`:'';
  }
}
function daysInMonth(year,monthIdx){return new Date(year,monthIdx+1,0).getDate();}
function buildWheelCol(el,items,selIdx,classes){
  const spacer='<div class="wheel-spacer"></div>';
  el.innerHTML=spacer+items.map((label,i)=>`<div class="wheel-item${classes&&classes[i]?' '+classes[i]:''}${i===selIdx?' sel':''}">${label}</div>`).join('')+spacer;
  el._items=items;
  el._kbIdx=undefined;
  el.scrollTop=selIdx*WHEEL_ITEM_H;
  markSelected(el,selIdx);
}
function markSelected(el,idx){
  el.querySelectorAll('.wheel-item').forEach((c,i)=>c.classList.toggle('sel',i===idx));
  if(el._items)el.setAttribute('aria-valuetext',el._items[idx]);
}
/* Keyboard control for the wheel: Up/Down +-1, PageUp/PageDown +-5, Home/End, Left/Right between
   columns, Enter confirms. The wheels stay scrollable by mouse/touch exactly as before. */
function wheelMove(el,idx){
  if(!el._items)return;
  idx=Math.max(0,Math.min(el._items.length-1,idx));
  markSelected(el,idx);
  el._kbIdx=idx;el._kbT=Date.now();
  if(el.id==='wheel-month'||el.id==='wheel-year')setTimeout(syncDayWheel,0);
  el.scrollTo({top:idx*WHEEL_ITEM_H,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  if(el.id==='wheel-day')updateDwPreview();
  if(el.id==='mw-month'||el.id==='mw-year')updateMwPreview();
}
document.addEventListener('keydown',e=>{
  const el=e.target;
  if(el.classList&&el.classList.contains('date-trigger')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();el.click();return;}
  if(!el.classList||!el.classList.contains('wheel-col'))return;
  if(el.id==='mw-month'||el.id==='mw-year'){monthWheelKey(e,el);return;}
  const cols=['wheel-day','wheel-month','wheel-year'].map(id=>document.getElementById(id));
  const cur=wheelIndex(el);
  const step={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5}[e.key];
  if(step){e.preventDefault();wheelMove(el,cur+step);}
  else if(e.key==='Home'){e.preventDefault();wheelMove(el,0);}
  else if(e.key==='End'){e.preventDefault();wheelMove(el,el._items.length-1);}
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();
    const i=cols.indexOf(el)+(e.key==='ArrowRight'?1:-1);
    if(cols[i])cols[i].focus();
  }else if(e.key==='Enter'){e.preventDefault();confirmDatePicker();}
  else if(e.key==='t'||e.key==='T'){e.preventDefault();setWheelsTo(today());}
  else if(e.key==='['||e.key===']'){e.preventDefault();shiftWeek(e.key===']'?1:-1);}
});
// Make every date field a real keyboard-reachable button
document.querySelectorAll('.date-trigger').forEach(t=>{
  t.setAttribute('tabindex','0');t.setAttribute('role','button');
  const lbl=t.previousElementSibling;
  t.setAttribute('aria-label',(lbl&&lbl.classList.contains('slabel')?lbl.textContent.trim():'Date')+' – choose date');
});
function wheelIndex(el){
  // Right after a keyboard move the smooth scroll is still animating, so trust the target index
  if(el._kbIdx!==undefined&&Date.now()-el._kbT<700)return el._kbIdx;
  return Math.max(0,Math.min(el._items.length-1,Math.round(el.scrollTop/WHEEL_ITEM_H)));
}
function onWheelScroll(el){
  clearTimeout(el._st);
  el._st=setTimeout(()=>{
    const idx=wheelIndex(el);
    markSelected(el,idx);
    if(el.id==='wheel-month'||el.id==='wheel-year')syncDayWheel();
    else updateDwPreview();
  },120);
}
// Day wheel items carry their weekday ("23 Mon"); the value is always index+1
function buildDayWheel(year,monthIdx,day){
  const dc=daysInMonth(year,monthIdx);
  const items=Array.from({length:dc},(_,i)=>`${pad(i+1)} ${DAY_SHORT[new Date(year,monthIdx,i+1).getDay()]}`);
  // Days the stock market is shut (weekends + NSE holidays) are tinted
  const cls=Array.from({length:dc},(_,i)=>marketClosedReason(`${year}-${pad(monthIdx+1)}-${pad(i+1)}`)?'mkt-off':'');
  buildWheelCol(document.getElementById('wheel-day'),items,Math.min(day,dc)-1,cls);
}
function syncDayWheel(){
  const dEl=document.getElementById('wheel-day'),mEl=document.getElementById('wheel-month'),yEl=document.getElementById('wheel-year');
  const monthIdx=wheelIndex(mEl),year=Number(yEl._items[wheelIndex(yEl)]);
  const curDay=wheelIndex(dEl)+1;
  // Rebuild whenever month/year moves: day count and weekday labels both change
  if(dEl._y!==year||dEl._m!==monthIdx){buildDayWheel(year,monthIdx,curDay);dEl._y=year;dEl._m=monthIdx;}
  updateDwPreview();
}
function getWheelISO(){
  const dEl=document.getElementById('wheel-day'),mEl=document.getElementById('wheel-month'),yEl=document.getElementById('wheel-year');
  if(!dEl._items||!mEl._items||!yEl._items)return null;
  const year=Number(yEl._items[wheelIndex(yEl)]),monthIdx=wheelIndex(mEl);
  const day=Math.min(wheelIndex(dEl)+1,daysInMonth(year,monthIdx));
  return`${year}-${pad(monthIdx+1)}-${pad(day)}`;
}
// Big "Monday, 23 November 2026 · Today" header + highlight the matching quick-pick chip
function updateDwPreview(){
  const iso=getWheelISO();if(!iso)return;
  const d=new Date(iso+'T00:00:00'),rel=relDayLabel(iso);
  const p=document.getElementById('dw-preview');
  // Keep the Mon–Sun strip on the selected date's week: jump only when the date falls outside it
  if(!_dwEnd||iso>_dwEnd||iso<isoAddDays(_dwEnd,-6)){_dwEnd=sundayOf(iso);renderDwQuick();}
  // Header describes the week shown, e.g. "17th Monday to 23rd Sunday", with the picked day below
  const s=new Date(isoAddDays(_dwEnd,-6)+'T00:00:00'),e=new Date(_dwEnd+'T00:00:00');
  const nth=x=>`${x.getDate()}${ordSuffix(x.getDate())}`;
  const mon=x=>MONTH_NAMES[x.getMonth()];
  const span=s.getMonth()===e.getMonth()?`${mon(e)} ${e.getFullYear()}`
    :s.getFullYear()===e.getFullYear()?`${mon(s).slice(0,3)} – ${mon(e).slice(0,3)} ${e.getFullYear()}`
    :`${mon(s).slice(0,3)} ${s.getFullYear()} – ${mon(e).slice(0,3)} ${e.getFullYear()}`;
  const off=marketClosedReason(iso),wkday=d.getDay()===0||d.getDay()===6;
  const sipHint=_dateTargetId==='inv-hold-date'?` — SIP buys on ${fmtDMY(nextMarketDay(iso))}`:'';
  const offNote=off?`<div class="dw-mkt">Market closed${wkday?'':' · '+esc(off)}${sipHint}</div>`:'';
  if(p)p.innerHTML=`<div class="dw-dow">${nth(s)} Mon to ${nth(e)} Sun</div><div class="dw-full">${span} · <b>${DAY_SHORT[d.getDay()]} ${d.getDate()}</b>${rel?` <span class="dw-rel">${rel}</span>`:''}</div>${offNote}`;
  document.querySelectorAll('#dw-quick .dw-q').forEach(b=>b.classList.toggle('sel',b.dataset.iso===iso));
}
// Sunday that ends the Monday-first week containing iso
const sundayOf=iso=>{const wd=new Date(iso+'T00:00:00').getDay();return isoAddDays(iso,(7-wd)%7);};
// Quick picks: a Monday–Sunday strip ending on _dwEnd; one tap selects and closes
let _dwEnd=null;
function renderDwQuick(){
  const wrap=document.getElementById('dw-quick');if(!wrap||!_dwEnd)return;
  const t=today(),y=isoAddDays(t,-1);
  wrap.innerHTML=Array.from({length:7},(_,i)=>{
    const iso=isoAddDays(_dwEnd,i-6),d=new Date(iso+'T00:00:00');
    const top=iso===t?'Today':iso===y?'Yest':DAY_SHORT[d.getDay()];
    // Show the month on the first chip and wherever a new month starts, so a shifted week is easy to read
    const mon=(i===0||d.getDate()===1)?`<i>${MONTH_NAMES[d.getMonth()].slice(0,3)}</i>`:'<i>&nbsp;</i>';
    const off=marketClosedReason(iso),hol=off&&off!=='Saturday'&&off!=='Sunday';
    const tip=off?` · market closed${hol?' ('+esc(off)+')':''}`:'';
    return`<button type="button" class="dw-q${off?' mkt-off':''}${hol?' mkt-hol':''}" data-iso="${iso}" onclick="pickQuickDate('${iso}')" title="${DAY_LONG[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}${tip}" aria-label="${DAY_LONG[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}${tip}">${mon}<span>${top}</span><b>${d.getDate()}</b></button>`;
  }).join('');
}
// ‹ › buttons: slide the whole strip (and the selected date) by one week
function shiftWeek(n){
  const iso=getWheelISO();if(!iso)return;
  _dwEnd=isoAddDays(_dwEnd||today(),7*n);renderDwQuick();
  setWheelsTo(isoAddDays(iso,7*n));
}
function pickQuickDate(iso){applyPickedDate(iso);}
let _dateTargetId=null;
function setWheelsTo(iso){
  const base=new Date(iso+'T00:00:00');
  const year=base.getFullYear(),monthIdx=base.getMonth(),day=base.getDate();
  const yEl=document.getElementById('wheel-year'),dEl=document.getElementById('wheel-day');
  let years=yEl._items;
  if(!years||!years.includes(String(year))){years=[];for(let y=year-7;y<=year+3;y++)years.push(String(y));}
  buildDayWheel(year,monthIdx,day);dEl._y=year;dEl._m=monthIdx;
  buildWheelCol(document.getElementById('wheel-month'),MONTH_NAMES,monthIdx);
  buildWheelCol(yEl,years,years.indexOf(String(year)));
  updateDwPreview();
}
function openDatePicker(targetId){
  _dateTargetId=targetId;
  const cur=document.getElementById(targetId).value;
  openModal('modal-datewheel');
  _dwEnd=sundayOf(cur||today());renderDwQuick(); // the Mon–Sun week of the shown date
  requestAnimationFrame(()=>{
    document.getElementById('wheel-year')._items=null; // fresh year range around the shown date
    setWheelsTo(cur||today());
    document.getElementById('wheel-day').focus();
  });
}
function applyPickedDate(iso){
  if(_dateTargetId){
    setDateVal(_dateTargetId,iso);
    if(_dateTargetId==='rng-from'||_dateTargetId==='rng-to')applyCustomRange();
    if(_dateTargetId==='txn-filter-from'||_dateTargetId==='txn-filter-to')applyTxnFilter();
    if(_dateTargetId==='inv-hold-date')updateHoldUnitsPreview(); // an ongoing SIP's "due now" depends on it
  }
  closeModal('modal-datewheel');
}
function confirmDatePicker(){
  syncDayWheel(); // e.g. month changed to Feb just before confirming: clamp the day first
  const iso=getWheelISO();if(iso)applyPickedDate(iso);
}

/* ── Month + year wheel ───────────────────────────────────────
   The date picker's wheels without the day, for fields that hold a month ('YYYY-MM'), such as
   when EPF contributions started. A field is a .date-trigger showing <id>-disp, followed by a
   hidden <input id> whose onchange runs when a month is picked. */
const fmtMonthYear=ym=>{if(!ym)return'Select month';const[y,m]=ym.split('-').map(Number);return`${MONTH_NAMES[m-1].slice(0,3)} ${y}`;};
function setMonthVal(id,ym){
  const el=document.getElementById(id);if(el)el.value=ym||'';
  const d=document.getElementById(id+'-disp');if(d)d.textContent=fmtMonthYear(ym);
}
let _monthTargetId=null;
function setMonthWheelsTo(ym){
  const[y,m]=ym.split('-').map(Number),now=new Date().getFullYear(),years=[];
  for(let yy=Math.min(y,now)-30;yy<=Math.max(y,now)+15;yy++)years.push(String(yy));
  buildWheelCol(document.getElementById('mw-month'),MONTH_NAMES,m-1);
  buildWheelCol(document.getElementById('mw-year'),years,years.indexOf(String(y)));
  updateMwPreview();
}
function getMonthWheelVal(){
  const mEl=document.getElementById('mw-month'),yEl=document.getElementById('mw-year');
  if(!mEl._items||!yEl._items)return null;
  return`${yEl._items[wheelIndex(yEl)]}-${pad(wheelIndex(mEl)+1)}`;
}
function updateMwPreview(){
  const v=getMonthWheelVal(),p=document.getElementById('mw-preview');if(!v||!p)return;
  const[y,m]=v.split('-').map(Number),cur=today().slice(0,7);
  const rel=v===cur?'This month':v===dateToStr(new Date(new Date().getFullYear(),new Date().getMonth()-1,1)).slice(0,7)?'Last month':'';
  p.innerHTML=`<div class="dw-full"><b>${MONTH_NAMES[m-1]} ${y}</b>${rel?` <span class="dw-rel">${rel}</span>`:''}</div>`;
}
function onMonthWheelScroll(el){
  clearTimeout(el._st);
  el._st=setTimeout(()=>{markSelected(el,wheelIndex(el));updateMwPreview();},120);
}
function openMonthPicker(targetId){
  _monthTargetId=targetId;
  const cur=document.getElementById(targetId).value||today().slice(0,7);
  openModal('modal-monthwheel');
  requestAnimationFrame(()=>setMonthWheelsTo(cur));
  setTimeout(()=>document.getElementById('mw-month').focus(),60); // after openModal focuses its first button
}
function confirmMonthPicker(){
  const v=getMonthWheelVal();
  if(v&&_monthTargetId){
    setMonthVal(_monthTargetId,v);
    const el=document.getElementById(_monthTargetId);
    clearFieldError(el);
    el.dispatchEvent(new Event('change'));
  }
  closeModal('modal-monthwheel');
}
/* Keys on the month wheels: Up/Down, PageUp/PageDown (a year on the month wheel), Home/End,
   Left/Right between the two, T for this month, Enter to confirm */
function monthWheelKey(e,el){
  const cols=['mw-month','mw-year'].map(id=>document.getElementById(id)),cur=wheelIndex(el);
  const step={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5}[e.key];
  if(step){
    e.preventDefault();
    if(el.id==='mw-month'&&(e.key==='PageUp'||e.key==='PageDown')){ // a whole year
      const y=cols[1];wheelMove(y,wheelIndex(y)+(e.key==='PageDown'?1:-1));return;
    }
    // Past December / before January rolls the year
    if(el.id==='mw-month'&&(cur+step>11||cur+step<0)){
      const y=cols[1];wheelMove(y,wheelIndex(y)+(cur+step>11?1:-1));wheelMove(el,cur+step>11?0:11);return;
    }
    wheelMove(el,cur+step);
  }
  else if(e.key==='Home'){e.preventDefault();wheelMove(el,0);}
  else if(e.key==='End'){e.preventDefault();wheelMove(el,el._items.length-1);}
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();cols[e.key==='ArrowRight'?1:0].focus();}
  else if(e.key==='Enter'){e.preventDefault();confirmMonthPicker();}
  else if(e.key==='t'||e.key==='T'){e.preventDefault();setMonthWheelsTo(today().slice(0,7));}
}

/* ── Delete Confirmation ──────────────────────────────────── */
function confirmDelete(id){
  const t=state.transactions.find(x=>x.id===id);
  if(!t)return;
  if((t.type==='invest'&&!isOrphanInvest(t))||t.type==='divest'){toast('Manage this from the Investments tab');return;}
  _pendingDeleteId=id;
  let desc='';
  if(t.type==='expense')desc=`${t.category} — ${fmt(t.amount)} on ${fmtDate(t.date)}`;
  else if(t.type==='income')desc=`${t.category} income — ${fmt(t.amount)} on ${fmtDate(t.date)}`;
  else if(t.type==='invest')desc=`${t.name||'Investment'} — ${fmt(t.amount)} on ${fmtDate(t.date)} (its holding no longer exists)`;
  else if(t.type==='epf')desc=`EPF ${t.kind==='interest'?'interest':'contribution'} of ${fmt(t.amount)} on ${fmtDate(t.date)}`;
  else if(t.type==='epfw')desc=`EPF withdrawal of ${fmt(t.amount)} on ${fmtDate(t.date)}`;
  else desc=`Transfer of ${fmt(t.amount)} on ${fmtDate(t.date)}`;
  prepConfirm('Delete transaction?','Delete');
  document.getElementById('confirm-body').textContent=`Delete "${desc}"? You can undo this right after.`;
  document.getElementById('confirm-ok-btn').onclick=()=>{
    if(_pendingDeleteId){
      const removed=state.transactions.find(x=>x.id===_pendingDeleteId);
      state.transactions=state.transactions.filter(x=>x.id!==_pendingDeleteId);
      _pendingDeleteId=null;
      let tenureBumped=false;
      const loan=removed&&removed.loanId?state.loans.find(l=>l.id===removed.loanId):null;
      if(loan){ // an EMI entry reduced the loan when logged, so give that back
        loan.outstanding=(Number(loan.outstanding)||0)+(Number(removed.amount)||0);
        if(loan.tenureMonths>0){loan.tenureMonths+=1;tenureBumped=true;}
      }
      saveState();rebuildAll();
      if(removed)showUndoToast('Transaction deleted',()=>{
        state.transactions.push(removed);
        if(loan){loan.outstanding=Math.max(0,(Number(loan.outstanding)||0)-(Number(removed.amount)||0));if(tenureBumped)loan.tenureMonths=Math.max(0,loan.tenureMonths-1);}
        saveState();rebuildAll();
        toast('Restored');
      });
    }
    closeModal('modal-confirm');
  };
  openModal('modal-confirm');
}

