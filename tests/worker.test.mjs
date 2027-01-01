import {test} from 'node:test';
import assert from 'node:assert/strict';
import {kitchen} from './fixture.mjs';
async function setup() {
  const {send,db}=kitchen();
  const {day}=await (await send('/api/info')).json();
  const when=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
  const table=(opts={})=>({kind:'table',day:when,party:4,id:crypto.randomUUID(),name:'Example',email:'test@example.com',start:1080,...opts});
  const order=()=>table({kind:'pickup',party:0,phone:'7185550148',items:[{id:'diavola',qty:2,price:1}],expected:5008});
  const slots=async(kind='table',party=2)=> (await (await send('/api/slots?kind='+kind+'&party='+party+'&day='+when)).json()).starts;
  return {when,table,order,db,send,slots};
}
test('embedded assets and platform identity',async()=>{
 const {send}=await setup();
 assert.equal((await send('/')).status,200);
 assert.equal((await send('/assets/diavola.webp')).headers.get('content-type'),'image/webp');
 assert.equal((await send('/api/visits',null,null)).status,401);
 assert.equal((await send('/api/staff')).status,403);
 assert.equal((await (await send('/api/info',null,'chef')).json()).staff,true);
});
test('concurrent bookings, half-hour overlaps, full-room buyouts and release on cancellation',async()=>{
 const {send,table,slots}=await setup();
 const results=await Promise.all(Array.from({length:6},()=>send('/api/book',table({party:8}))));
 assert.equal(results.filter(r=>r.status===201).length,4);
 assert.equal(results.filter(r=>r.status===409).length,2);
 const available=await slots();
 assert(!available.includes(1050) && !available.includes(1140) && available.includes(1170));
 const buyout=table({kind:'private',party:17,start:1080});
 assert.equal((await send('/api/book',buyout)).status,409);
 for(const response of results.filter(r=>r.ok)){
   const row=await response.json();
   assert.equal((await send('/api/status',{...row,status:'cancelled'})).status,200);
 }
 assert.equal((await send('/api/book',buyout)).status,201);
 assert(!(await slots()).includes(1230));
 assert((await slots('pickup',0)).includes(1080));
});
test('edits ignore original capacity but respect conflicts, permissions and revision',async()=>{
 const {send,table}=await setup();
 const request=table({kind:'private',party:20});
 const original=await (await send('/api/book',request)).json();
 assert.equal((await send('/api/edit',{...original,start:1110},'stranger')).status,409);
 assert.equal((await send('/api/edit',{...original,start:1110})).status,200);
 assert.equal((await send('/api/edit',{...original,start:1140})).status,409);
 assert.equal((await send('/api/status',{...original,staff:true,status:'cancelled'},'stranger')).status,404);
 assert.deepEqual(await (await send('/api/visits',null,'stranger')).json(),[]);
 assert.equal((await send('/api/book',table({start:1080}))).status,409);
});
test('server pricing, pickup limits, retry safety and staff workflow',async()=>{
 const {send,order,when}=await setup();
 const data=order();
 const responses=await Promise.all([send('/api/book',data),send('/api/book',data)]);
 assert(responses.every(r=>r.ok));
 let item=await responses[0].json();
 assert.equal(item.total,5008);
 assert.equal(item.tax,408);
 assert.equal(item.items[0].price,2300);
 const queue=await (await send('/api/staff?day='+when,null,'chef')).json();
 assert.equal(queue.length,1);
 for(let i=1;i<6;i++)assert.equal((await send('/api/book',order())).status,201);
 assert.equal((await send('/api/book',order())).status,409);
 assert.equal((await send('/api/status',{...item,status:'preparing',staff:true})).status,409);
 for(const status of ['preparing','ready','collected']){
    const r=await send('/api/status',{...item,status,staff:true},'chef');
    assert.equal(r.status,200);
    item=await r.json();
    assert.equal(item.status,status);
 }
});
test('invalid time, guests, address, cart, price and alcoholic drinks rejected',async()=>{
 const {send,order,table}=await setup();
 for(const payload of [table({party:0}),table({day:'2021-01-01'}),table({day:'2026-02-30'}),table({start:69}),
 table({email:'a@'}),{...order(),expected:1},{...order(),items:[{id:'house-spritz',qty:1}]},
 {...order(),items:[{id:'diavola',qty:0}]}]){
   assert(!(await send('/api/book',payload)).ok);
 }
});
