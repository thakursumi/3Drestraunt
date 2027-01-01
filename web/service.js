(() => {
  'use strict';
  const money = cents => '$'+(cents/100).toFixed(2);
  const timeLabel = mins => (Math.floor(mins/60)%12||12)+':'+String(mins%60).padStart(2,'0')+' pm';
  const dateLabel = iso => new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'});
  const shift = (iso,n) => new Date(Date.parse(iso)+n*86400000).toISOString().slice(0,10);
  const itemCount = () => Object.values(basket).reduce((a,b)=>a+b,0);
  const items = () => Object.entries(basket).map(([key,qty])=>({...catalog[key],qty}));
  const form=$('#request-form'), booking=$('#booking'), cart=$('#cart'), visits=$('#visits');
  const date=$('#date'),party=$('#party'),time=$('#time'),submit=$('.submit');
  const day=$('#staff-day'),error=$('#form-error'),log=$('#log'),statusError=$('#visits-error');
  let info,admin=false,operation=null,busy=false,slotQuery=0,logQuery=0,poll=0;
  let basket={},orderKey,activePie=0,toastTimer;
  const pizzas=Object.values(catalog).filter(x=>x.category==='pizza');
  const storage='forno.basket.v2';

  function node(tag,text,cls) {
    const el=document.createElement(tag);
    if (text!==undefined)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function action(text,run,cls='inline',label){
    const el=node('button',text,cls);
    el.type='button';
    el.onclick=run;
    if(label) el.setAttribute('aria-label',label);
    return el;
  }
  function picture(item){
    const img=new Image();
    img.src='assets/'+item.image+'.webp';
    img.width=img.height=120;
    img.alt='';
    img.loading='lazy';
    return img;
  }
  function open(dialog){
    $$('dialog[open]').filter(x=>x!==dialog).forEach(d=>d.close());
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  }
  function message(el,value=''){
    el.hidden=!value;
    el.textContent=value;
  }
  function notify(text){
    clearTimeout(toastTimer);
    const toast=$('.toast');
    message(toast,text);
    toastTimer=setTimeout(()=>message(toast),2500);
  }
  async function api(path,data) {
    let response;
    try{
      response=await fetch('/api/'+path,{cache:'no-store',
        ...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
    }catch{throw new Error('Connection lost. Please check My Visits before trying again.')}
    const result=await response.json().catch(()=>null);
    if (!response.ok||!result) {
      const err=new Error(result?.error||'Could not reach Forno. Refresh this page to reconnect.');
      err.status=response.status;
      throw err;
    }
    return result;
  }
  async function getInfo(){
    info=await api('info');
    $('#staff').hidden=$('#switch-view').hidden=!info.staff;
    if(!day.value)day.value=info.day;
    return info;
  }
  getInfo().catch(()=>{});

  // Only basket ids and quantities persist here. Bookings and receipts live on the server.
  try{
    const saved=JSON.parse(localStorage.getItem(storage));
    if(saved && saved.items && typeof saved.key==='string'){
      for(const [id,q] of Object.entries(saved.items)){
        if(catalog[id]?.pickup && Number.isInteger(q) && q>0 && q<=20)basket[id]=q;
      }
      orderKey=saved.key;
    }
  }catch{}
  function updateBag(changed=false){
    if(changed){
      orderKey=crypto.randomUUID();
      try{localStorage.setItem(storage,JSON.stringify({items:basket,key:orderKey}))}catch{}
    }
    const count=itemCount();
    $('#bag-count').textContent=count;
    $('[data-cart]').setAttribute('aria-label','Open cart, '+count+' items');
    $('[data-cart]').classList.toggle('filled',count>0);
    document.querySelectorAll('.add-line').forEach(el=>{
      const qty=basket[el.dataset.id];
      el.textContent=qty?'Add another · '+qty+' in cart':'+ Add';
    });
  }
  function change(id,increment){
    const product=catalog[id], qty=(basket[id]||0)+increment;
    if(qty>20 || itemCount()+increment>40) {
      const text='Up to 20 per dish and 40 items per pickup.';
      if(cart.open)message($('#cart-error'),text);else notify(text);
      return;
    }
    if(qty<=0) delete basket[id]; else basket[id]=qty;
    updateBag(true);
    if(cart.open) renderCart(id);
    else {
      notify(product.name+' added · '+itemCount()+' in cart');
      if(!html.classList.contains('still')) $('[data-cart]').animate?.([{scale:1},{scale:1.24},{scale:1}],{duration:400,easing:'ease-out'});
    }
  }
  function renderTotals(details,lines=false) {
    const block=node('div',undefined,'bill');
    function row(label,cents,cls=''){
      const line=node('div',undefined,cls);
      line.append(node('span',label),node('strong',money(cents)));
      block.append(line);
    }
    if(lines) for(const i of details.items)row(i.qty+' × '+i.name,i.price*i.qty,'receipt-line');
    row('Subtotal',details.subtotal);
    row('NYC sales tax (8.875%)',details.tax);
    row('Due at pickup',details.total,'due');
    return block;
  }
  function renderCart(focusId){
    const box=$('#cart-lines'),lines=items();
    const oldFocus=document.activeElement?.dataset?.control;
    box.replaceChildren();
    $('#cart-bill').replaceChildren();
    $('#checkout').hidden=!lines.length;
    $('#shop').textContent=lines.length?'Add more items':'Explore Menu';
    if(!lines.length){
      box.append(node('p','Your cart is empty. Pick a pizza to get started.','empty'));
      return;
    }
    for(const product of lines){
      const {id,name,price,qty}=product;
      const row=node('div',undefined,'cart-line');
      const text=node('div'),stepper=node('div',undefined,'stepper');
      const minus=action('−',()=>change(id,-1),'', 'Remove one '+name);
      const plus=action('+',()=>change(id,1),'','Add one '+name);
      minus.dataset.control='minus';plus.dataset.control='plus';
      stepper.append(minus,node('span',qty),plus);
      text.append(node('strong',name),stepper);
      const right=node('div',undefined,'line-price');
      right.append(node('strong',money(price*qty)),action('Remove',()=>change(id,-qty),'inline','Remove '+name));
      if(product.image)row.append(picture(product));
      row.append(text,right);
      box.append(row);
      if(focusId===id && oldFocus) $('[data-control="'+oldFocus+'"]',row)?.focus({preventScroll:true});
    }
    $('#cart-bill').append(renderTotals(bill(lines)),node('p','','error'));
    $('#cart-bill .error').id='cart-error';
  }
  function showCart(){renderCart();open(cart)}
  $('[data-cart]').onclick=showCart;
  $('#shop').onclick=()=>{cart.close();$('#menu').scrollIntoView()};
  $('#checkout').onclick=()=>requestForm('pickup');

  function pick(index){
    document.dispatchEvent(new CustomEvent('pizza:choose',{detail:index}));
  }
  function reflect(index) {
    activePie=index;
    const item=pizzas[index];
    $('.static-pie').src='assets/'+item.image+'.webp';
    $('#taste-add').textContent='Add for $'+item.price/100;
    $('#taste-name').textContent=item.name;
    $$('.dish-pic').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.index===index)));
  }
  document.addEventListener('pizza:shown',e=>reflect(e.detail));
  $('#taste-add').onclick=()=>change(pizzas[activePie].id,1);
  let lastScroll=0;
  window.addEventListener('scroll',()=>{lastScroll=performance.now()},{passive:true});
  function showMenu(category) {
    const list=$('#menu-list');
    const products=Object.values(catalog).filter(x=>x.category===category);
    list.replaceChildren(...products.map((item,index)=>{
      const {name,id,price,description,image}=item;
      const el=node('article',undefined,'dish');
      const content=node('div'),heading=node('h3');
      heading.append(name+' ',node('span','$'+price/100));
      content.append(heading,node('p',description));
      if (image) {
        const btn=action('',()=>{
          pick(index);
          if(innerWidth<=900) $('.tasting').scrollIntoView({block:'center'});
        },'dish-pic','View '+name+' in 3D');
        btn.dataset.index=index;
        btn.append(picture(item));
        el.append(btn);
        el.onpointerenter=event=>{
          if(event.pointerType==='mouse' && !html.classList.contains('still') && innerWidth>900 && performance.now()-lastScroll>100)pick(index);
        };
      }
      if(item.pickup){
        const add=action('+ Add',()=>change(id,1),'add add-line','Add '+name+' to cart');
        add.dataset.id=id;
        content.append(add);
      }else content.append(node('span','Dine in only','dine-only'));
      el.append(content);
      return el;
    }));
    $$('[data-menu]').forEach(button => button.setAttribute('aria-pressed', String(category===button.dataset.menu)));
    reflect(activePie);updateBag();
    document.dispatchEvent(new Event('pizza:layout'));
  }
  $$('[data-menu]').forEach(b=>b.onclick=()=>showMenu(b.dataset.menu));
  showMenu('pizza');

  function loadingSlots(){
    submit.disabled=true;
    time.disabled=true;
    time.replaceChildren(new Option('Checking times…',''));
    message($('#availability'));
  }
  async function setTimes(prefer,autoNext=false){
    const seq=++slotQuery;
    const {kind,edit}=operation;
    loadingSlots();
    if(!date.value || !date.validity.valid) {
      time.replaceChildren(new Option('Choose a valid date',''));return;
    }
    try{
      const params=new URLSearchParams({day:date.value,party:kind==='pickup'?0:party.value,kind});
      if(edit)params.set('ignore',edit.id);
      const {starts}=await api('slots?'+params);
      if(seq!==slotQuery)return;
      if(!starts.length && autoNext && date.value<date.max){
        date.value=shift(date.value,1);
        return setTimes(prefer,false);
      }
      if(!starts.length){
        time.replaceChildren(new Option('No times available',''));
        message($('#availability'),'This date is full or service has ended. Please choose another day.');
        return;
      }
      time.replaceChildren(...starts.map(t=>new Option(timeLabel(t),String(t))));
      if(starts.includes(Number(prefer)))time.value=String(prefer);
      time.disabled=submit.disabled=false;
    }catch(err){
      if(seq!==slotQuery)return;
      time.replaceChildren(new Option('Unavailable',''));
      message($('#availability'),err.message);
      $('#availability').append(' ',action('Retry',()=>setTimes(prefer)));
    }
  }
  async function requestForm(kind,edit=null){
    if(busy)return;
    const pickup=kind==='pickup',large=kind==='private';
    const token=++slotQuery;
    operation={kind,edit,id:edit?.id||(pickup?orderKey:crypto.randomUUID())};
    $('#saved').hidden=true;form.hidden=false;
    form.reset();
    $('#booking-title').textContent=pickup?'Checkout':edit?'Edit booking':large?'Private dining':'Book a table';
    $('#intro').textContent=pickup?'Pickup at Forno, Berry St & N 7th St, Williamsburg. All times are local to Brooklyn.':
      (large?'Reserve the dining room for 9–30 guests for three hours.':'Reserve a table for 1–8 guests for 90 minutes.')+' All times are local to Brooklyn.';
    $('#party-field').hidden=party.disabled=pickup;
    $('#date-field').classList.toggle('wide',pickup);
    $('#phone-field').hidden=!pickup;
    form.elements.phone.required=pickup;
    $('#time-label').textContent=pickup?'Pickup time':'Arrival time';
    form.elements.notes.placeholder=pickup?'Prep or pickup instructions':'Occasion, dietary needs or accessibility';
    $('[data-switch]').hidden=!!edit;
    $('[data-switch]').textContent=pickup?'Edit cart':large?'Booking for 8 or fewer?':'Planning for 9 or more?';
    $('#policy').textContent=pickup?'Pay at the counter. Follow your order in My Visits.':'Your confirmation will appear here and in My Visits.';
    $('#policy').textContent+=' This fictional restaurant saves your details online. Use test contact information.';
    const review=$('#review');
    review.replaceChildren();
    if(pickup)review.append(renderTotals({...bill(items()),items:items()},true));
    submit.textContent=pickup?'Place order · '+money(bill(items()).total):edit?'Save changes':large?'Confirm Private Dinner':'Confirm Reservation';
    message(error);
    loadingSlots();
    date.disabled=true;
    const min=large?9:1,max=large?30:8;
    party.replaceChildren(...Array.from({length:max-min+1},(_,i)=>new Option((i+min)+' guest'+(i+min===1?'':'s'),String(i+min))));
    party.value=String(edit?.party||(large?12:2));
    for(const k of ['name','email','notes','phone'])form.elements[k].value=edit?.[k]||'';
    open(booking);
    try{
      const current=await getInfo();
      if(token!==slotQuery)return;
      if(!current.signedIn)throw new Error('Sign in to book or place an order.');
      date.min=shift(current.day,large?1:0);
      date.max=shift(current.day,pickup?7:90);
      date.value=edit?.day||date.min;
      date.disabled=false;
      await setTimes(edit?.start || (pickup?0:1140),!edit);
    }catch(err){
      message(error,err.message);error.append(' ',action('Retry',()=>requestForm(kind,edit)));
    }
  }
  date.onchange=party.onchange=()=>{if(!date.disabled && !busy){message(error);setTimes(time.value)}};
  $$('[data-book]').forEach(button=>button.onclick=()=>requestForm('table'));
  $$('[data-event]').forEach(button=>button.onclick=()=>requestForm('private'));
  $('[data-switch]').onclick=()=>operation.kind==='pickup'?showCart():requestForm(operation.kind==='private'?'table':'private');
  $('#done').onclick=()=>booking.close();
  booking.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  booking.addEventListener('close',()=>{slotQuery++});
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy||submit.disabled)return;
    const {kind,id,edit}=operation;
    const pickup=kind==='pickup';
    const data={...Object.fromEntries(new FormData(form)),id,kind,party:pickup?0:+party.value,day:date.value,start:+time.value};
    if(edit)data.revision=edit.revision;
    if(pickup){
      data.items=items().map(({id,qty})=>({id,qty}));
      data.expected=bill(items()).total;
    }
    busy=true;
    const oldText=submit.textContent;
    const controls=$$('input, textarea, select, button',booking).filter(el=>!el.disabled);
    controls.forEach(el=>el.disabled=true);
    submit.textContent='Confirming…';
    message(error);
    try{
      const record=await api(edit?'edit':'book',data);
      if(pickup){basket={};updateBag(true)}
      form.hidden=true;
      $('#saved').hidden=false;
      $('#booking-title').textContent=pickup?'Order received':edit?'Booking updated':'Table confirmed';
      const receipt=$('#receipt');
      receipt.replaceChildren(renderRecord(record,false,false),node('p',pickup?'Pay when you collect your order. Check My Visits for kitchen updates.':'You can edit or cancel your booking in My Visits.','quiet'));
      booking.scrollTop=0;
    }catch(err){
      message(error,err.message);
      if(err.status===409) loadingSlots();
    }finally{
      busy=false;
      controls.forEach(el=>el.disabled=false);
      submit.textContent=oldText;
      if(!error.hidden && time.options[0]?.value==='')setTimes();
    }
  };

  const nextStage={received:'preparing',preparing:'ready',ready:'collected',confirmed:'seated',seated:'finished'};
  const labels={received:'Received',preparing:'Preparing',ready:'Ready for pickup',collected:'Collected',
    confirmed:'Confirmed',seated:'Seated',finished:'Finished',cancelled:'Cancelled','no-show':'No-show'};
  const commands={preparing:'Start preparing',ready:'Mark ready',collected:'Mark collected',seated:'Seat guests',finished:'Finish visit'};
  function renderRecord(record,staff,manage=true) {
    const pickup=record.kind==='pickup', card=node('article',undefined,'entry');
    const title=pickup?'Pickup':record.kind==='private'?'Private dinner':'Table for '+record.party;
    const head=node('div',undefined,'entry-title');
    head.append(node('strong',title+' · #'+record.id.slice(0,8).toUpperCase()),node('span',labels[record.status],'state '+record.status));
    card.append(head,node('p',dateLabel(record.day)+' · '+timeLabel(record.start)+(pickup?'':' – '+timeLabel(record.finish))+(record.kind==='private'?' · '+record.party+' guests':'')));
    if(staff||!manage)card.append(node('p',[record.name,record.phone,record.email].filter(Boolean).join(' · '),'quiet'));
    if(pickup)card.append(renderTotals(record,true));
    if(record.notes)card.append(node('p',record.notes,'quiet'));
    if(!manage)return card;
    const actions=node('div',undefined,'row-actions');
    const future=info && (record.day>info.day||record.day===info.day&&record.start>info.minute);
    const cancel=action('Cancel',()=>confirmChange(record,'cancelled'));
    if(staff) {
      const next=nextStage[record.status];
      if(next)actions.append(action(commands[next],()=>changeStatus(record,next),'add'));
      if(record.status==='confirmed'&&!future)actions.append(action('No-show',()=>confirmChange(record,'no-show')));
      if(['confirmed','received','preparing'].includes(record.status))actions.append(cancel);
    }else if(future){
      if(record.status==='confirmed')actions.append(action('Edit booking',()=>requestForm(record.kind,record),'add'));
      if(['confirmed','received'].includes(record.status))actions.append(cancel);
    }
    if(actions.children.length)card.append(actions);
    return card;
  }
  function confirmChange(record,status) {
    const confirm=$('#confirm');
    const name=record.kind==='pickup'?'order':'booking';
    $('#confirm-title').textContent=status==='no-show'?'Mark no-show?':'Cancel '+name+'?';
    $('#confirm-body').textContent='This will release the slot on '+dateLabel(record.day)+' at '+timeLabel(record.start)+'.';
    $('#proceed').textContent=status==='no-show'?'Mark no-show':'Yes, cancel';
    $('#proceed').onclick=()=>{confirm.close();changeStatus(record,status)};
    confirm.showModal();
  }
  async function changeStatus(record,status){
    if(busy)return;
    busy=true;
    message(statusError);
    try{
      await api('status',{id:record.id,revision:record.revision,status,staff:admin});
      await refreshLog();
    }catch(err){message(statusError,err.message)}
    finally{busy=false}
  }
  let rendered='';
  async function refreshLog(){
    const ticket=++logQuery;
    message(statusError);
    try{
      await getInfo();
      if(ticket!==logQuery)return;
      const records=await api(admin?'staff?day='+day.value:'visits');
      if(ticket!==logQuery)return;
      const fingerprint=JSON.stringify([admin,records,info.day,info.minute]);
      if(rendered===fingerprint)return;
      rendered=fingerprint;
      const rows=records.map(r=>renderRecord(r,admin));
      if(!rows.length)rows.push(node('p',admin?'No bookings or pickup orders for this date.':'No visits yet. Your bookings and pickup orders will appear here.','empty'));
      log.replaceChildren(...rows);
    }catch(err){if(ticket===logQuery)message(statusError,err.message)}
  }
  function showVisits(staff) {
    if(busy)return;
    admin=staff;rendered='';
    $('#visits-title').textContent=admin?'Service desk':'My visits';
    $('#switch-view').textContent=admin?'My Visits':'Staff dashboard';
    day.parentElement.hidden=!admin;
    log.textContent='Loading…';
    open(visits);
    refreshLog();
    clearInterval(poll);
    poll=setInterval(()=>{if(!document.hidden && !busy && !$('#confirm').open)refreshLog()},15000);
  }
  visits.addEventListener('close',()=>{clearInterval(poll);logQuery++});
  $$('[data-visits]').forEach(button=>button.onclick=()=>showVisits(false));
  $('#switch-view').onclick=()=>showVisits(!admin);
  day.onchange=()=>{if(day.value){log.textContent='Loading…';rendered='';refreshLog()}};
  $('#refresh').onclick=refreshLog;
  $('#staff').onclick=()=>showVisits(true);
})();
