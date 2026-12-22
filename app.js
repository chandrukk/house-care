{
const APP_VERSION='2026-12-22 (v10)';
const TZ='America/New_York';
const L=HCLib,V=HCVoice,AI=HCAI,IC=HCIcs,SC=HCScan,WK=HCWeekend,RC=HCRecalls,SH=HCShare;
const TABS=[['home','Home'],['plan','Plan'],['house','House'],['cars','Cars'],['log','Log'],['vendors','Vendors'],['costs','Costs'],['settings','Settings']];
const TRADES={plumber:'Plumber',hvac:'Heating and AC',pest:'Pest control',lawn:'Lawn and garden',electrician:'Electrician',roofer:'Roofer',gutters:'Gutters',tree:'Tree service',chimney:'Chimney',cleaner:'Cleaning',movers:'Movers',appliance:'Appliance repair',handyman:'Handyman',car:'Car service',other:'Other'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,10);
const pad2=n=>String(n).padStart(2,'0');
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const todayS=()=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}catch(e){const d=new Date();return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())}};
const fmtD=s=>s&&/^\d{4}-\d{2}-\d{2}$/.test(s)?pd(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:s.slice(0,4)===todayS().slice(0,4)?undefined:'numeric'}):'';
const fmtDay=s=>pd(s).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
const fmtT=t=>{if(!t)return '';let[h,m]=t.split(':').map(Number);const ap=h>=12?'pm':'am';h=h%12||12;return h+(m?':'+pad2(m):'')+ap};
const money=n=>'$'+(Math.round((+n||0)*100)/100).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2});
const num=v=>{const n=parseFloat(String(v??'').replace(/[$,]/g,''));return Number.isFinite(n)?n:0};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const $=id=>document.getElementById(id);
const main=$('main'),dlg=$('dlg'),dlgb=$('dlgbody');

/* ---------- state ---------- */
const BLANK=()=>({v:1,profile:{setup:false},items:[],cars:[],log:[],vendors:[],appts:[],fixes:[],quotes:[],docs:[],tasks:{},custom:[],settings:{remindAt:'08:00',digestDay:0,digestAt:'18:00'},rev:0});
// VW: set when this phone is only looking at someone else's shared home. S then holds that home, and nothing is saved over this phone's own data.
let VW=null,editing=false,S=BLANK(),loadErr='',tab='home',planFilter='all',costYear=todayS().slice(0,4),setupStep=0,setupDraft=null,docReview=null,busy='';
try{const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h))tab=h}catch(e){}
const KEY='housecare',KEYK='housecare-gemini-key',TOKK='housecare-gh-token',FEEDK='housecare-feed';
const D=/^\d{4}-\d{2}-\d{2}$/,T=/^([01]\d|2[0-3]):[0-5]\d$/;
const arr=a=>Array.isArray(a)?a.filter(x=>x&&typeof x==='object'):[];
const s_=(v,n)=>String(v??'').slice(0,n||200);
const id_=v=>String(v??'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,20);
function norm(x){
  const o=Object.assign(BLANK(),x&&typeof x==='object'?x:{});
  o.profile=o.profile&&typeof o.profile==='object'&&!Array.isArray(o.profile)?Object.fromEntries(Object.entries(o.profile).filter(([k])=>/^[a-zA-Z_]{1,20}$/.test(k)).map(([k,v])=>[k,typeof v==='boolean'?v:s_(v,80)])):{setup:false};if(o.profile.photo)o.profile.photo=id_(o.profile.photo);if(o.profile.setup&&!D.test(o.profile.since||''))o.profile.since=todayS();
  o.items=arr(o.items).map(i=>({id:id_(i.id)||uid(),cat:own(L.CATS,i.cat)?i.cat:'other',name:s_(i.name,60),brand:s_(i.brand,40),model:s_(i.model,40),serial:s_(i.serial,40),installed:s_(i.installed,10),warranty:D.test(i.warranty||'')?i.warranty:'',location:s_(i.location,40),size:s_(i.size,30),notes:s_(i.notes,500),manual:/^https?:\/\//.test(i.manual||'')?s_(i.manual,300):'',photo:id_(i.photo),retired:D.test(i.retired||'')?i.retired:''}));
  o.cars=arr(o.cars).map(c=>({id:id_(c.id)||uid(),name:s_(c.name,40),make:s_(c.make,30),model:s_(c.model,30),year:s_(c.year,4),fuel:['gas','hybrid','ev'].includes(c.fuel)?c.fuel:'gas',miles:Math.max(0,Math.round(num(c.miles))),milesAt:D.test(c.milesAt||'')?c.milesAt:'',perMonth:Math.max(0,Math.round(num(c.perMonth))),inspDue:s_(c.inspDue,10),regDue:s_(c.regDue,10),winterTires:!!c.winterTires,notes:s_(c.notes,300)}));
  o.log=arr(o.log).filter(l=>D.test(l.date||'')).map(l=>({id:id_(l.id)||uid(),date:l.date,title:s_(l.title,120),targetType:['house','item','car'].includes(l.targetType)?l.targetType:'house',targetId:id_(l.targetId),tasks:Array.isArray(l.tasks)?l.tasks.map(t=>String(t??'').replace(/[^A-Za-z0-9_:-]/g,'').slice(0,60)).slice(0,20):[],vendorId:id_(l.vendorId),parts:Math.max(0,num(l.parts)),labor:Math.max(0,num(l.labor)),cost:Math.max(0,num(l.cost)),miles:Math.max(0,Math.round(num(l.miles))),milesEst:Math.max(0,Math.round(num(l.milesEst))),notes:s_(l.notes,1000),photo:id_(l.photo),fixId:id_(l.fixId)}));
  o.vendors=arr(o.vendors).map(v=>({id:id_(v.id)||uid(),name:s_(v.name,60),trade:own(TRADES,v.trade)?v.trade:'other',phone:s_(v.phone,30),email:s_(v.email,80),notes:s_(v.notes,500)}));
  o.appts=arr(o.appts).filter(a=>D.test(a.date||'')).map(a=>({id:id_(a.id)||uid(),date:a.date,time:T.test(a.time||'')?a.time:'',title:s_(a.title,100),vendorId:id_(a.vendorId),notes:s_(a.notes,500),done:!!a.done}));
  o.fixes=arr(o.fixes).map(f=>({id:id_(f.id)||uid(),title:s_(f.title,120),priority:['urgent','soon','later','normal'].includes(f.priority)?f.priority:'soon',status:['open','scheduled','done'].includes(f.status)?f.status:'open',targetType:['house','item','car'].includes(f.targetType)?f.targetType:'house',targetId:id_(f.targetId),vendorId:id_(f.vendorId),location:s_(f.location,60),notes:s_(f.notes,1000),created:D.test(f.created||'')?f.created:todayS(),done:D.test(f.done||'')?f.done:''}));
  const fids=new Set(o.fixes.map(f=>f.id));const lines=a=>(Array.isArray(a)?a:[]).map(x=>s_(x,100).trim()).filter(Boolean).slice(0,12);
  o.quotes=arr(o.quotes).map(q=>({id:id_(q.id)||uid(),fixId:id_(q.fixId),vendor:s_(q.vendor,60),phone:s_(q.phone,30),total:Math.max(0,num(q.total)),date:D.test(q.date||'')?q.date:todayS(),until:D.test(q.until||'')?q.until:'',includes:lines(q.includes),excludes:lines(q.excludes),guarantee:s_(q.guarantee,120),docId:id_(q.docId),chosen:!!q.chosen})).filter(q=>fids.has(q.fixId));
  const tk={};if(o.tasks&&typeof o.tasks==='object')Object.entries(o.tasks).forEach(([k,v])=>{k=String(k).replace(/[^A-Za-z0-9_:-]/g,'');if(k&&v&&typeof v==='object'){const c={};if(v.off)c.off=true;if(v.asked)c.asked=true;if(Array.isArray(v.every)&&+v.every[0]>0&&['mo','y','w'].includes(v.every[1]))c.every=[+v.every[0],v.every[1]];['lastDone','snooze','firstDue','dueBy','dueFrom','skipTo','skipAt'].forEach(f=>{if(D.test(v[f]||''))c[f]=v[f]});if(v.mi!=null&&num(v.mi)>=0)c.mi=num(v.mi);if(num(v.dueMiles)>0)c.dueMiles=Math.round(num(v.dueMiles));if(v.note)c.note=s_(v.note,300);tk[k.slice(0,60)]=c}});o.tasks=tk;
  o.custom=arr(o.custom).map(c=>({id:id_(c.id)||uid(),title:s_(c.title||'Task',100),area:s_(c.area||'Custom',30),target:id_(c.target||'house'),every:Array.isArray(c.every)&&+c.every[0]>0&&['mo','y','w'].includes(c.every[1])?[+c.every[0],c.every[1]]:[1,'y'],on:Array.isArray(c.on)?c.on.filter(x=>Array.isArray(x)&&x[0]>=1&&x[0]<=12).map(x=>[+x[0],+x[1]||1]).slice(0,4):null,mi:Math.max(0,num(c.mi)),who:s_(c.who||'DIY',40),how:s_(c.how,200),vendorId:id_(c.vendorId),once:!!c.once,atMiles:Math.max(0,Math.round(num(c.atMiles)))}));
  o.docs=arr(o.docs).map(d=>({id:id_(d.id)||uid(),title:s_(d.title||'Document',80),kind:own(SC.KINDS,d.kind)?d.kind:'other',date:D.test(d.date||'')?d.date:'',added:D.test(d.added||'')?d.added:todayS(),targetType:['house','item','car'].includes(d.targetType)?d.targetType:'house',targetId:id_(d.targetId),logId:id_(d.logId),files:Array.isArray(d.files)?d.files.map(id_).filter(Boolean).slice(0,30):[],notes:s_(d.notes,500)}));
  const st=o.settings&&typeof o.settings==='object'?o.settings:{};o.settings={remindAt:T.test(st.remindAt||'')?st.remindAt:'08:00',digestDay:[-1,0,1,2,3,4,5,6].includes(+st.digestDay)?+st.digestDay:0,digestAt:T.test(st.digestAt||'')?st.digestAt:'18:00'};
  o.recalls=RC.clean(o.recalls);
  o.rev=Math.max(0,parseInt(o.rev,10)||0);
  return o;
}
let saveTimer=null,dirty=false,lastRaw=null;
// Another tab saved something newer: take it over, so this tab does not write its old copy on top.
function syncIn(){if(dirty||VW)return;let r=null;try{r=localStorage.getItem(KEY)}catch(e){}if(!r||r===lastRaw)return;
  try{S=norm(JSON.parse(r))}catch(e){return}lastRaw=r;planCache=null;refresh()}
function save(){if(VW)return;dirty=true;shareSoon();S.rev++;clearTimeout(saveTimer);saveTimer=setTimeout(flushNow,400);feedSoon()}
function flushNow(){if(saveTimer){clearTimeout(saveTimer);saveTimer=null}if(!dirty||VW)return;try{const r=JSON.stringify(S);localStorage.setItem(KEY,r);lastRaw=r;dirty=false}catch(e){toast('Could not save on this phone. Storage may be full.')}}
addEventListener('pagehide',flushNow);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushNow();else{syncIn();checkUpdate();refresh();feedStale();recallAuto();shareTick()}});
addEventListener('storage',e=>{if(e.key===KEY)syncIn()});
function loadLocal(){let r=null;try{r=localStorage.getItem(KEY)}catch(e){}
  if(r){try{const raw=JSON.parse(r);S=norm(raw);lastRaw=r;if(S.profile.since!==((raw&&raw.profile)||{}).since)dirty=true,flushNow()}catch(e){try{localStorage.setItem(KEY+'-damaged-'+Date.now(),r)}catch(x){}S=BLANK();loadErr='Your saved data could not be read, so it was set aside on this phone. Restore a backup in Settings.'}}}

/* ---------- photos (IndexedDB, not in backups) ---------- */
let idb=null;
function pdb(){if(idb)return idb;idb=new Promise((ok,no)=>{try{const r=indexedDB.open('housecare',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}});return idb}
async function putPhoto(blob){const id='p'+uid();const db=await pdb();await new Promise((ok,no)=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(blob,id);tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});return id}
async function putPhotoAs(id,blob){const db=await pdb();await new Promise((ok,no)=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(blob,id);tx.oncomplete=ok;tx.onerror=()=>no(tx.error)})}
// Deletes a photo unless something else (a document, a log entry) still uses it. Call it after the state has changed.
function dropPhoto(id){if(id&&!SC.fileIdsOf(S).includes(id))delPhoto(id)}
async function getPhoto(id){if(!id)return null;try{const db=await pdb();return await new Promise(ok=>{const r=db.transaction('photos').objectStore('photos').get(id);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>ok(null)})}catch(e){return null}}
async function delPhoto(id){if(!id)return;try{const db=await pdb();db.transaction('photos','readwrite').objectStore('photos').delete(id)}catch(e){}}
const urls={};
async function showPhotos(){document.querySelectorAll('img[data-photo]').forEach(async im=>{const id=im.dataset.photo;if(!urls[id]){const b=await getPhoto(id);if(!b)return;urls[id]=URL.createObjectURL(b)}im.src=urls[id];im.hidden=false});
  document.querySelectorAll('a[data-file]').forEach(async a=>{const id=a.dataset.file;if(!urls[id]){const b=await getPhoto(id);if(!b){a.replaceWith(Object.assign(document.createElement('span'),{className:'sub',textContent:'This file is not on this phone.'}));return}urls[id]=URL.createObjectURL(b)}a.href=urls[id];a.hidden=false})}

/* ---------- model helpers ---------- */
const item=id=>S.items.find(i=>i.id===id);
const car=id=>S.cars.find(c=>c.id===id);
const vendor=id=>S.vendors.find(v=>v.id===id);
const carName=c=>c.name||[c.make,c.model].filter(Boolean).join(' ')||'Car';
const itemName=i=>i.name||(L.CATS[i.cat]||{}).name||'Item';
function targetName(type,id){if(type==='item'){const i=item(id);return i?itemName(i):'Item'}if(type==='car'){const c=car(id);return c?carName(c):'Car'}return 'House'}
let planCache=null,planRev=-1,planDay='';
function P(){const t=todayS();if(!planCache||planRev!==S.rev||planDay!==t){planCache=L.plan(S,t);planRev=S.rev;planDay=t}return planCache}
const taskBy=k=>P().find(t=>t.key===k);
function chg(k){S.tasks[k]=S.tasks[k]||{};return S.tasks[k]}
function dueTxt(t){if(t.status==='off')return 'Not needed';if(t.status==='new')return 'Never logged';const d=t.daysLeft;
  if(d<0){const a=-d;return 'Overdue '+(a<14?a+(a===1?' day':' days'):a<60?Math.round(a/7)+' weeks':a<730?Math.round(a/30.4)+' months':Math.round(a/365.25)+' years')}
  if(d===0)return 'Due today';if(d===1)return 'Due tomorrow';if(d<14)return 'Due in '+d+' days';return 'Due '+fmtD(t.due)}
function costOf(l){return l.cost||(l.parts+l.labor)}
function vendorName(id){const v=vendor(id);return v?v.name:''}
const yearCost=y=>S.log.filter(l=>l.date.startsWith(y)).reduce((a,l)=>a+costOf(l),0);
const gKey=()=>{try{return localStorage.getItem(KEYK)||''}catch(e){return ''}};
function foundKey(){try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k===KEYK)continue;const m=(localStorage.getItem(k)||'').match(/AIza[0-9A-Za-z_-]{35}|\bAQ\.[0-9A-Za-z_-]{30,}/);if(m)return m[0]}}catch(e){}return ''}

/* ---------- shell ---------- */
function toast(t){const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>{el.hidden=true;const m=$('dmsg');if(m)m.remove()},3200);
  // An open dialog sits above everything else on the page, so the message is shown inside it too.
  if(dlg.open){let m=$('dmsg');if(!m){m=document.createElement('div');m.id='dmsg';m.className='dmsg';m.setAttribute('role','status');dlgb.prepend(m)}m.textContent=t}}
// What is typed but not saved yet, in the open form or on the page. Nothing may redraw or close over it by accident.
let dlgTouched=false,mainTouched=false;
const formId=()=>{const f=dlgb.querySelector('form[data-form]');return f?f.dataset.form+'|'+(f.dataset.id||''):''};
['input','change'].forEach(n=>document.addEventListener(n,e=>{const el=e.target;if(!el.matches||!el.matches('input,textarea,select'))return;if(main.contains(el)){mainTouched=true;if(el.dataset.rv&&docReview)(docReview.ticks=docReview.ticks||{})[el.dataset.rv+'|'+el.dataset.i]=el.checked}else if(dlg.contains(el)&&el.closest('form[data-form]'))dlgTouched=true},true));
const unsaved=()=>dlgTouched||!!(scan&&(scan.busy||scan.rv||scan.pages.length));
function refresh(){if(!mainTouched)render()}
function openDlg(h){const was=dlg.open&&dlgTouched?formId():'';dlgb.innerHTML=h;if(!was||was!==formId())dlgTouched=false;try{if(!dlg.open)dlg.showModal()}catch(e){dlg.setAttribute('open','')}dlgb.scrollTop=0;lockView(dlgb);showPhotos()}
function closeDlg(){try{dlg.close()}catch(e){dlg.removeAttribute('open')}}
dlg.addEventListener('click',e=>{if(e.target!==dlg)return;if(unsaved())return toast('Not saved yet. Tap Save or Cancel.');closeDlg()});
dlg.addEventListener('cancel',e=>{if(unsaved()&&!confirm('Close without saving?'))e.preventDefault()});
dlg.addEventListener('close',()=>{if(rec){try{rec.stop()}catch(e){}}if(dlg.open)return;dlgTouched=false;scan=null;if(!mainTouched)safeRender()});
function setTab(t){tab=t;try{history.replaceState(null,'','#'+t)}catch(e){}render();scrollTo(0,0)}
function render(){
  $('today').textContent=pd(todayS()).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  $('tabs').innerHTML=TABS.map(([k,n])=>`<button data-tab="${k}" ${k===tab?'aria-current="page"':''}>${n}</button>`).join('');
  const sum=S.profile.setup?P():[];const over=sum.filter(t=>t.status==='overdue').length,soon=sum.filter(t=>t.status==='soon').length;
  $('stat').innerHTML=S.profile.setup?`<span class="pill ${over?'bad':''}">${over} overdue</span><span class="pill">${soon} due soon</span>`:'';
  let h=(loadErr&&!VW?`<div class="note warn">${esc(loadErr)}</div>`:'')+viewBar();
  if(VW&&VW.ended){main.innerHTML=h;$('fab').hidden=true;return}
  if(editing||(!S.profile.setup&&['home','plan','house'].includes(tab)))h+=vSetup();
  else h+=({home:vHome,plan:vPlan,house:vHouse,cars:vCars,log:vLog,vendors:vVendors,costs:vCosts,settings:VW?vShared:vSettings}[tab]||vHome)();
  h+=`<p class="sub foot">House Care ${APP_VERSION}</p>`;
  main.innerHTML=h;mainTouched=false;$('fab').hidden=!S.profile.setup||!!VW;lockView(main);showPhotos();
  try{const cur=document.querySelector('nav [aria-current=page]');if(cur)cur.scrollIntoView({block:'nearest',inline:'nearest'})}catch(e){}
}
function safeRender(){try{render()}catch(e){console.error(e);main.innerHTML='<div class="note warn">Something went wrong showing this page. Your data is safe. Try another tab, or reload the app.</div>'}}

/* ---------- task rows ---------- */
function tRow(t,opt){opt=opt||{};
  const cls={overdue:'bad',soon:'soon',new:'new',later:'',off:'off'}[t.status];
  return `<button class="item" data-act="task" data-k="${esc(t.key)}"><span class="bar ${cls}"></span><span><span class="ti">${esc(t.title)}</span><span class="me">${t.target!=='house'?`<span class="tag">${esc(t.targetName)}</span>`:''}<span class="${cls==='bad'?'warnt':''}">${esc(dueTxt(t))}</span>${t.dueMiles?`<span>${t.milesLeft<=0?'Miles reached ('+t.dueMiles.toLocaleString()+')':'or at '+t.dueMiles.toLocaleString()+' mi'}</span>`:''}<span>${esc(t.who)}</span></span></span></button>`}
function list(arr,empty,opt){return arr.length?`<div class="list">${arr.map(t=>tRow(t,opt)).join('')}</div>`:`<div class="empty">${empty}</div>`}

/* ---------- HOME ---------- */
function vHome(){
  const p=P(),t=todayS();
  const over=p.filter(x=>x.status==='overdue'),soon=p.filter(x=>x.status==='soon'),nw=VW?[]:p.filter(needsHist);
  const ap=S.appts.filter(a=>!a.done&&a.date>=t).sort((a,b)=>(a.date+a.time)<(b.date+b.time)?-1:1).slice(0,6);
  const fx=S.fixes.filter(f=>f.status!=='done');
  const miles=VW?[]:S.cars.filter(c=>!c.milesAt||L.days(c.milesAt,t)>30);
  let h=`<div class="kpis"><div><b class="${over.length?'warnt':''}">${over.length}</b><span>Overdue</span></div><div><b>${soon.length}</b><span>Due in 30 days</span></div><div><b>${fx.length}</b><span>To fix</span></div><div><b>${money(yearCost(t.slice(0,4)))}</b><span>Spent in ${t.slice(0,4)}</span></div></div>`;
  h+=`<div class="row sect"><button class="btn pri" data-act="scan">Scan a document</button><span class="sub">Receipt, invoice, quote, warranty, manual or service paper</span></div>`;
  h+=bakNote()+`<div class="sect"><h2>Got some time?</h2><p class="sub">Pick how long, and get the jobs that matter most with a shopping list.</p><div class="row">${WK.TIMES.map(([m,n])=>`<button class="btn" data-act="wk" data-m="${m}">${n}</button>`).join('')}</div></div>`+`<div class="cols"><div>`;
  if(nw.length)h+=`<div class="sect"><div class="note act"><b>${nw.length} tasks have no history yet.</b> Tell the app roughly when each was last done, so it can work out what's really due. <button class="btn sm pri" data-act="history">Fill in history</button></div></div>`;
  h+=recallNote()+warNote();
  h+=`<div class="sect"><h2>Overdue</h2>${list(over,'Nothing overdue.')}</div>`;
  h+=`<div class="sect"><h2>Due in the next 30 days</h2>${list(soon,'Nothing due in the next 30 days.')}</div>`;
  h+=`</div><div>`;
  if(miles.length)h+=`<div class="sect"><h2>Update mileage</h2><p class="sub">Miles keep car tasks on time. Check once a month.</p>${miles.map(c=>`<form class="row" data-form="miles" data-id="${esc(c.id)}"><label style="flex:1">${esc(carName(c))}<input name="m" inputmode="numeric" placeholder="${c.miles?'Last: '+c.miles.toLocaleString():'Odometer miles'}"></label><button class="btn">Save</button></form>`).join('')}</div>`;
  h+=`<div class="sect"><div class="spread"><h2>Appointments</h2><button class="btn sm" data-act="newappt">Add</button></div>${ap.length?`<div class="list">${ap.map(aRow).join('')}</div>`:'<div class="empty">No appointments coming up.</div>'}</div>`;
  h+=`<div class="sect"><div class="spread"><h2>To fix</h2><button class="btn sm" data-act="newfix">Add</button></div>${fx.length?`<div class="list">${fx.sort(fixSort).map(fRow).join('')}</div>`:'<div class="empty">Nothing broken. Say "the kitchen faucet is leaking" with the mic to add one.</div>'}</div>`;
  h+=`<div class="sect"><h2>Week ahead</h2><div class="row"><button class="btn" data-act="digest">Show the week ahead</button></div></div>`;
  return h+`</div></div>`;
}
const PRI={urgent:'Urgent',soon:'Soon',normal:'Soon',later:'Later'};
const fixSort=(a,b)=>({urgent:0,soon:1,normal:1,later:2}[a.priority]-{urgent:0,soon:1,normal:1,later:2}[b.priority])||(a.created<b.created?-1:1);
function fRow(f){return `<button class="item" data-act="fix" data-id="${esc(f.id)}"><span class="bar ${f.status==='done'?'off':f.priority==='urgent'?'bad':'soon'}"></span><span><span class="ti">${esc(f.title)}</span><span class="me"><span class="${f.priority==='urgent'?'warnt':''}">${PRI[f.priority]}</span>${f.status==='scheduled'?'<span>Scheduled</span>':''}${f.status==='done'?'<span>Fixed '+fmtD(f.done)+'</span>':''}${f.targetType!=='house'?`<span class="tag">${esc(targetName(f.targetType,f.targetId))}</span>`:''}${f.vendorId?`<span>${esc(vendorName(f.vendorId))}</span>`:''}${f.status!=='done'&&quotesFor(f.id).length?`<span>${quotesFor(f.id).length} ${quotesFor(f.id).length===1?'quote':'quotes'}</span>`:''}</span></span></button>`}
function aRow(a){return `<button class="item" data-act="appt" data-id="${esc(a.id)}"><span class="bar"></span><span><span class="ti">${esc(a.title||'Appointment')}</span><span class="me"><span>${fmtDay(a.date)}${a.time?' '+fmtT(a.time):''}</span>${a.vendorId?`<span>${esc(vendorName(a.vendorId))}</span>`:''}</span></span></button>`}

/* ---------- weekend list (v6) ---------- */
let wk=null; // {mins, skip:[keys], ticked:Set}
const wkTrade=t=>t.target==='car'?'car':/tree/i.test(t.title)?'tree':t.area==='Yard'?(/pool/i.test(t.title)?'other':'lawn'):t.area==='Pests'?'pest':/deck|garage door/i.test(t.title)?'handyman':tradeOf(t.title);
function dWeekend(){if(!wk)return;const w=WK.weekend(P(),S,{mins:wk.mins,skip:wk.skip,keep:[...wk.ticked],tradeOf:wkTrade});wk.w=w;
  const row=t=>`<div class="spread wkrow"><label class="ck"><input type="checkbox" data-wk="${esc(t.key)}" ${wk.ticked.has(t.key)?'checked':''}> <span><b>${esc(t.title)}</b><br><span class="sub">${esc([t.target!=='house'?t.targetName:'',WK.timeTxt(WK.minutes(t)),dueTxt(t)].filter(Boolean).join(' · '))}</span></span></label><button class="btn sm" data-act="wkswap" data-k="${esc(t.key)}" aria-label="Not today: ${esc(t.title)}">Not today</button></div>`;
  const pro=([k,ts])=>{const vs=S.vendors.filter(v=>v.trade===k);return `<div class="card"><b>${esc(TRADES[k]||'Other')}</b><p class="sub">${ts.map(t=>esc(t.title+(t.target==='car'?' ('+t.targetName+')':''))).join('; ')}</p><div class="row">${vs.slice(0,2).map(v=>v.phone?`<a class="btn sm" href="tel:${esc(v.phone.replace(/[^\d+]/g,''))}">Call ${esc(v.name)}</a>`:'').join('')}<button class="btn sm" data-act="wkbook" data-t="${esc(k)}">Add a visit</button></div></div>`};
  openDlg(`<h2>${w.jobs.length?w.jobs.length+(w.jobs.length===1?' job':' jobs')+', about '+WK.timeTxt(w.minutes):'Nothing to do in that time'}</h2>
  <div class="row">${WK.TIMES.map(([m,n])=>`<button class="chip ${m===wk.mins?'on':''}" data-act="wk" data-m="${m}" aria-pressed="${m===wk.mins}">${n}</button>`).join('')}</div>
  ${w.buy.length?`<h3>Buy first</h3><ul class="tl">${w.buy.map(b=>`<li><span>${b.n>1?b.n+' x ':''}${esc(b.what)}${b.spec?` <span class="sub">${esc(b.spec)}</span>`:''}</span></li>`).join('')}</ul>`:''}
  ${w.places.map(([p,ts])=>`<h3>${esc(p)}</h3>${ts.map(row).join('')}`).join('')||'<div class="empty">No job that is due fits. Try a longer time.</div>'}
  ${w.jobs.length?`<div class="row"><button class="btn pri" data-act="wkdone">Log the ticked ones as done</button>${navigator.share?'<button class="btn" data-act="wkshare">Send the list</button>':''}</div>`:''}
  ${w.big.length?`<p class="sub">Or use the time for one bigger job: ${w.big.slice(0,3).map(t=>`<button class="linkbtn" data-act="task" data-k="${esc(t.key)}">${esc(t.title)}</button> (${WK.timeTxt(WK.minutes(t))})`).join(' or ')}.</p>`:''}
  ${w.tooLong.length?`<p class="sub">Needs more time: ${w.tooLong.slice(0,4).map(t=>esc(t.title)+' ('+WK.timeTxt(WK.minutes(t))+')').join('; ')}.</p>`:''}
  ${w.pros.length?`<h3>For a pro: one visit per trade</h3><div class="list">${w.pros.map(pro).join('')}</div>`:''}
  <div class="row end"><button class="btn" data-act="close">Close</button></div>`)}
function wkDone(){const ts=wk.w.jobs.filter(t=>wk.ticked.has(t.key));if(!ts.length)return toast('Tick the ones you finished first');const d=todayS();
  ts.forEach(t=>{S.log.push({id:uid(),date:d,title:t.title,targetType:t.target,targetId:t.targetId,tasks:[t.key],vendorId:'',parts:0,labor:0,cost:0,miles:0,milesEst:t.target==='car'?L.milesOn(car(t.targetId)||{},d):0,notes:'',photo:'',fixId:''});
    const c=S.tasks[t.key];if(c){delete c.snooze;delete c.firstDue;delete c.skipTo;delete c.skipAt}});
  S=norm(S);save();wk=null;closeDlg();render();toast('Logged '+ts.length+(ts.length===1?' job':' jobs')+'. Add costs in the Log if you like.')}

/* ---------- PLAN ---------- */
function vPlan(){
  const p=P().filter(t=>planFilter==='all'||(planFilter==='house'?t.target!=='car':t.targetId===planFilter));
  const act=p.filter(t=>t.status!=='off'),off=p.filter(t=>t.status==='off');
  const chips=[['all','Everything'],['house','House'],...S.cars.map(c=>[c.id,carName(c)])];
  let h=`<div class="sect"><div class="spread"><div class="row" role="group" aria-label="Show">${chips.map(([k,n])=>`<button class="chip ${planFilter===k?'on':''}" data-act="pf" data-k="${esc(k)}" aria-pressed="${planFilter===k}">${esc(n)}</button>`).join('')}</div><button class="btn sm" data-act="newtask">Add your own task</button></div>
  <p class="sub">${act.length} tasks. Tap one to mark it done, change how often, snooze it, or turn it off.</p></div>`;
  const groups=[];const nw=act.filter(t=>t.status==='new'),over=act.filter(t=>t.status==='overdue');
  if(over.length)groups.push(['Overdue',over]);
  const rest=act.filter(t=>t.status==='soon'||t.status==='later');
  const byM={};rest.forEach(t=>{const k=t.due.slice(0,7);(byM[k]=byM[k]||[]).push(t)});
  Object.keys(byM).sort().forEach(k=>groups.push([pd(k+'-01').toLocaleDateString('en-US',{month:'long',year:'numeric'}),byM[k]]));
  if(nw.length)groups.push(['Never logged: tell the app when these were last done',nw]);
  h+=groups.map(([n,a])=>`<div class="sect"><h3>${esc(n)} <span class="sub">${a.length}</span></h3>${list(a,'')}</div>`).join('');
  if(off.length)h+=`<details class="sect"><summary>Turned off (${off.length})</summary>${list(off,'')}</details>`;
  return h;
}

/* ---------- task dialog ---------- */
function dTask(k){const t=taskBy(k);if(!t)return;const ch=S.tasks[k]||{};
  const hist=S.log.filter(l=>l.tasks.includes(k)).sort((a,b)=>a.date<b.date?1:-1);
  const lo=t.cost&&(t.cost[0]||t.cost[1])?(t.cost[0]===t.cost[1]?money(t.cost[0]):money(t.cost[0])+' to '+money(t.cost[1])):'';
  openDlg(`<h2>${esc(t.title)}</h2><p class="sub">${esc(t.targetName)} · ${esc(t.area)} · ${esc(t.who)}${t.min?' · about '+(t.min>=60?Math.round(t.min/6)/10+' hr':t.min+' min'):''}${lo?' · '+lo:''}</p>
  ${t.how?`<p>${esc(t.how)}</p>`:''}
  <div class="facts"><div><span>How often</span><b>${t.once?'Once':esc(L.everyTxt(t.every))}${t.mi?' or '+t.mi.toLocaleString()+' miles':''}</b></div><div><span>Last done</span><b>${t.last?fmtD(t.last):'Not logged'}${t.lastMiles?' at '+t.lastMiles.toLocaleString()+' mi':''}</b></div><div><span>Next</span><b class="${t.status==='overdue'?'warnt':''}">${esc(dueTxt(t))}${t.status!=='new'&&t.status!=='off'?' ('+fmtD(t.due)+')':''}</b></div>${t.dueMiles?`<div><span>Or at</span><b>${t.dueMiles.toLocaleString()} mi (${t.milesLeft>0?t.milesLeft.toLocaleString()+' to go':'reached'})</b></div>`:''}</div>
  <div class="row"><button class="btn pri" data-act="done" data-k="${esc(k)}">Mark done</button>${t.status!=='off'?`<button class="btn" data-act="snooze" data-k="${esc(k)}">Snooze</button>${t.once||t.why==='anchor'?'':`<button class="btn" data-act="skip" data-k="${esc(k)}">Skip this time</button>`}`:''}<button class="btn" data-act="ics1" data-k="${esc(k)}">Add to Calendar</button></div>
  ${t.status!=='off'?helpBox(`data-k="${esc(k)}"`):''}
  ${VW&&ch.note?`<p><b>Note:</b> ${esc(ch.note)}</p>`:''}
  <form class="sect" data-form="tset" data-k="${esc(k)}" style="margin-top:16px"><h3>Change it</h3>
  <div class="row"><label style="flex:1">Every<input name="n" type="number" min="1" max="120" value="${t.every[0]}"></label><label style="flex:1">&nbsp;<select name="u">${[['w','weeks'],['mo','months'],['y','years']].map(([v,n])=>`<option value="${v}" ${t.every[1]===v?'selected':''}>${n}</option>`).join('')}</select></label>${t.target==='car'?`<label style="flex:1">or miles<input name="mi" inputmode="numeric" value="${t.mi||''}" placeholder="none"></label>`:''}</div>
  <label>Last done (if not in the log)<input name="last" type="date" value="${esc(ch.lastDone||'')}" max="${todayS()}"></label>
  <label>Note<input name="note" value="${esc(ch.note||'')}" placeholder="Filter size, part number..."></label>
  <div class="row"><button class="btn">Save changes</button>${ch.every||ch.mi!=null?`<button class="btn" type="button" data-act="treset" data-k="${esc(k)}">Back to the default</button>`:''}${t.status==='off'?`<button class="btn" type="button" data-act="ton" data-k="${esc(k)}">Turn back on</button>`:`<button class="btn bad" type="button" data-act="toff" data-k="${esc(k)}">Not needed</button>`}${t.custom?`<button class="btn bad" type="button" data-act="tdel" data-k="${esc(k)}">Delete task</button>`:''}</div></form>
  ${hist.length?`<h3>History</h3><div class="list">${hist.map(lRow).join('')}</div>`:''}
  <div class="row end"><button class="btn" data-act="close">Close</button></div>`)}

/* ---------- Get it done: on-demand help for one task or repair ---------- */
const HELPK='housecare-help',HDAYS={g:180,p:90};let helpNow=null;
function hcache(){try{return JSON.parse(localStorage.getItem(HELPK)||'{}')||{}}catch(e){return {}}}
function hget(id){const c=hcache()[id];if(!c||!c.at)return null;return L.days(c.at,todayS())<=HDAYS[id[0]]&&c.zip===(S.profile.zip||'')?c:null}
function hput(id,data){const c=hcache();c[id]={at:todayS(),zip:S.profile.zip||'',data};const ks=Object.keys(c).sort((a,b)=>c[a].at<c[b].at?1:-1);ks.slice(80).forEach(k=>delete c[k]);try{localStorage.setItem(HELPK,JSON.stringify(c))}catch(e){}}
// Who and what the job is for, in words Gemini can use.
function helpCtx(src){const p=S.profile;let thing='',where='',title,note='',kind='task';
  if(src.fix){const f=src.fix;title=f.title;kind='fix';where=f.location||'';note=f.notes||''}else{const t=src.task;title=t.title;where=t.area||'';note=(S.tasks[t.key]||{}).note||'';if(t.how)note=(note?note+'. ':'')+'Usual way: '+t.how}
  const tt=src.fix?src.fix.targetType:src.task.target,ti=src.fix?src.fix.targetId:src.task.targetId;
  if(tt==='item'){const i=item(ti);if(i)thing=[itemName(i),i.brand,i.model,i.size,i.fuel,i.made?'made '+i.made:''].filter(Boolean).join(', ')}
  if(tt==='car'){const c=car(ti);if(c)thing=['car:',c.year,c.make,c.model,c.fuel==='ev'?'(electric)':''].filter(Boolean).join(' ')}
  const home=[{single:'single-family house',town:'townhouse',condo:'condo',multi:'multi-family house'}[p.type],p.built?'built '+p.built:'',p.sqft?p.sqft+' sq ft':'',p.floors?p.floors+' floors':''].filter(Boolean).join(', ');
  return {title,kind,thing,where,home:tt==='car'?'':home,note:note.slice(0,200),zip:p.zip||'',today:todayS()}}
function helpSrc(b){if(b.dataset.k){const t=taskBy(b.dataset.k);return t&&{task:t,id:'k|'+b.dataset.k}}const f=S.fixes.find(x=>x.id===b.dataset.id);return f&&{fix:f,id:'f|'+f.id}}
function helpBox(attr){if(VW)return '';return `<div class="sect help"><h3>Get it done</h3><p class="sub">Tap for steps, a rough local price, or two pros near you.</p><div class="row"><button class="btn" data-act="hguide" ${attr}>How to do it</button><button class="btn" data-act="hpros" ${attr}>Find 2 local pros</button></div><div id="hout" aria-live="polite"></div></div>`}
const usd=n=>n?money(n):'free';
function priceTxt(pc){if(!pc||!pc.high)return '';return (pc.low&&pc.low!==pc.high?money(pc.low)+' to '+money(pc.high):money(pc.high))+(pc.unit?' '+pc.unit:'')}
function srcHtml(list){return list&&list.length?`<p class="sub srcs">Sources: ${list.map(s=>`<a href="${esc(s.uri)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(' · ')}</p>`:''}
function guideHtml(g,at,attr){const d=g.diy,sum=a=>a.reduce((x,y)=>x+y.cost,0),pc=priceTxt(g.proCost);
  const tl=(n,a)=>a.length?`<h4>${n}</h4><ul class="tl">${a.map(x=>`<li><span>${esc(x.name)}</span><b>${x.cost?'about '+money(x.cost):''}</b></li>`).join('')}</ul>`:'';
  return `<div class="hres">${g.summary?`<p>${esc(g.summary)}</p>`:''}
  ${g.options.length?`<h4>Ways to get it done</h4><div class="opts">${g.options.map(o=>`<div class="opt"><div class="spread"><b>${esc(o.way)}</b><span class="price">${esc(o.cost)}</span></div>${o.note?`<span class="sub">${esc(o.note)}</span>`:''}</div>`).join('')}</div>`:''}
  ${pc?`<div class="hprice"><b>Rough pro price near ${esc(S.profile.zip)}:</b> ${esc(pc)}${g.proCost.notes?`<br><span class="sub">${esc(g.proCost.notes)}</span>`:''}</div>`:''}
  ${g.proDoes?`<p><b>What a pro does:</b> ${esc(g.proDoes)}</p>`:''}
  ${d.ok&&d.steps.length?`<details class="diy"><summary>Do it myself: steps${d.tools.length||d.parts.length?', tools and parts':''}</summary>
    <p class="sub">${[d.difficulty,d.time].filter(Boolean).map(esc).join(' · ')}</p><ol>${d.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
    ${tl('Tools',d.tools)}${tl('Parts and supplies',d.parts)}${sum(d.parts)+sum(d.tools)?`<p class="sub">If you buy everything: about ${money(sum(d.parts)+sum(d.tools))}${sum(d.tools)?' ('+money(sum(d.parts))+' without tools)':''}</p>`:''}
    ${d.safety?`<p class="warnt">${esc(d.safety)}</p>`:''}</details>`:(!d.ok?'<p class="sub">Best left to a pro.</p>':'')}
  ${g.callPro?`<p><b>Call a pro if:</b> ${esc(g.callPro)}</p>`:''}
  ${srcHtml(g.sources)}${g.suggest?`<iframe class="gsugg" sandbox="allow-popups allow-popups-to-escape-sandbox" title="Google search suggestions" srcdoc="${esc('<base target="_blank">'+g.suggest)}"></iframe>`:''}
  <p class="sub">${g.sources.length?'Estimates from a web search on '+fmtD(at):'Rough estimates from what Gemini knows, without a web search, on '+fmtD(at)}. Prices vary; get a quote. <button class="linkbtn" data-act="hguide" data-fresh="1" ${attr}>Refresh</button></p></div>`}
function prosHtml(r,at,attr){if(!r.pros.length)return `<div class="hres"><p>Could not find a good match close enough.</p>${r.note?`<p class="sub">${esc(r.note)}</p>`:''}<p class="sub"><button class="linkbtn" data-act="hpros" data-fresh="1" ${attr}>Try again</button></p></div>`;
  return `<div class="hres"><div class="list">${r.pros.map((p,i)=>`<div class="card pro"><div class="spread"><b><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a></b>${p.rating?`<span class="price">★ ${p.rating}${p.reviews?` <span class="sub">(${p.reviews.toLocaleString()})</span>`:''}</span>`:''}</div>
    <p class="sub">${[p.town||p.address,p.drive?'about '+p.drive+' min away':''].filter(Boolean).map(esc).join(' · ')}</p>${p.why?`<p class="sub">${esc(p.why)}</p>`:''}
    <div class="row">${p.phone?`<a class="btn sm" href="tel:${esc(p.phone.replace(/[^\d+]/g,''))}">Call</a>`:''}<a class="btn sm" href="${esc(p.url)}" target="_blank" rel="noopener">Map</a><button class="btn sm" data-act="hsave" data-i="${i}">Save to Vendors</button></div></div>`).join('')}</div>
  ${r.note?`<p class="sub">${esc(r.note)}</p>`:''}<p class="sub">Source: <span translate="no">Google Maps</span>. Ratings and hours change; check before you book. Picked on ${fmtD(at)}. <button class="linkbtn" data-act="hpros" data-fresh="1" ${attr}>Refresh</button></p>${srcHtml(r.sources)}</div>`}
function tradeOf(s){s=String(s||'').toLowerCase();const m=[[/plumb|drain|sewer|water heater|faucet|toilet/,'plumber'],[/hvac|furnace|boiler|duct|air condition|\bac\b|heat pump|heating/,'hvac'],[/pest|termite|exterminat|rodent/,'pest'],[/lawn|garden|landscap|sprinkler|irrigation|mow/,'lawn'],[/electric|wiring|outlet|panel|generator/,'electrician'],[/roof/,'roofer'],[/gutter/,'gutters'],[/tree|arborist/,'tree'],[/chimney|fireplace/,'chimney'],[/clean|maid|window wash|power wash|pressure wash/,'cleaner'],[/mov(er|ing)/,'movers'],[/appliance|washer|dryer|fridge|refrigerator|dishwasher|oven|range/,'appliance'],[/car|auto|tire|oil change|brake|mechanic|tesla|honda|dealer/,'car'],[/handyman/,'handyman']];for(const [r,t] of m)if(r.test(s))return t;return 'handyman'}
const NOLK='housecare-nolookup';
function noLookup(){try{return localStorage.getItem(NOLK)===todayS()}catch(e){return false}}
function setNoLookup(on){try{on?localStorage.setItem(NOLK,todayS()):localStorage.removeItem(NOLK)}catch(e){}}
async function helpRun(b,which){const src=helpSrc(b),out=$('hout');if(!src||!out)return;
  const attr=src.task?`data-k="${esc(src.task.key)}"`:`data-id="${esc(src.fix.id)}"`,cid=which+'|'+src.id,ctx=helpCtx(src),fresh=!!b.dataset.fresh;
  const hit=!fresh&&hget(cid);
  if(which==='g'&&hit){out.innerHTML=guideHtml(hit.data,hit.at,attr);return out.scrollIntoView({block:'start',behavior:'smooth'})}
  if(which==='p'&&hit){helpNow={r:hit.data,src};out.innerHTML=prosHtml(hit.data,hit.at,attr);return out.scrollIntoView({block:'start',behavior:'smooth'})}
  if(!gKey()){const q=encodeURIComponent(((hget('g|'+src.id)||{}).data||{}).business||ctx.title)+'+near+'+encodeURIComponent(ctx.zip);
    out.innerHTML=`<div class="hres"><p>${which==='g'?'Step-by-step help and local prices need your free Gemini key.':'Picking the top 2 pros needs your free Gemini key.'} Add it in Settings, under Gemini.</p>${which==='p'?`<p><a class="btn sm" href="https://www.google.com/maps/search/${q}" target="_blank" rel="noopener">Search Google Maps instead</a></p>`:''}<p><button class="btn sm" data-tab="settings">Open Settings</button></p></div>`;return}
  const mapsQ=()=>'https://www.google.com/maps/search/'+encodeURIComponent((((hget('g|'+src.id)||{}).data||{}).business||TRADES[tradeOf(ctx.title+' '+ctx.thing)]||ctx.title)+' near '+ctx.zip);
  document.querySelectorAll('[data-act=hguide],[data-act=hpros]').forEach(x=>x.disabled=true);
  out.innerHTML=`<p class="sub busy">${which==='g'?'Looking up how it is done and local prices...':'Finding pros who serve '+esc(ctx.zip)+'...'}</p>`;
  try{if(which==='g'){let g=null;
      if(fresh||!noLookup()){try{const r=await AI.askGrounded(AI.guideBody(ctx),gKey(),localStorage);g=AI.toGuide(r.text,r.meta);setNoLookup(false)}catch(e){if(!AI.lookupOnly(e))throw e;setNoLookup(true)}}
      // This key's plan has no web lookups: the same help from what Gemini knows, marked as such.
      if(!g)g=AI.toGuide(await AI.ask(AI.guideBody(ctx,true),gKey(),localStorage),{});if(!g)throw new Error('Gemini did not send a usable answer. Try again.');hput(cid,g);if($('hout'))$('hout').innerHTML=guideHtml(g,todayS(),attr)}
    else{const g=(hget('g|'+src.id)||{}).data;ctx.business=g&&g.business||'';let r=null;try{r=await AI.askGrounded(AI.prosBody(ctx),gKey(),localStorage)}catch(e){if(!AI.lookupOnly(e))throw e}
      // Never show businesses that did not come from Google Maps.
      if(!r||!AI.fromMaps(r.meta)){if($('hout'))$('hout').innerHTML=`<div class="hres"><p>Gemini could not look up businesses on Google Maps with your key. Live lookups may need a paid Gemini plan.</p><p><a class="btn sm" href="${esc(mapsQ())}" target="_blank" rel="noopener">Search Google Maps near ${esc(ctx.zip)}</a></p></div>`;}
      else{const p=AI.toPros(r.text,r.meta,ctx.zip);hput(cid,p);helpNow={r:p,src};if($('hout'))$('hout').innerHTML=prosHtml(p,todayS(),attr)}}}
  catch(e){if($('hout'))$('hout').innerHTML=`<p class="warnt">${esc(e.message)}</p>`}
  document.querySelectorAll('[data-act=hguide],[data-act=hpros]').forEach(x=>x.disabled=false)}
function helpSave(i){const h=helpNow;if(!h)return;const p=h.r.pros[+i];if(!p)return;
  if(S.vendors.some(v=>v.name.toLowerCase()===p.name.toLowerCase()))return toast(p.name+' is already in Vendors');
  const g=(hget('g|'+h.src.id)||{}).data,what=h.src.task?h.src.task.title:h.src.fix.title;
  S.vendors.push({id:uid(),name:p.name.slice(0,60),trade:tradeOf((g&&g.business||'')+' '+what),phone:p.phone,email:'',notes:[p.address,p.rating?'Rated '+p.rating+(p.reviews?' ('+p.reviews+' reviews)':''):'','Found for "'+what+'" on '+fmtD(todayS())].filter(Boolean).join('. ').slice(0,500)});
  save();toast('Saved '+p.name+' to Vendors')}

/* ---------- log entries ---------- */
function lRow(l){return `<button class="item" data-act="entry" data-id="${esc(l.id)}"><span class="bar"></span><span><span class="ti">${esc(l.title||'Work done')}</span><span class="me"><span>${fmtD(l.date)}</span>${l.targetType!=='house'?`<span class="tag">${esc(targetName(l.targetType,l.targetId))}</span>`:''}${l.vendorId?`<span>${esc(vendorName(l.vendorId))}</span>`:''}${costOf(l)?`<span><b>${money(costOf(l))}</b></span>`:''}</span></span></button>`}
function targetOpts(sel){const o=[['house:','House']];S.items.filter(i=>!i.retired).forEach(i=>o.push(['item:'+i.id,itemName(i)]));S.cars.forEach(c=>o.push(['car:'+c.id,carName(c)]));
  // An old record keeps the appliance or car it was about, even when that one was replaced or removed.
  if(sel&&!o.some(x=>x[0]===sel)){const [tt,ti]=sel.split(':'),i=tt==='item'&&item(ti);if(ti)o.push([sel,i?itemName(i)+' (replaced)':tt==='car'?'A car you removed':'An appliance you removed'])}
  return o.map(([v,n])=>`<option value="${v}" ${v===sel?'selected':''}>${esc(n)}</option>`).join('')}
function vendorOpts(sel){return `<option value="">None or myself</option>`+S.vendors.map(v=>`<option value="${esc(v.id)}" ${v.id===sel?'selected':''}>${esc(v.name)} (${esc(TRADES[v.trade])})</option>`).join('')+`<option value="__new">+ New vendor...</option>`}
// The log form. e: existing entry or a draft {date,title,targetType,targetId,tasks,vendorId,cost,miles,notes,fixId}
let draftPhoto=null;
// A task's name even when it is no longer on the plan (a finished one-time task, or one of a replaced appliance).
function taskTitle(k){const t=taskBy(k);if(t)return t.title;const c=S.custom.find(x=>'c:'+x.id===k);if(c)return c.title;const [a]=k.split(':'),x=[...L.HOUSE,...L.CAR,...Object.values(L.ITEM).flat()].find(y=>y.k===a);return x?x.t:'A task no longer on the plan'}
function dEntry(e,isNew,keepPhoto){if(!keepPhoto)draftPhoto=null;
  const tsel=(e.targetType||'house')+':'+(e.targetId||'');
  const ts=P().filter(t=>t.target===(e.targetType||'house')&&(t.targetId||'')===(e.targetId||''));
  const shown=ts.filter(t=>t.status!=='off'||(e.tasks||[]).includes(t.key)).map(t=>[t.key,t.title]);(e.tasks||[]).forEach(k=>{if(!shown.some(x=>x[0]===k))shown.push([k,taskTitle(k)])});
  openDlg(`<h2>${isNew?'Log work done':'Work done'}</h2><form data-form="entry" data-id="${esc(e.id||'')}" class="sect">
  <label>What was done<input name="title" required value="${esc(e.title||'')}" placeholder="Furnace tune-up, pest visit..."></label>
  <div class="row"><label style="flex:1">Date<input name="date" type="date" required value="${esc(e.date||todayS())}" max="${todayS()}"></label><label style="flex:1">For<select name="target" data-act="etarget">${targetOpts(tsel)}</select></label></div>
  <fieldset class="tasks"><legend>Tasks this covers</legend>${shown.length?shown.map(([k,n])=>`<label class="ck"><input type="checkbox" name="task" value="${esc(k)}" ${(e.tasks||[]).includes(k)?'checked':''}> ${esc(n)}</label>`).join(''):'<span class="sub">No planned tasks for this one.</span>'}</fieldset>
  <label>Who did it<select name="vendor">${vendorOpts(e.vendorId||'')}</select></label>
  <div class="row"><label style="flex:1">Parts $<input name="parts" inputmode="decimal" value="${e.parts||''}"></label><label style="flex:1">Labor $<input name="labor" inputmode="decimal" value="${e.labor||''}"></label><label style="flex:1">Total $<input name="cost" inputmode="decimal" value="${e.cost&&Math.abs(e.cost-((+e.parts||0)+(+e.labor||0)))>.001?e.cost:''}" placeholder="${(+e.parts||0)+(+e.labor||0)?'auto: '+((+e.parts||0)+(+e.labor||0)):'auto'}"></label></div>
  ${(e.targetType||'house')==='car'?`<label>Odometer miles<input name="miles" inputmode="numeric" value="${e.miles||''}" placeholder="${(m=>m?'Leave blank if unsure (about '+m.toLocaleString()+')':'Leave blank if unsure')(L.milesOn(car(e.targetId)||{},e.date||todayS()))}"></label>`:''}
  <label>Notes<textarea name="notes" rows="2">${esc(e.notes||'')}</textarea></label>
  <div class="row"><label class="btn sm" style="flex-direction:row">${e.photo?'Replace receipt photo':'Add receipt photo'}<input type="file" accept="image/*" id="rcpt" hidden></label><span class="sub" id="rcptst">${draftPhoto?'Receipt photo added':e.photo?'Receipt saved':''}</span></div>
  ${e.photo?`<img data-photo="${esc(e.photo)}" class="thumb" alt="Receipt" hidden>`:''}
  ${e.id?S.docs.filter(d=>d.logId===e.id).map(d=>`<p><button class="linkbtn" type="button" data-act="doc" data-id="${esc(d.id)}">Document: ${esc(d.title)}</button></p>`).join(''):''}
  <input type="hidden" name="fixId" value="${esc(e.fixId||'')}"><input type="hidden" name="apptId" value="${esc(e.apptId||'')}">
  <div class="row"><button class="btn pri">Save</button>${!isNew?`<button class="btn bad" type="button" data-act="edel" data-id="${esc(e.id)}">Delete</button>`:''}<button class="btn" type="button" data-act="close">Cancel</button></div></form>`)}
function readEntry(f){const fd=new FormData(f);const [tt,ti]=String(fd.get('target')||'house:').split(':');
  const parts=num(fd.get('parts')),labor=num(fd.get('labor'));let cost=num(fd.get('cost'));if(!cost)cost=parts+labor;
  return {title:String(fd.get('title')||'').trim(),date:String(fd.get('date')||todayS()),targetType:tt||'house',targetId:ti||'',tasks:fd.getAll('task').map(String),vendorId:String(fd.get('vendor')||''),parts,labor,cost,miles:Math.round(num(fd.get('miles'))),notes:String(fd.get('notes')||'').trim(),fixId:String(fd.get('fixId')||'')}}

/* ---------- LOG tab ---------- */
function vLog(){
  const t=todayS(),fx=S.fixes.filter(f=>f.status!=='done').sort(fixSort),fixed=S.fixes.filter(f=>f.status==='done').sort((a,b)=>a.done<b.done?1:-1).slice(0,10);
  const ap=S.appts.filter(a=>!a.done&&a.date>=t).sort((a,b)=>(a.date+a.time)<(b.date+b.time)?-1:1),past=S.appts.filter(a=>a.done||a.date<t).sort((a,b)=>a.date<b.date?1:-1).slice(0,10);
  const lg=S.log.slice().sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
  return `<div class="row sect"><button class="btn pri" data-act="newentry">Log work done</button><button class="btn" data-act="newfix">Something to fix</button><button class="btn" data-act="newappt">Appointment</button><button class="btn" data-act="voice">Say it</button></div>
  <div class="cols"><div><div class="sect"><h2>History</h2>${lg.length?`<div class="list">${lg.map(lRow).join('')}</div>`:'<div class="empty">Nothing logged yet. Tap "Log work done", or mark a task done.</div>'}</div></div>
  <div><div class="sect"><h2>To fix</h2>${fx.length?`<div class="list">${fx.map(fRow).join('')}</div>`:'<div class="empty">Nothing to fix.</div>'}${fixed.length?`<details><summary>Fixed (${fixed.length})</summary><div class="list">${fixed.map(fRow).join('')}</div></details>`:''}</div>
  <div class="sect"><h2>Appointments</h2>${ap.length?`<div class="list">${ap.map(aRow).join('')}</div>`:'<div class="empty">None coming up.</div>'}${past.length?`<details><summary>Past (${past.length})</summary><div class="list">${past.map(aRow).join('')}</div></details>`:''}</div></div></div>`}
function dFix(f,isNew){openDlg(`<h2>${isNew?'Something to fix':'Repair'}</h2><form data-form="fix" data-id="${esc(f.id||'')}" class="sect">
  <label>What's wrong<input name="title" required value="${esc(f.title||'')}" placeholder="Kitchen faucet drips"></label>
  <div class="row"><label style="flex:1">How urgent<select name="priority">${[['urgent','Urgent'],['soon','Soon'],['later','Later, keep an eye on it']].map(([v,n])=>`<option value="${v}" ${(f.priority==='normal'?'soon':f.priority)===v?'selected':''}>${n}</option>`).join('')}</select></label><label style="flex:1">Status<select name="status">${[['open','Open'],['scheduled','Someone is booked'],['done','Fixed']].map(([v,n])=>`<option value="${v}" ${f.status===v?'selected':''}>${n}</option>`).join('')}</select></label></div>
  <div class="row"><label style="flex:1">For<select name="target">${targetOpts((f.targetType||'house')+':'+(f.targetId||''))}</select></label><label style="flex:1">Where<input name="location" value="${esc(f.location||'')}" placeholder="Kitchen"></label></div>
  <label>Who's handling it<select name="vendor">${vendorOpts(f.vendorId||'')}</select></label>
  <label>Notes<textarea name="notes" rows="2">${esc(f.notes||'')}</textarea></label>
  <div class="row"><button class="btn pri">Save</button>${!isNew&&f.status!=='done'?`<button class="btn" type="button" data-act="fixdone" data-id="${esc(f.id)}">Fixed: log it</button>`:''}${!isNew?`<button class="btn bad" type="button" data-act="fixdel" data-id="${esc(f.id)}">Delete</button>`:''}<button class="btn" type="button" data-act="close">Cancel</button></div></form>
  ${!isNew?quotesSect(f):''}${!isNew&&f.status!=='done'?helpBox(`data-id="${esc(f.id)}"`):''}`)}
/* ---------- recalls and warranties (v8) ---------- */
let rcBusy=false,rcTried=0;
const recallsFor=id=>RC.split(S).open.filter(r=>r.id===id);
const nRec=n=>n+(n===1?' recall':' recalls');
const RCSENDS='It sends each car\'s make, model and year to NHTSA, and the kind of appliance to CPSC. Nothing else leaves your phone.';
function recallNote(){const r=S.recalls,t=RC.targets(S);if(!t.ready.length&&!t.missing.length)return '';
  if(!r.on&&VW)return '';
  if(!r.on)return `<div class="sect"><div class="note"><span><b>Any recalls?</b> Check your cars and appliances against the official US lists.</span> <button class="btn sm pri" data-act="recalls">Check for recalls</button></div></div>`;
  const o=RC.split(S).open,bad=o.some(x=>x.flag==='drive');
  if(!o.length)return `<p class="sub">${r.at?`No recalls waiting. Checked ${fmtD(r.at)}.`:'Recalls are not checked yet.'} <button class="linkbtn" data-act="recalls">Recalls</button></p>`;
  return `<div class="sect"><div class="note ${bad?'warn':'act'}"><span><b>${nRec(o.length)} to check.</b> ${bad?'One says not to drive the car until it is fixed.':'Recall repairs are usually free.'}</span> <button class="btn sm pri" data-act="recalls">See recalls</button></div></div>`}
// Warranties that end within 60 days.
const warSoon=()=>{const t=todayS(),e=L.addD(t,60);return S.items.filter(i=>!i.retired&&i.warranty&&i.warranty>=t&&i.warranty<=e).sort((a,b)=>a.warranty<b.warranty?-1:1)};
function warNote(){const w=warSoon();return w.length?`<div class="sect"><h2>Warranty ending</h2><div class="list">${w.map(i=>`<button class="item" data-act="item" data-id="${esc(i.id)}"><span class="bar soon"></span><span><span class="ti">${esc(itemName(i))}: ends ${fmtD(i.warranty)}</span><span class="me"><span>Get any problem looked at while it is still covered</span></span></span></button>`).join('')}</div></div>`:''}
// Calendar notes: a warranty about to end, and recalls nobody has answered.
function feedNotes(){const t=todayS(),out=[];
  S.items.filter(i=>!i.retired&&i.warranty>=t&&!S.custom.some(c=>c.target===i.id&&/^Warranty ends/.test(c.title))).forEach(i=>{const d=L.addD(i.warranty,-30);out.push({id:'war-'+i.id,date:d<t?i.warranty:d,title:d<t?'Warranty ends today: '+itemName(i):'Warranty ends '+fmtD(i.warranty)+': '+itemName(i),desc:'Get any problem looked at while it is still covered.'})});
  const o=RC.split(S).open;if(o.length)out.push({id:'recalls',date:L.addD(t,7),title:nRec(o.length)+' still to check',desc:o.slice(0,12).map(r=>'- '+r.title+' ('+targetName(r.type,r.id)+')').join('\n')+'\nOpen House Care to answer them.'});
  return out}
function recallRow(r){return `<details class="rc"><summary><span>${esc(r.title)}<span class="me">${r.flag==='drive'?'<span class="warnt">Do not drive</span>':r.flag?'<span class="warnt">Park outside, away from buildings</span>':''}${r.named?'<span class="warnt">Lists your model number</span>':''}${r.fixId&&S.fixes.some(f=>f.id===r.fixId)?'<span class="tag">On your Fix list</span>':r.st==='done'?'<span class="tag">Closed</span>':''}<span>${fmtD(r.date)}</span></span></span></summary>
  <p>${esc(r.summary)}</p>${r.risk?`<p><b>Risk:</b> ${esc(r.risk)}</p>`:''}${r.remedy?`<p><b>Remedy:</b> ${esc(r.remedy)}${r.ota?' This one can arrive as a software update.':''}</p>`:''}
  <p class="sub">${r.src} recall ${esc(r.num)}</p>${r.st==='done'?`<div class="row"><button class="btn sm" data-act="rcopen" data-id="${esc(r.key)}">Reopen</button></div>`:r.fixId&&S.fixes.some(f=>f.id===r.fixId)?`<div class="row"><button class="btn sm" data-act="fix" data-id="${esc(r.fixId)}">Open the repair</button></div>`:`<div class="row"><button class="btn sm pri" data-act="rcfix" data-id="${esc(r.key)}">Add to Fix list</button><button class="btn sm" data-act="rcdone" data-id="${esc(r.key)}">Already fixed or not mine</button></div>`}
  ${r.src==='CPSC'?`<p><a href="${esc(r.url)}" target="_blank" rel="noopener">Open the official notice</a></p>`:''}</details>`}
function dRecalls(){const r=S.recalls,t=RC.targets(S),sp=RC.split(S),groups=[...new Map(sp.open.map(x=>[x.id,x.type])).entries()],un=t.ready.filter(x=>r.checked[x.id]!==x.sig);
  let h=`<h2>Recalls</h2>`;
  if(!r.on)h+=`<p>Checks your cars and appliances against the official US recall lists now, then once a week when you open the app.</p><p class="sub">${RCSENDS}</p>`;
  else h+=`<p class="sub">${r.at?'Last checked '+fmtD(r.at)+'. ':''}Checks once a week when you open the app.</p>`;
  if(rcBusy)h+=`<p class="note">Checking the official lists...</p>`;
  else if(r.on&&un.length)h+=`<p class="note warn">Could not check ${esc(un.map(x=>targetName(x.type,x.id)).join(', '))}. Try again later, or look on <a href="${RC.VIN_URL}" target="_blank" rel="noopener">NHTSA</a> or <a href="https://www.cpsc.gov/Recalls" target="_blank" rel="noopener">CPSC</a>.</p>`;
  groups.forEach(([id,type])=>{const rs=sp.open.filter(x=>x.id===id);h+=`<div class="sect"><h3>${esc(targetName(type,id))}</h3>${type==='car'
    ?`<p class="sub">These cover the model and year, so some may not apply or may be fixed already. <a href="${RC.VIN_URL}" target="_blank" rel="noopener">Look up your VIN at NHTSA</a> to see only what is still open on your car.</p><div class="row"><button class="btn sm" data-act="rcclear" data-id="${esc(id)}">My VIN shows nothing open</button></div>`
    :`<p class="sub">These match the brand and kind. Compare the model number in the notice with your label.</p>`}${rs.map(recallRow).join('')}</div>`});
  if(r.on&&r.at&&!sp.open.length&&!un.length&&t.ready.length)h+=`<div class="empty">No recalls waiting for ${esc(t.ready.map(x=>targetName(x.type,x.id)).join(', '))}.</div>`;
  if(t.missing.length)h+=`<div class="sect"><h3>Not checked</h3><p class="sub">Add what is missing and they are checked too.</p>${t.missing.map(x=>`<p><button class="linkbtn" data-act="${x.type==='car'?'car':'item'}" data-id="${esc(x.id)}">${esc(targetName(x.type,x.id))}</button> <span class="sub">needs a ${x.need}</span></p>`).join('')}</div>`;
  if(sp.closed.length)h+=`<details class="sect"><summary>${sp.closed.length} handled</summary>${sp.closed.map(recallRow).join('')}</details>`;
  h+=`<div class="row">${t.ready.length?`<button class="btn ${r.on?'':'pri'}" data-act="rcgo" ${rcBusy?'disabled':''}>${r.on?'Check now':'Check for recalls'}</button>`:''}${r.on?'<button class="btn" data-act="rcoff">Stop checking</button>':''}<button class="btn" data-act="close">Close</button></div>`;
  const y=dlg.open&&$('rcdlg')?dlgb.scrollTop:0;openDlg(`<div id="rcdlg">${h}</div>`);dlgb.scrollTop=y}
async function recallRun(show){if(rcBusy)return;rcBusy=true;rcTried=Date.now();if(show)dRecalls();let msg='';
  try{const res=await RC.check(JSON.parse(JSON.stringify(S)),todayS(),u=>{const c=new AbortController(),k=setTimeout(()=>c.abort(),25e3);return fetch(u,{signal:c.signal,referrerPolicy:'no-referrer',credentials:'omit'}).finally(()=>clearTimeout(k))});
    if(!show&&!S.recalls.on)return;
    const m=RC.merge(S.recalls,res,todayS());S.recalls=RC.clean(m);save();
    msg=!Object.keys(res.checked).length?'Could not reach the recall lists':m.fresh?nRec(m.fresh)+' found':show?'Nothing new':''}
  catch(e){console.error(e);msg='Could not check: '+e.message}
  finally{rcBusy=false}
  if($('rcdlg')&&dlg.open)dRecalls();const a=document.activeElement;if(!(a&&a.matches('main input,main textarea,main select')))refresh();if(msg&&(show||!/^Could/.test(msg)))toast(msg)}
function recallAuto(){if(!VW&&navigator.onLine&&Date.now()-rcTried>36e5&&RC.due(S,todayS()))recallRun(false)}
function recallSet(key,st){const r=S.recalls.list.find(x=>x.key===key);if(!r)return;r.st=st;save();render();dRecalls()}
function recallFix(key){const r=S.recalls.list.find(x=>x.key===key);if(!r)return;const f={id:uid(),title:s_('Recall: '+r.title,80),priority:r.flag?'urgent':'soon',status:'open',targetType:r.type,targetId:r.id,vendorId:'',location:'',notes:s_(`${r.src} recall ${r.num}. ${r.type==='car'?(r.ota?'May come as a software update. ':'')+'Book it with the dealer or service center, usually free.':'Follow the notice: '+r.url} ${r.remedy}`,480),created:todayS(),done:''};
  S.fixes.push(f);r.fixId=f.id;S=norm(S);save();render();dFix(S.fixes.find(x=>x.id===f.id),false);toast('Added to your Fix list')}

/* ---------- quotes (v7) ---------- */
const quotesFor=id=>S.quotes.filter(q=>q.fixId===id);
function quotesSect(f){const r=SC.rankQuotes(quotesFor(f.id),todayS()),open=f.status!=='done';if(!open&&!r.length)return '';
  const est=((hget('g|f|'+f.id)||{}).data||{}).proCost,ul=a=>a.length?`<ul>${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<span class="sub">Not stated</span>';
  const line=(n,fn)=>`<tr><th scope="row">${n}</th>${r.map(x=>`<td>${fn(x)}</td>`).join('')}</tr>`;
  return `<div class="sect"><h3>Quotes</h3>${r.length?`<div class="qwrap"><table class="qt"><thead><tr><td></td>${r.map(({q})=>`<th scope="col">${esc(q.vendor||'No name')}${q.chosen?'<br><span class="tag">Chosen</span>':''}</th>`).join('')}</tr></thead><tbody>
  ${line('Price',x=>`<b>${x.q.total?money(x.q.total):'Not stated'}</b>${x.lowest?`<br><span class="sub">${r.some(y=>y.expired&&y.q.total&&y.q.total<x.q.total)?'Lowest still valid':'Lowest'}</span>`:x.more?`<br><span class="sub">${money(x.more)} more</span>`:''}`)}
  ${line('Covers',x=>ul(x.q.includes))}${r.some(x=>x.q.excludes.length)?line('Not included',x=>ul(x.q.excludes)):''}${r.some(x=>x.q.guarantee)?line('Warranty',x=>x.q.guarantee?esc(x.q.guarantee):'<span class="sub">Not stated</span>'):''}
  ${line('Good until',x=>x.q.until?`<span class="${x.expired?'warnt':''}">${fmtD(x.q.until)}${x.expired?' (expired)':''}</span>`:'<span class="sub">Not stated</span>')}
  ${line('',({q})=>`<div class="qb">${open&&!q.chosen?`<button class="btn sm pri" data-act="qpick" data-id="${esc(q.id)}">Choose</button>`:''}${q.phone?`<a class="btn sm" href="tel:${esc(q.phone.replace(/[^\d+]/g,''))}">Call</a>`:''}<button class="btn sm" data-act="quote" data-id="${esc(q.id)}">Edit</button></div>`)}</tbody></table></div>
  ${r.length>1?'<p class="sub">Check what each one covers before you go by price.</p>':''}`:'<p class="sub">Scan or type in each quote to compare them side by side.</p>'}
  ${r.length&&priceTxt(est)?`<p class="sub">Rough pro price near ${esc(S.profile.zip)}: ${esc(priceTxt(est))}.</p>`:''}
  ${open?`<div class="row"><button class="btn sm" data-act="qscan" data-id="${esc(f.id)}">Scan a quote</button><button class="btn sm" data-act="qnew" data-id="${esc(f.id)}">Type one in</button></div>`:''}</div>`}
// The quote form. q: a saved quote, a blank one, or what Gemini read (scanned). fixId 'new:' makes a new repair from the name.
function quoteFields(q,job){const ta=(n,l,a,ph)=>`<label>${l}<textarea name="${n}" rows="3" placeholder="${ph}">${esc((a||[]).join('\n'))}</textarea></label>`;
  return `${job||''}<div class="grid"><label>Company<input name="vendor" required value="${esc(q.vendor||'')}"></label><label>Phone<input name="phone" type="tel" value="${esc(q.phone||'')}"></label><label>Total $<input name="total" inputmode="decimal" value="${esc(q.total||'')}"></label><label>Quote date<input name="date" type="date" value="${esc(q.date||todayS())}" max="${todayS()}"></label><label>Good until<input name="until" type="date" value="${esc(q.until||'')}"></label><label>Warranty on the work<input name="guarantee" value="${esc(q.guarantee||'')}" placeholder="1 year labor"></label></div>
  ${ta('includes','What it covers, one per line',q.includes,'New faucet')}${ta('excludes','Not included, one per line',q.excludes,'Permit')}`}
function readQuote(f){const fd=new FormData(f),g=k=>String(fd.get(k)||'').trim(),ls=k=>g(k).split('\n').map(x=>x.trim()).filter(Boolean);return {vendor:g('vendor'),phone:g('phone'),total:num(g('total')),date:g('date')||todayS(),until:g('until'),guarantee:g('guarantee'),includes:ls('includes'),excludes:ls('excludes')}}
const badTotal=f=>f.total.value.trim()&&!/^\$?\s*[\d,]*\.?\d+$/.test(f.total.value.trim());
function dQuote(q,isNew){const f=S.fixes.find(x=>x.id===q.fixId);if(!f)return;openDlg(`<h2>${isNew?'Add a quote':'Quote'}</h2><p class="sub">For: ${esc(f.title)}</p><form data-form="quote" data-id="${esc(q.id||'')}" data-fix="${esc(f.id)}" class="sect">${quoteFields(q)}
  ${q.docId&&S.docs.some(d=>d.id===q.docId)?`<p><button class="linkbtn" type="button" data-act="doc" data-id="${esc(q.docId)}">Open the scanned quote</button></p>`:''}
  <div class="row"><button class="btn pri">Save</button>${!isNew?`<button class="btn bad" type="button" data-act="qdel" data-id="${esc(q.id)}">Delete</button>`:''}<button class="btn" type="button" data-act="fix" data-id="${esc(f.id)}">Back</button></div></form>`)}
function quotePick(id){const q=S.quotes.find(x=>x.id===id),f=q&&S.fixes.find(x=>x.id===q.fixId);if(!f)return;
  quotesFor(f.id).forEach(x=>x.chosen=x===q);let v=S.vendors.find(x=>x.name.toLowerCase()===q.vendor.toLowerCase());
  if(!v&&q.vendor){v={id:uid(),name:q.vendor,trade:f.targetType==='car'?'car':tradeOf(f.title+' '+q.includes.join(' ')),phone:q.phone,email:'',notes:''};S.vendors.push(v)}
  f.vendorId=v?v.id:'';S=norm(S);save();render();dFix(S.fixes.find(x=>x.id===f.id),false);toast('Chosen. Book the visit when you have a date.')}
// Which open repair a scanned quote is for: the one sharing the most words with it.
function quoteFix(sc,hint){if(hint.fixId&&S.fixes.some(f=>f.id===hint.fixId))return hint.fixId;const w=wordsOf([sc.title,...sc.work].join(' '));let best='new:',n=0;S.fixes.filter(f=>f.status!=='done').forEach(f=>{const k=new Set(wordsOf(f.title).filter(x=>w.includes(x))).size;if(k>n){n=k;best=f.id}});return best}
function quoteReviewHtml(){const rv=scan.rv,sc=rv.sc,fx=S.fixes.filter(f=>f.status!=='done').sort(fixSort);if(rv.fix==null)rv.fix=quoteFix(sc,scan.hint);
  const job=`<label>For which job<select name="fix">${fx.map(f=>`<option value="${esc(f.id)}" ${rv.fix===f.id?'selected':''}>${esc(f.title)}</option>`).join('')}<option value="new:" ${rv.fix==='new:'?'selected':''}>New job: use the name below</option></select></label><label>Name<input name="title" required value="${esc(rv.title)}"></label>`;
  return `<h2>Check the quote</h2><p class="sub">${sc.summary?esc(sc.summary)+' ':''}Nothing is logged as done or spent.</p>${pagesHtml()}<form data-form="quotescan" class="sect">${quoteFields({vendor:sc.vendor.name,phone:sc.vendor.phone,total:sc.total||sc.parts+sc.labor||'',date:sc.date,until:sc.quote.until,guarantee:sc.quote.guarantee,includes:sc.work,excludes:sc.quote.excludes},job)}
  <div class="row"><button class="btn pri">Save the quote</button><button class="btn" type="button" data-act="rvkind" data-q="">This work was done</button><button class="btn" type="button" data-act="scanback">Back</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`}
async function quoteScanSave(f){const cur=scan,sc=cur.rv.sc,fd=new FormData(f),d=readQuote(f),title=String(fd.get('title')||'').trim()||'Quote',t=todayS();let fx=S.fixes.find(x=>x.id===String(fd.get('fix')||''));
  const ids=await storePages();
  if(!fx){const m=cur.rv.m,tt=['item','car'].includes(m.type)?m:{type:'house',id:''};fx={id:uid(),title,priority:'soon',status:'open',targetType:tt.type,targetId:tt.id,vendorId:'',location:'',notes:'',created:t,done:''};S.fixes.push(fx)}
  let docId='';if(ids.length){docId=uid();S.docs.push({id:docId,title:(d.vendor?d.vendor+': ':'')+title,kind:'quote',date:d.date,added:t,targetType:fx.targetType,targetId:fx.targetId,logId:'',files:ids,notes:sc.summary})}
  S.quotes.push(Object.assign({id:uid(),fixId:fx.id,docId,chosen:false},d));S=norm(S);save();cur.pages.forEach(p=>p.url&&URL.revokeObjectURL(p.url));scan=null;render();dFix(S.fixes.find(x=>x.id===fx.id),false);toast('Quote saved')}

function dAppt(a,isNew){openDlg(`<h2>${isNew?'New appointment':'Appointment'}</h2><form data-form="appt" data-id="${esc(a.id||'')}" class="sect">
  <label>What<input name="title" required value="${esc(a.title||'')}" placeholder="Pest control visit"></label>
  <div class="row"><label style="flex:1">Date<input name="date" type="date" required value="${esc(a.date||'')}"></label><label style="flex:1">Time<input name="time" type="time" value="${esc(a.time||'')}"></label></div>
  <label>Who<select name="vendor">${vendorOpts(a.vendorId||'')}</select></label>
  <label>Notes<textarea name="notes" rows="2">${esc(a.notes||'')}</textarea></label>
  <div class="row"><button class="btn pri">Save</button>${!isNew?`<button class="btn" type="button" data-act="appdone" data-id="${esc(a.id)}">It happened: log it</button><button class="btn" type="button" data-act="ics2" data-id="${esc(a.id)}">Add to Calendar</button><button class="btn bad" type="button" data-act="appdel" data-id="${esc(a.id)}">Delete</button>`:''}<button class="btn" type="button" data-act="close">Cancel</button></div></form>`)}

/* ---------- history helper ---------- */
const needsHist=t=>t.status==='new'||!!t.ask;
function dHistory(){const nw=P().filter(needsHist);if(!nw.length){closeDlg();return toast('All tasks have a date now')}
  openDlg(`<h2>When was each last done?</h2><p class="sub">Rough is fine. "Don't know" puts it on the plan two weeks from now, or in its next season when that suits it better. You can also do this later from the Plan tab.</p>
  <div class="list">${nw.map(t=>`<div class="hrow"><div><b>${esc(t.title)}</b><div class="sub">${esc(t.targetName)} · ${esc(L.everyTxt(t.every))}${t.on?' · best in '+t.on.map(([m])=>pd('2026-'+pad2(m)+'-01').toLocaleDateString('en-US',{month:'long'})).join(' and '):''}</div></div><div class="row"><select data-act="hq" data-k="${esc(t.key)}" aria-label="Last done"><option value="">Pick...</option><option value="0">This month</option><option value="2">2 months ago</option><option value="6">6 months ago</option><option value="12">About a year ago</option><option value="24">2+ years ago</option><option value="x">Don't know</option><option value="off">Not needed</option></select></div></div>`).join('')}</div>
  <div class="row end"><button class="btn pri" data-act="close">Done</button></div>`)}
function histPick(k,v){const c=chg(k),t=todayS(),tt=taskBy(k);delete c.off;if(v==='off'){c.off=true}else if(v==='x'){delete c.lastDone;c.asked=true;if(tt&&tt.on&&!L.stillInSeason(tt,t))c.firstDue=L.nextOn(tt.on,t);else c.firstDue=L.addD(t,14)}else if(v!==''){c.lastDone=L.addM(t,-(+v));delete c.firstDue}save()}

/* ---------- SETUP ---------- */
const SQ=[
  {h:'Your home',d:'The basics. Skip anything you are not sure about; you can change it later.',f:[
    ['zip','ZIP code','text',{req:1,ph:'08817',im:'numeric'}],['type','Type of home','sel',[['single','Single-family house'],['town','Townhouse'],['condo','Condo or apartment'],['multi','Two-family or more']]],
    ['built','Year built','text',{im:'numeric',ph:'1995'}],['sqft','Square feet','text',{im:'numeric'}],['beds','Bedrooms','text',{im:'numeric'}],['baths','Bathrooms','text',{im:'decimal',ph:'2.5'}],['floors','Floors','text',{im:'numeric'}],
    ['basement','Basement','sel',[['unfinished','Unfinished basement'],['finished','Finished basement'],['crawl','Crawl space'],['slab','None (slab)']]],['attic','Attic','sel',[['yes','Yes'],['no','No']]],
    ['garage','Garage','sel',[['attached','Attached'],['detached','Detached'],['none','None']]],['opener','Garage door opener','sel',[['yes','Yes'],['no','No']]],['pets','Pets at home','sel',[['no','No'],['yes','Yes']]]]},
  {h:'Heating, cooling and water',d:'This decides most of the routine work.',f:[
    ['heat','Heating','sel',[['furnace','Furnace (forced air through vents)'],['boiler','Boiler (radiators or baseboard with water)'],['heatpump','Heat pump'],['electric','Electric baseboard'],['none','None']]],['fuel','Heating fuel','sel',[['gas','Natural gas'],['oil','Oil'],['propane','Propane'],['electric','Electric']]],
    ['cool','Cooling','sel',[['central','Central AC'],['heatpump','Heat pump'],['minisplit','Mini-splits'],['window','Window units'],['none','None']]],['wh','Water heater','sel',[['tank','Tank'],['tankless','Tankless'],['boiler','Comes from the boiler'],['none','Not sure']]],
    ['water','Water','sel',[['city','Town water'],['well','Well']]],['sewer','Sewer','sel',[['city','Town sewer'],['septic','Septic tank']]],
    ['sump','Sump pump','sel',[['no','No'],['yes','Yes']]],['softener','Water softener','sel',[['no','No'],['yes','Yes']]],['wfilter','Whole-house water filter','sel',[['no','No'],['yes','Yes']]],
    ['humid','Whole-house humidifier','sel',[['no','No'],['yes','Yes']]],['dehum','Dehumidifier','sel',[['no','No'],['yes','Yes']]],['gen','Generator','sel',[['no','No'],['yes','Yes']]],
    ['alarms','Smoke alarms','sel',[['battery','Battery (replaceable)'],['wired','Hard-wired with battery backup'],['sealed','Sealed 10-year battery']]],['alarmsYear','Year the alarms were installed','text',{im:'numeric',ph:'2018'}]]},
  {h:'Outside',d:'',f:[
    ['roof','Roof','sel',[['asphalt','Asphalt shingles'],['metal','Metal'],['tile','Tile or slate'],['flat','Flat'],['other','Other']]],['roofYear','Year the roof was put on','text',{im:'numeric'}],
    ['siding','Siding','sel',[['vinyl','Vinyl'],['wood','Wood'],['brick','Brick or stone'],['stucco','Stucco'],['fiber','Fiber cement'],['other','Other']]],['gutters','Gutters','sel',[['yes','Yes'],['no','No']]],
    ['deck','Deck','sel',[['none','None'],['wood','Wood'],['composite','Composite'],['patio','Patio only']]],['fireplace','Fireplace','sel',[['no','None'],['wood','Wood-burning'],['gas','Gas']]],
    ['lawn','Lawn','sel',[['yes','Yes'],['no','No']]],['sprinklers','Sprinklers','sel',[['no','No'],['yes','Yes']]],['pool','Pool','sel',[['no','No'],['yes','Yes']]],['trees','Big trees near the house','sel',[['no','No'],['yes','Yes']]],
    ['winter','Winters','sel',[['auto','Work it out from my ZIP'],['cold','Freezing winters'],['mild','Mild, no hard freezes']]]]},
  {h:'Appliances',d:'Tick what you have. You can add brands, models and photos of their labels on the House tab.',f:[
    ['ap_washer','Washer','ck'],['ap_dryer','Dryer','ck'],['ap_fridge','Refrigerator','ck'],['ap_dishwasher','Dishwasher','ck'],['ap_range','Stove or range','ck'],['ap_hood','Range hood or over-range microwave','ck'],['ap_disposal','Garbage disposal','ck']]},
  {h:'Cars',d:'Add each car. Electric cars skip oil changes, and New Jersey does not inspect them.',cars:true},
];
const SETUP_ITEMS=d=>{const o=[];const add=(c,n)=>o.push([c,n]);
  if(d.heat==='furnace')add('furnace','Furnace');if(d.heat==='boiler')add('boiler','Boiler');if(d.heat==='heatpump'||d.cool==='heatpump')add('heatpump','Heat pump');
  if(d.cool==='central')add('ac','Central AC');if(d.cool==='minisplit')add('minisplit','Mini-splits');
  if(d.wh==='tank')add('waterheater','Water heater');if(d.wh==='tankless')add('tankless','Water heater');
  if(d.sump==='yes')add('sump','Sump pump');if(d.softener==='yes')add('softener','Water softener');if(d.wfilter==='yes')add('waterfilter','Water filter');if(d.humid==='yes')add('humidifier','Humidifier');if(d.dehum==='yes')add('dehumidifier','Dehumidifier');if(d.gen==='yes')add('generator','Generator');
  if(d.garage!=='none'&&d.opener!=='no')add('garagedoor','Garage door opener');
  ['washer','dryer','fridge','dishwasher','range','hood','disposal'].forEach(k=>{if(d['ap_'+k])add(k,L.CATS[k].name)});return o};
function vSetup(){
  if(!setupDraft){setupDraft=Object.assign({type:'single',basement:'unfinished',attic:'yes',garage:'attached',opener:'yes',pets:'no',heat:'furnace',fuel:'gas',cool:'central',wh:'tank',water:'city',sewer:'city',sump:'no',softener:'no',wfilter:'no',humid:'no',dehum:'no',gen:'no',alarms:'battery',roof:'asphalt',siding:'vinyl',gutters:'yes',deck:'none',fireplace:'no',lawn:'yes',sprinklers:'no',pool:'no',trees:'no',winter:'auto',ap_washer:true,ap_dryer:true,ap_fridge:true,ap_dishwasher:true,ap_range:true,ap_hood:true,ap_disposal:false,cars:S.cars.map(c=>Object.assign({},c))},S.profile);
    if(S.profile.setup){['washer','dryer','fridge','dishwasher','range','hood','disposal'].forEach(c=>setupDraft['ap_'+c]=S.items.some(i=>!i.retired&&i.cat===c))}}
  const q=SQ[setupStep],d=setupDraft;
  let h=`<div class="setup"><div class="steps">${SQ.map((s,i)=>`<span class="${i===setupStep?'on':i<setupStep?'did':''}">${i+1}</span>`).join('')}</div>`;
  if(setupStep===0&&!S.profile.setup)h+=`<div class="hero"><h2>Let's build your home's maintenance plan</h2><p>Five short steps: your home, heating and water, outside, appliances, and cars. Then House Care works out what needs doing and when.</p></div>`;
  h+=`<form class="sect" data-form="setup"><h2>${esc(q.h)}</h2>${q.d?`<p class="sub">${esc(q.d)}</p>`:''}<div class="grid">`;
  if(q.cars){h+=`</div><div id="carsbox">${(d.cars||[]).map((c,i)=>carFields(c,i)).join('')}</div><div class="row"><button class="btn" type="button" data-act="setupcar">+ Add a car</button></div>`}
  else{h+=q.f.map(([k,n,ty,o])=>ty==='sel'?`<label>${esc(n)}<select name="${k}">${o.map(([v,t])=>`<option value="${v}" ${d[k]===v?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`:ty==='ck'?`<label class="ck"><input type="checkbox" name="${k}" ${d[k]?'checked':''}> ${esc(n)}</label>`:`<label>${esc(n)}<input name="${k}" value="${esc(d[k]||'')}" ${o&&o.im?`inputmode="${o.im}"`:''} ${o&&o.ph?`placeholder="${esc(o.ph)}"`:''} ${o&&o.req?'required':''}></label>`).join('')+`</div>`}
  h+=`<div class="row">${setupStep>0?'<button class="btn" type="button" data-act="setupback">Back</button>':''}<button class="btn pri">${setupStep<SQ.length-1?'Next':S.profile.setup?'Save':'Build my plan'}</button>${S.profile.setup?'<button class="btn" type="button" data-act="setupcancel">Cancel</button>':''}</div></form>`;
  if(setupStep===0&&!S.profile.setup)h+=`<p class="sub">Moving from another phone? <button class="linkbtn" data-tab="settings">Restore a backup</button><br>Joining a home someone shared with you? <button class="linkbtn" data-act="join">Paste the invite</button></p>`;
  return h+`</div>`;
}
function carFields(c,i){return `<fieldset class="carf" data-i="${i}"><legend>Car ${i+1}${c.name?': '+esc(c.name):''}</legend><div class="grid">
  <label>Make<input name="make${i}" value="${esc(c.make||'')}" placeholder="Honda"></label><label>Model<input name="model${i}" value="${esc(c.model||'')}" placeholder="Accord"></label><label>Year<input name="year${i}" inputmode="numeric" value="${esc(c.year||'')}"></label>
  <label>Runs on<select name="fuel${i}">${[['gas','Gas'],['hybrid','Hybrid'],['ev','Electric']].map(([v,n])=>`<option value="${v}" ${c.fuel===v?'selected':''}>${n}</option>`).join('')}</select></label>
  <label>Miles now<input name="miles${i}" inputmode="numeric" value="${c.miles||''}"></label><label>Miles a month<input name="per${i}" inputmode="numeric" value="${c.perMonth||''}" placeholder="1000"></label>
  <label>Inspection due (month)<input name="insp${i}" type="month" value="${esc((c.inspDue||'').slice(0,7))}"></label><label>Registration due<input name="reg${i}" type="month" value="${esc((c.regDue||'').slice(0,7))}"></label>
  <label class="ck"><input type="checkbox" name="wt${i}" ${c.winterTires?'checked':''}> Winter tires</label></div><button class="btn sm bad" type="button" data-act="setupcardel" data-i="${i}">Remove</button></fieldset>`}
function readSetup(f){const fd=new FormData(f),q=SQ[setupStep],d=setupDraft;
  if(q.cars){d.cars=(d.cars||[]).map((c,i)=>Object.assign({},c,{make:String(fd.get('make'+i)||'').trim(),model:String(fd.get('model'+i)||'').trim(),year:String(fd.get('year'+i)||'').trim(),fuel:String(fd.get('fuel'+i)||'gas'),miles:Math.round(num(fd.get('miles'+i))),perMonth:Math.round(num(fd.get('per'+i))),inspDue:fd.get('insp'+i)?fd.get('insp'+i)+'-01':'',regDue:fd.get('reg'+i)?fd.get('reg'+i)+'-01':'',winterTires:!!fd.get('wt'+i)}));return}
  q.f.forEach(([k,,ty])=>{d[k]=ty==='ck'?!!fd.get(k):String(fd.get(k)??'').trim()})}
function finishSetup(){const d=setupDraft,t=todayS(),first=!S.profile.setup;
  const prof={};SQ.forEach(q=>(q.f||[]).forEach(([k,,ty])=>{if(ty!=='ck')prof[k]=d[k]||''}));prof.setup=true;
  const before=Object.assign({},S.profile);S.items.forEach(i=>{if(!i.retired)before['ap_'+i.cat]=true});
  S.profile=Object.assign({},S.profile,prof);
  const have=new Set(S.items.filter(i=>!i.retired).map(i=>i.cat));
  // On an edit, only things whose answer changed from yes to no are marked replaced (history stays). Anything added by hand stays.
  if(!first){const want=new Set(SETUP_ITEMS(d).map(x=>x[0])),had=new Set(SETUP_ITEMS(before).map(x=>x[0]));
    S.items.forEach(i=>{if(!i.retired&&had.has(i.cat)&&!want.has(i.cat)){i.retired=t;have.delete(i.cat)}})}
  SETUP_ITEMS(d).forEach(([c,n])=>{if(!have.has(c)){S.items.push({id:uid(),cat:c,name:n,brand:'',model:'',serial:'',installed:'',warranty:'',location:'',size:'',notes:'',manual:'',photo:'',retired:''});have.add(c)}});
  const keep=new Set();(d.cars||[]).filter(c=>c.make||c.model||c.name||c.id).forEach(c=>{const ex=c.id&&car(c.id);const o={id:ex?c.id:uid(),name:c.name||[c.make,c.model].filter(Boolean).join(' '),make:c.make,model:c.model,year:c.year,fuel:c.fuel,miles:c.miles,milesAt:c.miles?(ex&&ex.miles===c.miles?ex.milesAt:t):'',perMonth:c.perMonth,inspDue:c.inspDue,regDue:c.regDue,winterTires:c.winterTires,notes:ex?ex.notes:''};keep.add(o.id);if(ex)Object.assign(ex,o);else S.cars.push(o)});
  S.cars=S.cars.filter(c=>keep.has(c.id));
  S=norm(S);save();setupDraft=null;setupStep=0;editing=false;if(first)tab='home';render();
  if(first)setTimeout(()=>{toast('Your plan is ready');if(P().some(needsHist))dHistory()},300)}

/* ---------- HOUSE ---------- */
function vHouse(){const p=S.profile,its=S.items.filter(i=>!i.retired),old=S.items.filter(i=>i.retired);
  const facts=[['Home',{single:'Single-family',town:'Townhouse',condo:'Condo',multi:'Multi-family'}[p.type]],['Built',p.built],['Size',p.sqft&&(+p.sqft).toLocaleString()+' sq ft'],['Bedrooms',p.beds],['Bathrooms',p.baths],['ZIP',p.zip],['Winters',L.climateCold(p)?'Freezing':'Mild']].filter(x=>x[1]);
  const groups={};its.forEach(i=>{const g=(L.CATS[i.cat]||{}).group||'Other';(groups[g]=groups[g]||[]).push(i)});
  let h=`<div class="cols"><div><div class="sect"><div class="spread"><h2>Systems and appliances</h2><button class="btn sm pri" data-act="newitem">Add</button></div><p class="sub">Snap the label on each one and Gemini fills in the brand, model and age. Ages make the plan smarter.</p>`;
  h+=Object.keys(groups).sort().map(g=>`<h3 class="gh">${esc(g)}</h3><div class="list">${groups[g].map(iRow).join('')}</div>`).join('')||'<div class="empty">Nothing yet.</div>';
  if(old.length)h+=`<details><summary>Replaced or removed (${old.length})</summary><div class="list">${old.map(iRow).join('')}</div></details>`;
  h+=`</div></div><div><div class="sect"><div class="spread"><h2>Your home</h2><button class="btn sm" data-act="editprofile">Edit</button></div><div class="facts">${facts.map(([a,b])=>`<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>
  <div class="row">${p.photo?`<img data-photo="${esc(p.photo)}" class="hphoto" alt="Your home" hidden>`:''}<label class="btn sm" style="flex-direction:row">${p.photo?'Change photo':'Add a photo of the house'}<input type="file" accept="image/*" id="hphoto" hidden></label></div></div>
  <div class="sect"><div class="spread"><h2>Documents</h2><button class="btn sm pri" data-act="scan">Scan a document</button></div><p class="sub">Receipts, invoices, service reports, warranties, manuals and your home inspection report. Gemini reads each one, files it with the right appliance or car, logs the work and sets the next steps. You check it all before it's saved.</p>${docBox()}</div></div></div>`;
  return h}
function docBox(){if(busy)return `<div class="vstat" role="status">${esc(busy)}</div>`;
  if(docReview)return vDocReview();
  const ds=S.docs.slice().sort((a,b)=>(b.date||b.added)<(a.date||a.added)?-1:1);
  return (gKey()||VW?'':`<div class="note warn">Reading documents needs your Gemini key. <button class="btn sm" data-tab="settings">Add it in Settings</button></div>`)+(ds.length?`<div class="list">${ds.slice(0,12).map(d=>docRow(d,true)).join('')}</div>${ds.length>12?`<details><summary>All ${ds.length} documents</summary><div class="list">${ds.slice(12).map(d=>docRow(d,true)).join('')}</div></details>`:''}`:'<div class="empty">No documents yet.</div>')}
function iRow(i){const n=P().filter(t=>t.targetId===i.id&&t.status!=='off');const nx=n.filter(t=>t.status!=='new').sort((a,b)=>a.due<b.due?-1:1)[0];
  return `<button class="item" data-act="item" data-id="${esc(i.id)}"><span class="bar ${i.retired?'off':''}"></span><span><span class="ti">${esc(itemName(i))}</span><span class="me">${i.brand||i.model?`<span>${esc([i.brand,i.model].filter(Boolean).join(' '))}</span>`:'<span class="sub">No details yet</span>'}${L.asDate(i.installed)?`<span>${esc(L.ageNote(i,todayS()).split('.')[0])}</span>`:''}${i.retired?'<span>Replaced '+fmtD(i.retired)+'</span>':nx?`<span>Next: ${esc(dueTxt(nx).replace(/^Due /,''))}</span>`:''}</span></span></button>`}
function dItem(i,isNew){
  const ts=isNew?[]:P().filter(t=>t.targetId===i.id);const age=L.ageNote(i,todayS());
  openDlg(`<h2>${isNew?'Add a system or appliance':esc(itemName(i))}</h2>
  ${!isNew&&recallsFor(i.id).length?`<p><button class="linkbtn" data-act="recalls">${nRec(recallsFor(i.id).length)} to check</button></p>`:''}
  ${!isNew&&age?`<p class="${/budget/.test(age)?'warnt':'sub'}">${esc(age)}</p>`:''}
  ${gKey()?`<div class="row"><label class="btn ${isNew?'pri':''}" style="flex-direction:row">${i.photo?'Read a new label photo':'Snap the label'}<input type="file" accept="image/*" id="labelfile" data-id="${esc(i.id||'')}" hidden></label><span class="sub" id="labelst"></span></div>`:VW?'':`<p class="sub">Add a Gemini key in Settings to fill this in from a photo of the label.</p>`}
  ${i.photo?`<img data-photo="${esc(i.photo)}" class="thumb" alt="Label" hidden>`:''}
  <form data-form="item" data-id="${esc(i.id||'')}" class="sect"><div class="grid">
  <label>Kind<select name="cat">${Object.entries(L.CATS).map(([k,c])=>`<option value="${k}" ${i.cat===k?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
  <label>Name<input name="name" value="${esc(i.name||'')}" placeholder="Basement furnace"></label>
  <label>Brand<input name="brand" value="${esc(i.brand||'')}"></label><label>Model<input name="model" value="${esc(i.model||'')}"></label><label>Serial<input name="serial" value="${esc(i.serial||'')}"></label>
  <label>Installed or made (year is fine)<input name="installed" value="${esc(i.installed||'')}" placeholder="2019"></label><label>Warranty ends<input name="warranty" type="date" value="${esc(i.warranty||'')}"></label>
  <label>Where<input name="location" value="${esc(i.location||'')}" placeholder="Basement"></label><label>Size<input name="size" value="${esc(i.size||'')}" placeholder="50 gal, 3 ton"></label>
  <label>Manual link<input name="manual" type="url" value="${esc(i.manual||'')}" placeholder="https://"></label></div>
  <label>Notes<textarea name="notes" rows="2" placeholder="Filter size 16x25x1">${esc(i.notes||'')}</textarea></label>
  <input type="hidden" name="photo" value="${esc(i.photo||'')}">
  <div class="row"><button class="btn pri">Save</button>${!isNew&&!i.retired?`<button class="btn" type="button" data-act="replace" data-id="${esc(i.id)}">Replaced it</button>`:''}${!isNew?`<button class="btn bad" type="button" data-act="idel" data-id="${esc(i.id)}">Delete</button>`:''}<button class="btn" type="button" data-act="close">Cancel</button></div></form>
  ${!isNew?`<h3>Tasks</h3>${ts.length?list(ts,''):'<div class="empty">No standard tasks for this kind.</div>'}<div class="row"><button class="btn sm" data-act="newtask" data-target="${esc(i.id)}">Add a task</button>${gKey()?`<button class="btn sm" data-act="suggest" data-id="${esc(i.id)}">Suggest tasks with Gemini</button>`:''}</div>
  ${i.manual?`<p><a href="${esc(i.manual)}" target="_blank" rel="noopener">Open the manual</a></p>`:''}<div class="sect">${docsSect('item',i.id)}</div>`:''}`)}
function readItem(f){const fd=new FormData(f);const o={};['cat','name','brand','model','serial','installed','warranty','location','size','manual','notes','photo'].forEach(k=>o[k]=String(fd.get(k)||'').trim());return o}

/* document review */
function vDocReview(){const r=docReview;const pk=Object.entries(r.profile||{});
  const ck=(sec,i,on,txt,sub)=>`<label class="ck rv"><input type="checkbox" data-rv="${sec}" data-i="${i}" ${((r.ticks||{})[sec+'|'+i]??on)?'checked':''}> <span><b>${esc(txt)}</b>${sub?`<br><span class="sub">${esc(sub)}</span>`:''}</span></label>`;
  let h=`<div class="review"><h3>Check what Gemini found${r.source?' in '+esc(r.source):''}</h3><p class="sub">Untick anything wrong. Repairs marked Later start unticked. Nothing is saved until you tap Save.</p>`;
  if(pk.length)h+=`<h4>About the house</h4>`+pk.map(([k,v],i)=>ck('p',k,true,({built:'Year built',beds:'Bedrooms',baths:'Bathrooms',sqft:'Square feet',heat:'Heating',fuel:'Heating fuel',cool:'Cooling',basement:'Basement',water:'Water',sewer:'Sewer',roof:'Roof'}[k]||k)+': '+v,S.profile[k]&&S.profile[k]!==v?'Now: '+S.profile[k]:'')).join('');
  if(r.items.length)h+=`<h4>Systems and appliances (${r.items.length})</h4>`+r.items.map((x,i)=>ck('i',i,true,(x.name||L.CATS[x.cat].name),[x.brand,x.model,x.installed&&'from '+x.installed,x.location,x.dup&&'You already have one of these: ticking adds its details to it'].filter(Boolean).join(' · '))).join('');
  if(r.history.length)h+=`<h4>Work already done (${r.history.length})</h4>`+r.history.map((x,i)=>ck('h',i,true,x.title,[fmtD(x.date),x.cost&&money(x.cost),x.vendor].filter(Boolean).join(' · '))).join('');
  if(r.issues.length)h+=`<h4>Repairs to add to the Fix list (${r.issues.length})</h4>`+r.issues.map((x,i)=>ck('f',i,x.priority!=='later',x.title,[PRI[x.priority],x.location,x.notes].filter(Boolean).join(' · '))).join('');
  if(!pk.length&&!r.items.length&&!r.history.length&&!r.issues.length)h+=`<div class="note">Gemini found nothing it could use in that document.</div>`;
  return h+`<div class="row"><button class="btn pri" data-act="docsave">Save ticked</button><button class="btn" data-act="docdrop">Discard</button></div></div>`}
function saveDoc(){const r=docReview;const on=(s,i)=>{const el=document.querySelector(`input[data-rv="${s}"][data-i="${i}"]`);return el&&el.checked};let n=0;
  Object.entries(r.profile||{}).forEach(([k,v])=>{if(on('p',k)){if(k==='roof'){const m=/slate|tile/i.test(v)?'tile':/metal/i.test(v)?'metal':/flat|rubber|epdm|membrane/i.test(v)?'flat':/asphalt|shingle/i.test(v)?'asphalt':'';if(m)S.profile.roof=m;const y=String(v).match(/\b(19|20)\d{2}\b/);if(y&&!S.profile.roofYear)S.profile.roofYear=y[0]}else S.profile[k]=v;n++}});
  r.items.forEach((x,i)=>{if(!on('i',i))return;const ex=S.items.find(y=>!y.retired&&y.cat===x.cat&&x.cat!=='other');if(ex){['brand','model','installed','location'].forEach(k=>{if(x[k]&&!ex[k])ex[k]=x[k]});if(x.notes)ex.notes=[ex.notes,x.notes].filter(Boolean).join('\n')}else S.items.push(Object.assign({id:uid(),serial:'',warranty:'',size:'',manual:'',photo:'',retired:''},x,{name:x.name||L.CATS[x.cat].name}));n++});
  r.history.forEach((x,i)=>{if(!on('h',i))return;let vid='';if(x.vendor){let v=S.vendors.find(y=>y.name.toLowerCase()===x.vendor.toLowerCase());if(!v){v={id:uid(),name:x.vendor,trade:'other',phone:x.phone||'',email:'',notes:''};S.vendors.push(v)}vid=v.id}
    const it=x.cat!=='other'?S.items.find(y=>!y.retired&&y.cat===x.cat):null;S.log.push({id:uid(),date:x.date,title:x.title,targetType:it?'item':'house',targetId:it?it.id:'',tasks:guessTasks(x.title,it?'item':'house',it?it.id:''),vendorId:vid,parts:0,labor:0,cost:x.cost||0,miles:0,notes:r.source?'From '+r.source:'',photo:r.photo||'',fixId:''});n++});
  r.issues.forEach((x,i)=>{if(!on('f',i))return;S.fixes.push({id:uid(),title:x.title,priority:x.priority,status:'open',targetType:'house',targetId:'',vendorId:'',location:x.location,notes:x.notes,created:todayS(),done:''});n++});
  S=norm(S);docReview=null;save();render();toast(n?'Saved '+n+(n===1?' thing':' things'):'Nothing saved')}

// Tasks a free-text log title probably covers: same target and a shared word like "filter" or "tune".
const STOP=new Set(['the','and','check','clean','change','replace','with','from','test','service','your','for','house','outside']);
const stem=x=>x.replace(/(ation|ating|ated|ate)$/,'at').replace(/(ing|ed)$/,'').replace(/([sxz]|[cs]h)es$/,'$1').replace(/([^s])s$/,'$1');
const wordsOf=t=>String(t).toLowerCase().split(/[^a-z]+/).filter(x=>x.length>2&&!STOP.has(x)&&!['guy','came','did','done','was','got','had','paid'].includes(x)).map(stem);
function guessTasks(title,type,id){const w=wordsOf(title);if(!w.length)return [];
  const c=P().filter(t=>t.target===type&&(t.targetId||'')===(id||'')&&t.status!=='off');const n={};c.forEach(t=>new Set(wordsOf(t.title)).forEach(x=>n[x]=(n[x]||0)+1));
  // A word every task shares (like "furnace" on the furnace) says nothing about which task it was.
  return c.filter(t=>wordsOf(t.title).some(x=>w.includes(x)&&(c.length<2||n[x]<c.length))).map(t=>t.key).slice(0,3)}
// For one line of work from a document: only the task or two that share the most words with it.
function bestTasks(title,type,id){const w=wordsOf(title),ks=guessTasks(title,type,id);if(ks.length<2)return ks;
  const sc=ks.map(k=>{const t=taskBy(k);return [k,t?new Set(wordsOf(t.title).filter(x=>w.includes(x))).size:0]});const mx=Math.max(...sc.map(x=>x[1]));return sc.filter(x=>x[1]===mx).map(x=>x[0]).slice(0,2)}

/* ---------- SCAN a document (v4) ---------- */
// scan: {hint:{type,id}, pages:[{blob,mime,name,url}], text, busy, rv}
let scan=null;
const KIND=SC.KINDS;
const isPdf=f=>/pdf/.test(f.type||'')||/\.pdf$/i.test(f.name||'');
function scanTargetOpts(sel,m){return targetOpts(sel)+(m&&m.newItem?`<option value="new:" ${sel==='new:'?'selected':''}>New: ${esc([m.newItem.name,m.newItem.brand,m.newItem.model].filter(Boolean).join(' '))}</option>`:'')}
function dScan(hint){if(scan)scan.pages.forEach(p=>p.url&&URL.revokeObjectURL(p.url));scan={hint:hint||{type:'house',id:''},pages:[],text:'',busy:'',rv:null};renderScan()}
function pagesHtml(){return scan.pages.length?`<div class="pages">${scan.pages.map((p,i)=>`<div class="pg">${p.mime==='application/pdf'?`<span class="pdf">PDF<br><small>${esc(p.name.slice(0,24))}</small></span>`:`<img src="${esc(p.url)}" alt="Page ${i+1}">`}${scan.rv?'':`<button class="x" data-act="spdel" data-i="${i}" aria-label="Remove page ${i+1}">×</button>`}</div>`).join('')}</div>`:''}
function renderScan(){if(!scan)return;
  if(scan.busy)return openDlg(`<h2>Reading it</h2><div class="vstat busy" role="status">${esc(scan.busy)}</div>${pagesHtml()}`);
  if(scan.rv)return openDlg(scan.rv.quote?quoteReviewHtml():scanReviewHtml());
  const n=scan.pages.length,about=scan.hint.type!=='house'?targetName(scan.hint.type,scan.hint.id):'';
  openDlg(`<h2>${scan.hint.fixId?'Scan a quote':'Scan a document'+(about?' for '+esc(about):'')}</h2><p class="sub">A receipt, invoice, quote, service report, warranty, manual, home inspection report or car service paper. Take a photo of each page, or pick a PDF. Gemini reads it, files it with the right appliance or car, logs the work and sets the next steps. You check everything before it's saved.</p>
  ${pagesHtml()}
  <div class="row"><label class="btn ${n?'':'pri'}" style="flex-direction:row">${n?'Add a page':'Take a photo'}<input type="file" accept="image/*" capture="environment" id="scancam" hidden></label><label class="btn" style="flex-direction:row">Choose photos or a PDF<input type="file" id="scanfile" multiple accept="application/pdf,.pdf,image/*" hidden></label></div>
  <details class="sect"${scan.text?' open':''}><summary>Or paste the text of an email or invoice</summary><textarea id="scantext" rows="5" placeholder="Paste it here">${esc(scan.text)}</textarea></details>
  ${gKey()?'':`<div class="note warn">Reading needs your Gemini key. <button class="btn sm" data-tab="settings">Add it in Settings</button> You can still keep the document without reading it.</div>`}
  <div class="row"><button class="btn pri" data-act="scanread" ${n||scan.text?'':'disabled'}>${gKey()?'Read it':'Keep it'}${n>1?' ('+n+' pages)':''}</button>${gKey()&&n?'<button class="btn" data-act="scankeep">Keep it without reading</button>':''}<button class="btn" data-act="close">Cancel</button></div>`)}
async function scanAdd(files){if(!scan)return;const t=$('scantext');if(t)scan.text=t.value;
  for(const f of files){try{if(isPdf(f)){scan.pages.push({blob:f,mime:'application/pdf',name:f.name||'document.pdf',url:''})}else{const b=await AI.shrink(f,1800,.8);scan.pages.push({blob:b,mime:'image/jpeg',name:f.name||'photo',url:URL.createObjectURL(b)})}}catch(e){toast(e.message)}}
  const tot=scan.pages.reduce((a,p)=>a+p.blob.size,0);if(tot>18e6){toast('That is over 18 MB in all. Remove a page or use a smaller PDF.')}
  renderScan()}
function knownList(){return S.items.filter(i=>!i.retired).map(i=>itemName(i)+([i.brand,i.model].filter(Boolean).length?' ('+[i.brand,i.model].filter(Boolean).join(' ')+')':'')).concat(S.cars.map(c=>carName(c)+' (car: '+[c.year,c.make,c.model].filter(Boolean).join(' ')+')'))}
async function storePages(){const ids=[],pages=scan.pages;for(const p of pages){ids.push(await putPhoto(p.blob))}return ids}
async function scanRead(){if(!scan)return;const t=$('scantext');if(t)scan.text=t.value.trim();
  if(!scan.pages.length&&!scan.text)return toast('Add a photo, a PDF or some text first');
  if(!gKey())return scanKeep();
  if(scan.pages.reduce((a,p)=>a+p.blob.size,0)>18e6)return toast('That is over 18 MB in all. Remove a page or use a smaller PDF.');
  const cur=scan;cur.busy='Gemini is reading '+(cur.pages.length>1?cur.pages.length+' pages':'it')+'. Long reports can take a minute...';renderScan();
  try{const parts=[];for(const p of cur.pages)parts.push({b64:await AI.toB64(p.blob),mime:p.mime});if(cur.text)parts.push({text:cur.text});
    const txt=await AI.ask(SC.scanBody(parts,{today:todayS(),zip:S.profile.zip,known:knownList(),quote:!!cur.hint.fixId,about:cur.hint.type!=='house'?targetName(cur.hint.type,cur.hint.id):''}),gKey(),localStorage);
    if(scan!==cur)return;cur.busy='';
    const sc=SC.toScan(txt,{today:todayS()});
    if(sc.kind==='inspection'&&!cur.hint.fixId){const ids=await storePages();const r=AI.toDoc(txt,{today:todayS()});
      S.docs.push({id:uid(),title:sc.title,kind:'inspection',date:sc.date,added:todayS(),targetType:'house',targetId:'',logId:'',files:ids,notes:sc.summary});save();
      prepReview(r,sc.title,ids.find((x,i)=>cur.pages[i].mime!=='application/pdf')||'');scan=null;closeDlg();setTab('house');return toast('Saved the report. Check what Gemini found under Documents.')}
    cur.rv=buildRv(sc);renderScan()}
  catch(e){if(scan===cur){cur.busy='';renderScan();toast(e.message)}}}
async function scanKeep(){if(!scan||scan.keeping)return;const cur=scan;if(!cur.pages.length)return toast('Add a photo or a PDF first');
  cur.keeping=true;const ids=await storePages();const d={id:uid(),title:'Document',kind:'other',date:todayS(),added:todayS(),targetType:cur.hint.type,targetId:cur.hint.id||'',logId:'',files:ids,notes:cur.text.slice(0,500)};S.docs.push(d);save();scan=null;render();dDoc(d.id);toast('Kept. Give it a name.')}
function buildRv(sc){const m=SC.matchTarget(sc,S.items.filter(i=>!i.retired),S.cars,scan.hint);
  const work=!['manual','warranty','other'].includes(sc.kind)||sc.work.length>0||sc.total>0;
  return {sc,m,target:m.type==='new'?'new:':m.type+':'+(m.id||''),title:sc.title,date:sc.date||todayS(),log:work&&sc.kind!=='manual',cost:sc.total||(sc.parts+sc.labor)||'',parts:sc.parts||'',labor:sc.labor||'',vendor:sc.vendor.name,miles:sc.odometer||'',tasks:null,acts:null,keep:true,quote:sc.kind==='quote'||!!scan.hint.fixId,fix:null}}
function rvTarget(rv){const [tt,ti]=rv.target.split(':');return tt==='new'?{type:'new',id:''}:{type:tt||'house',id:ti||''}}
function rvTasks(rv){const tg=rvTarget(rv);return tg.type==='new'?[]:P().filter(t=>t.target===tg.type&&(t.targetId||'')===(tg.id||'')&&t.status!=='off')}
function rvCompute(rv){const tg=rvTarget(rv),ts=rvTasks(rv);
  if(rv.tasks==null)rv.tasks=tg.type==='new'?[]:[...new Set((rv.sc.work.length?rv.sc.work:[rv.sc.title]).flatMap(w=>bestTasks(w,tg.type,tg.id)))].slice(0,6);
  if(rv.acts==null)rv.acts=SC.nextActions(rv.sc.next,{tasks:ts,guess:x=>tg.type==='new'?[]:bestTasks(x,tg.type,tg.id),date:rv.date,today:todayS(),doneKeys:rv.log?rv.tasks:[]})}
function actTxt(a){const t=a.key&&taskBy(a.key),n=a.n,mi=x=>x?x.toLocaleString()+' mi':'';
  if(a.act==='fix')return ['Add to the Fix list ('+PRI[a.priority]+'): '+n.title,n.due?'by '+fmtD(n.due):''];
  if(a.act==='every')return a.same?['Already on your plan: '+t.title,L.everyTxt(t.every)+(t.mi?' or '+mi(t.mi):'')]:['Change "'+t.title+'"',(a.every?L.everyTxt(a.every):'')+(a.mi?(a.every?' or ':'Every ')+mi(a.mi):'')];
  if(a.act==='move')return a.same?['Already on your plan: '+t.title,'next '+fmtD(t.due)]:['Set "'+t.title+'" due',[a.due?fmtD(a.due):'',a.miles?'at '+mi(a.miles):''].filter(Boolean).join(' or ')];
  if(a.act==='new')return ['New task: '+n.title,L.everyTxt(a.every)+(a.mi?' or '+mi(a.mi):'')+', first '+fmtD(a.firstDue)];
  return ['One-time task: '+n.title,[a.due?'due '+fmtD(a.due):'',a.miles?'at '+mi(a.miles):''].filter(Boolean).join(' or ')]}
function scanReviewHtml(){const rv=scan.rv,sc=rv.sc,m=rv.m;rvCompute(rv);const tg=rvTarget(rv),ts=rvTasks(rv);
  const it=tg.type==='item'?item(tg.id):null,s=sc.subject;
  const fill=it?['brand','model','serial'].filter(k=>s[k]&&!it[k]).map(k=>s[k]):[];
  const w=sc.warranty,canWar=w&&w.end&&(tg.type==='item'||tg.type==='new');
  const ck=(name,on,txt,sub,val)=>`<label class="ck rv"><input type="checkbox" name="${name}" ${val!=null?`value="${esc(val)}"`:''} ${on?'checked':''}> <span><b>${esc(txt)}</b>${sub?`<br><span class="sub">${esc(sub)}</span>`:''}</span></label>`;
  let h=`<h2>Check what Gemini read</h2><p class="sub">${esc(KIND[sc.kind])}${sc.summary?': '+esc(sc.summary):''}</p>${pagesHtml()}
  <form data-form="scansave" class="sect"><div class="grid"><label>Name<input name="title" required value="${esc(rv.title)}"></label><label>Date<input name="date" type="date" value="${esc(rv.date)}" max="${todayS()}"></label></div>
  <label>For<select name="target" data-act="sctarget">${scanTargetOpts(rv.target,m)}</select></label>
  ${!m.sure&&m.options.length>1&&tg.type!=='new'?`<p class="warnt">Check this one: it could be ${esc(m.options.slice(0,3).map(o=>targetName(o.type,o.id)).join(' or '))}.</p>`:''}
  ${!m.sure&&!m.options.length&&tg.type==='house'?'<p class="sub">Gemini could not tell which appliance or car this is for. Pick it above, or leave it on House.</p>':''}
  ${tg.type==='new'&&m.newItem?`<p class="sub">Adds ${esc(m.newItem.name)} to your House tab${[m.newItem.brand,m.newItem.model,m.newItem.serial].some(Boolean)?' with '+esc([m.newItem.brand,m.newItem.model,m.newItem.serial&&'serial '+m.newItem.serial].filter(Boolean).join(', ')):''}.</p>`:''}
  ${fill.length?ck('fill',true,'Fill in '+fill.join(', ')+' on '+itemName(it)):''}`;
  if(rv.log||sc.work.length||sc.total)h+=`<h3>Work done</h3>${ck('log',rv.log,'Log it'+(sc.work.length?': '+sc.work.slice(0,4).join(', '):''))}
  <div class="grid"><label>Parts $<input name="parts" inputmode="decimal" value="${esc(rv.parts)}"></label><label>Labor $<input name="labor" inputmode="decimal" value="${esc(rv.labor)}"></label><label>Total $<input name="cost" inputmode="decimal" value="${esc(rv.cost)}"></label><label>Who did it<input name="vendor" value="${esc(rv.vendor)}" placeholder="Company name"></label>${tg.type==='car'?`<label>Odometer miles<input name="miles" inputmode="numeric" value="${esc(rv.miles)}"></label>`:''}</div>
  ${ts.length?`<fieldset class="tasks"><legend>Tasks this covers</legend>${ts.map(t=>`<label class="ck"><input type="checkbox" name="task" value="${esc(t.key)}" ${rv.tasks.includes(t.key)?'checked':''}> ${esc(t.title)}</label>`).join('')}</fieldset>`:''}`;
  if(canWar)h+=`<h3>Warranty</h3>${ck('war',true,'Warranty until '+fmtD(w.end),[w.covers,w.bought&&'bought '+fmtD(w.bought),w.price&&money(w.price)].filter(Boolean).join(' · '))}${L.days(todayS(),w.end)>30?ck('warrem',true,'Remind me a month before it ends'):''}`;
  if(rv.acts.length)h+=`<h3>Next steps (${rv.acts.length})</h3>`+rv.acts.map((a,i)=>{const [t1,t2]=actTxt(a);return ck('nx',a.on,t1,t2,i)}).join('');
  h+=`<h3>Keep</h3>${ck('keep',rv.keep,'Keep the document with '+(tg.type==='new'&&m.newItem?m.newItem.name:targetName(tg.type,tg.id)),scan.pages.length?scan.pages.length+(scan.pages.length===1?' page':' pages'):'')}
  <div class="row"><button class="btn pri">Save</button><button class="btn" type="button" data-act="rvkind" data-q="1">It's a quote</button><button class="btn" type="button" data-act="scanback">Back</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`;
  return h}
function rvRead(f){const rv=scan.rv,fd=new FormData(f);rv.title=String(fd.get('title')||'').trim()||rv.title;rv.date=D.test(String(fd.get('date')||''))?String(fd.get('date')):rv.date;
  ['parts','labor','cost','vendor','miles'].forEach(k=>{if(fd.has(k))rv[k]=String(fd.get(k)||'').trim()});if(fd.has('log')||f.querySelector('[name=log]'))rv.log=!!fd.get('log');if(f.querySelector('[name=task]'))rv.tasks=fd.getAll('task').map(String);rv.keep=!!fd.get('keep');return fd}
async function scanSave(f){const rv=scan.rv,sc=rv.sc,fd=rvRead(f),t=todayS();let tg=rvTarget(rv);const cur=scan;
  const war=sc.warranty&&fd.get('war')?sc.warranty:null;let it=null;
  if(tg.type==='new'){const ni=rv.m.newItem;it={id:uid(),cat:ni.cat,name:ni.name,brand:ni.brand,model:ni.model,serial:ni.serial,installed:war&&war.bought||'',warranty:'',location:'',size:'',notes:'',manual:'',photo:'',retired:''};S.items.push(it);tg={type:'item',id:it.id}}
  else if(tg.type==='item')it=item(tg.id);
  if(it&&fd.get('fill'))['brand','model','serial'].forEach(k=>{if(sc.subject[k]&&!it[k])it[k]=sc.subject[k]});
  const imgIds=[];const ids=rv.keep||rv.log?await storePages():[];ids.forEach((id,i)=>{if(cur.pages[i].mime!=='application/pdf')imgIds.push(id)});
  let logId='',done=[];const parts=num(rv.parts),labor=num(rv.labor);let cost=num(rv.cost)||parts+labor;
  if(rv.log){let vid='';if(rv.vendor){let v=S.vendors.find(y=>y.name.toLowerCase()===rv.vendor.toLowerCase());if(!v){v={id:uid(),name:rv.vendor.slice(0,60),trade:tradeOf(rv.title+' '+sc.work.join(' ')+(tg.type==='car'?' car':'')),phone:sc.vendor.phone,email:'',notes:''};S.vendors.push(v)}vid=v.id}
    const miles=tg.type==='car'?Math.round(num(rv.miles)):0;done=rv.tasks||[];
    const l={id:uid(),date:rv.date,title:rv.title,targetType:tg.type,targetId:tg.id,tasks:done,vendorId:vid,parts,labor,cost,miles,notes:[sc.summary,sc.work.length>1?'Work: '+sc.work.join('; '):''].filter(Boolean).join('\n').slice(0,1000),photo:imgIds[0]||'',fixId:''};S.log.push(l);logId=l.id;
    if(miles){const c=car(tg.id);if(c&&rv.date>=(c.milesAt||'')&&miles>=c.miles){c.miles=miles;c.milesAt=rv.date}}
    done.forEach(k=>{const c=S.tasks[k];if(c){delete c.snooze;delete c.firstDue;delete c.skipTo;delete c.skipAt}})}
  if(war&&it){it.warranty=war.end;if(!it.installed&&war.bought)it.installed=war.bought;
    if(fd.get('warrem')){const cu={id:uid(),title:'Warranty ends '+fmtD(war.end)+': check '+itemName(it),area:'Custom',target:it.id,every:[1,'y'],on:null,mi:0,who:'DIY',how:war.covers?'Covers: '+war.covers:'',vendorId:'',once:true,atMiles:0};S.custom.push(cu);S.tasks['c:'+cu.id]={firstDue:L.addD(war.end,-30)}}}
  const picks=new Set(fd.getAll('nx').map(Number));let nn=0;const tgt=tg.type==='house'?'house':tg.id;
  rv.acts.forEach((a,i)=>{if(!picks.has(i))return;const n=a.n;nn++;
    if(a.act==='fix')S.fixes.push({id:uid(),title:n.title,priority:a.priority,status:'open',targetType:tg.type,targetId:tg.id,vendorId:'',location:'',notes:('From "'+rv.title+'" on '+fmtD(rv.date)+(n.due?'. Do it by '+fmtD(n.due):'')+'.'),created:t,done:''});
    else if(a.act==='every'){const c=chg(a.key);if(a.every)c.every=a.every;if(a.mi)c.mi=a.mi}
    else if(a.act==='move'){const c=chg(a.key);if(a.due)c.dueBy=a.due;if(a.miles)c.dueMiles=a.miles;c.dueFrom=rv.date;delete c.snooze;delete c.firstDue}
    else{const cu={id:uid(),title:n.title,area:'Custom',target:tgt,every:a.act==='new'?a.every:[1,'y'],on:null,mi:a.act==='new'?a.mi||0:0,who:'DIY or pro',how:'From "'+rv.title+'"',vendorId:'',once:a.act==='once',atMiles:a.act==='once'?a.miles||0:0};S.custom.push(cu);const due=a.act==='new'?a.firstDue:a.due;if(due)S.tasks['c:'+cu.id]={firstDue:due}}});
  if(rv.keep)S.docs.push({id:uid(),title:rv.title,kind:sc.kind,date:rv.date,added:t,targetType:tg.type,targetId:tg.id,logId,files:ids,notes:sc.summary});
  else ids.filter(x=>x!==imgIds[0]||!logId).forEach(delPhoto);
  S=norm(S);save();cur.pages.forEach(p=>p.url&&URL.revokeObjectURL(p.url));scan=null;closeDlg();render();
  toast(['Saved',logId?'work logged'+(done.length?' ('+done.length+(done.length===1?' task':' tasks')+' moved ahead)':''):'',war&&it?'warranty set':'',nn?nn+(nn===1?' next step':' next steps'):'',rv.keep?'document kept':''].filter(Boolean).join(', '))}

/* ---------- document binder ---------- */
const docsFor=(type,id)=>S.docs.filter(d=>d.targetType===type&&(d.targetId||'')===(id||'')).sort((a,b)=>(b.date||b.added)<(a.date||a.added)?-1:1);
function docRow(d,tag){return `<button class="item" data-act="doc" data-id="${esc(d.id)}"><span class="bar"></span><span><span class="ti">${esc(d.title)}</span><span class="me"><span>${esc(KIND[d.kind])}</span>${d.date?`<span>${fmtD(d.date)}</span>`:''}${tag&&d.targetType!=='house'?`<span class="tag">${esc(targetName(d.targetType,d.targetId))}</span>`:''}<span>${d.files.length} ${d.files.length===1?'page':'pages'}</span></span></span></button>`}
function docsSect(type,id,label){const ds=docsFor(type,id);return `<div class="spread"><h3>Documents</h3><button class="btn sm" data-act="scan" data-type="${type}" data-id="${esc(id||'')}">${esc(label||'Scan a document')}</button></div>${ds.length?`<div class="list">${ds.map(d=>docRow(d)).join('')}</div>`:'<div class="empty">No documents yet.</div>'}`}
async function fileKinds(d){const out=[];for(const f of d.files){const b=await getPhoto(f);out.push(b&&b.type==='application/pdf'?'pdf':'img')}return out}
async function dDoc(id){const d=S.docs.find(x=>x.id===id);if(!d)return;const ks=await fileKinds(d);const l=d.logId&&S.log.find(x=>x.id===d.logId);
  openDlg(`<h2>${esc(d.title)}</h2><p class="sub">${esc(KIND[d.kind])}${d.date?' · '+fmtD(d.date):''} · ${esc(targetName(d.targetType,d.targetId))}</p>${d.notes?`<p>${esc(d.notes)}</p>`:''}
  <div class="pages big">${d.files.map((f,i)=>ks[i]==='pdf'?`<a class="btn" data-file="${esc(f)}" target="_blank" rel="noopener" hidden>Open the PDF</a>`:`<img data-photo="${esc(f)}" alt="Page ${i+1}" hidden>`).join('')||'<span class="sub">No pages.</span>'}</div>${VW&&d.files.length?`<p class="sub">The pages themselves stay on the phone that shares this home.</p>`:''}
  ${l?`<p><button class="linkbtn" data-act="entry" data-id="${esc(l.id)}">Open the log entry: ${esc(l.title)}, ${fmtD(l.date)}</button></p>`:''}
  <form data-form="docedit" data-id="${esc(d.id)}" class="sect"><div class="grid"><label>Name<input name="title" required value="${esc(d.title)}"></label><label>Date<input name="date" type="date" value="${esc(d.date)}"></label>
  <label>Kind<select name="kind">${Object.entries(KIND).map(([k,n])=>`<option value="${k}" ${d.kind===k?'selected':''}>${n}</option>`).join('')}</select></label><label>For<select name="target">${targetOpts(d.targetType+':'+(d.targetId||''))}</select></label></div>
  <div class="row"><button class="btn pri">Save</button><button class="btn bad" type="button" data-act="docdel" data-id="${esc(d.id)}">Delete</button><button class="btn" type="button" data-act="close">Close</button></div></form>`)}
function docDel(id){const d=S.docs.find(x=>x.id===id);if(!d||!confirm('Delete this document and its pages? Any log entry stays.'))return;
  const used=new Set(SC.fileIdsOf(Object.assign({},S,{docs:S.docs.filter(x=>x!==d)})));d.files.filter(f=>!used.has(f)).forEach(delPhoto);S.docs=S.docs.filter(x=>x!==d);save();closeDlg();render();toast('Deleted')}

/* ---------- backup with photos and documents ---------- */
const blobUrl=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=()=>no(r.error);r.readAsDataURL(b)});
const BAKK='housecare-backup';
function bakInfo(){try{return JSON.parse(localStorage.getItem(BAKK)||'{}')||{}}catch(e){return {}}}
function setBak(o){try{localStorage.setItem(BAKK,JSON.stringify(Object.assign(bakInfo(),o)))}catch(e){}}
function backupDue(){if(VW)return false;const b=bakInfo(),t=todayS();if(b.later&&b.later>t)return false;if(!S.log.length&&!S.docs.length&&!S.vendors.length&&!S.items.some(i=>i.brand||i.model||i.photo))return false;return !D.test(b.at||'')||L.days(b.at,t)>=30}
function bakNote(){if(!backupDue())return '';const at=bakInfo().at;return `<div class="sect"><div class="note act"><b>${D.test(at||'')?'Your last backup was '+fmtD(at)+'.':'No backup yet.'}</b> Everything is on this phone only. Save a file to iCloud Drive in case the phone is lost.<div class="row"><button class="btn sm pri" data-act="backup">Save backup</button><button class="btn sm" data-act="baklater">Remind me in a week</button></div></div></div>`}
async function backupNow(){toast('Making the backup...');flushNow();const parts=['{"app":"house-care","v":2,"at":'+JSON.stringify(new Date().toISOString())+',"data":'+JSON.stringify(S)+',"files":{'];let n=0,miss=0;
  for(const id of SC.fileIdsOf(S)){const b=await getPhoto(id);if(!b){miss++;continue}parts.push((n?',':'')+JSON.stringify(id)+':'+JSON.stringify(await blobUrl(b)));n++}
  parts.push('}}');const blob=new Blob(parts,{type:'application/json'});
  try{const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='house-care-backup-'+todayS()+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),120000)}catch(e){return toast('Could not save the file')}
  setBak({at:todayS(),later:''});render();
  toast('Backup ready: your data'+(n?' and '+n+(n===1?' photo or document':' photos and documents'):'')+', '+(blob.size>1e6?Math.round(blob.size/1e5)/10+' MB':Math.max(1,Math.round(blob.size/1e3))+' KB')+'. Save it to Files or iCloud Drive.')}
async function restoreFiles(files){let n=0;if(!files||typeof files!=='object')return 0;
  for(const [k,v] of Object.entries(files)){const id=id_(k);const p=SC.dataUrlParts(v);if(!id||!p)continue;try{const bin=atob(p.b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);await putPhotoAs(id,new Blob([u],{type:p.mime}));n++}catch(e){}}
  return n}

/* ---------- CARS ---------- */
function vCars(){const t=todayS();
  let h=`<div class="sect"><div class="spread"><h2>Cars</h2><button class="btn sm pri" data-act="newcar">Add a car</button></div></div>`;
  if(!S.cars.length)return h+'<div class="empty">No cars yet.</div>';
  h+=`<div class="cards">`+S.cars.map(c=>{const ts=P().filter(x=>x.targetId===c.id&&x.status!=='off');const up=ts.filter(x=>x.status==='overdue'||x.status==='soon');const est=L.estMiles(c,t);
    return `<div class="card"><div class="spread"><h3>${esc(carName(c))}</h3><button class="btn sm" data-act="car" data-id="${esc(c.id)}">Edit</button></div>
    <p class="sub">${esc([c.year,c.make,c.model].filter(Boolean).join(' '))} · ${{gas:'Gas',hybrid:'Hybrid',ev:'Electric'}[c.fuel]}${est?' · about '+est.toLocaleString()+' mi':''}</p>
    <form class="row" data-form="miles" data-id="${esc(c.id)}"><input name="m" inputmode="numeric" placeholder="Odometer now" aria-label="Odometer miles" style="flex:1"><button class="btn sm">Update miles</button></form>
    ${c.fuel==='ev'&&/^0[78]/.test(S.profile.zip||'')?'<p class="sub">Electric cars are exempt from New Jersey inspection.</p>':''}
    <div class="row"><button class="btn sm" data-act="scan" data-type="car" data-id="${esc(c.id)}">Scan a service paper</button>${docsFor('car',c.id).length?`<span class="sub">${docsFor('car',c.id).length} documents. Tap Edit to see them.</span>`:''}</div>
    ${recallsFor(c.id).length?`<p><button class="linkbtn" data-act="recalls">${nRec(recallsFor(c.id).length)} to check</button></p>`:''}
    <h4>Coming up</h4>${list(up.length?up:ts.filter(x=>x.status!=='new').slice(0,3),'Nothing soon.')}
    ${!VW&&ts.some(needsHist)?`<p class="sub">${ts.filter(needsHist).length} tasks have no history. <button class="linkbtn" data-act="history">Fill in history</button></p>`:''}
    <p class="sub">Spent ${t.slice(0,4)}: ${money(S.log.filter(l=>l.targetType==='car'&&l.targetId===c.id&&l.date.startsWith(t.slice(0,4))).reduce((a,l)=>a+costOf(l),0))}</p></div>`}).join('')+`</div>`;
  return h}
function dCar(c,isNew){openDlg(`<h2>${isNew?'Add a car':esc(carName(c))}</h2><form data-form="car" data-id="${esc(c.id||'')}" class="sect"><div class="grid">
  <label>Nickname<input name="name" value="${esc(c.name||'')}" placeholder="Tesla"></label><label>Make<input name="make" value="${esc(c.make||'')}"></label><label>Model<input name="model" value="${esc(c.model||'')}"></label><label>Year<input name="year" inputmode="numeric" value="${esc(c.year||'')}"></label>
  <label>Runs on<select name="fuel">${[['gas','Gas'],['hybrid','Hybrid'],['ev','Electric']].map(([v,n])=>`<option value="${v}" ${c.fuel===v?'selected':''}>${n}</option>`).join('')}</select></label>
  <label>Miles now<input name="miles" inputmode="numeric" value="${c.miles||''}"></label><label>Miles a month<input name="per" inputmode="numeric" value="${c.perMonth||''}"></label>
  <label>Inspection due<input name="insp" type="month" value="${esc((c.inspDue||'').slice(0,7))}"></label><label>Registration due<input name="reg" type="month" value="${esc((c.regDue||'').slice(0,7))}"></label>
  <label class="ck"><input type="checkbox" name="wt" ${c.winterTires?'checked':''}> Winter tires</label></div>
  <label>Notes<textarea name="notes" rows="2" placeholder="Tire size, VIN, service center...">${esc(c.notes||'')}</textarea></label>
  <div class="row"><button class="btn pri">Save</button>${!isNew?`<button class="btn bad" type="button" data-act="cardel" data-id="${esc(c.id)}">Remove car</button>`:''}<button class="btn" type="button" data-act="close">Cancel</button></div></form>${!isNew?`<div class="sect">${docsSect('car',c.id,'Scan a service paper')}</div>`:''}`)}

/* ---------- VENDORS ---------- */
function vVendors(){const by={};S.vendors.forEach(v=>(by[v.trade]=by[v.trade]||[]).push(v));
  let h=`<div class="sect"><div class="spread"><h2>Vendors</h2><button class="btn sm pri" data-act="newvendor">Add</button></div><p class="sub">Your plumber, pest company, lawn service and others. Give them a regular visit plan and the visits show up in your Plan and calendar.</p></div>`;
  if(!S.vendors.length)return h+'<div class="empty">No vendors yet.</div>';
  return h+`<div class="cards">`+Object.keys(TRADES).filter(k=>by[k]).map(k=>by[k].map(v=>{const spent=S.log.filter(l=>l.vendorId===v.id).reduce((a,l)=>a+costOf(l),0);const last=S.log.filter(l=>l.vendorId===v.id).sort((a,b)=>a.date<b.date?1:-1)[0];const plan=S.custom.filter(c=>c.vendorId===v.id);
    return `<div class="card"><div class="spread"><h3>${esc(v.name)}</h3><button class="btn sm" data-act="vendor" data-id="${esc(v.id)}">Edit</button></div><p class="sub">${esc(TRADES[v.trade])}${last?' · last visit '+fmtD(last.date):''}${spent?' · '+money(spent)+' total':''}</p>
    <div class="row">${v.phone?`<a class="btn sm" href="tel:${esc(v.phone.replace(/[^\d+]/g,''))}">Call</a><a class="btn sm" href="sms:${esc(v.phone.replace(/[^\d+]/g,''))}">Text</a>`:''}${v.email?`<a class="btn sm" href="mailto:${esc(v.email)}">Email</a>`:''}<button class="btn sm" data-act="newappt" data-v="${esc(v.id)}">Book a visit</button></div>
    ${plan.length?`<p class="sub">Regular: ${plan.map(c=>esc(c.title)+' '+esc(L.everyTxt(c.every).toLowerCase())).join('; ')}</p>`:''}</div>`}).join('')).join('')+`</div>`}
function dVendor(v,isNew){const plan=S.custom.find(c=>c.vendorId===v.id);
  openDlg(`<h2>${isNew?'Add a vendor':esc(v.name)}</h2><form data-form="vendor" data-id="${esc(v.id||'')}" class="sect"><div class="grid">
  <label>Name<input name="name" required value="${esc(v.name||'')}"></label><label>Trade<select name="trade">${Object.entries(TRADES).map(([k,n])=>`<option value="${k}" ${v.trade===k?'selected':''}>${n}</option>`).join('')}</select></label>
  <label>Phone<input name="phone" type="tel" value="${esc(v.phone||'')}"></label><label>Email<input name="email" type="email" value="${esc(v.email||'')}"></label></div>
  <label>Notes<textarea name="notes" rows="2" placeholder="Contract number, gate code...">${esc(v.notes||'')}</textarea></label>
  <fieldset><legend>Regular visits (optional)</legend><div class="grid"><label>Visit name<input name="ptitle" value="${esc(plan?plan.title:'')}" placeholder="Quarterly pest service"></label>
  <label>Every<input name="pn" type="number" min="1" max="52" value="${plan?plan.every[0]:''}"></label><label>&nbsp;<select name="pu">${[['w','weeks'],['mo','months'],['y','years']].map(([k,n])=>`<option value="${k}" ${(plan?plan.every[1]:'mo')===k?'selected':''}>${n}</option>`).join('')}</select></label></div></fieldset>
  <div class="row"><button class="btn pri">Save</button>${!isNew?`<button class="btn bad" type="button" data-act="vdel" data-id="${esc(v.id)}">Delete</button>`:''}<button class="btn" type="button" data-act="close">Cancel</button></div></form>
  ${!isNew?`<h3>History</h3>${(()=>{const l=S.log.filter(x=>x.vendorId===v.id).sort((a,b)=>a.date<b.date?1:-1);return l.length?`<div class="list">${l.map(lRow).join('')}</div>`:'<div class="empty">No visits logged.</div>'})()}`:''}`)}

/* ---------- COSTS ---------- */
function vCosts(){const years=[...new Set([todayS().slice(0,4),...S.log.map(l=>l.date.slice(0,4))])].sort().reverse();
  const lg=S.log.filter(l=>l.date.startsWith(costYear)),tot=lg.reduce((a,l)=>a+costOf(l),0);
  const sumBy=f=>{const m={};lg.forEach(l=>{const k=f(l);m[k]=(m[k]||0)+costOf(l)});return Object.entries(m).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])};
  const area=l=>{if(l.targetType==='car')return 'Cars';const t=l.tasks[0]&&taskBy(l.tasks[0]);if(t)return t.area;if(l.targetType==='item'){const i=item(l.targetId);return i?((L.CATS[i.cat]||{}).group||'Other'):'Other'}if(l.fixId)return 'Repairs';return 'House, other'};
  const bars=(rows)=>{const mx=Math.max(1,...rows.map(r=>r[1]));return rows.length?`<div class="bars">${rows.map(([k,v])=>`<div class="br"><span class="bl">${esc(k)}</span><span class="bt"><i style="width:${Math.max(2,v/mx*100)}%"></i></span><b>${money(v)}</b></div>`).join('')}</div>`:'<div class="empty">Nothing spent.</div>'};
  const months=Array.from({length:12},(_,i)=>{const k=costYear+'-'+pad2(i+1);return [pd(k+'-01').toLocaleDateString('en-US',{month:'short'}),lg.filter(l=>l.date.startsWith(k)).reduce((a,l)=>a+costOf(l),0)]});
  const mx=Math.max(1,...months.map(m=>m[1]));
  return `<div class="spread" style="margin-bottom:20px"><div class="row">${years.map(y=>`<button class="chip ${y===costYear?'on':''}" data-act="cy" data-y="${y}" aria-pressed="${y===costYear}">${y}</button>`).join('')}</div><button class="btn sm" data-act="csv">Export CSV</button></div>
  <div class="kpis"><div><b>${money(tot)}</b><span>Spent in ${costYear}</span></div><div><b>${lg.filter(l=>costOf(l)>0).length}</b><span>Paid jobs</span></div><div><b>${money(sumBy(l=>l.targetType==='car'?'c':'h').filter(x=>x[0]==='h').reduce((a,x)=>a+x[1],0))}</b><span>House</span></div><div><b>${money(sumBy(l=>l.targetType==='car'?'c':'h').filter(x=>x[0]==='c').reduce((a,x)=>a+x[1],0))}</b><span>Cars</span></div></div>
  <div class="sect"><h2>By month</h2><div class="months">${months.map(([m,v])=>`<div class="mcol" title="${m}: ${money(v)}"><span class="mv">${v?money(Math.round(v)):''}</span><i style="height:${v?Math.max(3,v/mx*100):0}%"></i><span class="ml">${m}</span></div>`).join('')}</div></div>
  <div class="cols"><div class="sect"><h2>By area</h2>${bars(sumBy(area))}</div><div class="sect"><h2>By vendor</h2>${bars(sumBy(l=>vendorName(l.vendorId)||'Myself or not set'))}</div></div>
  <div class="sect"><h2>By house and car</h2>${bars(sumBy(l=>targetName(l.targetType==='car'?'car':'house',l.targetId)))}</div>`}
function csv(){const q=v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const rows=[['Date','What','For','Vendor','Parts','Labor','Total','Miles','Notes']].concat(S.log.slice().sort((a,b)=>a.date<b.date?-1:1).map(l=>[l.date,l.title,targetName(l.targetType,l.targetId),vendorName(l.vendorId),l.parts||'',l.labor||'',costOf(l)||'',l.miles||'',l.notes]));
  dl('house-care-costs-'+todayS()+'.csv',rows.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv')}
function dl(name,text,type){try{const u=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}catch(e){toast('Could not save the file')}}

/* ---------- SETTINGS ---------- */
function feedInfo(){try{return JSON.parse(localStorage.getItem(FEEDK)||'null')}catch(e){return null}}
function vSettings(){const k=gKey(),f=k?'':foundKey(),fi=feedInfo(),st=S.settings;
  const url=fi&&fi.owner&&fi.gist?IC.feedURL(fi.owner,fi.gist):'';
  return `<div class="cols"><div>
  <div class="sect"><h2>Reminders</h2><p class="sub">House Care puts each task on its due day in a "House Care" calendar on your iPhone, with an alert, plus a weekly summary.</p>
  <form class="grid" data-form="rem"><label>Alert time on the due day<input name="at" type="time" value="${st.remindAt}"></label><label>Weekly summary<select name="dd">${[-1,0,1,2,3,4,5,6].map(d=>`<option value="${d}" ${st.digestDay===d?'selected':''}>${d<0?'Off':['Sundays','Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays'][d]}</option>`).join('')}</select></label><label>at<input name="dt" type="time" value="${st.digestAt}"></label><button class="btn">Save</button></form>
  <h3>Calendar that updates itself</h3>${url?`<p class="sub">On. The calendar is refreshed every time you change something here.${fi.at?' Last sent '+new Date(fi.at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'.':''}${fi.err?' <span class="warnt">Last try failed: '+esc(fi.err)+'</span>':''}</p><div class="row"><a class="btn pri" href="${esc(IC.webcal(url))}">Subscribe in Calendar</a><button class="btn" data-act="feednow">Send now</button><button class="btn bad" data-act="feedoff">Turn off</button></div><p class="sub">After subscribing, open the calendar's settings in the Calendar app and turn <b>Remove Alerts</b> off so the alerts ring.</p>`
  :`<p class="sub">Uses a private GitHub gist with your own token, like Kids Planner's calendar. Make a token with only the <b>gist</b> permission: <a href="https://github.com/settings/tokens/new?scopes=gist&description=House%20Care%20calendar" target="_blank" rel="noopener">open GitHub</a>. Tasks and dates go in the calendar file; anyone with its link can read it, so keep it to yourself.</p><form class="row" data-form="feed"><input name="t" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste the GitHub token" aria-label="GitHub token" style="flex:1;min-width:200px"><button class="btn pri">Turn on</button></form>`}
  <p class="sub">Or, without GitHub: <button class="linkbtn" data-act="ics90">add the next 90 days to Calendar once</button>.</p></div>
  <div class="sect" id="gkey"><h2>Gemini reading</h2><p class="sub">Label photos, receipts and inspection reports are read by Google Gemini with your own free key. Only that photo or document goes to Google. Get a key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, or reuse the one from your other apps.</p>
  ${k?`<p class="sub">A key ending in ${esc(k.slice(-4))} is saved on this phone. <button class="linkbtn" data-act="keytest">Test it</button> · <button class="linkbtn" data-act="keydel">Remove</button></p>`:''}
  ${f?`<div class="note">Found a Gemini key from another of your apps on this phone (ending in ${esc(f.slice(-4))}). <button class="btn sm pri" data-act="keyuse">Use it</button></div>`:''}
  <form class="row" data-form="gkey"><input name="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Gemini API key" placeholder="${k?'Paste a new key to replace it':'Paste your Gemini API key'}" style="flex:1;min-width:200px"><button class="btn${k?'':' pri'}">Save key</button></form></div>
  </div><div>
  <div class="sect"><h2>Your home</h2><div class="row"><button class="btn" data-act="editprofile">Edit home details</button></div></div>
  ${shareSect()}
  <div class="sect"><h2>Backup</h2><p class="sub">Save a backup file now and then (to Files or iCloud Drive). It holds your data, photos and documents, so it can be large.</p><p class="sub">Last backup: <b>${D.test(bakInfo().at||'')?fmtD(bakInfo().at):'none recorded on this phone'}</b>. Home reminds you once a month.</p><div class="row"><button class="btn" data-act="backup">Save backup file</button><label class="btn" style="flex-direction:row">Restore from file<input type="file" id="restore" accept=".json,application/json" hidden></label></div></div>
  <div class="sect"><h2>Add to your iPhone</h2><p class="sub">In Safari, tap Share, then Add to Home Screen. House Care then opens like an app and works offline.</p></div>
  <div class="sect"><h2>Start over</h2><button class="btn bad" data-act="wipe">Erase everything on this phone</button></div></div></div>`}

/* ---------- calendar feed ---------- */
let feedTimer=null;
// Coming back to the app refreshes a calendar that was last sent over 6 hours ago.
function feedStale(){if(VW)return;const fi=feedInfo();if(fi&&fi.gist&&Date.now()-(fi.at||0)>216e5)feedSoon()}
function feedSoon(){if(VW)return;const fi=feedInfo();if(!fi||!fi.gist)return;clearTimeout(feedTimer);feedTimer=setTimeout(pushFeedNow,4000)}
function feedText(){return IC.feed({tasks:P(),appts:S.appts,today:todayS(),remindAt:S.settings.remindAt,digestDay:S.settings.digestDay,digestAt:S.settings.digestAt,nameOf:a=>vendorName(a.vendorId),notes:feedNotes()})}
async function pushFeedNow(){const fi=feedInfo()||{};let tok='';try{tok=localStorage.getItem(TOKK)||''}catch(e){}if(!tok)return;
  try{const r=await IC.pushFeed(fetch.bind(window),tok,fi.gist||'',feedText());const n={gist:r.gist||fi.gist,owner:r.owner||fi.owner,at:Date.now()};localStorage.setItem(FEEDK,JSON.stringify(n));if(tab==='settings')render();return true}
  catch(e){fi.err=e.message;try{localStorage.setItem(FEEDK,JSON.stringify(fi))}catch(x){}if(tab==='settings')render();toast(e.message);return false}}

/* ---------- sharing, view only (v10) ---------- */
const SHK='housecare-share',VK='housecare-view',VIEWONLY='You can look, but only the owner can change this home.';
// Only these buttons work in view only. Anything new is refused until it is listed here.
const VIEWOK=new Set(['close','task','pf','cy','csv','digest','share','ics1','ics2','ics90','entry','doc','item','fix','appt','car','vendor','recalls','wk','wkswap','wkshare','vrefresh','vleave','shcopy','join']);
function shInfo(){try{const o=JSON.parse(localStorage.getItem(SHK)||'null');return o&&o.gist&&o.key?o:null}catch(e){return null}}
const shSet=o=>{try{localStorage.setItem(SHK,JSON.stringify(o))}catch(e){}};
const when=t=>t?new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
async function copyTxt(t){try{await navigator.clipboard.writeText(t);toast('Invite copied')}catch(e){prompt('Copy the invite:',t)}}
let shTimer=null,shBusy=false;
// Every change marks the shared copy as behind. It is sent a few seconds later, or the next time the app is open and online.
function shareSoon(){const i=shInfo();if(!i)return;if(!i.pend)shSet(Object.assign(i,{pend:true}));clearTimeout(shTimer);shTimer=setTimeout(sharePush,5000)}
async function sharePush(){const i=shInfo();let tok='';try{tok=localStorage.getItem(TOKK)||''}catch(e){}if(!i||VW)return false;if(!tok){shSet(Object.assign(i,{err:'The GitHub token is missing. Stop sharing, then turn it on again.'}));return false}
  if(shBusy){shareSoon();return false}shBusy=true;const rev=S.rev,at=new Date().toISOString();let ok=false;
  try{await SH.push(fetch.bind(window),tok,i.gist,i.key,S,at);const n=shInfo();if(n&&n.gist===i.gist)shSet(Object.assign(n,{at,err:'',pend:S.rev!==rev}));ok=true}
  catch(e){const n=shInfo();if(n)shSet(Object.assign(n,{err:e.message}))}
  finally{shBusy=false}
  if(tab==='settings'&&!dlg.open)refresh();return ok}
async function shareOn(tok){if(shBusy)return;shBusy=true;toast('Turning on sharing...');
  try{const key=SH.newKey(),at=new Date().toISOString(),gist=await SH.push(fetch.bind(window),tok,'',key,S,at);localStorage.setItem(TOKK,tok);shSet({gist,key,at,err:'',pend:false})}
  catch(e){return toast(e.message)}finally{shBusy=false}
  render();shareInvite()}
async function shareStop(){const i=shInfo();if(!i)return true;let tok='';try{tok=localStorage.getItem(TOKK)||''}catch(e){}clearTimeout(shTimer);
  try{await SH.remove(fetch.bind(window),tok,i.gist)}catch(e){toast(e.message);return false}
  try{localStorage.removeItem(SHK);if(!feedInfo())localStorage.removeItem(TOKK)}catch(e){}return true}
async function shareOff(){if(!confirm('Stop sharing? The shared copy is deleted from GitHub, and the other phone can no longer open this home. The old invite stops working.'))return;if(await shareStop()){render();toast('Sharing is off')}}
function shareInvite(){const i=shInfo();if(!i)return;const u=SH.invite(location.href,i.gist,i.key);
  openDlg(`<h2>Invite someone to view</h2><p>Send this to one person you trust. Anyone who has it can see this home, costs and vendor phone numbers included, but can't change anything.</p><textarea rows="4" readonly aria-label="Invite link">${esc(u)}</textarea>
  <div class="row">${navigator.share?`<button class="btn pri" data-act="share" data-t="${esc('See our home in House Care: '+u)}">Send it</button>`:''}<button class="btn ${navigator.share?'':'pri'}" data-act="shcopy">Copy it</button></div>
  <h3>On their iPhone</h3><ol><li>Open the link in Safari to see the home.</li><li>To keep it as an app, tap Share, then Add to Home Screen.</li><li>Open House Care from the Home Screen, tap <b>Paste the invite</b>, and paste the same link once.</li></ol><div class="row end"><button class="btn" data-act="close">Done</button></div>`)}
function shareSect(){const i=shInfo();let tok='';try{tok=localStorage.getItem(TOKK)||''}catch(e){}
  if(i)return `<div class="sect"><h2>Share this home</h2><p class="sub">On, view only. ${i.at?'Last sent '+when(i.at)+'. ':''}${i.pend?'Newer changes go out when the app is open and online. ':''}Photos and scanned pages stay on this phone.${i.err?` <span class="warnt">Last try failed: ${esc(i.err)}</span>`:''}</p><div class="row"><button class="btn pri" data-act="shinvite">Send the invite</button><button class="btn" data-act="shnow">Send changes now</button><button class="btn bad" data-act="shoff">Stop sharing</button></div></div>`;
  return `<div class="sect"><h2>Share this home</h2><p class="sub">Let someone else see the plan, repairs, appointments, history and costs on their own phone. They can look but not change anything. Your data is encrypted on this phone and kept in a private file on your GitHub; only your invite opens it. Photos and scanned pages stay here.</p>
  ${tok?'<div class="row"><button class="btn pri" data-act="shon">Turn on sharing</button></div>':`<p class="sub">It needs a GitHub token with only the <b>gist</b> permission: <a href="https://github.com/settings/tokens/new?scopes=gist&description=House%20Care" target="_blank" rel="noopener">open GitHub</a>.</p><form class="row" data-form="shtok"><input name="t" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste the GitHub token" aria-label="GitHub token for sharing" style="flex:1;min-width:200px"><button class="btn pri">Turn on sharing</button></form>`}
  <p class="sub">Did someone share a home with you? <button class="linkbtn" data-act="join">Paste the invite</button></p></div>`}

// The phone that looks. It keeps its last copy, so it opens offline too.
let vBusy=false,vTried=0;
const vStore=()=>{try{localStorage.setItem(VK,JSON.stringify(VW))}catch(e){}};
function loadView(){try{const o=JSON.parse(localStorage.getItem(VK)||'null');if(o&&o.gist&&o.key&&(o.data||o.ended)){VW=o;S=o.data?norm(o.data):BLANK();planCache=null}}catch(e){}}
function viewLeave(){VW=null;try{localStorage.removeItem(VK)}catch(e){}S=BLANK();planCache=null;lastRaw=null;loadLocal();if(dlg.open)closeDlg();setTab('home');toast('You left the shared home')}
function dJoin(code){openDlg(`<h2>View a shared home</h2><p>Paste the invite link you were sent. You can look at everything, but only the owner can change it.</p>${!VW&&(S.profile.setup||S.log.length)?'<p class="sub">The home already on this phone is kept. You get it back when you leave the shared one.</p>':''}<form data-form="join" class="sect"><label>Invite<textarea name="i" rows="4" required autocapitalize="off" spellcheck="false" placeholder="https://...#join=...">${esc(code)}</textarea></label><div class="row"><button class="btn pri">Open the home</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`)}
async function joinHome(text){const i=SH.readInvite(text);if(!i)return toast('That is not a whole invite. Copy the full link and try again.');const own=shInfo();if(own&&own.gist===i.gist)return toast('This is your own invite. Open it on the other phone.');
  toast('Opening...');let d;try{d=await SH.pull(fetch.bind(window),i.gist,i.key)}catch(e){return toast(e.message)}
  flushNow();VW={gist:i.gist,key:i.key,at:d.at||'',got:Date.now(),data:d.data,err:''};S=norm(d.data);planCache=null;setupDraft=null;editing=false;docReview=null;vStore();closeDlg();setTab('home');toast('You are viewing the shared home')}
async function viewPull(show){if(!VW||vBusy)return;vBusy=true;vTried=Date.now();const me=VW;
  try{const d=await SH.pull(fetch.bind(window),me.gist,me.key);if(VW!==me)return;const nw=d.at!==me.at;Object.assign(VW,{at:d.at||'',got:Date.now(),data:d.data,err:'',ended:false});S=norm(d.data);planCache=null;vStore();if(show)toast(nw?'Updated':'Already up to date')}
  catch(e){if(VW!==me)return;VW.err=e.message;if(e.gone){VW.ended=true;VW.data=null;S=BLANK();planCache=null;if(dlg.open)closeDlg()}vStore();if(show)toast(e.message)}
  finally{vBusy=false}
  refresh()}
// Coming back to the app: the owner's phone sends what is waiting, the other one looks for changes, at most every 2 minutes.
function shareTick(){if(!navigator.onLine)return;if(VW){if(Date.now()-vTried>12e4)viewPull(false);return}const i=shInfo();if(i&&i.pend)shareSoon()}
function viewBar(){if(!VW)return '';if(VW.ended)return `<div class="sect"><div class="note warn">Sharing was turned off for this home, so it was removed from this phone.</div><div class="row"><button class="btn pri" data-act="join">Paste a new invite</button><button class="btn" data-act="vleave">Leave</button></div></div>`;
  return `<p class="sub vbar"><b>Shared with you, view only.</b> Updated ${when(VW.at)}. <button class="linkbtn" data-act="vrefresh">Check now</button>${VW.err?` <span class="warnt">${esc(VW.err)}</span>`:''}</p>`}
function vShared(){const app=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  return `<div class="sect"><h2>Shared home</h2><p class="sub">You are looking at a home someone shared with you. Changes on their phone show up here when you open the app. Photos and scanned pages stay on their phone.</p><div class="row"><button class="btn pri" data-act="vrefresh">Check for changes</button><button class="btn bad" data-act="vleave">Leave this home</button></div></div>
  ${app?'':'<div class="sect"><h2>Keep it as an app</h2><ol><li>Copy the invite: <button class="btn sm" data-act="shcopy">Copy it</button></li><li>In Safari, tap Share, then Add to Home Screen.</li><li>Open House Care from the Home Screen, tap <b>Paste the invite</b>, and paste it once.</li></ol></div>'}
  <div class="sect"><h2>Calendar</h2><p class="sub">Put the next 90 days of this home in your calendar. This is a one-time copy and does not update.</p><div class="row"><button class="btn" data-act="ics90">Add the next 90 days</button></div></div>`}
// View only: take away everything that would change something. The click and submit handlers refuse those too.
function lockView(root){if(!VW)return;root.querySelectorAll('[data-act=scan]+.sub').forEach(x=>x.remove());
  root.querySelectorAll('button[data-act],label [data-act]').forEach(b=>{if(!VIEWOK.has(b.dataset.act)&&b.tagName==='BUTTON')b.remove()});
  root.querySelectorAll('input[data-wk]').forEach(i=>i.remove());root.querySelectorAll('form[data-form]:not([data-form=join]) [data-act=close]').forEach(b=>{b.textContent='Close'});
  root.querySelectorAll('.tasks').forEach(f=>{if(!f.querySelector(':checked'))return f.remove();f.querySelectorAll('.ck').forEach(l=>{if(!l.querySelector(':checked'))l.remove()})});
  root.querySelectorAll('input[type=file]').forEach(i=>(i.closest('label')||i).remove());root.querySelectorAll('form[data-form]').forEach(f=>{const k=f.dataset.form;if(k==='join')return;if(['tset','miles','say'].includes(k))return f.remove();
    f.querySelectorAll('input,select,textarea').forEach(x=>{x.disabled=true;x.placeholder=''});f.querySelectorAll('button:not([type=button])').forEach(x=>x.remove())});
  root.querySelectorAll('.row').forEach(r=>{if(!r.children.length&&!r.textContent.trim())r.remove()})}
function hashJoin(){const m=/^#join=/.test(location.hash)&&location.hash;if(!m)return;try{history.replaceState(null,'',location.pathname+location.search+'#home')}catch(e){}if(SH.readInvite(m))dJoin(location.origin+location.pathname+m);else toast('That invite link is not complete. Ask for it again.')}
addEventListener('hashchange',hashJoin);

/* ---------- voice ---------- */
const voiceOK=()=>!!(window.SpeechRecognition||window.webkitSpeechRecognition);
let rec=null;
function dVoice(){openDlg(`<h2>Say it or type it</h2><p class="sub">Like "pest guy came today, 120 dollars", "the kitchen faucet is leaking", or "plumber coming Friday at 10".</p>
  <form data-form="say" class="sect"><textarea name="t" id="saytxt" rows="3" placeholder="What happened?"></textarea><div class="row">${voiceOK()?'<button class="btn" type="button" data-act="listen" id="listenbtn">🎤 Talk</button>':''}<button class="btn pri">Next</button><button class="btn" type="button" data-act="close">Cancel</button></div><div class="vstat" id="vstat" role="status"></div></form>`);
  if(voiceOK())setTimeout(listen,150)}
function listen(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return;try{if(rec){rec.stop();rec=null;return}rec=new SR();rec.lang='en-US';rec.interimResults=true;rec.continuous=false;
  const box=$('saytxt'),st=$('vstat'),b=$('listenbtn');const base=box?box.value:'';if(st)st.textContent='Listening...';if(b)b.textContent='Stop';
  rec.onresult=e=>{let t='';for(let i=0;i<e.results.length;i++)t+=e.results[i][0].transcript;if(box)box.value=(base?base+' ':'')+t};
  rec.onerror=e=>{if(st)st.textContent=e.error==='not-allowed'?'The microphone is blocked. Allow it in Settings, Safari, Microphone, or type instead.':'Could not hear that. Try again or type it.'};
  rec.onend=()=>{rec=null;if(b)b.textContent='🎤 Talk';if(st&&/Listening/.test(st.textContent))st.textContent=box&&box.value?'Got it. Tap Next to check it.':''};rec.start()}catch(e){rec=null}}
function fromVoice(text){setTimeout(()=>{if(dlg.open)dlgTouched=true},0);const r=V.parse(text,{today:todayS(),vendors:S.vendors,items:S.items.filter(i=>!i.retired),cars:S.cars});
  if(r.kind==='fix')return dFix({title:r.title,priority:r.priority==='urgent'?'urgent':'soon',status:'open',targetType:r.targetType,targetId:r.targetId,vendorId:r.vendorId,notes:''},true);
  if(r.kind==='appt')return dAppt({title:r.title,date:r.date,time:r.time,vendorId:r.vendorId},true);
  // A log: tick tasks it likely covers (same target, words in common, or a vendor plan).
  const ts=P().filter(t=>t.target===r.targetType&&(t.targetId||'')===(r.targetId||''));
  const plan=ts.filter(t=>{const v=S.custom.find(c=>'c:'+c.id===t.key);return v&&v.vendorId&&v.vendorId===r.vendorId}).map(t=>t.key);
  const pick=plan.length?plan:guessTasks(r.title,r.targetType,r.targetId);
  dEntry({title:r.title,date:r.date>todayS()?todayS():r.date,targetType:r.targetType,targetId:r.targetId,tasks:pick,vendorId:r.vendorId,cost:r.cost||'',miles:r.miles||''},true)}

/* ---------- version check ---------- */
let updBusy=false;
async function checkUpdate(){if(updBusy||!navigator.onLine)return;updBusy=true;
  try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const v=(await r.json()).v;if(!v||v===APP_VERSION)return;
    let last=0;try{last=+sessionStorage.getItem('housecare-reloaded')||0}catch(e){}
    if(Date.now()-last<60e3||dlg.open||mainTouched||(document.activeElement&&document.activeElement.matches('input,textarea,select'))){showUpd();return}
    try{sessionStorage.setItem('housecare-reloaded',String(Date.now()))}catch(e){}flushNow();location.reload()}catch(e){}finally{updBusy=false}}
function showUpd(){if($('updbar'))return;const b=document.createElement('button');b.id='updbar';b.className='updbar';b.textContent='A new version of House Care is ready. Tap to update.';b.onclick=()=>{flushNow();location.reload()};document.body.appendChild(b)}

/* ---------- events ---------- */
function newVendorThen(sel){const name=prompt('Vendor name');if(!name||!name.trim()){sel.value='';return}const v={id:uid(),name:name.trim().slice(0,60),trade:'other',phone:'',email:'',notes:''};S.vendors.push(v);save();sel.insertAdjacentHTML('afterbegin','');sel.innerHTML=vendorOpts(v.id);toast('Vendor added. Add their phone on the Vendors tab.')}
document.addEventListener('change',async ev=>{const el=ev.target;
  if(el.matches('select[name=vendor]')&&el.value==='__new')return newVendorThen(el);
  if(el.dataset.act==='etarget'){const f=el.form;const d=readEntry(f);d.id=f.dataset.id;d.apptId=f.apptId.value;const was=S.log.find(l=>l.id===d.id);d.tasks=was&&was.targetType===d.targetType&&was.targetId===d.targetId?was.tasks:[];return dEntry(Object.assign({},was||{},d),!was,true)}
  if(el.id==='scancam'||el.id==='scanfile'){const fs=[...el.files];el.value='';if(fs.length)await scanAdd(fs);return}
  if(el.dataset.act==='sctarget'&&scan&&scan.rv){rvRead(el.form);scan.rv.target=el.value;scan.rv.tasks=null;scan.rv.acts=null;return renderScan()}
  if(el.dataset.act==='hq'){histPick(el.dataset.k,el.value);const row=el.closest('.hrow');if(row&&el.value)row.classList.add('donehq');return}
  if(el.dataset.wk){if(wk)el.checked?wk.ticked.add(el.dataset.wk):wk.ticked.delete(el.dataset.wk);return}
  if(el.id==='hphoto'&&el.files[0]){try{const b=await AI.shrink(el.files[0],1400,.8);const id=await putPhoto(b);if(S.profile.photo)delPhoto(S.profile.photo);S.profile.photo=id;save();render()}catch(e){toast(e.message)}return}
  if(el.id==='rcpt'&&el.files[0]){const st=$('rcptst');try{const b=await AI.shrink(el.files[0],1600,.8);draftPhoto=await putPhoto(b);if(st)st.textContent='Receipt photo added';
      if(gKey()&&st){st.textContent='Reading the receipt...';try{const txt=await AI.ask(AI.docBody({b64:await AI.toB64(b),mime:'image/jpeg'},{today:todayS(),zip:S.profile.zip,tag:'receipt'}),gKey(),localStorage);const r=AI.toDoc(txt,{today:todayS()});const h=r.history[0];const f=document.querySelector('form[data-form=entry]');
        if(h&&f){if(!f.title.value)f.title.value=h.title;if(h.cost&&!f.cost.value)f.cost.value=h.cost;if(h.date)f.date.value=h.date;if(h.vendor){let v=S.vendors.find(y=>y.name.toLowerCase()===h.vendor.toLowerCase());if(!v){v={id:uid(),name:h.vendor,trade:'other',phone:h.phone||'',email:'',notes:''};S.vendors.push(v);save();f.vendor.innerHTML=vendorOpts(v.id)}else f.vendor.value=v.id}st.textContent='Filled in from the receipt. Check it.'}else st.textContent='Receipt saved. Gemini could not read a total.'}catch(e){st.textContent='Receipt saved. '+e.message}}}catch(e){toast(e.message)}return}
  if(el.id==='labelfile'&&el.files[0]){const st=$('labelst');if(st)st.textContent='Reading the label...';try{const b=await AI.shrink(el.files[0],1600,.85);const pid=await putPhoto(b);const f=document.querySelector('form[data-form=item]');if(f)f.photo.value=pid;
      const txt=await AI.ask(AI.labelBody(await AI.toB64(b),'image/jpeg',{hint:f&&f.name.value}),gKey(),localStorage);const r=AI.toLabel(txt);
      if(f){if(r.cat!=='other'||!f.cat.value)f.cat.value=r.cat;['brand','model','serial','size'].forEach(k=>{if(r[k])f[k].value=r[k]});if(r.installed&&!f.installed.value)f.installed.value=r.installed;if(r.name&&!f.name.value)f.name.value=r.name;if(r.notes)f.notes.value=[f.notes.value,r.notes].filter(Boolean).join('\n')}
      if(st)st.textContent=r.brand||r.model?'Filled in from the label. Check it, then Save.':'Could not read much. Try a closer, sharper photo.'}catch(e){if(st)st.textContent=e.message}return}
  if(el.id==='restore'&&el.files[0]){try{const o=JSON.parse(await el.files[0].text());const d=o&&o.data;if(!o||o.app!=='house-care'||!d||typeof d!=='object'||Array.isArray(d)||!d.profile||typeof d.profile!=='object'||!['items','cars','log'].every(k=>d[k]==null||Array.isArray(d[k])))throw new Error('x');
    const nn=norm(d);if(!nn.profile.setup&&!nn.items.length&&!nn.log.length)throw new Error('x');
    if(!confirm('Replace everything on this phone with this backup'+(/^\d{4}-\d{2}-\d{2}/.test(o.at||'')?' from '+o.at.slice(0,10):'')+'? It has '+nn.items.length+' items, '+nn.cars.length+' cars and '+nn.log.length+' log entries.')){el.value='';return}const keep=S;try{const nf=await restoreFiles(o.files);S=norm(o.data);if(/^\d{4}-\d{2}-\d{2}/.test(o.at||''))setBak({at:o.at.slice(0,10),later:''});render();save();toast('Backup restored'+(nf?' with '+nf+(nf===1?' photo or document':' photos and documents'):''))}catch(e){S=keep;render();toast('That backup could not be used')}}catch(e){toast('That is not a House Care backup file')}el.value='';return}
});
function prepReview(r,src,photo){const have=new Set(S.items.filter(i=>!i.retired).map(i=>i.cat));r.items.forEach(x=>x.dup=x.cat!=='other'&&have.has(x.cat));const lk=new Set(S.log.map(l=>l.date+'|'+l.title.toLowerCase()));r.history=r.history.filter(h=>!lk.has(h.date+'|'+h.title.toLowerCase()));r.source=src;r.photo=photo;docReview=r}
function readFix(fd){const [tt,ti]=String(fd.get('target')||'house:').split(':');return {title:String(fd.get('title')).trim(),priority:String(fd.get('priority')),status:String(fd.get('status')),targetType:tt,targetId:ti||'',location:String(fd.get('location')||'').trim(),vendorId:String(fd.get('vendor')||'').replace('__new',''),notes:String(fd.get('notes')||'').trim()}}
// Leaving an open repair for its quotes, a scan or the log form keeps what was typed in it.
function keepFix(){const f=dlg.open&&dlgTouched&&dlgb.querySelector('form[data-form=fix]'),ex=f&&S.fixes.find(x=>x.id===f.dataset.id);if(!ex)return;const d=readFix(new FormData(f));if(!d.title)delete d.title;if(d.status==='done'&&ex.status!=='done')d.done=todayS();Object.assign(ex,d);dlgTouched=false;S=norm(S);save()}
// One save at a time: a second tap while the first is still saving does nothing.
const saving=new WeakSet();
document.addEventListener('submit',async ev=>{const f=ev.target;if(!f.dataset.form)return;ev.preventDefault();if(saving.has(f))return;saving.add(f);const was=dlgTouched;dlgTouched=false;
  try{await onSubmit(ev)}finally{saving.delete(f);if(f.isConnected&&dlg.contains(f))dlgTouched=was}});
async function onSubmit(ev){const f=ev.target,k=f.dataset.form;if(VW&&k!=='join')return toast(VIEWONLY);const fd=new FormData(f),t=todayS();
  if(k==='setup'){readSetup(f);if(setupStep<SQ.length-1){setupStep++;render();scrollTo(0,0)}else finishSetup();return}
  if(k==='entry'){const d=readEntry(f);if(!d.title)return toast('Say what was done');if(['parts','labor','cost','miles'].some(n=>f[n]&&String(f[n].value).trim()&&!/^\$?\s*[\d,]*\.?\d+$/.test(String(f[n].value).trim())))return toast('Amounts and miles need to be numbers');const ex=S.log.find(l=>l.id===f.dataset.id);
    // With no reading typed, a guess is kept apart: it spaces the next visit but is never shown as the odometer.
    d.milesEst=d.targetType==='car'&&!d.miles?L.milesOn(car(d.targetId)||{},d.date):0;
    if(ex){const op=ex.photo;Object.assign(ex,d);if(draftPhoto){ex.photo=draftPhoto;dropPhoto(op)}}else S.log.push(Object.assign({id:uid(),photo:draftPhoto||''},d));draftPhoto=null;
    if(d.targetType==='car'&&d.miles){const c=car(d.targetId);if(c&&d.date>=(c.milesAt||'')&&d.miles>=c.miles){c.miles=d.miles;c.milesAt=d.date}}
    d.tasks.forEach(k=>{const c=S.tasks[k];if(c){delete c.snooze;delete c.firstDue;delete c.skipTo;delete c.skipAt}});
    if(d.fixId){const fx=S.fixes.find(x=>x.id===d.fixId);if(fx){fx.status='done';fx.done=d.date}}
    const apid=String(new FormData(f).get('apptId')||'');if(apid){const ap=S.appts.find(x=>x.id===apid);if(ap)ap.done=true}
    S=norm(S);save();closeDlg();render();return toast(d.tasks.length?'Logged. The plan moved '+(d.tasks.length===1?'that task':'those '+d.tasks.length+' tasks')+' ahead.':'Logged')}
  if(k==='scansave'){if(!scan||!scan.rv)return;try{await scanSave(f)}catch(e){console.error(e);toast('Could not save: '+e.message)}return}
  if(k==='quotescan'){if(!scan||!scan.rv)return;if(badTotal(f))return toast('The total needs to be a number');try{await quoteScanSave(f)}catch(e){console.error(e);toast('Could not save: '+e.message)}return}
  if(k==='quote'){if(badTotal(f))return toast('The total needs to be a number');const d=readQuote(f),ex=S.quotes.find(x=>x.id===f.dataset.id),fid=f.dataset.fix;if(ex)Object.assign(ex,d);else S.quotes.push(Object.assign({id:uid(),fixId:fid,docId:'',chosen:false},d));S=norm(S);save();render();dFix(S.fixes.find(x=>x.id===fid),false);return toast('Quote saved')}
  if(k==='docedit'){const d=S.docs.find(x=>x.id===f.dataset.id);if(!d)return;const [tt,ti]=String(fd.get('target')||'house:').split(':');d.title=String(fd.get('title')||'').trim()||d.title;d.date=String(fd.get('date')||'');d.kind=String(fd.get('kind')||'other');d.targetType=tt||'house';d.targetId=ti||'';S=norm(S);save();closeDlg();render();return toast('Saved')}
  if(k==='tset'){const kk=f.dataset.k,c=chg(kk),n=+fd.get('n'),u=String(fd.get('u'));const tt=taskBy(kk);
    if(n>0&&tt&&(n!==tt.every[0]||u!==tt.every[1]))c.every=[n,u];if(fd.has('mi')){const m=num(fd.get('mi'));if(!tt||m!==tt.mi)c.mi=m}
    const ld=String(fd.get('last')||'');if(ld)c.lastDone=ld;else delete c.lastDone;const nt=String(fd.get('note')||'').trim();if(nt)c.note=nt;else delete c.note;
    const cu=S.custom.find(x=>'c:'+x.id===kk);if(cu&&c.every){cu.every=c.every;if(L.stepDue('2026-01-01',c.every)<'2026-12-01')cu.on=null;delete c.every}
    save();toast('Saved');return dTask(kk)}
  if(k==='fix'){const d=readFix(fd);
    let ex=S.fixes.find(x=>x.id===f.dataset.id);if(ex){if(d.status==='done'&&ex.status!=='done')d.done=t;Object.assign(ex,d)}else{ex=Object.assign({id:uid(),created:t,done:d.status==='done'?t:''},d);S.fixes.push(ex)}
    S=norm(S);save();closeDlg();render();return toast('Saved')}
  if(k==='appt'){const d={title:String(fd.get('title')).trim(),date:String(fd.get('date')),time:String(fd.get('time')||''),vendorId:String(fd.get('vendor')||'').replace('__new',''),notes:String(fd.get('notes')||'').trim()};if(!D.test(d.date))return toast('Pick a date');
    const ex=S.appts.find(x=>x.id===f.dataset.id);if(ex)Object.assign(ex,d);else S.appts.push(Object.assign({id:uid(),done:false},d));S=norm(S);save();closeDlg();render();return toast('Saved'+(feedInfo()?'. It will show in your calendar.':''))}
  if(k==='item'){const d=readItem(f);let ex=S.items.find(x=>x.id===f.dataset.id);if(ex){const op=ex.photo;Object.assign(ex,d);if(op!==ex.photo)dropPhoto(op)}else{ex=Object.assign({id:uid(),retired:''},d);S.items.push(ex)}S=norm(S);save();render();toast('Saved');return dItem(S.items.find(x=>x.id===ex.id),false)}
  if(k==='car'){const d={name:String(fd.get('name')||'').trim(),make:String(fd.get('make')||'').trim(),model:String(fd.get('model')||'').trim(),year:String(fd.get('year')||'').trim(),fuel:String(fd.get('fuel')),perMonth:Math.round(num(fd.get('per'))),inspDue:fd.get('insp')?fd.get('insp')+'-01':'',regDue:fd.get('reg')?fd.get('reg')+'-01':'',winterTires:!!fd.get('wt'),notes:String(fd.get('notes')||'').trim()};const m=Math.round(num(fd.get('miles')));
    let ex=car(f.dataset.id);if(ex){if(m&&m!==ex.miles){ex.miles=m;ex.milesAt=t}Object.assign(ex,d)}else S.cars.push(Object.assign({id:uid(),miles:m,milesAt:m?t:''},d));S=norm(S);save();closeDlg();render();return toast('Saved')}
  if(k==='miles'){const c=car(f.dataset.id),m=Math.round(num(fd.get('m')));if(!c||!m)return toast('Type the odometer miles');if(c.miles&&m<c.miles&&!confirm('That is lower than the last reading ('+c.miles.toLocaleString()+'). Save it anyway?'))return;
    if(c.miles&&c.milesAt&&L.days(c.milesAt,t)>=20&&m>c.miles)c.perMonth=Math.round((m-c.miles)/(L.days(c.milesAt,t)/30.44));c.miles=m;c.milesAt=t;save();render();return toast('Miles saved'+(c.perMonth?'. About '+c.perMonth.toLocaleString()+' a month.':''))}
  if(k==='vendor'){const d={name:String(fd.get('name')).trim(),trade:String(fd.get('trade')),phone:String(fd.get('phone')||'').trim(),email:String(fd.get('email')||'').trim(),notes:String(fd.get('notes')||'').trim()};let ex=vendor(f.dataset.id);if(ex)Object.assign(ex,d);else{ex=Object.assign({id:uid()},d);S.vendors.push(ex)}
    const pt=String(fd.get('ptitle')||'').trim(),pn=+fd.get('pn');let cu=S.custom.find(c=>c.vendorId===ex.id);
    if(pt&&pn>0){if(!cu){cu={id:uid(),target:'house',area:TRADES[ex.trade],who:ex.name,vendorId:ex.id,how:'',mi:0,on:null};S.custom.push(cu)}cu.title=pt;cu.every=[pn,String(fd.get('pu'))];cu.who=ex.name}else if(cu&&!pt){S.custom=S.custom.filter(c=>c!==cu)}
    S=norm(S);save();closeDlg();render();return toast('Saved')}
  if(k==='custom'){const tg=String(fd.get('target')||'house:').split(':');const n=+fd.get('n');if(!String(fd.get('title')).trim()||!(n>0))return toast('Give it a name and how often');const bm=+fd.get('bm');
    S.custom.push({id:uid(),title:String(fd.get('title')).trim(),area:'Custom',target:tg[0]==='house'?'house':tg[1],every:[n,String(fd.get('u'))],on:bm&&L.stepDue('2026-01-01',[n,String(fd.get('u'))])>='2026-12-01'?[[bm,1]]:null,mi:Math.round(num(fd.get('mi'))),who:String(fd.get('who')||'DIY'),how:String(fd.get('how')||'').trim(),vendorId:''});S=norm(S);save();closeDlg();render();return toast('Task added')}
  if(k==='say'){const tx=String(fd.get('t')||'').trim();if(rec){try{rec.stop()}catch(e){}}if(!tx)return toast('Say or type something first');return fromVoice(tx)}
  if(k==='rem'){S.settings.remindAt=String(fd.get('at')||'08:00');S.settings.digestDay=+fd.get('dd');S.settings.digestAt=String(fd.get('dt')||'18:00');S=norm(S);save();render();return toast('Saved')}
  if(k==='join')return joinHome(String(fd.get('i')||''));
  if(k==='shtok'){const v=String(fd.get('t')||'').trim();if(!IC.looksLikeToken(v))return toast('That does not look like a GitHub token. It starts with ghp_ or github_pat_.');return shareOn(v)}
  if(k==='gkey'){const v=String(fd.get('k')||'').trim();if(!AI.looksLikeKey(v))return toast('That does not look like a Gemini key. It starts with AIza or AQ.');try{localStorage.setItem(KEYK,v)}catch(e){}render();return toast('Gemini key saved')}
  if(k==='feed'){const v=String(fd.get('t')||'').trim();if(!IC.looksLikeToken(v))return toast('That does not look like a GitHub token. It starts with ghp_ or github_pat_.');try{localStorage.setItem(TOKK,v);localStorage.setItem(FEEDK,JSON.stringify({}))}catch(e){}toast('Making your calendar...');if(await pushFeedNow())toast('Calendar ready. Tap Subscribe in Calendar.');else{try{localStorage.removeItem(FEEDK)}catch(e){}}render();return}
}
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-tab],[data-act]');if(!b)return;
  if(b.dataset.tab){if(dlg.open)closeDlg();return setTab(b.dataset.tab)}
  const a=b.dataset.act,id=b.dataset.id,k=b.dataset.k,t=todayS();
  if(['etarget','hq','sctarget'].includes(a))return;
  if(b.tagName==='A')return;
  ev.preventDefault();
  if(VW&&!VIEWOK.has(a))return toast(VIEWONLY);
  if(['qpick','qscan','qnew','quote','fixdone','doc'].includes(a))keepFix();
  switch(a){
  case 'close':return closeDlg();
  case 'task':return dTask(k);
  case 'hguide':return helpRun(b,'g');
  case 'hpros':return helpRun(b,'p');
  case 'hsave':return helpSave(b.dataset.i);
  case 'pf':planFilter=k;return render();
  case 'cy':costYear=b.dataset.y;return render();
  case 'csv':return csv();
  case 'history':return dHistory();
  case 'wk':wk={mins:+b.dataset.m,skip:wk&&dlg.open?wk.skip:[],ticked:wk&&dlg.open?wk.ticked:new Set()};return dWeekend();
  case 'wkswap':wk.skip.push(k);wk.ticked.delete(k);{const y=dlgb.scrollTop;dWeekend();dlgb.scrollTop=y}return;
  case 'wkdone':return wkDone();
  case 'wkshare':try{await navigator.share({text:WK.asText(wk.w)})}catch(e){}return;
  case 'wkbook':{const g=wk.w.pros.find(x=>x[0]===b.dataset.t);if(!g)return;const v=S.vendors.find(x=>x.trade===g[0]);return dAppt({title:(TRADES[g[0]]||'Pro')+' visit',vendorId:v?v.id:'',notes:'To do: '+g[1].map(x=>x.title+(x.target==='car'?' ('+x.targetName+')':'')).join('; ')},true)}
  case 'digest':{const txt=IC.digest(P(),S.appts,t,x=>vendorName(x.vendorId));return openDlg(`<h2>Week ahead</h2><pre class="digest">${esc(txt)}</pre><div class="row">${navigator.share?'<button class="btn pri" data-act="share" data-t="'+esc(txt)+'">Send it</button>':''}<button class="btn" data-act="close">Close</button></div>`)}
  case 'share':try{await navigator.share({text:b.dataset.t})}catch(e){}return;
  case 'done':{const tt=taskBy(k);if(!tt)return;const cu=S.custom.find(c=>'c:'+c.id===k);return dEntry({title:tt.title,date:t,targetType:tt.target,targetId:tt.targetId,tasks:[k],vendorId:cu?cu.vendorId:''},true)}
  case 'snooze':return openDlg(`<h2>Snooze</h2><p class="sub">${esc(taskBy(k).title)}</p><div class="row">${[[7,'1 week'],[14,'2 weeks'],[30,'1 month'],[90,'3 months']].map(([d,n])=>`<button class="btn" data-act="snz" data-k="${esc(k)}" data-d="${d}">${n}</button>`).join('')}</div><div class="row end"><button class="btn" data-act="task" data-k="${esc(k)}">Back</button></div>`);
  case 'snz':{const tt=taskBy(k);chg(k).snooze=L.addD(tt.due>t?tt.due:t,+b.dataset.d);if(tt.status==='new')chg(k).firstDue=chg(k).snooze;save();closeDlg();render();return toast('Snoozed to '+fmtD(chg(k).snooze))}
  case 'skip':{const tt=taskBy(k);if(!tt)return;const c=chg(k);c.skipTo=L.skipDate(tt,t);c.skipAt=t;delete c.snooze;save();closeDlg();render();return toast('Skipped. Next due '+fmtD(c.skipTo))}
  case 'toff':chg(k).off=true;save();closeDlg();render();return toast('Turned off. Find it at the bottom of the Plan.');
  case 'ton':delete chg(k).off;save();return dTask(k);
  case 'treset':{const c=chg(k);delete c.every;delete c.mi;save();return dTask(k)}
  case 'tdel':if(!confirm('Delete this task? Its history stays in the log.'))return;S.custom=S.custom.filter(c=>'c:'+c.id!==k);delete S.tasks[k];save();closeDlg();return render();
  case 'ics1':{const tt=taskBy(k);return dl('house-care-task.ics',IC.one(Object.assign({},tt,{due:tt.due<t?t:tt.due}),'task',S.settings.remindAt),'text/calendar')}
  case 'ics2':{const x=S.appts.find(y=>y.id===id);return dl('house-care-appointment.ics',IC.one(x,'appt',S.settings.remindAt,vendorName(x.vendorId)),'text/calendar')}
  case 'ics90':{const end=L.addD(t,90);const ts=P().filter(x=>x.status!=='off'&&x.status!=='new'&&x.due<=end);return dl('house-care-next-90-days.ics',IC.feed({tasks:ts,appts:S.appts,today:t,remindAt:S.settings.remindAt,digestDay:-1,nudge:false,nameOf:x=>vendorName(x.vendorId)}).replace('X-WR-CALNAME:House Care\r\n',''),'text/calendar')}
  case 'newentry':return dEntry({date:t},true);
  case 'entry':{const l=S.log.find(x=>x.id===id);return l&&dEntry(l,false)}
  case 'edel':{const l=S.log.find(x=>x.id===id);if(!l||!confirm('Delete this log entry?'))return;S.log=S.log.filter(x=>x!==l);dropPhoto(l.photo);save();closeDlg();return render()}
  case 'newfix':return dFix({priority:'soon',status:'open'},true);
  case 'fix':{const f=S.fixes.find(x=>x.id===id);return f&&dFix(f,false)}
  case 'join':return dJoin('');
  case 'shon':{let v='';try{v=localStorage.getItem(TOKK)||''}catch(e){}return shareOn(v)}
  case 'shinvite':return shareInvite();
  case 'shcopy':return copyTxt(VW?SH.invite(location.href,VW.gist,VW.key):SH.invite(location.href,shInfo().gist,shInfo().key));
  case 'shnow':toast('Sending...');if(await sharePush())toast('The shared copy is up to date');else toast((shInfo()||{}).err||'Could not send it');return;
  case 'shoff':return shareOff();
  case 'vrefresh':toast('Checking...');return viewPull(true);
  case 'vleave':if(!confirm('Stop viewing this shared home on this phone? You need the invite to open it again.'))return;return viewLeave();
  case 'recalls':return dRecalls();
  case 'rcgo':return recallRun(true);
  case 'rcoff':S.recalls.on=false;save();render();closeDlg();return toast('Recall checks are off');
  case 'rcdone':return recallSet(id,'done');
  case 'rcopen':return recallSet(id,'');
  case 'rcfix':return recallFix(id);
  case 'rcclear':S.recalls.list.forEach(r=>{if(r.id===id&&!r.fixId)r.st='done'});save();render();return dRecalls();
  case 'quote':{const q=S.quotes.find(x=>x.id===id);return q&&dQuote(q,false)}
  case 'qnew':return dQuote({fixId:id},true);
  case 'qpick':return quotePick(id);
  case 'qscan':{const f=S.fixes.find(x=>x.id===id);return f&&dScan({type:f.targetType,id:f.targetId,fixId:f.id})}
  case 'qdel':{const q=S.quotes.find(x=>x.id===id);if(!q||!confirm('Delete this quote? A scanned copy stays under Documents.'))return;S.quotes=S.quotes.filter(x=>x!==q);save();render();return dFix(S.fixes.find(x=>x.id===q.fixId),false)}
  case 'rvkind':if(scan&&scan.rv){if(!b.dataset.q)scan.rv.log=true;scan.rv.quote=!!b.dataset.q;renderScan()}return;
  case 'fixdone':{const f=S.fixes.find(x=>x.id===id);const cq=f&&quotesFor(f.id).find(q=>q.chosen);return dEntry({cost:cq?cq.total:'',title:'Fixed: '+f.title,date:t,targetType:f.targetType,targetId:f.targetId,vendorId:f.vendorId,fixId:f.id,tasks:[]},true)}
  case 'fixdel':if(!confirm('Delete this repair?'))return;S.fixes=S.fixes.filter(x=>x.id!==id);S.quotes=S.quotes.filter(q=>q.fixId!==id);save();closeDlg();return render();
  case 'newappt':return dAppt({vendorId:b.dataset.v||'',title:b.dataset.v?((S.custom.find(c=>c.vendorId===b.dataset.v)||{}).title||'Visit'):''},true);
  case 'appt':{const x=S.appts.find(y=>y.id===id);return x&&dAppt(x,false)}
  case 'appdone':{const x=S.appts.find(y=>y.id===id);const cu=S.custom.find(c=>c.vendorId&&c.vendorId===x.vendorId);return dEntry({title:x.title,date:x.date<=t?x.date:t,vendorId:x.vendorId,apptId:x.id,tasks:cu?['c:'+cu.id]:guessTasks(x.title,'house','')},true)}
  case 'appdel':if(!confirm('Delete this appointment?'))return;S.appts=S.appts.filter(y=>y.id!==id);save();closeDlg();return render();
  case 'newitem':return dItem({cat:'other'},true);
  case 'item':{const i=item(id);return i&&dItem(i,false)}
  case 'replace':{const i=item(id);if(!confirm('Mark this '+itemName(i)+' as replaced today and add the new one? Its history stays.'))return;i.retired=t;const n={id:uid(),cat:i.cat,name:i.name,brand:'',model:'',serial:'',installed:t,warranty:'',location:i.location,size:i.size,notes:'',manual:'',photo:'',retired:''};S.items.push(n);
    Object.keys(S.tasks).filter(x=>x.endsWith(':'+i.id)).forEach(x=>{const c=S.tasks[x];if(c.every||c.off||c.note){S.tasks[x.replace(':'+i.id,':'+n.id)]={every:c.every,off:c.off,note:c.note}}});save();render();toast('Add the new one\'s details');return dItem(n,false)}
  case 'idel':{const i=item(id);if(!confirm('Delete '+itemName(i)+'? Its log entries stay.'))return;S.docs.forEach(d=>{if(d.targetType==='item'&&d.targetId===id){d.targetType='house';d.targetId=''}});S.items=S.items.filter(x=>x.id!==id);dropPhoto(i.photo);save();closeDlg();return render()}
  case 'suggest':{const i=item(id);b.disabled=true;b.textContent='Asking Gemini...';try{const txt=await AI.ask(AI.suggestBody(i,{today:t,zip:S.profile.zip}),gKey(),localStorage);const s=AI.toSuggest(txt);if(!s.length){toast('No suggestions');return dItem(i,false)}
      openDlg(`<h2>Suggested for ${esc(itemName(i))}</h2><p class="sub">Tick the ones to add.</p>${s.map((x,j)=>`<label class="ck rv"><input type="checkbox" data-sg="${j}" checked> <span><b>${esc(x.title)}</b><br><span class="sub">${esc(L.everyTxt(x.every))} · ${esc(x.who)}${x.how?' · '+esc(x.how):''}</span></span></label>`).join('')}<div class="row"><button class="btn pri" data-act="sgadd" data-id="${esc(i.id)}">Add ticked</button><button class="btn" data-act="item" data-id="${esc(i.id)}">Back</button></div>`);sgList=s}catch(e){toast(e.message);dItem(i,false)}return}
  case 'sgadd':{(sgList||[]).forEach((x,j)=>{const c=document.querySelector(`input[data-sg="${j}"]`);if(c&&c.checked)S.custom.push({id:uid(),title:x.title,area:'Custom',target:id,every:x.every,on:x.on,mi:0,who:x.who,how:x.how,vendorId:''})});S=norm(S);save();render();return dItem(item(id),false)}
  case 'newtask':return openDlg(`<h2>Add your own task</h2><form data-form="custom" class="sect"><label>Task<input name="title" required placeholder="Clean window wells"></label><label>For<select name="target">${targetOpts(b.dataset.target?('item:'+b.dataset.target):'house:')}</select></label>
    <div class="row"><label style="flex:1">Every<input name="n" type="number" min="1" max="120" value="12"></label><label style="flex:1">&nbsp;<select name="u"><option value="w">weeks</option><option value="mo" selected>months</option><option value="y">years</option></select></label><label style="flex:1">or miles<input name="mi" inputmode="numeric" placeholder="cars only"></label></div>
    <label>Best month (optional)<select name="bm"><option value="0">Any time</option>${Array.from({length:12},(_,i)=>`<option value="${i+1}">${pd('2026-'+pad2(i+1)+'-01').toLocaleDateString('en-US',{month:'long'})}</option>`).join('')}</select></label>
    <div class="row"><label style="flex:1">Who<select name="who"><option>DIY</option><option>Pro</option><option>DIY or pro</option></select></label></div><label>Tip<input name="how" placeholder="Optional"></label><div class="row"><button class="btn pri">Add</button><button class="btn" type="button" data-act="close">Cancel</button></div></form>`);
  case 'newcar':return dCar({fuel:'gas'},true);
  case 'car':return dCar(car(id),false);
  case 'cardel':if(!confirm('Remove this car? Its log entries stay.'))return;S.docs.forEach(d=>{if(d.targetType==='car'&&d.targetId===id){d.targetType='house';d.targetId=''}});S.cars=S.cars.filter(c=>c.id!==id);save();closeDlg();return render();
  case 'newvendor':return dVendor({trade:'plumber'},true);
  case 'vendor':return dVendor(vendor(id),false);
  case 'vdel':if(!confirm('Delete this vendor? Their log entries stay.'))return;S.vendors=S.vendors.filter(v=>v.id!==id);S.custom=S.custom.filter(c=>c.vendorId!==id);save();closeDlg();return render();
  case 'editprofile':setupDraft=null;setupStep=0;editing=true;render();return scrollTo(0,0);
  case 'setupback':readSetup(b.form||document.querySelector('form[data-form=setup]'));setupStep=Math.max(0,setupStep-1);return render();
  case 'setupcancel':setupDraft=null;setupStep=0;editing=false;return render();
  case 'setupcar':{const f=document.querySelector('form[data-form=setup]');readSetup(f);setupDraft.cars=(setupDraft.cars||[]).concat([{fuel:'gas'}]);return render()}
  case 'setupcardel':{const f=document.querySelector('form[data-form=setup]');readSetup(f);setupDraft.cars.splice(+b.dataset.i,1);return render()}
  case 'docsave':return saveDoc();
  case 'scan':return dScan(b.dataset.type?{type:b.dataset.type,id:id||''}:{type:'house',id:''});
  case 'spdel':if(scan){const p=scan.pages.splice(+b.dataset.i,1)[0];if(p&&p.url)URL.revokeObjectURL(p.url);const tx=$('scantext');if(tx)scan.text=tx.value;renderScan()}return;
  case 'scanread':return scanRead();
  case 'scankeep':return scanKeep();
  case 'scanback':if(scan){scan.rv=null;renderScan()}return;
  case 'doc':return dDoc(id);
  case 'docdel':return docDel(id);
  case 'docdrop':docReview=null;return render();
  case 'voice':return dVoice();
  case 'listen':return listen();
  case 'feednow':toast('Sending...');if(await pushFeedNow())toast('Calendar updated');return;
  case 'feedoff':if(!confirm('Turn off the calendar? The House Care calendar on your phone stops updating. You can delete it in the Calendar app.'))return;try{localStorage.removeItem(FEEDK);if(!shInfo())localStorage.removeItem(TOKK)}catch(e){}return render();
  case 'keyuse':{const f=foundKey();if(f)try{localStorage.setItem(KEYK,f)}catch(e){}toast('Gemini key saved');return render()}
  case 'keydel':try{localStorage.removeItem(KEYK)}catch(e){}return render();
  case 'keytest':b.textContent='Testing...';fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',{headers:{'x-goog-api-key':gKey()}}).then(r=>toast(r.ok?'The key works':r.status===429?'The key works, but the free limit is used up for now':'Google did not accept this key')).catch(()=>toast('Could not reach Google')).finally(()=>{b.textContent='Test it'});return;
  case 'backup':return backupNow();
  case 'baklater':setBak({later:L.addD(t,7)});return render();
  case 'wipe':if(!confirm('Erase everything House Care saved on this phone, including photos, your Gemini key and the calendar link? Save a backup first if you might want it.'))return;if(!confirm('Really erase it all?'))return;if(shInfo()&&!await shareStop())return toast('The shared copy could not be removed, so nothing was erased. Check your connection and try again.');S=BLANK();clearTimeout(feedTimer);try{Object.keys(localStorage).filter(x=>x.startsWith('housecare')).forEach(x=>localStorage.removeItem(x))}catch(e){}try{const db=await pdb();db.transaction('photos','readwrite').objectStore('photos').clear()}catch(e){}setupDraft=null;setupStep=0;save();return setTab('home');
  }
});
let sgList=null;
$('fab').addEventListener('click',e=>{e.stopPropagation();dVoice()},true);

/* ---------- start ---------- */
loadLocal();loadView();safeRender();hashJoin();
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}catch(e){}
if('serviceWorker' in navigator){try{navigator.serviceWorker.register('sw.js').then(r=>{try{r.update()}catch(e){}}).catch(()=>{})}catch(e){}}
checkUpdate();feedSoon();recallAuto();shareTick();
window.__hc={get S(){return S},set S(v){S=norm(v);render()},P,render};
}
