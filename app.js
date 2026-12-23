import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, getDocFromServer, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, ADMIN_EMAIL } from "./config.js";

const $=i=>document.getElementById(i),MIN=60000,GRACE=5*MIN;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=u=>/^https?:\/\//i.test(u||'')?u:'';
const ext=(u,t)=>safe(u)?`<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`:'';
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
function toast(m){const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(t.h);t.h=setTimeout(()=>t.style.display='none',3200)}

if(firebaseConfig.apiKey.startsWith('PASTE')){$('app').innerHTML='<div class="card"><h3>Setup বাকি আছে</h3><p>config.js ফাইলে Firebase config বসাও।</p></div>';throw new Error('config missing')}
const fb=initializeApp(firebaseConfig),auth=getAuth(fb),db=getFirestore(fb);

const D={subjects:['Physics','Chemistry','Biology'],exams:[],notes:[],links:[],attempts:[],bank:[]};
let user=null,admin=false,view='home',arg=null,tab='check',flt={sub:'',ch:''},ov=[],draft=[],paper=null,key={},photos={},marksDraft={},imp={t:'',sub:'',ch:''},fimg='',name=store.get('neon-name')||'',subs=[],priv=[],offset=0,finishing=new Set();
const now=()=>Date.now()+offset;
const E=id=>D.exams.find(e=>e.id===id),A=id=>D.attempts.find(a=>a.id===id);
const status=e=>now()<e.from?'upcoming':now()>e.to?'closed':'ongoing';
const mine=eid=>D.attempts.find(a=>a.exam===eid&&a.uid===user?.uid);
const startMs=a=>a.start?.toMillis?a.start.toMillis():now();
const endOf=a=>{const e=E(a.exam);return Math.min(startMs(a)+e.dur*MIN,e.to)};
const lastOf=a=>{const e=E(a.exam);return e.broad?Math.min(startMs(a)+e.dur*MIN+GRACE,e.to+GRACE):endOf(a)};
const when=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true});
const local=t=>new Date(t-new Date().getTimezoneOffset()*MIN).toISOString().slice(0,16);
const opts=(l,v)=>l.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
const fig=q=>q.img?.startsWith('data:image/')?`<p><img src="${esc(q.img)}" alt="figure"></p>`:'';
const fail=e=>{console.error(e);toast('হয়নি: '+(e.code||e.message))};
const uid=()=>doc(collection(db,'bank')).id;

/* ---------- live data ---------- */
function soft(){const f=document.activeElement?.tagName;if(view==='exam'||(view==='admin'&&tab!=='check')||['INPUT','TEXTAREA','SELECT'].includes(f))return;render()}
function watch(ref,fn){return onSnapshot(ref,fn,e=>console.warn(e.code))}
watch(doc(db,'config','app'),s=>{if(s.data()?.subjects)D.subjects=s.data().subjects;soft()});
for(const k of['exams','notes','links'])watch(collection(db,k),s=>{D[k]=s.docs.map(d=>({id:d.id,...d.data()}));soft()});
onAuthStateChanged(auth,u=>{priv.forEach(x=>x());priv=[];D.attempts=[];D.bank=[];
 if(!u){signInAnonymously(auth).catch(fail);return}
 user=u;admin=!u.isAnonymous&&u.email===ADMIN_EMAIL;
 const src=admin?collection(db,'attempts'):query(collection(db,'attempts'),where('uid','==',u.uid));
 priv.push(watch(src,s=>{D.attempts=s.docs.map(d=>({id:d.id,...d.data({serverTimestamps:'estimate'})}));expire();soft()}));
 if(admin)priv.push(watch(collection(db,'bank'),s=>{D.bank=s.docs.map(d=>({id:d.id,...d.data()}));soft()}));
 render()});

/* ---------- navigation ---------- */
async function go(v,a){if(v!==view)flt={sub:'',ch:''};view=v;arg=a??null;paper=null;key={};photos={};
 try{if(v==='exam'||v==='result'){const at=A(a);paper=(await getDoc(doc(db,'papers',at.exam))).data();
   if(at.done)key=(await getDoc(doc(db,'keys',at.exam))).data()?.k||{};
   for(const p of(await getDocs(collection(db,'attempts',a,'photos'))).docs)photos[p.id]=p.data().data;
   if(v==='exam'){const saved=JSON.parse(store.get('neon-ans-'+a)||'null');if(saved){at.ans={...at.ans,...saved};if(!at.done)flush(at)}}}
  if(v==='report')await loadReport();}catch(e){fail(e);view='home'}
 render();scrollTo(0,0)}

/* ---------- home, exams, notes ---------- */
function card(e){const s=status(e),a=mine(e.id);let b=s==='ongoing'?`<button class="wide" data-act="start" data-id="${e.id}">Exam শুরু করো</button>`:`<button class="wide" disabled>${s==='upcoming'?'Locked · '+when(e.from)+'-এ খুলবে':'Exam শেষ'}</button>`;
 if(a)b=a.done?`<button class="alt wide" data-go="result" data-id="${a.id}">Result দেখো</button>`:`<button class="wide" data-go="exam" data-id="${a.id}">Exam চালিয়ে যাও</button>`;
 return`<div class="card"><div class="row"><span class="chip">${esc(e.sub)}</span><span class="chip ${s}">${{ongoing:'Ongoing',upcoming:'Upcoming',closed:'Closed'}[s]}</span></div><h3>${esc(e.title)}</h3><div class="mute">${esc(e.ch)} · ${esc(e.topic)}</div><div class="meta"><span>${+e.dur} মিনিট</span><span>${+e.marks} marks</span><span>${+e.count}টি প্রশ্ন</span><span>${s==='upcoming'?'শুরু '+when(e.from):'শেষ '+when(e.to)}</span></div>${b}</div>`}
function home(){const quotes=['ছোট ছোট চেষ্টাই একদিন বড় ফল হয়ে ফেরে।','আজকের একটা প্রশ্ন, কালকের আত্মবিশ্বাস।','ভুল মানেই শেখার পরের ধাপ।'];
 const on=D.exams.filter(e=>status(e)==='ongoing'),done=D.attempts.filter(a=>a.uid===user?.uid&&a.done);
 return`<section class="hero"><h1>স্বাগতম${name?', '+esc(name):''}</h1><p>"${quotes[new Date().getDate()%3]}"</p><label for="nm">Exam দেওয়ার আগে তোমার নাম লেখো</label><input id="nm" value="${esc(name)}" placeholder="পুরো নাম" maxlength="60"></section>
 <div class="stats"><div><b>${on.length}</b>Ongoing exam</div><div><b>${done.length}</b>Exam দিয়েছ</div><div><b>${D.notes.length}</b>Note</div></div>
 <h2>Subjects</h2><div class="subs">${D.subjects.map((n,i)=>`<div style="--c:${['#1d4ed8','#0e9384','#2e9e4f','#7a5af8','#dc6803'][i%5]}"><b>${esc(n)}</b>${D.exams.filter(e=>e.sub===n).length}টি exam</div>`).join('')}</div>
 <h2>Ongoing exam</h2>${on.map(card).join('')||'<p class="mute">এখন কোনো exam চলছে না।</p>'}`}
const chOf=x=>x.ch||'অন্যান্য',match=x=>(!flt.sub||x.sub===flt.sub)&&(!flt.ch||chOf(x)===flt.ch);
function filters(){const all=[...D.exams,...D.notes],s=[...new Set([...D.subjects,...all.map(x=>x.sub)])],c=[...new Set(all.filter(x=>!flt.sub||x.sub===flt.sub).map(chOf))];
 return`<div class="row"><select class="grow" id="fs" aria-label="Subject filter"><option value="">সব subject</option>${opts(s,flt.sub)}</select><select class="grow" id="fc" aria-label="Chapter filter"><option value="">সব chapter</option>${opts(c,flt.ch)}</select></div>`}
function overview(){const m=new Map();const add=(x,k)=>{const id=JSON.stringify([x.sub,chOf(x)]),r=m.get(id)||{sub:x.sub,ch:chOf(x),exam:0,note:0};r[k]++;m.set(id,r)};
 D.exams.forEach(x=>add(x,'exam'));D.notes.forEach(x=>add(x,'note'));ov=[...m.values()].sort((a,b)=>(a.sub+a.ch).localeCompare(b.sub+b.ch));
 return`<div class="card"><table><tr><th>Subject · Chapter</th><th>Exam</th><th>Note</th></tr>${ov.map((r,i)=>`<tr><td><button class="link" data-act="pick" data-id="${i}">${esc(r.sub)} · ${esc(r.ch)}</button></td><td>${r.exam}</td><td>${r.note}</td></tr>`).join('')}<tr><th>মোট</th><th>${D.exams.length}</th><th>${D.notes.length}</th></tr></table></div>`}
function examsView(){const l=D.exams.filter(match);return'<h1>সব exam</h1><h2>Overview</h2>'+overview()+'<h2>Filter</h2>'+filters()+([['ongoing','Ongoing'],['upcoming','Upcoming'],['closed','শেষ হওয়া']].map(([k,t])=>{const x=l.filter(e=>status(e)===k);return x.length?`<h2>${t} (${x.length})</h2>`+x.map(card).join(''):''}).join('')||'<p class="mute">কোনো exam নেই।</p>')}
function notesView(){const n=D.notes.filter(match),l=D.links.filter(x=>!flt.sub||x.sub===flt.sub);
 return`<h1>Notes ও class</h1><h2>Overview</h2>${overview()}<h2>Filter</h2>${filters()}<h2>Essential notes (${n.length})</h2>`+(n.map(x=>`<details class="card"><summary>${esc(x.t)}</summary><div class="mute">${esc(x.sub)} · ${esc(chOf(x))}</div><p>${esc(x.b)}</p>${ext(x.u,'PDF খোলো ↗')}</details>`).join('')||'<p class="mute">কোনো note নেই।</p>')+`<h2>Class link (${l.length})</h2>`+(l.map(x=>`<div class="card row"><div class="grow"><b>${esc(x.t)}</b><div class="mute">${esc(x.sub)}</div></div>${ext(x.u,'Class-এ যাও ↗')}</div>`).join('')||'<p class="mute">কোনো class link নেই।</p>')}

/* ---------- taking an exam ---------- */
async function start(id){name=$('nm')?.value.trim()||name;if(!name){toast('আগে Home-এ নাম লেখো');if(view!=='home')go('home');return}store.set('neon-name',name);
 const aid=id+'_'+user.uid,ref=doc(db,'attempts',aid);
 try{await setDoc(ref,{exam:id,uid:user.uid,name,start:serverTimestamp(),ans:{},mark:{},photos:{},done:false,pub:false,given:{},note:{}});
  const s=await getDocFromServer(ref),d=s.data();offset=d.start.toMillis()-Date.now();
  if(!A(aid))D.attempts.push({id:aid,...d});go('exam',aid)}catch(e){fail(e)}}
function exam(){const a=A(arg),e=E(a.exam),writing=now()<endOf(a);
 return`<div class="timer"><div class="row"><b class="grow"><span id="lbl">${writing?'সময় বাকি':'শুধু ছবি upload'}</span>: <span id="left"></span></b><button data-act="submit">Submit</button></div><div class="pal">${paper.q.map((q,n)=>`<button id="p_${q.id}" class="${(a.ans[q.id]??'')!==''||photos[q.id]?'done':''} ${a.mark[q.id]?'mark':''}" data-act="jump" data-id="${q.id}">${n+1}</button>`).join('')}</div></div>
 <h2>${esc(e.title)}</h2>${e.broad?'<p class="mute">লেখার সময় শেষে ছবি upload-এর জন্য extra ৫ মিনিট।</p>':''}`+
 paper.q.map((q,n)=>{const d=writing?'':'disabled';let f=q.type==='mcq'?q.o.map((o,k)=>`<label class="opt"><input type="radio" name="r${q.id}" data-ans="${q.id}" value="${k}" ${a.ans[q.id]===k?'checked':''} ${d}><span>${esc(o)}</span></label>`).join(''):`<textarea data-ans="${q.id}" ${d} placeholder="এখানে লেখো" maxlength="5000">${esc(a.ans[q.id])}</textarea>`;
  if(q.type==='broad')f+=`<label class="mute">খাতার ছবি<input type="file" accept="image/*" data-photo="${q.id}"></label>${photos[q.id]?`<img src="${esc(photos[q.id])}" alt="তোমার উত্তর">`:''}`;
  return`<div class="card" id="q_${q.id}"><div class="row"><b class="grow">${n+1}. <span class="mute">${q.type.toUpperCase()} · ${+q.marks} marks</span></b><button class="alt" data-act="mark" data-id="${q.id}">${a.mark[q.id]?'Marked':'পরে দেখব'}</button></div><p>${esc(q.text)}</p>${fig(q)}${f}</div>`}).join('')+'<button class="wide" data-act="submit">Submit exam</button>'}
let saveTimer;
function setAns(q,v){const a=A(arg);a.ans={...a.ans,[q]:v};store.set('neon-ans-'+a.id,JSON.stringify(a.ans));$('p_'+q)?.classList.toggle('done',v!=='');
 clearTimeout(saveTimer);saveTimer=setTimeout(()=>flush(a),800)}
function flush(a){clearTimeout(saveTimer);if(now()>endOf(a)+25000)return Promise.resolve();return updateDoc(doc(db,'attempts',a.id),{ans:a.ans}).catch(e=>console.warn(e.code))}
async function finish(id,manual){const a=A(id);if(!a||a.done||finishing.has(id))return;finishing.add(id);
 try{if(view==='exam'&&arg===id)await flush(a);await updateDoc(doc(db,'attempts',id),{done:true});a.done=true;store.del('neon-ans-'+id);toast(manual?'Submit হয়েছে':'সময় শেষ, auto-submit হয়েছে');if(view==='exam'&&arg===id)go('result',id)}
 catch(e){if(manual)fail(e)}finally{finishing.delete(id)}}
function expire(){for(const a of D.attempts)if(!a.done&&a.uid===user?.uid&&E(a.exam)&&now()>=lastOf(a))finish(a.id)}

/* ---------- result, report ---------- */
const shown=a=>a.done&&(a.pub||(E(a.exam)&&!E(a.exam).written));
const got=(a,q,k)=>q.type==='mcq'?(a.ans[q.id]===k[q.id]?.a?+q.marks:0):+(a.given?.[q.id]||0);
function result(){const a=A(arg),e=E(a.exam);if(!shown(a))return`<h1>Submit হয়েছে</h1><div class="card">Admin উত্তর check করে publish করলে result দেখা যাবে।</div>`;
 const total=paper.q.reduce((s,q)=>s+got(a,q,key),0);
 return`<h1>${total} / ${+e.marks}</h1><p class="mute">${esc(e.title)} · ${esc(a.name)}</p>`+paper.q.map(q=>{const g=got(a,q,key),k=key[q.id]||{},v=q.type==='mcq'?(q.o[a.ans[q.id]]??'উত্তর দাওনি'):(a.ans[q.id]||(photos[q.id]?'ছবি':'উত্তর দাওনি'));
  return`<div class="card"><p>${esc(q.text)}</p>${fig(q)}<div class="${g===+q.marks?'ok':'bad'}">তোমার উত্তর: ${esc(v)} (${g}/${+q.marks})</div>${q.type==='mcq'?`<div class="ok">সঠিক: ${esc(q.o[k.a])}</div>`:''}${a.note?.[q.id]?`<div>Admin comment: ${esc(a.note[q.id])}</div>`:''}<div class="mute">ব্যাখ্যা: ${esc(k.exp||'নেই')}</div></div>`}).join('')}
let rep=[];
async function loadReport(){rep=[];for(const a of D.attempts.filter(a=>a.uid===user.uid&&shown(a))){const [p,k]=await Promise.all([getDoc(doc(db,'papers',a.exam)),getDoc(doc(db,'keys',a.exam))]);if(p.exists())rep.push({a,e:E(a.exam),q:p.data().q,k:k.data()?.k||{}})}}
function report(){if(!rep.length)return'<h1>Progress report</h1><div class="card">এখনো কোনো result নেই। একটা exam দাও।</div>';
 const m={},wrong=[];rep.sort((x,y)=>startMs(x.a)-startMs(y.a)).forEach(({a,e,q,k})=>q.forEach(x=>{const c=e.sub+' › '+e.ch,t=m[c]??=[0,0],g=got(a,x,k);t[0]+=g;t[1]+=+x.marks;if(g<+x.marks)wrong.push([x,k[x.id]||{}])}));
 return`<h1>${esc(name)}-এর progress</h1><h2>Chapter report</h2>`+Object.entries(m).map(([c,[g,t]])=>`<div class="card">${esc(c)} <b>${Math.round(g/t*100)}%</b><div class="bar"><i style="width:${g/t*100}%"></i></div></div>`).join('')+
 '<h2>Exam history</h2>'+rep.map(({a,e,q,k})=>`<div class="card row"><span class="grow">${esc(e.title)}: ${q.reduce((s,x)=>s+got(a,x,k),0)}/${+e.marks}</span><button class="alt" data-go="result" data-id="${a.id}">দেখো</button></div>`).join('')+
 '<h2>ভুল প্রশ্নের practice</h2>'+(wrong.map(([q,k])=>`<details class="card"><summary>${esc(q.text)}</summary>${fig(q)}${q.o?`<p>${q.o.map(esc).join(' · ')}</p>`:''}<p class="ok">${q.o?'উত্তর: '+esc(q.o[k.a])+'<br>':''}${esc(k.exp)}</p></details>`).join('')||'<p>কোনো ভুল নেই।</p>')}

/* ---------- admin ---------- */
const over=a=>a.done||(E(a.exam)&&now()>lastOf(a));
function adminView(){if(!admin)return'<h1>Admin login</h1><div class="card"><input id="code" type="password" placeholder="Admin code" aria-label="Admin code"><button class="wide" data-act="login">Login</button></div>';
 const pend=D.attempts.filter(a=>over(a)&&!a.pub&&E(a.exam)?.written).length;
 return`<h1>Admin panel</h1><div class="tabs">${[['check','Check'+(pend?' ('+pend+')':'')],['exams','Exams'],['bank','Q bank'],['import','Import'],['content','Notes & class'],['more','More']].map(([k,l])=>`<button data-act="tab" data-id="${k}" ${tab===k?'aria-current="page"':''}>${l}</button>`).join('')}</div>`+({check,exams:adminExams,bank,import:importView,content,more})[tab]()}
let checkData={};
async function openCheck(id){const a=A(id),[p,k,ph]=await Promise.all([getDoc(doc(db,'papers',a.exam)),getDoc(doc(db,'keys',a.exam)),getDocs(collection(db,'attempts',id,'photos'))]);
 checkData[id]={q:p.data().q,k:k.data().k,ph:Object.fromEntries(ph.docs.map(d=>[d.id,d.data().data]))};render()}
function check(){const l=D.attempts.filter(a=>over(a)&&E(a.exam));return'<h2>Submission</h2>'+(l.map(a=>{const e=E(a.exam),c=checkData[a.id];
 let body=`<button class="alt" data-act="open" data-id="${a.id}">উত্তর খোলো</button>`;
 if(c)body=c.q.map(q=>{const v=q.type==='mcq'?(q.o[a.ans[q.id]]??'(উত্তর নেই)'):(a.ans[q.id]||'(লেখা নেই)'),d=marksDraft[a.id+q.id]||{};
   return`<p><b>${esc(q.text)}</b><br>${esc(v)}</p>${c.ph[q.id]?`<img src="${esc(c.ph[q.id])}" alt="খাতার ছবি">`:''}`+(q.type==='mcq'?`<div class="mute">${got(a,q,c.k)}/${+q.marks}</div>`:`<input type="number" min="0" max="${+q.marks}" step="0.5" data-md="${a.id+q.id}" data-f="g" value="${esc(d.g??a.given?.[q.id]??'')}" placeholder="marks / ${+q.marks}"><input data-md="${a.id+q.id}" data-f="n" value="${esc(d.n??a.note?.[q.id]??'')}" placeholder="comment">`)}).join('')+(e.written?`<button data-act="publish" data-id="${a.id}">Result publish</button> `:'')+`<button class="alt" data-act="retake" data-id="${a.id}">মুছে আবার দিতে দাও</button>`;
 return`<div class="card"><b>${esc(a.name)}</b><div class="mute">${esc(e.title)} · ${when(startMs(a))} · ${!e.written?'auto checked':a.pub?'published':'check বাকি'}</div>${body}</div>`}).join('')||'<p class="mute">এখনো কেউ submit করেনি।</p>')}
async function publish(id){const a=A(id),given={},note={};for(const q of checkData[id].q.filter(q=>q.type!=='mcq')){const d=marksDraft[id+q.id]||{},v=d.g??a.given?.[q.id]??'';if(v===''||+v<0||+v>+q.marks)return toast('সব marks ঠিকভাবে দাও');given[q.id]=+v;note[q.id]=d.n??a.note?.[q.id]??''}
 await updateDoc(doc(db,'attempts',id),{given,note,pub:true,done:true});toast('Published')}
async function retake(id){const ph=await getDocs(collection(db,'attempts',id,'photos'));for(const p of ph.docs)await deleteDoc(p.ref);await deleteDoc(doc(db,'attempts',id));toast('মুছে ফেলা হয়েছে');render()}
let xd={},picked=new Set(),mqImg='';
const xv=(k,d='')=>esc(xd[k]??d);
function manualForm(){const t=xd.mtype||'mcq';return`<details class="card" id="mbox" ${xd.open?'open':''}><summary>+ নিজে প্রশ্ন লেখো</summary><select data-xf="mtype" id="mtype" aria-label="Question type">${['mcq','short','broad'].map(x=>`<option ${x===t?'selected':''}>${x}</option>`).join('')}</select><textarea data-xf="mtext" placeholder="প্রশ্ন">${xv('mtext')}</textarea>${t==='mcq'?['A','B','C','D'].map((l,i)=>`<input data-xf="mo${i}" placeholder="Option ${l}" value="${xv('mo'+i)}">`).join('')+`<label class="mute">সঠিক উত্তর<select data-xf="ma">${['A','B','C','D'].map((l,i)=>`<option value="${i}" ${+xd.ma===i?'selected':''}>${l}</option>`).join('')}</select></label>`:''}<label class="mute">Marks<input data-xf="mmarks" type="number" min="0.5" step="0.5" value="${xv('mmarks',t==='mcq'?1:t==='short'?2:5)}"></label><textarea data-xf="mexp" placeholder="ব্যাখ্যা (optional)">${xv('mexp')}</textarea><label class="mute">ছবি / figure (optional)<input type="file" accept="image/*" id="mimg"></label>${mqImg?`<p><img src="${esc(mqImg)}" alt="figure"></p>`:''}<button class="wide" data-act="addQ">প্রশ্ন যোগ করো</button></details>`}
function picker(sub){const ch=(xd.xc||'').trim(),l=D.bank.filter(q=>q.sub===sub&&(!ch||q.ch===ch));
 return`<h3>প্রশ্ন বেছে নাও (<span id="pc">${picked.size}</span>টি বাছা হয়েছে)</h3><p class="mute">কিছু না বাছলে bank থেকে নিজে নিজে নেওয়া হবে।</p>`+(l.map(q=>`<label class="opt"><input type="checkbox" data-pick="${q.id}" ${picked.has(q.id)?'checked':''}><span>${esc(q.text)} <span class="mute">(${q.type}, ${+q.marks})</span></span></label>`).join('')||'<p class="mute">এই subject/chapter-এ এখনো প্রশ্ন নেই।</p>')}
function adminExams(){const sub=xd.xs||D.subjects[0];return`<h2>নতুন exam</h2><div class="card"><input id="xt" data-xf="xt" placeholder="Title" value="${xv('xt')}"><select id="xs" data-xf="xs" aria-label="Subject">${opts(D.subjects,sub)}</select><input id="xc" data-xf="xc" placeholder="Chapter" value="${xv('xc')}"><input id="xp" data-xf="xp" placeholder="Topic" value="${xv('xp')}"><div class="row"><label class="grow">Minutes<input id="xd" data-xf="xd" type="number" min="1" value="${xv('xd',20)}"></label><label class="grow">Auto হলে কয়টা<input id="xn" data-xf="xn" type="number" min="1" value="${xv('xn',10)}"></label></div><label>শুরু<input id="xf" data-xf="xf" type="datetime-local" value="${xv('xf',local(now()))}"></label><label>শেষ<input id="xe" data-xf="xe" type="datetime-local" value="${xv('xe',local(now()+120*MIN))}"></label></div>${manualForm()}<div class="card">${picker(sub)}<button class="wide" data-act="addExam">Exam তৈরি করো</button></div>`+`<h2>সব exam</h2>`+D.exams.map(e=>`<div class="card"><b>${esc(e.title)}</b><div class="mute">${status(e)} · ${+e.marks} marks</div><label>শুরু<input id="f_${e.id}" type="datetime-local" value="${local(e.from)}"></label><label>শেষ<input id="t_${e.id}" type="datetime-local" value="${local(e.to)}"></label><div class="row"><button data-act="retime" data-id="${e.id}">সময় save</button><button class="alt" data-act="lock" data-id="${e.id}">এখনই lock</button><button class="alt" data-act="delExam" data-id="${e.id}">মুছো</button></div></div>`).join('')}
async function addQ(){const sub=$('xs').value,ch=$('xc').value.trim(),type=xd.mtype||'mcq',text=(xd.mtext||'').trim();if(!ch)return toast('উপরে আগে Chapter লেখো');if(!text)return toast('প্রশ্ন লেখো');
 const q={sub,ch,type,text,marks:+(xd.mmarks||(type==='mcq'?1:type==='short'?2:5)),exp:xd.mexp||''};if(!(q.marks>0))return toast('Marks ঠিক করো');
 if(type==='mcq'){const all=[0,1,2,3].map(i=>(xd['mo'+i]||'').trim()),a=+(xd.ma||0);if(all.filter(Boolean).length<2||!all[a])return toast('অন্তত ২টা option আর সঠিক উত্তর দাও');q.o=all.filter(Boolean);q.a=all.slice(0,a).filter(Boolean).length}
 if(mqImg)q.img=mqImg;const id=uid();await setDoc(doc(db,'bank',id),q);if(!D.bank.some(x=>x.id===id))D.bank.push({id,...q});picked.add(id);
 for(const k of['mtext','mo0','mo1','mo2','mo3','ma','mexp','mmarks'])delete xd[k];mqImg='';xd.open=true;toast('প্রশ্ন যোগ হয়েছে');render()}
async function addExam(){const sub=$('xs').value,ch=$('xc').value.trim(),title=$('xt').value.trim(),from=+new Date($('xf').value),to=+new Date($('xe').value),dur=+$('xd').value,n=+$('xn').value;
 if(!title||!(to>from)||!(dur>0))return toast('Title, সময় আর minutes ঠিক করো');
 const pool=picked.size?[...picked].map(i=>D.bank.find(q=>q.id===i)).filter(q=>q&&q.sub===sub):D.bank.filter(q=>q.sub===sub&&(!ch||q.ch===ch)).sort(()=>Math.random()-.5).slice(0,n);if(!pool.length)return toast('আগে প্রশ্ন যোগ করো বা বেছে নাও');
 const id=uid(),b=writeBatch(db),k={};
 const q=pool.map(x=>{k[x.id]={exp:x.exp||''};if(x.type==='mcq')k[x.id].a=x.a;const p={id:x.id,type:x.type,text:x.text,marks:x.marks};if(x.o)p.o=x.o;if(x.img)p.img=x.img;return p});
 if(JSON.stringify(q).length>900000)return toast('Figure-এর size বেশি, প্রশ্ন কমাও');
 b.set(doc(db,'papers',id),{q});b.set(doc(db,'keys',id),{k});
 b.set(doc(db,'exams',id),{title,sub,ch:ch||'সব chapter',topic:$('xp').value.trim(),dur,from,to,count:q.length,marks:q.reduce((s,x)=>s+x.marks,0),broad:q.some(x=>x.type==='broad'),written:q.some(x=>x.type!=='mcq')});
 await b.commit();toast(q.length+'টা প্রশ্ন দিয়ে exam তৈরি');picked.clear();xd={};render()}
function bank(){const g={};D.bank.forEach(q=>((g[q.sub]??={})[q.ch]??=[]).push(q));
 return`<h2>Subject যোগ</h2><div class="row"><input class="grow" id="ns" placeholder="যেমন: Math"><button data-act="addSub">Add</button></div>`+D.subjects.map(s=>`<h2>${esc(s)}</h2>`+(Object.entries(g[s]||{}).map(([c,l])=>`<details class="card"><summary>${esc(c)} (${l.length})</summary>${l.map(q=>`<p><span class="mute">${q.type} · ${+q.marks}</span> ${esc(q.text)}</p>${fig(q)}<button class="alt" data-act="delQ" data-id="${q.id}">মুছো</button>`).join('')}</details>`).join('')||'<p class="mute">প্রশ্ন নেই।</p>')).join('')}
const SAMPLE='Q: নিউটনের একক কোন রাশির?\nA) ভর\nB) বল\nC) কাজ\nD) ক্ষমতা\nAns: B\nExp: বলের SI একক নিউটন।\n\nQ: জড়তা কী?\nType: short\nMarks: 2';
function importView(){return`<h2>Question import</h2><div class="card"><div class="row"><select class="grow" id="is" aria-label="Subject">${opts(D.subjects,imp.sub)}</select><input class="grow" id="ic" placeholder="Chapter" value="${esc(imp.ch)}"></div><textarea id="it" rows="10" aria-label="Questions" placeholder="${esc(SAMPLE)}">${esc(imp.t)}</textarea><label class="mute">PDF, JSON বা text file<input type="file" accept=".pdf,.json,.txt" id="ifile"></label><label class="mute">Figure (প্রথম প্রশ্নের জন্য, optional)<input type="file" accept="image/*" id="ifig"></label><button class="wide" data-act="preview">Preview</button></div>`+(draft.length?`<h3>Preview (${draft.length})</h3>`+draft.map(q=>`<div class="card"><span class="mute">${q.type} · ${q.marks}</span><p>${esc(q.text)}</p>${fig(q)}${q.o?q.o.map((o,k)=>`<div class="${k===q.a?'ok':''}">${k===q.a?'✓ ':''}${esc(o)}</div>`).join(''):''}</div>`).join('')+'<button class="wide" data-act="saveBank">Bank-এ save</button>':'')}
function parse(t){if(t[0]==='[')return JSON.parse(t);return t.split(/\n\s*\n/).map(b=>{const r={text:'',o:[]};b.split('\n').forEach(l=>{let m;if(m=l.match(/^\s*Q:\s*(.*)/i))r.text=m[1];else if(m=l.match(/^\s*[A-D][).]\s*(.*)/))r.o.push(m[1]);else if(m=l.match(/^\s*Ans:\s*([A-D])/i))r.a=m[1].toUpperCase().charCodeAt(0)-65;else if(m=l.match(/^\s*Exp:\s*(.*)/i))r.exp=m[1];else if(m=l.match(/^\s*Type:\s*(\w+)/i))r.type=m[1].toLowerCase();else if(m=l.match(/^\s*Marks:\s*(\d+)/i))r.marks=+m[1];else r.text+=' '+l});return r})}
function preview(){const t=imp.t.trim(),sub=$('is').value,ch=$('ic').value.trim();if(!ch||!t)return toast('Chapter আর প্রশ্ন দাও');let n=-1;
 try{draft=parse(t).map((r,i)=>{n=i;const type=['mcq','short','broad'].includes(r.type)?r.type:r.o?.length?'mcq':'short',q={sub,ch,type,text:String(r.text||'').trim(),marks:+r.marks||(type==='mcq'?1:type==='short'?2:5),exp:String(r.exp||'')};
  if(type==='mcq'){q.o=(r.o||[]).map(String);q.a=+r.a;if(q.o.length<2||!(q.a>=0&&q.a<q.o.length))throw 0}if(!q.text)throw 0;const img=!i&&fimg?fimg:r.img;if(img?.startsWith('data:image/'))q.img=img;return q});render()}
 catch(e){draft=[];toast(n<0?'JSON format ঠিক নেই':(n+1)+' নম্বর প্রশ্নে ভুল (option/Ans দেখো)')}}
async function readFile(f){if(!f.name.toLowerCase().endsWith('.pdf'))return f.text();
 const base='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/',lib=await import(base+'pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
 const pdf=await lib.getDocument({data:await f.arrayBuffer()}).promise;let out='';
 for(let i=1;i<=pdf.numPages;i++){const c=await(await pdf.getPage(i)).getTextContent();out+=c.items.map(x=>x.str+(x.hasEOL?'\n':'')).join('')+'\n\n'}return out}
function content(){const list=(k,a)=>a.map(x=>`<div class="card row"><span class="grow">${esc(x.t)}</span><button class="alt" data-act="del" data-id="${k}/${x.id}">মুছো</button></div>`).join('');
 return`<h2>Class link যোগ</h2><div class="card"><input id="lt" placeholder="Class-এর নাম"><select id="ls" aria-label="Subject">${opts(D.subjects)}</select><input id="lu" type="url" placeholder="https://…"><button class="wide" data-act="addLink">Link যোগ করো</button></div>${list('links',D.links)}
 <h2>Note যোগ</h2><div class="card"><select id="nsb" aria-label="Note subject">${opts(D.subjects)}</select><input id="nch" placeholder="Chapter"><input id="nt" placeholder="Title"><textarea id="nb" placeholder="Note"></textarea><input id="nu" type="url" placeholder="PDF link, যেমন Google Drive (optional)"><button class="wide" data-act="addNote">Note যোগ করো</button></div>${list('notes',D.notes)}`}
function more(){return'<h2>Backup</h2><div class="card"><button class="wide" data-act="backup">Backup download</button><p class="mute">Question bank, exam, note, link ও result (ছবি ছাড়া)।</p></div><h2>Logout</h2><button class="alt wide" data-act="logout">Admin থেকে বের হও</button>'}
function backup(){const u=URL.createObjectURL(new Blob([JSON.stringify(D)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='neon-backup.json';a.click();URL.revokeObjectURL(u)}

/* ---------- actions ---------- */
function shrink(file,max){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const s=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.6))};im.onerror=no;im.src=u})}
const acts={
 start:id=>start(id),
 pick:i=>{flt={sub:ov[i].sub,ch:ov[i].ch};render()},
 jump:id=>$('q_'+id).scrollIntoView({behavior:'smooth',block:'center'}),
 mark:(id,el)=>{const a=A(arg),v=!a.mark[id];a.mark={...a.mark,[id]:v};el.textContent=v?'Marked':'পরে দেখব';$('p_'+id).classList.toggle('mark',v);if(now()<endOf(a))updateDoc(doc(db,'attempts',a.id),{mark:a.mark}).catch(()=>{})},
 submit:(id,el)=>{if(el.dataset.sure)return finish(arg,true);el.dataset.sure=1;el.textContent='নিশ্চিত? আবার চাপো';setTimeout(()=>{delete el.dataset.sure;el.textContent='Submit'},3000)},
 login:async()=>{try{await signInWithEmailAndPassword(auth,ADMIN_EMAIL,$('code').value)}catch(e){toast('Code ভুল')}},
 logout:()=>signOut(auth),
 tab:id=>{tab=id;render()},open:openCheck,publish,
 retake:(id,el)=>{if(el.dataset.sure)return retake(id);el.dataset.sure=1;el.textContent='নিশ্চিত? আবার চাপো'},
 addExam,addQ,
 retime:async id=>{const from=+new Date($('f_'+id).value),to=+new Date($('t_'+id).value);if(!(to>from))return toast('সময় ঠিক করো');await updateDoc(doc(db,'exams',id),{from,to});toast('Save হয়েছে')},
 lock:async id=>{const t=Date.now();await updateDoc(doc(db,'exams',id),{to:t});toast('Lock হয়েছে');render()},
 delExam:async(id,el)=>{if(!el.dataset.sure){el.dataset.sure=1;el.textContent='নিশ্চিত?';return}for(const c of['exams','papers','keys'])await deleteDoc(doc(db,c,id));render()},
 addSub:async()=>{const v=$('ns').value.trim();if(!v||D.subjects.includes(v))return;D.subjects=[...D.subjects,v];await setDoc(doc(db,'config','app'),{subjects:D.subjects});render()},
 delQ:async id=>{await deleteDoc(doc(db,'bank',id));render()},
 preview,
 saveBank:async()=>{const b=writeBatch(db);draft.slice(0,400).forEach(q=>b.set(doc(db,'bank',uid()),q));const n=draft.length;if(n>400)return toast('একবারে ৪০০-র বেশি না');await b.commit();draft=[];fimg='';imp.t='';toast(n+'টা প্রশ্ন save হয়েছে');tab='bank';render()},
 addLink:async()=>{const t=$('lt').value.trim(),u=$('lu').value.trim();if(!t||!safe(u))return toast('নাম আর https:// link দাও');await setDoc(doc(db,'links',uid()),{t,u,sub:$('ls').value});toast('Link যোগ হয়েছে');render()},
 addNote:async()=>{const t=$('nt').value.trim(),ch=$('nch').value.trim(),u=$('nu').value.trim();if(!t||!ch)return toast('Chapter আর title দাও');if(u&&!safe(u))return toast('PDF link https:// দিয়ে শুরু হবে');await setDoc(doc(db,'notes',uid()),{t,ch,u,b:$('nb').value,sub:$('nsb').value});toast('Note যোগ হয়েছে');render()},
 del:async id=>{await deleteDoc(doc(db,...id.split('/')));render()},
 backup};
document.addEventListener('click',async ev=>{const el=ev.target.closest('[data-act],[data-go]');if(!el||el.disabled)return;
 try{if(el.dataset.go)await go(el.dataset.go,el.dataset.id);else await acts[el.dataset.act](el.dataset.id,el)}catch(e){fail(e)}});
document.addEventListener('input',ev=>{const t=ev.target,d=t.dataset;
 if(t.id==='nm'){name=t.value.trim();store.set('neon-name',name)}
 if(t.id==='it')imp.t=t.value;if(t.id==='ic')imp.ch=t.value;if(t.id==='is')imp.sub=t.value;
 if(d.xf)xd[d.xf]=t.value;
 if(d.md)(marksDraft[d.md]??={})[d.f]=t.value;
 if(d.ans)setAns(d.ans,t.type==='radio'?+t.value:t.value)});
document.addEventListener('change',async ev=>{const t=ev.target;
 try{if(t.dataset.pick){t.checked?picked.add(t.dataset.pick):picked.delete(t.dataset.pick);$('pc').textContent=picked.size}
  if(t.id==='xs'){xd.xs=t.value;picked.clear();render()}
  if(t.id==='xc'||t.id==='mtype'){xd[t.dataset.xf]=t.value;if(t.id==='mtype'){delete xd.mmarks;xd.open=true}render()}
  if(t.id==='fs'){flt={sub:t.value,ch:''};render()}
  if(t.id==='fc'){flt.ch=t.value;render()}
  const f=t.files?.[0];if(!f)return;
  if(t.id==='ifile'){imp.t=(await readFile(f)).trim();$('it').value=imp.t;toast('File পড়া হয়েছে, দেখে Preview দাও')}
  if(t.id==='mimg'){mqImg=await shrink(f,600);xd.open=true;render()}
  if(t.id==='ifig'){fimg=await shrink(f,600);toast('Figure নেওয়া হয়েছে')}
  if(t.dataset.photo){const q=t.dataset.photo,a=A(arg),data=await shrink(f,1100);toast('Upload হচ্ছে…');
   await setDoc(doc(db,'attempts',a.id,'photos',q),{data});await updateDoc(doc(db,'attempts',a.id),{photos:{...a.photos,[q]:true}});a.photos={...a.photos,[q]:true};photos[q]=data;toast('ছবি upload হয়েছে');render()}
 }catch(e){fail(e)}});

function render(){for(const k of['home','exams','notes','report','admin'])$('nav-'+k).toggleAttribute('aria-current',k===view);
 if((view==='exam'||view==='result')&&(!paper||!A(arg)))view='home';
 $('app').innerHTML=({home,exams:examsView,notes:notesView,exam,result,report,admin:adminView})[view]();
 window.renderMathInElement?.($('app'),{delimiters:[{left:'$',right:'$',display:false}],throwOnError:false});tick()}
const fmt=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
let wasWriting=true;
function tick(){expire();if(view!=='exam'||!$('left'))return;const a=A(arg);if(!a||a.done)return;const w=now()<endOf(a);$('left').textContent=fmt((w?endOf(a):lastOf(a))-now());
 if(wasWriting&&!w){wasWriting=false;render()}else wasWriting=w}
setInterval(tick,1000);
