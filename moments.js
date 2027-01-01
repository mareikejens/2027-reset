'use strict';
// Small moments on Today: marks that coffee and soup leave on the page, and a breathing exercise inside the circle.
// Loaded before app.js, and uses its food(), plan and shownDay() once the app runs.
const moments=(()=>{
 // Marks. Places are in a 390px wide drawing, one per day: [x, y, radius]. They sit around the circle and never under the day number.
 const coffeePlaces=[[354,370,31],[24,92,32],[27,374,32],[13,240,30],[384,264,28]];
 const soupPlaces=[[[298,387,7],[338,62,7]],[[374,312,7],[72,58,6]],[[74,388,6],[16,188,8]],[[8,300,6],[378,216,8]],[[314,372,6],[318,86,6]]];
 const soupColours={'Glow carrot and ginger soup':'#e5843c','Tomato and red pepper soup':'#c8492f','Lemony zucchini, pea and tofu soup':'#86a548'};
 const lunch=1,dinner=3,coffee=5;
 // The same seed always gives the same shape, so a mark looks the same each time the app opens.
 const random=seed=>()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
 function loop(x,y,radius){const n=48;return 'M'+Array.from({length:n},(_,i)=>{const a=i/n*2*Math.PI,r=radius(a);return (x+r*Math.cos(a)).toFixed(1)+' '+(y+r*Math.sin(a)).toFixed(1)}).join('L')+'Z'}
 function coffeeRing(x,y,r,seed){
  const next=random(seed),turn=next()*6.28,wave=next()*6.28;
  const edge=a=>r+.5*Math.sin(3*a+wave)+.3*Math.sin(7*a),width=a=>.35+1.7*(1+Math.sin(a+turn))+.5*Math.sin(5*a+wave);
  return '<path fill-rule="evenodd" d="'+loop(x,y,edge)+loop(x,y,a=>edge(a)-Math.max(.25,width(a)))+'"/><path class="soft" d="'+loop(x,y,a=>edge(a)-3)+'"/>';
 }
 function soupDrop(x,y,r,seed){
  const next=random(seed),wave=next()*6.28,side=next()*6.28,blob=a=>r*(1+.1*Math.sin(2*a+wave)+.06*Math.sin(3*a));
  return '<path class="drop" d="'+loop(x,y,blob)+'"/><circle cx="'+(x+r*1.75*Math.cos(side)).toFixed(1)+'" cy="'+(y+r*1.75*Math.sin(side)).toFixed(1)+'" r="'+(r*.2).toFixed(1)+'"/>';
 }
 let drawn=null;
 // Everything eaten up to the day on screen. Something not eaten simply has no mark.
 function marks(){
  const n=shownDay();if(n<1||n>5)return '';
  const found=[];
  for(let d=1;d<=n;d++){
   const eaten=food(d).portions;
   if(eaten[coffee]>0)found.push([d+'-'+coffee,'#8d6648',coffeeRing(...coffeePlaces[d-1],d*7919)]);
   [lunch,dinner].forEach((slot,i)=>{const colour=soupColours[plan[d-1][slot]];if(eaten[slot]>0&&colour)found.push([d+'-'+slot,colour,soupDrop(...soupPlaces[d-1][i],d*104729+slot)])});
  }
  const before=drawn;drawn=new Set(found.map(([id])=>id));
  return '<svg class="marks" aria-hidden="true" viewBox="0 0 390 720" preserveAspectRatio="xMidYMin meet">'+found.map(([id,colour,shape])=>'<g fill="'+colour+'" stroke="'+colour+'"'+(before&&!before.has(id)?' class="new"':'')+'>'+shape+'</g>').join('')+'</svg>';
 }

 // Breathing. Hold the circle to start, let go to stop. A short tap still opens the week.
 // Painted circles fill the ring from the inside on the in-breath and empty from the outside on the out-breath.
 for(const src of ['today/breath-paint.webp','today/breath-edge.webp'])new Image().src=src; // fetched early, so the first breath has its paint
 const holdMs=350,settleMs=700,inMs=4000,outMs=7000;
 let held=null,timer=0,breathing=false,ignoreClick=false;
 function step(circle,word,scale,ms,next){
  circle.style.setProperty('--breath',scale);circle.style.setProperty('--pace',ms+'ms');
  if(word)circle.querySelector('.breathWord:not(.leaving)').textContent=word;
  circle.querySelector('.bloom:not(.leaving)').classList.toggle('full',word==='Breathe in');
  timer=setTimeout(next,ms);
 }
 function start(circle){
  breathing=true;ignoreClick=true;
  circle.insertAdjacentHTML('afterbegin','<span class="bloom" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><b></b></span>');
  circle.insertAdjacentHTML('beforeend','<span class="breathWord" aria-hidden="true"></span>');
  document.body.classList.add('breathing');
  const breatheIn=()=>step(circle,'Breathe in',1.06,inMs,breatheOut),breatheOut=()=>step(circle,'Breathe out',.88,outMs,breatheIn);
  step(circle,'',.88,settleMs,breatheIn);
 }
 function stop(){
  clearTimeout(timer);const circle=held?.circle;held=null;
  if(!breathing)return;
  breathing=false;document.body.classList.remove('breathing');
  circle.style.setProperty('--breath',1);circle.style.setProperty('--pace','800ms');
  // Removed once faded. A new hold within that time adds its own.
  circle.querySelectorAll('.bloom,.breathWord').forEach(x=>{x.classList.add('leaving');setTimeout(()=>x.remove(),400)});
  // The click that follows letting go must not open the week.
  setTimeout(()=>ignoreClick=false,350);
 }
 document.addEventListener('pointerdown',e=>{
  const circle=e.target.closest('.today .circle');if(!circle||!e.isPrimary||e.button)return;
  stop();held={circle,x:e.clientX,y:e.clientY};timer=setTimeout(()=>start(circle),holdMs);
 });
 document.addEventListener('pointermove',e=>{if(held&&!breathing&&e.isPrimary&&Math.hypot(e.clientX-held.x,e.clientY-held.y)>12)stop()});
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{if(held&&e.isPrimary)stop()});
 // Without this the page would scroll under a finger that drifts, and the phone would end the hold.
 document.addEventListener('touchmove',e=>{if(breathing&&e.cancelable)e.preventDefault()},{passive:false});
 document.addEventListener('contextmenu',e=>{if(e.target.closest('.today .circle'))e.preventDefault()});
 document.addEventListener('click',e=>{if(ignoreClick&&e.target.closest('.circle')){e.preventDefault();e.stopPropagation()}},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 return {marks};
})();
