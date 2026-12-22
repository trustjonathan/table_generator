const E=Engine,KEY='tt-v1',$=id=>document.getElementById(id);
let S,tab='Teachers',day=0,sel=null,view='Classes',undo=[],note='',hints={},editT=null,isSample=true,downloads=null;
function upgrade(x){x.shared=x.shared||x.lessons||[];x.max=x.max||6;x.teachers.forEach(t=>{t.subjects=t.subjects||[];t.perDay=t.perDay||x.periods.length});return x}
const B=window.BOOT;const blank=()=>{const x=sample();Object.assign(x,{school:B.school.toUpperCase(),teachers:[],shared:[],lessons:[],placed:[]});return x};
S=upgrade(B.data||blank());E.plan(S);isSample=false;
downloads={async save({filename,data}){const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));const l=h('a',{href:u,download:filename});document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),5000)}};

window.claude?.use?.('downloads').then(d=>{downloads=d;render()});
let timer,saveState='';const push=()=>{clearTimeout(timer);timer=null;api('data','PUT',{data:S}).then(()=>setState('Saved')).catch(x=>{if(x.status===401)location.reload();setState(x.status===402?'Not saved: subscription inactive':'Not saved. Retrying…');if(x.status!==402)timer=setTimeout(push,5000)})};
const setState=t=>{saveState=t;const e=$('state');if(e)e.textContent=t};
const save=()=>{E.plan(S);if(!B.active)return;setState('Saving…');clearTimeout(timer);timer=setTimeout(push,600)};
addEventListener('beforeunload',e=>{if(timer)e.preventDefault()});
const ini=t=>S.teachers.find(x=>x.id===t)?.ini||'??';
const code=l=>l.parts.map(p=>p.s+' '+ini(p.t)).join(' / ');
const unitMap=()=>new Map(E.units(S).map(u=>[u.id,u]));
function live(){const m=unitMap();return S.placed.map(a=>({u:m.get(a.id),d:S.days.findIndex(d=>d.name===a.day),p:a.p,lock:a.lock})).filter(a=>a.u&&a.d>=0)}
const store=list=>{S.placed=list.map(a=>({id:a.u.id,day:S.days[a.d].name,p:a.p,lock:a.lock}))};
const unplaced=pl=>{const ids=new Set(pl.map(a=>a.u.id));return E.units(S).filter(u=>!ids.has(u.id))};
const broken=pl=>pl.filter(a=>E.blocked(S,a.u,a.d,a.p)||E.clashes(pl,a.u,a.d,a.p).length);
const remember=()=>{undo.push(JSON.stringify(S.placed));if(undo.length>30)undo.shift()};
function change(){save();sel=null;hints={};render()}

function generate(){if(!B.active){note='Your subscription is inactive. Pay to generate.';render();return}note='Generating…';render();setTimeout(()=>{remember();const locked=live().filter(a=>a.lock&&!E.blocked(S,a.u,a.d,a.p));const r=E.generate(S,locked);store(r.placed);note=r.left.length?`${r.left.length} lesson(s) did not fit. See the list above the grid.`:'Done. Every lesson is placed with no clashes.';change()},30)}
// Try to move unit u to (d,p), relocating whatever is in the way. Returns new list or null.
function attempt(pl,u,d,p,ms){if(E.blocked(S,u,d,p))return null;const others=pl.filter(a=>a.u.id!==u.id),cl=E.clashes(others,u,d,p);if(cl.some(x=>x.a.lock))return null;
 const out=new Set(cl.map(x=>x.a)),me={u,d,p,lock:true};const keep=others.filter(a=>!out.has(a)).concat(me);
 if(!out.size)return{list:keep,moved:0};
 // minimal disturbance first: everything else stays fixed
 let r=E.fill(S,keep.map(a=>({...a,lock:true})),[...out].map(a=>a.u),ms);
 if(r.left.length)r=E.fill(S,keep.map(a=>({...a,lock:a===me||a.lock})),[...out].map(a=>a.u),ms);
 if(r.left.length)return null;
 const old=new Map(pl.map(a=>[a.u.id,a]));let moved=0;
 const list=r.placed.map(a=>{const o=old.get(a.u.id);if(a.u.id!==u.id&&o&&(o.d!==a.d||o.p!==a.p))moved++;return{...a,lock:a.u.id===u.id?pl.find(x=>x.u.id===u.id)?.lock||false:o?.lock||false}});
 return{list,moved}}
function computeHints(){hints={};if(!sel)return;const pl=live(),u=unitMap().get(sel);if(!u)return;
 S.periods.forEach((_,p)=>{const why=E.blocked(S,u,day,p);if(why){hints[p]={c:'bad',why};return}
  const cl=E.clashes(pl,u,day,p);if(!cl.length){hints[p]={c:'ok',why:'Free'};return}
  const text=cl.map(x=>x.day?`${S.teachers.find(t=>t.id===x.t).name} is at the daily lesson limit`:x.t?`${S.teachers.find(t=>t.id===x.t).name} is teaching ${x.a.u.l.classes.join(', ')}`:`${x.c} has ${code(x.a.u.l)}`).join('; ');
  const r=attempt(pl,u,day,p,40);hints[p]=r?{c:'warn',why:text+`. Tap to move here; ${r.moved} other lesson(s) shift.`,r}:{c:'bad',why:text+'. No safe swap found.'}})}
function moveTo(p){const hint=hints[p];if(!hint)return;if(hint.c==='bad'){note=hint.why;render();return}
 const pl=live(),u=unitMap().get(sel),r=hint.r||attempt(pl,u,day,p,100);if(!r)return;remember();store(r.list);note=r.moved?`Moved. ${r.moved} other lesson(s) shifted to stay clash-free.`:'Moved.';change()}
function placeOne(u){const pl=live();let r=E.fill(S,pl.map(a=>({...a,lock:true})),[u],200);if(r.left.length)r=E.fill(S,pl,[u],1500);
 if(r.left.length){note=`No place for ${code(u.l)} (${u.l.classes.join(', ')}). Add a teacher day, unlock lessons or reduce lessons per week.`;render();return}
 remember();const locks=new Map(pl.map(a=>[a.u.id,a.lock]));store(r.placed.map(a=>({...a,lock:locks.get(a.u.id)||false})));note='Placed.';change()}
function fixAll(){remember();const pl=live(),bad=new Set(),keep=[];for(const a of pl){if(E.blocked(S,a.u,a.d,a.p)||E.clashes(keep,a.u,a.d,a.p).length)bad.add(a.u);else keep.push(a)}
 const r=E.fill(S,keep,[...bad],2000);store(r.placed);note=r.left.length?`${r.left.length} lesson(s) could not be re-placed.`:'All clashes fixed.';change()}

function timetable(){const pl=live(),issues=E.plan(S).concat(E.precheck(S)),left=unplaced(pl),bad=broken(pl),out=[];
 if(issues.length)out.push(h('div',{class:'card alert'},h('h2',{},'Please check'),issues.map(x=>h('div',{},x))));
 out.push(h('div',{class:'row card'},btn(pl.length?'Regenerate':'Generate',generate,'go'),btn('Undo',()=>{S.placed=JSON.parse(undo.pop());note='Undone.';change()},'',!undo.length),btn('Download Excel',exportXlsx,'',!pl.length||!B.active),btn(view==='Classes'?'Teacher view':'Class view',()=>{view=view==='Classes'?'Teachers':'Classes';sel=null;hints={};render()})));
 if(bad.length)out.push(h('div',{class:'card alert row'},`${bad.length} lesson(s) now clash or break a rule. `,btn('Fix all clashes',fixAll,'go')));
 if(pl.length&&left.length)out.push(h('div',{class:'card alert'},h('h2',{},`Not yet placed (${left.length})`),left.map(u=>h('div',{class:'row'},`${u.l.classes.join(', ')}: ${code(u.l)}`,btn('Place it',()=>placeOne(u),'chip')))));
 out.push(h('div',{class:'row',style:'margin-bottom:8px'},S.days.map((d,i)=>btn(d.name.slice(0,3),()=>{day=i;computeHints();render()},'chip'+(i===day?' on':'')))));
 const rows=view==='Classes'?S.classes:S.teachers.map(t=>t.id),selU=sel&&unitMap().get(sel);
 const head=h('tr',{},h('th',{},view==='Classes'?'Class':'Teacher'),S.periods.map(p=>h('th',{},p.time,p.after?h('div',{class:'mute'},'then '+p.after.toLowerCase()):null)));
 const body=rows.map(r=>h('tr',{},h('td',{},view==='Classes'?r:ini(r)),S.periods.map((_,p)=>{
  const fx=S.fixed.find(f=>f.d===S.days[day].name&&f.p===p&&(view==='Teachers'||!f.classes.length||f.classes.includes(r)));
  if(!S.days[day].open[p])return h('td',{class:'fix'},'–');
  const here=pl.filter(a=>a.d===day&&a.p<=p&&p<a.p+a.u.len&&(view==='Classes'?a.u.l.classes.includes(r):E.tchs(a.u.l).includes(r)));
  const target=selU&&view==='Classes'&&selU.l.classes.includes(r)&&hints[p]&&!here.some(a=>a.u.id===sel);
  let cls=target?hints[p].c:here.length?'l':'';if(here.some(a=>a.u.id===sel))cls='l sel';if(!target&&here.length&&here.some(a=>bad.some(b=>b.u.id===a.u.id)))cls+=' bad';
  const text=here.length?here.map(a=>(view==='Classes'?code(a.u.l):a.u.l.classes.join(',')+' '+a.u.l.parts.filter(x=>x.t===r).map(x=>x.s).join('/'))+(a.lock?' 🔒':'')).join(' | '):fx?fx.name:'';
  return h('td',{class:cls||(fx?'fix':''),onclick:()=>{if(target)return moveTo(p);if(here.length){sel=here[0].u.id;note='Green is free, amber shifts other lessons, red is blocked. Tap a colour.';if(view==='Teachers')view='Classes';computeHints();render()}}},text)})));
 out.push(h('div',{class:'scroll',id:'grid'},h('table',{},head,body)));
 const a=sel&&pl.find(x=>x.u.id===sel);
 if(note||a)out.push(h('div',{class:'card',id:'msg'},note,a?h('div',{class:'row'},h('b',{},`${a.u.l.classes.join(', ')}: ${code(a.u.l)}`),btn(a.lock?'Unlock':'Lock here',()=>{remember();a.lock=!a.lock;store(pl);note=a.lock?'Locked. Regenerate will keep it.':'Unlocked.';change()},'chip'),btn('Cancel',()=>{sel=null;hints={};note='';render()},'chip')):null));
 return out}

const toggle=(list,v)=>{const i=list.indexOf(v);i<0?list.push(v):list.splice(i,1)};
const classChips=(list,done)=>{const groups={};S.classes.forEach(c=>{const g=c.replace(/[ .]?[A-Z]$/,'')||c;(groups[g]=groups[g]||[]).push(c)});
 return Object.entries(groups).map(([g,cs])=>h('div',{class:'row',style:'margin-top:6px'},h('button',{class:'chip',style:'border:0;min-width:48px',onclick:()=>{const all=cs.every(c=>list.includes(c));cs.forEach(c=>{if(list.includes(c)===all)toggle(list,c)});done()}},g),cs.map(c=>btn(c,()=>{toggle(list,c);done()},'chip'+(list.includes(c)?' on':'')))))};
const subjInput=(v,fn)=>h('input',{value:v,size:12,placeholder:'Subject, e.g. MTC','aria-label':'Subject',onchange:e=>{fn(e.target.value.trim().toUpperCase());change()}});
const label=t=>h('div',{style:'margin-top:12px;font-weight:600'},t);
function sharedCard(l){return h('div',{class:'card',style:'margin-top:8px'},classChips(l.classes,()=>{if(!l.classes.length)l.classes.push(S.classes[0]);change()}),
 l.parts.map(p=>h('div',{class:'row',style:'margin-top:6px'},subjInput(p.s,v=>p.s=v),h('select',{'aria-label':'Teacher',onchange:e=>{p.t=e.target.value;change()}},S.teachers.map(x=>h('option',{value:x.id,selected:x.id===p.t},x.name))),btn('✕',()=>{l.parts=l.parts.filter(x=>x!==p);if(!l.parts.length)S.shared=S.shared.filter(x=>x!==l);change()},'chip'))),
 h('div',{class:'row',style:'margin-top:6px'},btn('+ Option subject',()=>{const free=S.teachers.find(x=>!l.parts.some(p=>p.t===x.id));if(free){l.parts.push({s:'',t:free.id});change()}},'chip'),h('input',{type:'number',min:1,max:12,value:l.n,style:'width:70px','aria-label':'Lessons per week',onchange:e=>{l.n=Math.min(12,Math.max(1,+e.target.value||1));change()}}),h('small',{},'per week'),btn('Remove',()=>{S.shared=S.shared.filter(x=>x!==l);change()},'chip')))}
const initials=(name,t)=>{const w=name.toUpperCase().match(/[A-Z]+/g)||['T'];const base=w.length>1?w[0][0]+w[w.length-1][0]:w[0].slice(0,2);let v=base,i=2;while(S.teachers.some(x=>x!==t&&x.ini===v))v=base+i++;return v};
function teachers(){const out=[h('div',{class:'row card'},btn('+ Add teacher',()=>{const id='T'+Date.now();S.teachers.push({id,ini:initials('New'),name:'',perDay:4,days:[],subjects:[{s:'',classes:[],dbl:false}]});editT=id;change()},'go'),btn('Generate timetable',()=>{tab='Timetable';generate()},'',!S.lessons.length))];
 S.teachers.forEach(t=>{const open=editT===t.id,mine=S.lessons.filter(l=>l.parts.some(p=>p.t===t.id)),load=mine.reduce((n,l)=>n+l.n,0);
  const card=h('div',{class:'card'},h('div',{class:'row',onclick:()=>{editT=open?null:t.id;render()},style:'cursor:pointer'},h('b',{},t.name||'New teacher'),h('small',{},`${load} lessons a week, ${t.days.map(d=>d[0]+d.slice(1,3).toLowerCase()).join(' ')||'no days yet'} ${open?'▲':'▼'}`)));
  if(open)card.append(label('1. Teacher'),h('div',{class:'row'},h('input',{value:t.name,placeholder:'Full name','aria-label':'Name',onchange:e=>{t.name=e.target.value.trim();t.ini=initials(t.name||'T',t);change()}}),h('small',{},'Initials'),h('input',{value:t.ini,size:5,'aria-label':'Initials',onchange:e=>{const v=e.target.value.trim().toUpperCase();if(v&&!S.teachers.some(x=>x!==t&&x.ini===v))t.ini=v;change()}})),
   label('2. Days to work'),h('div',{class:'row'},S.days.map(d=>btn(d.name.slice(0,3),()=>{toggle(t.days,d.name);t.days.sort((a,b)=>S.days.findIndex(x=>x.name===a)-S.days.findIndex(x=>x.name===b));change()},'chip'+(t.days.includes(d.name)?' on':'')))),
   label('3. Subjects, with their classes and streams'),...t.subjects.map(x=>h('div',{class:'card'},h('div',{class:'row'},subjInput(x.s,v=>x.s=v),btn('Double periods',()=>{x.dbl=!x.dbl;change()},'chip'+(x.dbl?' on':'')),btn('✕',()=>{t.subjects=t.subjects.filter(y=>y!==x);change()},'chip')),classChips(x.classes,change))),
   h('div',{},btn('+ Another subject',()=>{t.subjects.push({s:'',classes:[],dbl:false});change()},'chip')),
   label('4. Lessons per day'),h('div',{class:'row'},btn('−',()=>{t.perDay=Math.max(1,t.perDay-1);change()}),h('b',{},String(t.perDay)),btn('+',()=>{t.perDay=Math.min(S.periods.length,t.perDay+1);change()})),
   label('Shared out by the app, per week'),h('div',{},mine.length?mine.map(l=>h('div',{},`${l.parts.filter(p=>p.t===t.id).map(p=>p.s).join('/')} ${l.classes.join('+')}: ${l.n}`)):h('small',{},'Choose days, a subject and classes.')),
   h('div',{style:'margin-top:12px'},btn('Delete teacher',e=>{if(e.target.dataset.sure){S.teachers=S.teachers.filter(x=>x!==t);S.shared.forEach(l=>l.parts=l.parts.filter(p=>p.t!==t.id));S.shared=S.shared.filter(l=>l.parts.length);change()}else{e.target.dataset.sure=1;e.target.textContent='Tap again to delete'}},'chip')));
  out.push(card)});return out}

function setup(){const text=(v,fn,label)=>h('input',{value:v,'aria-label':label,onchange:e=>{fn(e.target.value);change()}});let fd=S.days[0].name,fp=0;
 return[h('div',{class:'card'},h('h2',{},'School'),h('div',{class:'row'},text(S.school,v=>S.school=v,'School name'),text(S.term,v=>S.term=v,'Timetable title'))),
 h('div',{class:'card'},h('h2',{},'Classes'),text(S.classes.join(', '),v=>{const c=[...new Set(v.split(',').map(x=>x.trim()).filter(Boolean))];if(!c.length)return;S.classes=c;S.shared.forEach(l=>l.classes=l.classes.filter(x=>c.includes(x)));S.shared=S.shared.filter(l=>l.classes.length);S.teachers.forEach(t=>t.subjects.forEach(s=>s.classes=s.classes.filter(x=>c.includes(x))))},'Classes, separated by commas'),h('div',{},h('small',{},'Separate with commas. Removing a class removes its lessons.'))),
 h('div',{class:'card'},h('h2',{},'Balance'),h('label',{},'Most lessons of one subject per class in a week ',h('input',{type:'number',min:1,max:12,value:S.max,style:'width:70px',onchange:e=>{S.max=Math.min(12,Math.max(1,+e.target.value||6));change()}}))),
 h('div',{class:'card'},h('h2',{},'Combined lessons'),h('small',{},'Only for streams taught together or option subjects at the same time.'),S.shared.map(sharedCard),btn('+ Add combined lesson',()=>{if(!S.teachers.length){alertBox('Add a teacher first.');return}S.shared.push({id:'X'+Date.now(),classes:[S.classes[0]],parts:[{s:'',t:S.teachers[0].id}],n:1,dbl:false});change()})),
 h('div',{class:'card'},h('h2',{},'Period times'),h('div',{class:'row'},S.periods.map(p=>text(p.time,v=>p.time=v,'Period time')))),
 h('div',{class:'card'},h('h2',{},'Teaching periods by day'),h('small',{},'Switch off periods with no lessons.'),S.days.map(d=>h('div',{class:'row',style:'margin-top:6px'},h('b',{style:'width:44px'},d.name.slice(0,3)),S.periods.map((p,i)=>btn(String(i+1),()=>{d.open[i]=d.open[i]?0:1;change()},'chip'+(d.open[i]?' on':''))))),
  S.days.some(d=>d.name==='SUNDAY')?null:btn('+ Add Sunday',()=>{S.days.unshift({name:'SUNDAY',open:[0,0,1,1,1,1,0]});day=0;change()},'chip')),
 h('div',{class:'card'},h('h2',{},'Fixed activities'),S.fixed.map(f=>h('div',{class:'row'},`${f.name}, ${f.d.slice(0,3)} ${S.periods[f.p].time}`,btn('✕',()=>{S.fixed=S.fixed.filter(x=>x!==f);change()},'chip'))),
  h('div',{class:'row',style:'margin-top:8px'},h('input',{id:'fname',placeholder:'Activity name'}),h('select',{'aria-label':'Day',onchange:e=>fd=e.target.value},S.days.map(d=>h('option',{},d.name))),h('select',{'aria-label':'Period',onchange:e=>fp=+e.target.value},S.periods.map((p,i)=>h('option',{value:i},p.time))),btn('Add',()=>{const n=$('fname').value.trim().toUpperCase();if(n){S.fixed.push({name:n,d:fd,p:fp,classes:[]});change()}}))),
 h('div',{class:'card'},h('h2',{},'Your data'),h('div',{class:'row'},btn('Save backup',()=>downloads.save({filename:'timetable backup.json',data:JSON.stringify(S)}).catch(()=>{}),'',!downloads),h('label',{},'Restore: ',h('input',{type:'file',accept:'.json',onchange:async e=>{try{const x=JSON.parse(await e.target.files[0].text());if(!x.teachers||!x.lessons||!x.placed)throw 0;S=upgrade(x);isSample=false;day=0;undo=[];change()}catch(_){e.target.value='';alertBox('That file is not a timetable backup.')}}})),
  btn('Load example',()=>{if(!S.teachers.length){S=sample();S.placed=[];S.school=B.school.toUpperCase();E.plan(S);change()}},'',!!S.teachers.length),btn('Start empty',e=>{if(e.target.dataset.sure){S.teachers=[];S.shared=[];S.lessons=[];S.placed=[];S.school=B.school.toUpperCase();isSample=false;undo=[];tab='Teachers';change()}else{e.target.dataset.sure=1;e.target.textContent='Tap again to erase teachers'}})))]}
function alertBox(t){$('main').prepend(h('div',{class:'card alert'},t))}

async function exportXlsx(){try{const wb=new ExcelJS.Workbook(),pl=live(),line={style:'thin'},box={top:line,left:line,bottom:line,right:line};
 const cols=[];S.periods.forEach((p,i)=>{cols.push({p:i,t:p.time});if(p.after)cols.push({brk:p.after,t:p.after})});
 const sheet=(name,rowsKeys,label,cell)=>{const ws=wb.addWorksheet(name,{pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0}});const n=cols.length+2;
  ws.mergeCells(1,1,2,n);if(B.badge){const img=wb.addImage({base64:B.badge,extension:B.badge.includes('image/png')?'png':'jpeg'});ws.addImage(img,{tl:{col:0.1,row:0.05},ext:{width:42,height:42}})}ws.getCell(1,1).value=`${S.school} ${S.term}`;ws.getCell(1,1).font={bold:true,size:16};
  const hr=ws.addRow(['DAY',label,...cols.map(c=>c.t)]);hr.font={bold:true,color:{argb:'FF174EA6'}};hr.eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE8F0FE'}});
  S.days.forEach((d,di)=>{const start=ws.rowCount+1;rowsKeys.forEach((k,ri)=>ws.addRow([ri?null:d.name,label==='CLASS'?k:ini(k),...cols.map(c=>c.brk?(ri?null:c.brk):cell(k,d,di,c.p))]));
   const end=ws.rowCount;if(end>start){ws.mergeCells(start,1,end,1);cols.forEach((c,i)=>{if(c.brk)ws.mergeCells(start,i+3,end,i+3)})}ws.addRow([])});
  ws.eachRow(r=>{for(let i=1;i<=n;i++){const c=r.getCell(i);c.alignment={horizontal:'center',vertical:'middle',wrapText:true};if(r.number>2&&r.actualCellCount)c.border=box}});
  for(let i=1;i<=n;i++)ws.getColumn(i).width=i<3?13:17};
 const at=(d,p,f)=>pl.filter(a=>a.d===d&&a.p<=p&&p<a.p+a.u.len&&f(a.u.l));
 const fixed=(d,p,k)=>S.fixed.find(f=>f.d===d.name&&f.p===p&&(!f.classes.length||f.classes.includes(k)))?.name||'';
 sheet('Classes',S.classes,'CLASS',(k,d,di,p)=>at(di,p,l=>l.classes.includes(k)).map(a=>a.u.l.parts.map(x=>x.s+ini(x.t)).join('/')).join(' ')||fixed(d,p,k));
 sheet('Teachers',S.teachers.map(t=>t.id),'TEACHER',(k,d,di,p)=>at(di,p,l=>E.tchs(l).includes(k)).map(a=>a.u.l.classes.join(',')+' '+a.u.l.parts.filter(x=>x.t===k).map(x=>x.s).join('/')).join(' '));
 const key=wb.addWorksheet('Initials');S.teachers.forEach(t=>key.addRow([t.ini,t.name]));key.getColumn(2).width=30;
 await downloads.save({filename:'school timetable.xlsx',data:new Blob([await wb.xlsx.writeBuffer()])});
 }catch(e){note='The file was not saved.';render()}}

function reminder(){if(!B.remind)return null;const price=B.price?` UGX ${Number(B.price).toLocaleString()}`:'';
 const why=!B.enabled?'Your account is turned off.':!B.active?'Your subscription has ended.':`Your subscription ends in ${B.daysLeft} day(s).`;
 return h('div',{class:'card alert',role:'alert'},h('b',{},why),` Pay${price} to ${B.payNumber}, then send the transaction ID to the same number.`)}
const setting=async(body,done)=>{try{await api('settings','PUT',body);Object.assign(B,body);done&&done();render()}catch(x){alertBox(x.message)}};
function settings(){const old=h('input',{type:'password',placeholder:'Current password'}),nw=h('input',{type:'password',placeholder:'New password'}),rep=h('textarea',{rows:3,style:'width:100%',placeholder:'What went wrong?'});
 return[h('div',{class:'card'},h('h2',{},'Theme'),h('div',{class:'row'},['light','dark','system'].map(t=>btn(t[0].toUpperCase()+t.slice(1),()=>setting({theme:t},()=>theme(t)),B.theme===t?'on':'')))),
 h('div',{class:'card'},h('h2',{},'School badge'),B.badge?h('img',{src:B.badge,class:'badge',alt:'School badge'}):null,h('input',{type:'file',accept:'image/png,image/jpeg',onchange:e=>{const f=e.target.files[0];if(!f)return;if(f.size>200000){alertBox('Use a badge under 200 KB.');return}const r=new FileReader();r.onload=()=>setting({badge:r.result});r.readAsDataURL(f)}}),B.badge?btn('Remove',()=>setting({badge:null})):null),
 h('div',{class:'card'},h('h2',{},'Subscription'),h('div',{},B.active?`Active until ${B.paidUntil}`:'Inactive'),h('div',{},`Payment number: ${B.payNumber}`)),
 h('div',{class:'card'},h('h2',{},'Password'),h('div',{class:'row'},old,nw,btn('Change',()=>setting({oldPassword:old.value,newPassword:nw.value},()=>{old.value=nw.value='';setState('Password changed')})))),
 h('div',{class:'card'},h('h2',{},'Report a problem'),rep,btn('Send',async()=>{if(!rep.value.trim())return;try{await api('issue','POST',{source:'user',message:rep.value});rep.value='';setState('Report sent')}catch(x){alertBox(x.message)}})),
 h('div',{class:'card'},h('div',{class:'mute'},B.email),btn('Sign out',async()=>{if(timer)push();await api('logout','POST');location.reload()}))]}
setInterval(async()=>{try{const s=await api('ping');const changed=s.active!==B.active||s.remind!==B.remind;Object.assign(B,s);if(changed)render()}catch(e){if(e.status===401)location.reload()}},60000);
function render(){$('title').replaceChildren(...[B.badge?h('img',{src:B.badge,class:'badge',alt:'School badge'}):null,S.school].filter(Boolean));$('nav').replaceChildren(...['Setup','Teachers','Timetable','Settings'].map(t=>btn(t,()=>{tab=t;sel=null;hints={};note='';render()},t===tab?'on':'')));
 const old=$('grid'),x=old?old.scrollLeft:0,y=scrollY;
 $('main').replaceChildren(...[reminder(),h('div',{id:'state',class:'mute'},saveState),...(tab==='Setup'?setup():tab==='Teachers'?teachers():tab==='Settings'?settings():timetable())].filter(Boolean));
 if($('grid'))$('grid').scrollLeft=x;scrollTo(0,y)}
render();
