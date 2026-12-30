/* ── On-device category model (optional, free) ────────────────
   A small "sentence meaning" model (BAAI bge-small-en-v1.5, ~34 MB, run by Transformers.js in WebAssembly)
   picks a category from what a description means: "cappuccino" → Food, "dentist" → Health, with no history
   needed. It runs in this browser on phone and laptop (no graphics chip needed), is downloaded once on your
   OK, is kept by the browser, works offline after that, and nothing you type leaves the device.
   Each category is described by its name, a few built-in example phrases, and up to 12 of your own past
   descriptions filed under it; a new description goes to the category whose examples it is closest to.
   Self-hosting: put the model folder at ./models/Xenova/bge-small-en-v1.5/ next to index.html and it's
   loaded from your own site instead of Hugging Face. Without the model, quick entry works on its rules. */
const QM_LIB='https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';
const QM_MODEL='Xenova/bge-small-en-v1.5',QM_MB=34;
const QM_PREF='ft-qe-model',QM_VECS='ft-qe-vecs-v1';
let _qm={state:'idle',pct:0,ext:null,promise:null,err:''}; // state: idle | loading | ready | error
const qmPref=()=>{try{return localStorage.getItem(QM_PREF)||'';}catch(e){return'';}};
function qmSetPref(v){try{localStorage.setItem(QM_PREF,v);}catch(e){}if(v==='on')qmLoad();if(typeof qeHint==='function')qeHint();}
const qmReady=()=>_qm.state==='ready';

/* Example phrases per kind of category, matched on YOUR category names */
const QM_SEEDS=[
  [/food|eat|dining|restaurant|meal|cafe/,['food','restaurant meal','coffee at a cafe','lunch','dinner out','snacks','swiggy zomato order','pizza','tea and biscuits','street food','vada pav','samosa','momos','dosa idli','thali meal','biryani','chaat','paratha','burger and fries','ice cream','latte cappuccino espresso','cold coffee','juice and shakes']],
  [/grocer/,['groceries','vegetables and fruits','milk and bread','supermarket','bigbasket blinkit order','rice dal atta','eggs and paneer','sabzi','cooking oil and spices']],
  [/travel|transport|commute|fuel|cab|conveyance/,['travel','cab ride','auto rickshaw','metro train ticket','bus fare','flight ticket','petrol fuel','uber ola','train journey']],
  [/shop/,['shopping','clothes','shoes','amazon flipkart order','electronics gadget','new shirt','headphones']],
  [/bill|utilit|recharge|phone|internet/,['bills','electricity bill','internet wifi bill','mobile phone recharge','gas cylinder','water bill','postpaid plan']],
  [/rent|housing|accommodation/,['rent','house rent','pg hostel rent','monthly rent payment']],
  [/entertain|subscri|fun|movie|ott|leisure/,['entertainment','movie tickets','netflix spotify subscription','concert','video games','outing with friends','streaming']],
  [/health|medic|pharma|fitness|gym|doctor/,['health','medicine','doctor consultation','pharmacy','hospital','gym membership','dental checkup','blood test','physiotherapy session','medical test','eye checkup']],
  [/personal|groom|salon|beauty|self.?care/,['personal care','haircut salon','grooming','cosmetics','spa','beard trim']],
  [/gift/,['gift for someone','birthday present','wedding gift']],
  [/educat|course|book|tuition|school|college|study|learn/,['course fees','books','tuition','online course','exam fees']],
  [/insur/,['insurance premium','health insurance','term insurance','car insurance']],
  [/home|house|household|furnish|repair|maint/,['household items','home repair','plumber electrician','furniture','cleaning supplies','kitchen items']],
  [/pet/,['pet food','vet visit','pet supplies']],
  [/donat|charity/,['donation','charity','temple offering']],
  [/kid|child|baby/,['kids','school supplies','toys','baby products']],
  [/invest|saving|sip|mutual|stock|deposit|ppf|nps/,['investment','sip mutual fund','fixed deposit','stocks','savings']],
  [/salary|stipend|wage|pay\b/,['salary','monthly pay','paycheck','stipend']],
  [/freelanc|consult|client|side/,['freelance project payment','client payment','consulting fee']],
  [/interest/,['bank interest','fd interest','savings interest']],
  [/refund|cashback|reimburs/,['refund','cashback','reimbursement']],
  [/dividend/,['dividend','stock dividend']],
  [/bonus/,['bonus','performance bonus']],
];

async function qmLoad(){
  if(_qm.promise)return _qm.promise;
  _qm.state='loading';_qm.pct=0;qmStatus();
  _qm.promise=(async()=>{
    try{
      const T=await import(QM_LIB);
      T.env.allowRemoteModels=true;
      T.env.allowLocalModels=true;T.env.localModelPath=new URL('models/',location.href).href; // your own copy first, if you host one
      const seen={};
      _qm.ext=await T.pipeline('feature-extraction',QM_MODEL,{dtype:'q8',progress_callback:p=>{
        if(p.status==='progress'&&p.file&&p.total){seen[p.file]=[p.loaded,p.total];const a=Object.values(seen),l=a.reduce((s,x)=>s+x[0],0),t=a.reduce((s,x)=>s+x[1],0);_qm.pct=t?Math.round(l/t*100):0;qmStatus();}
      }});
      _qm.state='ready';qmStatus();
      qmWarm(); // describe your categories in the background
      return true;
    }catch(e){_qm.state='error';_qm.err=(e&&e.message)||String(e);_qm.promise=null;qmStatus();return false;}
  })();
  return _qm.promise;
}
function qmStatus(){if(typeof qeModelStatus==='function')qeModelStatus(_qm);}

/* Vectors: kept in memory and on this device (localStorage) so categories aren't re-described every visit */
let _qmVec=null;
function qmVecStore(){
  if(_qmVec)return _qmVec;
  _qmVec=new Map();
  try{const o=JSON.parse(localStorage.getItem(QM_VECS)||'{}');if(o.model===QM_MODEL)Object.entries(o.v||{}).forEach(([k,b])=>_qmVec.set(k,qmFromB64(b)));}catch(e){}
  return _qmVec;
}
let _qmSaveT=null;
function qmVecSave(){
  clearTimeout(_qmSaveT);
  _qmSaveT=setTimeout(()=>{try{const v={};[...qmVecStore()].slice(-900).forEach(([k,a])=>v[k]=qmToB64(a));localStorage.setItem(QM_VECS,JSON.stringify({model:QM_MODEL,v}));}catch(e){}},800);
}
const qmToB64=a=>{const b=new Uint8Array(a.buffer);let s='';for(let i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return btoa(s);};
const qmFromB64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Float32Array(u.buffer);};
async function qmEmbed(texts){
  const st=qmVecStore(),need=[...new Set(texts.filter(t=>!st.has(t)))];
  for(let i=0;i<need.length;i+=16){
    const batch=need.slice(i,i+16),out=(await _qm.ext(batch,{pooling:'cls',normalize:true})).tolist();
    batch.forEach((t,k)=>st.set(t,Float32Array.from(out[k])));
    if(need.length>16)await new Promise(r=>setTimeout(r,0)); // let the page breathe between batches
  }
  if(need.length)qmVecSave();
  return texts.map(t=>st.get(t));
}
/* The phrases that describe each category of a type: its name, matching built-in examples, your recent entries */
function qmCatTexts(type){
  const cats=activeCats(type).filter(c=>c!=='Settlement'&&!(type==='expense'&&c==='Loan EMI'));
  const mine={};
  for(let i=state.transactions.length-1;i>=0;i--){
    const t=state.transactions[i];if(t.type!==type||t.splitSettle||!t.desc||!cats.includes(t.category))continue;
    const d=String(t.desc).trim().toLowerCase();if(d.length<3)continue;
    const a=mine[t.category]=mine[t.category]||[];if(a.length<12&&!a.includes(d))a.push(d);
  }
  return cats.map(c=>{const cl=c.toLowerCase(),seeds=QM_SEEDS.filter(([re])=>re.test(cl)).flatMap(s=>s[1]);
    return{cat:c,texts:[...new Set([cl,...seeds,...(mine[c]||[])])]};});
}
async function qmWarm(){
  if(!qmReady())return;
  try{for(const type of['expense','income'])await qmEmbed(qmCatTexts(type).flatMap(c=>c.texts));}catch(e){}
}
const qmDot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
/* {cat, score, margin, top: [{cat, score}…3], sure} for a description, or null when the model isn't ready */
async function qmClassify(text,type){
  if(!qmReady()||!text||!String(text).trim())return null;
  const groups=qmCatTexts(type);if(!groups.length)return null;
  const all=groups.flatMap(g=>g.texts),vecs=await qmEmbed(all.concat([String(text).trim().toLowerCase()]));
  const q=vecs[vecs.length-1],at={};let k=0;
  groups.forEach(g=>{let best=-1;g.texts.forEach(()=>{const s=qmDot(vecs[k++],q);if(s>best)best=s;});at[g.cat]=best;});
  const top=Object.entries(at).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([cat,score])=>({cat,score}));
  const margin=top.length>1?top[0].score-top[1].score:1;
  // nonsense scores about as high as real words, but rarely with a clear lead over the runner-up
  return{cat:top[0].cat,score:top[0].score,margin,top,sure:top[0].score>=0.6&&margin>=0.03||top[0].score>=0.85};
}
// a device that said yes before: get the model ready once the app has settled
setTimeout(()=>{if(qmPref()==='on')qmLoad();},4000);
