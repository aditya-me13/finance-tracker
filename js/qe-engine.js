/* ── Quick add engine: a sentence → an entry ─────────────────
   "450 coffee hdfc yesterday" → Expense · ₹450.00 · Food · HDFC · yesterday · "Coffee".
   Understanding happens on this device: fixed rules plus what your own past entries were filed under.
   Nothing is sent anywhere and nothing new is stored. The preview is always confirmed (Save / Enter);
   saving fills the normal entry form and uses its own Add button, so every rule of the form applies
   (validation, splits, budgets, the ✓, the log highlight).
   Voice: the browser's speech recognition where it works (Chrome, Edge, desktop Safari). In the iPhone
   home-screen app it doesn't, so there the phone keyboard's own mic types into the same box. */

/* ── Words ── */
const QE_ONES={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,
  twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const QE_MULT={thousand:1e3,thousands:1e3,hazaar:1e3,hazar:1e3,k:1e3,lakh:1e5,lakhs:1e5,lac:1e5,lacs:1e5,crore:1e7,crores:1e7,cr:1e7};
const QE_SUFFIX={k:1e3,l:1e5,lac:1e5,lakh:1e5,lakhs:1e5,cr:1e7};
// Hindi counts, only before sau / hazaar / lakh ("do" and "teen" are English words too): "do sau" → 200, "dedh hazaar" → 1500
const QE_HI={ek:1,do:2,teen:3,char:4,chaar:4,paanch:5,panch:5,chhe:6,che:6,saat:7,aath:8,nau:9,das:10,dus:10,bees:20,pachas:50,pachaas:50,dedh:1.5,dhai:2.5,dhaai:2.5};
const QE_HI_MULT=/^(sau|hundred|hazaar|hazar|thousand|lakh|lakhs|lac)$/;
const QE_CUR=new Set(['₹','rs','rs.','rupees','rupee','inr','bucks']);
const QE_MONTHS={jan:1,january:1,feb:2,february:2,mar:3,march:3,apr:4,april:4,may:5,jun:6,june:6,jul:7,july:7,aug:8,august:8,sep:9,sept:9,september:9,oct:10,october:10,nov:11,november:11,dec:12,december:12};
const QE_WDAYS={sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6,sun:0,mon:1,tue:2,tues:2,wed:3,thu:4,thur:4,thurs:4,fri:5,sat:6};
const QE_FILLER=new Set(['spent','spend','spending','paid','pay','paying','for','on','using','via','through','by','with','from','to','into','at','in','of','the','a','an','my','i','me','we','us','our','and','bought','buy','purchase','purchased','ordered','order','had','have','did','got','received','credited','is','was','it','its','this','that','just','some','also','worth','amount','total','expense','income','entry','add','log','today','rupees','rupee','rs','inr']);
// words that only say HOW it was paid (never part of the description)
const QE_PAYWORDS=new Set(['credit','debit','card','cards','account','acct','savings','saving','bank','upi','rupay','visa','mastercard','master','netbanking','wallet']);
const QE_NUMW={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
/* How many people share a bill, from how people say it: "with my friend" 2 · "with 3 friends" 4 ·
   "between three of us" 3 · "4 ways" 4 · "half" / "halfways" / "50-50" 2. 0 = not said. */
function qeSplitN(low){
  const n=x=>/^\d+$/.test(x)?Number(x):QE_NUMW[x]||0,N='(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)';let m;
  if(/\b(half(?![\s-]?(?:a\s+)?year)|halves|halfway|halfways|half[\s-]half|fifty[\s-]fifty)\b|\b50\s*[-\/]?\s*50\b/.test(low))return 2; // "half yearly" isn't a split
  if(m=low.match(new RegExp(`\\b${N}\\s+(ways?|people|persons|of us)\\b`)))return n(m[1]);
  if(m=low.match(new RegExp(`\\b(?:between|among|amongst)\\s+(?:the\\s+|us\\s+)?${N}\\b`)))return n(m[1]);
  if(m=low.match(new RegExp(`\\bwith\\s+${N}\\s+(?:other\\s+)?(friends|people|roommates|flatmates|colleagues|others|guys|of them)\\b`)))return n(m[1])+1;
  if(m=low.match(new RegExp(`\\b(?:me|myself)\\s+and\\s+${N}\\s+(?:other\\s+)?(friends|people|roommates|flatmates|colleagues|others|guys)\\b`)))return n(m[1])+1; // "for me and two friends"
  if(/\b(?:me|myself)\s+and\s+(?:my|a)\s+(friend|roommate|flatmate|colleague|buddy|brother|sister|cousin|partner|wife|husband|mate|roomie)\b/.test(low))return 2;
  if(/\bwith\s+(?:my|a|one|1|another|the)\s+(friend|roommate|flatmate|colleague|buddy|brother|sister|cousin|partner|wife|husband|girlfriend|boyfriend|mate|roomie)\b/.test(low))return 2;
  return 0;
}
/* Spreading the cost (or income) over months, as the form's "Spread … over" does: 2, 3, 4, 6 or 12 months.
   "spread over 3 months", "split across the year", "amortise over a quarter", "over 6 months", "spread it"
   next to "quarterly" / "yearly" / "half-yearly", and "don't spread". → {n, a, b}: n months (1 = not spread,
   0 = spreading was said but not for how long), a..b where it was said; or null. "split" with no months stays
   a split with people; "for 12 months" alone says how long a plan runs, not to spread it. */
const QE_SPREAD_OK=[2,3,4,6,12];
const QE_SPREAD_NUM='(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|do|teen|chaar|char|chhe|che|barah)';
const QE_SPREAD_PER=`(?:half[\\s-]?(?:a\\s+)?year|${QE_SPREAD_NUM}\\s+(?:months?|mahine|mahina|quarters?|years?)|(?:a\\s+|one\\s+)?(?:year|quarter))`;
const QE_SPREAD_HI={do:2,teen:3,char:4,chaar:4,chhe:6,che:6,barah:12};
function qeSpreadMonths(per){ // "3 months" · "three months" · "a year" · "half a year" · "2 quarters" → months
  const x=per.toLowerCase().trim(),m=x.match(/^(\S+)\s+(months?|mahine|mahina|quarters?|years?)$/);
  if(/^half/.test(x))return 6;
  if(!m)return/quarter/.test(x)?3:/year/.test(x)?12:0;
  const n=/^\d+$/.test(m[1])?Number(m[1]):qeHas(QE_ONES,m[1])?QE_ONES[m[1]]:QE_SPREAD_HI[m[1]]||(m[1]==='a'?1:0);
  return/quarter/.test(m[2])?n*3:/year/.test(m[2])?n*12:n;
}
function qeSpreadFind(low){
  let m;
  const not=/\b(?:don['’]?t|do\s+not|no|not|without)\s+(?:spread(?:ing)?|amorti[sz](?:e|ing))\b(?:\s+(?:it|this|the\s+cost))?/.exec(low);
  if(not)return{n:1,a:not.index,b:not.index+not[0].length};
  const V='(?:spread|spreading|split|splitting|amorti[sz]e|amorti[sz]ed|amorti[sz]ing|divide|divided)';
  const verb=new RegExp(`\\b${V}\\s+(?:it\\s+|this\\s+|that\\s+|the\\s+(?:cost|amount|payment)\\s+|cost\\s+)?(?:evenly\\s+|equally\\s+)?(?:over|across|into|in|for|on)\\s+(?:the\\s+)?(?:next\\s+)?(${QE_SPREAD_PER})\\b(?!\\s+ago)`);
  if((m=verb.exec(low)))return{n:qeSpreadMonths(m[1]),a:m.index,b:m.index+m[0].length};
  const over=new RegExp(`\\b(?:over|across)\\s+(?:the\\s+)?(?:next\\s+)?(${QE_SPREAD_NUM}\\s+(?:months?|mahine|mahina)|(?:a|one)\\s+year)\\b(?!\\s+ago)`);
  if((m=over.exec(low)))return{n:qeSpreadMonths(m[1]),a:m.index,b:m.index+m[0].length};
  const alone=/\b(?:spread|spreading|amorti[sz]e|amorti[sz]ed|amorti[sz]ing)\b(?:\s+(?:it|this|the\s+cost))?(?:\s+(?:evenly|equally))?(?:\s+(?:half[\s-]?yearly|semi[\s-]?annually|quarterly|yearly|annually))?/.exec(low);
  if(alone){
    const n=/\bhalf[\s-]?yearly\b|\bsemi[\s-]?annual(?:ly)?\b/.test(low)?6:/\bquarterly\b/.test(low)?3:/\b(?:yearly|annual|annually)\b/.test(low)?12:0;
    return{n,a:alone.index,b:alone.index+alone[0].length};
  }
  return null;
}
const QE_SPLITWORDS=/^(split|splitting|shared|sharing|equally|evenly|equal|half|halves|halfway|halfways|ways|way|between|among|amongst|friend|friends|roommate|roommates|flatmate|flatmates|colleague|colleagues|people|persons|others|roomie|mate|50[-\/]50|fifty-fifty)$/;
const QE_GENERIC=new Set(['salary','savings','saving','account','bank','card','credit','debit','current','wallet','my','the','main','personal','joint']);
const QE_BANK_ALIAS=new Set(['upi','gpay','googlepay','phonepe','paytm','bank','netbanking','neft','imps','debit']);
const QE_INCOME=/^(salary|received|receive|credited|refund|refunded|cashback|interest|income|earned|bonus|stipend|dividend|reimbursed|reimbursement)$/;
const QE_TRANSFER=/^(transfer|transferred|moved|move|withdrew|withdraw|withdrawn|atm|deposit|deposited)$/;
const QE_SPLIT=/^(split|shared|sharing|roommate|roommates|flatmate|flatmates|splitwise)$/;
// built-in guesses: what a word suggests → which of YOUR category names it can land on
const QE_HINTS=[
  [/^(grocer(y|ies)|vegetables?|veggies|fruits?|milk|doodh|atta|dal|rice|eggs?|bread|ration|provisions|blinkit|zepto|bigbasket|amazonfresh|flipkartminutes|bbdaily|instamart|jiomart|dmart|kirana|sabzi|sabji)$/,/grocer/,/food|eat|meal/],
  [/^(swiggy|zomato|coffee|chai|tea|lunch|dinner|breakfast|brunch|snacks?|food|khana|restaurant|cafe|canteen|mess|tiffin|dhaba|bakery|cake|sweets|mithai|icecream|pizza|burger|biryani|thali|dosa|idli|vada|paratha|momos|chaat|puri|panipuri|golgappa|bhel|meal|maggi|samosa|juice|kfc|mcdonalds|mcd|dominos|starbucks|chaayos|ccd|haldirams|subway|eatsure)$/,/food|eat|dining|restaurant|meal|cafe/],
  [/^(uber|ola|rapido|auto|rickshaw|metro|cab|taxi|bus|train|petrol|diesel|fuel|parking|toll|fastag|irctc|redbus|flight|indigo|airbnb|oyo|makemytrip|goibibo|cleartrip|travel)$/,/travel|transport|commute|fuel|cab|conveyance/],
  [/^(amazon|flipkart|myntra|ajio|meesho|nykaa|tatacliq|zara|uniqlo|ikea|decathlon|croma|westside|pantaloons|lifestyle|shopping|clothes|shoes|shirt|tshirt|jeans|kurta|furniture|electronics|headphones|earphones)$/,/shop/],
  [/^(netflix|spotify|prime|hotstar|jiocinema|sonyliv|zee5|movie|movies|pvr|inox|bookmyshow|youtube|concert|games?|steam|playstation)$/,/entertain|subscri|fun|movie|ott|leisure/],
  [/^(medicines?|medicine|pharmacy|doctor|dentist|hospital|clinic|checkup|apollo|1mg|pharmeasy|netmeds|chemist|tablets?|crocin|dolo|paracetamol|physio)$/,/health|medic|pharma/],
  [/^(gym|yoga|fitness|cultfit)$/,/fitness|gym|health/],
  [/^(haircut|salon|barber|parlour|parlor|spa|grooming|shave|manicure|pedicure)$/,/personal|care|groom|beauty|self/],
  [/^(books|course|courses|udemy|coursera|tuition|exam|school|college|stationery|kindle)$/,/educat|learn|stud|course|book/],
  [/^(electricity|wifi|internet|broadband|recharge|mobile|phone|gas|water|dth|bill|bills|jio|airtel|bsnl|vodafone|dishtv|tataplay|tatasky)$/,/bill|utilit|recharge|phone|internet/],
  [/^(rent|pg|hostel)$/,/rent|housing|accommodation/],
  [/^(gift|gifts|present)$/,/gift/],
];
const QE_INC_HINTS=[[/^(salary|stipend)$/,/salary|stipend|pay/],[/^(interest)$/,/interest/],[/^(refund|refunded|cashback|reimbursed|reimbursement)$/,/refund|cashback|reimburse/],[/^(dividend)$/,/dividend|invest/],[/^(bonus)$/,/bonus|salary/]];
const qeStem=w=>w.replace(/ies$/,'y').replace(/(es|s)$/,'');
/* one letter added, dropped or changed ("kotek" = "kotak") */
function qeEdit1(a,b){if(a===b)return true;if(Math.abs(a.length-b.length)>1)return false;let i=0,j=0,d=0;
  while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++d>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}
  return d+(a.length-i)+(b.length-j)<=1;}
const qeHas=(o,k)=>Object.prototype.hasOwnProperty.call(o,k); // own keys only ("constructor" isn't a number)
const qeR2=n=>Math.round(n*100)/100;

/* A number starting at token i: "450", "4.5k", "1.5 lakh", "two thousand five hundred" → {value, len} */
function qeNumAt(toks,i){
  let j=i,total=0,cur=null,any=false,digits=false;
  while(j<toks.length){
    const w=toks[j].l,m=w.match(/^(\d+(?:\.\d+)?)(k|l|lac|lakh|lakhs|cr)?$/);
    if(m){
      if(any)break; // a second number starts here
      cur=Number(m[1]);any=digits=true;j++;
      if(m[2]){total+=cur*QE_SUFFIX[m[2]];cur=0;break;}
      continue;
    }
    if(qeHas(QE_ONES,w)&&!(digits&&cur!==null)){
      const v=QE_ONES[w];
      if(cur>=1&&cur<=19&&v>=10&&j>i&&qeHas(QE_ONES,toks[j-1].l))cur=cur*100+v; // spoken prices: "four fifty" → 450, "twelve ninety" → 1290
      else cur=(cur||0)+v;
      any=true;j++;continue;
    }
    if(qeHas(QE_HI,w)&&!any&&j+1<toks.length&&QE_HI_MULT.test(toks[j+1].l)){cur=QE_HI[w];any=true;j++;continue;}
    if((w==='hundred'||w==='sau')&&(any||j===i)){cur=(cur||1)*100;any=true;j++;continue;}
    if(qeHas(QE_MULT,w)&&(any||w!=='k')){total+=(cur||1)*QE_MULT[w];cur=0;any=true;j++;continue;}
    if(w==='and'&&any&&j+1<toks.length&&(qeHas(QE_ONES,toks[j+1].l)||toks[j+1].l==='hundred')){j++;continue;}
    break;
  }
  return any?{value:qeR2(total+(cur||0)),len:j-i,digits}:null;
}

/* Your accounts as the parser sees them */
function qeAccounts(){
  const words=n=>String(n||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w&&!QE_GENERIC.has(w));
  return[...state.banks.map(b=>({key:`bank:${b.id}`,kind:'bank',id:b.id,name:b.name,words:words(b.name)})),
    ...state.cards.map(c=>({key:`cc:${c.id}`,kind:'cc',id:c.id,name:c.name,words:words(c.name)})),
    ...state.investments.accounts.map(a=>({key:`inv:${a.id}`,kind:'inv',id:a.id,name:a.name,words:words(a.name)})),
    {key:'cash',kind:'cash',id:'cash',name:'Cash',words:['cash']}];
}
const qeDefBank=()=>{const d=defaultAccountId('bank');return state.banks.some(b=>b.id===d)?d:state.banks[0]?.id;};
const qeDefCard=()=>{const d=defaultAccountId('cc');return state.cards.some(c=>c.id===d)?d:state.cards.length===1?state.cards[0].id:null;};
function qeAcctName(key){
  if(!key)return'';if(key==='cash')return'Cash';
  const[k,id]=key.split(':'),list=k==='bank'?state.banks:k==='cc'?state.cards:state.investments.accounts;
  return(list.find(x=>x.id===id)||{}).name||'';
}

/* What your past entries were filed under: word → {category: count}, per type (rebuilt when entries change) */
let _qeLearn=null;
function qeLearned(type){
  const sig=`${state.transactions.length}|${(state.transactions[state.transactions.length-1]||{}).id||''}`;
  if(!_qeLearn||_qeLearn.sig!==sig){
    const m={expense:{},income:{}};
    state.transactions.forEach(t=>{
      if((t.type!=='expense'&&t.type!=='income')||t.splitSettle||!t.category||!t.desc)return;
      new Set(String(t.desc).toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>=3&&!/^\d+$/.test(w)&&!QE_FILLER.has(w)).map(qeStem)).forEach(w=>{
        const e=m[t.type][w]=m[t.type][w]||{};e[t.category]=(e[t.category]||0)+1;});
    });
    _qeLearn={sig,m};
  }
  return _qeLearn.m[type];
}

/* ── The parser ──
   text → {text, type, amount, date, dateWord, category, catHow ('named' | 'learned' | 'guess'), account (key or
   null = the form's usual one), from, to, split ({mode: 'fronted' | 'owed', share, n} or null), forOthers, desc,
   missing: [...]} */
function qeParse(text){
  const src0=String(text||'').trim(),spr=qeSpreadFind(src0.toLowerCase());
  const src=spr?`${src0.slice(0,spr.a)} ${src0.slice(spr.b)}`.replace(/\s+/g,' ').trim():src0; // "over 3 months" is read here, not as an amount or a split
  const s=src.replace(/\bgoogle\s+pay\b/gi,'gpay').replace(/\bphone\s*(pe|pay)\b/gi,'phonepe').replace(/\bpay\s+tm\b/gi,'paytm').replace(/\btata\s+(play|sky)\b/gi,'tata$1').replace(/\bswiggy\s+instamart\b/gi,'instamart').replace(/\bamazon\s+fresh\b/gi,'amazonfresh').replace(/\bflipkart\s+minutes\b/gi,'flipkartminutes')
    .replace(/\b(?:[a-z]\s){2,}[a-z]\b/gi,m=>m.replace(/\s+/g,'')) // letters said one by one: "h d f c"
    .replace(/(\d),(?=\d)/g,'$1').replace(/₹\s*/g,'₹ ').replace(/\b(rs\.?|inr)(?=\d)/gi,'$1 ').replace(/(\d)(rs|rupees|₹)\b/gi,'$1 $2');
  const toks=s.split(/\s+/).filter(Boolean).map(o=>{const c=o.replace(/^[("'“‘]+|[)"'”’.,!?;:]+$/g,'');return{o:c,l:c.toLowerCase(),used:false};}).filter(t=>t.o);
  const L=i=>(toks[i]||{}).l||'',use=(i,n=1)=>{for(let k=i;k<i+n&&k<toks.length;k++)toks[k].used=true;};
  const t=today(),out={text:src0,spread:spr&&QE_SPREAD_OK.includes(spr.n)?spr.n:null,spreadWant:!!spr&&spr.n!==1,spreadSaid:spr?spr.n:null,type:'expense',amount:null,date:t,dateWord:'Today',dateFound:false,category:null,catHow:null,account:null,from:null,to:null,split:null,forOthers:false,desc:'',missing:[],suggest:[]};

  // dates first (so "5 dec" or "5th" isn't read as an amount)
  const setDate=(iso,word)=>{out.date=iso;out.dateWord=word;out.dateFound=true;};
  const pastDay=(d,mo,y)=>{let yy=y||Number(t.slice(0,4));let iso=`${yy}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;if(!y&&iso>t)iso=`${yy-1}${iso.slice(4)}`;return iso;};
  for(let i=0;i<toks.length;i++){
    const w=L(i);if(toks[i].used)continue;
    if(w==='today'||w==='aaj'){use(i);setDate(t,'Today');}
    else if(w==='day'&&L(i+1)==='before'&&L(i+2)==='yesterday'){use(i,3);setDate(aeAddDays(t,-2),'Day before yesterday');}
    else if(w==='yesterday'||w==='kal'){use(i);setDate(aeAddDays(t,-1),'Yesterday');}
    else if(w==='parso'||w==='parson'){use(i);setDate(aeAddDays(t,-2),'Day before yesterday');}
    else if(w==='night'&&L(i-1)==='last'){use(i-1,2);setDate(aeAddDays(t,-1),'Yesterday');}
    else if(/^(days?|din)$/.test(w)&&/^(ago|back|pehle|pahle)$/.test(L(i+1))){ // "two days ago", "3 din pehle"
      const v=L(i-1),n=/^\d{1,2}$/.test(v)?Number(v):qeHas(QE_NUMW,v)?QE_NUMW[v]:qeHas(QE_HI,v)?QE_HI[v]:v==='a'?1:0;
      if(n>=1&&n<=60&&Number.isInteger(n)){use(i-1,3);setDate(aeAddDays(t,-n),n===1?'Yesterday':n===2?'Day before yesterday':'');}
    }
    else if(qeHas(QE_WDAYS,w)&&(w.length>4||['on','last','this'].includes(L(i-1)))){
      const last=L(i-1)==='last',wd=QE_WDAYS[w],now=new Date(t+'T00:00:00').getDay();let back=(now-wd+7)%7;if(last&&back===0)back=7;
      use(i);if(['on','last','this'].includes(L(i-1)))use(i-1);
      const name=Object.keys(QE_WDAYS).find(k=>QE_WDAYS[k]===wd&&k.length>4);setDate(aeAddDays(t,-back),name[0].toUpperCase()+name.slice(1));
    }else if(/^\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?$/.test(w)){
      const[d,mo,y]=w.split(/[/-]/).map(Number);if(d>=1&&d<=31&&mo>=1&&mo<=12){use(i);if(L(i-1)==='on')use(i-1);setDate(pastDay(d,mo,y?(y<100?2000+y:y):0),'');}
    }else if(/^\d{1,2}(st|nd|rd|th)?$/.test(w)&&qeHas(QE_MONTHS,L(i+1))&&Number(w.match(/\d+/)[0])<=31){
      const y=/^\d{4}$/.test(L(i+2))?Number(L(i+2)):0;use(i,y?3:2);if(L(i-1)==='on')use(i-1);setDate(pastDay(Number(w.match(/\d+/)[0]),QE_MONTHS[L(i+1)],y),'');
    }else if(qeHas(QE_MONTHS,w)&&/^\d{1,2}(st|nd|rd|th)?$/.test(L(i+1))&&Number(L(i+1).match(/\d+/)[0])<=31){
      const y=/^\d{4}$/.test(L(i+2))?Number(L(i+2)):0;use(i,y?3:2);if(L(i-1)==='on')use(i-1);setDate(pastDay(Number(L(i+1).match(/\d+/)[0]),QE_MONTHS[w],y),'');
    }else if(/^\d{1,2}(st|nd|rd|th)$/.test(w)&&Number(w.match(/\d+/)[0])<=31){
      const d=Number(w.match(/\d+/)[0]),cur=Number(t.slice(8)),mo=Number(t.slice(5,7));use(i);if(L(i-1)==='on')use(i-1);
      setDate(d<=cur?`${t.slice(0,8)}${String(d).padStart(2,'0')}`:pastDay(d,mo===1?12:mo-1,mo===1?Number(t.slice(0,4))-1:Number(t.slice(0,4))),'');
    }
  }
  if(!out.dateWord){const d=aeDaysBetween(out.date,t);out.dateWord=d===0?'Today':d===1?'Yesterday':fmtDMY(out.date);}

  // numbers: the split ones ("my share 300", "3 ways") and the amount
  const nums=[];
  for(let i=0;i<toks.length;i++){
    if(toks[i].used)continue;
    const n=qeNumAt(toks,i);if(!n)continue;
    const prev=L(i-1),prev2=L(i-2),next=L(i+n.len);
    let role='amount';
    const gap=['is','was','of','would','be','comes','to','will','=','about'];let back=1;while(back<4&&gap.includes(L(i-back)))back++;
    if(L(i-back)==='share'||L(i-back)==='part'&&['my','mera','our'].includes(L(i-back-1))||['owe','owes'].includes(prev)&&['i','me'].includes(prev2)||['him','her','them'].includes(prev)&&['owe','owes'].includes(prev2)&&L(i-3)==='i')role='share'; // "I owe 400", "I owe him 250" 
    else if(['ways','way','people','persons','log'].includes(next)||['between','among','amongst'].includes(prev)||prev==='split'&&n.value<=20)role='n';
    else if(/^(friends|roommates|flatmates|colleagues|others|guys|people|persons)$/.test(next)||next==='other'&&/^(friends|people)$/.test(L(i+n.len+1)))role='people'; // "with 3 friends"
    else if(prev==='on'&&n.value>=1&&n.value<=31&&Number.isInteger(n.value)&&toks.some((x,k)=>(k<i||k>=i+n.len)&&!x.used&&/^\d/.test(x.l)))role='day';
    nums.push({i,len:n.len,value:n.value,digits:n.digits,role,cur:QE_CUR.has(prev)||QE_CUR.has(next)});
    i+=n.len-1;
  }
  const am=nums.filter(x=>x.role==='amount'),pick=am.find(x=>x.cur)||am.find(x=>x.digits)||am[0];
  if(pick){out.amount=pick.value;use(pick.i,pick.len);[pick.i-1,pick.i+pick.len].forEach(k=>{if(QE_CUR.has(L(k)))use(k);});}
  const dayN=nums.find(x=>x.role==='day');
  if(dayN){use(dayN.i-1,dayN.len+1);const d=dayN.value,cur=Number(t.slice(8)),mo=Number(t.slice(5,7));
    out.date=d<=cur?`${t.slice(0,8)}${String(d).padStart(2,'0')}`:pastDay(d,mo===1?12:mo-1,mo===1?Number(t.slice(0,4))-1:Number(t.slice(0,4)));out.dateWord=fmtDMY(out.date);out.dateFound=true;}

  // accounts: the one whose name you said most clearly; a card when you said "card", a bank for "account" / "upi"
  const accts=qeAccounts(),found=[],lw=toks.map(x=>x.l);
  const cardCtx=lw.some((w,k)=>w==='card'||w==='cc'||w==='credit'&&['card','cards'].includes(lw[k+1])),bankCtx=lw.some(w=>/^(account|acct|savings|debit|upi|netbanking|neft|imps)$/.test(w));
  const near=(w,v)=>w===v||w.length>=3&&v.startsWith(w)||w.length>=5&&v.length>=5&&qeEdit1(w,v);
  for(let i=0;i<toks.length;i++){
    const w=toks[i].l;if(toks[i].used||w.length<2)continue;
    let a=null;
    if(w==='cash')a=accts.find(x=>x.key==='cash');
    else if(!QE_GENERIC.has(w)&&!QE_FILLER.has(w)){
      let best=null,bs=0;
      accts.forEach(x=>{if(x.kind==='cash'||!x.words.some(v=>near(w,v)))return;
        let sc=x.words.includes(w)?2:1;sc+=x.words.filter(v=>v!==w&&lw.some((u,k)=>k!==i&&near(u,v))).length; // more of its name said
        if(cardCtx&&x.kind==='cc')sc+=1.5;if(bankCtx&&x.kind==='bank')sc+=1;
        const nx=lw[i+1]||'';if(/^(card|cc|credit)$/.test(nx)&&x.kind==='cc'||/^(account|acct|savings|saving|bank|debit)$/.test(nx)&&x.kind==='bank')sc+=2;
        if(sc>bs){bs=sc;best=x;}});
      a=best;
    }
    if(a){
      const prev=found.find(f=>f.key===a.key);
      if(prev){use(i);continue;} // "icici rupay": one account, two words
      const pw=L(i-1)==='my'||L(i-1)==='the'?L(i-2):L(i-1);
      found.push({i,key:a.key,kind:a.kind,role:pw==='from'?'from':['to','into','in'].includes(pw)?'to':''});use(i);
      if(['from','to','into','in','via','using','on','by','through','with'].includes(L(i-1)))use(i-1);
      a.words.forEach(v=>toks.forEach((x,k)=>{if(!x.used&&k!==i&&Math.abs(k-i)<=3&&near(x.l,v))use(k);})); // the rest of its name, said with it
    }
  }
  if(found.length||cardCtx||bankCtx)toks.forEach((x,k)=>{ // "...ICICI rupe credit card": how it was paid, not what
    if(QE_PAYWORDS.has(x.l))use(k);
    else if(!x.used&&found.some(f=>f.i===k-1)&&QE_PAYWORDS.has(L(k+1)))use(k);
  });
  const words=lw,has=re=>words.some(w=>re.test(w));
  const cardWord=words.findIndex((w,k)=>w==='card'||w==='cc'||w==='credit'&&words[k+1]==='card');
  const bankAlias=words.findIndex(w=>QE_BANK_ALIAS.has(w));

  // type
  const cardAt=k=>found.some(f=>f.kind==='cc'&&f.i===k)||['card','cc'].includes(words[k]);
  const isBill=words.some((w,k)=>(w==='bill'||w==='payment'||w==='dues')&&(cardAt(k-1)||['of','for'].includes(words[k+1])&&cardAt(k+2))
    ||w==='towards'&&[1,2,3].some(d=>cardAt(k+d))); // "paid 9000 towards icici credit card" 
  const withdraw=has(/^(withdrew|withdraw|withdrawn|atm)$/),deposit=words.some((w,k)=>/^(deposit|deposited)$/.test(w)&&!/^(rent|security|caution|advance|booking|token|refundable)$/.test(words[k-1]||'')); // "rent deposit" is spending
  const xfer=isBill||withdraw||deposit||has(/^(transfer|transferred|moved|move)$/)||found.some(f=>f.role==='from')&&found.some(f=>f.role==='to');
  const expCats=activeCats('expense').map(c=>c.toLowerCase());
  const incWord=words.some(w=>QE_INCOME.test(w))||words.some((w,k)=>w==='paid'&&['got','was','been','getting','get'].includes(words[k-1])||w==='me'&&words[k-1]==='paid'&&k>=2&&!['i','we'].includes(words[k-2]))||activeCats('income').some(c=>{const cl=c.toLowerCase();return c!=='Settlement'&&!['other','others','misc','miscellaneous','general'].includes(cl)&&!expCats.includes(cl)&&words.includes(cl);});
  if(xfer)out.type='transfer';else if(incWord)out.type='income';
  out.typeCue=!!(xfer||incWord); // the type came from words in the sentence, not the default

  if(out.type==='transfer'){
    const bankOf=()=>{const b=found.find(f=>f.kind==='bank');return b?b.key:qeDefBank()?`bank:${qeDefBank()}`:null;};
    if(isBill){
      const c=found.find(f=>f.kind==='cc');out.to=c?c.key:qeDefCard()?`cc:${qeDefCard()}`:null;
      const b=found.find(f=>f.kind!=='cc');out.from=b?b.key:bankOf();
      words.forEach((w,k)=>{if(['bill','payment','dues','card','cc','credit','paid','pay','paying','cleared','clear','towards'].includes(w))use(k);});
    }else if(withdraw){out.from=bankOf();out.to='cash';words.forEach((w,k)=>{if(/^(withdrew|withdraw|withdrawn|atm|cash)$/.test(w))use(k);});}
    else if(deposit){out.from='cash';const b=found.find(f=>f.kind==='bank');out.to=b?b.key:bankOf();words.forEach((w,k)=>{if(/^(deposit|deposited|cash)$/.test(w))use(k);});}
    else{
      const f=found.find(x=>x.role==='from'),to=found.find(x=>x.role==='to');
      out.from=f?f.key:null;out.to=to?to.key:null;
      const rest=found.filter(x=>x!==f&&x!==to);
      if(!out.from&&rest.length&&out.to)out.from=rest[0].key;
      if(!out.to&&rest.length&&out.from)out.to=rest[0].key;
      if(!out.from&&!out.to&&rest.length>=2){out.from=rest[0].key;out.to=rest[1].key;}
      if(!out.from&&out.to){const d=qeDefBank();if(d&&`bank:${d}`!==out.to)out.from=`bank:${d}`;}
      if(!out.from&&!out.to){const d=qeDefBank();if(d)out.from=`bank:${d}`;} // "moved 5000": from your default bank, ask where to
      words.forEach((w,k)=>{if(/^(transfer|transferred|moved|move)$/.test(w))use(k);});
    }
    if(!out.from)out.missing.push('from');if(!out.to)out.missing.push('to');
    if(out.from&&out.to&&out.from===out.to)out.missing.push('to');
  }else{
    const a=found.find(f=>f.kind!=='inv');
    if(a)out.account=a.key;
    else if(cardWord>=0&&qeDefCard()){out.account=`cc:${qeDefCard()}`;use(cardWord);if(words[cardWord]==='credit')use(cardWord+1);}
    else if(bankAlias>=0&&qeDefBank()){out.account=`bank:${qeDefBank()}`;use(bankAlias);}
  }

  // split ("you paid": fronted · "rahul paid": owed)
  if(out.type==='expense'){
    const splitWord=words.findIndex(w=>QE_SPLIT.test(w));
    const share=nums.find(x=>x.role==='share'),nNum=nums.find(x=>x.role==='n'),nSaid=qeSplitN(src.toLowerCase());
    const n=nNum||(nSaid?{value:nSaid}:null);
    const cue=splitWord>=0||!!share||!!nNum||/\b(half(?![\s-]?(?:a\s+)?year)|halves|halfway|halfways|equally|evenly|fifty[\s-]fifty)\b|\b50\s*[-\/]?\s*50\b/.test(src.toLowerCase());
    const PAYERS=['they','he','she','roommate','roommates','flatmate','flatmates','friend','someone','bro'];
    // a word we know (a category, a place or brand, something from your entries) isn't a person: "dinner paid 900"
    const known=w=>QE_FILLER.has(w)||QE_GENERIC.has(w)||activeCats('expense').concat(activeCats('income')).some(c=>qeStem(c.toLowerCase())===qeStem(w))||QE_HINTS.some(h=>h[0].test(w))||!!qeLearned('expense')[qeStem(w)];
    let paidBy=words.findIndex((w,k)=>(w==='paid'||w==='covered'||w==='picked'&&words[k+1]==='up')&&k>0&&!toks[k-1].used&&!['i','we','me','already','just','have','had','was','is','be','fully','card','bill'].includes(words[k-1])&&!/^\d/.test(words[k-1])
      &&(cue||PAYERS.includes(words[k-1])||!known(words[k-1])));
    const byIdx=words.findIndex((w,k)=>w==='paid'&&words[k+1]==='by'&&words[k+2]&&!toks[k+2].used&&!['me','card','cash','upi','bank'].includes(words[k+2])&&!/^\d/.test(words[k+2]));
    let payer=paidBy>0?toks[paidBy-1].o:'';
    if(paidBy<0&&byIdx>=0){payer=toks[byIdx+2].o;use(byIdx,3);paidBy=0;}
    const owes=words.includes('owe')||words.includes('owed');
    if(paidBy>=0||owes||cue){
      const mode=paidBy>=0||owes?'owed':'fronted';
      out.split={mode,share:share?share.value:n&&out.amount?qeR2(out.amount/n.value):null,n:n?n.value:null,payer};
      if(share){use(share.i,share.len);for(let k=share.i-1;k>=Math.max(0,share.i-5);k--){if(['share','part','is','was','would','be','of','my','mera','our','comes','to','will','about'].includes(L(k)))use(k);else break;}}
      if(nNum){use(nNum.i,nNum.len);[nNum.i-1,nNum.i+nNum.len].forEach(k=>{if(['ways','way','people','persons','log','between','among','amongst','split'].includes(L(k)))use(k);});}
      toks.forEach((x,k)=>{if(QE_SPLITWORDS.test(x.l)||qeHas(QE_NUMW,x.l)&&nSaid||x.l==='of'&&L(k+1)==='us'||x.l==='us'&&L(k-1)==='of'||/^\d+$/.test(x.l)&&nSaid&&Number(x.l)<=10&&!toks[k].used&&k!==pick?.i)use(k);}); // "with my friend", "between three of us"
      if(paidBy>0){use(paidBy-1,2);}
      words.forEach((w,k)=>{if(QE_SPLIT.test(w)||w==='owe'||w==='owed'||w==='with'&&QE_SPLIT.test(L(k+1)))use(k);});
      if(!out.split.share)out.missing.push('share');
      else if(out.amount&&out.split.share>out.amount)out.missing.push('share');
    }
    if(src.toLowerCase().includes('for others')||src.toLowerCase().includes('not mine')){out.forOthers=true;words.forEach((w,k)=>{if((w==='others'&&L(k-1)==='for')||(w==='mine'&&L(k-1)==='not')){use(k);use(k-1);}});if(out.split){out.split=null;out.missing=out.missing.filter(x=>x!=='share');}}
  }

  // category: named → learned from your entries → a built-in guess
  if(out.type!=='transfer'){
    const ctx=out.type,cats=activeCats(ctx).filter(c=>c!=='Settlement'&&!(ctx==='expense'&&c==='Loan EMI'));
    const low=src.toLowerCase();
    let cat=null,how=null;
    for(const c of cats){
      const cl=c.toLowerCase();
      if(cl.includes(' ')){if(low.includes(cl)){cat=c;break;}continue;}
      const k=toks.findIndex(x=>!x.used&&(x.l===cl||qeStem(x.l)===qeStem(cl)));
      if(k>=0){cat=c;use(k);break;}
    }
    if(cat)how='named';
    if(!cat){
      const learned=qeLearned(ctx),score={};
      toks.forEach(x=>{if(x.used||x.l.length<3||/^\d/.test(x.l)||QE_FILLER.has(x.l))return;const e=learned[qeStem(x.l)];if(!e)return;
        const tot=Object.values(e).reduce((a,b)=>a+b,0);Object.entries(e).forEach(([c,v])=>{if(cats.includes(c))score[c]=(score[c]||0)+v/tot;});});
      const best=Object.entries(score).sort((a,b)=>b[1]-a[1])[0];
      if(best&&best[1]>=0.5){cat=best[0];how='learned';}
    }
    if(!cat){
      const hints=ctx==='expense'?QE_HINTS:QE_INC_HINTS;
      outer:for(const x of toks){if(x.used)continue;for(const[re,...targets]of hints){if(!re.test(x.l))continue;
        for(const tg of targets){const c=cats.find(c=>tg.test(c.toLowerCase()));if(c){cat=c;how='guess';break outer;}}}}
    }
    out.category=cat;out.catHow=how;
    if(!cat)out.missing.push('category');
  }

  // what's left is the description
  const desc=toks.filter(x=>!x.used&&!QE_FILLER.has(x.l)&&!QE_CUR.has(x.l)&&!(out.type==='income'&&QE_INCOME.test(x.l)&&x.l!=='salary'&&x.l!=='bonus')).map(x=>x.o).join(' ').trim();
  out.desc=desc?desc[0].toUpperCase()+desc.slice(1):'';
  if(!(out.amount>0))out.missing.unshift('amount');
  return out;
}

/* ── Filling and saving the real form ── */
function qeApply(p,save){
  const n0=state.transactions.length;
  setTxn(p.type);
  if(p.type==='expense'){
    const split=document.getElementById('e-split-toggle'),oth=document.getElementById('e-others-toggle');
    if(split.checked){split.checked=false;toggleSplitPanel();}
    if(oth.checked!==!!p.forOthers){oth.checked=!!p.forOthers;toggleForOthers();}
    document.getElementById('e-amt').value=p.amount||'';
    setDateVal('e-date',p.date);
    selExpCat=p.category;renderChips('expense');
    if(p.account){const[k,id]=p.account.split(':');document.getElementById('e-actype').value=k==='cash'?'cash':k;fillExpInst();if(k!=='cash')document.getElementById('e-inst').value=id;}
    document.getElementById('e-desc').value=p.desc||'';
    const esp=document.getElementById('e-spread');if(esp){esp.value=String(QE_SPREAD_OK.includes(p.spread)?p.spread:1);if(esp.value!=='1')document.getElementById('e-more').open=true;}
    if(p.split){
      split.checked=true;toggleSplitPanel();setSplitMode(p.split.mode);
      const sh=document.getElementById('e-my-share');sh.value=p.split.share||'';sh.dataset.touched='1';
      document.getElementById('e-more').open=true;
    }
    updateMoreOptsSummary('expense');
    if(save)submitExpense();
  }else if(p.type==='income'){
    document.getElementById('i-amt').value=p.amount||'';
    setDateVal('i-date',p.date);
    selIncCat=p.category;renderChips('income');
    if(p.account){const[k,id]=p.account.split(':');document.getElementById('i-actype').value=k==='cash'?'cash':k;fillIncInst();if(k!=='cash')document.getElementById('i-inst').value=id;}
    document.getElementById('i-desc').value=p.desc||'';
    const isp=document.getElementById('i-spread');if(isp){isp.value=String(QE_SPREAD_OK.includes(p.spread)?p.spread:1);if(isp.value!=='1'){const mo=document.getElementById('i-more');if(mo)mo.open=true;}}
    updateMoreOptsSummary('income');
    if(save)submitIncome();
  }else{
    document.getElementById('t-amt').value=p.amount||'';
    setDateVal('t-date',p.date);
    fillTransferOpts();
    if(p.from)document.getElementById('t-from').value=p.from;
    if(p.to)document.getElementById('t-to').value=p.to;
    document.getElementById('t-note').value=p.desc||'';
    if(save)submitTransfer();
  }
  return state.transactions.length>n0;
}

/* ── Shared by the pop-up, the command palette and the benchmark page ── */
/* The 34 MB model's read of the description: its top 3 become the suggested taps, and it fills the category
   only when the rules found none and it has a clear lead */
async function qeSmart(p){
  if(!p||p.type==='transfer'||typeof qmReady!=='function'||!qmReady())return p;
  if(p.category&&p.catHow!=='guess')return p;
  const text=(p._catText||p.desc||p.text.replace(/[\d₹,.]+/g,' ')).trim();if(!text)return p;
  let r=null;try{r=await qmClassify(text,p.type);}catch(e){}
  if(!r)return p;
  p.suggest=r.top.map(x=>x.cat);
  if(r.sure&&!p.category){p.category=r.cat;p.catHow='model';} // fills a gap; a word-list match stays (the benchmark: overriding them did more harm than good)
  delete p._catText;
  return p;
}
const qeLooksLikeEntry=s=>/\d/.test(s)||Object.keys(QE_ONES).concat(['hundred','thousand','lakh','sau','hazaar','hazar']).some(w=>new RegExp(`\\b${w}\\b`,'i').test(s));
function qeMissingNow(p){
  const m=[];
  if(!(p.amount>0))m.push('amount');
  if(p.type!=='transfer'&&!p.category)m.push('category');
  if(p.type==='transfer'){if(!p.from)m.push('from');if(!p.to||p.to===p.from)m.push('to');}
  if(p.type==='expense'&&p.split&&(!(p.split.share>0)||p.amount&&p.split.share>p.amount))m.push('share');
  if(p.type!=='transfer'&&p.spreadWant&&!QE_SPREAD_OK.includes(p.spread))m.push('spread');
  return m;
}
const QE_MISSING_TXT={amount:'an amount',category:'a category',from:'where the money comes from',to:'where it goes',share:'your share',spread:'how many months to spread it over'};
function qeSummary(p){
  const T=p.type[0].toUpperCase()+p.type.slice(1);
  const mid=p.type==='transfer'?`${qeAcctName(p.from)||'?'} → ${qeAcctName(p.to)||'?'}`:[p.category||'?',p.split&&p.split.mode==='owed'?`${p.split.payer||'they'} paid`:qeAcctName(p.account)].filter(Boolean).join(' · ');
  return`${T} ${p.amount>0?fmt(p.amount):'₹?'} · ${mid} · ${p.dateWord||fmtDMY(p.date)}${p.split&&p.split.share?` · your share ${fmt(p.split.share)}`:''}${p.type!=='transfer'&&p.spread>1?` · over ${p.spread} months`:''}`;
}

/* A reply: read together with everything said so far. It fills what was asked and can change anything else it
   names. Returns what changed, in words, so the app can say what it took from the reply. */
function qeMerge(p,reply,asked,said){
  const before=JSON.stringify(p),r=qeParse(reply),low=reply.toLowerCase().trim(),need=asked||[],all=String(said||reply).toLowerCase();
  const nums=[...low.matchAll(/(\d+(?:\.\d+)?)/g)].map(m=>Number(m[1]));
  const was={amount:p.amount,category:p.category,account:p.account,date:p.date,from:p.from,to:p.to,share:p.split&&p.split.share,desc:p.desc,spread:p.spreadWant?p.spread:1};
  // spreading: "6 months" / "a year" / "6" when asked; "spread over 3 months" or "don't spread" at any time
  if(p.type!=='transfer'){
    const bare=need[0]==='spread'?low.match(new RegExp(`^(?:over\\s+|for\\s+|across\\s+)?(?:the\\s+)?(${QE_SPREAD_PER}|\\d{1,2})$`)):null;
    const n=r.spreadSaid!=null?r.spreadSaid:bare?(/^\d+$/.test(bare[1])?Number(bare[1]):qeSpreadMonths(bare[1])):need[0]==='spread'&&/^(no|nope|none|don['’]?t|this month( only)?|not)$/.test(low)?1:null;
    if(n===1){p.spreadWant=false;p.spread=null;}
    else if(n!=null){p.spreadWant=true;p.spreadSaid=n;p.spread=QE_SPREAD_OK.includes(n)?n:null;}
  }
  let named=null;
  if(p.type!=='transfer'){
    const cats=activeCats(p.type).filter(c=>c!=='Settlement');
    named=cats.find(c=>low===c.toLowerCase()||qeStem(low)===qeStem(c.toLowerCase()))||(r.type===p.type&&r.catHow==='named'?r.category:null);
    if(named){p.category=named;p.catHow='named';}
    else if(need.includes('category')){if(r.category&&r.type===p.type){p.category=r.category;p.catHow=r.catHow;}else p._catText=reply;}
  }
  // a split: how many people, from this reply first ("halfways", "3 ways") and then the whole conversation
  if(p.type==='expense'&&(need.includes('share')||p.split||r.split)){
    if(!p.split&&r.split)p.split={...r.split};
    if(p.split){
      const nHere=qeSplitN(low),nAll=qeSplitN(all),amt=p.amount||0;
      const shareHere=r.split&&r.split.share;
      const small=nums.filter(x=>!amt||x<=amt);
      if(shareHere)p.split.share=shareHere;
      else if(nHere&&amt){p.split.n=nHere;p.split.share=qeR2(amt/nHere);}
      else if(need[0]==='share'&&small.length&&!/ways?|people|persons/.test(low))p.split.share=small[0]; // a bare number answers the question asked
      else if(need.includes('share')&&/\b(equal|equally|evenly)\b/.test(low)&&nAll&&amt){p.split.n=nAll;p.split.share=qeR2(amt/nAll);}
      if(r.split&&r.split.mode==='owed'){p.split.mode='owed';if(r.split.payer)p.split.payer=r.split.payer;}
    }
  }
  if(need[0]==='amount'||need.includes('amount')&&!need.includes('share')){if(r.amount)p.amount=r.amount;} // "How much was it?" "900" is the amount, even in a split
  else if(r.amount&&!need.includes('share')&&/\b(make it|actually|change|it was|was|not|instead)\b/.test(low))p.amount=r.amount; // "make it 500"
  const acct=r.account||r.from||r.to;
  if(p.type==='transfer'){
    if(need.includes('from')&&acct)p.from=acct;
    else if(need.includes('to')&&acct)p.to=acct;
    else{if(r.from)p.from=r.from;if(r.to)p.to=r.to;}
  }else if(r.account&&!(p.split&&p.split.mode==='owed'))p.account=r.account;
  if(r.dateFound){p.date=r.date;p.dateWord=r.dateWord;}
  if(r.forOthers&&p.type==='expense'){p.forOthers=true;p.split=null;}
  if(!p.desc&&r.desc&&!named&&!need.includes('share'))p.desc=r.desc;
  const noted=[];
  if(p.amount!==was.amount&&p.amount)noted.push(fmt(p.amount));
  if(p.category!==was.category&&p.category)noted.push(p.category);
  if(p.account!==was.account&&p.account)noted.push(qeAcctName(p.account));
  if(p.from!==was.from&&p.from)noted.push(`from ${qeAcctName(p.from)}`);
  if(p.to!==was.to&&p.to)noted.push(`to ${qeAcctName(p.to)}`);
  if(p.date!==was.date)noted.push(p.dateWord||fmtDMY(p.date));
  if(p.split&&p.split.share&&p.split.share!==was.share)noted.push(`your share ${fmt(p.split.share)}`);
  const sNow=p.spreadWant?p.spread:1;
  if(sNow!==was.spread&&sNow!=null)noted.push(sNow>1?`spread over ${sNow} months`:'not spread');
  p._changed=JSON.stringify(p)!==before;
  return noted;
}

/* ── Combining a language model's reading with the rules (eval/qe-llm.js; the benchmark uses this, the app has no language model) ──
   The rules stay in charge of whatever they found; the model only fills what they left open, and only
   with something the sentence and your data back up:
   - amount: only when the rules found none, and the number is in the sentence ("450", "5k" → 5000)
   - type: only when no word said it; a transfer needs two different accounts of yours, income one of
     your income categories
   - account / from / to: only the empty ones, and only an account the sentence names
   - category: only when the rules found none, and only one of yours
   - date: only when the sentence has a date word the rules couldn't read
   - split: only when the sentence talks about splitting; the model may add the share or how many
   m = normalized model output (qlNormalize). Returns a new entry in the qeParse shape. */
const QE_DATE_CUE=/\b(yesterday|kal|parso|ago|last|before|previous|earlier|tomorrow|mon|monday|tue|tuesday|wed|wednesday|thu|thursday|fri|friday|sat|saturday|sun|sunday|weekend|jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december|\d{1,2}(st|nd|rd|th)|\d{1,2}[/-]\d{1,2})\b/;
const QE_SPLIT_CUE=/\b(split|splitting|share|shared|sharing|half|halves|halfway|halfways|ways|owe|owed|owes|between|among|amongst|equally|evenly|50-50|fifty-fifty)\b/;
function qeReconcile(r,m,text){
  if(!m)return r;
  const p=JSON.parse(JSON.stringify(r)),low=String(text||'').toLowerCase();
  const digits=new Set((low.replace(/(\d),(?=\d)/g,'$1').match(/\d+(?:\.\d+)?/g)||[]).map(Number));
  const said=n=>n>0&&(digits.has(n)||[...digits].some(d=>[1e3,1e5].some(u=>Math.abs(d*u-n)<0.5))); // "450", "5k" → 5000, "1.5 lakh"
  if(!(p.amount>0)&&m.amount>0&&(said(m.amount)||!digits.size&&/\b(hundred|thousand|lakh|sau|hazaar|hazar)\b/.test(low)))p.amount=m.amount;
  const words=low.split(/[^a-z0-9]+/).filter(Boolean);
  const named=k=>!!k&&(k==='cash'?words.includes('cash'):(qeAccounts().find(a=>a.key===k)||{words:[]}).words.some(v=>words.some(w=>w===v||w.length>=3&&v.startsWith(w)))); // the sentence names it
  if(!r.typeCue&&m.type&&m.type!==p.type){
    const ok=m.type==='transfer'?!!(m.from&&m.to&&m.from!==m.to&&named(m.from)&&named(m.to)):m.type==='income'?activeCats('income').includes(m.category):m.type==='expense';
    if(ok){p.type=m.type;if(p.type!=='expense'){p.split=null;p.forOthers=false;}
      if(p.type==='transfer'){p.from=m.from;p.to=m.to;p.account=null;}
      else{p.category=null;p.catHow=null;}}
  }
  if(p.type==='transfer'){
    if(!p.from&&m.from&&m.from!==p.to&&named(m.from))p.from=m.from;
    if(!p.to&&m.to&&m.to!==p.from&&named(m.to))p.to=m.to;
    p.category=null;
  }else{
    if(!p.account&&m.account&&!m.account.startsWith('inv:')&&named(m.account))p.account=m.account;
    if(!p.category&&m.category&&activeCats(p.type).includes(m.category)&&(m.type||'expense')===p.type){p.category=m.category;p.catHow='llm';}
  }
  if(!r.dateFound&&m.date&&m.date!==p.date&&m.date<=today()&&QE_DATE_CUE.test(low)){p.date=m.date;const d=aeDaysBetween(m.date,today());p.dateWord=d===0?'Today':d===1?'Yesterday':fmtDMY(m.date);}
  if(p.type==='expense'&&m.split&&QE_SPLIT_CUE.test(low)&&!p.forOthers){
    if(!p.split)p.split={mode:m.split.mode,share:null,n:null,payer:''};
    if(!p.split.share){
      if(m.split.share>0&&p.amount&&m.split.share<p.amount&&(said(m.split.share)||[2,3,4,5,6,8,10].some(k=>Math.abs(m.split.share*k-p.amount)<1)))p.split.share=m.split.share; // said, or an equal part
      else if(m.split.people>1&&m.split.people<=20&&p.amount){p.split.n=m.split.people;p.split.share=qeR2(p.amount/m.split.people);}
    }
  }
  if(!p.desc&&m.desc)p.desc=m.desc[0].toUpperCase()+m.desc.slice(1);
  p.missing=qeMissingNow(p);
  return p;
}
