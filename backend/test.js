const assert=require('assert'),B=process.env.API||'http://localhost:3000/api/';
let token,inbox='';require('http').createServer((q,r)=>{let b='';q.on('data',d=>b+=d).on('end',()=>{if(q.url.includes('generate'))return r.end(JSON.stringify({candidates:[{content:{parts:[{text:'{"reply":"ok","ids":[1,5,999]}'}]}}]}));inbox=b;r.end('{}')})}).listen(4010).unref();
const call=async(p,body)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:body&&JSON.stringify(body)});return [r.status,await r.json()]};
(async()=>{
 assert.equal((await call('products'))[0],401);
 const user={id:`t${Date.now()}@x.com`,password:'secret123'};
 if(process.env.MOCK_MAIL){
  assert.equal((await call('register',user))[1].verify,true);
  assert.equal((await call('register',{...user,code:'000000'}))[0],400);
  assert.equal((await call('register',{...user,code:inbox.match(/code is (\d{6})/)[1]}))[0],200);
 } else assert.equal((await call('register',user))[0],200);
 assert.equal((await call('register',user))[0],process.env.MOCK_MAIL?200:409);
 assert.equal((await call('login',{...user,password:'wrongpass1'}))[0],401);
 token=(await call('login',user))[1].token;
 const [,d]=await call('products?q=8900000000012');
 assert.equal(d.length,1);assert.deepEqual(d[0].listings.map(l=>l.total),[2398,2448]);
 assert.equal((await call('history'))[1][0].term,'8900000000012');
 assert.equal((await call('parse-url',{url:'https://www.amazon.in/dp/B000000000'}))[1].id,'B000000000');
 assert.equal((await call('parse-url',{url:'http://169.254.169.254/'}))[0],422);
 if(!process.env.GEMINI_API_KEY) assert.equal((await call('ai',{message:'hi'}))[0],503);
 assert.equal((await call('save',{id:1}))[1].saved,true);
 assert.deepEqual((await call('products?q=paracetamol'))[1].map(p=>p.strength),['500 mg','650 mg']);
 assert.deepEqual((await call('product/5'))[1],[]);
 assert.equal((await call('product/1'))[1][0].name,'Pulse 500 headphones');
 assert.equal((await call('recent'))[1].length,2);
 if(process.env.MOCK_MAIL){
  assert.deepEqual((await call('ai',{message:'hi'}))[1].cards.map(c=>c.id),[1]);
  assert.equal((await call('chat'))[1].length,2);
  assert((await call('products?q=kettle'))[1][0].listings.some(l=>l.store==='Feed Test Store'));
 }
 await call('logout',{});assert.equal((await call('products'))[0],401);
 if(process.env.MOCK_MAIL){
  await call('forgot',{email:user.id});const code=inbox.match(/code is (\d{6})/)[1];
  const reset=code=>call('reset',{email:user.id,code,password:'newsecret1'});
  assert.equal((await reset('000000'))[0],400);assert.equal((await reset(code))[0],200);assert.equal((await reset(code))[0],400);
  assert.equal((await call('login',{id:user.id,password:'newsecret1'}))[0],200);
 }
 assert.equal((await call('save',{id:999}))[0],401);
 token=(await call('login',{id:user.id,password:process.env.MOCK_MAIL?'newsecret1':user.password}))[1].token;
 assert.equal((await call('save',{id:999}))[0],404);
 assert(Array.isArray((await call('home'))[1].drops));
 const pw=process.env.MOCK_MAIL?'newsecret1':user.password;
 assert.equal((await call('account',{old:'nope',password:'another12'}))[0],400);
 assert.equal((await call('account',{old:pw,remove:true}))[0],200);
 assert.equal((await call('home'))[0],401);
 const bad={id:`b${Date.now()}@x.com`,password:'wrongpass1'};
 const hit=i=>fetch(B+'login',{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'10.0.0.'+i},body:JSON.stringify(bad)}).then(r=>r.status);
 for(let i=0;i<20;i++) assert.equal(await hit(i),401);
 assert.equal(await hit(99),429);
 const post=async(p,body,auth='',ip='10.1.0.1')=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-forwarded-for':ip,authorization:'Bearer '+auth},body:body&&JSON.stringify(body)});return [r.status,await r.json()]};
 assert.equal((await post('login',{...bad,website:'x'}))[0],400);
 if(process.env.MOCK_MAIL){
  const id=`o${Date.now()}@x.com`,u={id,password:'secret123'},code=()=>inbox.match(/code is (\d{6})/)[1];
  await post('register',u);const made=(await post('register',{...u,code:code()}))[1].token;assert(made);
  inbox='';assert.equal((await post('otp',{id:'nobody@x.com'}))[0],200);assert.equal(inbox,'');
  await post('otp',{id});await new Promise(r=>setTimeout(r,500));const k=code();
  const s=(await post('otp',{id,code:k}))[1].token;assert(s);assert.equal((await post('otp',{id,code:k}))[0],400);
  assert.equal((await post('admin/stats',null,s))[0],401);
  const bits=[...process.env.ADMIN_TOTP_SECRET].map(x=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(x).toString(2).padStart(5,'0')).join(''),m=Buffer.alloc(8);m.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const h=require('crypto').createHmac('sha1',Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)))).update(m).digest(),otp=String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1e6).padStart(6,'0');
  const a={email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD,code:otp},at=(await post('admin/login',a))[1].token;assert(at);
  assert.equal((await post('admin/login',a))[0],401);
  const uid=(await post('admin/stats',null,at))[1].users[0].id;
  await post('admin/user',{id:uid,action:'disable'},at);assert.equal((await post('home',null,s))[0],401);assert.equal((await post('login',u))[0],403);
  await post('admin/user',{id:uid,action:'delete'},at);await post('admin/logout',{},at);assert.equal((await post('admin/stats',null,at))[0],401);
 }
 console.log('API tests passed');
})().catch(e=>{console.error(e);process.exit(1)});
