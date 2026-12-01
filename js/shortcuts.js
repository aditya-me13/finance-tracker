/* ── Keyboard Shortcuts ───────────────────────────────────── */
function isTypingContext(el){
  if(!el)return false;
  const tag=el.tagName;
  return tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||el.isContentEditable;
}
function anyModalOpen(){
  return document.querySelector('.mo:not(.hidden):not(#auth-gate)')!==null;
}
function closeTopModal(){
  const openModals=document.querySelectorAll('.mo:not(.hidden):not(#auth-gate)');
  if(!openModals.length)return false;
  closeModal(openModals[openModals.length-1].id);
  return true;
}
document.addEventListener('keydown',e=>{
  // Escape always closes the top-most open modal, regardless of focus context
  if(e.key==='Escape'){
    if(closeTopModal()||(typeof closeAnDrill==='function'&&closeAnDrill()))e.preventDefault();
    return;
  }
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='b'||e.key==='B')){
    if(!document.getElementById('auth-gate').classList.contains('hidden')||anyModalOpen())return;
    e.preventDefault();if(!e.repeat)toggleSidebar();return;
  }
  // Ctrl/Cmd+Z: undo the last change made in the last 2 minutes. Inside a text field the
  // browser's own text undo applies instead; Shift (redo) is left alone.
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='z'||e.key==='Z')){
    if(!document.getElementById('auth-gate').classList.contains('hidden')||anyModalOpen())return;
    if(isTypingContext(e.target))return;
    e.preventDefault();if(!e.repeat)undoLast();return;
  }
  // Ignore other shortcuts while typing in a field or while a modal is open
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(!document.getElementById('auth-gate').classList.contains('hidden'))return;
  if(isTypingContext(e.target)||(e.target.closest&&e.target.closest('#calc-box')))return;
  if(anyModalOpen())return;
  if(e.key==='n'||e.key==='N'){
    e.preventDefault();
    switchView('dashboard');
    setTxn('expense');
    const amtField=document.getElementById('e-amt');
    if(amtField){amtField.focus();if(amtField.select)amtField.select();}
  }else if(e.key==='/'){
    e.preventDefault();
    switchView('dashboard');
    switchTab('log');
    const searchField=document.getElementById('txn-filter-search');
    if(searchField)searchField.focus();
  }
});
