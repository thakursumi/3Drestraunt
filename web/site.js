'use strict';
const $ = (selector, base=document) => base.querySelector(selector);
const $$ = (selector, base=document) => Array.from(base.querySelectorAll(selector));
const html = document.documentElement;
const header = $('#header');
const drawer = $('.hamburger');

function setNavigation(open) {
  header.classList.toggle('expanded', open);
  drawer.setAttribute('aria-expanded', String(open));
  drawer.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}
drawer.onclick = () => setNavigation(!header.classList.contains('expanded'));
document.addEventListener('click', event => {
  if (!drawer.contains(event.target)) setNavigation(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && header.classList.contains('expanded')) {
    setNavigation(false);
    drawer.focus();
  }
});
header.addEventListener('focusout', e => {
  if (!header.contains(e.relatedTarget)) setNavigation(false);
});
const navLinks = $$('#nav a');
const sections = navLinks.map(a => $(a.hash));
function onScroll() {
  header.classList.toggle('scrolled', scrollY>36);
  let index = sections.findLastIndex(el => el.getBoundingClientRect().top <= Math.max(100, innerHeight*.32));
  index = Math.max(index, 0);
  if (!navLinks[index].hasAttribute('aria-current')) {
    navLinks.forEach(a=>a.removeAttribute('aria-current'));
    navLinks[index].setAttribute('aria-current','page');
  }
}
window.addEventListener('scroll', onScroll, {passive:true});
window.addEventListener('resize', onScroll);
onScroll();
$('#year').textContent = new Date().getFullYear();

// Scalloped oven stamp and the torn edge of the red paper.
function stamp() {
  const points=[];
  for(let i=0; i<480; i++) {
    const theta=i*Math.PI/240, r=77+1.8*Math.cos(theta*24);
    points.push([(80+r*Math.cos(theta)).toFixed(2),(80+r*Math.sin(theta)).toFixed(2)].join(','));
  }
  $('.badge-edge').setAttribute('d', 'M'+points.join('L')+'Z');
  const edge = [];
  for(let i=0;i<=800;i++){
    const y = 45 + 20*Math.cos(i/75) + 7*Math.sin(i/15) + 4*Math.cos(i/3.3) + Math.random()*15;
    edge.push((i/8)+'% '+y.toFixed(1)+'%');
  }
  $('.tear').style.clipPath='polygon('+edge.join(',')+',100% 100%, 0% 100%)';
}
stamp();

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
function motion(pause) {
  html.classList.toggle('still',pause);
  $('#motion').textContent = pause ? 'Play animation' : 'Pause animation';
  document.dispatchEvent(new Event('motionchange'));
}
motion(motionQuery.matches);
motionQuery.addEventListener('change', () => motion(motionQuery.matches));
$('#motion').onclick=()=>motion(!html.classList.contains('still'));
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => entries.forEach(entry=>{
    if(entry.isIntersecting) {
      entry.target.classList.remove('awaiting');
      observer.unobserve(entry.target);
    }
  }), {rootMargin:'40px'});
  $$('.reveal').forEach(el=>{ el.classList.add('awaiting'); observer.observe(el); });
}

const lightbox=$('#lightbox');
const photos=$$('.pictures img');
let photoIndex=0;
function showPhoto(index) {
  photoIndex=(index+photos.length)%photos.length;
  const source=photos[photoIndex];
  $('img',lightbox).src=source.src;
  $('img',lightbox).alt=source.alt;
  $('p',lightbox).textContent=source.alt;
  if (!lightbox.open) lightbox.showModal();
}
photos.forEach((photo,i)=>photo.parentElement.onclick=()=>showPhoto(i));
$$('[data-photo]').forEach(button=>button.onclick=()=>showPhoto(photoIndex+Number(button.dataset.photo)));
lightbox.addEventListener('keydown',e=>{
  if (e.key==='ArrowRight') showPhoto(photoIndex+1);
  if (e.key==='ArrowLeft') showPhoto(photoIndex-1);
});
$$('dialog').forEach(dialog=>{
  $('.close',dialog).onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog || dialog.querySelector('.close:disabled')) return;
    const box=dialog.getBoundingClientRect();
    if(event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dialog.close();
  });
});

