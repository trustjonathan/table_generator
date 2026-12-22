// Sign in, then load the builder
const main=document.getElementById('main');
const load=src=>new Promise((ok,no)=>{const s=h('script',{src});s.onload=ok;s.onerror=no;document.body.append(s)});
addEventListener('error',e=>window.BOOT&&api('issue','POST',{message:e.message,detail:`${e.filename}:${e.lineno}`}).catch(()=>{}));
addEventListener('unhandledrejection',e=>window.BOOT&&api('issue','POST',{message:String(e.reason)}).catch(()=>{}));
function authForm(signup){const f={};const field=(k,label,type='text')=>h('label',{style:'display:block;margin-bottom:8px'},label,h('br'),f[k]=h('input',{type,style:'width:100%',required:true,minlength:k==='password'&&signup?8:false}));
 const err=h('div',{style:'color:#d93025;margin:6px 0'});
 main.replaceChildren(h('form',{class:'card',style:'max-width:380px;margin:auto',onsubmit:async e=>{e.preventDefault();try{const r=await api(signup?'signup':'login','POST',Object.fromEntries(Object.entries(f).map(([k,i])=>[k,i.value])));if(r.role==='admin')location.href='/admin';else location.reload()}catch(x){err.textContent=x.message}}},
  h('h2',{},signup?'Create your school account':'Sign in'),signup?[field('school','School name'),field('phone','Phone number','tel')]:null,field('email','Email','email'),field('password','Password','password'),err,
  h('button',{class:'go',style:'width:100%'},signup?'Start free trial':'Sign in'),h('p',{},h('a',{href:'#',onclick:e=>{e.preventDefault();authForm(!signup)}},signup?'I already have an account':'New school? Create an account'))))}
(async()=>{try{const me=await api('me');if(me.role==='admin'){location.href='/admin';return}window.BOOT=me;theme(me.theme);await load('engine.js');await load('sample.js');await load('app.js')}
 catch(e){if(e.status===401)authForm(false);else main.textContent='Could not load. Check your connection and refresh.'}})();
