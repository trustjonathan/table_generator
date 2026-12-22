// Scheduling engine. A lesson = {id, classes[], parts[{s,t}], n, dbl}. Joint streams: many classes. Option block: many parts.
(function(g){
const tchs=l=>[...new Set(l.parts.map(p=>p.t))];
function units(S){const u=[],cap={};S.teachers.forEach(t=>cap[t.id]=t.perDay);S.lessons.forEach(l=>{let n=l.n,i=0;if(l.dbl)while(n>1){u.push({id:l.id+'#'+i++,l,len:2,cap});n-=2}while(n-->0)u.push({id:l.id+'#'+i++,l,len:1,cap})});return u}
// Reasons a unit can never sit at (d,p), whatever else is placed
function blocked(S,u,d,p){const day=S.days[d];for(let k=0;k<u.len;k++){const q=p+k;
 if(q>=S.periods.length||!day.open[q])return 'No lesson period here';
 if(k&&S.periods[q-1].after)return 'A double cannot cross a break';
 const f=S.fixed.find(f=>f.d===day.name&&f.p===q&&(!f.classes.length||f.classes.some(c=>u.l.classes.includes(c))));
 if(f)return 'Kept for '+f.name;}
 for(const t of tchs(u.l)){const T=S.teachers.find(x=>x.id===t);if(!T)return 'Teacher was removed';if(!T.days.includes(day.name))return T.name+' is not in on '+day.name}
 return null}
const overlap=(a,u,d,p)=>a.d===d&&a.p<p+u.len&&p<a.p+a.u.len;
function clashes(placed,u,d,p){const out=[];for(const a of placed){if(a.u.id===u.id||!overlap(a,u,d,p))continue;
 const c=a.u.l.classes.find(c=>u.l.classes.includes(c)),t=tchs(a.u.l).find(t=>tchs(u.l).includes(t));
 if(c||t)out.push({a,c,t})}
 // teacher's lessons-per-day limit
 for(const id of tchs(u.l)){const T=(u.cap||{})[id];if(!T)continue;const gone=new Set(out.map(x=>x.a));
  const mine=placed.filter(a=>a.d===d&&a.u.id!==u.id&&!gone.has(a)&&tchs(a.u.l).includes(id)).sort((a,b)=>a.lock-b.lock||Math.random()-.5);
  let load=mine.reduce((n,a)=>n+a.u.len,0)+u.len;while(load>T&&mine.length){const a=mine.shift();out.push({a,t:id,day:true});load-=a.u.len}
  if(load>T)out.push({a:{lock:true,u},t:id,day:true})}
 return out}
function cost(S,placed,u,d,p){let c=0;const ts=tchs(u.l);for(const a of placed){if(a.d!==d||a.u.id===u.id)continue;
 if(a.u.l.id===u.l.id)c+=20; else if(a.u.l.classes.some(x=>u.l.classes.includes(x))&&a.u.l.parts.some(x=>u.l.parts.some(y=>x.s===y.s)))c+=12;
 if(tchs(a.u.l).some(t=>ts.includes(t)))c+=2}
 if(u.l.parts.some(x=>S.morning.includes(x.s)))c+=p;return c}
const slots=S=>{const r=[];S.days.forEach((_,d)=>S.periods.forEach((_,p)=>r.push([d,p])));return r};
// Place todo units, moving others when needed. keep = placements to start from.
function fill(S,keep,todo,ms,rnd=Math.random){
 const all=slots(S),cand=new Map();const C=u=>{if(!cand.has(u.id))cand.set(u.id,all.filter(([d,p])=>!blocked(S,u,d,p)));return cand.get(u.id)};
 let placed=keep.slice(),never=todo.filter(u=>!C(u).length);
 let q=todo.filter(u=>C(u).length).sort((a,b)=>(C(a).length/a.len-b.u_)||0).map(u=>({u,k:C(u).length-u.len*5-u.l.classes.length*3-tchs(u.l).length*3+rnd()})).sort((a,b)=>a.k-b.k).map(x=>x.u);
 let best=null,end=Date.now()+ms,hits=new Map(),it=0;
 const snap=()=>{const left=never.length+q.length;if(!best||left<best.left.length)best={placed:placed.slice(),left:[...never,...q]}};
 while(q.length&&it<20000&&(it%50||Date.now()<end)){it++;const u=q.shift();let top=null;
  for(const [d,p] of C(u)){const cl=clashes(placed,u,d,p);if(cl.some(x=>x.a.lock))continue;
   const s=cl.reduce((n,x)=>n+1000+300*(hits.get(x.a.u.id)||0),0)+cost(S,placed,u,d,p)+rnd()*6;
   if(!top||s<top.s)top={d,p,cl,s}}
  if(!top){never.push(u);continue}
  const out=new Set(top.cl.map(x=>x.a));placed=placed.filter(a=>!out.has(a));
  out.forEach(a=>{hits.set(a.u.id,(hits.get(a.u.id)||0)+1);q.push(a.u)});
  placed.push({u,d:top.d,p:top.p,lock:false});snap()}
 snap();return best}
function generate(S,locked){const ids=new Set(locked.map(a=>a.u.id));const todo=units(S).filter(u=>!ids.has(u.id));
 let best=null;const end=Date.now()+2500;do{const r=fill(S,locked,todo,900);if(!best||r.left.length<best.left.length)best=r}while(best.left.length&&Date.now()<end);return best}
function precheck(S){const out=[],us=units(S);
 const openFor=(days,classes)=>{let n=0;S.days.forEach(d=>S.periods.forEach((_,p)=>{if(days&&!days.includes(d.name))return;if(!d.open[p])return;if(S.fixed.some(f=>f.d===d.name&&f.p===p&&(!f.classes.length||(classes&&f.classes.includes(classes)))))return;n++}));return n};
 S.teachers.forEach(t=>{const need=us.filter(u=>tchs(u.l).includes(t.id)).reduce((n,u)=>n+u.len,0),have=openFor(t.days);if(need>have)out.push(`${t.name} needs ${need} periods but is only available for ${have}. Add a day or remove ${need-have} lesson(s).`)});
 S.classes.forEach(c=>{const need=us.filter(u=>u.l.classes.includes(c)).reduce((n,u)=>n+u.len,0),have=openFor(null,c);if(need>have)out.push(`${c} needs ${need} periods but the week only has ${have}.`)});
 return out}
const openFor=(S,days,cls)=>{let n=0;S.days.forEach(d=>S.periods.forEach((_,p)=>{if(days&&!days.includes(d.name))return;if(!d.open[p])return;if(S.fixed.some(f=>f.d===d.name&&f.p===p&&(!f.classes.length||(cls&&f.classes.includes(cls)))))return;n++}));return n};
// Turn each teacher's days + subjects + classes + lessons/day into weekly lessons, shared evenly
function plan(S){const warn=[],auto=[],room={};S.teachers.forEach(t=>{
  const pairs=[];(t.subjects||[]).forEach(x=>x.classes.forEach(c=>{if(x.s&&S.classes.includes(c))pairs.push({t,s:x.s,c,dbl:x.dbl,n:0})}));
  if(!pairs.length)return;
  const perDay=d=>Math.min(t.perDay,openFor(S,[d]));let cap=t.days.reduce((n,d)=>n+perDay(d),0)-S.shared.filter(l=>l.parts.some(p=>p.t===t.id)).reduce((n,l)=>n+l.n,0);
  room[t.id]=Math.max(0,cap);let moved=true;
  while(cap>0&&moved){moved=false;for(const p of pairs)if(cap>0&&p.n<S.max){p.n++;cap--;moved=true}}
  auto.push(...pairs)});
 // never ask a class for more periods than its week holds: trim the biggest shares first
 S.classes.forEach(c=>{const have=openFor(S,null,c)-S.shared.filter(l=>l.classes.includes(c)).reduce((n,l)=>n+l.n,0),mine=auto.filter(p=>p.c===c);
  let need=mine.reduce((n,p)=>n+p.n,0);while(need>have){const p=mine.reduce((a,b)=>b.n>a.n?b:a);if(!p.n)break;p.n--;need--}});
 auto.filter(p=>!p.n).forEach(p=>warn.push(`${p.t.name}: no room for ${p.s} in ${p.c}. Add a day or raise lessons per day.`));
 S.lessons=S.shared.map(l=>({...l})).concat(auto.filter(p=>p.n).map(p=>({id:[p.t.id,p.s,p.c].join('|'),classes:[p.c],parts:[{s:p.s,t:p.t.id}],n:p.n,dbl:p.dbl})));
 return warn}
g.Engine={plan,units,blocked,clashes,fill,generate,precheck,tchs};
})(typeof window!=='undefined'?window:globalThis);
