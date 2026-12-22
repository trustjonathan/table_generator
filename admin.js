let tab='Schools',D,msg='';const main=document.getElementById('main'),nav=document.getElementById('nav');
const when=t=>t?new Date(t).toLocaleString('en-GB',{timeZone:'Africa/Kampala',dateStyle:'medium',timeStyle:'short'}):'never';
async function refresh(){try{D=await api('admin/overview');draw()}catch(e){if(e.status===401||e.status===403)location.href='/';else{msg=e.message;draw()}}}
const act=async(path,body,method='POST')=>{try{const r=await api(path,method,body);msg=r.password?'New password (copy it now): '+r.password:'Saved.';await refresh()}catch(e){msg=e.message;draw()}};
function school(s){const amount=h('input',{type:'number',placeholder:'Amount (UGX)',value:D.config.price}),ref=h('input',{placeholder:'Transaction ID'}),days=h('input',{type:'number',value:90,style:'width:80px'});
 return h('div',{class:'card'},h('div',{class:'row'},h('b',{},s.school),h('span',{class:'tag '+(s.active?'ok':'bad')},s.active?'Active':s.enabled?'Expired':'Turned off'),s.online?h('span',{class:'tag ok'},'Online now'):null),
  h('div',{class:'mute'},`${s.email} · ${s.phone} · paid until ${s.paid_until||'never'} · last login ${when(s.last_login)}`),
  h('div',{class:'row'},btn(s.enabled?'Turn off':'Turn on',()=>act('admin/toggle',{id:s.id,enabled:!s.enabled})),btn('Reset password',()=>act('admin/reset',{id:s.id}))),
  h('details',{},h('summary',{},'Record a payment'),h('div',{class:'row'},amount,ref,days,h('small',{},'days'),btn('Confirm payment',()=>act('admin/payment',{id:s.id,amount:amount.value,reference:ref.value,days:days.value}),'go'))))}
function draw(){if(!D)return;const n={Schools:D.schools.length,Issues:D.issues.length,Payments:D.payments.length};
 nav.replaceChildren(...['Schools','Issues','Payments','Settings'].map(t=>btn(t+(n[t]!==undefined?` (${n[t]})`:''),()=>{tab=t;msg='';draw()},t===tab?'on':'')),btn('Sign out',async()=>{await api('logout','POST');location.href='/'}));
 let body;
 if(tab==='Schools')body=[h('div',{class:'card'},`${D.schools.filter(s=>s.online).length} online · ${D.schools.filter(s=>s.active).length} active · ${D.schools.filter(s=>!s.active).length} unpaid or off`),...D.schools.map(school)];
 if(tab==='Issues')body=D.issues.length?D.issues.map(i=>h('div',{class:'card'},h('b',{},i.message),h('div',{class:'mute'},`${i.source} · ${i.school||'no account'} · ${when(i.at)}`),i.detail?h('details',{},h('summary',{},'Details'),h('pre',{},i.detail)):null,btn('Mark fixed',()=>act('admin/resolve',{id:i.id})))):[h('p',{},'No open issues.')];
 if(tab==='Payments')body=D.payments.length?D.payments.map(p=>h('div',{class:'card'},h('b',{},`${p.school}: UGX ${p.amount.toLocaleString()}`),h('div',{class:'mute'},`${p.reference} · covers until ${p.paid_until} · ${when(p.at)}`))):[h('p',{},'No payments yet.')];
 if(tab==='Settings'){const f={},row=(k,l)=>h('label',{style:'display:block;margin-bottom:8px'},l,h('br'),f[k]=h('input',{value:D.config[k]}));
  body=[h('div',{class:'card'},row('pay_number','Payment number'),row('price','Price per term (UGX)'),row('trial_days','Free trial days'),row('remind_days','Remind this many days before expiry'),btn('Save',()=>act('admin/config',Object.fromEntries(Object.entries(f).map(([k,i])=>[k,i.value])),'PUT'),'go'))]}
 main.replaceChildren(...[msg?h('div',{class:'card alert'},msg):null,...body].filter(Boolean))}
refresh();setInterval(()=>{if(!document.querySelector('details[open]')&&tab!=='Settings')refresh()},30000);
