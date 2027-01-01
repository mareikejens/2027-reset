'use strict';
// The journal: what it asks, where entries are kept, and how they become one Markdown file.
// Everything sits inside a function so its names cannot clash with app.js. Only the names at the bottom are shared.
(()=>{
// Its own storage slot, separate from the food log, so a fault in one cannot damage the other.
const storageKey='2027-reset-journal-v1';
const moments=['morning','lunch','evening'];
const momentName={morning:'Morning',lunch:'Lunch',evening:'Evening'};
const momentIcon={morning:'M3 18h18M7 18a5 5 0 0 1 10 0M12 5v4M4.5 10.5l2 2M19.5 10.5l-2 2',lunch:'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',evening:'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z'};
// What each check-in asks, besides one free text field: overall mood every time, then what fits the time of day.
// Every scale runs from 1 to 10, so they line up and a 5 means the same everywhere. One word stands for two numbers.
// id: the name in storage.
const top=10;
const mood=id=>({id,label:'Overall mood',words:['heavy','low','okay','good','great']});
const ask={
 morning:[mood('morningMood'),{id:'sleepQuality',label:'Sleep',words:['rough','light','okay','good','deep']}],
 lunch:[mood('lunchMood'),{id:'energyLevel',label:'Energy level',words:['empty','low','steady','good','strong']}],
 evening:[mood('overall'),{id:'clarity',label:'Mental clarity',words:['foggy','hazy','okay','clear','sharp']}]};
const allRatings=Object.values(ask).flat();
const allDays=[0,1,2,3,4,5,6];
const heading=d=>d===6?'Day after':'Day '+d;
const inWords=(r,v)=>v?r.words[Math.ceil(v/2)-1]:'';

// --- Storage ---
const fits=v=>Number.isInteger(v)&&v>=1&&v<=top;
// Keep only what we recognise, so a damaged or edited file can never break the screen.
function clean(raw){
 return allDays.map(d=>{const from={...raw?.[d]},day={};
  // Ratings used to run from 1 to 5, under other names. Carry them over doubled, so a 4 of 5 becomes an 8 of 10.
  from.morningMood??=from.mood*2;from.sleepQuality??=from.sleep*2;from.energyLevel??=(from.energy??from.morningEnergy)*2;from.clarity??=from.clear*2;
  for(const r of allRatings)if(fits(from[r.id]))day[r.id]=from[r.id];
  for(const m of moments)if(typeof from[m]==='string'&&from[m])day[m]=from[m];
  return day});
}
let days=clean(),copiedAt=0,changedAt=0;
function load(){
 let raw=null;
 try{raw=localStorage.getItem(storageKey);if(!raw)return;const saved=JSON.parse(raw);days=clean(saved.days);copiedAt=Number(saved.copiedAt)||0;changedAt=Number(saved.changedAt)||0}
 // Unreadable entries are set aside instead of being overwritten by the next keystroke.
 catch{if(raw)try{localStorage.setItem(storageKey+'-unreadable',raw)}catch{}}
}
function write(){
 try{localStorage.setItem(storageKey,JSON.stringify({days,copiedAt,changedAt}));return true}
 catch{return false}
}
let asked=false;
function change(d,values){
 for(const [key,value] of Object.entries(values)){if(value===null||value==='')delete days[d][key];else days[d][key]=value}
 for(const key of Object.keys(values))stampTime(d,key,key in days[d]);
 changedAt=Date.now();
 // Ask the browser not to clear this storage when space runs low. It may say no, which is why there is a copy to save.
 if(!asked){asked=true;navigator.storage?.persist?.().catch(()=>{})}
 return write();
}
function saveOrWarn(d,values){
 if(!change(d,values))notify('This iPhone did not save that. Go to Backup and save a copy before you close the app.');
}
// When something was first and last entered, for the look-back after the fast. Kept apart from the entries,
// so it cannot damage them. what: morningMood, sleepQuality, lunchMood, energyLevel, overall (the evening mood), clarity, morning, lunch, evening, or a meal or extra from app.js.
const timesKey='2027-reset-times-v1';
function stampTime(d,what,there){
 try{
  const times=JSON.parse(localStorage.getItem(timesKey)||'{}'),day=times[d]??={};
  if(there)day[what]={first:day[what]?.first??Date.now(),last:Date.now()};else delete day[what];
  localStorage.setItem(timesKey,JSON.stringify(times));
 }catch{} // A missing time is only a gap. It must never get in the way of an entry.
}
const filled=(d,m)=>ask[m].some(r=>days[d][r.id])||!!(days[d][m]||'').trim();
const filledCount=d=>moments.filter(m=>filled(d,m)).length;
const totalMoments=allDays.length*moments.length;
const totalFilled=()=>allDays.reduce((sum,d)=>sum+filledCount(d),0);

// --- The Markdown copy ---
const pad=n=>String(n).padStart(2,'0');
function dateLine(d){const t=longDate(d),iso=t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate());return 'Date: '+t.toLocaleDateString('en-GB',{weekday:'long'})+', [[09_🪴 Journal/Daily/'+iso+'|'+iso+']]  '}
// A line that starts with # would become a heading and break the note apart, so it gets a backslash.
const protect=s=>s.replace(/\r\n?/g,'\n').trim().replace(/^(\\*#)/gm,'\\$1');
const unprotect=s=>s.trim().replace(/^\\(\\*#)/gm,'$1');
const ratingText=(d,m)=>ask[m].filter(r=>days[d][r.id]).map(r=>r.label+': '+inWords(r,days[d][r.id])+' ('+days[d][r.id]+'/'+top+')').join(', ');
function markdown(){
 const day=d=>'## '+heading(d)+'\n\n'+dateLine(d)+'\n\n'+moments.map(m=>['### '+momentName[m],ratingText(d,m),protect(days[d][m]||'')].filter(Boolean).join('\n\n')).join('\n\n');
 return allDays.map(d=>'[[#'+heading(d)+']]').join(' · ')+'\n\n'+allDays.map(day).join('\n\n')+'\n';
}
// Energy and Mood are how the first version wrote the morning ratings.
const ratingLabels={Sleep:'sleepQuality',Energy:'energyLevel',Mood:'morningMood','Energy level':'energyLevel','Mental clarity':'clarity'};
const oneRating='(?:Overall mood|'+Object.keys(ratingLabels).join('|')+'): [a-z]+ \\((?:[1-5]/5|\\d+/10)\\)';
const onlyRatings=new RegExp('^'+oneRating+'(?:, '+oneRating+')*$');
// Overall mood has the same label in every check-in, so the check-in decides which one it is. Older copies count to 5.
const readRatings=(line,m)=>Object.fromEntries(line.split(', ').map(part=>[ratingLabels[part.split(':')[0]]||ask[m][0].id,part.match(/(\d+)\/(\d+)/).slice(1).reduce((v,of)=>v*top/of)]));
// The first version had a question for each check-in. Copies saved then can still be brought back.
const ratingsLine='Morning — sleep, energy, mood:';
const firstVersion=[
 {lunch:'What would I like to learn about myself this week?',evening:'What would make this week easier? What would make me change the plan or stop?'},
 {morning:ratingsLine,lunch:'What felt different from an ordinary day? When did I notice it?',evening:'Evening — one thing I want to remember:'},
 {morning:ratingsLine,lunch:'When did I find myself thinking about food? What was happening around me?',evening:'Evening — what helped or felt difficult?'},
 {morning:ratingsLine,lunch:'What feels easier or harder than I expected halfway through?',evening:'Evening — what would I like to change tomorrow?'},
 {morning:ratingsLine,lunch:'How did my energy or patience change through the day? What else might have contributed?',evening:'Evening — a moment worth keeping:'},
 {morning:ratingsLine,lunch:'Which observations have repeated, and which seemed specific to one day?',evening:'Evening — what am I looking forward to tomorrow?'},
 {morning:'How do meals, energy and mood feel today?',lunch:'Looking back at Day 0, what did I learn? What is still unclear?',evening:'One thing I want to carry into my ordinary routine:'}];
// The reverse of markdown(). Throws when the file is something else, so nothing is replaced by mistake.
function parse(md){
 let text='\n'+md.replace(/\r\n?/g,'\n');const found=allDays.map(()=>({})),wrong='That file is not a copy of this journal.';
 // The full download is a ZIP. It is not compressed, so the journal can be read straight out of it.
 if(md.startsWith('PK')){const from=text.indexOf('# Seven-day journal\n'),to=from+text.slice(from).search(/PK(\x03\x04|\x01\x02)/);if(from<0||to<from)throw Error(wrong);text=text.slice(from,to)}
 const first=!text.includes('\n### Morning\n');
 for(const d of allDays){
  const start=text.indexOf('\n## '+heading(d)+'\n');if(start<0)throw Error(wrong);
  const end=d<6?text.indexOf('\n## '+heading(d+1)+'\n',start+1):text.length;
  const part=text.slice(start,end<0?text.length:end)+'\n';let at=0;
  const spots=moments.filter(m=>!first||firstVersion[d][m]).map(m=>{const line='\n'+(first?firstVersion[d][m]:'### '+momentName[m])+'\n',i=part.indexOf(line,at);if(i<0)throw Error(heading(d)+' is not complete in that file.');at=i+line.length-1;return {m,i,from:at}});
  spots.forEach(({m,from},k)=>{
   const blocks=part.slice(from,spots[k+1]?.i??part.length).trim().split('\n\n'),at=first?blocks.length-1:0; // ratings used to come last
   if(onlyRatings.test(blocks[at]))Object.assign(found[d],readRatings(blocks.splice(at,1)[0],m));
   const answer=unprotect(blocks.join('\n\n'));if(answer)found[d][m]=answer;
  });
 }
 return found;
}
const hasEntries=list=>list.some(day=>Object.keys(day).length>0);
function restore(md){
 const before=days,found=clean(parse(md));if(!hasEntries(found))throw Error('That copy has no entries in it.');
 days=found;changedAt=Date.now();painted=paintedNow();if(write())return;days=before;throw Error('This iPhone could not save the copy.');
}
const fileName=()=>{const t=new Date();return '2027-reset-journal-'+t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())};
function markCopied(){copiedAt=Date.now();write();render()}
async function saveCopy(){
 const text=markdown(),name=fileName();
 // On a phone the share sheet offers Save to Files. Some versions of iOS refuse .md files, so plain text is the second try.
 if(!window.fiveVault&&navigator.canShare&&matchMedia('(pointer:coarse)').matches)for(const [type,ending] of [['text/markdown','.md'],['text/plain','.txt']]){
  const file=new File([text],name+ending,{type});if(!navigator.canShare({files:[file]}))continue;
  try{await navigator.share({files:[file]});markCopied();notify('Copy saved.');return}
  catch(err){if(err.name==='AbortError')return;break}
 }
 download(new Blob([text],{type:'text/markdown;charset=utf-8'}),name+'.md');markCopied();
}
async function copyText(){try{await navigator.clipboard.writeText(markdown());markCopied();notify('Copied. Paste it into a note to keep it.')}catch{notify('Could not copy. Try Save a copy instead.')}}
async function readCopy(file){
 try{
  if(file.size>2000000)throw Error('That file is not a copy of this journal.');
  const text=await file.text();if(!hasEntries(clean(parse(text))))throw Error('That copy has no entries in it.');
  if(hasEntries(days)&&!confirm('Replace everything in your journal with this copy?'))return;
  restore(text);render();notify('Your journal is back.');
 }catch(err){notify(err.message)}
}

// --- The screen ---
// painted: how far the circle is drawn. It grows when a check-in is finished, not while it is being filled in.
let day=0,moment='lunch',done=false,painted=0;
const momentNow=()=>{const h=new Date().getHours();return h<11?'morning':h<17?'lunch':'evening'};
function choose(d,m){day=d;moment=m;done=false;painted=paintedNow()}
// Before prep day the journal waits on Day 0. Afterwards it stays on the last day.
const openNow=(name,d)=>choose(Math.max(0,Math.min(6,Number(d??programDay())||0)),moments.includes(name)?name:momentNow());
const inMeals=n=>n*25/totalMoments; // circle() counts in 25 meals, the journal in check-ins
const paintedNow=()=>inMeals(totalFilled());
const ring=total=>{const own=filledCount(day);return circle(Math.min(inMeals(totalFilled()-own),total),total,{top:'Day',big:day===6?'after':day,sub:own+' of '+moments.length+(done?' check-ins':''),word:day===6,action:'journalWeek'},moment==='evening')};
const steps=n=>Array.from({length:n},(_,i)=>i+1);
const rating=r=>'<div class="rate"><div class="rowend"><b>'+r.label+'</b><em>'+inWords(r,days[day][r.id])+'</em></div><div role="group" aria-label="'+r.label+', 1 to '+top+'">'+steps(top).map(v=>'<button data-journal-rate="'+r.id+'" data-value="'+v+'" aria-label="'+v+', '+inWords(r,v)+'" aria-pressed="'+(days[day][r.id]===v)+'">'+v+'</button>').join('')+'</div></div>';
const finishLabel=()=>filled(day,moment)?'Paint it in':'Skip for now';
function questions(){
 return ask[moment].map(rating).join('')+'<textarea id="journalText" aria-label="'+momentName[moment]+' notes" placeholder="Write anything" rows="3">'+esc(days[day][moment]||'')+'</textarea><button class="big primary" data-journal="finish">'+finishLabel()+'</button>';
}
function compare(){
 const rows=['overall','clarity','energyLevel'].map(id=>allRatings.find(r=>r.id===id)).filter(r=>days[0][r.id]&&days[6][r.id]);
 return rows.length?'<dl class="compare">'+rows.map(r=>'<div><dt>'+r.label+'</dt><dd>Day 0: '+days[0][r.id]+'</dd><dd><em>now '+days[6][r.id]+'</em></dd></div>').join('')+'</dl>':'';
}
function after(){
 const whole=totalFilled()===totalMoments,all=filledCount(day)===moments.length;
 const title=!filled(day,moment)?'Nothing now is fine too':whole?'The circle is whole':all?(day===6?'The day after':'Day '+day)+' is painted in':momentName[moment]+' is painted in';
 return say(title)+(day===6&&moment==='evening'?compare():'')+(moment==='evening'&&totalFilled()?'<button class="big primary" data-journal="save">Save a copy</button>':'')+'<button class="textLink" data-journal="edit">Read or edit</button>';
}
const momentRow=()=>'<div class="bowls few">'+moments.map(m=>'<button data-journal-moment="'+m+'"'+(m===moment?' aria-current="true"':'')+' aria-label="'+momentName[m]+(filled(day,m)?', written':'')+'"><span class="bowl">'+icon(momentIcon[m])+(filled(day,m)?'<i>'+tickMark+'</i>':'')+'</span>'+momentName[m]+'</button>').join('')+'</div>';
function screen(){
 document.body.classList.toggle('evening',moment==='evening');
 return '<div class="today journal'+(done?'':' asking')+'"><p class="date">'+longDate(day).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}).replace(',','')+'</p>'+ring(done?paintedNow():painted)+'<div class="moment">'+(done?after():questions())+'</div>'+momentRow()+'</div>';
}
// Redraw only the circle on each frame, from where it was to where it is now.
function paint(){
 const from=painted,to=paintedNow(),began=performance.now();painted=to;
 if(from===to||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const frame=now=>{
  const p=Math.min(1,(now-began)/900),brush=document.querySelector('.journal:not(.asking) .brush');if(!brush)return;
  const box=document.createElement('div');box.innerHTML=ring(from+(to-from)*(1-(1-p)**3));brush.replaceWith(box.querySelector('.brush'));
  if(p<1)requestAnimationFrame(frame);
 };
 frame(began);
}
function week(){
 openModal('<h2>Your week</h2><div class="week">'+allDays.map(d=>{const n=filledCount(d),of=moments.length;
  return '<button data-journal-day="'+d+'"'+(d===day?' aria-current="true"':'')+'><i class="'+(n===of?'on':'')+'">'+(n===of?tickMark:d===6?'+1':d)+'</i><span>'+dateLabel(d)+(d===programDay()?' · today':'')+'</span><small>'+n+' of '+of+' check-ins</small></button>'}).join('')+'</div>');
}
function lastCopy(){
 if(!copiedAt)return hasEntries(days)?'No copy saved yet.':'Nothing written yet.';
 return 'Last copy: '+new Date(copiedAt).toLocaleString('en-GB',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+(changedAt>copiedAt?'. You have written more since.':'.');
}
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;const ds=t.dataset;
 if(ds.action==='journalWeek')week();
 else if(ds.journalDay){choose(+ds.journalDay,momentNow());dialog.close();render();window.scrollTo(0,0)}
 else if(ds.journalMoment){choose(day,ds.journalMoment);render()}
 else if(ds.journalRate){
  const v=+ds.value,id=ds.journalRate;saveOrWarn(day,{[id]:days[day][id]===v?null:v});render();
  // Redrawing replaces the buttons, so put the keyboard focus back where it was.
  document.querySelector('[data-journal-rate="'+id+'"][data-value="'+v+'"]')?.focus({preventScroll:true});
 }
 else if(ds.journal==='finish'){done=true;render();window.scrollTo(0,0);paint()}
 else if(ds.journal==='edit'){done=false;render()}
 else if(ds.journal==='save')saveCopy();
 else if(ds.journal==='copy')copyText();
});
document.addEventListener('input',e=>{
 if(e.target.id!=='journalText')return;
 saveOrWarn(day,{[moment]:e.target.value});
 document.querySelector('[data-journal=finish]').textContent=finishLabel();
});
document.addEventListener('change',e=>{if(e.target.id==='journalFile'&&e.target.files[0]){readCopy(e.target.files[0]);e.target.value=''}});
// Another open tab changed the journal.
window.addEventListener('storage',e=>{if(e.key===storageKey){load();if(page==='journal'||page==='backup')render()}});
let leftAt=0;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){leftAt=Date.now();return}
 if(page==='journal'&&Date.now()-leftAt>20*60000){openNow();render()}
});
load();

// --- Shared with app.js ---
window.journal={screen,openNow,days:()=>structuredClone(days),markdown,restore,lastCopy,hasEntries:()=>hasEntries(days),hasEntriesIn(md){try{return hasEntries(clean(parse(md)))}catch{return false}}};
// Today shows and saves the evening ratings through these. day: 0 is prep day, 6 the day after. All run from 1 to 10 and mood is the evening one.
// clear and energy are the same ratings in five steps, for code written before the scales went to 10.
const feels={mood:['overall',1],clear10:['clarity',1],energy10:['energyLevel',1],clear:['clarity',2],energy:['energyLevel',2]};
window.stampTime=stampTime;
window.journalFeel=d=>Object.fromEntries(Object.entries(feels).map(([name,[id,by]])=>[name,Math.ceil(days[d]?.[id]/by)||null]));
window.setJournalFeel=(d,values)=>{
 if(!days[d])return false;const wanted={};
 for(const [name,[id,by]] of Object.entries(feels))if(name in values){const v=values[name]===null?null:values[name]*by;if(v!==null&&!fits(v))return false;wanted[id]=v}
 return change(d,wanted);
};
})();
