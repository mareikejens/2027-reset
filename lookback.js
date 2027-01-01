'use strict';
// The look-back: appears once the fast is over, or was ended early. It only reads what Today and the Journal stored.
// Everything it says follows from fixed rules below. Nothing leaves the phone.
(()=>{
const names={clear:'Mental clarity',mood:'Mood',energy:'Energy',sleep:'Sleep'},keys=Object.keys(names);
const parts=['morning','lunch','evening'],usualHour=[7.5,13,21],slotHour=[8,12.5,15.5,19,20.5,7.2];
const timesKey='2027-reset-times-v1',garminKey='2027-reset-garmin-v1';
// The values the Garmin file may hold: [name in the file, label, how to show it].
const watch=[['sleepMinutes','Hours asleep',v=>(v/60).toFixed(1)],['hrv','HRV',Math.round],['restingHr','Resting HR',Math.round],['stress','Stress',Math.round],['bodyBatteryHigh','Battery high',Math.round],['bodyBatteryLow','Battery low',Math.round]];
const stored=key=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}};

// --- What was noted ---
let D=null; // {last, days}, read again each time the page is drawn
const isOpen=()=>['Ended early','Cycle complete'].includes(clockState().status);
function read(){
 const times=stored(timesKey)||{},entries=journal.days();
 // A time counts only if it falls on that day. Something filled in later keeps its place, but shows no time.
 const timeOf=(d,what)=>{const t=times[d]?.[what]?.first;return Number.isFinite(t)&&calendarDays(longDate(d),t)===0?new Date(t).getHours()+new Date(t).getMinutes()/60:null};
 const days=entries.map((e,d)=>{
  const mood=[e.morningMood,e.lunchMood,e.overall],ids=[['morningMood','sleepQuality','morning'],['lunchMood','energyLevel','lunch'],['overall','clarity','evening']];
  const at=ids.map(list=>{const all=list.map(id=>timeOf(d,id)).filter(t=>t!==null);return all.length?Math.min(...all):null});
  const log=d>0&&d<6?food(d):{portions:[],extra:[]};
  return {sleep:e.sleepQuality,energy:e.energyLevel,clear:e.clarity,mood,texts:parts.map(p=>(e[p]||'').trim()),at,
   food:[...log.portions.map((n,i)=>n>0&&{name:slots[i],at:timeOf(d,slots[i]),order:slotHour[i],meal:mealSlots.includes(i)}),...log.extra.map(x=>({name:x.label.replace(/ · .*/,''),at:timeOf(d,'Extra: '+x.label),order:16}))].filter(Boolean)};
 });
 const used=d=>keys.some(k=>val(days[d],k))||days[d].texts.some(Boolean)||days[d].food.length>0;
 // After an early stop the page ends on that day, or later if something was still noted.
 const last=clockState().status==='Ended early'?Math.max(clockState().d,...days.map((_,d)=>used(d)?d:0)):6;
 D={last,days:days.slice(0,last+1)};
}
const avg=a=>a.reduce((sum,x)=>sum+x,0)/a.length;
function val(x,k){if(k!=='mood')return x[k]||0;const m=x.mood.filter(Boolean);return m.length?Math.round(avg(m)):0}
const dayName=d=>d===6?'the day after':'Day '+d;
const weekday=d=>longDate(d).toLocaleDateString('en-GB',{weekday:'long'});
const range=()=>{const a=longDate(0),b=longDate(D.last),month=x=>x.toLocaleDateString('en-GB',{month:'long'});return a.getDate()+(month(a)===month(b)?'':' '+month(a))+' to '+b.getDate()+' '+month(b)};
const moods=()=>D.days.flatMap((x,d)=>x.mood.map((v,m)=>({d,m,v})).filter(p=>p.v));
const ends=k=>{const n=D.days.map((x,d)=>[d,val(x,k)]).filter(x=>x[1]);return n.length>1?[n[0],n.at(-1)]:null};
const lowest=()=>moods().reduce((a,b)=>b.v<a.v?b:a),highest=()=>moods().reduce((a,b)=>b.v>=a.v?b:a);

// --- The headline: the biggest change, up or down. Then a dip that passed. Then whether mood stayed level. ---
function headline(){
 const clear=ends('clear'),m=moods(),change=clear?clear[1][1]-clear[0][1]:0;
 if(m.length<2&&!clear)return ['Here are your days','There are too few ratings for a curve. Everything you did note is below.'];
 const first=m[0],end=m.at(-1),shift=m.length>1?end.v-first.v:0,low=m.length?lowest():null;
 if(Math.abs(change)>=2&&Math.abs(change)>=Math.abs(shift))return [change>0?'Your mind felt clearer at the end':'Your mind felt less clear at the end','Mental clarity went from '+clear[0][1]+' on '+dayName(clear[0][0])+' to '+clear[1][1]+' on '+dayName(clear[1][0])+'.'];
 if(m.length<2)return ['Your mind felt about as clear as before','Mental clarity was '+clear[0][1]+' on '+dayName(clear[0][0])+' and '+clear[1][1]+' on '+dayName(clear[1][0])+'.'];
 if(Math.abs(shift)>=2)return [shift>0?'Your mood was higher at the end':'Your mood was lower at the end','It went from '+first.v+' on '+dayName(first.d)+' to '+end.v+' on '+dayName(end.d)+'.'];
 if(first.v-low.v>=2&&end.v-low.v>=2)return [m.every(p=>p.v>low.v||p.d===low.d)?weekday(low.d)+' was the hardest, and it passed':'Your mood dipped, and came back','Your mood was '+low.v+' at its lowest and '+end.v+' when you last noted it.'];
 const high=highest();
 return [high.v-low.v<=2?'Your mood held steady':'Your mood went up and down',high.v===low.v?'It was '+low.v+' every time you noted it.':'It stayed between '+low.v+' and '+high.v+'.'];
}

// --- The pieces of the page ---
function curve(){
 const P=moods();if(P.length<2)return '';
 const W=402,H=214,step=(W-52)/((D.last+1)*3-1),x=p=>26+(p.d*3+p.m)*step,y=p=>H-38-(p.v-1)/9*(H-76),low=lowest(),high=highest();
 let line='',gaps='',area='M'+x(P[0])+' '+(H-24)+'L'+x(P[0])+' '+y(P[0]);
 P.forEach((p,i)=>{
  const q=P[i-1];if(!q){line+='M'+x(p)+' '+y(p);return}
  const mid=(x(q)+x(p))/2,gap=p.d*3+p.m-q.d*3-q.m>1,bend='C'+mid+' '+y(q)+' '+mid+' '+y(p)+' '+x(p)+' '+y(p);
  // Nothing was noted in between: dots instead of a line.
  if(gap){gaps+='M'+x(q)+' '+y(q)+'L'+x(p)+' '+y(p);line+='M'+x(p)+' '+y(p);area+='L'+x(p)+' '+y(p)}else{line+=bend;area+=bend}
 });
 area+='L'+x(P.at(-1))+' '+(H-24)+'Z';
 const mark=(p,up)=>'<circle class="lbPoint" cx="'+x(p)+'" cy="'+y(p)+'" r="6.5"/><text class="lbBig" text-anchor="middle" x="'+x(p)+'" y="'+(y(p)+(up?-14:27))+'">'+p.v+'</text>';
 return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Your mood from 1 to 10. Lowest '+low.v+' on '+weekday(low.d)+', highest '+high.v+' on '+weekday(high.d)+'."><defs><linearGradient id="lbGlow" x2="0" y2="1"><stop stop-color="#f2a660" stop-opacity=".5"/><stop offset="1" stop-color="#f2a660" stop-opacity="0"/></linearGradient></defs><path d="'+area+'" fill="url(#lbGlow)"/><path class="lbGap" d="'+gaps+'"/><path class="lbLine" d="'+line+'"/>'+mark(high,true)+(low.v<high.v?mark(low,false):'')
  +D.days.map((_,d)=>'<text text-anchor="middle" x="'+x({d,m:1})+'" y="'+(H-6)+'">'+(d===6?'after':d||'Day 0')+'</text>').join('')+'</svg><p class="lbKey">Your mood, up to three times a day, from 1 to 10</p>';
}
function twoMoments(){
 const m=moods();if(m.length<2)return '';const low=lowest(),high=highest();if(low.v===high.v)return '';
 const one=(title,p)=>'<button data-lb="'+p.d+'"><small>'+title+'</small><b>'+weekday(p.d)+' '+parts[p.m]+'</b>'+(D.days[p.d].texts[p.m]?'<q>'+esc(D.days[p.d].texts[p.m])+'</q>':'')+'</button>';
 return '<div class="lbTwo">'+one('Hardest moment',low)+one('Best moment',high)+'</div>';
}
function changes(){
 const rows=keys.map(k=>[k,ends(k)]).filter(([,e])=>e);if(!rows.length)return '';
 const [a0,b0]=rows[0][1].map(x=>x[0]),same=rows.every(([,[a,b]])=>a[0]===a0&&b[0]===b0),pc=v=>(v-1)/9*100;
 return '<section><h2>'+(same?'From '+dayName(a0)+' to '+dayName(b0):'From your first to your last note')+'</h2>'+rows.map(([k,[[,a],[,b]]])=>'<div class="lbChange"><b>'+names[k]+'</b><div class="lbRail"><i style="left:'+pc(Math.min(a,b))+'%;width:'+Math.abs(pc(b)-pc(a))+'%"></i><span class="lbFrom" style="left:'+pc(a)+'%"></span><span class="lbTo" style="left:'+pc(b)+'%"></span></div><em>'+(a===b?'':a+' → ')+'<strong>'+b+'</strong></em></div>').join('')+'</section>';
}
// One colour from light to dark for 1 to 10.
const tint=v=>'rgb('+[250,232,224].map((c,i)=>Math.round(c+([105,36,70][i]-c)*(v-1)/9))+')';
const columns=(labels,cell,opens)=>'<div class="lbGrid" style="--n:'+D.days.length+';--rows:'+labels.length+'"><div class="lbLabels"><span></span>'+labels.map(l=>'<span>'+l+'</span>').join('')+'</div>'+D.days.map((x,d)=>{const tag=opens?'button':'div';return '<'+tag+' class="lbDay"'+(opens?' data-lb="'+d+'" aria-label="Open '+dayName(d)+'"':'')+'><span>'+(d===6?'after':d)+'</span>'+labels.map((_,i)=>cell(x,d,i)).join('')+'</'+tag+'>'}).join('')+'</div>';
function glance(){
 return '<section><h2>Every day at a glance</h2><p class="lbSub">Tap a day to open it. Darker means higher.</p>'+columns(['Clarity','Mood','Energy','Sleep','Meals'],(x,d,i)=>{
  if(i===4)return '<i class="lbPlain">'+(x.food.filter(f=>f.meal).length||'')+'</i>';
  const v=val(x,keys[i]);return v?'<i style="background:'+tint(v)+';color:'+(v>4?'#fff':'#4d1734')+'">'+v+'</i>':'<i class="lbNone"></i>';
 },true)+'<p class="lbNote">Empty means nothing was noted. Mood is the average of the day, and meals are the ones you ticked.</p></section>';
}
// Shown only with at least six days, two in each group, and a difference of one point or more.
function nights(){
 const both=D.days.filter(x=>x.sleep&&x.energy);if(both.length<6)return '';
 const middle=avg(both.map(x=>x.sleep)),better=both.filter(x=>x.sleep>middle),other=both.filter(x=>x.sleep<=middle);if(better.length<2||other.length<2)return '';
 const mean=list=>Number(avg(list.map(x=>x.energy)).toFixed(1)),a=mean(better),b=mean(other);if(Math.abs(a-b)<1)return '';
 const bar=(text,n,v)=>'<div class="lbBar"><span>'+text+' <small>'+n+' days</small></span><div><i style="width:'+v*9+'%"></i><b>'+v+'</b></div></div>';
 return '<section><h2>'+(a>b?'More':'Less')+' energy after better nights</h2><p class="lbSub">Your energy at lunch, on average</p>'+bar('After your better nights',better.length,a)+bar('After the other nights',other.length,b)+'<p class="lbNote">A pattern in one week, not proof of a cause.</p></section>';
}
function notes(){
 const all=D.days.flatMap((x,d)=>x.texts.map((t,i)=>t&&'<div class="lbQuote"><small>'+weekday(d)+' '+parts[i]+'</small><p>'+esc(t)+'</p></div>').filter(Boolean));
 return all.length?'<section><details><summary>Everything you wrote <small>'+all.length+(all.length===1?' note':' notes')+'</small></summary>'+all.join('')+'</details></section>':'';
}

// --- The Garmin file. It is read on the phone and kept in its own storage slot. ---
const iso=t=>t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
function cleanGarmin(raw){
 if(raw?.format!=='2027-reset-garmin-1'||typeof raw.days!=='object'||!raw.days)throw Error('That is not the Garmin file for this app.');
 const pick=from=>Object.fromEntries(watch.map(([k])=>[k,from?.[k]]).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)&&v>0));
 const days=Object.fromEntries(Object.entries(raw.days).filter(([date])=>/^\d{4}-\d\d-\d\d$/.test(date)).map(([date,x])=>[date,pick(x)]).filter(([,x])=>Object.keys(x).length));
 if(!Object.keys(days).length)throw Error('That Garmin file has no values in it.');
 return {format:raw.format,days,baseline:pick(raw.baseline)};
}
async function readGarmin(file){
 try{
  if(file.size>1000000)throw Error('That is not the Garmin file for this app.');
  let raw;try{raw=JSON.parse(await file.text())}catch{throw Error('That is not the Garmin file for this app.')}
  const found=cleanGarmin(raw);
  try{localStorage.setItem(garminKey,JSON.stringify(found))}catch{throw Error('This iPhone could not save the Garmin file.')}
  render();notify('Your Garmin values are in.');document.querySelector('#lbWatch')?.scrollIntoView({block:'start'});
 }catch(err){notify(err.message)}
}
function fromWatch(){
 let g=null;try{g=cleanGarmin(stored(garminKey))}catch{}
 const picker=text=>'<label class="lbFile">'+text+'<input id="lbGarmin" type="file" accept=".json,application/json"></label>',day=d=>g.days[iso(longDate(d))]||{};
 const shown=g?watch.filter(([k])=>D.days.some((_,d)=>day(d)[k])):[];
 if(!shown.length)return '<section id="lbWatch"><h2>From your watch</h2><p class="lbSub">'+(g?'The Garmin file has no values for these days. ':'')+'Add your Garmin file to put measured sleep, HRV and resting heart rate next to how you felt. It stays on this iPhone.</p>'+picker('Add Garmin file')+'</section>';
 const before=shown.filter(([k])=>g.baseline[k]);
 return '<section id="lbWatch"><h2>From your watch</h2><p class="lbSub">Measured by your Garmin, for the same days</p><div class="lbMeasured">'+columns(shown.map(x=>x[1]),(x,d,i)=>{const [k,,show]=shown[i],v=day(d)[k];return '<i class="lbPlain">'+(v?show(v):'')+'</i>'})+'</div>'
  +(before.length?'<p class="lbNote">Your average before the fast: '+before.map(([k,label,show])=>label.replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase())+' '+show(g.baseline[k])).join(', ')+'.</p>':'')+picker('Replace Garmin file')+'</section>';
}

// --- One day, from morning to evening ---
const clock=t=>{const m=Math.round(t*60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
function oneDay(d){
 const x=D.days[d],events=[];
 [[['Sleep',x.sleep],['Mood',x.mood[0]]],[['Energy',x.energy],['Mood',x.mood[1]]],[['Mental clarity',x.clear],['Mood',x.mood[2]]]].forEach((list,i)=>{
  const rated=list.filter(r=>r[1]),text=x.texts[i];
  if(rated.length||text)events.push({at:x.at[i],order:usualHour[i],felt:true,html:(rated.length?rated.map(([n,v])=>'<span class="lbChip">'+n+' <b>'+v+'</b></span>').join(''):'<b>'+momentTitle[i]+'</b>')+(text?'<p>'+esc(text)+'</p>':'')});
 });
 for(const f of x.food)events.push({at:f.at,order:f.order,html:esc(f.name)});
 events.sort((a,b)=>(a.at??a.order)-(b.at??b.order));
 const step=(to,text)=>to<0||to>D.last?'<span></span>':'<button data-lb="'+to+'">'+text+'</button>';
 return '<div class="lbHero lbShort"><p>'+longDate(d).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}).replace(',','')+'</p><h1>'+(d===6?'The day after':'Day '+d)+'</h1></div><div class="lbTimeline">'
  +(events.map(e=>'<div class="lbEvent'+(e.felt?' lbFelt':'')+'"><time>'+(e.at===null?'':clock(e.at))+'</time><i></i><div>'+e.html+'</div></div>').join('')||'<p class="lbSub">Nothing was noted on this day.</p>')
  +'</div><div class="lbSteps">'+step(d-1,'‹ Before')+'<button data-lb="all">'+(D.last===6?'The whole week':'All days')+'</button>'+step(d+1,'Next ›')+'</div>';
}
const momentTitle=['Morning','Lunch','Evening'];
function screen(){
 read();const part=route().part,d=/^[0-6]$/.test(part||'')&&+part<=D.last?+part:null;
 if(d!==null)return '<div class="lookback">'+oneDay(d)+'</div>';
 const [title,text]=headline();
 return '<div class="lookback"><div class="lbHero"><p>'+(D.last===6?'Your week, ':'Your days, ')+range()+'</p><h1>'+title+'</h1><p class="lbSay">'+text+'</p>'+curve()+'</div>'+twoMoments()+changes()+glance()+nights()+notes()+fromWatch()
  +(journal.hasEntries()?'<section><button class="lbMain" data-journal="save">Save a copy</button></section>':'')+'</div>';
}

// --- Getting here and back ---
let weekAt=0;
document.addEventListener('click',e=>{
 const to=e.target.closest('[data-lb]')?.dataset.lb;if(to===undefined)return;
 if(to!=='all'&&!route().part)weekAt=window.scrollY;
 location.hash='#lookback'+(to==='all'?'':'/'+to);
});
// app.js goes to the top of every new page. Back on the whole week, return to where the day was opened.
window.addEventListener('hashchange',()=>{
 const {name,part}=route();if(name!=='lookback'){weekAt=0;return}
 const top=part?0:weekAt;if(!part)weekAt=0;setTimeout(()=>window.scrollTo({top,behavior:'instant'}));
});
document.addEventListener('change',e=>{if(e.target.id==='lbGarmin'&&e.target.files[0]){readGarmin(e.target.files[0]);e.target.value=''}});
// Takes Shopping's place in the bottom bar. Shopping stays reachable from Recipes.
function updateBar(){const open=isOpen();document.querySelector('nav a[href="#lookback"]').hidden=!open;document.querySelector('nav a[href="#shopping"]').hidden=open}

// --- Entry times in the full download ---
const exportTimes=()=>localStorage.getItem(timesKey)||'{}';
function restoreTimes(text){try{const t=JSON.parse(text);if(t&&typeof t==='object'&&!Array.isArray(t))localStorage.setItem(timesKey,JSON.stringify(t))}catch{}} // without times the look-back still works
window.lookback={isOpen,screen,updateBar,exportTimes,restoreTimes};
})();
