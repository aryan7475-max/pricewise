const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s),esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),rs=n=>'₹'+Number(n).toLocaleString('en-IN');
const say=t=>$('#msg').textContent=t,store=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch{}};
let token=store('token'),mode='search',onlySaved=false,last='',currentView='login';
const mark=v=>$$('nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
const theme=t=>{document.documentElement.dataset.theme=t;store('theme',t)};
theme(store('theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'));
$('#theme').onclick=()=>{theme(document.documentElement.dataset.theme==='dark'?'light':'dark');closePopovers()};

async function api(path,body){
  const r=await fetch(API+'/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:body&&JSON.stringify(body)}).catch(()=>{throw Error('Cannot reach the server')});
  const d=await r.json().catch(()=>({error:'Server error. Try again in a minute.'}));
  if(!r.ok){if(r.status===401&&token)show('login');throw Error(d.error)}
  return d;
}
const run=f=>async e=>{e?.preventDefault();say('');try{await f(e)}catch(x){say(x.message)}};

function closePopovers(){
  $('#notif-panel').hidden=true;
  $('#profile-menu').hidden=true;
  $('#notif-btn').setAttribute('aria-expanded','false');
  $('#profile-shortcut').setAttribute('aria-expanded','false');
}
document.addEventListener('click',e=>{
  if(!e.target.closest('.top-actions'))closePopovers();
});

function updateEktaPlacement(){
  const onHomePage=currentView==='home'&&!onlySaved;
  const banner=$('#ekta-banner');
  const floatBtn=$('#ekta-float');
  if(banner)banner.hidden=!onHomePage;
  // Large banner ONLY on homepage; compact floating button on ALL other pages (except login & full-screen Ekta chat)
  const hideFloat=currentView==='login'||currentView==='style'||onHomePage;
  if(floatBtn)floatBtn.hidden=hideFloat;
}

function show(v){
  if(v==='login'){token='';store('token','');$('#login').reset();setAuth('login');closePopovers()}
  currentView=v;
  for(const id of ['login','home','style','me'])$('#'+id).hidden=id!==v;
  $('nav').hidden=v==='login'||v==='style';
  $('#topbar').hidden=v==='login'||v==='style';
  const dealsSec=$('#best-deals-section');
  if(dealsSec)dealsSec.hidden=onlySaved||!!last;
  const heading=$('#list-heading');
  if(heading)heading.textContent=onlySaved?'Saved / Wishlist':(last?`Results for “${last}”`:'Compare Store Prices');
  updateEktaPlacement();
  mark(onlySaved?'saved':(v==='compare'?'home':v));
}

let pg=0,cam=null;
const SHOPS={Amazon:'amazon.in/s?k=',Flipkart:'flipkart.com/search?q=',Myntra:'myntra.com/',Meesho:'meesho.com/search?q=',Ajio:'ajio.com/search/?text=',JioMart:'jiomart.com/search?q=',Croma:'croma.com/searchB?q=','Reliance Digital':'reliancedigital.in/products?q=','Tata CLiQ':'tatacliq.com/search/?text=',Snapdeal:'snapdeal.com/search?keyword=',Nykaa:'nykaa.com/search/result/?q='};
const shops=name=>`<div class="down"><small>Search other stores (their prices are not fetched here)</small><br>${Object.entries(SHOPS).map(([s,u])=>`<a href="https://www.${u}${encodeURIComponent(name)}" target="_blank" rel="noopener">${s}</a>`).join(', ')}</div>`;

// Category catalog (real backend categories + standard shopping categories, deduplicated)
const CAT_ICONS={
  All:'🛍️',Electronics:'🎧',Shoes:'👟',Home:'🫖',Medicine:'💊',
  Mobiles:'📱',Laptops:'💻',Fashion:'👕',Footwear:'👟','Home & Kitchen':'🏠',
  'Beauty & Personal Care':'💄',Appliances:'🧺',Watches:'⌚',Accessories:'🎒',
  Grocery:'🛒','Sports & Fitness':'🏋️',Books:'📚',Toys:'🧸',
  Furniture:'🛋️','Health & Wellness':'🩺',Automotive:'🚗',Mobile:'📱'
};
const BASE_CATS=['All','Electronics','Shoes','Home','Medicine','Mobiles','Laptops','Fashion','Footwear','Home & Kitchen','Beauty & Personal Care','Appliances','Watches','Accessories','Grocery','Sports & Fitness','Books','Toys','Furniture','Health & Wellness','Automotive'];
let activeCat='All';
let knownCats=[...BASE_CATS];

function mergeCats(products){
  const lower=new Set(knownCats.map(c=>c.toLowerCase()));
  let changed=false;
  for(const p of products||[]){
    if(p.category&&!lower.has(String(p.category).toLowerCase())){
      knownCats.push(p.category);
      lower.add(String(p.category).toLowerCase());
      changed=true;
    }
  }
  if(changed)renderCategories();
}

function renderCategories(){
  const html=knownCats.map(c=>`<button type="button" class="cat${c===activeCat?' active':''}" data-c="${esc(c)}" role="tab" aria-selected="${c===activeCat}"><span class="cat-icon" aria-hidden="true">${CAT_ICONS[c]||'📦'}</span><span>${esc(c)}</span></button>`).join('');
  $('#cats').innerHTML=html+`<button type="button" class="cat" data-more="1"><span class="cat-icon" aria-hidden="true" style="color:var(--purple);font-size:1.3rem">⊞</span><span>More</span></button>`;
  $('#all-cats-grid').innerHTML=html;
}
renderCategories();

async function selectCategory(cat){
  activeCat=cat;
  onlySaved=false;
  $('#cats-sheet').hidden=true;
  renderCategories();
  show('home');
  await find(cat==='All'?'':cat);
  if(cat!=='All')$('#compare-anchor')?.scrollIntoView({behavior:'smooth',block:'start'});
}
$('#cats').onclick=run(async e=>{if(e.target.closest('button[data-more]')){$('#cats-sheet').hidden=false;return}const b=e.target.closest('button[data-c]');if(b)await selectCategory(b.dataset.c)});
$('#all-cats-grid').onclick=run(async e=>{const b=e.target.closest('button[data-c]');if(b)await selectCategory(b.dataset.c)});
$('#view-all-cats').onclick=()=>{$('#cats-sheet').hidden=false};
$('#cats-sheet-close').onclick=()=>{$('#cats-sheet').hidden=true};
$('#cats-sheet').onclick=e=>{if(e.target.id==='cats-sheet')$('#cats-sheet').hidden=true};

// Hero Carousel (3 slides)
let slideIdx=0,slideTimer=null;
function setSlide(i){
  slideIdx=(i+3)%3;
  $$('.hero-slide').forEach(el=>el.classList.toggle('active',+el.dataset.slide===slideIdx));
  $$('.hero-dot').forEach(el=>el.classList.toggle('active',+el.dataset.dot===slideIdx));
}
function startCarousel(){
  clearInterval(slideTimer);
  slideTimer=setInterval(()=>setSlide(slideIdx+1),6000);
}
$$('.hero-dot').forEach(d=>d.onclick=()=>{setSlide(+d.dataset.dot);startCarousel()});
startCarousel();

// Notifications (frontend-only panel driven by real /api/home data)
let notifItems=[];
function renderNotifs(){
  const sig=notifItems.map(n=>n.title+'|'+n.body).join(';;');
  const seenSig=store('notif_seen_sig')||'';
  const unreadCount=sig&&sig!==seenSig?notifItems.length:0;
  const badge=$('#notif-count');
  badge.textContent=unreadCount;
  badge.hidden=unreadCount===0;
  $('#notif-list').innerHTML=notifItems.length
    ? notifItems.map(n=>`<li class="notif-item${unreadCount?' unread':''}"><b>${esc(n.title)}</b><br>${esc(n.body)}<small>${esc(n.meta)}</small></li>`).join('')
    : `<li class="notif-item">No new price alerts right now.<small>Drops and trending items will appear here.</small></li>`;
}
$('#notif-btn').onclick=e=>{
  e.stopPropagation();
  const open=$('#notif-panel').hidden;
  closePopovers();
  $('#notif-panel').hidden=!open;
  $('#notif-btn').setAttribute('aria-expanded',String(open));
};
$('#notif-read').onclick=()=>{
  const sig=notifItems.map(n=>n.title+'|'+n.body).join(';;');
  store('notif_seen_sig',sig);
  renderNotifs();
};

// Profile Dropdown
$('#profile-shortcut').onclick=e=>{
  e.stopPropagation();
  const open=$('#profile-menu').hidden;
  closePopovers();
  $('#profile-menu').hidden=!open;
  $('#profile-shortcut').setAttribute('aria-expanded',String(open));
};
$('#menu-profile').onclick=()=>{
  closePopovers();
  onlySaved=false;
  show('me');
  loadProfileLists();
};
$('#menu-wishlist').onclick=run(async()=>{
  closePopovers();
  onlySaved=true;
  show('home');
  await find();
});
$('#menu-ekta').onclick=()=>{closePopovers();openEkta()};
$('#menu-logout').onclick=run(async()=>{closePopovers();shut();await api('logout',{});show('login')});

async function loadProfileLists(){
  run(async()=>{
    const li=(a,k)=>a.length?a.map(x=>`<li>${esc(x[k])}</li>`).join(''):'<li>Nothing here yet.</li>';
    $('#hist').innerHTML=li(await api('history'),'term');
    $('#seen').innerHTML=li(await api('recent'),'name');
  })();
}

// Feed & Notifications refresh
async function feed(){
  const d=await api('home');
  const box=(t,a,f,none)=>`<h2>${t}</h2>${a.length?`<ul>${a.map(x=>`<li>${f(x)}</li>`).join('')}</ul>`:`<p style="color:var(--muted);font-size:.84rem;margin:4px 0">${none}</p>`}`;
  $('#feed').innerHTML=
    box('Trending this week',d.trending,x=>`${esc(x.name)}${x.total==null?'':', from '+rs(x.total)}`,'Nothing viewed yet this week.')+
    box('Price drops',d.drops,x=>`${esc(x.name)} at ${esc(x.store)}: listed price ${rs(x.was)} to ${rs(x.price)}`,'No price drops in the last 30 days.');
  notifItems=[
    ...(d.drops||[]).map(x=>({title:'📉 Price drop',body:`${x.name} at ${x.store}: ${rs(x.was)} → ${rs(x.price)}`,meta:'From last 30 days history'})),
    ...(d.trending||[]).map(x=>({title:'🔥 Trending',body:`${x.name}${x.total==null?'':` — from ${rs(x.total)}`}`,meta:'Popular this week'}))
  ];
  renderNotifs();
}

// Helper to compute verified price stats (NEVER invents discounts)
function priceInfo(p){
  const listings=[...(p.listings||[])].sort((a,b)=>(b.in_stock?1:0)-(a.in_stock?1:0)||a.total-b.total);
  const b=listings[0];
  const validTotal=b&&b.in_stock&&b.total!=null&&Number.isFinite(Number(b.total))?Number(b.total):null;
  let orig=null;
  if(validTotal!=null){
    if(b.high!=null&&Number(b.high)>validTotal)orig=Number(b.high);
    else if(b.discount_verified&&Number(b.off)>0)orig=validTotal+Number(b.off);
  }
  const pct=orig&&validTotal!=null&&orig>validTotal?Math.round(((orig-validTotal)/orig)*100):0;
  return {listings,b,validTotal,orig,pct,n:listings.length};
}

function storeSearchUrl(storeName,name){
  const map={Amazon:'https://www.amazon.in/s?k=',Flipkart:'https://www.flipkart.com/search?q=',Myntra:'https://www.myntra.com/',Meesho:'https://www.meesho.com/search?q=',Ajio:'https://www.ajio.com/search/?text=',JioMart:'https://www.jiomart.com/search?q=',Croma:'https://www.croma.com/searchB?q=','Reliance Digital':'https://www.reliancedigital.in/products?q=','Tata CLiQ':'https://www.tatacliq.com/search/?text=',Snapdeal:'https://www.snapdeal.com/search?keyword=',Nykaa:'https://www.nykaa.com/search/result/?q='};
  const base=map[storeName];return base?base+encodeURIComponent(name):'';
}

// Best Deals 3-Card Row
function renderBestDeals(products){
  const grid=$('#best-deals-grid');
  const sec=$('#best-deals-section');
  if(!products||!products.length||onlySaved||last){sec.hidden=true;return}
  sec.hidden=false;
  const picks=[...products]
    .filter(p=>p.category!=='Medicine')
    .sort((a,b)=>priceInfo(b).pct-priceInfo(a).pct)
    .slice(0,3);
  if(!picks.length){sec.hidden=true;return}
  grid.innerHTML=picks.map(p=>{
    const {validTotal,orig,pct}=priceInfo(p);
    const emoji=CAT_ICONS[p.category]||'📦';
    const imgHtml=p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}">`:`<span aria-hidden="true">${emoji}</span>`;
    return `<div class="deal-card">
      ${pct>0?`<span class="deal-badge">↓ ${pct}%</span>`:''}
      <div class="deal-visual">${imgHtml}</div>
      <div class="deal-name">${esc(p.name)}</div>
      <div class="deal-prices">
        ${orig?`<span class="deal-old">${rs(orig)}</span>`:''}
        <span class="deal-low">${validTotal!=null?rs(validTotal):'N/A'}</span>
      </div>
      <button type="button" class="deal-btn" data-jump="${p.id}">Compare Prices</button>
    </div>`;
  }).join('');
}

$('#best-deals-grid').onclick=e=>{
  const id=e.target.dataset.jump;
  if(!id)return;
  const det=$(`#list details[data-id="${id}"]`);
  if(det){det.open=true;det.scrollIntoView({behavior:'smooth',block:'center'})}
};

function card(p){
  const {listings,validTotal,orig,pct,n}=priceInfo(p);
  const emoji=CAT_ICONS[p.category]||'📦';
  const best=validTotal!=null?rs(validTotal):'Price unavailable';
  const sourceNote=listings.some(l=>/demo/i.test(l.store||''))?'Sample listing — not a live retailer quote.':'Listed price from available comparison data; verify on retailer site.';
  const rows=listings.map((l,i)=>{
    const storeName=String(l.store||'Store'),price=l.total==null?'Not available':rs(Number(l.total));
    const tags=i===0&&l.in_stock?'<span class="lowest">LOWEST LISTED</span>':'';
    const search=storeSearchUrl(storeName,p.name);
    return `<div class="store-line"><div><b>${esc(storeName)}</b><br><small>${l.in_stock?'In stock':'Stock not confirmed'} · ${esc(l.seller||'Seller not listed')}</small></div><div style="text-align:right"><b>${price}</b><br>${tags}${search?`<br><a href="${search}" target="_blank" rel="noopener noreferrer">Check store ↗</a>`:''}</div></div>`;
  }).join('');
  return `<article class="prod-card">
    <button type="button" class="save-btn" data-save="${p.id}" aria-label="${p.saved?'Remove from wishlist':'Save to wishlist'}">${p.saved?'♥':'♡'}</button>
    <div class="product-visual" aria-hidden="true">${emoji}</div>
    <h2>${esc(p.name)}</h2>
    <div class="product-meta">${esc(p.brand||'Brand not listed')} · ${esc(p.model||'Model not listed')}</div>
    ${p.category==='Medicine'?`<div class="disclaimer"><b>Medicine information:</b> Catalog details may be incomplete. Do not use this comparison to choose a medicine or substitute; consult a pharmacist or doctor.</div>`:''}
    <div class="price-row">
      <div class="best-price">${best}</div>
      ${orig?`<span class="orig-price">${rs(orig)}</span>`:''}
      ${pct>0?`<span class="disc-pill">${pct}% OFF</span>`:''}
    </div>
    <div class="best-caption">Lowest listed total across ${n} available store listing${n===1?'':'s'}</div>
    <span class="store-count">${n} store${n===1?'':'s'} compared</span>
    <details data-id="${p.id}">
      <summary class="compare-toggle">Compare Prices</summary>
      <div class="down">
        <small>Price breakdown includes listed product price, delivery and verified discount only.</small>
        ${rows||'<p>No retailer listings available yet.</p>'}
        <div class="disclaimer">${esc(sourceNote)} Unverified discounts are not included in the total. Check shipping, seller, stock and final price before purchasing.</div>
        ${p.category==='Medicine'?'':shops(p.name)}
      </div>
    </details>
  </article>`;
}

async function find(term='',page=0){
  last=term;pg=page;
  const heading=$('#list-heading');
  if(heading)heading.textContent=onlySaved?'Saved / Wishlist':(term?`Results for “${term}”`:'Compare Store Prices');
  const d=await api('products?'+new URLSearchParams({q:term,page,sort:$('#sort').value,brand:$('#brand').value,max:$('#max').value,stock:$('#stock').checked?1:'',saved:onlySaved?1:''}));
  mergeCats(d);
  if(!term&&!page)$('#sug').innerHTML=d.map(p=>`<option value="${esc(p.name)}">`).join('');
  $('#feed').hidden=!!term||onlySaved;
  if(!term&&!page&&!onlySaved){
    await feed();
    renderBestDeals(d);
  }else{
    $('#best-deals-section').hidden=true;
  }
  const html=d.slice(0,6).map(card).join('');
  if(page)$('#list').insertAdjacentHTML('beforeend',html);
  else $('#list').innerHTML=html||(onlySaved?'<p style="color:var(--muted)">Nothing saved yet. Tap ♡ on any product to add it to your wishlist.</p>':'<p style="color:var(--muted)">No matching product found in the catalog. Try a brand, category, or model number.</p>');
  $('#more').hidden=d.length<7;
  updateEktaPlacement();
}

$('#list').addEventListener('toggle',run(async e=>{
  const el=e.target;if(!el.open||el.dataset.done)return;el.dataset.done=1;
  const s=await api('product/'+el.dataset.id);
  el.insertAdjacentHTML('beforeend',s.map(o=>`<div class="down"><small>Similar product, not the same item</small><br><b>${esc(o.name)}: ${o.total==null?'Out of stock':rs(o.total)}</b><br><b>What matches:</b> ${esc(o.matches.join(', ')||'Nothing listed')}<br><b>What differs:</b> ${esc(o.differs.join(', ')||'Nothing listed')}</div>`).join(''));
}),true);

// Auth (unchanged logic)
let auth='login';
const modes={login:['Welcome back','Log in'],register:['Create your account','Sign up'],forgot:['Reset your password','Email me a code'],reset:['Check your email','Set new password'],verify:['Enter your code','Verify and sign up'],otp:['Log in with a code','Send me a code'],otpcode:['Enter your code','Log in']};
function setAuth(m){
  auth=m;const f=$('#login');[$('#title').textContent,f.querySelector('.go').textContent]=modes[m];
  f.code.required=['reset','verify','otpcode'].includes(m);f.code.hidden=f.code.disabled=!f.code.required;
  f.password.hidden=f.password.disabled=['forgot','otp','otpcode'].includes(m);f.password.required=!f.password.disabled;
  f.password.type='password';$('#peek').checked=false;$('#peek').parentNode.hidden=f.password.disabled;
  f.querySelectorAll('[data-m]').forEach(b=>b.hidden=(b.dataset.m==='login')===(m==='login'));
}
setAuth('login');
$('#peek').onchange=e=>$('#login').password.type=e.target.checked?'text':'password';
$('#login').onclick=e=>{const m=e.target.dataset.m;if(m){say('');setAuth(m)}};
$('#login').onsubmit=run(async e=>{
  const d=Object.fromEntries(new FormData(e.target));
  if(!store('dev'))store('dev',crypto.randomUUID());
  d.device=store('dev');
  setTimeout(()=>window.turnstile?.reset(),500);
  if(auth==='otp'){await api('otp',d);setAuth('otpcode');return say('If that account exists, a code is on its way.')}
  if(auth==='forgot'){await api('forgot',{...d,email:d.id});setAuth('reset');return say('If that email has an account, a code is on its way.')}
  if(auth==='reset'){await api('reset',{...d,email:d.id});setAuth('login');return say('Password changed. Log in now.')}
  const r=await api(auth==='verify'?'register':auth==='otpcode'?'otp':auth,d);
  if(r.verify){setAuth('verify');return say('Enter the code we sent you.')}
  token=r.token;store('token',token);
  if(r.login)$('#avatar-letter').textContent=String(r.login)[0].toUpperCase();
  onlySaved=false;show('home');await find();
});

$('#list').onclick=e=>{const id=e.target.dataset.save;if(id)run(async()=>{await api('save',{id:+id});await find(last)})()};
for(const id of ['sort','brand','max','stock'])$('#'+id).onchange=run(()=>find(last));
$('#more').onclick=run(()=>find(last,pg+1));
$('#brand-home').onclick=run(async()=>{onlySaved=false;activeCat='All';renderCategories();$('#q').value='';show('home');await find('');window.scrollTo({top:0,behavior:'smooth'})});

$('#search').onsubmit=run(async()=>{
  const v=$('#q').value.trim();
  onlySaved=false;
  show('home');
  if(/^https?:/.test(v)){
    const d=await api('parse-url',{url:v});
    const n=(new URL(v).pathname.split('/').filter(s=>s.includes('-')).sort((a,b)=>b.length-a.length)[0]||'').split('-').slice(0,3).join(' ');
    if(!n)return say(`${d.store} item recognised. Search by name or model.`);
    await find(n);
    if(!$('#list article'))$('#list').innerHTML=shops(n);
    say(`${d.store} link: searched “${n}” from its name. Check the model, it may not be the exact item.`);
  }else{
    await find(v);
    if(v)$('#compare-anchor')?.scrollIntoView({behavior:'smooth',block:'start'});
  }
});

// Barcode & photo scanner (unchanged integration)
const reader=()=>new ZXingBrowser.BrowserMultiFormatReader();
function shut(){cam?.stop();cam=null;$('#cam').hidden=true}
async function found(code){shut();$('#q').value=code;await find(code)}
const startScan=run(async()=>{
  shut();show('home');$('#cam').hidden=false;
  $('#cam').scrollIntoView({behavior:'smooth',block:'center'});
  try{cam=await reader().decodeFromConstraints({video:{facingMode:'environment'}},$('#video'),(r,err,c)=>{if(r){c.stop();run(()=>found(r.getText()))()}})}
  catch{shut();throw Error('Camera unavailable. Allow camera access or use “Barcode photo”.')}
  if($('#cam').hidden)cam.stop();
});
$('#scan').onclick=startScan;
$('#search-scan').onclick=startScan;
$('#close').onclick=shut;
$('#pick').onclick=()=>{shut();mode='scan';$('#file').click()};
$('#photo').onclick=()=>{shut();mode='photo';$('#file').click()};
$('#file').onchange=run(async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  if(mode==='scan'){const r=await reader().decodeFromImageUrl(URL.createObjectURL(f)).catch(()=>{throw Error('No barcode found. Retake the photo closer.')});return found(r.getText())}
  if(f.size>2e6)throw Error('Choose a photo under 2 MB');
  const image=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(f)});
  say('Checking photo…');
  const d=await api('ai',{message:'Identify this product.',image});
  const n=d.cards?.[0]?.name;
  if(n){$('#q').value=n;await find(n)}
  say(d.reply+(n?' Showing the closest catalog item. Check the model.':' Confirm, then search for it.'));
});

// Ekta AI (preserved voice, mic, Hindi/English/Hinglish & chat integration)
let ektaVoice=true;
function speakEkta(text){
  if(!ektaVoice||!('speechSynthesis' in window))return;
  window.speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(String(text).slice(0,1800));
  const voices=window.speechSynthesis.getVoices();
  const indian=voices.filter(v=>/^en-IN|^hi-IN/i.test(v.lang));
  const preferred=indian.find(v=>/female|heera|priya|neerja|aditi|raveena|lekha/i.test(v.name))||indian[0];
  if(preferred){u.voice=preferred;u.lang=preferred.lang}else u.lang=/[\u0900-\u097F]/.test(text)?'hi-IN':'en-IN';
  u.rate=0.96;u.pitch=1.04;window.speechSynthesis.speak(u);
}
const bubble=(role,text,cards=[])=>{
  const d=document.createElement('div');d.className='down';d.dataset.role=role;
  const b=document.createElement('b');b.textContent=role==='user'?'You: ':'Ekta: ';
  d.append(b,document.createTextNode(text));
  for(const c of cards){
    const line=document.createElement('p');
    line.textContent=`${c.name}, ${c.total==null?'price unavailable':'from '+rs(c.total)}`;
    const btn=document.createElement('button');btn.textContent='View';btn.dataset.find=c.name;btn.className='link-btn';
    line.append(' ',btn);d.append(line);
  }
  $('#chat').append(d);
  $('#chat').scrollTop=$('#chat').scrollHeight;
};
const openEkta=run(async()=>{
  show('style');
  $('#chat').innerHTML='';
  for(const m of (await api('chat')).reverse())bubble(m.role,m.text);
  $('#prompt').focus();
});
$('#ekta-float').onclick=openEkta;
$('#ekta-banner').onclick=openEkta;
$('#ekta-banner-mic').onclick=e=>{e.stopPropagation();openEkta().then(()=>setTimeout(()=>$('#ekta-mic').click(),350))};
$('#ekta-back').onclick=()=>{window.speechSynthesis?.cancel();show('home');mark(onlySaved?'saved':'home')};
$$('[data-ask]').forEach(b=>b.onclick=()=>{$('#prompt').value=b.dataset.ask;$('#ask').requestSubmit()});
$('#voice-toggle').onclick=()=>{
  ektaVoice=!ektaVoice;
  $('#voice-toggle').textContent=ektaVoice?'🔊 Voice on':'🔇 Voice off';
  $('#voice-toggle').setAttribute('aria-pressed',String(ektaVoice));
  if(!ektaVoice)window.speechSynthesis?.cancel();
};
$('#ekta-mic').onclick=()=>{
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){say('Voice input is not supported in this browser.');return}
  const r=new SR();r.lang='hi-IN';r.interimResults=false;
  r.onresult=e=>{$('#prompt').value=e.results[0][0].transcript;$('#ask').requestSubmit()};
  r.onerror=()=>say('Mic access nahi mila. Please type your message.');
  r.start();
};
$('#ask').onsubmit=run(async()=>{
  const m=$('#prompt').value;say('Ekta is thinking…');bubble('user',m);
  const d=await api('ai',{message:m});say('');$('#prompt').value='';
  bubble('model',d.reply,d.cards);speakEkta(d.reply);
});
$('#chat').onclick=run(async e=>{
  const name=e.target.dataset.find;if(!name)return;
  onlySaved=false;show('home');$('#q').value=name;await find(name);
});

// Hero & section CTAs
$('#hero-search').onclick=()=>{$('#q').focus();$('#q').scrollIntoView({behavior:'smooth',block:'center'})};
$('#hero-deals').onclick=run(async()=>{onlySaved=false;$('#sort').value='discount';show('home');await find('');$('#best-deals-section')?.scrollIntoView({behavior:'smooth',block:'start'})});
$('#hero-scan').onclick=startScan;
$('#view-all-deals').onclick=run(async()=>{onlySaved=false;$('#sort').value='discount';show('home');await find('');$('#compare-anchor')?.scrollIntoView({behavior:'smooth',block:'start'})});
$('#filter-toggle').onclick=()=>{const f=$('#filters');f.open=!f.open};

// Orders sheet (honest store visits note, no fake orders)
$('#orders-sheet-close').onclick=()=>{$('#orders-sheet').hidden=true};
$('#orders-sheet').onclick=e=>{if(e.target.id==='orders-sheet')$('#orders-sheet').hidden=true};
$('#orders-go-saved').onclick=run(async()=>{$('#orders-sheet').hidden=true;onlySaved=true;show('home');await find()});

// 5-Item Bottom Navigation
$('nav').onclick=run(async e=>{
  const v=e.target.closest('[data-v]')?.dataset.v;
  if(!v)return;
  shut();closePopovers();
  if(v==='categories'){
    $('#cats-sheet').hidden=false;
    mark('categories');
    return;
  }
  if(v==='orders'){
    $('#orders-sheet').hidden=false;
    mark('orders');
    const recent=await api('recent').catch(()=>[]);
    $('#orders-recent').innerHTML=recent.length?recent.map(x=>`<li>${esc(x.name)}</li>`).join(''):'<li>No items viewed yet. Search and compare a product to view store links.</li>';
    return;
  }
  if(v==='deals'){
    onlySaved=false;
    $('#sort').value='discount';
    show('home');
    mark('deals');
    await find('');
    $('#best-deals-section')?.scrollIntoView({behavior:'smooth',block:'start'});
    return;
  }
  if(v==='saved'){
    onlySaved=true;
    show('home');
    mark('saved');
    await find();
    return;
  }
  // home
  onlySaved=false;
  activeCat='All';
  renderCategories();
  show('home');
  mark('home');
  await find('');
  window.scrollTo({top:0,behavior:'smooth'});
});

// Account management (unchanged)
$('#acct').onsubmit=run(async e=>{
  const f=e.target,b=e.submitter,del=b.id==='del';
  if(del&&!b.dataset.sure){b.dataset.sure=1;return say('Tap Delete account again to confirm.')}
  await api('account',{old:f.old.value,password:f.next.value,remove:del});
  f.reset();delete $('#del').dataset.sure;
  if(del)show('login');
  say(del?'Account deleted.':'Password changed.');
});
$('#bye').onclick=run(async()=>{shut();await api('logout',{});show('login')});

if(token){show('home');run(()=>find())()}else show('login');
if('speechSynthesis' in window)window.speechSynthesis.onvoiceschanged=()=>window.speechSynthesis.getVoices();
if(window.TURNSTILE_SITE_KEY){const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.onload=()=>turnstile.render('#ts',{sitekey:TURNSTILE_SITE_KEY});document.head.append(s)}
