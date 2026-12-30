/* ── Quick add: a small on-device language model (optional) ───
   Reads the whole sentence and proposes the entry as JSON; js/qe-engine.js (qeReconcile) keeps the rules in
   charge of what they are sure of. Runs in the browser with Transformers.js (WebGPU where available, else
   WebAssembly), downloaded once on the user's OK, cached, offline after that; nothing leaves the device.
   Benchmark only (eval/index.html): v4.1.0 compared these and shipped none of them. On sentences the rules
   were never tuned on, rules + the 34 MB category model were as accurate and never wrong without asking, at
   a tenth of the download; the app doesn't load this file. */
const QL_LIB='https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';
/* [id, label, MB on WebGPU (q4f16), MB on WebAssembly, dtype on WebGPU, dtype on WebAssembly] */
const QL_MODELS=[
  ['HuggingFaceTB/SmolLM2-135M-Instruct','SmolLM2 135M',118,137,'q4f16','q8'],
  ['onnx-community/LFM2-350M-ONNX','LFM2 350M',255,294,'q4f16','q4'],
  ['HuggingFaceTB/SmolLM2-360M-Instruct','SmolLM2 360M',272,365,'q4f16','q8'],
  ['onnx-community/gemma-3-270m-it-ONNX','Gemma 3 270M',273,323,'q4f16','q4'],
  ['onnx-community/LFM2-350M-Extract-ONNX','LFM2 350M Extract',312,387,'q4f16','q8'],
];

/* The instructions: your accounts and categories, today's date, the JSON shape, five worked examples in your own names */
function qlPrompt(text){
  const t=today(),wd=new Date(t+'T00:00:00').toLocaleDateString('en-IN',{weekday:'long'});
  const accts=[...state.banks.map(b=>`${b.name} (bank)`),'Cash',...state.cards.map(c=>`${c.name} (credit card)`),...state.investments.accounts.map(a=>`${a.name} (investment)`)].join(', ');
  const exp=activeCats('expense').filter(c=>c!=='Settlement'&&c!=='Loan EMI').join(', '),inc=activeCats('income').filter(c=>c!=='Settlement').join(', ');
  const b0=state.banks[0]?state.banks[0].name:'Bank',b1=state.banks[1]?state.banks[1].name:b0,first=n=>n.split(' ')[0].toLowerCase();
  const cat=(re,fb)=>activeCats('expense').find(c=>re.test(c.toLowerCase()))||fb||null; // the examples use your own category names
  const food=cat(/food|dining|eat|restaurant|meal/,activeCats('expense')[0]),travel=cat(/travel|transport|commute|cab|fuel/),
    shop=cat(/shop|cloth|apparel/),card=state.cards[0]?state.cards[0].name:null;
  const sys=`Read one sentence about money and reply with JSON only, no other text.
Today is ${t} (${wd}).
My accounts: ${accts}.
Expense categories: ${exp}.
Income categories: ${inc}.
JSON keys: "type" ("expense", "income" or "transfer"), "amount" (number, the whole amount), "category" (one of my categories or null), "account" (one of my accounts or null), "from" and "to" (accounts, for a transfer), "date" ("today", "yesterday" or YYYY-MM-DD), "split" (null, or {"paid_by": "me" or "other", "people": number or null, "my_share": number or null}), "description" (a few words).
Only use what the sentence says: no date said means "today", no split said means null, no account said means null.`;
  const shots=[
    [`uber 250`,{type:'expense',amount:250,category:travel,account:null,date:'today',split:null,description:'uber'}],
    [`450 coffee ${first(b0)} yesterday`,{type:'expense',amount:450,category:food,account:b0,date:'yesterday',split:null,description:'coffee'}],
    [`moved 5k from ${first(b0)} to ${first(b1)}`,{type:'transfer',amount:5000,from:b0,to:b1,date:'today',description:''}],
    [`shoes 3000 on ${card?first(card):'my'} card, split with 2 friends`,{type:'expense',amount:3000,category:shop,account:card,date:'today',split:{paid_by:'me',people:3,my_share:1000},description:'shoes'}],
    ['rahul paid 900 for dinner, my share is 300',{type:'expense',amount:900,category:food,account:null,date:'today',split:{paid_by:'other',people:null,my_share:300},description:'dinner'}],
  ];
  const msgs=[];
  shots.forEach(([u,a],i)=>{msgs.push({role:'user',content:i?u:`${sys}\n\nSentence: ${u}`});msgs.push({role:'assistant',content:JSON.stringify(a)});});
  msgs.push({role:'user',content:text});
  return msgs;
}
/* The first JSON object in the model's reply, forgiving the usual small-model slips */
function qlParseJson(raw){
  const s=String(raw||''),a=s.indexOf('{');if(a<0)return null;
  let depth=0,end=-1,inStr=false;
  for(let i=a;i<s.length;i++){const c=s[i];if(c==='"'&&s[i-1]!=='\\')inStr=!inStr;if(inStr)continue;if(c==='{')depth++;else if(c==='}'){depth--;if(!depth){end=i;break;}}}
  let j=s.slice(a,end<0?s.length:end+1);
  if(end<0)j+='}'.repeat(Math.max(1,depth));
  const tries=[j,j.replace(/,\s*([}\]])/g,'$1'),j.replace(/'/g,'"').replace(/,\s*([}\]])/g,'$1')];
  for(const x of tries){try{const o=JSON.parse(x);if(o&&typeof o==='object')return o;}catch(e){}}
  return null;
}
/* The model's JSON in our terms: account names → keys, categories checked against yours, date → ISO */
function qlNormalize(o){
  if(!o||typeof o!=='object')return null;
  const accts=qeAccounts(),low=x=>String(x||'').toLowerCase().trim();
  const acct=name=>{const n=low(name).replace(/\s*\((bank|credit card|card|investment)\)\s*$/,'');if(!n||n==='null')return null;
    const a=accts.find(x=>x.name.toLowerCase()===n)||accts.find(x=>n.includes(x.name.toLowerCase())||x.name.toLowerCase().includes(n))||(n==='cash'?accts.find(x=>x.key==='cash'):null);
    return a?a.key:null;};
  const type=['expense','income','transfer'].includes(low(o.type))?low(o.type):null;
  const cats=activeCats(type==='income'?'income':'expense'),cat=cats.find(c=>c.toLowerCase()===low(o.category))||null;
  const amt=Number(String(o.amount==null?'':o.amount).replace(/[^0-9.]/g,''))||null;
  let date=null;const d=low(o.date);
  if(/^\d{4}-\d{2}-\d{2}$/.test(d))date=d;else if(d){const q=qeParse(d);if(q.dateFound)date=q.date;}
  let split=null;
  if(o.split&&typeof o.split==='object'){
    const who=low(o.split.paid_by||o.split.paidBy);
    split={mode:who==='other'||who==='them'||who==='someone'?'owed':'fronted',people:Number(o.split.people)||null,share:Number(o.split.my_share||o.split.myShare)||null,payer:''};
  }
  return{type,amount:amt,category:cat,account:acct(o.account),from:acct(o.from),to:acct(o.to),date,split,desc:String(o.description||'').trim().slice(0,60)};
}

/* Running a model in this page (the benchmark; the app runs it in a worker) */
let _ql={id:null,pipe:null,T:null};
async function qlLoad(id,onProgress,opts={}){
  const T=_ql.T||(_ql.T=await import(QL_LIB));
  const m=QL_MODELS.find(x=>x[0]===id);if(!m)throw new Error('Unknown model '+id);
  await qlUnload(); // one model in memory at a time (phones run out otherwise)
  const gpu=opts.wasm?false:await qlWebGPU();
  const seen={};
  const pipe=await T.pipeline('text-generation',id,{device:gpu?'webgpu':'wasm',dtype:gpu?m[4]:m[5],progress_callback:p=>{
    if(p.status==='progress'&&p.file&&p.total){seen[p.file]=[p.loaded,p.total];const a=Object.values(seen);if(onProgress)onProgress(a.reduce((s,x)=>s+x[0],0)/Math.max(1,a.reduce((s,x)=>s+x[1],0)));}}});
  _ql={id,pipe,T,gpu,stop:null};
  return{gpu,dtype:gpu?m[4]:m[5]};
}
async function qlUnload(){const p=_ql.pipe;_ql.pipe=null;_ql.id=null;if(p)try{await p.dispose();}catch(e){}}
const qlStop=()=>{if(_ql.stop)_ql.stop.interrupt();};
/* WebGPU with 16-bit float shaders (needed by the q4f16 builds) */
async function qlWebGPU(){
  try{if(!navigator.gpu)return false;const a=await navigator.gpu.requestAdapter();return!!(a&&a.features&&a.features.has('shader-f16'));}catch(e){return false;}
}
/* The model's raw reply for a sentence; stops as soon as the JSON object closes */
async function qlGenerate(text,maxTokens=120){
  const{pipe,T}=_ql;if(!pipe)throw new Error('No model loaded');
  let buf='',depth=0,opened=false;
  const stop=_ql.stop=new T.InterruptableStoppingCriteria();
  const streamer=new T.TextStreamer(pipe.tokenizer,{skip_prompt:true,skip_special_tokens:true,callback_function:x=>{
    buf+=x;for(const c of x){if(c==='{'){depth++;opened=true;}else if(c==='}'){depth--;}}
    if(opened&&depth<=0)stop.interrupt();}});
  const out=await pipe(qlPrompt(text),{max_new_tokens:maxTokens,do_sample:false,streamer,stopping_criteria:stop});
  const gen=out&&out[0]&&out[0].generated_text;
  const last=Array.isArray(gen)?gen[gen.length-1].content:String(gen||'');
  return buf||last;
}
