/* ── Motion & feedback ────────────────────────────────────────
   Small interactions shared by the whole app. Anyone who asks their device for less motion gets them
   without the movement (the prefers-reduced-motion rule in styles.css cuts every transition short).
   - Gliding highlight: the selected option in a switch (.tg, .nav-tabs, .tt, .an-tabs) slides to the
     new option instead of jumping.
   - Button to progress: btnProgress / btnProgressEnd fill a button as work completes; btnDone shows ✓.
   - Hold to confirm: holdToConfirm for steps that can't be undone.
   - Dialogs grow out of the button that opened them (originFor, used by openModal).
   - Skeleton hand-off: endSkeleton fades the loading placeholders into the real figures. */

/* ── Gliding highlight ── */
const GLIDE_SEL='.tg,.nav-tabs,.tt,.an-tabs';
const _glideLast=new Map(); // switch key → {box, t}: a switch rebuilt right after a click still glides from where it was
let _glideRaf=0;
const glideKey=g=>g.id||g.getAttribute('aria-label')||null;
const glideActive=g=>[...g.children].find(b=>b.tagName==='BUTTON'&&(b.classList.contains('active')||/\ba[eit]\b/.test(b.className)));
function glideUpdate(g){
  const a=glideActive(g);
  let el=g.querySelector(':scope>.glide');
  if(!a||!a.offsetWidth){if(el)el.style.opacity='0';g._glideShown=false;return;}
  const ul=g.classList.contains('an-tabs');
  const box=ul?{x:a.offsetLeft+10,y:a.offsetTop+a.offsetHeight-2,w:a.offsetWidth-20,h:2}:{x:a.offsetLeft,y:a.offsetTop,w:a.offsetWidth,h:a.offsetHeight};
  const tone=(a.className.match(/\ba[eit]\b/)||[''])[0];
  const sig=`${box.x},${box.y},${box.w},${box.h},${tone}`;
  const key=glideKey(g),now=performance.now();
  const put=b=>{el.style.transform=`translate(${b.x}px,${b.y}px)`;el.style.width=b.w+'px';el.style.height=b.h+'px';};
  const snap=b=>{el.classList.add('glide-still');put(b);void el.offsetWidth;el.classList.remove('glide-still');};
  if(!el){
    el=document.createElement('span');el.className='glide';el.setAttribute('aria-hidden','true');
    g.prepend(el);g.classList.add('glide-on');
    const last=key&&_glideLast.get(key),recent=last&&now-last.t<1500;
    snap(recent?last.box:box);el.className=`glide ${tone}`.trim();el.style.opacity='1';
    g._glideShown=true;g._glideSig=recent?'':sig;
  }
  if(g._glideSig===sig&&g._glideShown)return;
  if(!g._glideShown)snap(box);else put(box); // coming back into view: no slide from a stale place
  el.className=`glide ${tone}`.trim();el.style.opacity='1';
  g._glideSig=sig;g._glideShown=true;
  if(key)_glideLast.set(key,{box,t:now});
}
const _glideRO=typeof ResizeObserver==='function'?new ResizeObserver(()=>glideSoon()):null;
function glideAll(){
  _glideRaf=0;
  document.querySelectorAll(GLIDE_SEL).forEach(g=>{
    if(!g._glideWatched&&_glideRO){_glideRO.observe(g);g._glideWatched=true;}
    glideUpdate(g);
  });
}
function glideSoon(){if(!_glideRaf)_glideRaf=requestAnimationFrame(glideAll);}
new MutationObserver(glideSoon).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
window.addEventListener('resize',glideSoon);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(glideSoon);
glideSoon();

/* ── Button to progress ── */
/* Fill a button left → right as work completes (frac 0..1), optionally with a new label */
function btnProgress(btn,frac,label){
  if(!btn)return;
  if(btn.dataset.label===undefined)btn.dataset.label=btn.innerHTML;
  btn.classList.add('btn-prog');
  btn.style.setProperty('--prog',String(Math.max(0,Math.min(1,frac))));
  if(label!==undefined)btn.textContent=label;
}
function btnProgressEnd(btn){
  if(!btn)return;
  btn.classList.remove('btn-prog');btn.style.removeProperty('--prog');
  if(btn.dataset.label!==undefined){btn.innerHTML=btn.dataset.label;delete btn.dataset.label;}
}
/* A short ✓ on the button after it did its job, then back to its label */
const BTN_TICK='<svg class="btn-tick" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>';
function btnDone(btn,label='Added'){
  if(!btn)return;
  if(btn.dataset.label===undefined)btn.dataset.label=btn.innerHTML;
  btn.classList.remove('btn-prog');btn.classList.add('btn-done');
  btn.innerHTML=`${BTN_TICK}<span>${esc(label)}</span>`;
  clearTimeout(btn._doneT);
  btn._doneT=setTimeout(()=>{btn.classList.remove('btn-done');if(btn.dataset.label!==undefined){btn.innerHTML=btn.dataset.label;delete btn.dataset.label;}},1100);
}

/* ── Hold to confirm ──
   Press and hold (mouse, touch, or Enter / Space) until the fill reaches the end; letting go early
   cancels. A plain click only nudges the button, so nothing irreversible happens by accident. */
function holdToConfirm(btn,fn,ms=1100){
  if(!btn)return;
  holdRelease(btn);
  let t=null,t0=0;
  btn.classList.add('hold');btn.style.setProperty('--hold-ms',ms+'ms');
  const isKey=e=>e.key==='Enter'||e.key===' ';
  const start=e=>{
    if(e.type==='keydown'){if(!isKey(e))return;e.preventDefault();if(e.repeat||t)return;}
    else if(e.button>0)return;
    if(t)return;
    t0=performance.now();btn.classList.remove('nudge');btn.classList.add('holding');
    t=setTimeout(()=>{t=null;btn.classList.remove('holding');btn.classList.add('held');setTimeout(()=>btn.classList.remove('held'),500);fn();},ms);
  };
  const stop=e=>{
    if(e&&e.type==='keyup'&&!isKey(e))return;
    if(!t)return;
    clearTimeout(t);t=null;btn.classList.remove('holding');
    if(performance.now()-t0<300){void btn.offsetWidth;btn.classList.add('nudge');}
  };
  const block=e=>{e.preventDefault();e.stopImmediatePropagation();}; // a click alone never confirms
  const on=[['pointerdown',start],['pointerup',stop],['pointerleave',stop],['pointercancel',stop],['keydown',start],['keyup',stop],['blur',stop],['click',block,true],['contextmenu',e=>e.preventDefault()]];
  on.forEach(([ev,f,cap])=>btn.addEventListener(ev,f,!!cap));
  btn._holdOff=()=>{clearTimeout(t);t=null;on.forEach(([ev,f,cap])=>btn.removeEventListener(ev,f,!!cap));btn.classList.remove('hold','holding','held','nudge');delete btn._holdOff;};
}
function holdRelease(btn){if(btn&&btn._holdOff)btn._holdOff();}

/* ── Dialogs grow out of the button that opened them ── */
function originFor(mo,trigger){
  const box=mo.querySelector('.mb,.confirm-box');if(!box)return;
  box.classList.remove('from-origin');box.style.transformOrigin='';
  if(!trigger||trigger===document.body||!trigger.getBoundingClientRect||!document.contains(trigger))return;
  const r=trigger.getBoundingClientRect();if(!r.width&&!r.height)return;
  // offsetLeft / offsetTop: the dialog's place without the opening animation's transform
  box.style.transformOrigin=`${Math.round(r.left+r.width/2-box.offsetLeft)}px ${Math.round(r.top+r.height/2-box.offsetTop)}px`;
  box.classList.add('from-origin');
}

/* ── Skeleton hand-off: placeholders fade into the real figures ── */
function endSkeleton(el,cls='loading'){
  if(!el)return;
  el.classList.remove(cls);el.classList.add('skel-out');
  clearTimeout(el._skelT);el._skelT=setTimeout(()=>el.classList.remove('skel-out'),700);
}

/* ── Numbers that roll to their new value (liquid cash, net worth, invested, budget spent) ──
   key: a stable name per figure. Shown exactly, to the paisa (fmt), while rolling and at the end. The first
   value, and any change while loading, in a background tab or with reduce motion on, is set straight away.
   Ends on the exact figure even if frames pause. */
const _countLast=new Map();
const _reduceMotion=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
function countTo(el,key,v){
  if(!el)return;
  v=Number(v)||0;
  const prev=_countLast.get(key);_countLast.set(key,v);
  cancelAnimationFrame(el._countRaf);clearTimeout(el._countEnd);
  const done=()=>{cancelAnimationFrame(el._countRaf);el.textContent=fmt(v);el.classList.remove('counting','count-up','count-down');};
  if(prev===undefined||Math.abs(prev-v)<0.5||_reduceMotion()||document.hidden||document.querySelector('.shell.loading')){done();return;}
  const t0=performance.now(),dur=Math.min(900,420+Math.log10(Math.abs(v-prev)+1)*70);
  el.classList.remove('count-up','count-down');el.classList.add('counting',v>prev?'count-up':'count-down');
  const step=now=>{const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);el.textContent=fmt(Math.round((prev+(v-prev)*e)*100)/100);if(k<1)el._countRaf=requestAnimationFrame(step);else done();};
  el._countRaf=requestAnimationFrame(step);
  el._countEnd=setTimeout(done,dur+150);
}

/* ── New entries slide into the log with a short highlight ── */
function flashNewTxns(ids){
  (ids||[]).forEach(id=>{
    const row=document.querySelector(`#txn-list .txnrow[data-id="${CSS.escape(id)}"]`);if(!row)return;
    row.classList.remove('txn-new');void row.offsetWidth;row.classList.add('txn-new');
    setTimeout(()=>row.classList.remove('txn-new'),1900);
  });
}

/* ── A bar that is drawn again grows from its last size instead of appearing at the new one ──
   key: a stable name for the bar; works for width (fills) and left (markers). */
const _barLast=new Map();
function barFrom(el,key){
  if(!el)return;
  const to={w:el.style.width,l:el.style.left},from=_barLast.get(key);_barLast.set(key,to);
  if(!from||(from.w===to.w&&from.l===to.l))return;
  el.style.transition='none';el.style.width=from.w;el.style.left=from.l;void el.offsetWidth;
  el.style.transition='';el.style.width=to.w;el.style.left=to.l;
}

/* ── Fields the quick-add pop-up filled: a short highlight; what's still missing stays marked until touched ── */
function flashFields(els){
  (els||[]).forEach(el=>{if(!el)return;el.classList.remove('qa-filled');void el.offsetWidth;el.classList.add('qa-filled');setTimeout(()=>el.classList.remove('qa-filled'),1900);});
}
function needFields(els){
  (els||[]).forEach(el=>{if(!el)return;el.classList.add('qa-need');
    const off=()=>{el.classList.remove('qa-need');el.removeEventListener('click',off,true);el.removeEventListener('input',off,true);el.removeEventListener('change',off,true);};
    ['click','input','change'].forEach(ev=>el.addEventListener(ev,off,true));setTimeout(off,12000);});
}
