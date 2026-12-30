/* Quick add benchmark: every sentence in cases.json through each way of reading it, every field scored.
   Ways of reading: the rules alone · rules + the 34 MB category model · each language model alone ·
   each language model checked by the rules (qeReconcile, what the app would do) · that + the 34 MB model.
   URL options (for unattended runs): ?auto=1&set=quick|full&models=0,2|none&emb=0|1&wasm=1&log=1&today=YYYY-MM-DD */
const EV_Q=new URLSearchParams(location.search);
const EV_BAR={amount:.99,type:.95,date:.95,account:.92,split:.90,category:.85}; // the pass bar from the plan
const EV_FIELDS=[['all','Whole entry'],['amount','Amount'],['type','Type'],['category','Category'],['account','Account'],['date','Date'],['split','Split'],['spread','Spread']];
const evSpr=p=>p.spreadWant===false||!p.spreadWant&&!p.spread?1:p.spread||null; // months it is spread over (1 = this month only, null = asked)
const EV_SECS=3; // seconds a sentence on the phone, at most
let EV={main:null,hold:null,data:null,dev:null,res:null,stop:false,busy:false};
const EV_SETS={quick:'quick set',full:'full set',hold:'held-out set'};
const $=id=>document.getElementById(id);
const evLog=s=>{if(EV_Q.get('log')==='1')fetch('/log',{method:'POST',body:s}).catch(()=>{});};
const evClone=o=>JSON.parse(JSON.stringify(o));
const evPct=(a,n)=>n?Math.round(a/n*100):null;
const evMed=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.floor((s.length-1)/2)];};
const evP90=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.ceil(s.length*.9)-1)];};
const evS=ms=>ms==null?'–':(ms/1000).toFixed(ms<10000?2:1);

/* ── The right answers ── */
// the dates a case accepts: "-1" yesterday · "5/12" the last 5 Dec · "wd:mon" the last Monday · "lastwd:fri" · "dom:3" the last 3rd
function evDates(code){
  const t=today(),wd=new Date(t+'T00:00:00').getDay();let m;
  if(/^-?\d+$/.test(code))return[aeAddDays(t,Number(code))];
  if((m=code.match(/^(\d{1,2})\/(\d{1,2})$/))){const y=Number(t.slice(0,4));let iso=`${y}-${pad(m[2])}-${pad(m[1])}`;if(iso>t)iso=`${y-1}${iso.slice(4)}`;return[iso];}
  if((m=code.match(/^(last)?wd:(\w+)$/))){
    const W={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6}[m[2]];let back=(wd-W+7)%7;const out=[];
    if(m[1]){if(!back)back=7;out.push(aeAddDays(t,-back));const mon=aeAddDays(t,-((wd+6)%7));out.push(aeAddDays(mon,-7+(W+6)%7));} // the latest one, or last week's
    else{out.push(aeAddDays(t,-back));if(!back)out.push(aeAddDays(t,-7));}
    return[...new Set(out)];
  }
  if((m=code.match(/^dom:(\d+)$/))){const d=Number(m[1]);if(d<=Number(t.slice(8)))return[t.slice(0,8)+pad(d)];
    const x=new Date(t+'T00:00:00');x.setDate(1);x.setMonth(x.getMonth()-1);x.setDate(d);return[dateToStr(x)];}
  return[t];
}
// {field: right?} for the fields this sentence says something about (split: every expense; none expected = none given)
function evScore(c,p){
  const e=c.e,s={};
  s.amount=p.amount!=null&&Math.abs(p.amount-e.amt)<0.005;
  s.type=p.type===e.ty;
  if(e.cat)s.category=p.category===e.cat;
  if(e.ty==='transfer'){if(e.from||e.to)s.account=p.type==='transfer'&&p.from===e.from&&p.to===e.to;}
  else if(e.acct)s.account=p.account===e.acct;
  s.date=evDates(e.d||'0').includes(p.date||today());
  if(e.ty==='expense')s.split=e.sp?!!(p.split&&p.split.mode===(e.sp.m==='o'?'owed':'fronted')&&p.split.share!=null&&Math.abs(p.split.share-e.sp.s)<0.5):!p.split;
  if(e.ty!=='transfer')s.spread=evSpr(p)===(e.spr||1); // every entry: nothing said = this month only
  s.all=Object.values(s).every(Boolean);
  return s;
}
// a miss the app turns into a question (nothing filled in) vs. one it fills in wrong without asking
function evMiss(c,p,s){
  if(s.all)return'';const e=c.e;let wrong=false;
  for(const[f,v]of Object.entries(s)){
    if(f==='all'||v!==false)continue;
    if(f==='amount'){if(p.amount!=null)wrong=true;}
    else if(f==='category'){if(!(p.category==null&&p.type===e.ty))wrong=true;}
    else if(f==='split'){if(!(e.sp&&p.split&&p.split.share==null))wrong=true;}
    else if(f==='spread'){if(evSpr(p)!==null)wrong=true;}
    else if(f==='account'&&e.ty==='transfer'&&p.type==='transfer'&&(!p.from||!p.to)){}
    else wrong=true;
  }
  return wrong?'wrong':'asks';
}
const evAcct=k=>k?qeAcctName(k)||k:'none';
const evSplitTxt=sp=>!sp?'none':`${sp.mode==='owed'||sp.m==='o'?'someone else paid':'you paid'}, your share ${sp.share!=null?sp.share:sp.s!=null?sp.s:'?'}`;
function evWrong(c,p,s){
  const e=c.e,out=[];
  if(s.amount===false)out.push(`amount ${e.amt} → ${p.amount==null?'none':p.amount}`);
  if(s.type===false)out.push(`type ${e.ty} → ${p.type||'none'}`);
  if(s.category===false)out.push(`category ${e.cat} → ${p.category||'none'}`);
  if(s.account===false)out.push(e.ty==='transfer'?`from/to ${evAcct(e.from)} → ${evAcct(e.to)} · got ${evAcct(p.from)} → ${evAcct(p.to)}`:`account ${evAcct(e.acct)} → ${evAcct(p.account)}`);
  if(s.date===false)out.push(`date ${evDates(e.d||'0').join(' or ')} → ${p.date||'none'}`);
  if(s.split===false)out.push(`split ${evSplitTxt(e.sp)} → ${evSplitTxt(p.split)}`);
  if(s.spread===false){const g=evSpr(p);out.push(`spread ${e.spr?e.spr+' months':'none'} → ${g==null?'asks':g>1?g+' months':'none'}`);}
  return out;
}
// the model's own answer as an entry (no rules), for "alone"
function evFromModel(m){
  if(!m)return{type:null,amount:null,category:null,account:null,from:null,to:null,date:null,split:null};
  const sp=m.split&&m.type!=='transfer'&&m.type!=='income'?{mode:m.split.mode,share:m.split.share||(m.split.people>1&&m.amount?qeR2(m.amount/m.split.people):null)}:null;
  return{...m,type:m.type||'expense',split:sp};
}

/* ── This device ── */
async function evDevice(){
  const gpu=await qlWebGPU();let adapter='';
  try{const a=navigator.gpu&&await navigator.gpu.requestAdapter();if(a&&a.info)adapter=[a.info.vendor,a.info.architecture,a.info.description].filter(Boolean).join(' ');}catch(e){}
  let store='';try{const q=await navigator.storage.estimate();store=`${Math.round(q.usage/1048576)} MB used of ${Math.round(q.quota/1073741824)} GB`;}catch(e){}
  return{ua:navigator.userAgent,cores:navigator.hardwareConcurrency||0,memGB:navigator.deviceMemory||0,webgpu:gpu,adapter,isolated:!!self.crossOriginIsolated,secure:!!self.isSecureContext,store};
}
function evDevLine(d){return`${d.ua}\n${d.cores||'?'} cores${d.memGB?` · ${d.memGB} GB+ memory`:''} · WebGPU ${d.webgpu?'yes'+(d.adapter?` (${d.adapter})`:''):'no'} · threads ${d.isolated?'yes':'no'} · secure ${d.secure?'yes':'no'}${d.store?` · storage ${d.store}`:''}`;}
function evDevShow(){
  const d=EV.dev;
  $('dev').innerHTML=`<b>This device</b><p class="mut" style="white-space:pre-wrap">${esc(evDevLine(d))}</p>`+
    (!d.secure?`<p class="err">This page isn't on HTTPS or localhost, so the browser hides WebGPU and won't keep downloaded models. Open it from an https:// address.</p>`:
     !d.webgpu?`<p class="mut">No WebGPU with 16-bit floats here, so models run on the processor (WebAssembly): slower, and the sizes below are the processor builds.</p>`:'');
}
const evMB=m=>EV.dev&&EV.dev.webgpu&&EV_Q.get('wasm')!=='1'?m[2]:m[3];
function evModelsShow(){
  const pick=EV_Q.get('models'),on=pick==null?[0,1,2,3]:pick==='none'?[]:pick.split(',').map(Number);
  $('models').innerHTML=QL_MODELS.map((m,i)=>`<label><input type="checkbox" class="evm" value="${i}" ${on.includes(i)?'checked':''}> ${esc(m[1])}${i===4?' <span class="mut">(reference: over the size target)</span>':''}<span class="mut">${evMB(m)} MB</span></label>`).join('');
  const tot=()=>{const mb=[...document.querySelectorAll('.evm:checked')].reduce((s,x)=>s+evMB(QL_MODELS[x.value]),0)+($('emb').checked?34:0);
    $('total').textContent=mb?`Downloads up to ${mb} MB the first time (Wi-Fi recommended). Already-downloaded models aren't fetched again.`:'';};
  document.querySelectorAll('.evm').forEach(x=>x.onchange=tot);$('emb').onchange=tot;tot();
}
function evProg(txt,frac){$('prog').textContent=txt;if(frac!=null)$('pbar').style.width=`${Math.round(frac*100)}%`;}

/* ── Running ── */
const evEngine=(name,kind,extra={})=>({name,kind,mb:0,load:null,warm:null,times:[],json:[0,0],rows:[],err:'',...extra});
function evRecord(E,c,p,raw){const s=evScore(c,p);E.rows.push({i:c.i,s,miss:evMiss(c,p,s),p:{type:p.type,amount:p.amount,category:p.category,account:p.account,from:p.from,to:p.to,date:p.date,split:p.split?{mode:p.split.mode,share:p.split.share}:null,spread:evSpr(p)},raw:raw==null?undefined:String(raw).slice(0,400)});}
async function evRun(){
  if(EV.busy)return;EV.busy=true;EV.stop=false;
  ['run','copy','dl','free'].forEach(id=>$(id).disabled=true);$('stop').disabled=false;
  let wake=null;try{wake=await navigator.wakeLock.request('screen');}catch(e){}
  const set=document.querySelector('input[name=set]:checked').value,full=set!=='quick';
  EV.data=set==='hold'?EV.hold:EV.main;
  const cases=EV.data.cases.map((c,i)=>({...c,i})).filter((c,i)=>full||i%5===0);
  const useEmb=$('emb').checked,models=[...document.querySelectorAll('.evm:checked')].map(x=>QL_MODELS[x.value]);
  const R=EV.res={when:new Date().toISOString(),today:today(),set,n:cases.length,device:EV.dev,engines:[]};
  evLog(`START ${R.set} ${cases.length} cases · models ${models.map(m=>m[1]).join(', ')||'none'} · ${evDevLine(EV.dev).replace(/\n/g,' · ')}`);
  try{
    const rules=evEngine('Rules','rules');R.engines.push(rules);
    const t0=performance.now(),parsed=cases.map(c=>qeParse(c.t));rules.times=[(performance.now()-t0)/cases.length];
    cases.forEach((c,k)=>evRecord(rules,c,parsed[k]));
    evShow();
    if(useEmb&&!EV.stop){
      evProg('Category model (34 MB): loading…',0);
      const E=evEngine('Rules + 34 MB','emb',{mb:34});R.engines.push(E);
      const l0=performance.now();
      const poll=setInterval(()=>{if(_qm.state==='loading')evProg(`Category model (34 MB): downloading ${_qm.pct}%`,_qm.pct/100);},300);
      const ok=await qmLoad();clearInterval(poll);
      if(!ok){E.err=_qm.err||'did not load';}
      else{
        await qmWarm();E.load=performance.now()-l0;
        for(let k=0;k<cases.length&&!EV.stop;k++){const a=performance.now(),p=await qeSmart(evClone(parsed[k]));E.times.push(performance.now()-a);evRecord(E,cases[k],p);}
      }
      evShow();
    }
    for(const m of models){
      if(EV.stop)break;
      const[id,label]=m;
      const A=evEngine(`${label} alone`,'llm',{model:id}),H=evEngine(`${label} + rules`,'hybrid',{model:id}),HE=useEmb&&qmReady()?evEngine(`${label} + rules + 34 MB`,'hybrid-emb',{model:id}):null;
      R.engines.push(A,H);if(HE)R.engines.push(HE);
      evProg(`${label}: downloading…`,0);
      const l0=performance.now();let info=null;
      const onP=f=>evProg(`${label}: downloading ${Math.round(f*100)}%`,f);
      try{info=await qlLoad(id,onP,{wasm:EV_Q.get('wasm')==='1'});}
      catch(e){
        evLog(`LOADFAIL ${label} ${e&&e.message}`);
        if(!(EV_Q.get('wasm')==='1')&&EV.dev.webgpu){try{info=await qlLoad(id,onP,{wasm:true});A.note='WebGPU failed, ran on WebAssembly';}catch(e2){A.err=String(e2&&e2.message||e2);}}
        else A.err=String(e&&e.message||e);
      }
      if(!info){[A,H,HE].forEach(E=>{if(E){E.err=E.err||A.err;}});evShow();continue;}
      const mb=info.gpu?m[2]:m[3];[A,H,HE].forEach(E=>{if(E){E.mb=mb;E.load=performance.now()-l0;E.device=info.gpu?'WebGPU':'WebAssembly';E.dtype=info.dtype;}});
      evLog(`LOADED ${label} ${A.device} ${info.dtype} in ${evS(A.load)} s`);
      evProg(`${label}: getting ready…`,0);
      try{const w0=performance.now();await qlGenerate('100 tea');A.warm=performance.now()-w0;}catch(e){A.err='first run failed: '+(e&&e.message||e);}
      for(let k=0;k<cases.length&&!EV.stop&&!A.err;k++){
        const c=cases[k],a=performance.now();let raw='';
        try{raw=await qlGenerate(c.t);}catch(e){raw='ERROR '+(e&&e.message||e);}
        const dt=performance.now()-a;A.times.push(dt);
        const o=qlParseJson(raw),mm=qlNormalize(o);A.json[1]++;if(o)A.json[0]++;
        evRecord(A,c,evFromModel(mm),raw);
        const h=qeReconcile(parsed[k],mm,c.t);evRecord(H,c,h,raw);
        if(HE)evRecord(HE,c,await qeSmart(evClone(h)),raw);
        H.times=A.times;H.json=A.json;if(HE){HE.times=A.times;HE.json=A.json;}
        evProg(`${label} (${A.device}): ${k+1} of ${cases.length} · ${evS(evMed(A.times))} s a sentence`,(k+1)/cases.length);
        if(k%5===4)evShow();
      }
      evLog(`MODEL ${label} done ${A.rows.length} rows`);
      await qlUnload();
      evShow();
    }
  }catch(e){evProg('Stopped by an error: '+(e&&e.message||e));evLog('ERROR '+(e&&e.stack||e));}
  try{if(wake)await wake.release();}catch(e){}
  EV.busy=false;['run','copy','dl','free'].forEach(id=>$(id).disabled=false);$('stop').disabled=true;
  evShow();
  if(!/Stopped by/.test($('prog').textContent))evProg(EV.stop?'Stopped. Results so far are below.':'Done. Copy results and paste them in the chat.',1);
  evLog('RESULT\n'+evText());
  if(EV_Q.get('log')==='1')evLog('JSON '+JSON.stringify(R));
  evLog('DONE');
}

/* ── Results ── */
function evSum(E){
  const o={};EV_FIELDS.forEach(([f])=>{let a=0,n=0;E.rows.forEach(r=>{if(r.s[f]!==undefined){n++;if(r.s[f])a++;}});o[f]=[a,n];});
  return o;
}
const evCell=(f,[a,n])=>{const p=evPct(a,n);if(p==null)return'<td>–</td>';const bar=EV_BAR[f];return`<td class="${bar?(a/n>=bar?'ok':'no'):''}" title="${a} of ${n}">${p}%</td>`;};
function evShow(){
  const R=EV.res;if(!R)return;
  const tags=[...new Set(EV.data.cases.map(c=>c.tag))];
  let h=`<h2>Results · ${esc(EV_SETS[R.set])} (${R.n} sentences)</h2><p class="mut"><b>Asks</b>: sentences where something was left open, so the app would ask. <b>Wrong, no question</b>: sentences filled in wrong without asking (the ones that matter most). Green meets the bar set in the plan (amount 99%, type 95%, date 95%, account 92%, split 90%, category 85%, valid JSON 98%, ${EV_SECS} s a sentence on the phone). Hover or tap a cell for the count.</p>
  <div class="card scroll"><table><tr><th>Way of reading</th>${EV_FIELDS.map(f=>`<th>${f[1]}</th>`).join('')}<th>Asks</th><th>Wrong, no question</th><th>JSON</th><th>s / sentence</th><th>slowest 10%</th><th>load s</th><th>MB</th></tr>`;
  R.engines.forEach(E=>{
    const S=evSum(E),llm=E.kind!=='rules'&&E.kind!=='emb';
    if(E.err&&!E.rows.length){h+=`<tr><td>${esc(E.name)}</td><td colspan="${EV_FIELDS.length+7}" class="err" style="text-align:left">${esc(E.err)}</td></tr>`;return;}
    const med=evMed(E.times);
    const asks=E.rows.filter(r=>r.miss==='asks').length,wrong=E.rows.filter(r=>r.miss==='wrong').length;
    h+=`<tr><td>${esc(E.name)}${E.device?` <span class="mut">${esc(E.device)}</span>`:''}</td>${EV_FIELDS.map(([f])=>evCell(f,S[f])).join('')}<td>${asks}</td><td>${wrong}</td>
      ${llm?`<td class="${E.json[1]?(E.json[0]/E.json[1]>=.98?'ok':'no'):''}">${E.json[1]?evPct(E.json[0],E.json[1])+'%':'–'}</td>`:'<td>–</td>'}
      <td class="${llm&&med!=null?(med<=EV_SECS*1000?'ok':'no'):''}">${E.kind==='rules'?'&lt;0.01':evS(med)}</td><td>${llm?evS(evP90(E.times)):'–'}</td>
      <td>${E.load!=null?evS(E.load):'–'}</td><td>${E.mb||0}</td></tr>`;
  });
  h+=`</table></div><h2>Whole entry right, by kind of sentence</h2><div class="card scroll"><table><tr><th>Kind</th>${R.engines.map(E=>`<th>${esc(E.name)}</th>`).join('')}</tr>`;
  tags.forEach(t=>{
    const ids=new Set(EV.data.cases.map((c,i)=>c.tag===t?i:-1).filter(i=>i>=0));
    h+=`<tr><td>${esc(t)}</td>${R.engines.map(E=>{const rs=E.rows.filter(r=>ids.has(r.i)),a=rs.filter(r=>r.s.all).length;return rs.length?`<td title="${a} of ${rs.length}">${evPct(a,rs.length)}%</td>`:'<td>–</td>';}).join('')}</tr>`;
  });
  h+=`</table></div><h2>What each got wrong</h2><div class="card">`;
  R.engines.forEach(E=>{
    const bad=E.rows.filter(r=>!r.s.all);if(!E.rows.length)return;
    h+=`<details><summary>${esc(E.name)}: ${bad.length} of ${E.rows.length} not fully right</summary>${bad.map(r=>{const c=EV.data.cases[r.i];
      return`<div class="fail"><b>“${esc(c.t)}”</b> <span class="mut">${esc(c.tag)} · ${r.miss==='asks'?'asks':'<span class="err">wrong, no question</span>'}</span><br>${evWrong(c,r.p,r.s).map(esc).join('<br>')}${r.raw!=null?`<br><code>${esc(r.raw)}</code>`:''}</div>`;}).join('')}</details>`;
  });
  $('res').innerHTML=h+'</div>';
}
// the summary to paste in the chat
function evText(){
  const R=EV.res;if(!R)return'';
  const L=[`Quick add benchmark · ${R.today} · ${EV_SETS[R.set]} (${R.n} sentences)`,evDevLine(R.device),''];
  L.push(['Way of reading',...EV_FIELDS.map(f=>f[1]),'asks','wrong-no-question','JSON','s/sentence','slowest10%','load s','MB','runs on'].join(' | '));
  R.engines.forEach(E=>{
    const S=evSum(E),llm=E.kind!=='rules'&&E.kind!=='emb';
    if(E.err&&!E.rows.length){L.push(`${E.name} | FAILED: ${E.err}`);return;}
    L.push([E.name,...EV_FIELDS.map(([f])=>S[f][1]?`${evPct(...S[f])}%`:'–'),E.rows.filter(r=>r.miss==='asks').length,E.rows.filter(r=>r.miss==='wrong').length,llm&&E.json[1]?`${evPct(...E.json)}%`:'–',
      E.kind==='rules'?'<0.01':evS(evMed(E.times)),llm?evS(evP90(E.times)):'–',E.load!=null?evS(E.load):'–',E.mb||0,(E.device||'')+(E.dtype?' '+E.dtype:'')+(E.note?' · '+E.note:'')].join(' | '));
  });
  const tags=[...new Set(EV.data.cases.map(c=>c.tag))];
  L.push('','Whole entry right, by kind:',['Kind',...R.engines.map(E=>E.name)].join(' | '));
  tags.forEach(t=>L.push([t,...R.engines.map(E=>{const rs=E.rows.filter(r=>EV.data.cases[r.i].tag===t);return rs.length?`${rs.filter(r=>r.s.all).length}/${rs.length}`:'–';})].join(' | ')));
  R.engines.filter(E=>E.kind==='rules'||E.kind==='hybrid').forEach(E=>{
    const bad=E.rows.filter(r=>!r.s.all);if(!bad.length)return;
    L.push('',`Mistakes · ${E.name} (${bad.length}):`);
    bad.slice(0,40).forEach(r=>{const c=EV.data.cases[r.i];L.push(`- [${r.miss}] "${c.t}": ${evWrong(c,r.p,r.s).join('; ')}${r.raw!=null?` · model: ${String(r.raw).replace(/\s+/g,' ').slice(0,160)}`:''}`);});
  });
  return L.join('\n');
}

/* ── Buttons ── */
async function evCopy(){
  const t=evText();
  try{await navigator.clipboard.writeText(t);evProg('Copied. Paste it in the chat.');}
  catch(e){const ta=document.createElement('textarea');ta.value=t;ta.style.cssText='width:100%;height:240px;margin-top:8px';$('res').prepend(ta);ta.select();evProg('Select all in the box above the results and copy it.');}
}
function evDownload(){
  const R=EV.res;if(!R)return;
  const out={...R,cases:EV.data.cases.map(c=>c.t)},b=new Blob([JSON.stringify(out,null,1)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`quick-add-benchmark-${R.today}-${R.set}.json`;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
}
async function evFree(){
  if(EV.busy)return;
  try{await qlUnload();const names=await caches.keys();let n=0;for(const k of names)if(/transformers/i.test(k)){await caches.delete(k);n++;}
    EV.dev=await evDevice();evDevShow();evProg(n?'Downloaded models removed from this browser.':'No downloaded models to remove.');}
  catch(e){evProg('Could not remove them: '+(e&&e.message||e));}
}

/* ── Start ── */
(async()=>{
  try{
    [EV.main,EV.hold]=await Promise.all(['cases.json','holdout.json'].map(async f=>(await fetch(f,{cache:'no-store'})).json()));
    EV.data=EV.main;
    const pr=EV.main.profile;
    state={...state,...evClone(pr),hiddenCategories:{},transactions:[]};
    EV.dev=await evDevice();evDevShow();evModelsShow();
    const qs=EV_Q.get('set');if(qs==='full'||qs==='hold')document.querySelector(`input[name=set][value=${qs}]`).checked=true;
    if(EV_Q.get('emb')==='0')$('emb').checked=false;
    $('run').onclick=evRun;$('stop').onclick=()=>{EV.stop=true;qlStop();evProg('Stopping after this sentence…');};
    $('copy').onclick=evCopy;$('dl').onclick=evDownload;$('free').onclick=evFree;
    const qn=EV.main.cases.filter((c,i)=>i%5===0).length;
    [['quick',qn],['full',EV.main.cases.length],['hold',EV.hold.cases.length]].forEach(([k,n])=>{const el=$('n-'+k);if(el)el.textContent=n;});
    evProg(`${EV.main.cases.length} + ${EV.hold.cases.length} sentences ready.`);
    if(EV_Q.get('auto')==='1')evRun();
  }catch(e){$('dev').innerHTML=`<p class="err">Couldn't start: ${esc(e&&e.message||e)}</p>`;evLog('ERROR '+(e&&e.stack||e));evLog('DONE');}
})();
