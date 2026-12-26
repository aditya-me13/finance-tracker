/* ── Sidebar ──────────────────────────────────────────────── */
/* Reminders (sidebar) already on screen (kind|name|due date), and the markup last drawn: only a
   reminder that wasn't shown before pops in (.msg-in, the same bubble as a note), and a re-render with nothing
   changed leaves the list alone, so frequent saves don't replay or cut the animation.
   base: ms to wait first, so on app open the reminders follow the notes popping in. */
let _dueSeen=new Set(),_dueHtml='';
function renderDueThisMonthWidget(bal,base=0){
  const sec=document.getElementById('sb-duewidget-sec'),body=document.getElementById('sb-duewidget-body');
  if(!sec||!body)return;
  const items=[];
  state.cards.forEach(c=>{
    const di=getCardDueInfo(c,bal),ds=di.ds;
    if(di.overdue>0){
      items.push({kind:'Credit Card',name:c.name,label:`Overdue by ${di.overdueDays}d (was due ${fmtDate(di.lastDue)})`,status:'overdue',amount:di.overdue,due:new Date(di.lastDue+'T00:00:00')});
      return;
    }
    const billAmt=cardBillDay(c)?di.billed:di.outstanding; // with a billing day, only the bill is due
    if(billAmt<=0.004)return; // nothing owed on this bill
    if(ds&&(ds.status==='urgent'||ds.status==='soon')){
      const auto=c.autoDebit&&c.autoDebit.enabled&&state.banks.some(b=>b.id===c.autoDebit.bankId);
      const label=auto?`Auto-debit ${ds.diffDays===0?'today':`in ${ds.diffDays}d`}`:ds.label;
      items.push({kind:'Credit Card',name:c.name,label,status:auto?'soon':ds.status,amount:billAmt,due:ds.due});
    }
  });
  state.loans.forEach(l=>{
    const ds=getDueDateStatus(l);
    if(ds&&(ds.status==='urgent'||ds.status==='soon'||ds.status==='overdue'))
      items.push({kind:'Loan EMI',name:l.name,label:ds.label,status:ds.status,amount:l.emiAmount,due:ds.due});
  });
  const startToday=new Date(today()+'T00:00:00');
  (state.recurring||[]).forEach(r=>{
    const remind=recurRemindDays(r);
    if(!r.active||remind<=0)return;
    const nextDueStr=nextRecurDate(r,r.lastGeneratedDate||r.startDate);
    const nextDue=new Date(nextDueStr+'T00:00:00');
    const diffDays=Math.round((nextDue-startToday)/86400000);
    if(diffDays<=remind){
      const status=diffDays<0?'overdue':diffDays===0?'urgent':'soon';
      const amt=r.type==='expense'?(r.myShare!==undefined?r.myShare:r.amount):r.amount;
      const when=diffDays<=0?'today':diffDays===1?'tomorrow':`in ${diffDays}d`;
      items.push({kind:'Recurring',name:r.name,label:`${r.type==='income'?'Expected':'Scheduled'} ${when} · ${fmtDate(nextDueStr)}`,status,amount:amt,due:nextDue});
    }
  });
  // Ongoing SIPs: the next installment, from 3 days before (it is deducted automatically on the day)
  (state.investments.holdings||[]).forEach(h=>{
    if(!h.sipAuto)return;
    const nx=sipAutoNext(h);if(!nx)return;
    const due=new Date(nx.date+'T00:00:00'),diffDays=Math.round((due-startToday)/86400000);
    if(diffDays>3)return;
    const when=diffDays<=0?'today':diffDays===1?'tomorrow':`in ${diffDays}d`;
    items.push({kind:'SIP',name:h.name,label:`Installment ${nx.n} of ${h.durationMonths} ${when} · ${fmtDate(nx.date)}`,status:diffDays<=0?'urgent':'soon',amount:Number(h.monthlyAmount)||0,due});
  });
  if(!items.length){sec.style.display='none';_dueSeen=new Set();_dueHtml='';return;}
  sec.style.display='block';
  items.sort((a,b)=>a.due-b.due);
  const keyOf=it=>`${it.kind}|${it.name}|${dateToStr(it.due)}`;
  // Same bubble as a note: bell (red when due today or overdue, amber when soon), name, kind, when · amount
  const row=(it,anim)=>{
    const urgent=it.status==='overdue'||it.status==='urgent';
    return`<div class="sb-note sb-due ${urgent?'urgent':'soon'}${anim?' msg-in':''}"${anim?` style="animation-delay:${anim-1}ms"`:''}>`
      +`<svg class="sb-due-bell" width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>`
      +`<div class="sb-note-txt"><span class="sb-due-name">${esc(it.name)}</span><span class="sb-due-kind">${it.kind}</span>`
      +`<div class="sb-due-meta">${it.label}${it.amount?` &middot; ${fmt(it.amount)}`:''}</div></div></div>`;
  };
  const html=items.map(it=>row(it,0)).join('');
  if(html===_dueHtml)return; // nothing changed: keep the list (and any slide-in) as it is
  let n=0;
  body.innerHTML=items.map(it=>row(it,_dueSeen.has(keyOf(it))?0:1+base+FEED_STEP*n++)).join(''); // new ones staggered
  _dueHtml=html;_dueSeen=new Set(items.map(keyOf));
}

/* ── Sidebar accordions ─────────────────────────────────────── */
function _sbFolds(){try{return JSON.parse(localStorage.getItem('ft-sb-fold')||'{}');}catch(e){return{};}}
function applySbFold(key,folded){
  const sec=document.querySelector(`.sb-sec[data-fold="${key}"]`);if(!sec)return;
  sec.classList.toggle('folded',folded);
  const b=document.getElementById('sbf-'+key);if(b){b.setAttribute('aria-expanded',String(!folded));b.title=folded?'Expand':'Collapse';}
}
function toggleSbFold(key){
  const f=_sbFolds();f[key]=!f[key];
  try{localStorage.setItem('ft-sb-fold',JSON.stringify(f));}catch(e){}
  applySbFold(key,f[key]);
}
function setFoldSum(key,text,tone){
  const el=document.getElementById('sbsum-'+key);if(!el)return;
  el.textContent=text||'';el.title=text||'';el.className='sb-fold-sum num'+(tone?' '+tone:'');
}
(()=>{const f=_sbFolds();Object.keys(f).forEach(k=>applySbFold(k,!!f[k]));})();

function renderSidebar(){
  const bal=computeBal();
  const liquid=document.getElementById('sb-liquid-focus');
  if(liquid){
    liquid.textContent=fmt(bal.liquid);
    liquid.style.color=bal.liquid>=0?'#86efac':'#fca5a5';
  }
  const msL=document.getElementById('ms-liquid'),msW=document.getElementById('ms-worth');
  if(msL)msL.textContent=fmt(bal.liquid);
  if(msW)msW.textContent=fmt(bal.netWorth);
  const nw=document.getElementById('sb-worth-secondary');
  if(nw){
    nw.textContent=fmt(bal.netWorth);
    nw.style.color=bal.netWorth>=0?'#f4f3f0':'#fecaca';
  }
  const inv=document.getElementById('sb-invest-secondary');
  if(inv){
    inv.textContent=fmt(bal.investWorth);
    inv.style.color='#f4f3f0';
  }


  // Liquid Money accordion = bank accounts + cash
  const liquidTotal=state.banks.reduce((s,b)=>s+(bal.bk[b.id]||0),0)+bal.ca;
  setFoldSum('banks',fmt(liquidTotal),liquidTotal<0?'neg':'');
  const ls=document.getElementById('sbsum-banks');if(ls)ls.title='Bank accounts + cash';
  const cardDue=state.cards.reduce((s,c)=>s+(bal.cd[c.id]||0),0);
  const anyOverdue=state.cards.some(c=>getCardDueInfo(c,bal).overdue>0);
  setFoldSum('cards',state.cards.length?fmt(cardDue):'',cardDue>0?'neg':'');
  const cs=document.getElementById('sbsum-cards');if(cs)cs.title=anyOverdue?'Outstanding — a card bill is overdue':'Outstanding across cards (nothing overdue)';

  const sbB=document.getElementById('sb-banks');
  sbB.innerHTML=!state.banks.length?'<div style="font-size:.78rem;color:var(--text-muted);padding:3px 8px">No accounts yet</div>':
    state.banks.map((b,i)=>{const v=bal.bk[b.id]||0;const excluded=b.includeInNetWorth===false;return`<div class="sb-item" style="align-items:center;gap:6px">
      <span class="sb-dot" style="background:${BDOTS[i%BDOTS.length]};margin-top:0;flex-shrink:0"></span>
      <span class="sb-name" style="flex:${excluded?'0 1 auto':'1'}" title="${esc(b.name)}">${esc(b.name)}</span>
      ${(state.defaultAccounts||{}).bank===b.id?'<span class="badge-sm" style="background:#f4f3f0;color:var(--text-muted);flex-shrink:0" title="Pre-selected when logging bank transactions">Default</span>':''}
      ${excluded?'<span class="badge-sm" style="background:#f4f3f0;color:var(--text-muted);flex-shrink:0" title="Not counted in Net Worth or Liquid Cash">Excluded</span>':''}
      <span class="sb-amt${v<0?' neg':''}" style="${excluded?'flex:1;text-align:right':''}">${fmt(v)}</span>
      <button class="btn-i" onclick="openEditModal('bank','${b.id}')" title="Edit" style="padding:2px;flex-shrink:0">
        <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
      </button>
      <button class="btn-i danger" onclick="confirmDeleteAccount('bank','${b.id}')" title="Delete" style="padding:2px;flex-shrink:0">
        <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
      </button>
    </div>`;}).join('');

  document.getElementById('sb-cash').innerHTML=`<div class="sb-item" style="align-items:center;gap:6px">
    <span class="sb-dot" style="background:${CASHDOT};margin-top:0;flex-shrink:0"></span>
    <span class="sb-name" style="flex:1">Cash</span>
    <span class="sb-amt${bal.ca<0?' neg':''}">${fmt(bal.ca)}</span>
    <button class="btn-i" onclick="openEditModal('cash','cash')" title="Edit" style="padding:2px;flex-shrink:0">
      <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
    </button>
  </div>`;

  const sbC=document.getElementById('sb-cards');
  sbC.innerHTML=!state.cards.length?'<div style="font-size:.78rem;color:var(--text-muted);padding:3px 8px">No cards yet</div>':
    state.cards.map((c,i)=>{
      const rupees=n=>'₹'+Math.round(n).toLocaleString('en-IN');
      const due=bal.cd[c.id]||0,li=cardLimitInfo(c,bal),lim=li.limit;
      // With a shared limit, availability and the bar are for the whole group of cards
      const avail=lim>0?li.avail:null,pct=lim>0?Math.max(0,Math.min((li.used/lim)*100,100)):0;
      const shareTip=li.shared?`Shared limit of ${rupees(lim)} across ${li.group.map(x=>x.name).join(', ')} · ${rupees(li.used)} used in total`:'';
      const isDef=(state.defaultAccounts||{}).card===c.id;
      const di=getCardDueInfo(c,bal),ds=di.ds,isOverdue=di.overdue>0;
      const ad=c.autoDebit,ab=ad&&ad.enabled?state.banks.find(b=>b.id===ad.bankId):null;
      // One short status, plain text; colour only when it needs attention
      let st='',stCls='',stTip='';
      const hasBill=cardBillDay(c)>0;
      const billTip=hasBill?`Bill of ${fmtDate(di.stmt)}: ${fmt(di.billed)} to pay · Unbilled (next bill): ${fmt(di.unbilled)}`:'';
      if(isOverdue){st=`Overdue ${di.overdueDays}d`;stCls='bad';stTip=`${fmt(di.overdue)} unpaid from the bill due ${fmtDate(di.lastDue)}`;}
      else if(due<=0.004&&ds){st='No dues';}
      else if(hasBill&&di.billed<=0.004&&ds){st='Bill paid';stTip=billTip;}
      else if(ad&&ad.enabled&&ab){st='Auto Debit On';stTip=`Auto-debit on the ${ad.day}${ordSuffix(ad.day)} from ${ab.name}`+(billTip?' · '+billTip:'');}
      else if(ds){st=ds.label;stCls=ds.status==='urgent'?'bad':ds.status==='soon'?'warn':'';stTip=billTip;}
      const barCls=pct>80?'bad':pct>50?'warn':'';
      return`<div class="sb-item cc-row">
        <div class="cc-top">
          <span class="sb-dot" style="background:${CDOTS[i%CDOTS.length]};margin-top:0"></span>
          <span class="sb-name" title="${esc(c.name)}">${esc(c.name)}</span>
          ${isDef?'<span class="badge-sm" style="background:#f4f3f0;color:var(--text-muted);flex-shrink:0" title="Pre-selected when logging card transactions">Default</span>':''}
          <span class="sb-amt${due>0?' neg':''}" title="${esc(hasBill?'Outstanding · '+billTip:'Outstanding')}">${fmt(due)}</span>
          <button class="btn-i" onclick="openEditModal('cc','${c.id}')" title="Edit card"><svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
          <button class="btn-i danger" onclick="confirmDeleteAccount('cc','${c.id}')" title="Delete card"><svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
        </div>
        ${avail!==null?`<div class="cc-bar" title="${esc(shareTip||`${Math.round(pct)}% of ${rupees(lim)} limit used`)}"><i class="${barCls}" style="width:${pct}%"></i></div>`:''}
        ${avail!==null||st?`<div class="cc-meta">
          <span${shareTip?` title="${esc(shareTip)}"`:''}>${avail!==null?`<b class="num">${rupees(avail)}</b> available${li.shared?' · shared':''}`:''}</span>
          ${st?`<span class="cc-st ${stCls}"${stTip?` title="${esc(stTip)}"`:''}>${st}</span>`:''}
        </div>`:''}
      </div>`;
    }).join('');
  renderSplitwiseWidget();
  renderLoansWidget();
  renderEPFWidget(bal);
  renderRecurringWidget();
  // Notes, then reminders: on app open the reminders pop in after the notes
  const fresh=renderNotesWidget();
  renderDueThisMonthWidget(bal,fresh*FEED_STEP);
}

/* ── Notes ────────────────────────────────────────────────────
   Up to NOTES_MAX short notes in state.notes ([{id, text, createdAt, updatedAt}]), synced per note.
   They read like a chat: oldest first, each a bubble with its time, and the message box below, so a
   new note pops in just above it (.msg-in), like a message arriving. On app open they pop in one after
   the other. Enter saves, Shift+Enter starts a new line, Esc cancels an edit. The message box is static
   markup and an edit in progress (_noteEdit) survives re-renders, so a sync arriving mid-typing loses
   nothing; a re-render that changes nothing leaves the list alone. */
const NOTES_MAX=10,NOTE_MAXLEN=500,FEED_STEP=70; // FEED_STEP: ms between items popping in
let _noteEdit=null;          // {id, draft} while a note is being edited
let _noteSeen=null,_notesHtml=''; // note ids already shown (null until the first draw) and the markup last drawn
function noteAutosize(el){if(!el)return;el.style.height='auto';el.style.height=Math.min(el.scrollHeight+3,160)+'px';}
/* "14:05" today, "26 Dec" this year, "26 Dec 2025" before; "edited" when changed after it was written */
function noteTime(n){
  const t=Number(n.updatedAt||n.createdAt)||0;if(!t)return'';
  const d=new Date(t),now=new Date();
  const s=dateToStr(d)===dateToStr(now)?d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:false})
    :d.toLocaleDateString('en-IN',{day:'numeric',month:'short',...(d.getFullYear()!==now.getFullYear()?{year:'numeric'}:{})});
  return(n.updatedAt&&n.createdAt&&n.updatedAt-n.createdAt>1000?'edited ':'')+s;
}
/* Draws the notes; returns how many popped in (the reminders below wait for them) */
function renderNotesWidget(){
  const list=document.getElementById('sb-notes-list');if(!list)return 0;
  const notes=(state.notes||[]).slice().sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
  if(_noteEdit&&!notes.some(n=>n.id===_noteEdit.id))_noteEdit=null; // deleted on another device
  const ae=document.activeElement,keep=ae&&ae.id==='note-edit'?[ae.selectionStart,ae.selectionEnd]:null;
  const cnt=document.getElementById('sb-notes-count');if(cnt)cnt.textContent=notes.length?`${notes.length}/${NOTES_MAX}`:'';
  const ico=d=>`<svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
  const row=(n,delay)=>{
    const pop=delay>=0?` msg-in" style="animation-delay:${delay}ms`:'';
    if(_noteEdit&&_noteEdit.id===n.id)return`<div class="sb-note editing${pop}"><div style="flex:1;min-width:0">
      <textarea id="note-edit" class="sb-note-in" rows="1" maxlength="${NOTE_MAXLEN}" aria-label="Edit note" oninput="_noteEdit.draft=this.value;noteAutosize(this)" onkeydown="noteKey(event,'${n.id}')">${esc(_noteEdit.draft)}</textarea>
      <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:5px">
        <button type="button" class="btn-g" style="padding:4px 10px;font-size:.72rem" onclick="cancelNoteEdit()">Cancel</button>
        <button type="button" class="btn-p" style="padding:4px 10px;font-size:.72rem" onclick="saveNoteEdit()">Save</button>
      </div></div></div>`;
    const tm=noteTime(n);
    return`<div class="sb-note${pop}"><div class="sb-note-txt">${esc(n.text)}${tm?`<span class="sb-note-time">${tm}</span>`:''}</div>
      <button class="btn-i" onclick="startNoteEdit('${n.id}')" title="Edit note" aria-label="Edit note">${ico('M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z')}</button>
      <button class="btn-i danger" onclick="deleteNote('${n.id}')" title="Delete note" aria-label="Delete note">${ico('M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16')}</button>
    </div>`;
  };
  let fresh=0;
  const html=notes.map(n=>row(n,-1)).join('');
  if(html!==_notesHtml){
    const seen=_noteSeen;
    list.innerHTML=notes.map(n=>row(n,seen&&seen.has(n.id)?-1:FEED_STEP*fresh++)).join('');
    _notesHtml=html;
  }
  _noteSeen=new Set(notes.map(n=>n.id));
  const full=notes.length>=NOTES_MAX;
  document.getElementById('sb-notes-add').classList.toggle('hidden',full);
  document.getElementById('sb-notes-full').classList.toggle('hidden',!full);
  const ta=document.getElementById('note-edit');
  if(ta){noteAutosize(ta);if(keep&&document.activeElement!==ta){ta.focus();ta.setSelectionRange(keep[0],keep[1]);}}
  return fresh;
}
function noteKey(e,id){
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(id)saveNoteEdit();else addNote();}
  else if(e.key==='Escape'&&id){e.preventDefault();e.stopPropagation();cancelNoteEdit();}
}
function addNote(){
  const el=document.getElementById('note-new'),text=el.value.trim();
  if(!text){el.focus();return;}
  if((state.notes||[]).length>=NOTES_MAX){toast(`You can keep up to ${NOTES_MAX} notes. Delete one to add another.`);return;}
  const now=Date.now();
  state.notes.push({id:uid(),text:text.slice(0,NOTE_MAXLEN),createdAt:now,updatedAt:now});
  el.value='';noteAutosize(el);
  saveState();renderNotesWidget();
  if(state.notes.length<NOTES_MAX)el.focus();
}
function startNoteEdit(id){
  const n=(state.notes||[]).find(x=>x.id===id);if(!n)return;
  _noteEdit={id,draft:n.text};
  renderNotesWidget();
  const ta=document.getElementById('note-edit');
  if(ta){ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);}
}
function cancelNoteEdit(){_noteEdit=null;renderNotesWidget();}
function saveNoteEdit(){
  if(!_noteEdit)return;
  const n=(state.notes||[]).find(x=>x.id===_noteEdit.id);
  const ta=document.getElementById('note-edit'),text=(ta?ta.value:_noteEdit.draft).trim();
  if(!n){_noteEdit=null;renderNotesWidget();return;}
  if(!text){fieldError('note-edit','A note can\'t be empty. Use the bin to delete it.');return;}
  _noteEdit=null;
  if(text!==n.text){n.text=text.slice(0,NOTE_MAXLEN);n.updatedAt=Date.now();saveState();}
  renderNotesWidget();
}
function deleteNote(id){
  const idx=(state.notes||[]).findIndex(x=>x.id===id);if(idx<0)return;
  const removed=state.notes[idx];
  state.notes.splice(idx,1);
  if(_noteEdit&&_noteEdit.id===id)_noteEdit=null;
  saveState();renderNotesWidget();
  showUndoToast('Note deleted',()=>{
    if(!state.notes.some(x=>x.id===removed.id))state.notes.splice(Math.min(idx,state.notes.length),0,removed);
    saveState();renderNotesWidget();toast('Restored');
  });
}

function renderSplitwiseWidget(){
  const sec=document.getElementById('sb-splitwise-sec'),body=document.getElementById('sb-splitwise-body');
  if(!sec||!body)return;
  const{owed,fronted,paid,received,net,pending}=computeSplitwiseBalance();
  sec.style.display='block'; // always shown, so an amount you owe can be added any time
  const netLabel=net>0.004?`You're owed ${fmt(net)}`:net<-0.004?`You owe ${fmt(-net)}`:'All settled up';
  const netColor=net>0.004?'#166534':net<-0.004?'#ef4444':'#78716c';
  setFoldSum('split',net>0.004?'+'+fmt(net):net<-0.004?'−'+fmt(-net):'Settled',net>0.004?'pos':net<-0.004?'neg':'');
  body.innerHTML=`
    <div style="padding:3px 8px 2px">
      <div class="num" style="font-size:.93rem;font-weight:600;color:${netColor}">${netLabel}</div>
      <div style="font-size:.68rem;color:var(--text-muted);margin-top:2px">Fronted: ${fmt(fronted)} &middot; Owed: ${fmt(owed)}</div>
      <div style="display:flex;gap:6px;margin-top:8px">
        <button class="btn-g" style="flex:1;padding:6px 0;font-size:.78rem" onclick="openSplitOweModal()" title="Add an amount you owe roommates">I Owe</button>
        ${pending>0.004?`<button class="btn-g" style="flex:1;padding:6px 0;font-size:.78rem" onclick="openSplitPayModal()">Record Payment</button>
        <button class="btn-g" style="flex:1;padding:6px 0;font-size:.78rem" onclick="openSettleModal()">Settle Up</button>`:''}
      </div>
    </div>`;
}

/* ── Add an amount you owe (a roommate paid; only your part is recorded) ── */
function updateSplitOweSummary(){
  const{net}=computeSplitwiseBalance();
  const amt=parseFloat(document.getElementById('so-amt').value)||0;
  document.getElementById('so-summary').innerHTML=amt>0?`After this: ${netLine(net-amt)}`:'Current net: '+netLine(net);
}
function openSplitOweModal(){
  document.getElementById('so-amt').value='';
  document.getElementById('so-note').value='';
  setDateVal('so-date',today());
  const cats=state.categories.expense.filter(c=>c!=='Settlement');
  const sel=document.getElementById('so-cat');
  sel.innerHTML=cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  if(cats.includes('Food'))sel.value='Food';
  updateSplitOweSummary();
  openModal('modal-splitowe');
}
function confirmSplitOwe(){
  const amt=Math.round(parseFloat(document.getElementById('so-amt').value)*100)/100;
  if(!(amt>0)){fieldError('so-amt','Enter the amount you owe');return;}
  const date=document.getElementById('so-date').value;
  if(!date){fieldError('so-date','Select a date');return;}
  const category=document.getElementById('so-cat').value;
  if(!category){fieldError('so-cat','Select a category');return;}
  const note=document.getElementById('so-note').value.trim();
  /* Same shape as a "someone else paid" split expense where the whole amount is your share */
  state.transactions.push({id:uid(),date,type:'expense',amount:amt,acType:'shared',acId:null,category,desc:note||'Owed to roommates',myShare:amt,shared:true,sharedMode:'owed',settled:false,tags:[]});
  saveState();closeModal('modal-splitowe');rebuildAll();
  toast(`Added ${fmt(amt)} you owe`);
}

function fillSettleAccOpts(selId){
  let html='<option value="cash">Cash</option>';
  state.banks.forEach(b=>html+=`<option value="bank:${b.id}">${esc(b.name)} (Bank)</option>`);
  document.getElementById(selId||'settle-acc').innerHTML=html;
}

/* ── Split settlement payments (partial, per-entry) ──────────── */
let splitPayDir='paid';
function setSplitPayDir(d){
  splitPayDir=d;
  document.getElementById('sp-dir-paid').className='ttb'+(d==='paid'?' ae':'');
  document.getElementById('sp-dir-received').className='ttb'+(d==='received'?' ai':'');
  document.getElementById('sp-acc-label').textContent=d==='paid'?'Paid From':'Received Into';
  updateSplitPayTotal();
}
const netLine=n=>n>0.004?`roommates owe you <b style="color:#166534">${fmt(n)}</b>`:n<-0.004?`you owe roommates <b style="color:#ef4444">${fmt(-n)}</b>`:'<b>all square</b>';
function updateSplitPayTotal(){
  const{net}=computeSplitwiseBalance();
  const amt=parseFloat(document.getElementById('sp-amt').value)||0;
  /* paying roommates moves net up; receiving from them moves it down */
  const after=net+(splitPayDir==='paid'?amt:-amt);
  document.getElementById('sp-summary').innerHTML=amt>0?`After this: ${netLine(after)}`:'';
}
function openSplitPayModal(){
  const{net}=computeSplitwiseBalance();
  setDateVal('sp-date',today());
  fillSettleAccOpts('sp-acc');
  document.getElementById('sp-note').value='';
  document.getElementById('sp-net').innerHTML='Current net: '+netLine(net);
  setSplitPayDir(net>0.004?'received':'paid');
  document.getElementById('sp-amt').value=Math.abs(net)>0.004?Math.abs(net).toFixed(2):'';
  updateSplitPayTotal();
  openModal('modal-splitpay');
}
function confirmSplitPay(){
  const amt=parseFloat(document.getElementById('sp-amt').value);
  if(!amt||amt<=0){fieldError('sp-amt','Enter an amount');return;}
  const date=document.getElementById('sp-date').value;
  if(!date){fieldError('sp-date','Select a date');return;}
  const accKey=document.getElementById('sp-acc').value;
  const isCash=accKey==='cash';
  const bankId=isCash?null:accKey.split(':')[1];
  const note=document.getElementById('sp-note').value.trim();
  const desc='Split settlement'+(note?' — '+note:'');
  if(!state.categories.expense.includes('Settlement'))state.categories.expense.push('Settlement');
  if(!state.categories.income.includes('Settlement'))state.categories.income.push('Settlement');
  if(splitPayDir==='paid'){
    /* myShare 0: the cost was already counted when the owed entries were logged */
    state.transactions.push({id:uid(),date,type:'expense',amount:amt,myShare:0,acType:isCash?'cash':'bank',acId:isCash?'cash':bankId,category:'Settlement',desc,splitSettle:'paid',settled:false});
  }else{
    state.transactions.push({id:uid(),date,type:'income',amount:amt,destType:isCash?'cash':'bank',destId:isCash?'cash':bankId,category:'Settlement',desc,splitSettle:'received',settled:false});
  }
  saveState();closeModal('modal-splitpay');rebuildAll();
  const left=computeSplitwiseBalance();
  toast(`Payment of ${fmt(amt)} recorded`+(Math.abs(left.net)>0.004?'':' — all square'));
}
function openSettleModal(){
  const{owed,fronted,paid,received,net,pending}=computeSplitwiseBalance();
  if(pending<=0.004){toast("Nothing to settle — you're all square");return;}
  const netColor=net>=0?'#166534':'#ef4444';
  document.getElementById('settle-summary').innerHTML=`
    <div style="display:flex;justify-content:space-between;font-size:.82rem;margin-bottom:5px"><span>You fronted for others</span><span class="num" style="color:#166534">+${fmt(fronted)}</span></div>
    <div style="display:flex;justify-content:space-between;font-size:.82rem;margin-bottom:5px"><span>You owe others</span><span class="num" style="color:#ef4444">&minus;${fmt(owed)}</span></div>
    ${paid>0.004?`<div style="display:flex;justify-content:space-between;font-size:.82rem;margin-bottom:5px"><span>Payments you made</span><span class="num" style="color:#166534">+${fmt(paid)}</span></div>`:''}
    ${received>0.004?`<div style="display:flex;justify-content:space-between;font-size:.82rem;margin-bottom:5px"><span>Payments you received</span><span class="num" style="color:#ef4444">&minus;${fmt(received)}</span></div>`:''}
    <div style="margin-bottom:3px"></div>
    <div style="height:1px;background:#e7e5e4;margin-bottom:8px"></div>
    <div style="display:flex;justify-content:space-between;font-weight:600;font-size:.93rem"><span>Net</span><span class="num" style="color:${netColor}">${net>=0?'+':'-'}${fmt(Math.abs(net))}</span></div>
    <p style="font-size:.72rem;color:var(--text-muted);margin-top:6px">${net>0.004?"You're owed money overall — this will record it as income.":net<-0.004?'You owe money overall — this will record it as an expense.':"You're exactly settled — no money needs to move."}</p>`;
  setDateVal('settle-date',today());
  fillSettleAccOpts();
  document.getElementById('settle-hint').textContent=Math.abs(net)>0.004
    ?'This will record the net amount as an income/expense in the selected account and mark all outstanding split entries as settled.'
    :'This will just mark all outstanding split entries as settled — no money needs to move.';
  openModal('modal-settle');
}

function confirmSettle(){
  const{net,pending}=computeSplitwiseBalance();
  if(pending<=0.004){toast('Nothing to settle');closeModal('modal-settle');return;}
  const date=document.getElementById('settle-date').value;
  if(!date){fieldError('settle-date','Select a settlement date');return;}
  const accKey=document.getElementById('settle-acc').value;
  const isCash=accKey==='cash';
  const bankId=isCash?null:accKey.split(':')[1];

  if(Math.abs(net)>0.004){
    if(!state.categories.expense.includes('Settlement'))state.categories.expense.push('Settlement');
    if(!state.categories.income.includes('Settlement'))state.categories.income.push('Settlement');
    if(net>0){
      state.transactions.push({id:uid(),date,type:'income',amount:Math.abs(net),destType:isCash?'cash':'bank',destId:isCash?'cash':bankId,category:'Settlement',desc:'Splitwise settlement',splitSettle:'received',settled:true});
    }else{
      state.transactions.push({id:uid(),date,type:'expense',amount:Math.abs(net),myShare:0,acType:isCash?'cash':'bank',acId:isCash?'cash':bankId,category:'Settlement',desc:'Splitwise settlement',splitSettle:'paid',settled:true});
    }
  }
  state.transactions.forEach(t=>{
    if((t.type==='expense'&&t.shared&&!t.settled)||(t.splitSettle&&!t.settled))t.settled=true;
  });
  saveState();closeModal('modal-settle');rebuildAll();
  toast(Math.abs(net)>0.004?`Settled — ${net>0?'income':'expense'} of ${fmt(Math.abs(net))} recorded`:'All settled — no money moved');
}

/* ── Account Modal ────────────────────────────────────────── */
let _editAcType=null, _editAcId=null;

function _configModal(type, isEdit){
  document.getElementById('ac-type').value=type;
  const isCash=type==='cash', isBank=type==='bank', isCC=type==='cc';
  document.getElementById('ac-name-lbl').textContent=isBank?'Account Name':isCC?'Card Name':'';
  document.getElementById('ac-name').placeholder=isBank?'e.g. HDFC Savings':isCC?'e.g. ICICI Amazon Pay':'';
  document.getElementById('ac-bal-wrap').classList.toggle('hidden', isCC||isCash);
  ['ac-lim-wrap','ac-due-wrap','ac-duedate-wrap'].forEach(id=>document.getElementById(id).classList.toggle('hidden',!isCC));
  document.getElementById('ac-nw-wrap').classList.toggle('hidden',!isBank);
  document.getElementById('ac-default-wrap').classList.toggle('hidden',isCash);
  document.getElementById('ac-default-lbl').textContent=isCC?'Default card when logging transactions':'Default bank account when logging transactions';
  if(isCash){
    document.getElementById('ac-bal-wrap').classList.remove('hidden');
    document.getElementById('ac-bal-lbl').textContent='Cash Balance (INR)';
    document.getElementById('ac-name').closest('div').classList.add('hidden');
  } else {
    document.getElementById('ac-bal-lbl').textContent='Starting Balance (INR)';
    document.getElementById('ac-name').closest('div').classList.remove('hidden');
  }
  const label = isCash?'Edit Cash Balance': isEdit?(isBank?'Edit Bank Account':'Edit Credit Card'):(isBank?'Add Bank Account':'Add Credit Card');
  document.getElementById('modal-ac-title').textContent=label;
  document.getElementById('ac-save-btn').textContent=isEdit?'Save Changes':'Add';
}

/* Credit limit: own, or shared with another card (that card holds the limit) */
function _fillLimitShare(editId){
  const sel=document.getElementById('ac-limshare');
  const me=editId?state.cards.find(x=>x.id===editId):null;
  const sharers=editId?state.cards.filter(x=>x.limitShareWith===editId&&x.id!==editId):[];
  const roots=state.cards.filter(x=>x.id!==editId&&!x.limitShareWith);
  sel.innerHTML='<option value="">Own limit</option>'+roots.map(x=>`<option value="${x.id}">Shared with ${esc(x.name)}</option>`).join('');
  sel.value=me&&me.limitShareWith&&roots.some(x=>x.id===me.limitShareWith)?me.limitShareWith:'';
  // A card that others share from keeps its own limit (it holds the shared one)
  sel.disabled=sharers.length>0;
  sel.dataset.sharers=sharers.map(x=>x.name).join(', ');
  toggleLimitShare();
}
function toggleLimitShare(){
  const sel=document.getElementById('ac-limshare'),hint=document.getElementById('ac-limshare-hint');
  const root=sel.value?state.cards.find(x=>x.id===sel.value):null;
  document.getElementById('ac-lim-own').classList.toggle('hidden',!!root);
  if(root){
    const lim=Number(root.limit)||0;
    hint.textContent=`Uses ${root.name}'s credit limit${lim?` of ${fmt(lim)}`:''}. Spends on both cards count against it. Set or change the amount on ${root.name}.`;
  }else if(sel.dataset.sharers){
    hint.textContent=`Shared with ${sel.dataset.sharers}: this limit covers all of them.`;
  }else hint.textContent=state.cards.length>(_editAcId?1:0)?'Pick a card here if this one shares its credit limit (e.g. two cards on the same bank account).':'';
}

function toggleAutoDebitFields(){
  const on=document.getElementById('ac-ad-on').checked;
  document.getElementById('ac-ad-fields').classList.toggle('hidden',!on);
  document.getElementById('ac-ad-fixed-wrap').classList.toggle('hidden',!on||document.getElementById('ac-ad-mode').value!=='fixed');
}
function _fillAutoDebitForm(ad){
  const sel=document.getElementById('ac-ad-bank');
  sel.innerHTML=state.banks.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('')||'<option value="">No banks added</option>';
  ad=ad||{};
  document.getElementById('ac-ad-on').checked=!!ad.enabled;
  if(ad.bankId)sel.value=ad.bankId;
  document.getElementById('ac-ad-day').value=ad.day||'';
  document.getElementById('ac-ad-mode').value=ad.mode||'total';
  document.getElementById('ac-ad-fixed').value=ad.fixedAmount||'';
  toggleAutoDebitFields();
}

function openAddModal(type){
  _editAcType=null; _editAcId=null;
  ['ac-name','ac-bal','ac-lim','ac-due','ac-dueday','ac-billday','ac-reminddays'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('ac-include-nw').checked=true;
  document.getElementById('ac-default').checked=false;
  _fillAutoDebitForm(null);
  if(type==='cc')_fillLimitShare(null);
  _configModal(type, false);
  openModal('modal-ac');
}

function openEditModal(type, id){
  _editAcType=type; _editAcId=id;
  ['ac-name','ac-bal','ac-lim','ac-due','ac-dueday','ac-billday','ac-reminddays'].forEach(el=>document.getElementById(el).value='');
  document.getElementById('ac-include-nw').checked=true;
  const defs=state.defaultAccounts||{};
  document.getElementById('ac-default').checked=(type==='bank'&&defs.bank===id)||(type==='cc'&&defs.card===id);
  _fillAutoDebitForm(null);
  if(type==='cc')_fillLimitShare(id);
  _configModal(type, true);
  if(type==='bank'){
    const b=state.banks.find(x=>x.id===id);
    if(!b)return;
    document.getElementById('ac-name').value=b.name;
    document.getElementById('ac-bal').value=b.startBalance||'';
    document.getElementById('ac-include-nw').checked=b.includeInNetWorth!==false;
  } else if(type==='cc'){
    const c=state.cards.find(x=>x.id===id);
    if(!c)return;
    document.getElementById('ac-name').value=c.name;
    document.getElementById('ac-lim').value=c.limit||'';
    document.getElementById('ac-due').value=c.startDue||'';
    document.getElementById('ac-dueday').value=c.dueDay||'';
    document.getElementById('ac-billday').value=c.billDay||'';
    document.getElementById('ac-reminddays').value=c.remindDays||'';
    _fillAutoDebitForm(c.autoDebit);
  } else if(type==='cash'){
    document.getElementById('ac-bal').value=state.cash.startBalance||'';
  }
  openModal('modal-ac');
}

function saveAccount(){
  const type=document.getElementById('ac-type').value;
  const isEdit=!!_editAcId;
  const defsBefore=JSON.stringify(state.defaultAccounts||{});
  const name=document.getElementById('ac-name').value.trim();
  if(type!=='cash'&&!name){fieldError('ac-name','Enter a name');return;}

  if(type==='bank'){
    const bal=Number(document.getElementById('ac-bal').value)||0;
    const includeInNetWorth=document.getElementById('ac-include-nw').checked;
    const bankId=isEdit?_editAcId:uid();
    if(isEdit){
      const b=state.banks.find(x=>x.id===_editAcId);
      if(b){b.name=name;b.startBalance=bal;b.includeInNetWorth=includeInNetWorth;}
    } else {
      state.banks.push({id:bankId,name,startBalance:bal,includeInNetWorth});
    }
    setDefaultAccount('bank',bankId,document.getElementById('ac-default').checked);
  } else if(type==='cc'){
    const obj={name,limit:Number(document.getElementById('ac-lim').value)||0,startDue:Number(document.getElementById('ac-due').value)||0,dueDay:Number(document.getElementById('ac-dueday').value)||0,billDay:Math.floor(Number(document.getElementById('ac-billday').value))||0,remindDays:Number(document.getElementById('ac-reminddays').value)||5};
    const prev=isEdit?state.cards.find(x=>x.id===_editAcId):null;
    const prevAd=(prev&&prev.autoDebit)||{};
    const adOn=document.getElementById('ac-ad-on').checked;
    const adBank=document.getElementById('ac-ad-bank').value;
    const adDay=Math.floor(Number(document.getElementById('ac-ad-day').value))||obj.dueDay;
    const adMode=document.getElementById('ac-ad-mode').value==='fixed'?'fixed':'total';
    const adFixed=Number(document.getElementById('ac-ad-fixed').value)||0;
    const shareSel=document.getElementById('ac-limshare');
    const shareWith=shareSel.disabled?'':shareSel.value;
    if(shareWith&&!state.cards.some(x=>x.id===shareWith&&x.id!==_editAcId&&!x.limitShareWith)){fieldError('ac-limshare','That card shares another limit; pick a different one');return;}
    obj.limitShareWith=shareWith;
    if(obj.billDay&&(obj.billDay<1||obj.billDay>31)){fieldError('ac-billday','Enter a billing day between 1 and 31');return;}
    if(obj.billDay&&obj.dueDay&&obj.billDay===obj.dueDay){fieldError('ac-billday','The billing day must differ from the due day');return;}
    if(adOn){
      if(!state.banks.some(b=>b.id===adBank)){fieldError('ac-ad-bank','Choose a bank account for auto-debit');return;}
      if(adDay<1||adDay>31){fieldError('ac-ad-day','Enter an auto-debit day between 1 and 31');return;}
      if(adMode==='fixed'&&adFixed<=0){fieldError('ac-ad-fixed','Enter a fixed auto-debit amount');return;}
    }
    // Only reset lastRunDate when the schedule actually changes, so editing the
    // card name doesn't re-trigger a debit. A new schedule starts from today.
    const sameSchedule=prevAd.enabled&&adOn&&prevAd.bankId===adBank&&prevAd.day===adDay;
    const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);
    obj.autoDebit={enabled:adOn,bankId:adOn?adBank:'',day:adOn?adDay:0,mode:adMode,fixedAmount:adFixed,
      lastRunDate:sameSchedule?(prevAd.lastRunDate||dateToStr(yesterday)):dateToStr(yesterday)};
    const cardId=isEdit?_editAcId:uid();
    if(isEdit){
      const ci=state.cards.findIndex(x=>x.id===_editAcId);
      if(ci>=0)state.cards[ci]={...state.cards[ci],...obj};
    } else {
      state.cards.push({id:cardId,...obj,createdAt:today()});
    }
    setDefaultAccount('card',cardId,document.getElementById('ac-default').checked);
  } else if(type==='cash'){
    state.cash.startBalance=Number(document.getElementById('ac-bal').value)||0;
  }

  const defsAfter=JSON.stringify(state.defaultAccounts||{});
  // A newly chosen default shows in the entry forms right away (otherwise they keep the current pick)
  if(defsAfter!==defsBefore)['e-inst','i-inst'].forEach(id=>{const el=document.getElementById(id);if(el)delete el.dataset.ty;});
  saveState();closeModal('modal-ac');
  fillExpInst();fillIncInst();fillTransferOpts();renderSidebar();
  const label=type==='cash'?'Cash balance':type==='bank'?'Bank account':'Credit card';
  toast(`${label} ${isEdit?'updated':'added'}`);
}

/* Turn the default bank / card on for id, or off if it was id */
function setDefaultAccount(kind,id,on){
  const d=state.defaultAccounts=state.defaultAccounts||{bank:'',card:''};
  if(on)d[kind]=id;else if(d[kind]===id)d[kind]='';
}

function confirmDeleteAccount(type, id){
  let name='';
  if(type==='bank'){const b=state.banks.find(x=>x.id===id);name=b?b.name:'account';}
  else if(type==='cc'){const c=state.cards.find(x=>x.id===id);name=c?c.name:'card';}
  const key=type==='bank'?'bank:'+id:'cc:'+id;
  const used=state.transactions.filter(t=>t.acId===id||t.destId===id||t.fromKey===key||t.toKey===key||t.sourceKey===key||t.destKey===key).length;
  prepConfirm(type==='cc'?'Delete credit card?':'Delete bank account?',type==='cc'?'Delete card':'Delete account');
  document.getElementById('confirm-body').textContent=used
    ?`Delete "${name}"? ${used} transaction${used>1?'s':''} use this account. They stay in the log, but their amounts will no longer count in any balance. You can undo this right after.`
    :`Delete "${name}"? You can undo this right after.`;
  if(type==='cc'&&state.cards.some(x=>x.limitShareWith===id))document.getElementById('confirm-body').textContent+=' Cards that share its credit limit go back to their own limit.';
  document.getElementById('confirm-ok-btn').onclick=()=>{
    let removed=null;
    // Cards whose auto-debit pointed at a deleted bank are switched off (restored on undo)
    const disabledAd=[];
    if(type==='bank'){
      removed=state.banks.find(x=>x.id===id);state.banks=state.banks.filter(x=>x.id!==id);
      state.cards.forEach(c=>{if(c.autoDebit&&c.autoDebit.enabled&&c.autoDebit.bankId===id){c.autoDebit.enabled=false;disabledAd.push(c);}});
    }
    else if(type==='cc'){removed=state.cards.find(x=>x.id===id);state.cards=state.cards.filter(x=>x.id!==id);}
    saveState();rebuildAll();
    const adNote=disabledAd.length?` Auto-debit turned off for ${disabledAd.map(c=>c.name).join(', ')}.`:'';
    if(removed)showUndoToast('Account deleted.'+adNote,()=>{
      if(type==='bank')state.banks.push(removed);else state.cards.push(removed);
      disabledAd.forEach(c=>{c.autoDebit.enabled=true;});
      saveState();rebuildAll();toast('Restored');
    });
    closeModal('modal-confirm');
  };
  openModal('modal-confirm');
}