// The build includes the shared catalog and website resources in this module.
const todayNY = new Intl.DateTimeFormat('en-CA', {
  timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
const policies={
  table:{duration:90, min:1,max:8,limit:8},
  private:{duration:180,min:9,max:30,limit:8},
  pickup:{duration:30,min:0,max:0,limit:6}
};
const transitions={
  received:['preparing','cancelled'], preparing:['ready','cancelled'], ready:['collected'],
  confirmed:['seated','cancelled','no-show'], seated:['finished']
};
function clock(){
  const a=Object.fromEntries(todayNY.formatToParts(new Date()).map(x=>[x.type,x.value]));
  return {day:a.year+'-'+a.month+'-'+a.day,minute:Number(a.hour)*60+Number(a.minute)};
}
function shift(day,n) {
  return new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
}
function json(data,status=200){
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
function check(ok,message='Please check the details and try again.',code=400){
  if(!ok) throw json({error:message},code);
}
function clean(text,max,required=true){
  check(typeof text==='string' && (!required || text.trim()) && text.length<=max);
  return text.trim();
}
function validateDay(day) {
  check(typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && shift(day,0)===day,'Choose a valid date.');
}
function validateId(id){
  check(typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id));
}
function plan(kind,party,day,now){
  check(Object.hasOwn(policies,kind));
  const {duration,min,max,limit}=policies[kind];
  check(Number.isInteger(party) && party>=min && party<=max,'Choose a valid group size.');
  const latest=shift(now.day,kind==='pickup'?7:90);
  const earliest=shift(now.day,kind==='private'?1:0);
  validateDay(day);
  check(day>=earliest && day<=latest,'Choose another date within the booking window.');
  const weekday=new Date(day+'T12:00:00Z').getUTCDay();
  const open=(weekday===0||weekday===6?12:17)*60;
  const close=(weekday===5||weekday===6?23:22)*60;
  const starts=[];
  for(let t=open;t+duration<=close;t+=30){
    if(day!==now.day || t>=now.minute+30) starts.push(t);
  }
  const pickup=kind==='pickup';
  return {starts,day,duration,limit,units:pickup?1:kind==='private'?8:Math.ceil(party/4),
    resource:pickup?"kind='pickup'":"kind IN ('table','private')"};
}
function groupBusy(p) {
  return "day=? AND "+p.resource+" AND status IN ('received','preparing','ready','confirmed','seated') AND id<>?";
}
async function available(db,p,ignore) {
  const {results}=await db.prepare('SELECT start,finish,units FROM service WHERE '+groupBusy(p)).bind(p.day,ignore).all();
  return p.starts.filter(start=>{
    for(let t=start;t<start+p.duration;t+=30) {
      const busy=results.reduce((sum,row)=>sum+(row.start<=t&&row.finish>t?row.units:0),0);
      if(busy+p.units>p.limit) return false;
    }
    return true;
  });
}
// One SQLite statement tests every occupied half-hour and writes the record.
// A stale availability response can never reserve the same capacity twice.
function guard(p,start,ignore){
  const clauses=[], args=[];
  for(let t=start;t<start+p.duration;t+=30) {
    clauses.push('(SELECT COALESCE(SUM(units),0) FROM service WHERE '+groupBusy(p)+' AND start<=? AND finish>?)<=?');
    args.push(p.day,ignore,t,t,p.limit-p.units);
  }
  return {sql:clauses.join(' AND '),args};
}
function expose({guest,basket,...row}) {return {...row,items:JSON.parse(basket)}}
function assertFuture(row,now){
  check(row.day>now.day || row.day===now.day && row.start>now.minute,'This time has passed.',409);
}
async function find(db,id,user,staff=false){
  validateId(id);
  const row=await db.prepare('SELECT * FROM service WHERE id=?').bind(id).first();
  check(row && (staff||row.guest===user),'Booking or order not found.',404);
  return row;
}
function prices(input){
  check(Array.isArray(input)&&input.length>0&&input.length<=20,'Your cart is empty or too large.');
  const ids=new Set();
  const lines=input.map(item=>{
    check(item && typeof item.id==='string' && Object.hasOwn(catalog,item.id) && catalog[item.id].pickup &&
      !ids.has(item.id) && Number.isInteger(item.qty) && item.qty>=1 && item.qty<=20,'Please check the items in your cart.');
    ids.add(item.id);
    const {id,price,name}=catalog[item.id];
    return {id,name,price,qty:item.qty};
  });
  check(lines.reduce((s,l)=>s+l.qty,0)<=40,'Please limit pickup orders to 40 items.');
  return lines;
}
async function reserve(db,user,data,now,edit){
  const {kind,party,day,start,id}=data;
  validateId(id);
  const previous=await db.prepare('SELECT * FROM service WHERE id=?').bind(id).first();
  if (edit){
    check(previous && previous.guest===user && previous.status==='confirmed' && previous.kind===kind &&
      data.revision===previous.revision, 'Your reservation changed. Open My Visits to refresh it.',409);
    assertFuture(previous,now);
  } else if(previous){
    check(previous.guest===user && previous.kind===kind,'Please refresh and try again.',409);
    return json(expose(previous));
  }
  const p=plan(kind,party,day,now);
  check(p.starts.includes(start),'That time is no longer available. Choose another.',409);
  const isPickup=kind==='pickup';
  const name=clean(data.name,70),email=clean(data.email,180),notes=clean(data.notes||'',400,false);
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email address.');
  const phone=clean(data.phone||'',30,isPickup);
  check(!phone || (/^\+?[0-9(). -]+$/.test(phone) && phone.replace(/\D/g,'').length>=7 && phone.replace(/\D/g,'').length<=15),'Enter a valid phone number.');
  const items=isPickup?prices(data.items):[];
  const {subtotal,tax,total}=bill(items);
  if(isPickup) check(data.expected===total,'Prices changed. Please refresh and review your order.',409);
  const stamp=Date.now();
  const details={day,start,finish:start+p.duration,units:p.units,party,name,email,phone,notes,
    basket:JSON.stringify(items),subtotal,tax,total,updated:stamp};
  const rule=guard(p,start,edit?id:'');
  let result;
  if(edit){
    const set=Object.keys(details).map(k=>k+'=?').join(',');
    result=await db.prepare('UPDATE service SET '+set+',revision=revision+1 WHERE id=? AND guest=? AND revision=? AND '+rule.sql)
      .bind(...Object.values(details),id,user,data.revision,...rule.args).run();
  } else {
    const row={id,guest:user,kind,...details,status:isPickup?'received':'confirmed',created:stamp};
    result=await db.prepare('INSERT INTO service ('+Object.keys(row).join(',')+') SELECT '+Object.keys(row).map(()=>'?').join(',')+
      ' WHERE '+rule.sql+' ON CONFLICT(id) DO NOTHING').bind(...Object.values(row),...rule.args).run();
  }
  if(!result.meta.changes){
    if(!edit){
      const replay=await db.prepare('SELECT * FROM service WHERE id=? AND guest=? AND kind=?').bind(id,user,kind).first();
      if(replay) return json(expose(replay));
    }
    return json({error:'That time just filled up or your booking changed. Please check availability again.'},409);
  }
  return json(expose(await find(db,id,user)),edit?200:201);
}
async function api(request,env,url) {
  const db=env.DB;
  const id=request.headers.get('oai-authenticated-user-id');
  const email=(request.headers.get('oai-authenticated-user-email')||'').trim().toLowerCase();
  const staff=Boolean(id && email && env.FORNO_MANAGER && env.FORNO_MANAGER.trim().toLowerCase()===email);
  const now=clock();
  if (url.pathname==='/api/info' && request.method==='GET'){
    return json({signedIn:!!id,staff,...now});
  }
  check(id,'Sign in to manage your orders and reservations.',401);
  const params=url.searchParams;
  if(request.method==='GET') {
    if(url.pathname==='/api/slots'){
      const p=plan(params.get('kind'),Number(params.get('party')),params.get('day'),now);
      const ignore=params.get('ignore') || '';
      if(ignore) await find(db,ignore,id);
      return json({starts:await available(db,p,ignore)});
    }
    if(url.pathname==='/api/visits'){
      const rows=await db.prepare('SELECT * FROM service WHERE guest=? ORDER BY created DESC LIMIT 100').bind(id).all();
      return json(rows.results.map(expose));
    }
    if(url.pathname==='/api/staff'){
      check(staff,'Staff access only.',403);
      const day=params.get('day');
      validateDay(day);
      const rows=await db.prepare('SELECT * FROM service WHERE day=? ORDER BY start,created').bind(day).all();
      return json(rows.results.map(expose));
    }
  }
  check(request.method==='POST','Not found.',404);
  check(!['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')),'Use the restaurant site to submit this request.',403);
  check(request.headers.get('content-type')?.split(';')[0]==='application/json','JSON required.',415);
  check(Number(request.headers.get('content-length'))<=16384,'Request too large.',413);
  const body=await request.text();
  check(body.length<=16384,'Request too large.',413);
  let data;
  try{data=JSON.parse(body)}catch{throw json({error:'Invalid request.'},400)}
  check(data && typeof data==='object');
  if(url.pathname==='/api/book'||url.pathname==='/api/edit')return reserve(db,id,data,now,url.pathname==='/api/edit');
  if(url.pathname==='/api/status'){
    const admin=staff && data.staff===true;
    const row=await find(db,data.id,id,admin);
    if (!admin){
      check(data.status==='cancelled' && ['received','confirmed'].includes(row.status),'Please contact the restaurant for changes.',409);
      assertFuture(row,now);
    }
    check(transitions[row.status]?.includes(data.status) && row.revision===data.revision,'Status changed. Refresh to see the latest details.',409);
    const result=await db.prepare('UPDATE service SET status=?,updated=?,revision=revision+1 WHERE id=? AND revision=?')
      .bind(data.status,Date.now(),data.id,data.revision).run();
    check(result.meta.changes===1,'Status changed. Refresh to see the latest details.',409);
    return json(expose(await find(db,data.id,id,admin)));
  }
  return json({error:'Not found.'},404);
}
export default {
  async fetch(request,env){
    try{
      const url=new URL(request.url);
      if(url.pathname.startsWith('/api/')) return await api(request,env,url);
      const path=url.pathname==='/'?'/index.html':url.pathname;
      if(!Object.hasOwn(assets,path) || !['GET','HEAD'].includes(request.method)) return new Response('Not found',{status:404});
      const [type,base64]=assets[path];
      const bytes=request.method==='HEAD'?null:Uint8Array.fromBase64?Uint8Array.fromBase64(base64):Uint8Array.from(atob(base64),letter=>letter.charCodeAt(0));
      return new Response(bytes,{headers:{
        'Content-Type':type,'Cache-Control':path.startsWith('/assets/')?'private, max-age=43200':'no-cache',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin',
        'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'"
      }});
    }catch(error){
      if(error instanceof Response) return error;
      console.error('Service error',error.name);
      return json({error:'Unable to reach the kitchen. Please try again.'},503);
    }
  }
};
