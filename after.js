'use strict';
// What opens once the five days are over. It needs no connection: everything is drawn on the phone.
// Like journal.js, it sits inside a function and shares one name, `after`, with app.js.
(()=>{
const storageKey='2027-reset-after-v1';
const TAU=Math.PI*2,lap=TAU+.5; // each stroke runs over its own beginning, so no gap is left
// One stroke per day, from the outside in. The ground brightens from night to morning as they are painted.
const radii=[157,142,127,112,97],paints=['#f2a660','#df7656','#f0b3a4','#a13c66','#692446'];
const grounds=['#2a0b1c','#4d1734','#8a4257','#dda294','#f6dcc9','#fdf5ec'].map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)));
// Shown for a day without an entry. They never point out that nothing was written.
const lines=['You began.','You came back for a second day.','Halfway, and still here.','Four mornings, four evenings.','And then there was only today.'];
const ground=x=>{const i=Math.min(4,Math.floor(x)),t=x-i;return 'rgb('+grounds[i].map((v,k)=>Math.round(v+(grounds[i+1][k]-v)*t))+')'};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- Storage: where each stroke began, which way it went, and that day's two ratings. ---
let strokes=[];
const number=(v,low,high)=>typeof v==='number'&&v>=low&&v<=high;
try{const saved=JSON.parse(localStorage.getItem(storageKey));if(Array.isArray(saved?.strokes))for(const s of saved.strokes.slice(0,5)){if(!number(s?.at,-10,10)||![1,-1].includes(s.way)||!number(s.energy,1,5)||!number(s.clear,1,5))break;strokes.push({at:s.at,way:s.way,energy:s.energy,clear:s.clear})}}catch{}
function save(){try{localStorage.setItem(storageKey,JSON.stringify({strokes}))}catch{}}

// --- The brush. today/stroke.webp is the painted circle of this app, cut open and laid flat, so every stroke is real paint. ---
// The same stroke always gives the same marks, so the picture can be redrawn at any size.
const hash=(a,b,c)=>{let h=Math.imul(a+1,374761393)^Math.imul(b+1,668265263)^Math.imul(c+1,1274126177);h=Math.imul(h^h>>>13,1103515245);return ((h^h>>>16)>>>0)/4294967296};
const noise=(a,b,x)=>{const i=Math.floor(x),t=x-i,s=t*t*(3-2*t);return hash(a,b,i)*(1-s)+hash(a,b,i+1)*s};
const wobble=(d,a)=>Math.sin(a*2+d*1.9)*1.6+Math.sin(a*3+d*4.1)*1.1;
const offset=d=>[(hash(d,7,1)-.5)*5,(hash(d,7,2)-.5)*5];
const sheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
let paint=null;
const flat=new Image(),loaded=new Promise(done=>{flat.onload=()=>{const c=sheet(flat.width,flat.height),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(flat,0,0);paint=x.getImageData(0,0,c.width,c.height);done()};flat.onerror=done});
flat.src='today/stroke.webp';
// Day d (0 to 4) as two square layers: the first lap, and the end that runs over the beginning.
// Energy makes the stroke wider, clarity makes it smoother. On its outer side the brush picks up the paint of the day before, so the colours run into each other.
function layers(d,s,size){
 const u=size/390,half=9+s.energy*1.5,dry=.46-s.clear*.075,[ox,oy]=offset(d),cx=size/2+ox*u,cy=size/2+oy*u,colour=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),rgb=colour(paints[d]),last=colour(paints[Math.max(0,d-1)]);
 const rows=44,cells=420,grain=new Float32Array((rows+1)*(cells+1));
 for(let r=0;r<=rows;r++)for(let c=0;c<=cells;c++)grain[r*(cells+1)+c]=noise(d,r,c/(9+hash(d,r,5)*14));
 const out=[sheet(size,size),sheet(size,size)],pens=out.map(c=>c.getContext('2d')),datas=pens.map(x=>x.createImageData(size,size));
 const far=(radii[d]+half*1.3+4)*u,near=(radii[d]-half*1.3-4)*u,flip=d%2?-1:1;
 const look=(px,py,k)=>{ // smooth reading between the points of the flat stroke
  const w=paint?.width||2,h=paint?.height||2;if(!paint)return k?(Math.abs(py/h-.5)<.4?255:0):128;
  const x0=Math.max(0,Math.min(w-2,Math.floor(px))),y0=Math.max(0,Math.min(h-2,Math.floor(py))),fx=Math.max(0,Math.min(1,px-x0)),fy=Math.max(0,Math.min(1,py-y0)),p=paint.data,i=(y0*w+x0)*4+(k?3:0),j=i+w*4;
  return (p[i]*(1-fx)+p[i+4]*fx)*(1-fy)+(p[j]*(1-fx)+p[j+4]*fx)*fy};
 for(let y=Math.max(0,Math.floor(cy-far));y<Math.min(size,cy+far);y++)for(let x=Math.max(0,Math.floor(cx-far));x<Math.min(size,cx+far);x++){
  const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy);if(r>far||r<near)continue;
  const a=Math.atan2(dy,dx),lead=(((a-s.at)*s.way)%TAU+TAU)%TAU;
  for(let k=0;k<2;k++){
   const t=(lead+k*TAU)/lap;if(t>1)break;
   const press=.72+.28*Math.min(1,t*12),v=(r/u-radii[d]-wobble(d,a))/(half*press)/1.25;if(v<-1||v>1)continue;
   const py=(v*flip*.5+.5)*((paint?.height||2)-1),px=t*((paint?.width||2)-1);let alpha=look(px,py,1);if(alpha<4)continue;
   const gr=(v+1)/2*rows,g0=Math.min(rows-1,Math.floor(gr)),gf=gr-g0,gc=Math.round(t*cells),n=grain[g0*(cells+1)+gc]*(1-gf)+grain[(g0+1)*(cells+1)+gc]*gf;
   const cut=Math.min((n-dry*(.55+.55*v*v))/.07+.5,(t-noise(d,8,(v+1)*9)*.03)/.005);if(cut<=0)continue;alpha*=Math.min(1,cut);
   const tone=1+(look(px,py,0)-128)/128*.55+(n-.5)*.16,i=(y*size+x)*4,o=datas[k].data;
   const wet=Math.max(0,Math.min(1,(v+(n-.5)*1.5+.35)/1.15)),m=wet*wet*(3-2*wet);
   for(let c=0;c<3;c++)o[i+c]=(rgb[c]*(1-m)+last[c]*m)*tone;o[i+3]=alpha;
  }
 }
 pens.forEach((p,k)=>p.putImageData(datas[k],0,0));return out;
}
// Shows a layer between two angles. The moving edge is ragged, like bristles, not cut with a knife.
function reveal(ctx,layer,d,s,from,to){
 if(to<=from)return;
 const size=layer.width,u=size/390,[ox,oy]=offset(d),cx=size/2+ox*u,cy=size/2+oy*u,point=(a,r)=>ctx.lineTo(cx+Math.cos(s.at+s.way*a)*r*u,cy+Math.sin(s.at+s.way*a)*r*u),inner=radii[d]-28,outer=radii[d]+28;
 ctx.save();ctx.beginPath();
 for(let i=0;i<=90;i++)point(from+(to-from)*i/90,outer);
 for(let i=0;i<=56;i++){const r=outer+(inner-outer)*i/56;point(Math.max(from,to-hash(d,i,9)**2*Math.min(.16,to-from)),r)}
 for(let i=90;i>=0;i--)point(from+(to-from)*i/90,inner);
 ctx.closePath();ctx.clip();ctx.drawImage(layer,0,0);ctx.restore();
}
function whole(ctx,d,s,size){for(const l of layers(d,s,size))ctx.drawImage(l,0,0)}
function picture(width,height,size,cy,caption){
 const c=sheet(width,height),ctx=c.getContext('2d');
 if(caption){ctx.fillStyle='#fdf5ec';ctx.fillRect(0,0,width,height)}
 ctx.save();ctx.translate((width-size)/2,cy-size/2);strokes.forEach((s,d)=>whole(ctx,d,s,size));ctx.restore();
 if(caption){ctx.fillStyle='#4d1734';ctx.textAlign='center';ctx.font='400 '+Math.round(size*.045)+'px Fraunces,Georgia,serif';ctx.fillText(caption,width/2,cy+size*.54)}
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
let barColour='',canvas,ctx,base,now=null,finger=null,auto=0,later=0,file=null;
const part=name=>box.querySelector('[data-part='+name+']');
function light(x){const c=ground(x);box.style.backgroundColor=c;if(bar)bar.content=c;box.classList.toggle('day',x>2.45)}
function core(top,big,word){part('core').innerHTML='<span>'+top+'</span><strong class="'+(word?'word':'')+'">'+big+'</strong>'}
function tell(small,text){const el=part('words');el.innerHTML=(small?'<small>'+small+'</small>':'')+'<p>'+text+'</p>';el.classList.remove('in');void el.offsetWidth;el.classList.add('in')}
function short(text){const s=text.replace(/\s+/g,' ');return s.length<=120?s:s.slice(0,120).replace(/\s+\S*$/,'')+'…'}
function guide(){part('guide').style.setProperty('--r',radii[strokes.length]??0)}
// Read straight from the journal's storage, so journal.js can change its screens freely. The evening comes first.
function written(d){try{const day=JSON.parse(localStorage.getItem('2027-reset-journal-v1')).days[d];return ['evening','lunch','morning'].map(m=>typeof day[m]==='string'?day[m].trim():'').find(Boolean)||''}catch{return ''}}
const words={energy:['empty','low','steady','good','strong'],clear:['foggy','hazy','okay','clear','sharp']};
function begin(at){
 const d=strokes.length,feel=journalFeel(d+1)||{},wrote=written(d+1);
 now={at,way:0,energy:feel.energy??3,clear:feel.clear??3,turned:0};
 core('Day',d+1);
 if(wrote)tell('On Day '+(d+1)+' you wrote','“'+esc(short(wrote))+'”');else tell('',lines[d]);
}
function turn(to){
 if(!now)return;
 now.turned=Math.max(now.turned,Math.min(lap,to));
 const d=strokes.length,end=now.turned>lap*.985;now.layers??=layers(d,now,canvas.width);
 ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(base,0,0);
 if(now.turned>=TAU||end)ctx.drawImage(now.layers[0],0,0);else reveal(ctx,now.layers[0],d,now,0,now.turned);
 if(end)ctx.drawImage(now.layers[1],0,0);else reveal(ctx,now.layers[1],d,now,0,now.turned-TAU);
 light(d+(end?1:now.turned/lap));
 if(end){const x=base.getContext('2d');x.clearRect(0,0,base.width,base.height);x.drawImage(canvas,0,0);close()}
}
function close(){
 const {at,way,energy,clear}=now;strokes.push({at,way,energy,clear});now=null;finger=null;cancelAnimationFrame(auto);auto=0;save();
 ring([notes[strokes.length-1]]);guide();
 part('hint').textContent=strokes.length<5?'Next, Day '+(strokes.length+1)+'.':'';
 if(strokes.length===5)later=setTimeout(finish,reduced()?1500:3200);
}
// A tap, VoiceOver or a keyboard paints the circle without tracing it.
function play(){
 if(auto||strokes.length>=5)return;
 if(!now)begin(-2.2);if(!now.way)now.way=1;
 if(reduced()){turn(lap);return}
 const from=now.turned,began=performance.now();
 const frame=t=>{if(!now)return;auto=requestAnimationFrame(frame);const p=Math.min(1,(t-began)/2200);turn(from+(lap-from)*(p<.5?2*p*p:1-(2-2*p)**2/2))};
 auto=requestAnimationFrame(frame);
}
function change(){
 const was=journalFeel(0)||{},is=id=>(journalFeel(6)||{})[id]??(journalFeel(5)||{})[id];
 // Only said when it went up. A number that fell is not news for this screen.
 return [['clear','Your mind went from '],['energy','Your energy went from ']].filter(([id])=>was[id]&&is(id)>was[id]).map(([id,start])=>start+words[id][was[id]-1]+' to '+words[id][is(id)-1]+'.').join(' ');
}
function finish(){
 if(!box.open)return;
 const rated=[1,2,3,4,5].some(d=>{const f=journalFeel(d)||{};return f.energy||f.clear}),up=change();
 light(5);box.classList.add('whole');core('Five days','Whole',true);part('hint').textContent='';
 part('words').innerHTML='<h1>You closed the circle</h1><p>All week it stayed a little open. Now it is yours, and there is no other like it.'+(rated?' The strokes are wider on days with more energy, and smoother on days your mind was clear.':'')+'</p>'+(up?'<p>'+up+'</p>':'');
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
 canvas=part('canvas');canvas.width=canvas.height=Math.round(size*sharp);ctx=canvas.getContext('2d');base=sheet(canvas.width,canvas.width);stage.style.setProperty('--u',size/390+'px');
 strokes.forEach((s,d)=>whole(base.getContext('2d'),d,s,base.width));ctx.drawImage(base,0,0);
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
document.addEventListener('click',async e=>{if(e.target.closest('[data-after=open]')&&!box.open){wake();if(!paint)await loaded;open()}});

// --- Shared with app.js ---
// Opens after Day 5, whatever was ticked or written. If the five days were stopped before that, this stays silent.
function ready(){const end=Date.parse(eventText(files['Session.md']||'','Ended'));return programDay(Number.isFinite(end)?Math.min(end,Date.now()):Date.now())>=6}
let thumb='';
function row(){
 if(!ready())return '';
 const whole=strokes.length===5;if(whole&&!thumb){if(!paint){loaded.then(()=>{if(paint&&page==='today')render()});return ''}thumb=picture(252,252,290,126).toDataURL()}
 if(!whole)return '<button class="afterNew" data-after="open"><img src="today/ring-light.webp" alt=""><span><b>Something is waiting for you</b></span>'+chevron+'</button>';
 return '<button class="dishRow afterRow" data-after="open"><img src="'+thumb+'" alt=""><span><small>Painted by you</small><b>Your circle</b></span>'+chevron+'</button>';
}
window.after={row};
})();
