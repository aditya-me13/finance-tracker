/* ── Keyboard Shortcuts ─────────────────────────────────────
   Single keys work only when you're not typing in a field, no dialog is open and you're signed in.
   SHORTCUTS drives both the keys below and the "Keyboard shortcuts" dialog (?), so they can't drift apart. */
const SC_MOD=/Mac|iPhone|iPad|iPod/.test(navigator.platform||navigator.userAgent)?'⌘':'Ctrl';
const SHORTCUTS=[
  {group:'Go to',items:[
    [['1'],'Dashboard'],[['2'],'Investments'],[['3'],'Analytics'],
    [['[',']'],'Previous / next tab','Analytics tabs · Transactions ↔ Quick Charts'],
    [['←','→'],'Previous / next month','Dashboard · a year in financial-year view'],
    [['Y'],'Month ↔ financial year','Dashboard']]},
  {group:'Add & find',items:[
    [['Q'],'Type or say an entry','"450 coffee hdfc yesterday"'],[['N'],'New expense'],[['I'],'New income'],[['T'],'New transfer'],[['/'],'Search transactions']]},
  {group:'View',items:[
    [['S'],'Show / hide sidebar',`also ${SC_MOD}+B`],[['D'],'Dark / light mode'],[['C'],'Calculator'],[['R'],'Refresh prices','Investments']]},
  {group:'Anywhere',items:[
    [[`${SC_MOD}+K`],'Search pages, actions, entries','the command palette'],[['?'],'Keyboard shortcuts'],[['Esc'],'Close a dialog or panel'],[[`${SC_MOD}+Z`],'Undo the last change']]},
];

function isTypingContext(el){
  if(!el)return false;
  const tag=el.tagName;
  return tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||el.isContentEditable;
}
function anyModalOpen(){
  return document.querySelector('.mo:not(.hidden):not(#auth-gate)')!==null;
}
/* Esc closes the dialog on top: the one opened most recently (a confirmation over the transaction editor,
   a date wheel over a form), not simply the last one in the page */
function closeTopModal(){
  const isOpen=id=>{const m=document.getElementById(id);return m&&id!=='auth-gate'&&!m.classList.contains('hidden');};
  for(let i=_modalReturnFocus.length-1;i>=0;i--){const id=_modalReturnFocus[i].id;if(isOpen(id)){closeModal(id);return true;}}
  const openModals=document.querySelectorAll('.mo:not(.hidden):not(#auth-gate)'); // opened without openModal
  if(!openModals.length)return false;
  closeModal(openModals[openModals.length-1].id);
  return true;
}
const scSignedOut=()=>!document.getElementById('auth-gate').classList.contains('hidden');

/* The dialog listing every shortcut */
function openShortcutsHelp(){
  const kbd=k=>`<kbd>${esc(k)}</kbd>`;
  document.getElementById('sc-list').innerHTML=SHORTCUTS.map(g=>`<div class="sc-group"><h4>${g.group}</h4>
    ${g.items.map(([keys,what,note])=>`<div class="sc-row"><span>${what}${note?`<small>${esc(note)}</small>`:''}</span><span class="sc-keys">${keys.map(kbd).join('')}</span></div>`).join('')}</div>`).join('');
  openModal('modal-shortcuts');
}

/* [ / ]: the tabs of the page you're on */
function scTab(step){
  if(activeView==='analytics'&&typeof setAnTab==='function'){
    const i=AN_TABS.indexOf(anTab);setAnTab(AN_TABS[(i+step+AN_TABS.length)%AN_TABS.length]);return true;
  }
  if(activeView==='dashboard'){switchTab(activeTab==='log'?'charts':'log');return true;}
  return false;
}
/* ← / →: the month (or financial year) the dashboard shows. The lists are newest first and hold the
   months that have entries, plus this one. */
function scMonth(step){
  if(activeView!=='dashboard')return false;
  const fy=viewMode==='fy',sel=document.getElementById(fy?'fy-sel':'month-sel');
  const i=sel.selectedIndex-step;
  if(i<0||i>=sel.options.length){toast(`No ${step<0?'earlier':'later'} ${fy?'year':'month'} with entries`);return true;}
  sel.selectedIndex=i;
  if(fy)onFYChange();else onMonthChange();
  return true;
}
/* N / I / T: the entry form on the dashboard, amount focused */
function scAdd(type){
  switchView('dashboard');setTxn(type);
  const f=document.getElementById({expense:'e-amt',income:'i-amt',transfer:'t-amt'}[type]);
  if(f){f.focus();if(f.select)f.select();}
}
/* C: the sidebar calculator (opens the sidebar first if it's hidden) */
function scCalc(){
  if(_shell().classList.contains('sb-collapsed'))setSidebarCollapsed(false);
  const box=document.getElementById('calc-box');if(!box)return;
  box.scrollIntoView({block:'nearest',behavior:'smooth'});calcBoxFocus();
}

document.addEventListener('keydown',e=>{
  // Escape always closes the top-most open modal, regardless of focus context
  if(e.key==='Escape'){
    if(closeTopModal()||(typeof closeAnDrill==='function'&&closeAnDrill()))e.preventDefault();
    return;
  }
  // Ctrl/Cmd+K: the command palette, from anywhere (also while typing); again closes it
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='k'||e.key==='K')){
    if(scSignedOut()||typeof openCmd!=='function')return;
    e.preventDefault();if(e.repeat)return;
    const m=document.getElementById('modal-cmd');
    if(m&&!m.classList.contains('hidden')){closeModal('modal-cmd');return;}
    if(anyModalOpen())return;
    openCmd();return;
  }
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='b'||e.key==='B')){
    if(scSignedOut()||anyModalOpen())return;
    e.preventDefault();if(!e.repeat)toggleSidebar();return;
  }
  // Ctrl/Cmd+Z: undo the last change made in the last 2 minutes. Inside a text field the
  // browser's own text undo applies instead; Shift (redo) is left alone.
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='z'||e.key==='Z')){
    if(scSignedOut()||anyModalOpen())return;
    if(isTypingContext(e.target))return;
    e.preventDefault();if(!e.repeat)undoLast();return;
  }
  // Single keys: never while typing in a field (or the calculator), with a modifier, or signed out
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(scSignedOut())return;
  if(isTypingContext(e.target)||(e.target.closest&&e.target.closest('#calc-box')))return;
  // ? opens the list, and closes it again
  if(e.key==='?'){
    const m=document.getElementById('modal-shortcuts');
    if(m&&!m.classList.contains('hidden')){e.preventDefault();closeModal('modal-shortcuts');return;}
    if(anyModalOpen()||e.repeat)return;
    e.preventDefault();openShortcutsHelp();return;
  }
  if(anyModalOpen())return;
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  // ← / → may repeat while held; leave them to controls that use arrows themselves
  if(k==='ArrowLeft'||k==='ArrowRight'){
    if(e.shiftKey||(e.target.closest&&e.target.closest('[role="tablist"],[role="slider"],[role="menu"],[role="radiogroup"]')))return;
    if(scMonth(k==='ArrowLeft'?-1:1))e.preventDefault();
    return;
  }
  if(e.repeat)return;
  if(e.shiftKey&&!/^[0-9]$/.test(k))return; // digits may need Shift on some keyboards (AZERTY)
  const act={
    '1':()=>switchView('dashboard'),'2':()=>switchView('invest'),'3':()=>switchView('analytics'),
    '[':()=>scTab(-1),']':()=>scTab(1),
    'y':()=>{if(activeView!=='dashboard')return false;setViewMode(viewMode==='fy'?'month':'fy');},
    'q':()=>{if(typeof qaOpen!=='function')return false;qaOpen();},
    'n':()=>scAdd('expense'),'i':()=>scAdd('income'),'t':()=>scAdd('transfer'),
    '/':()=>{switchView('dashboard');switchTab('log');const s=document.getElementById('txn-filter-search');if(s)s.focus();},
    's':()=>toggleSidebar(),'d':()=>toggleTheme(),'c':()=>scCalc(),
    'r':()=>{if(activeView!=='invest')return false;refreshAllPrices();},
  }[k];
  if(!act)return;
  if(act()!==false)e.preventDefault();
});
