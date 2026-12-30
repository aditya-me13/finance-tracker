/* ── Command palette (Ctrl/⌘+K, or the search button in the top bar) ──
   One box to jump to any page, analytics tab or card, run an action, or find a transaction.
   ↑ / ↓ move, Enter opens, Esc closes. Typing filters: every word must appear (in any order). */
const CMD_CARDS=[ // analytics cards: [element inside the card, title, tab]
  ['an-runway','Financial runway','overview'],['an-composition','Net worth composition','overview'],['an-alloc','Where your income goes','overview'],
  ['an-networth','Net worth trend','overview'],['an-savings-content','Savings rate','overview'],
  ['an-cal','Spending calendar','spending'],['an-classes','Fixed vs variable','spending'],['an-weekday','Weekday vs weekend','spending'],['an-catchg','Category changes','spending'],
  ['an-commit','Recurring commitments','spending'],['an-bva','Budget vs actual','spending'],['an-trend','Daily spending','spending'],['an-top-cats','Top categories','spending'],['an-hist','Spending by payment mode','spending'],
  ['an-burn','Budget burn rate','cashflow'],['an-catbud','Category budgets','cashflow'],['an-exp-donut','Expenses by category','cashflow'],['an-inc-donut','Income by source','cashflow'],['an-cashflow','Monthly cash flow','cashflow'],
  ['an-banks','Bank accounts & cash','accounts'],['an-cards','Credit cards','accounts'],['an-roommates','Roommate balance','accounts'],
  ['an-fire','Financial independence (FIRE)','wealth','retire'],['an-waterfall','What changed your net worth','wealth'],['an-portfolio','Portfolio: money in vs growth','wealth'],
];
const CMD_TAB_NAME={overview:'Overview',spending:'Spending',cashflow:'Cash Flow',accounts:'Accounts',wealth:'Wealth'};
function cmdCommands(){
  const L=[],add=(group,label,run,o={})=>L.push({group,label,run,keys:o.keys||'',kw:o.kw||'',card:!!o.card});
  add('Go to','Dashboard',()=>switchView('dashboard'),{keys:'1',kw:'home transactions log'});
  add('Go to','Investments',()=>switchView('invest'),{keys:'2',kw:'holdings portfolio stocks mutual funds'});
  add('Go to','Analytics',()=>switchView('analytics'),{keys:'3',kw:'charts reports'});
  AN_TABS.forEach(t=>add('Go to',`Analytics › ${CMD_TAB_NAME[t]}`,()=>{switchView('analytics');setAnTab(t);},{kw:'tab'}));
  add('Add','Quick add: type or say an entry',()=>qaOpen(),{keys:'Q',kw:'voice speak sentence quick'});
  add('Add','New expense',()=>scAdd('expense'),{keys:'N',kw:'spend pay add'});
  add('Add','New income',()=>scAdd('income'),{keys:'I',kw:'salary receive add'});
  add('Add','New transfer',()=>scAdd('transfer'),{keys:'T',kw:'move card bill add'});
  add('Actions','Search transactions in the log',()=>{switchView('dashboard');switchTab('log');const s=document.getElementById('txn-filter-search');if(s)s.focus();},{keys:'/',kw:'find filter'});
  add('Actions','Edit budgets',()=>{switchView('dashboard');openBudgetModal();},{kw:'monthly category budget'});
  add('Actions','Manage recurring payments',()=>openRecurringModal(),{kw:'subscriptions rules'});
  add('Actions','Classify categories (fixed / essential / discretionary)',()=>openCatClassModal(),{kw:'analytics class'});
  add('Actions','Settle up with roommates',()=>openSettleModal(),{kw:'splitwise split roommate'});
  add('Actions','Record a roommate payment',()=>openSplitPayModal(),{kw:'splitwise split roommate paid received'});
  add('Actions','Add bank account',()=>openAddModal('bank'),{kw:'account new'});
  add('Actions','Add credit card',()=>openAddModal('cc'),{kw:'card new'});
  add('Actions','Add loan',()=>openLoanModal(),{kw:'emi new'});
  add('Actions','Add investment account',()=>{switchView('invest');openInvAccModal();},{kw:'demat broker new'});
  add('Actions','Refresh prices',()=>{switchView('invest');refreshAllPrices();},{keys:'R',kw:'nav stock update'});
  add('Actions','Export backup (.json)',()=>exportData(),{kw:'download save data'});
  add('Actions','Import from backup…',()=>document.getElementById('import-file').click(),{kw:'restore upload data'});
  add('View','Show / hide sidebar',()=>toggleSidebar(),{keys:'S',kw:'panel'});
  add('View','Dark / light mode',()=>toggleTheme(),{keys:'D',kw:'theme night'});
  add('View','Calculator',()=>scCalc(),{keys:'C',kw:'calc'});
  add('View','Keyboard shortcuts',()=>openShortcutsHelp(),{keys:'?',kw:'help keys'});
  if(typeof qmPref==='function')add('View',qmPref()==='on'?'Turn off smart categories (on-device model)':`Turn on smart categories (on-device model, ${QM_MB} MB once)`,()=>{qmSetPref(qmPref()==='on'?'off':'on');toast(qmPref()==='on'?'Getting the category model ready…':'Smart categories off');},{kw:'ai model quick entry category download offline'});
  CMD_CARDS.forEach(([id,title,tab,kw])=>add('Analytics cards',title,()=>cmdShowCard(id,tab),{kw:`analytics ${CMD_TAB_NAME[tab]} ${kw||''}`,card:true}));
  return L;
}
/* Open an analytics card: its tab, scrolled into view, briefly outlined */
function cmdShowCard(id,tab){
  switchView('analytics');setAnTab(tab);
  const el=document.getElementById(id),card=el&&el.closest('.card');if(!card)return; // the tab renders synchronously
  card.scrollIntoView({block:'start',behavior:'smooth'});cmdFlash(card);
}
function cmdFlash(el){el.classList.remove('cmd-flash');void el.offsetWidth;el.classList.add('cmd-flash');setTimeout(()=>el.classList.remove('cmd-flash'),1700);}
/* A transaction: its month in the log, scrolled to and highlighted (filters are cleared only if they hide it) */
function cmdShowTxn(id){
  const t=state.transactions.find(x=>x.id===id);if(!t)return;
  switchView('dashboard');switchTab('log');
  if(viewMode==='fy')setViewMode('month');
  const sel=document.getElementById('month-sel'),mk=mkOf(t.date);
  if(sel.value!==mk&&[...sel.options].some(o=>o.value===mk)){sel.value=mk;onMonthChange();}
  const find=()=>document.querySelector(`#txn-list .txnrow[data-id="${CSS.escape(id)}"]`);
  if(!find())clearTxnFilter();
  const row=find(); // the log re-renders synchronously
  if(!row){toast(`It's in ${mkLabel(mk)}`);return;}
  row.scrollIntoView({block:'center',behavior:'smooth'});cmdFlash(row);
}
const CMD_TXN_TYPES={expense:'Expense',income:'Income',transfer:'Transfer',invest:'Investment',divest:'Sale'};
function cmdTxnMatches(q){
  if(q.length<2)return[];
  const words=q.toLowerCase().split(/\s+/).filter(Boolean);
  const numQ=q.replace(/[₹,\s]/g,'');const isNum=/^\d+(\.\d+)?$/.test(numQ);
  const text=t=>`${t.desc||''} ${t.note||''} ${t.name||''} ${t.category||''} ${CMD_TXN_TYPES[t.type]||''} ${fmtDMY(t.date)} ${(t.tags||[]).join(' ')}`.toLowerCase();
  return state.transactions.filter(t=>{
    if(!CMD_TXN_TYPES[t.type])return false;
    if(isNum){const a=Number(t.amount)||0;return Math.abs(a-Number(numQ))<1||(numQ.length>=3&&String(Math.floor(a)).startsWith(numQ));}
    const s=text(t);return words.every(w=>s.includes(w));
  }).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8)
    .map(t=>({group:'Transactions',label:t.desc||t.name||t.note||t.category||CMD_TXN_TYPES[t.type],
      sub:`${CMD_TXN_TYPES[t.type]}${t.category&&(t.desc||t.name)?' · '+t.category:''} · ${fmtDMY(t.date)}`,amt:Number(t.amount)||0,type:t.type,run:()=>cmdShowTxn(t.id)}));
}
/* "450 coffee hdfc yesterday": the top result opens Quick add with it (js/quick-add.js), to check before it fills the form */
function cmdEntryItem(q){
  if(typeof qeParse!=='function'||!q||!qeLooksLikeEntry(q))return[];
  const p=qeParse(q);if(!(p.amount>0))return[];
  const informative=p.category||p.account||p.desc||p.type!=='expense'||p.split;if(!informative)return[];
  const bits=[fmt(p.amount),p.type==='transfer'?`${qeAcctName(p.from)||'?'} → ${qeAcctName(p.to)||'?'}`:p.category||'',p.type!=='transfer'&&p.account?qeAcctName(p.account):'',p.dateWord||'',p.type!=='transfer'&&p.spread>1?`over ${p.spread} months`:''].filter(Boolean);
  return[{group:'Add',label:`Add ${p.type} · ${bits.join(' · ')}`,sub:p.desc?`"${p.desc}"${p.missing.length?` · needs ${p.missing.join(', ')}`:''}`:p.missing.length?`needs ${p.missing.join(', ')}`:'Opens Quick add to check, then fills the form',run:()=>qaOpen(q)}];
}
let _cmdItems=[],_cmdActive=0;
function cmdSearch(q){
  const words=q.toLowerCase().split(/\s+/).filter(Boolean);
  const ql=q.trim().toLowerCase();
  const all=cmdCommands();
  let cmds;
  if(!words.length)cmds=all.filter(c=>!c.card);
  else cmds=all.map((c,i)=>{const s=`${c.label} ${c.group} ${c.kw}`.toLowerCase();if(!words.every(w=>s.includes(w)))return null;
      const l=c.label.toLowerCase();return{c,score:l.startsWith(ql)?0:l.split(/[\s›(/]+/).some(w=>w.startsWith(words[0]))?1:2,i};})
    .filter(Boolean).sort((a,b)=>a.score-b.score||a.i-b.i).map(x=>x.c);
  return cmdEntryItem(q.trim()).concat(cmds.slice(0,words.length?12:40),cmdTxnMatches(q.trim()));
}
function cmdMark(label,q){
  const l=esc(label),w=q.trim().split(/\s+/)[0];if(!w)return l;
  const i=label.toLowerCase().indexOf(w.toLowerCase());if(i<0)return l;
  return esc(label.slice(0,i))+'<mark>'+esc(label.slice(i,i+w.length))+'</mark>'+esc(label.slice(i+w.length));
}
function cmdRender(){
  const q=document.getElementById('cmd-input').value;
  _cmdItems=cmdSearch(q);_cmdActive=Math.min(_cmdActive,Math.max(0,_cmdItems.length-1));
  const list=document.getElementById('cmd-list');let html='',last='';
  _cmdItems.forEach((it,i)=>{
    if(it.group!==last){html+=`<div class="cmd-group" role="presentation">${esc(it.group)}</div>`;last=it.group;}
    const right=it.amt!==undefined?`<span class="cmd-amt num" style="color:${it.type==='income'||it.type==='divest'?'#166534':it.type==='expense'?'#dc2626':'#57534e'}">${fmt(it.amt)}</span>`:it.keys?`<kbd>${esc(it.keys)}</kbd>`:'';
    html+=`<div class="cmd-item${i===_cmdActive?' on':''}" role="option" id="cmd-opt-${i}" aria-selected="${i===_cmdActive}" data-i="${i}">
      <span class="cmd-lbl">${cmdMark(it.label,q)}${it.sub?`<small>${esc(it.sub)}</small>`:''}</span>${right}</div>`;
  });
  list.innerHTML=html||`<div class="cmd-empty">Nothing matches "${esc(q)}"</div>`;
  const inp=document.getElementById('cmd-input');
  if(_cmdItems.length)inp.setAttribute('aria-activedescendant',`cmd-opt-${_cmdActive}`);else inp.removeAttribute('aria-activedescendant');
}
function cmdMove(d){
  if(!_cmdItems.length)return;
  _cmdActive=(_cmdActive+d+_cmdItems.length)%_cmdItems.length;
  document.querySelectorAll('#cmd-list .cmd-item').forEach(el=>{const on=Number(el.dataset.i)===_cmdActive;el.classList.toggle('on',on);el.setAttribute('aria-selected',String(on));});
  document.getElementById('cmd-input').setAttribute('aria-activedescendant',`cmd-opt-${_cmdActive}`);
  const el=document.getElementById(`cmd-opt-${_cmdActive}`);if(el)el.scrollIntoView({block:'nearest'});
}
function cmdRun(i){
  const it=_cmdItems[i];if(!it)return;
  closeModal('modal-cmd');
  it.run();
}
function openCmd(){
  const inp=document.getElementById('cmd-input');inp.value='';_cmdActive=0;cmdRender();
  openModal('modal-cmd');
}
(function(){
  const k=document.querySelector('.cmd-btn-k');if(k)k.textContent=SC_MOD==='⌘'?'⌘K':'Ctrl K';
  const inp=document.getElementById('cmd-input'),list=document.getElementById('cmd-list');if(!inp)return;
  inp.addEventListener('input',()=>{_cmdActive=0;cmdRender();list.scrollTop=0;});
  inp.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){e.preventDefault();cmdMove(1);}
    else if(e.key==='ArrowUp'){e.preventDefault();cmdMove(-1);}
    else if(e.key==='Enter'){e.preventDefault();cmdRun(_cmdActive);}
  });
  list.addEventListener('mousemove',e=>{const el=e.target.closest('.cmd-item');if(el&&Number(el.dataset.i)!==_cmdActive)cmdMove(Number(el.dataset.i)-_cmdActive);});
  list.addEventListener('click',e=>{const el=e.target.closest('.cmd-item');if(el)cmdRun(Number(el.dataset.i));});
})();
