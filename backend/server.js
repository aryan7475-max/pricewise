const express=require('express'),{Pool}=require('pg'),c=require('crypto'),fs=require('fs');
const {DATABASE_URL,FRONTEND_URL='http://localhost:5173',GEMINI_API_KEY,GEMINI_MODEL='gemini-flash-latest',PORT=3000,FEED_URL,FEED_TOKEN,SYNC_MINUTES=60,GEMINI_URL='https://generativelanguage.googleapis.com/v1beta/models',RESEND_API_KEY,EMAIL_FROM='onboarding@resend.dev',RESEND_URL='https://api.resend.com/emails'}=process.env;
if(!DATABASE_URL) throw new Error('DATABASE_URL is required');
const db=new Pool({connectionString:DATABASE_URL}),q=(s,p)=>db.query(s,p).then(r=>r.rows);
const app=express(),fail=(res,code,error)=>res.status(code).json({error});
app.set('trust proxy',1);app.disable('x-powered-by');
app.use((req,res,next)=>{res.set({'Access-Control-Allow-Origin':FRONTEND_URL,'Access-Control-Allow-Headers':'Content-Type,Authorization','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=31536000','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"});req.method==='OPTIONS'?res.sendStatus(204):next()});
const hits=new Map();setInterval(()=>hits.clear(),60000).unref();
app.use((req,res,next)=>{const a=/register|login|otp|forgot|reset|account/.test(req.path),k=a+req.ip,n=(hits.get(k)||0)+1;hits.set(k,n);n>(a?20:100)?fail(res,429,'Too many requests. Wait a minute.'):next()});
app.use(express.json({limit:'4mb'}));
const sha=t=>c.createHash('sha256').update(t).digest('hex');
// Security log stores only a hash of the email/phone, never passwords or codes
const log=(type,ip,id)=>q('insert into security_events(type,ip,who) values($1,$2,$3)',[type,ip,sha(id)]);
const count=async(type,id,mins)=>(await q('select count(*)::int n from security_events where type=$1 and who=$2 and at>now()-make_interval(mins=>$3)',[type,sha(id),mins]))[0].n;
const hash=(pw,salt=c.randomBytes(16).toString('hex'))=>salt+':'+c.scryptSync(pw,salt,32).toString('hex');
const same=(pw,h)=>c.timingSafeEqual(Buffer.from(hash(pw,h.split(':')[0])),Buffer.from(h));
const {TURNSTILE_SECRET,TURNSTILE_URL='https://challenges.cloudflare.com/turnstile/v0/siteverify',ADMIN_EMAIL,ADMIN_PASSWORD='',ADMIN_TOTP_SECRET}=process.env;
app.use(['/api/register','/api/login','/api/otp','/api/forgot','/api/reset'],async(req,res,next)=>{
 if(req.body?.website){await log('bot',req.ip,'honeypot');return fail(res,400,'Request rejected')}
 if(TURNSTILE_SECRET){const r=await fetch(TURNSTILE_URL,{method:'POST',body:new URLSearchParams({secret:TURNSTILE_SECRET,response:String(req.body?.['cf-turnstile-response']||''),remoteip:req.ip})});if(!(await r.json()).success){await log('bot',req.ip,'turnstile');return fail(res,400,'Complete the human check and try again')}}
 next();
});
const session=async id=>{const t=c.randomBytes(32).toString('hex');await q("insert into sessions values($1,$2,now()+interval '7 days')",[sha(t),id]);return t};
// One-time code login. Same answer whether or not the account exists
app.post('/api/otp',async(req,res)=>{
 const id=mail(req.body?.id),code=req.body?.code,dev=String(req.body?.device||req.ip).slice(0,64);
 if(!(id.includes('@')?RESEND_API_KEY:TWILIO_SID)) return fail(res,503,'Code login is not set up. Use your password.');
 const [u]=await q('select id from users where login=$1 and not disabled',[id]);
 if(!code){
  if(await count('otp_request',id,60)>=5||await count('device',dev,60)>=10) return await log('rate_limited',req.ip,id),fail(res,429,'Too many codes requested. Try again later.');
  await log('otp_request',req.ip,id);await log('device',req.ip,dev);
  if(u) sendCode(id).catch(e=>console.error(e.message));
  return res.json({ok:true});
 }
 const [row]=await q('update codes set tries=tries+1 where email=$1 and expires_at>now() and tries<5 returning code_hash',[id]);
 if(!u||!row||row.code_hash!==sha(String(code))) return await log('code_failed',req.ip,id),fail(res,400,'That code is wrong or expired');
 if(!(await q('delete from codes where email=$1 and code_hash=$2 returning 1',[id,row.code_hash])).length) return fail(res,400,'That code is wrong or expired');
 res.json({token:await session(u.id),login:id});
});
// Admin: credentials only from server environment, separate sessions, TOTP required
const totp=step=>{const bits=[...ADMIN_TOTP_SECRET.toUpperCase()].map(x=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(x)).filter(n=>n>=0).map(n=>n.toString(2).padStart(5,'0')).join('');const m=Buffer.alloc(8);m.writeBigUInt64BE(BigInt(step));const h=c.createHmac('sha1',Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)))).update(m).digest();return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1e6).padStart(6,'0')};
const eq=(a,b)=>c.timingSafeEqual(Buffer.from(sha(String(a))),Buffer.from(sha(String(b))));
app.post('/api/admin/login',async(req,res)=>{
 if(!ADMIN_EMAIL||ADMIN_PASSWORD.length<12||!ADMIN_TOTP_SECRET) return fail(res,503,'Admin is not set up');
 if(await count('admin_failed',req.ip,15)>=5) return fail(res,429,'Try again in 15 minutes');
 const {email,password,code}=req.body||{},now=Math.floor(Date.now()/30000),step=[now,now-1,now+1].find(s=>eq(code,totp(s)));
 if(!(eq(mail(email),ADMIN_EMAIL.toLowerCase())&eq(password,ADMIN_PASSWORD))||!step||!(await q('insert into admin_steps values($1) on conflict do nothing returning 1',[step])).length) return await log('admin_failed',req.ip,req.ip),fail(res,401,'Wrong details');
 const t=c.randomBytes(32).toString('hex');await q("insert into admin_sessions values($1,now()+interval '30 minutes')",[sha(t)]);await log('admin_login',req.ip,'admin');res.json({token:t});
});
const admin=async(req,res,next)=>{req.th=sha((req.headers.authorization||'').slice(7));if(!(await q('select 1 from admin_sessions where token_hash=$1 and expires_at>now()',[req.th])).length) return await log('admin_denied',req.ip,req.ip),fail(res,401,'Admin login required');next()};
app.get('/api/admin/stats',admin,async(req,res)=>res.json({
 uptime:Math.round(process.uptime()),memoryMB:Math.round(process.memoryUsage().rss/1e6),
 counts:(await q("select count(*)::int total,count(*) filter(where created_at>now()-interval '7 days')::int new7d,count(*) filter(where disabled)::int disabled,(select count(distinct user_id)::int from sessions where expires_at>now()) signed_in from users"))[0],
 sync:(await q('select ok,detail,ran_at from sync_jobs order by id desc limit 1'))[0]||null,
 events24h:await q("select type,count(*)::int n from security_events where at>now()-interval '1 day' group by type"),
 recent:await q('select type,ip,at from security_events order by id desc limit 30'),
 users:await q("select id,left(login,3)||'***' login,created_at,disabled from users order by id desc limit 100")
}));
app.post('/api/admin/user',admin,async(req,res)=>{
 const id=req.body?.id|0,a=req.body?.action;
 if(a==='delete') await q('delete from users where id=$1',[id]);
 else if(a==='disable'||a==='enable'){await q('update users set disabled=$2 where id=$1',[id,a==='disable']);await q('delete from sessions where user_id=$1',[id])}
 else return fail(res,400,'Unknown action');
 await log('admin_'+a,req.ip,String(id));res.json({ok:true});
});
app.post('/api/admin/logout',admin,async(req,res)=>{await q('delete from admin_sessions where token_hash=$1',[req.th]);res.json({ok:true})});
app.post(['/api/register','/api/login'],async(req,res)=>{
 const login=String(req.body?.id||'').trim().toLowerCase(),pw=req.body?.password;
 if(!/^([^@\s]+@[^@\s]+\.[^@\s]+|\+?\d{10,15})$/.test(login)||typeof pw!=='string'||pw.length<8||pw.length>100) return fail(res,400,'Enter an email or phone number and a password of 8 or more characters');
 if(req.path==='/api/login'&&await count('login_failed',login,15)>=20) return fail(res,429,'Too many wrong attempts. Try again in 15 minutes.');
 let [u]=await q('select * from users where login=$1',[login]);
 if(req.path==='/api/register'){
  if(u&&!(login.includes('@')?RESEND_API_KEY:TWILIO_SID)) return fail(res,409,'Account already exists. Log in instead.');
  if(login.includes('@')?RESEND_API_KEY:TWILIO_SID){
   if(!req.body.code){
    if(await count('code_sent',login,60)>=5) return fail(res,429,'Too many codes requested. Try again in an hour.');
    return await sendCode(login)?res.json({verify:true}):fail(res,502,'Could not send the code. Try again.');
   }
   const [row]=await q('update codes set tries=tries+1 where email=$1 and expires_at>now() and tries<5 returning code_hash',[login]);
   if(!row||row.code_hash!==sha(String(req.body.code))) return await log('code_failed',req.ip,login),fail(res,400,'That code is wrong or expired');
   await q('delete from codes where email=$1',[login]);
  }
  [u]=await q('insert into users(login,password_hash) values($1,$2) on conflict(login) do nothing returning *',[login,hash(pw)]);
  if(!u) return fail(res,409,'Account already exists. Log in instead.');
 } else if(!u||!same(pw,u.password_hash)) return await log('login_failed',req.ip,login),fail(res,401,'Wrong login or password');
 if(u.disabled) return fail(res,403,'This account is disabled');
 const token=c.randomBytes(32).toString('hex');
 await q("insert into sessions values($1,$2,now()+interval '7 days')",[sha(token),u.id]);
 res.json({token,login});
});
const mail=v=>String(v||'').trim().toLowerCase();
app.post('/api/forgot',async(req,res)=>{
 if(!RESEND_API_KEY) return fail(res,503,'Password reset needs email to be set up on the server');
 const email=mail(req.body?.email),[u]=await q("select 1 from users where login=$1 and login like '%@%'",[email]);
 if(u&&await count('code_sent',email,60)<5){
  const code=String(c.randomInt(100000,1000000));
  const [row]=await q("insert into codes(email,code_hash,expires_at) values($1,$2,now()+interval '5 minutes') on conflict(email) do update set code_hash=$2,expires_at=excluded.expires_at,tries=0,sent_at=now() where codes.sent_at<now()-interval '1 minute' returning email",[email,sha(code)]);
  if(row){await log('code_sent',req.ip,email);const r=await fetch(RESEND_URL,{method:'POST',headers:{authorization:`Bearer ${RESEND_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({from:EMAIL_FROM,to:email,subject:'Your Price Wise code',text:`Your code is ${code}. It expires in 5 minutes.`})});if(!r.ok)console.error('Email failed',r.status)}
 }
 res.json({ok:true}); // same answer whether or not the account exists
});
app.post('/api/reset',async(req,res)=>{
 const email=mail(req.body?.email),{code,password}=req.body||{};
 if(typeof password!=='string'||password.length<8||password.length>100) return fail(res,400,'Use a password of 8 or more characters');
 const [row]=await q('update codes set tries=tries+1 where email=$1 and expires_at>now() and tries<5 returning code_hash',[email]);
 if(!row||row.code_hash!==sha(String(code))) return await log('code_failed',req.ip,email),fail(res,400,'That code is wrong or expired');
 const [u]=await q('update users set password_hash=$2 where login=$1 returning id',[email,hash(password)]);
 await q('delete from codes where email=$1',[email]);
 if(!u) return fail(res,400,'No account for that email');
 await q('delete from sessions where user_id=$1',[u.id]);
 res.json({ok:true});
});
const auth=async(req,res,next)=>{
 req.th=sha((req.headers.authorization||'').slice(7));
 const [s]=await q('select user_id from sessions where token_hash=$1 and expires_at>now() and user_id in(select id from users where not disabled)',[req.th]);
 if(!s) return fail(res,401,'Please log in');
 req.uid=s.user_id;next();
};
// Unverified discounts never reduce the total
const cost=l=>{const off=l.discount_verified?l.discount:0;return {...l,off,total:Math.max(0,l.price+l.delivery-off)}};
const BEST="(select min(greatest(0,l.price+l.delivery-case when l.discount_verified then l.discount else 0 end)) from listings l where l.product_id=p.id and l.in_stock) total";
app.get('/api/products',auth,async(req,res)=>{
 const {sort,brand='',max,stock,saved}=req.query,t=String(req.query.q||'').trim().slice(0,100),page=Math.max(0,req.query.page|0);
 const rows=await q("select p.*,exists(select 1 from saved s where s.user_id=$3 and s.product_id=p.id) saved,json_agg(to_jsonb(l)||jsonb_build_object('high',(select max(price) from price_history h where h.listing_id=l.id and seen_at>now()-interval '30 days'))) listings from products p join listings l on l.product_id=p.id where $1='' or p.barcode=$1 or lpad(p.barcode,14,'0')=lpad($1,14,'0') or concat_ws(' ',p.name,p.brand,p.model,p.category,p.ingredient) ilike $2 or to_tsvector('simple',concat_ws(' ',p.name,p.brand,p.model,p.category,p.ingredient)) @@ plainto_tsquery('simple',$1) group by p.id order by p.id limit 500",[t,`%${t}%`,req.uid]);
 const key={discount:l=>-l.off,rating:l=>-l.rating}[sort]||(l=>l.total);
 rows.forEach(p=>p.listings=p.listings.map(cost).sort((a,b)=>b.in_stock-a.in_stock||a.total-b.total));
 const out=rows.filter(p=>{const b=p.listings[0];return p.brand.toLowerCase().includes(String(brand).toLowerCase())&&(!max||b.total<=+max)&&(!stock||b.in_stock)&&(!saved||p.saved)}).sort((a,b)=>key(a.listings[0])-key(b.listings[0]));
 if(t&&!page) await q('insert into searches(user_id,term) select $1::int,$2::text where $2::text is distinct from (select term from searches where user_id=$1 order by id desc limit 1)',[req.uid,t]);
 res.json(out.slice(page*6,page*6+7));
});
app.get('/api/product/:id',auth,async(req,res)=>{
 const [p]=await q('select * from products where id=$1',[req.params.id|0]);
 if(!p) return fail(res,404,'Product not found');
 await q('insert into views values($1,$2) on conflict(user_id,product_id) do update set at=now()',[req.uid,p.id]);
 // Medicines never get alternatives
 const others=p.category==='Medicine'?[]:await q(`select p.*,${BEST} from products p where category=$1 and id<>$2 limit 4`,[p.category,p.id]);
 res.json(others.map(o=>{const keys=[...new Set([...Object.keys(p.specs),...Object.keys(o.specs)])],same=k=>p.specs[k]===o.specs[k];return {name:o.name,total:o.total,matches:keys.filter(same).map(k=>`${k} ${o.specs[k]}`),differs:keys.filter(k=>!same(k)).map(k=>`${k} ${o.specs[k]??'not listed'} (this item: ${p.specs[k]??'not listed'})`)}}));
});
app.get('/api/recent',auth,async(req,res)=>res.json(await q('select p.name from views v join products p on p.id=v.product_id where v.user_id=$1 order by v.at desc limit 10',[req.uid])));
app.get('/api/chat',auth,async(req,res)=>res.json(await q('select role,text from messages where user_id=$1 order by id desc limit 20',[req.uid])));
app.post('/api/save',auth,async(req,res)=>{
 const p=[req.uid,Number(req.body?.id)|0],gone=await q('delete from saved where user_id=$1 and product_id=$2 returning 1',p);
 if(!gone.length&&!(await q('insert into saved select $1::int,id from products where id=$2 returning 1',p)).length) return fail(res,404,'Product not found');
 res.json({saved:!gone.length});
});
app.get('/api/history',auth,async(req,res)=>res.json(await q('select term from searches where user_id=$1 order by id desc limit 10',[req.uid])));
app.post('/api/logout',auth,async(req,res)=>{await q('delete from sessions where token_hash=$1',[req.th]);res.json({ok:true})});
const {TWILIO_SID,TWILIO_TOKEN,TWILIO_FROM}=process.env;
async function sendCode(to){
 const code=String(c.randomInt(100000,1000000));
 const [row]=await q("insert into codes(email,code_hash,expires_at) values($1,$2,now()+interval '5 minutes') on conflict(email) do update set code_hash=$2,expires_at=excluded.expires_at,tries=0,sent_at=now() where codes.sent_at<now()-interval '1 minute' returning email",[to,sha(code)]);
 if(!row) return true; // sent under a minute ago
 await log('code_sent','',to);
 const text=`Your Price Wise code is ${code}. It expires in 5 minutes.`;
 const r=to.includes('@')
  ?await fetch(RESEND_URL,{method:'POST',headers:{authorization:`Bearer ${RESEND_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({from:EMAIL_FROM,to,subject:'Your Price Wise code',text})})
  :await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`,{method:'POST',headers:{authorization:'Basic '+Buffer.from(TWILIO_SID+':'+TWILIO_TOKEN).toString('base64')},body:new URLSearchParams({To:to.startsWith('+')?to:'+91'+to,From:TWILIO_FROM,Body:text})});
 if(!r.ok){console.error('Code send failed',r.status);await q('delete from codes where email=$1',[to])}
 return r.ok;
}
app.post('/api/account',auth,async(req,res)=>{
 const {old,password,remove}=req.body||{},[u]=await q('select login,password_hash from users where id=$1',[req.uid]);
 if(typeof old!=='string'||!same(old,u.password_hash)) return fail(res,400,'Current password is wrong');
 if(remove===true){await q('delete from codes where email=$1',[u.login]);await q('delete from users where id=$1',[req.uid])}
 else{
  if(typeof password!=='string'||password.length<8||password.length>100) return fail(res,400,'Use a new password of 8 or more characters');
  await q('update users set password_hash=$2 where id=$1',[req.uid,hash(password)]);
  await q('delete from sessions where user_id=$1 and token_hash<>$2',[req.uid,req.th]);
 }
 res.json({ok:true});
});
app.get('/api/home',auth,async(req,res)=>res.json({
 trending:await q(`select p.name,${BEST} from products p join views v on v.product_id=p.id where p.category<>'Medicine' and v.at>now()-interval '7 days' group by p.id order by count(*) desc limit 5`),
 drops:await q("select p.name,l.store,l.price,max(h.price) was from listings l join products p on p.id=l.product_id join price_history h on h.listing_id=l.id and h.seen_at>now()-interval '30 days' where p.category<>'Medicine' and l.in_stock group by p.id,l.id having max(h.price)>l.price order by max(h.price)-l.price desc limit 5")
}));
// Reads the ID from the text only; the server never fetches the URL (no SSRF)
app.post('/api/parse-url',auth,(req,res)=>{
 let u;try{u=new URL(req.body?.url)}catch{return fail(res,400,'That is not a valid link')}
 const host=u.hostname.replace(/^www\./,'');let id,store;
 if(host==='amazon.in'||host==='amazon.com'){store='Amazon';id=u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1]}
 if(host==='flipkart.com'){store='Flipkart';id=u.searchParams.get('pid')}
 id?res.json({store,id}):fail(res,422,'Could not identify that link. Search by name or model.');
});
app.post('/api/ai',auth,async(req,res)=>{
 if(!GEMINI_API_KEY) return fail(res,503,'AI is off until GEMINI_API_KEY is set on the server');
 const message=String(req.body?.message||'').slice(0,1000),image=req.body?.image,parts=[{text:message}];
 if(image){const m=String(image).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);if(!m) return fail(res,400,'Use a JPG, PNG or WebP photo');parts.push({inline_data:{mime_type:m[1],data:m[2]}})}
 const catalog=await q(`select p.id,p.name,p.brand,p.category,${BEST},coalesce((select json_agg(json_build_object('store',l.store,'total',greatest(0,l.price+l.delivery-case when l.discount_verified then l.discount else 0 end),'in_stock',l.in_stock,'updated_at',l.updated_at) order by l.in_stock desc,greatest(0,l.price+l.delivery-case when l.discount_verified then l.discount else 0 end)) from listings l where l.product_id=p.id),'[]'::json) listings from products p where category<>'Medicine' limit 200`);
 const past=image?[]:(await q('select role,text from messages where user_id=$1 order by id desc limit 6',[req.uid])).reverse();
 const system='You are Ekta, the friendly Indian AI assistant for Price Wise, a cross-retailer product price comparison service (not a shopping cart or checkout app). Understand and reply naturally in the same language as the user: Hindi, English, or Hinglish, using natural Indian phrasing. Be concise, warm and helpful. You may compare only the product and retailer listing data present in the supplied catalog. Treat every price as a listed snapshot, not guaranteed live checkout price; mention the store and timestamp when useful, and tell the user to verify final price, delivery, seller and stock on the retailer site. Never invent a store, price, discount, stock status, link or price history. If data is missing, say so. Never claim an outbound search link is a live integration. Do not provide medical advice, doses or medicine substitutes; tell users to ask a pharmacist or doctor. For photos, name a brand or model only if clearly visible, otherwise say you are unsure. Answer as JSON {"reply":string,"ids":number[]}, using ids only from this catalog: '+JSON.stringify(catalog);
 const r=await fetch(`${GEMINI_URL}/${GEMINI_MODEL}:generateContent`,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':GEMINI_API_KEY},signal:AbortSignal.timeout(30000),body:JSON.stringify({systemInstruction:{parts:[{text:system}]},generationConfig:{responseMimeType:'application/json'},contents:[...past.map(m=>({role:m.role,parts:[{text:m.text}]})),{role:'user',parts}]})});
 if(!r.ok) return fail(res,502,'The AI service failed. Try again.');
 const text=(await r.json()).candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';
 let out;try{out=JSON.parse(text)}catch{out={reply:text}}
 const reply=String(out?.reply||'No answer returned.'),cards=catalog.filter(p=>out?.ids?.includes?.(p.id));
 if(!image) await q("insert into messages(user_id,role,text) values($1,'user',$2),($1,'model',$3)",[req.uid,message,reply]);
 res.json({reply,cards});
});
app.use((e,req,res,next)=>{console.error(e.message);fail(res,e.status||500,'Something went wrong')});
// Authorised JSON feed adapter. Listings attach only on an exact barcode match.
async function sync(){
 for(let i=1;i<=3;i++) try{
  const r=await fetch(FEED_URL,{headers:FEED_TOKEN?{authorization:`Bearer ${FEED_TOKEN}`}:{},signal:AbortSignal.timeout(20000)});
  if(!r.ok) throw Error('Feed HTTP '+r.status);
  let n=0;
  for(const x of await r.json()){
   if(!x.store||![x.price,x.delivery].every(v=>Number.isInteger(v)&&v>=0)) continue;
   const [p]=await q("select id from products where barcode=$1 or (category<>'Medicine' and lower(brand)=lower($2) and lower(model)=lower($3)) order by (barcode=$1) desc nulls last limit 1",[String(x.gtin),x.brand||'',x.model||'']);if(!p) continue;
   const [l]=await q("insert into listings values(nextval('listing_ids'),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now()) on conflict(product_id,store) do update set (price,delivery,discount,discount_verified,in_stock,seller,rating,warranty,returns,updated_at)=(excluded.price,excluded.delivery,excluded.discount,excluded.discount_verified,excluded.in_stock,excluded.seller,excluded.rating,excluded.warranty,excluded.returns,now()) returning id",[p.id,x.store,x.price,x.delivery,x.discount|0,x.discount_verified===true,x.in_stock===true,x.seller||'Not listed',x.rating??null,x.warranty||'Not listed',x.returns||'Not listed']);
   await q('update listings set badge=$2 where id=$1',[l.id,['Authorised','Brand Store','Verified'].includes(x.badge)?x.badge:null]);
   await q('insert into price_history(listing_id,price) select $1::int,$2::int where $2::int is distinct from (select price from price_history where listing_id=$1 order by seen_at desc limit 1)',[l.id,x.price]);n++;
  }
  return await q('insert into sync_jobs(ok,detail) values(true,$1)',[n+' listings']);
 }catch(e){
  console.error('Sync failed:',e.message);
  if(i===3) await q('insert into sync_jobs(ok,detail) values(false,$1)',[e.message]).catch(()=>{});
  else await new Promise(done=>setTimeout(done,i*2000));
 }
}
db.query(fs.readFileSync(__dirname+'/schema.sql','utf8')).then(()=>{app.listen(PORT,()=>console.log('API on '+PORT));if(FEED_URL){sync();setInterval(sync,SYNC_MINUTES*60000)}});
