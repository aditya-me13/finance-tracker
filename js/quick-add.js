/* ── Quick add: the pop-up ─────────────────────────────────────
   A bottom sheet on phones, a dialog on laptops (from the + button, Q, ⌘K "Add…" or the entry card's
   button). Type or say an entry; the understanding lives in js/qe-engine.js. Something missing opens a
   short conversation: the app asks, you answer ("food", "yesterday", "my share 300"), each reply read
   with everything said so far. It keeps asking while replies fill things in (an entry needs 3 answers at
   most: amount, category, your share / amount, from, to); corrections ("make it yesterday") are always
   taken; after 2 replies in a row that it can't use, the rest is left to the form, so it never loops. "Fill the form" (Enter) closes the pop-up and fills the normal
   Expense / Income / Transfer form, highlighted, with Add focused: nothing is saved until you press Add.
   Closing the pop-up keeps the draft; Cancel drops it. */
let _qe=null,_qeT=null,_qeConv=null,_qeVoice=false,_qeSmartP=null;
const QE_STUCK_MAX=2;  // replies in a row that fill nothing in, then the form takes over
const QE_TURNS_MAX=10; // a safety stop, far past any real conversation
const qeEl=id=>document.getElementById(id);
const QE_SR=window.SpeechRecognition||window.webkitSpeechRecognition||null;
// the iPhone home-screen app: speech recognition there starts but never returns words (WebKit bug)
const qeIOSHome=()=>navigator.standalone===true||(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!!window.matchMedia&&matchMedia('(display-mode: standalone)').matches);
const qeMicOK=()=>!!QE_SR&&!qeIOSHome();
const qeTouch=()=>!!window.matchMedia&&matchMedia('(hover: none)').matches;

/* The line under the box: tips, voice status, the model's status and the one-time offer to get it */
function qeHint(msg,tone){
  const h=qeEl('qe-hint');if(!h)return;
  h.className='qe-hint'+(tone?' '+tone:'');
  if(msg){h.textContent=msg;return;}
  if(_qeConv){h.textContent=`Reply by typing${qeMicOK()?' or with the mic':''} · Enter on an empty box fills the form · Cancel starts over`;return;}
  const m=typeof _qm!=='undefined'?_qm:null;
  if(m&&m.state==='loading'){h.textContent=`Getting the category model ready on this device… ${m.pct||0}%`;return;}
  const tip=qeMicOK()?`Type it, or tap the mic and say it, e.g. "450 coffee from HDFC yesterday". Enter fills the form.`:qeTouch()?`Type it, or tap the mic on your keyboard and say it, e.g. "450 coffee from HDFC yesterday".`:`Type it and press Enter to fill the form, e.g. "450 coffee from HDFC yesterday" or "got salary 1,00,000".`;
  if(m&&!qmPref()&&qeEl('qe')&&qeEl('qe').dataset.touched){
    h.innerHTML=`${esc(tip)} <span class="qe-offer">Smarter categories? A free ${QM_MB} MB model can run on this device (downloaded once, works offline, nothing leaves it). <button type="button" class="btn-link" onclick="qmSetPref('on')">Get it</button><button type="button" class="btn-link" onclick="qmSetPref('off')">Not now</button></span>`;return;}
  if(m&&m.state==='error'&&qmPref()==='on'){h.textContent=`${tip} (The category model couldn't load, maybe offline: the rules still work.)`;return;}
  h.textContent=tip;
}
function qeModelStatus(m){
  const ico=document.querySelector('.qe-ico');
  if(ico){ico.classList.toggle('smart',m.state==='ready');ico.setAttribute('title',m.state==='ready'?'Smart categories on: an on-device model reads your descriptions':'Quick entry');}
  if(!_qeConv&&!(_qe&&!qeEl('qe-prev').classList.contains('hidden')))qeHint();
  if(m.state==='ready'&&_qe&&!_qe.category)qeSmartRun(_qe);
}

function qeSmartRun(p){
  const pr=_qeSmartP=qeSmart(p).then(q=>{if(_qe===q&&_qeSmartP===pr){const f=document.activeElement;if(!(f&&qeEl('qe-prev').contains(f)))qeRender();}return q;});
  return pr;
}
const qeSmartWait=p=>Promise.race([qeSmartRun(p),new Promise(r=>setTimeout(()=>r(p),1500))]);

/* Open the pop-up; with text (from the command palette) it starts on that sentence */
function qaOpen(text){
  const m=qeEl('modal-qa');if(!m)return;
  if(typeof text==='string'&&text.trim())qeReset();
  if(m.classList.contains('hidden'))openModal('modal-qa');
  qaKeyboard(true);
  const inp=qeEl('qe-input');
  if(typeof text==='string'&&text.trim()){inp.value=text.trim();qeRead();}
  setTimeout(()=>{const b=qeEl('qe-fill');if(typeof text==='string'&&text.trim()&&b&&!b.disabled)b.focus({preventScroll:true});else inp.focus({preventScroll:true});},40);
}
/* Close it; the draft stays for next time unless `drop` */
function qaClose(drop){
  if(_qeRec){try{_qeRec.stop();}catch(e){}}
  const m=qeEl('modal-qa');if(m&&!m.classList.contains('hidden'))closeModal('modal-qa');
  qaKeyboard(false);
  if(drop)qeReset();
}
/* "Fill the form": the normal form gets every field, highlighted; Add is focused for you to press */
function qaFill(){
  const p=_qe;if(!p)return;
  const miss=qeMissingNow(p),type=p.type;
  qeApply(p,false);
  qaClose(true);
  switchView('dashboard');
  const id=s=>document.getElementById(s),wrap=el=>el&&(el.closest('.fw')||el.closest('.date-trigger')||el);
  const dateBox=pre=>id(`${pre}-date-disp`)&&id(`${pre}-date-disp`).closest('.date-trigger');
  let filled=[],need=[];
  if(type==='expense'){
    filled=[wrap(id('e-amt')),dateBox('e'),document.querySelector('#e-chips .chip.selected'),id('e-desc')&&id('e-desc').value?wrap(id('e-desc')):null];
    if(!(p.split&&p.split.mode==='owed'))filled.push(id('e-actype'),id('e-inst'));
    if(p.split)filled.push(wrap(id('e-my-share')));
    if(miss.includes('category'))need.push(id('e-chips'));
    if(miss.includes('amount'))need.push(wrap(id('e-amt')));
    if(miss.includes('share'))need.push(wrap(id('e-my-share')));
    if(p.spread>1)filled.push(id('e-spread'));if(miss.includes('spread')){need.push(id('e-spread'));if(id('e-more'))id('e-more').open=true;}
  }else if(type==='income'){
    filled=[wrap(id('i-amt')),dateBox('i'),document.querySelector('#i-chips .chip.selected'),id('i-actype'),id('i-inst'),id('i-desc')&&id('i-desc').value?wrap(id('i-desc')):null];
    if(miss.includes('category'))need.push(id('i-chips'));
    if(miss.includes('amount'))need.push(wrap(id('i-amt')));
    if(p.spread>1)filled.push(id('i-spread'));if(miss.includes('spread')){need.push(id('i-spread'));if(id('i-more'))id('i-more').open=true;}
  }else{
    filled=[wrap(id('t-amt')),dateBox('t'),id('t-from'),id('t-to'),id('t-note')&&id('t-note').value?wrap(id('t-note')):null];
    if(miss.includes('amount'))need.push(wrap(id('t-amt')));
    if(miss.includes('from'))need.push(id('t-from'));if(miss.includes('to'))need.push(id('t-to'));
  }
  filled=filled.filter(el=>el&&!need.includes(el));
  const form=id('form-'+type);if(form)form.scrollIntoView({block:'center',behavior:'smooth'});
  flashFields(filled);needFields(need);
  // what you'd do next: press Add, or fill in what's still missing
  const first={amount:{expense:'e-amt',income:'i-amt',transfer:'t-amt'}[type],share:'e-my-share',spread:type==='income'?'i-spread':'e-spread',from:'t-from',to:'t-to'}[miss[0]];
  const target=first?id(first):form&&form.querySelector('.ef-submit');
  setTimeout(()=>{if(target)target.focus({preventScroll:true});},qeTouch()?320:60);
  toast(miss.length?`Filled in: still needs ${miss.map(k=>QE_MISSING_TXT[k]).join(' and ')}`:'Filled in: check it and press Add');
}
/* Phones: keep the sheet above the on-screen keyboard */
function qaKeyboard(on){
  const vv=window.visualViewport,box=qeEl('qa-box');if(!vv||!box)return;
  if(!qaKeyboard._f)qaKeyboard._f=()=>{const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);box.style.setProperty('--kb',kb+'px');};
  if(on){vv.addEventListener('resize',qaKeyboard._f);vv.addEventListener('scroll',qaKeyboard._f);qaKeyboard._f();}
  else{vv.removeEventListener('resize',qaKeyboard._f);vv.removeEventListener('scroll',qaKeyboard._f);box.style.removeProperty('--kb');}
}
function qeRead(){
  const v=qeEl('qe-input').value.trim();
  if(!v){qeReset();return;}
  _qe=qeParse(v);qeRender();qeSmartRun(_qe);
}
function qeReset(){
  _qe=null;_qeConv=null;_qeVoice=false;
  const p=qeEl('qe-prev'),c=qeEl('qe-chat'),i=qeEl('qe-input');
  if(p){p.classList.add('hidden');p.innerHTML='';}
  if(c){c.classList.add('hidden');c.innerHTML='';}
  if(i){i.value='';i.placeholder='Type or say an entry: 450 coffee hdfc yesterday';}
  qeHint();
}
/* The question for what's missing, with taps worked out from what was said. "again" = the same thing was
   asked last time and the reply didn't settle it: say so plainly instead of repeating the question. */
function qeQuestion(p,miss,again){
  const k=miss[0],cv=_qeConv,said=cv?cv.log.filter(m=>m.who==='you').map(m=>m.text).join(' ').toLowerCase():'';
  if(k==='amount')return{q:again?'I still need the amount: just the number is fine.':'How much was it?',opts:[]};
  if(k==='category'){
    const cats=activeCats(p.type).filter(c=>c!=='Settlement'&&!(p.type==='expense'&&c==='Loan EMI'));
    const sug=(p.suggest||[]).filter(c=>cats.includes(c));
    const opts=(sug.length?sug:cats).slice(0,sug.length?3:6);
    return{q:again?'Which category should it go under? Tap one, or say its name.':p.desc?`What was "${p.desc}" for?`:'What was it for?',opts};
  }
  if(k==='share'){
    const amt=p.amount||0,plural=/\b(friends|people|roommates|flatmates|colleagues|guys|others)\b/.test(said);
    const ns=plural?[3,4,5]:[2,3,4];
    const opts=amt?ns.map(n=>({label:`${n===2?'Half':n+' ways'} · ${fmt(qeR2(amt/n))}`,reply:n===2?'half':`${n} ways`})):[];
    const of=amt?` of ${fmt(amt)}`:'';
    return{q:again?`I still need your share${of}: tap one, or say an amount.`:p.split&&p.split.mode==='owed'?`${p.split.payer||'They'} paid: what's your share${of}?`:`How much of the ${amt?fmt(amt):'bill'} is yours?`,opts};
  }
  if(k==='spread'){
    const amt=p.amount||0,opts=QE_SPREAD_OK.map(n=>({label:`${n} months${amt?` · ${fmt(qeR2(amt/n))} a month`:''}`,reply:`${n} months`}));
    const odd=p.spreadSaid>1&&!QE_SPREAD_OK.includes(p.spreadSaid);
    return{q:again?'Pick how many months: tap one, or say "6 months".':odd?`The form spreads over 2, 3, 4, 6 or 12 months, not ${p.spreadSaid}: which one?`:`Spread the ${amt?fmt(amt):p.type==='income'?'income':'cost'} over how many months?`,opts};
  }
  const names=[...state.banks.map(b=>b.name),'Cash',...state.cards.map(c=>c.name)].slice(0,6);
  if(k==='from')return{q:again?'Which account did the money leave? Tap one.':'Which account did it come from?',opts:names};
  if(k==='to')return{q:again?'Which account did it go into? Tap one.':'Which account did it go to?',opts:names};
  return{q:'',opts:[]};
}
function qeRenderChat(){
  const c=qeEl('qe-chat');if(!c)return;
  if(!_qeConv){c.classList.add('hidden');c.innerHTML='';return;}
  c.innerHTML=_qeConv.log.map(m=>`<div class="qe-msg qe-${m.who}">${m.who==='app'?'<span class="qe-bot" aria-hidden="true">✦</span>':''}<span>${esc(m.text)}</span>${m.opts&&m.opts.length?`<span class="qe-opts">${m.opts.map(o=>{const l=typeof o==='string'?o:o.label,r=typeof o==='string'?o:o.reply;return`<button type="button" class="qe-opt" data-reply="${esc(r)}">${esc(l)}</button>`;}).join('')}</span>`:''}</div>`).join('');
  c.classList.remove('hidden');
  c.scrollTop=c.scrollHeight;
  const body=c.closest('.qa-body');if(body)requestAnimationFrame(()=>{body.scrollTop=body.scrollHeight;}); // newest message in view
}
/* Start the conversation, or ask the next thing. Stops asking (the preview and the form take over) after
   2 replies in a row that filled nothing in; a reply that fills something in starts the count again. */
const qeHandedOver=cv=>!!cv&&(cv.stuck>=QE_STUCK_MAX||cv.turns>=QE_TURNS_MAX);
function qeAsk(noted){
  const p=_qe,cv=_qeConv,inp=qeEl('qe-input');if(!p||!cv)return;
  const miss=qeMissingNow(p),pre=noted&&noted.length?`Noted: ${noted.join(', ')}. `:'';
  cv.log.forEach(m=>{if(m.who==='app')m.opts=null;}); // old taps go once a new question is asked
  if(!miss.length){
    const missed=cv.turns>0&&cv.stuck>0; // a change it couldn't read
    cv.log.push({who:'app',text:missed?`I didn't catch a change there. Say it another way ("yesterday", "from Amex", "make it 500"), or press Enter to fill the form.`:`${pre}Got it: ${qeSummary(p)}. Press Enter to fill the form, or tell me a change.`});
    cv.ask=[];
    inp.placeholder='Enter fills the form, or a change: "yesterday", "from amex"…';
  }else if(qeHandedOver(cv)){
    cv.log.push({who:'app',text:`${pre}${cv.stuck>=QE_STUCK_MAX?"I couldn't get that. ":''}Still needs ${miss.map(k=>QE_MISSING_TXT[k]).join(' and ')}: pick it below, or press Enter and finish it in the form.`});
    inp.placeholder='Enter fills the form';
  }else{
    const again=cv.ask&&cv.ask[0]===miss[0]&&cv.turns>0;
    const{q,opts}=qeQuestion(p,miss,again);cv.ask=miss;
    // the first question also says what was understood, so a wrong guess shows up straight away
    const sofar=!cv.turns?`${qeSummary(p).replace(/ · \?/g,'')}. `:'';
    cv.log.push({who:'app',text:`${pre}${sofar}${q}`,opts});
    inp.placeholder='Your reply…';
  }
  qeRenderChat();qeRender();qeHint();
  if(miss.length&&qeHandedOver(cv)){qeFocusMissing();return;}
  if(cv.voice&&miss.length&&qeMicOK())setTimeout(()=>{if(_qeConv===cv&&!_qeRec)qeMic(true);},450); // keep listening for the answer
  else if(!miss.length&&cv.voice){const b=qeEl('qe-fill');if(b)b.focus({preventScroll:true});}
}
function qeStartConv(text,fromVoice){
  _qeConv={turns:0,stuck:0,log:[{who:'you',text}],ask:[],voice:!!fromVoice};
  qeEl('qe-input').value='';
  qeAsk();
}
async function qeReply(text,fromVoice){
  const cv=_qeConv;if(!cv||!_qe)return;
  cv.log.push({who:'you',text});cv.turns++;
  if(fromVoice)cv.voice=true;
  qeEl('qe-input').value='';
  const missBefore=qeMissingNow(_qe).length;
  const noted=qeMerge(_qe,text,cv.ask,cv.log.filter(m=>m.who==='you').map(m=>m.text).join(' '));
  if(!_qe.category&&_qe.type!=='transfer'&&typeof qmReady==='function'&&qmReady())await qeSmartWait(_qe);
  cv.stuck=noted.length||qeMissingNow(_qe).length<missBefore?0:cv.stuck+1; // did this reply fill anything in?
  qeAsk(noted);
}
async function qeEnter(fromVoice){
  const inp=qeEl('qe-input'),v=inp.value.trim();
  clearTimeout(_qeT);
  if(_qeConv){
    if(!v){qaFill();return;} // the form shows whatever is still missing
    if(_qeConv.turns>=QE_TURNS_MAX){qeFocusMissing();return;}
    await qeReply(v,fromVoice);return;
  }
  if(!v)return;
  if(!_qe||_qe.text!==v)_qe=qeParse(v);
  if(typeof qmReady==='function'&&qmReady())await qeSmartWait(_qe);
  if(!qeMissingNow(_qe).length&&!fromVoice){qaFill();return;}
  qeStartConv(v,fromVoice);
}
function qeFocusMissing(){qeSyncState();const w=document.querySelector('#qe-prev .warn select,#qe-prev .warn input');if(w)w.focus();}

function qeAcctOptions(type,sel,forTransfer){
  const o=(v,l)=>`<option value="${esc(v)}"${v===sel?' selected':''}>${esc(l)}</option>`;
  let h='';
  if(!forTransfer){
    const at=qeEl(type==='income'?'i-actype':'e-actype'),inst=qeEl(type==='income'?'i-inst':'e-inst');
    const usual=at&&at.value==='cash'?'Cash':inst&&inst.selectedOptions[0]?inst.selectedOptions[0].textContent.replace(' (default)',''):'';
    h+=o('',usual?`${usual} (usual)`:'Usual account');
  }
  state.banks.forEach(b=>h+=o(`bank:${b.id}`,b.name));
  h+=o('cash','Cash');
  state.cards.forEach(c=>h+=o(`cc:${c.id}`,c.name+(forTransfer?' (card bill)':'')));
  if(forTransfer)state.investments.accounts.forEach(a=>h+=o(`inv:${a.id}`,a.name+' (investment)'));
  return h;
}
const QE_HOW={learned:['learned','From your past entries'],model:['smart','Read by the on-device model'],guess:['guess','A guess from the words'],named:['','You named it']};
function qeRender(){
  const box=qeEl('qe-prev'),p=_qe;if(!box||!p)return;
  const miss=qeMissingNow(p),warn=k=>miss.includes(k)?' warn':'';
  const typeSel=`<label class="qe-chip qe-type qe-${p.type}"><select data-f="type" aria-label="Type">${['expense','income','transfer'].map(x=>`<option value="${x}"${x===p.type?' selected':''}>${x[0].toUpperCase()+x.slice(1)}</option>`).join('')}</select></label>`;
  const amt=`<label class="qe-chip${warn('amount')}"><span class="qe-k">₹</span><input data-f="amount" inputmode="decimal" aria-label="Amount" value="${p.amount>0?p.amount:''}" placeholder="amount" size="${Math.max(4,String(p.amount||'').length+1)}"/></label>`;
  let mid='';
  if(p.type==='transfer'){
    mid=`<label class="qe-chip${warn('from')}"><span class="qe-k">From</span><select data-f="from" aria-label="From">${p.from?'':'<option value="">pick</option>'}${qeAcctOptions('transfer',p.from,true)}</select></label>
      <label class="qe-chip${warn('to')}"><span class="qe-k">To</span><select data-f="to" aria-label="To">${p.to?'':'<option value="">pick</option>'}${qeAcctOptions('transfer',p.to,true)}</select></label>`;
  }else{
    const cats=activeCats(p.type).filter(c=>c!=='Settlement'&&!(p.type==='expense'&&c==='Loan EMI'));
    const col=p.category?catCol(p.type,p.category):null,how=QE_HOW[p.catHow]||['','Pick a category'];
    mid=`<label class="qe-chip${warn('category')}"${col?` style="background:${col.bg};color:${col.fg};border-color:transparent"`:''} title="${how[1]}"><select data-f="category" aria-label="Category">${p.category?'':'<option value="">Pick a category</option>'}${cats.map(c=>`<option${c===p.category?' selected':''}>${esc(c)}</option>`).join('')}</select>${how[0]?`<span class="qe-how" aria-hidden="true">${how[0]}</span>`:''}</label>`;
    if(!(p.type==='expense'&&p.split&&p.split.mode==='owed'))mid+=`<label class="qe-chip"><select data-f="account" aria-label="Account">${qeAcctOptions(p.type,p.account||'',false)}</select></label>`;
  }
  const date=`<label class="qe-chip"><span class="qe-k">${esc(p.dateWord&&!/\d/.test(p.dateWord)?p.dateWord:'Date')}</span><input type="date" data-f="date" aria-label="Date" value="${p.date}"/></label>`;
  const desc=`<label class="qe-chip qe-desc"><input data-f="desc" aria-label="${p.type==='transfer'?'Note':'Description'}" value="${esc(p.desc)}" placeholder="${p.type==='transfer'?'note':'description'}"/></label>`;
  const split=p.type==='expense'&&p.split?`<div class="qe-split${warn('share')}">
      <select data-f="splitMode" aria-label="Who paid"><option value="fronted"${p.split.mode==='fronted'?' selected':''}>Split · you paid</option><option value="owed"${p.split.mode==='owed'?' selected':''}>Split · ${esc(p.split.payer||'they')} paid</option></select>
      <span>your share ₹</span><input data-f="share" inputmode="decimal" aria-label="Your share" value="${p.split.share>0?p.split.share:''}" placeholder="?" size="6"/>
      ${p.split.n?`<span class="an-muted">(${p.split.n} ways)</span>`:''}
      <button type="button" class="qe-x" data-f="nosplit" aria-label="Not split" title="Not split">×</button></div>`:'';
  const spread=p.type!=='transfer'&&p.spreadWant?`<div class="qe-split${warn('spread')}">
      <span>Spread over</span><select data-f="spread" aria-label="Spread over how many months">${QE_SPREAD_OK.includes(p.spread)?'':'<option value="">pick</option>'}${QE_SPREAD_OK.map(n=>`<option value="${n}"${n===p.spread?' selected':''}>${n} months</option>`).join('')}</select>
      ${p.spread>1&&p.amount>0?`<span class="an-muted">${fmt(qeR2(p.amount/p.spread))} a month in ${p.type==='income'?'analytics':'budgets'}</span>`:''}
      <button type="button" class="qe-x" data-f="nospread" aria-label="Don't spread" title="This month only">×</button></div>`:'';
  const others=p.type==='expense'&&p.forOthers?`<div class="qe-split">Paid for others · not counted as your spending <button type="button" class="qe-x" data-f="noothers" aria-label="Not for others">×</button></div>`:'';
  box.innerHTML=`<div class="qe-chips">${typeSel}${amt}${mid}${date}${desc}</div>${split}${spread}${others}
    <div class="qe-acts"><span class="qe-need" id="qe-need">${miss.length?`Needs ${miss.map(k=>QE_MISSING_TXT[k]).join(', ')}`:''}</span>
      <button type="button" class="btn-g an-btn-sm" onclick="qeReset();qeEl('qe-input').focus()">Cancel</button>
      <button type="button" class="btn-p an-btn-sm" id="qe-fill" onclick="qaFill()" title="Fill the Expense / Income / Transfer form with this; you press Add there">Fill the form</button></div>`;
  box.classList.remove('hidden');
  if(!_qeConv)qeHint(p.catHow==='model'?'Category read by the on-device model. Check it, then Enter fills the form.':p.catHow==='learned'?'Category from your past entries. Check it, then Enter fills the form.':'Check it, then Enter fills the form (missing parts can be filled there).');
}
function qeSyncState(){
  const p=_qe;if(!p)return;
  const miss=qeMissingNow(p),n=qeEl('qe-need');
  if(n)n.textContent=miss.length?`Needs ${miss.map(k=>QE_MISSING_TXT[k]).join(', ')}`:'';
  document.querySelectorAll('#qe-prev [data-f]').forEach(el=>{const f=el.dataset.f,c=el.closest('.qe-chip,.qe-split');if(!c)return;
    if(['amount','category','from','to','share','spread'].includes(f))c.classList.toggle('warn',miss.includes(f));});
}
/* Edits in the preview chips */
function qeChipChange(el){
  const p=_qe;if(!p)return;const f=el.dataset.f,v=el.value;
  if(f==='type'){
    p.type=v;if(v==='transfer'){if(!p.from){const d=qeDefBank();p.from=d?`bank:${d}`:null;}}
    else{p.category=activeCats(v).includes(p.category)?p.category:null;p.catHow=p.category?p.catHow:null;if(!p.category)qeSmartRun(p);}
    if(v!=='expense'){p.split=null;p.forOthers=false;}
    qeRender();return;
  }
  if(f==='amount'){p.amount=Number(String(v).replace(/[^0-9.]/g,''))||null;if(p.split&&p.split.n&&p.amount)p.split.share=qeR2(p.amount/p.split.n);const s=document.querySelector('#qe-prev [data-f="share"]');if(s&&p.split)s.value=p.split.share||'';}
  else if(f==='category'){p.category=v||null;p.catHow=v?'named':null;const c=el.closest('.qe-chip');if(c&&v){const col=catCol(p.type,v);c.style.background=col.bg;c.style.color=col.fg;c.style.borderColor='transparent';}const how=c&&c.querySelector('.qe-how');if(how)how.remove();}
  else if(f==='account')p.account=v||null;
  else if(f==='from')p.from=v||null;
  else if(f==='to')p.to=v||null;
  else if(f==='date'){if(v){p.date=v;const d=aeDaysBetween(v,today());p.dateWord=d===0?'Today':d===1?'Yesterday':'';const k=el.parentElement.querySelector('.qe-k');if(k)k.textContent=p.dateWord||'Date';}}
  else if(f==='desc')p.desc=v.trim();
  else if(f==='share'){if(p.split){p.split.share=Number(String(v).replace(/[^0-9.]/g,''))||null;p.split.n=null;}}
  else if(f==='splitMode'){if(p.split){p.split.mode=v;qeRender();return;}}
  else if(f==='spread'){p.spread=Number(v)||null;p.spreadSaid=p.spread;qeRender();return;}
  qeSyncState();
}
(function(){
  const inp=qeEl('qe-input'),box=qeEl('qe-prev'),chat=qeEl('qe-chat'),mic=qeEl('qe-mic');if(!inp)return;
  qeHint();
  if(mic)mic.classList.toggle('hidden',!qeMicOK());
  // however the pop-up closes (Esc, outside tap, ×): stop listening and let go of the keyboard tracking
  const mqa=qeEl('modal-qa');if(mqa)new MutationObserver(()=>{if(mqa.classList.contains('hidden')){if(_qeRec){try{_qeRec.stop();}catch(e){}}qaKeyboard(false);}}).observe(mqa,{attributes:true,attributeFilter:['class']});
  inp.addEventListener('focus',()=>{const q=qeEl('qe');if(!q.dataset.touched){q.dataset.touched='1';if(!_qe)qeHint();}});
  // swipe the sheet down (phones) to close it
  const box2=qeEl('qa-box'),grab=box2&&box2.querySelector('.qa-head');
  if(grab){let y0=null,dy=0;
    grab.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;y0=e.clientY;dy=0;box2.style.transition='none';grab.setPointerCapture(e.pointerId);});
    grab.addEventListener('pointermove',e=>{if(y0===null)return;dy=Math.max(0,e.clientY-y0);box2.style.transform=dy?`translateY(${dy}px)`:'';});
    const end=()=>{if(y0===null)return;y0=null;box2.style.transition='';box2.style.transform='';if(dy>90)qaClose(false);};
    grab.addEventListener('pointerup',end);grab.addEventListener('pointercancel',end);}
  inp.addEventListener('input',()=>{
    clearTimeout(_qeT);if(_qeConv)return; // replies are read on Enter
    _qeT=setTimeout(()=>{const v=inp.value.trim();if(!v){qeReset();return;}if(qeLooksLikeEntry(v))qeRead();},140);
  });
  inp.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();qeEnter(false);}
    else if(e.key==='Escape'&&inp.value){e.preventDefault();e.stopPropagation();inp.value='';if(!_qeConv)qeReset();} // Esc again closes the pop-up (the draft stays)
  });
  box.addEventListener('change',e=>{const el=e.target.closest('[data-f]');if(el)qeChipChange(el);});
  box.addEventListener('input',e=>{const el=e.target.closest('input[data-f]');if(el&&el.type!=='date')qeChipChange(el);});
  box.addEventListener('click',e=>{const x=e.target.closest('.qe-x');if(!x||!_qe)return;if(x.dataset.f==='nosplit')_qe.split=null;else if(x.dataset.f==='nospread'){_qe.spreadWant=false;_qe.spread=null;}else _qe.forOthers=false;qeRender();});
  box.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input[data-f]')){e.preventDefault();qaFill();}});
  if(chat)chat.addEventListener('click',e=>{const b=e.target.closest('.qe-opt');if(b&&_qeConv&&_qeConv.turns<QE_TURNS_MAX)qeReply(b.dataset.reply,false);});
})();

/* ── Voice ── */
let _qeRec=null;
function qeMic(auto){
  const mic=qeEl('qe-mic'),inp=qeEl('qe-input');
  if(_qeRec){try{_qeRec.stop();}catch(e){}return;}
  if(!qeMicOK()){qeHint(qeTouch()?'Use the mic on your keyboard to speak here.':'Voice needs Chrome, Edge or Safari. You can type it instead.');inp.focus();return;}
  let r;try{r=new QE_SR();}catch(e){qeHint('Voice input isn\'t available here. Type it instead.','bad');return;}
  r.lang='en-IN';r.interimResults=true;r.maxAlternatives=1;r.continuous=false;
  let heard=false,failed=false;const inConv=!!_qeConv;
  r.onresult=e=>{let txt='';for(let i=0;i<e.results.length;i++)txt+=e.results[i][0].transcript;inp.value=txt.trim();heard=true;if(!inConv&&qeLooksLikeEntry(inp.value))qeRead();};
  r.onerror=e=>{const m={'not-allowed':'Microphone blocked. Allow it for this site, or type instead.','service-not-allowed':'Voice input is turned off in this browser. Type instead.','no-speech':auto?'':'Didn\'t catch that. Tap the mic and try again.','audio-capture':'No microphone found. Type instead.','network':'Voice needs an internet connection here. Type instead.'};const t=m[e.error];if(t)failed=true;if(t!==undefined&&t)qeHint(t,'bad');else if(!auto&&t===undefined){failed=true;qeHint('Voice input stopped. Type it instead.','bad');}};
  r.onend=()=>{_qeRec=null;mic.classList.remove('on');mic.setAttribute('aria-pressed','false');if(heard&&inp.value.trim())qeEnter(true);else if(!_qeConv&&!failed)qeHint();};
  try{r.start();}catch(e){qeHint('Voice input couldn\'t start. Type it instead.','bad');return;}
  _qeRec=r;mic.classList.add('on');mic.setAttribute('aria-pressed','true');
  if(!_qeConv)qeHint('Listening… say it like "450 coffee from HDFC yesterday". Tap the mic again to stop.');
}
