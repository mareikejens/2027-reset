'use strict';
// What opens once the five days are over. It needs no connection: everything is drawn on the phone.
// Like journal.js, it sits inside a function and shares one name, `after`, with app.js.
(()=>{
const storageKey='2027-reset-after-v1';
const TAU=Math.PI*2,lap=TAU+.22; // each stroke overlaps its own beginning a little, so no gap is left
// One stroke per day, from the outside in. The ground brightens from night to morning as they are painted.
const radii=[157,142,127,112,97],paints=['#f2a660','#df7656','#f0b3a4','#a13c66','#692446'];
const grounds=['#2a0b1c','#4d1734','#8a4257','#dda294','#f6dcc9','#fdf5ec'].map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)));
// Shown for a day without an entry. They never point out that nothing was written.
const lines=['You began.','You came back for a second day.','The middle, and you were in it.','Four mornings, four evenings.','And then there was only today.'];
const ground=x=>{const i=Math.min(4,Math.floor(x)),t=x-i;return 'rgb('+grounds[i].map((v,k)=>Math.round(v+(grounds[i+1][k]-v)*t))+')'};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- Storage: where each stroke began, which way it went, and that day's two ratings. ---
let strokes=[];
const number=(v,low,high)=>typeof v==='number'&&v>=low&&v<=high;
try{const saved=JSON.parse(localStorage.getItem(storageKey));if(Array.isArray(saved?.strokes))for(const s of saved.strokes.slice(0,5)){if(!number(s?.at,-10,10)||![1,-1].includes(s.way)||!number(s.energy,1,5)||!number(s.clear,1,5))break;strokes.push({at:s.at,way:s.way,energy:s.energy,clear:s.clear})}}catch{}
function save(){try{localStorage.setItem(storageKey,JSON.stringify({strokes}))}catch{}}

// --- The brush. The same stroke always gives the same marks, so the picture can be redrawn at any size. ---
const hash=(a,b,c)=>{let h=Math.imul(a+1,374761393)^Math.imul(b+1,668265263)^Math.imul(c+1,1274126177);h=Math.imul(h^h>>>13,1103515245);return ((h^h>>>16)>>>0)/4294967296};
const noise=(a,b,x)=>{const i=Math.floor(x),t=x-i,s=t*t*(3-2*t);return hash(a,b,i)*(1-s)+hash(a,b,i+1)*s};
const steps=240,hairs=54;
function shade(hex,by){return 'rgb('+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*(1+by)))))+')'}
// Draws steps from..to of day d (0 to 4). Energy makes the stroke wider, clarity makes it smoother.
function brush(ctx,unit,cx,cy,d,s,from,to){
 if(to<=from)return;
 const wide=19+s.energy*3,dry=.5-s.clear*.07,ox=(hash(d,7,1)-.5)*5,oy=(hash(d,7,2)-.5)*5;
 ctx.lineCap='butt';
 for(let h=0;h<hairs;h++){
  const across=(h+.5)/hairs*2-1,edge=Math.abs(across)**3;
  ctx.strokeStyle=shade(paints[d],(hash(d,h,3)-.5)*.2);ctx.lineWidth=unit*(wide/hairs)*(1.25+hash(d,h,4)*.9);ctx.beginPath();
  let down=false;
  for(let i=from;i<to;i++){
   const t=i/steps,press=Math.min(1,.3+t*9)*Math.min(1,.18+(1-t)*5);
   const lift=dry*(.35+edge*.9)+Math.max(0,t-.72)*.9*(.4+edge);
   if(noise(d,h,i/(7+hash(d,h,5)*12))<lift){down=false;continue}
   const point=k=>{const a=s.at+s.way*lap*k/steps,r=radii[d]+across*wide/2*press+(noise(d,99,k/26)-.5)*5;return [cx+(Math.cos(a)*r+ox)*unit,cy+(Math.sin(a)*r+oy)*unit]};
   if(!down)ctx.moveTo(...point(i));ctx.lineTo(...point(i+1.15));down=true;
  }
  ctx.stroke();
 }
}
function picture(width,height,size,cy,caption){
 const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d');
 if(caption){ctx.fillStyle='#fdf5ec';ctx.fillRect(0,0,width,height)}
 strokes.forEach((s,d)=>brush(ctx,size/390,width/2,cy,d,s,0,steps));
 if(caption){ctx.fillStyle='#4d1734';ctx.textAlign='center';ctx.font='400 '+Math.round(size*.045)+'px Fraunces,Georgia,serif';ctx.fillText(caption,width/2,cy+size*.56)}
 return c;
}

// --- Sound: one soft note when a circle closes. The silent switch on the phone mutes it. ---
let audio=null;
const notes=[293.66,369.99,440,554.37,587.33];
function wake(){try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume?.()}catch{}}
function ring(list){
 if(!audio)return;
 list.forEach((f,i)=>[1,2.01].forEach((m,k)=>{
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.16;
  o.frequency.value=f*m;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(k?.018:.07,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+3.2);
  o.connect(g).connect(audio.destination);o.start(t);o.stop(t+3.3);
 }));
}

// --- The screen ---
const box=document.createElement('dialog');box.className='after';box.setAttribute('aria-label','Your five days');document.body.append(box);
const bar=document.querySelector('meta[name=theme-color]');
let barColour='',canvas,ctx,unit=1,centre=0,now=null,finger=null,auto=0,later=0,file=null;
const part=name=>box.querySelector('[data-part='+name+']');
function light(x){const c=ground(x);box.style.backgroundColor=c;if(bar)bar.content=c;box.classList.toggle('day',x>2.45)}
function core(top,big,word){part('core').innerHTML='<span>'+top+'</span><strong class="'+(word?'word':'')+'">'+big+'</strong>'}
function tell(small,text){const el=part('words');el.innerHTML=(small?'<small>'+small+'</small>':'')+'<p>'+text+'</p>';el.classList.remove('in');void el.offsetWidth;el.classList.add('in')}
function short(text){const s=text.replace(/\s+/g,' ');return s.length<=120?s:s.slice(0,120).replace(/\s+\S*$/,'')+'…'}
function guide(){part('guide').style.setProperty('--r',radii[strokes.length]??0)}
function begin(at){
 const d=strokes.length,feel=journalFeel(d+1)||{},wrote=journal.words(d+1);
 now={at,way:0,energy:feel.energy??3,clear:feel.clear??3,turned:0,drawn:0};
 core('Day',d+1);
 if(wrote)tell('On Day '+(d+1)+' you wrote','“'+esc(short(wrote))+'”');else tell('',lines[d]);
}
function turn(to){
 if(!now)return;
 now.turned=Math.max(now.turned,Math.min(TAU,to));
 const upto=Math.floor(now.turned/TAU*steps),d=strokes.length;
 brush(ctx,unit,centre,centre,d,now,now.drawn,upto);now.drawn=Math.max(now.drawn,upto);
 light(d+now.turned/TAU);
 if(now.turned>=TAU-.001)close();
}
function close(){
 const {at,way,energy,clear}=now;strokes.push({at,way,energy,clear});now=null;finger=null;cancelAnimationFrame(auto);auto=0;save();
 ring([notes[strokes.length-1]]);guide();
 part('hint').textContent=strokes.length<5?'Now Day '+(strokes.length+1)+'.':'';
 if(strokes.length===5)later=setTimeout(finish,reduced()?1500:3200);
}
// A tap, VoiceOver or a keyboard paints the circle without tracing it.
function play(){
 if(auto||strokes.length>=5)return;
 if(!now)begin(-2.2);if(!now.way)now.way=1;
 if(reduced()){turn(TAU);return}
 const from=now.turned,began=performance.now();
 const frame=t=>{if(!now)return;auto=requestAnimationFrame(frame);const p=Math.min(1,(t-began)/2200);turn(from+(TAU-from)*(p<.5?2*p*p:1-(2-2*p)**2/2))};
 auto=requestAnimationFrame(frame);
}
function change(){
 const was=journalFeel(0)||{},is=id=>(journalFeel(6)||{})[id]??(journalFeel(5)||{})[id],words=journal.eveningWords;
 // Only said when it went up. A number that fell is not news for this screen.
 return [['clear','Your mind went from '],['energy','Your energy went from ']].filter(([id])=>was[id]&&is(id)>was[id]).map(([id,start])=>start+words[id][was[id]-1]+' to '+words[id][is(id)-1]+'.').join(' ');
}
function finish(){
 if(!box.open)return;
 const rated=[1,2,3,4,5].some(d=>{const f=journalFeel(d)||{};return f.energy||f.clear}),up=change();
 light(5);box.classList.add('whole');core('Five days','Whole',true);part('hint').textContent='';
 part('words').innerHTML='<h1>You closed the circle</h1><p>All week it stayed a little open. Now it is yours, and there is no other like it.'+(rated?' It is wider where you had energy and smoother where your mind was clear.':'')+'</p>'+(up?'<p>'+up+'</p>':'');
 part('words').classList.add('in');
 part('end').innerHTML='<button class="big primary" data-after="save">Keep the picture</button><button class="textLink" data-after="close">Close</button>';
 ring([notes[0],notes[2],notes[4]]);
 // Made ahead of time: the share sheet only opens directly after a tap.
 const first=longDate(1),last=longDate(5),month=d=>d.toLocaleDateString('en-GB',{month:'long'});
 const dates=first.getDate()+(month(first)===month(last)?'':' '+month(first))+' to '+last.getDate()+' '+month(last)+' '+last.getFullYear();
 document.fonts.load('400 48px Fraunces').catch(()=>{}).then(()=>picture(1290,2796,1180,1500,dates).toBlob(b=>{file=b},'image/png'));
}
async function keep(){
 if(!file)return;
 const f=new File([file],'2027-reset-circle.png',{type:'image/png'});
 if(!window.fiveVault&&matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]}))try{await navigator.share({files:[f]});return}catch(err){if(err.name==='AbortError')return}
 download(file,f.name);
}
function open(){
 wake();clearTimeout(later);now=null;finger=null;box.className='after';
 box.innerHTML='<button class="leave" data-after="close" aria-label="Close">×</button><div class="stage" data-part="stage" role="button" tabindex="0" aria-label="Paint the next circle"><i class="guide" data-part="guide"></i><canvas data-part="canvas"></canvas><div class="centre" data-part="core"></div></div><div class="words" data-part="words" aria-live="polite"></div><p class="hintLine" data-part="hint"></p><div class="end" data-part="end"></div>';
 barColour=bar?.content;box.showModal();
 const stage=part('stage'),size=stage.clientWidth,sharp=Math.min(3,devicePixelRatio||1);
 canvas=part('canvas');canvas.width=canvas.height=Math.round(size*sharp);ctx=canvas.getContext('2d');unit=canvas.width/390;centre=canvas.width/2;stage.style.setProperty('--u',size/390+'px');
 strokes.forEach((s,d)=>brush(ctx,unit,centre,centre,d,s,0,steps));
 if(strokes.length===5){finish();return}
 light(strokes.length);guide();core('Day',strokes.length+1);
 tell('',strokes.length?'Your circles are still here.':'Five days, five circles.');
 part('hint').textContent='Paint around the ring with your finger.';
 stage.focus({preventScroll:true});
}
const angle=e=>{const r=canvas.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;return {a:Math.atan2(y,x),far:Math.hypot(x,y)>r.width*.1}};
box.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||!e.target.closest('.stage')||strokes.length>=5||auto)return;
 const {a}=angle(e);finger={id:e.pointerId,last:a,sum:0,base:now?.turned||0,x:e.clientX,y:e.clientY,moved:false};
 try{e.target.closest('.stage').setPointerCapture(e.pointerId)}catch{}
});
box.addEventListener('pointermove',e=>{
 if(!finger||e.pointerId!==finger.id)return;
 if(!finger.moved){if(Math.hypot(e.clientX-finger.x,e.clientY-finger.y)<8)return;finger.moved=true;if(!now)begin(finger.last)}
 const {a,far}=angle(e);if(!far){finger.last=a;return}
 let step=a-finger.last;if(step>Math.PI)step-=TAU;if(step<-Math.PI)step+=TAU;finger.last=a;finger.sum+=step;
 // The first clear movement decides the direction. Going back does not unpaint anything.
 if(!now.way){if(Math.abs(finger.sum)<.06)return;now.way=Math.sign(finger.sum)}
 turn(finger.base+finger.sum*now.way);
});
const lift=e=>{
 if(!finger||e.pointerId!==finger.id)return;const tapped=!finger.moved&&e.type==='pointerup';finger=null;wake();
 if(tapped)play();else if(now)part('hint').textContent='Keep going from anywhere.';
};
box.addEventListener('pointerup',lift);box.addEventListener('pointercancel',lift);
box.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('.stage')){e.preventDefault();play()}});
box.addEventListener('click',e=>{
 const what=e.target.closest('[data-after]')?.dataset.after;
 if(what==='close')box.close();else if(what==='save')keep();
 // VoiceOver sends a click without pointer events.
 else if(e.detail===0&&e.target.closest('.stage'))play();
});
box.addEventListener('close',()=>{clearTimeout(later);cancelAnimationFrame(auto);auto=0;now=null;finger=null;file=null;if(bar&&barColour)bar.content=barColour;box.innerHTML='';render()});
document.addEventListener('click',e=>{if(e.target.closest('[data-after=open]'))open()});

// --- Shared with app.js ---
// Opens after Day 5, whatever was ticked or written. If the five days were stopped before that, this stays silent.
function ready(){const end=Date.parse(eventText(files['Session.md']||'','Ended'));return programDay(Number.isFinite(end)?Math.min(end,Date.now()):Date.now())>=6}
let thumb='';
function row(){
 if(!ready())return '';
 const whole=strokes.length===5;if(whole&&!thumb)thumb=picture(252,252,290,126).toDataURL();
 return '<button class="dishRow afterRow'+(whole?'':' new')+'" data-after="open"><img src="'+(whole?thumb:'today/ring.webp')+'" alt=""><span><small>'+(whole?'Painted by you':'For you')+'</small><b>'+(whole?'Your circle':'Something is waiting')+'</b></span>'+chevron+'</button>';
}
window.after={row};
})();
