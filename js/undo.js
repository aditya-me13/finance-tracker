/* ── Undo history (Ctrl/Cmd+Z) ───────────────────────────────────────────────
   Every user save records what it changed: the previous copy of each item (by id) it added,
   edited or removed, and the previous value of each other field. Ctrl/Cmd+Z puts back exactly
   those items and fields from the newest step, so changes synced in from another device in the
   meantime are left alone. Steps expire after UNDO_WINDOW_MS. History lives in memory only:
   a reload or sign-out clears it. Uses the diff helpers from js/sync.js. */
const UNDO_WINDOW_MS=2*60*1000;
const UNDO_MAX_STEPS=50;
let _undoStack=[];   // [{at, colls:{coll:{id:{item|null, idx}}}, fields:{field:prevValue}, n}]
let _undoMute=0;     // >0 while a restore runs, so the restore itself is not recorded

function undoMuted(fn){_undoMute++;try{return fn();}finally{_undoMute--;}}
function undoReset(){_undoStack=[];}
function _undoPrune(){
  const cutoff=Date.now()-UNDO_WINDOW_MS;
  _undoStack=_undoStack.filter(s=>s.at>=cutoff);
  if(_undoStack.length>UNDO_MAX_STEPS)_undoStack=_undoStack.slice(-UNDO_MAX_STEPS);
}
function undoLatestStep(){return _undoStack[_undoStack.length-1]||null;}
function undoForget(step){if(step)_undoStack=_undoStack.filter(s=>s!==step);}

/* Called by saveState() with the data as of the previous save and the data being saved */
function recordUndo(prev,cur){
  if(_undoMute||!prev)return;
  const step={at:Date.now(),colls:{},fields:{},n:0};
  SYNC_COLLS.forEach(c=>{
    const prevList=syncList(prev,c);
    const pm=new Map(),cm=new Map();
    prevList.forEach((x,i)=>{if(x&&x.id)pm.set(x.id,{x,i});});
    syncList(cur,c).forEach(x=>{if(x&&x.id)cm.set(x.id,x);});
    const ch={};
    cm.forEach((x,id)=>{
      const p=pm.get(id);
      if(!p)ch[id]={item:null};                                            // added: undo removes it
      else if(syncCanon(p.x)!==syncCanon(x))ch[id]={item:syncClone(p.x)}; // edited: undo restores it
    });
    pm.forEach((p,id)=>{if(!cm.has(id))ch[id]={item:syncClone(p.x),idx:p.i};}); // removed: undo re-adds it
    const k=Object.keys(ch).length;
    if(k){step.colls[c]=ch;step.n+=k;}
  });
  new Set([...syncFieldKeys(prev),...syncFieldKeys(cur)]).forEach(f=>{
    const a=syncGet(prev,f);
    if(syncCanon(a)!==syncCanon(syncGet(cur,f))){step.fields[f]=syncClone(a);step.n++;}
  });
  if(!step.n)return;
  _undoStack.push(step);
  _undoPrune();
}

function _undoApply(step){
  Object.keys(step.colls).forEach(c=>{
    const ch=step.colls[c];
    // Edited items go back in place, added ones are dropped, removed ones return at their old position
    const present=new Set();
    let list=[];
    syncList(state,c).forEach(x=>{
      const e=x&&x.id?ch[x.id]:undefined;
      if(!e){list.push(x);return;}
      present.add(x.id);
      if(e.item)list.push(syncClone(e.item));
    });
    Object.keys(ch).forEach(id=>{
      const e=ch[id];if(!e.item||present.has(id))return;
      const item=syncClone(e.item);
      if(typeof e.idx==='number'&&e.idx<=list.length)list.splice(e.idx,0,item);
      else list.push(item);
    });
    syncSet(state,c,list);
  });
  Object.keys(step.fields).forEach(f=>syncSet(state,f,syncClone(step.fields[f])));
}

function _undoSummary(step){
  const names={transactions:'transaction','investments.holdings':'holding','investments.accounts':'investment account',
    banks:'bank account',cards:'card',loans:'loan',recurring:'recurring entry'};
  const parts=[];
  Object.keys(step.colls).forEach(c=>{
    const n=Object.keys(step.colls[c]).length;
    const w=names[c]||'item';
    parts.push(`${n} ${w}${n>1?'s':''}`);
  });
  if(Object.keys(step.fields).length)parts.push('settings');
  return parts.slice(0,3).join(', ');
}

function undoLast(){
  _undoPrune();
  const step=_undoStack.pop();
  if(!step){toast('Nothing to undo — only changes from the last 2 minutes can be undone');return;}
  undoMuted(()=>{
    _undoApply(step);
    normalizeState();
    saveState();
  });
  if(typeof bulkSelectedIds!=='undefined')bulkSelectedIds.clear();
  rebuildAll();
  toast(`Undone — reverted changes to ${_undoSummary(step)}`);
}
