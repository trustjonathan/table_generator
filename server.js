// Timetable Builder server. No npm packages needed: Node 22.13+.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const PORT=+process.env.PORT||3000,PROD=process.env.NODE_ENV==='production',DIR=process.env.DATA_DIR||path.join(__dirname,'data');
fs.mkdirSync(DIR,{recursive:true});
const db=new DatabaseSync(path.join(DIR,'timetable.db'));
db.exec(`PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,pass TEXT NOT NULL,role TEXT NOT NULL,school TEXT,phone TEXT,
 enabled INTEGER NOT NULL DEFAULT 1,paid_until TEXT,theme TEXT NOT NULL DEFAULT 'light',badge TEXT,data TEXT,created TEXT,last_login TEXT,last_seen TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires INTEGER);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),amount INTEGER,reference TEXT,paid_until TEXT,at TEXT);
CREATE TABLE IF NOT EXISTS issues(id INTEGER PRIMARY KEY,user_id INTEGER,source TEXT,message TEXT,detail TEXT,at TEXT,resolved INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY,value TEXT);`);
const q=(s,...a)=>db.prepare(s).all(...a),one=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a);
const DEFAULTS={pay_number:'0701810497',price:'',trial_days:'14',remind_days:'7'};
for(const[k,v]of Object.entries(DEFAULTS))run('INSERT OR IGNORE INTO config VALUES(?,?)',k,v);
const config=()=>Object.fromEntries(q('SELECT key,value FROM config').map(r=>[r.key,r.value]));
const now=()=>new Date().toISOString(),today=()=>new Date(Date.now()+3*36e5).toISOString().slice(0,10); // Kampala date
const addDays=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
const hash=(p,salt=crypto.randomBytes(16).toString('hex'))=>salt+':'+crypto.scryptSync(p,salt,64).toString('hex');
const check=(p,h)=>crypto.timingSafeEqual(Buffer.from(hash(p,h.split(':')[0])),Buffer.from(h));
const sha=t=>crypto.createHash('sha256').update(t).digest('hex');
const logIssue=(uid,source,message,detail)=>run('INSERT INTO issues(user_id,source,message,detail,at) VALUES(?,?,?,?,?)',uid??null,source,String(message).slice(0,300),String(detail||'').slice(0,2000),now());

if(process.env.ADMIN_EMAIL&&process.env.ADMIN_PASSWORD){const e=process.env.ADMIN_EMAIL.toLowerCase();
 if(!one('SELECT 1 FROM users WHERE email=?',e)){if(process.env.ADMIN_PASSWORD.length<10)throw new Error('ADMIN_PASSWORD needs 10+ characters');run("INSERT INTO users(email,pass,role,school,created) VALUES(?,?,'admin','System admin',?)",e,hash(process.env.ADMIN_PASSWORD),now())}}

const status=u=>{const c=config();const left=u.paid_until?Math.round((Date.parse(u.paid_until)-Date.parse(today()))/864e5):-1;
 const active=u.role==='admin'||(!!u.enabled&&left>=0);
 return{active,daysLeft:left,paidUntil:u.paid_until,enabled:!!u.enabled,remind:u.role!=='admin'&&(!active||left<=+c.remind_days),payNumber:c.pay_number,price:c.price}};
const me=u=>({id:u.id,email:u.email,role:u.role,school:u.school,theme:u.theme,badge:u.badge,data:u.data?JSON.parse(u.data):null,...status(u)});

const attempts=new Map();
const limited=k=>{const t=Date.now(),a=(attempts.get(k)||[]).filter(x=>t-x<9e5);a.push(t);attempts.set(k,a);return a.length>10};
class Fail extends Error{constructor(code,msg){super(msg);this.code=code}}
const body=req=>new Promise((ok,no)=>{let s='';req.on('data',c=>{s+=c;if(s.length>2e6){no(new Fail(413,'Too large'));req.destroy()}});req.on('end',()=>{try{ok(s?JSON.parse(s):{})}catch(e){no(new Fail(400,'Bad request'))}})});
const str=(v,max,name)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw new Fail(400,'Check '+name);return v.trim()};
const password=v=>{if(typeof v!=='string'||v.length<8||v.length>200)throw new Fail(400,'Password needs at least 8 characters');return v};
function session(res,uid){const t=crypto.randomBytes(32).toString('hex');run('DELETE FROM sessions WHERE expires<?',Date.now());run('INSERT INTO sessions VALUES(?,?,?)',sha(t),uid,Date.now()+7*864e5);
 run('UPDATE users SET last_login=?,last_seen=? WHERE id=?',now(),now(),uid);res.setHeader('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${PROD?'; Secure':''}`)}
const token=req=>/(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie||'')?.[1];
const userOf=req=>{const t=token(req);return t?one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?',sha(t),Date.now()):null};

async function api(req,res,url){
 const m=req.method,p=url.pathname.slice(5),ip=req.socket.remoteAddress;
 if(m!=='GET'){if(!/^application\/json/.test(req.headers['content-type']||''))throw new Fail(415,'Send JSON');
  const o=req.headers.origin;if(o&&new URL(o).host!==req.headers.host)throw new Fail(403,'Cross-site request refused')}
 const b=m==='GET'?{}:await body(req);
 if(p==='signup'&&m==='POST'){if(limited('s'+ip))throw new Fail(429,'Too many tries. Wait 15 minutes.');
  const email=str(b.email,120,'email').toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email))throw new Fail(400,'Check email');
  if(one('SELECT 1 FROM users WHERE email=?',email))throw new Fail(409,'That email already has an account');
  const r=run("INSERT INTO users(email,pass,role,school,phone,paid_until,created) VALUES(?,?,'school',?,?,?,?)",email,hash(password(b.password)),str(b.school,100,'school name'),str(b.phone,20,'phone'),addDays(today(),+config().trial_days),now());
  session(res,Number(r.lastInsertRowid));return{ok:true}}
 if(p==='login'&&m==='POST'){const email=String(b.email||'').toLowerCase().trim();if(limited(ip+email))throw new Fail(429,'Too many tries. Wait 15 minutes.');
  const u=one('SELECT * FROM users WHERE email=?',email);if(!u||!check(String(b.password||'').slice(0,200),u.pass))throw new Fail(401,'Wrong email or password');
  attempts.delete(ip+email);session(res,u.id);return{ok:true,role:u.role}}
 const u=userOf(req);if(!u)throw new Fail(401,'Please sign in');
 run('UPDATE users SET last_seen=? WHERE id=?',now(),u.id);
 if(p==='logout'){run('DELETE FROM sessions WHERE token=?',sha(token(req)));run("UPDATE users SET last_seen=NULL WHERE id=?",u.id);return{ok:true}}
 if(p==='me')return me(u);
 if(p==='ping')return status(u);
 if(p==='data'&&m==='PUT'){if(!status(u).active)throw new Fail(402,'Subscription inactive: changes are not saved');
  const d=b.data;if(!d||!['teachers','classes','periods','days','fixed','shared','placed'].every(k=>Array.isArray(d[k])))throw new Fail(400,'Invalid timetable');
  run('UPDATE users SET data=? WHERE id=?',JSON.stringify(d),u.id);return{ok:true}}
 if(p==='settings'&&m==='PUT'){
  if(b.theme!==undefined){if(!['light','dark','system'].includes(b.theme))throw new Fail(400,'Unknown theme');run('UPDATE users SET theme=? WHERE id=?',b.theme,u.id)}
  if(b.badge!==undefined){if(b.badge!==null&&!(typeof b.badge==='string'&&b.badge.length<300000&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(b.badge)))throw new Fail(400,'Badge must be a PNG or JPEG under 200 KB');run('UPDATE users SET badge=? WHERE id=?',b.badge,u.id)}
  if(b.newPassword!==undefined){if(!check(String(b.oldPassword||''),u.pass))throw new Fail(403,'Current password is wrong');run('UPDATE users SET pass=? WHERE id=?',hash(password(b.newPassword)),u.id);run('DELETE FROM sessions WHERE user_id=? AND token<>?',u.id,sha(token(req)))}
  return{ok:true}}
 if(p==='issue'&&m==='POST'){if(limited('i'+u.id))return{ok:true};logIssue(u.id,b.source==='user'?'user report':'browser',str(b.message,2000,'message'),b.detail);return{ok:true}}

 if(!p.startsWith('admin/'))throw new Fail(404,'Not found');
 if(u.role!=='admin')throw new Fail(403,'Admins only');
 if(p==='admin/overview'){const c=config();return{config:c,
  schools:q("SELECT id,email,school,phone,enabled,paid_until,created,last_login,last_seen,role FROM users WHERE role='school' ORDER BY created DESC").map(s=>({...s,...status(s),online:!!s.last_seen&&Date.now()-Date.parse(s.last_seen)<3e5})),
  issues:q('SELECT i.*,u.school FROM issues i LEFT JOIN users u ON u.id=i.user_id WHERE resolved=0 ORDER BY i.id DESC LIMIT 100'),
  payments:q('SELECT p.*,u.school FROM payments p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC LIMIT 50')}}
 const school=()=>{const s=one("SELECT * FROM users WHERE id=? AND role='school'",+b.id);if(!s)throw new Fail(404,'No such school');return s};
 if(p==='admin/toggle'&&m==='POST'){const s=school();run('UPDATE users SET enabled=? WHERE id=?',b.enabled?1:0,s.id);return{ok:true}}
 if(p==='admin/payment'&&m==='POST'){const s=school(),days=Math.round(+b.days),amount=Math.round(+b.amount);if(!(days>0&&days<=1100&&amount>0))throw new Fail(400,'Enter amount and days');
  const ref=str(b.reference,60,'transaction ID');if(one('SELECT 1 FROM payments WHERE reference=?',ref))throw new Fail(409,'That transaction ID is already recorded');
  const until=addDays(s.paid_until>today()?s.paid_until:today(),days);run('INSERT INTO payments(user_id,amount,reference,paid_until,at) VALUES(?,?,?,?,?)',s.id,amount,ref,until,now());run('UPDATE users SET paid_until=?,enabled=1 WHERE id=?',until,s.id);return{ok:true,until}}
 if(p==='admin/reset'&&m==='POST'){const s=school(),pw=crypto.randomBytes(6).toString('base64url');run('UPDATE users SET pass=? WHERE id=?',hash(pw),s.id);run('DELETE FROM sessions WHERE user_id=?',s.id);return{password:pw}}
 if(p==='admin/resolve'&&m==='POST'){run('UPDATE issues SET resolved=1 WHERE id=?',+b.id);return{ok:true}}
 if(p==='admin/config'&&m==='PUT'){for(const k of Object.keys(DEFAULTS))if(b[k]!==undefined)run('UPDATE config SET value=? WHERE key=?',String(b[k]).slice(0,30),k);return{ok:true}}
 throw new Fail(404,'Not found')}

// Only these files are ever served to browsers
const PUBLIC=['index.html','admin.html','admin.js','app.js','boot.js','common.js','engine.js','sample.js','style.css'];
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'");
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');if(PROD)res.setHeader('Strict-Transport-Security','max-age=31536000');
 let url;try{url=new URL(req.url,'http://x');
  if(url.pathname.startsWith('/api/')){const out=await api(req,res,url);res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(out))}
  const name=url.pathname==='/'?'index.html':url.pathname==='/admin'?'admin.html':url.pathname.slice(1);
  const file=path.join(__dirname,name);
  if(!PUBLIC.includes(name)||!fs.existsSync(file))throw new Fail(404,'Not found');
  res.writeHead(200,{'Content-Type':TYPES[path.extname(file)]+'; charset=utf-8'});res.end(fs.readFileSync(file))
 }catch(e){const code=e instanceof Fail?e.code:500;if(code===500){console.error(e);logIssue(userOf(req)?.id,'server',e.message,`${req.method} ${url?.pathname}\n${e.stack}`)}
  if(!res.headersSent){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify({error:code===500?'Something went wrong. It has been reported.':e.message}))}}});
if(require.main===module)server.listen(PORT,()=>console.log('Timetable Builder on http://localhost:'+PORT));
module.exports={server};
