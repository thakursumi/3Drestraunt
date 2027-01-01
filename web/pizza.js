(() => {
  'use strict';
  const area = document.querySelector('.hero');
  const model = document.querySelector('.model');
  const canvas = model.querySelector('canvas');
  const fallback = model.querySelector('img');
  const caption = document.querySelector('#pizza-name');
  const garnishes = Array.from(document.querySelectorAll('.garnish'));
  const names = dishes.pizza.map(([name,,,image])=>[name,image]);
  const sources = names.map(([,file],i)=>{
    const image = i===0?fallback.cloneNode():new Image();
    image.src = 'assets/'+file+'.webp';
    return image;
  });
  const tau = 2*Math.PI;
  const bound=(x,min,max)=>Math.min(max,Math.max(min,x));
  const still=()=>document.documentElement.classList.contains('still');

  // A radial mesh with a thin base, raised lip and irregular, rolled outer crust.
  // Follow the alpha boundary of each pie so its real outline survives the tilt.
  function mesh(image){
    const sampler = document.createElement('canvas');
    const size=640;
    sampler.width=sampler.height=size;
    const ctx=sampler.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0,size,size);
    const texels=ctx.getImageData(0,0,size,size).data;
    const texel=(x,y)=>4*(bound(Math.floor((1-y)*size/2),0,size-1)*size+bound(Math.floor((x+1)*size/2),0,size-1));
    const steps=360, rings=92;
    const points=[], indices=[];
    const radii=[];
    for (let s=0;s<steps;s++){
      const a=s*tau/steps;
      let r=1.035;
      while (r>.87 && texels[texel(r*Math.cos(a),r*Math.sin(a))+3]<176) r-=.002;
      radii[s]=r;
    }
    for(let s=0;s<steps;s++){
      const a=s*tau/steps, c=Math.cos(a), d=Math.sin(a);
      const edge=(2*radii[s]+radii[(s+1)%steps]+radii[(s+steps-1)%steps])/4;
      const puff=1+.064*Math.cos(17*a)+.048*Math.sin(10*a)+.02*Math.cos(38*a);
      for (let j=0;j<=rings;j++){
        const r = j<=80 ? j/80 : 1;
        const side = Math.max(0,(j-80)/12);
        const x = c*r*edge, y = d*r*edge;
        const col=texel(x,y);
        const relief=(texels[col]+texels[col+1]+texels[col+2])/765;
        const center=.002*Math.sin(a*9+r*25)+.003*Math.cos(a*14-r*16)+.013*relief;
        const roll = Math.sqrt(Math.max(0,1-((r-.884)/.116)**2));
        const z = center*r + roll*.106*puff - .065*Math.sin(side*1.57);
        const taper = 1-.055*side*side;
        const u = x*(.997-side*.054), v=y*(.997-side*.054);
        const shade = 1-.7*side-.09*Math.max(0,(r-.95)*20);
        points.push(x*taper, y*taper, z, .5+.5*u, .5-.5*v,shade);
        if(j<rings){
          const k=s*(rings+1)+j, m=((s+1)%steps)*(rings+1)+j;
          indices.push(k,k+1,m, m,k+1,m+1);
        }
      }
    }
    // Duplicate vertices along the two radial cut faces of each eighth.
    // Every slice is an independent draw range, with a browned base and crumb.
    const pieces=[];
    const perSlice=indices.length/8;
    for(let wedge=0;wedge<8;wedge++){
      pieces.push(...indices.slice(wedge*perSlice,(wedge+1)*perSlice));
      for(let edge=0;edge<=1;edge++){
        const ray=((wedge+edge)*steps/8)%steps;
        const first=points.length/6;
        for(let j=0;j<=80;j++){
          const pos=(ray*(rings+1)+j)*6;
          const [x,y,z,u,v]=points.slice(pos,pos+5);
          points.push(x,y,z,u,v,-.96,x,y,-.044,u,v,-.51);
          const k=first+j*2;
          if(j<80)pieces.push(k,k+1,k+2,k+1,k+3,k+2);
        }
      }
    }
    return [new Float32Array(points),new Uint16Array(pieces)];
  }

  function makeRenderer(){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true,powerPreference:'low-power'});
    if (!gl) return null;
    const vertex = `
      attribute vec3 position;
      attribute vec2 texcoord;
      attribute float shade;
      uniform vec3 turn;
      uniform vec3 pose;
      uniform vec4 wedge;
      varying vec2 uv;
      varying float light;
      mat2 rot(float a){
        float c=cos(a),s=sin(a);return mat2(c,s,-s,c);
      }
      void main() {
        vec3 point=position;
        point.z+=wedge.w*(1.2-.5*length(point.xy));
        point.xy+=wedge.xy*wedge.z;
        point.xy=rot(turn.z)*point.xy;
        point.yz=rot(turn.x)*point.yz;
        point.xz=rot(turn.y)*point.xz;
        point.xy=rot(.24)*point.xy;
        light=shade*(1.+.026*point.y-.017*point.x);
        uv=texcoord;
        float w=1.-point.z*.145;
        gl_Position=vec4(point.xy*pose.x+pose.yz*w,-.6*point.z,w);
      }`;
    const fragment = `
      precision mediump float;
      varying vec2 uv;
      varying float light;
      uniform sampler2D food;
      void main() {
        vec4 crust=texture2D(food,uv);
        if(light<0.){
          vec3 crumb=mix(vec3(.91,.59,.26),crust.rgb,.26);
          gl_FragColor=vec4(crumb*-light,1.);
          return;
        }
        if (crust.a<.22) discard;
        gl_FragColor=vec4(crust.rgb * light * crust.a,crust.a);
      }`;
    const program=gl.createProgram();
    function shader(type,source) {
      const item=gl.createShader(type);
      gl.shaderSource(item,source);
      gl.compileShader(item);
      if(!gl.getShaderParameter(item,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(item));
      gl.attachShader(program,item);
      gl.deleteShader(item);
    }
    shader(gl.VERTEX_SHADER,vertex);
    shader(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);
    const turn=gl.getUniformLocation(program,'turn'), pose=gl.getUniformLocation(program,'pose');
    const attrs=['position','texcoord','shade'].map(name=>gl.getAttribLocation(program,name));
    const cache=new Map();
    function build(index){
      const [points,indices]=mesh(sources[index]);
      const vertices=gl.createBuffer(), faces=gl.createBuffer(), texture=gl.createTexture();
      gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
      gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sources[index]);
      cache.set(index,{vertices,faces,texture,count:indices.length});
    }
    const wedge=gl.getUniformLocation(program,'wedge');
    return (i,x,y,z,scale,lift,gap,beat,swap)=>{
      if(!cache.has(i))build(i);
      if(swap&&!cache.has(swap.to))build(swap.to);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(turn,x,y,z);
      gl.uniform3f(pose,scale*.91,-.008,.041+lift);
      let boundMesh;
      for(let k=0;k<8;k++){
        const a=(k+.5)*tau/8;
        const phase=swap?bound(swap.t*1.55-(swap.dir>0?k:7-k)*.55/7,0,1):0;
        const pop=Math.sin(phase*Math.PI)**2;
        const current=cache.get(swap && phase>=.5 ? swap.to : i);
        if(current!==boundMesh){
          gl.bindBuffer(gl.ARRAY_BUFFER,current.vertices);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,current.faces);
          gl.bindTexture(gl.TEXTURE_2D,current.texture);
          [3,2,1].forEach((sz,j)=>{
            gl.enableVertexAttribArray(attrs[j]);
            gl.vertexAttribPointer(attrs[j],sz,gl.FLOAT,false,24,[0,12,20][j]);
          });
          boundMesh=current;
        }
        const drift=gap*(.88+.12*Math.sin(a*3+beat));
        gl.uniform4f(wedge,Math.cos(a),Math.sin(a),drift+.17*pop,drift*.5*Math.cos(a*2+beat)+.24*pop);
        const count=current.count/8;
        gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,k*count*2);
      }
    };
  }
  const stage=document.querySelector('.stage');
  const stops=['.orbit','.photo-stack','.gallery-spot','.parties','#visit','.faq-spot','footer'].map(selector=>document.querySelector(selector));
  const photos=Array.from(document.querySelectorAll('.pictures img'));
  const baseShadow=document.querySelector('.shadow');
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>t*t*(3-2*t);
  const canDraw=img=>img.complete && img.naturalWidth;
  let render,frame=0,index=0,wanted=0,transition=null;
  let drag=null,angle=0,speed=0,hoverX=0,hoverY=0,x=0,y=0;
  let last=0,clock=0,dirty=true,path,baseWidth=0,heldUntil=0,autoAt=8;
  function setup(){
    try {render=makeRenderer()} catch {render=null}
    resize();
  }
  function resize(){
    baseWidth=stage.getBoundingClientRect().width*1.15;
    const resolution=bound(Math.round(baseWidth*(devicePixelRatio||1)*1.18),480,1320);
    if(canvas.width!==resolution) canvas.width=canvas.height=resolution;
    if(baseWidth>0)model.style.width=baseWidth+'px';
    invalidate();
  }
  function wake() {
    if(!frame && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function invalidate(){dirty=true;wake()}

  // Map scroll distance to actual layout coordinates, including the sticky menu
  // well. Anchoring in document space keeps reverse scrolling deterministic.
  function track(){
    dirty=false;
    const hero=stage.getBoundingClientRect();
    const w=document.documentElement.clientWidth,h=innerHeight,s=scrollY;
    const compact=w<=900;
    const [well,story,gallery,event,visit,faq,foot]=stops.map(n=>n.getBoundingClientRect());
    const origin={x:hero.left+hero.width*.5,y:hero.top+hero.height*.5,size:baseWidth,pitch:-.44,yaw:-.035,roll:0,gap:0,base:1,turn:true};
    if(still())return origin;
    const stopsOnPage=[];
    function add(x,y,size,pitch,yaw,roll,gap=0,turn=false,base=0){
      stopsOnPage.push({x,y,size,pitch,yaw,roll,gap,turn,base});
    }
    const side=w+2;
    const rim=compact?Math.min(70,w*.15):Math.min(165,w*.135);
    const heroBottom=area.getBoundingClientRect().bottom;
    // Along the transition rail the pie banks outward, clear of headings.
    add(origin.x,origin.y,baseWidth,-.44,-.035,0,0,true,1);
    add(compact?w*.92:w*.845,heroBottom+18,compact?w*.22:w*.235,-.92,.36,-1.45,.115);
    add(well.left+well.width/2,well.top+well.height/2,well.width,-.31,-.09,-3.8,.012,true);
    if(compact){
      add(side,well.bottom+170,rim,-.46,.36,-5);
      add(side,story.top-80,rim,-.56,.27,-7);
    }else{
      add(w*.79,story.top-105,w*.182,-.95,-.26,-6.1,.105);
    }
    add(story.left+story.width*.69,story.top+story.height*.68,story.width*.72,-.57,.16,-8.7,.14);
    if(compact){
      add(side,story.bottom+32,rim,-.46,.24,-9.5);
      add(side,gallery.top-100,rim,-.62,.4,-11);
    }
    add(gallery.left+gallery.width/2,gallery.top+gallery.height/2,gallery.width,-.34,-.3,-12.2,.06);
    add(compact?side:w*.975,(gallery.bottom+event.top)/2,rim,-.67,.14,-13.3);
    if(compact){
      add(side,event.top+60,rim,-.26,.14,-14.3);
      add(w*.815,event.bottom-24,Math.min(128,w*.29),-.48,-.03,-15.6,.04);
      add(side,visit.top+100,rim,-.67,-.24,-16);
      add(side,foot.top-80,rim,-.54,.22,-20.2,.09);
    }else{
      add(event.left+event.width*.073,event.top+event.height*.5,event.width*.135,-.49,.16,-15.8,.02);
      add(w*.979,visit.top+visit.height*.5,w*.127,-.94,-.11,-17.2,.07);
      add(faq.left+faq.width*.5,faq.top+faq.height*.5,faq.width,-.33,.2,-19.4,.105);
    }
    add(compact?w*.85:w*.123,foot.top+(compact?30:0),compact?w*.22:w*.092,-.35,.08,-21.6);
    let focus=h*.49;
    const end=Math.max(0,document.documentElement.scrollHeight-h-s);
    focus=mix(foot.top+(compact?30:0),focus,bound(end/(h*.48),0,1));
    if(s<h*.33)focus=mix(origin.y,focus,smooth(bound(s/(h*.33),0,1)));
    let i=0;
    while(i<stopsOnPage.length-1 && stopsOnPage[i+1].y<focus)i++;
    const a=stopsOnPage[i],b=stopsOnPage[i+1]||a;
    const extent=Math.max(1,b.y-a.y);
    const along=bound((focus-a.y)/extent,0,1);
    const pauseA=a.turn ? .34 : 0, pauseB=b.turn ? .33 : 0;
    // Keep the interactive pie in its well while it is in view.
    const nearA=a.turn?Math.min(extent*pauseA,a.size*.4):0;
    const nearB=b.turn?Math.min(extent*pauseB,b.size*.4):0;
    const ratio=bound((along*extent-nearA)/Math.max(1,extent-nearA-nearB),0,1);
    const t=smooth(ratio);
    const arc=Math.sin(Math.PI*t);
    const travelling=Math.abs(b.x-a.x)>w*.36;
    const size=mix(a.size,b.size,t)*(1-(travelling ? .58 : .1)*arc);
    const pose={
      x:mix(a.x,b.x,t),
      y:mix(a.y,b.y,t),
      size,
      pitch:mix(a.pitch,b.pitch,t)-arc*.19,
      yaw:mix(a.yaw,b.yaw,t)+arc*.34,
      roll:mix(a.roll,b.roll,t)-Math.min(6,s/Math.max(500,h)*.85),
      base:mix(a.base,b.base,t),gap:mix(a.gap,b.gap,t)+arc*.14,
      turn:(a.turn&&t<.08)||(b.turn&&t>.92)
    };
    for(const [j,photo] of photos.entries()){
      const offset=bound((gallery.bottom-h*.25)/h,-1,1)*(j%2?1:-1);
      photo.style.setProperty('--slide',offset*5+'%');
    }
    return pose;
  }

  function place(){
    path=track();
    const {x,y,size,base,turn}=path;
    model.classList.add('traveller');
    model.classList.toggle('turnable',turn);
    model.tabIndex=turn?0:-1;
    model.style.transform='translate3d('+(x-baseWidth/2)+'px,'+(y-baseWidth/2)+'px,0) scale('+(size/Math.max(1,baseWidth))+')';
    model.style.setProperty('--shadow',String(.76*(1-base)));
    baseShadow.style.setProperty('--base',base);
  }
  function setCurrent(next){
    index=next;
    caption.textContent=names[index][0];
    model.setAttribute('aria-label',names[index][0]+' pizza. Drag to turn or use the arrow keys.');
    fallback.src=sources[index].src;
    fallback.alt=names[index][0]+' pizza';
    document.dispatchEvent(new CustomEvent('pizza:shown',{detail:index}));
  }
  function draw(now){
    frame=0;
    if(document.hidden || document.querySelector('dialog[open]')) return;
    if(dirty)place();
    if(!canDraw(sources[index]))return;
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const paused=still();
    if(!paused) clock+=dt;
    const smoothing=1-Math.exp(-dt*5.2);
    x+=(hoverX-x)*smoothing;
    y+=(hoverY-y)*smoothing;
    if(!drag&&!paused) {angle+=speed*dt;speed*=Math.exp(-dt*3.3)}
    if(!paused && !transition && !drag && clock>autoAt && now>heldUntil && scrollY<30 && !document.querySelector('dialog[open]')) {
      autoAt=clock+8;
      choose((index+1)%names.length,1,false);
    }
    let spin=0,scale=1,swap=null,bank=0;
    if(transition){
      const t=paused?1:bound((now-transition.start)/830,0,1);
      const peak=Math.sin(t*Math.PI)**2;
      bank=.38*peak;
      spin=-transition.dir*tau*smooth(t);
      scale=1-.23*peak;
      swap={...transition,t};
      if(t>=.5 && transition.to!==index)setCurrent(transition.to);
      if(t===1){transition=null;swap=null}
    }
    const pitch=path.pitch+(paused?0:Math.sin(clock*.76)*.046+y*.19)-bank;
    const yaw=path.yaw+(paused?0:x*.24);
    const roll=angle+spin-.22+path.roll+(paused?0:Math.sin(clock*.46)*.1);
    const lift=paused?0:.014*Math.sin(clock*1.32);
    scale/=1+path.gap*1.06;
    if(render){
      try{
        render(swap?.from??index,pitch,yaw,roll,scale,lift,path.gap,clock*1.5,swap);
        model.classList.add('live');
      }catch{
        render=null;
        model.classList.remove('live');
      }
    }
    if(!render){
      fallback.style.transform='perspective(1300px) translateY('+(-lift*45)+'%) scale('+scale+') rotateZ(-.24rad) rotateX('+(-pitch)+'rad) rotateY('+yaw+'rad) rotateZ('+(-roll)+'rad)';
    }
    garnishes.forEach((el,i)=>{
      const k=paused?0:[24,33,-22,40][i];
      el.style.setProperty('--gx',(x*k)+'px');
      el.style.setProperty('--gy',((y-(1-path.base)*2)*k)+'px');
    });
    if(!paused||transition)wake();
  }
  function choose(next,dir=1,manual=true){
    if(manual)heldUntil=performance.now()+25000;
    if(wanted===next)return;
    wanted=next;
    function start(){
      if(next!==wanted)return;
      transition={start:performance.now(),from:index,to:next,dir};
      wake();
    }
    if(canDraw(sources[next]))start();
    else sources[next].addEventListener('load',start,{once:true});
  }
  document.addEventListener('pizza:choose',event=>choose(event.detail,event.detail<wanted?-1:1));
  document.addEventListener('pizza:layout',invalidate);
  document.querySelectorAll('[data-rotate]').forEach(el=>el.onclick=()=>{
    const dir=+el.dataset.rotate;
    choose((wanted+dir+names.length)%names.length,dir);
  });
  model.addEventListener('keydown',event=>{
    if(['ArrowLeft','ArrowRight'].includes(event.key)){
      angle+=event.key==='ArrowRight'?-.35:.35;
      heldUntil=performance.now()+20000;
      event.preventDefault();wake();
    }
  });
  model.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0||transition)return;
    drag={x:event.clientX,time:performance.now()};
    heldUntil=performance.now()+20000;
    speed=0;
    model.setPointerCapture(event.pointerId);
  });
  model.addEventListener('lostpointercapture',()=>{drag=null;hoverX=hoverY=0});
  window.addEventListener('pointermove',event=>{
    if(!event.isPrimary)return;
    const box=model.getBoundingClientRect();
    if(event.pointerType==='mouse'||drag){
      hoverX=bound((event.clientX-box.left)/box.width-.5,-.85,.85);
      hoverY=bound((event.clientY-box.top)/box.height-.5,-.65,.65);
    }
    if(!drag)return;
    const delta=(drag.x-event.clientX)/box.width*5;
    const now=performance.now();
    angle+=delta;
    speed=bound(delta*1000/Math.max(16,now-drag.time),-4,4);
    drag={x:event.clientX,time:now};
    wake();
  });
  window.addEventListener('scroll',invalidate,{passive:true});
  window.addEventListener('resize',resize);
  window.addEventListener('load',resize);
  document.addEventListener('motionchange',invalidate);
  document.addEventListener('visibilitychange',invalidate);
  document.querySelectorAll('dialog').forEach(el=>el.addEventListener('close',invalidate));
  if(window.ResizeObserver){
    const observer=new ResizeObserver(resize);
    [area,stage,document.querySelector('main'),...stops].forEach(el=>observer.observe(el));
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    render=null;
    model.classList.remove('live');
  });
  canvas.addEventListener('webglcontextrestored',setup);
  sources[0].addEventListener('load',wake);
  setup();
})();
