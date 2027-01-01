'use strict';
// The journal: what it asks, where entries are kept, and how they become one Markdown file.
// Everything sits inside a function so its names cannot clash with app.js. Only the names at the bottom are shared.
(()=>{
// Its own storage slot, separate from the food log, so a fault in one cannot damage the other.
const storageKey='2027-reset-journal-v1';
const moments=['morning','lunch','evening'];
const momentName={morning:'Morning',lunch:'Lunch',evening:'Evening'};
const momentIcon={morning:'M3 18h18M7 18a5 5 0 0 1 10 0M12 5v4M4.5 10.5l2 2M19.5 10.5l-2 2',lunch:'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',evening:'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z'};
// id: the name in storage. Morning energy and evening energy are two different ratings.
const energyWords=['empty','low','steady','good','strong'];
const morningRatings=[
 {id:'sleep',label:'Sleep',words:['rough','light','okay','good','deep']},
 {id:'morningEnergy',label:'Energy',words:energyWords},
 {id:'mood',label:'Mood',words:['low','flat','okay','good','bright']}];
const eveningRatings=[
 {id:'energy',label:'Energy level',words:energyWords},
 {id:'clear',label:'Mental clarity',words:['foggy','hazy','okay','clear','sharp']}];
// The wording of each line in the Obsidian note. The screen shows the same question without "Evening — " and the colon.
const ratingsLine='Morning — sleep, energy, mood:';
const questions=[
 {lunch:'What would I like to learn about myself this week?',evening:'What would make this week easier? What would make me change the plan or stop?'},
 {morning:ratingsLine,lunch:'What felt different from an ordinary day? When did I notice it?',evening:'Evening — one thing I want to remember:'},
 {morning:ratingsLine,lunch:'When did I find myself thinking about food? What was happening around me?',evening:'Evening — what helped or felt difficult?'},
 {morning:ratingsLine,lunch:'What feels easier or harder than I expected halfway through?',evening:'Evening — what would I like to change tomorrow?'},
 {morning:ratingsLine,lunch:'How did my energy or patience change through the day? What else might have contributed?',evening:'Evening — a moment worth keeping:'},
 {morning:ratingsLine,lunch:'Which observations have repeated, and which seemed specific to one day?',evening:'Evening — what am I looking forward to tomorrow?'},
 {morning:'How do meals, energy and mood feel today?',lunch:'Looking back at Day 0, what did I learn? What is still unclear?',evening:'One thing I want to carry into my ordinary routine:'}];
const allDays=questions.map((_,d)=>d);
const heading=d=>d===6?'Day after':'Day '+d;
const momentsOf=d=>moments.filter(m=>questions[d][m]);
const ratingsOf=(d,m)=>m==='evening'?eveningRatings:m==='morning'&&questions[d].morning===ratingsLine?morningRatings:[];
const hasText=(d,m)=>questions[d][m]!==ratingsLine;
const spoken=(d,m)=>{const q=questions[d][m].replace(/^Evening — /,'').replace(/:$/,'');return (q[0].toUpperCase()+q.slice(1)).replace('Day 0','Day\u00a00')};

// --- Storage ---
const ratingIds=[...morningRatings,...eveningRatings].map(r=>r.id);
const isRating=v=>Number.isInteger(v)&&v>=1&&v<=5;
// Keep only what we recognise, so a damaged or edited file can never break the screen.
function clean(raw){
 return allDays.map(d=>{const from=raw?.[d]||{},day={};
  for(const id of ratingIds)if(isRating(from[id]))day[id]=from[id];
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
 changedAt=Date.now();
 // Ask the browser not to clear this storage when space runs low. It may say no, which is why there is a copy to save.
 if(!asked){asked=true;navigator.storage?.persist?.().catch(()=>{})}
 return write();
}
function saveOrWarn(d,values){
 if(!change(d,values))notify('This iPhone did not save that. Go to Backup and save a copy before you close the app.');
}
const filled=(d,m)=>ratingsOf(d,m).some(r=>days[d][r.id])||hasText(d,m)&&!!(days[d][m]||'').trim();
const filledCount=d=>momentsOf(d).filter(m=>filled(d,m)).length;
const totalMoments=allDays.reduce((sum,d)=>sum+momentsOf(d).length,0);
const totalFilled=()=>allDays.reduce((sum,d)=>sum+filledCount(d),0);

// --- The Markdown copy ---
const pad=n=>String(n).padStart(2,'0');
function dateLine(d){const t=longDate(d),iso=t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate());return 'Date: '+t.toLocaleDateString('en-GB',{weekday:'long'})+', [[09_🪴 Journal/Daily/'+iso+'|'+iso+']]  '}
// A line that starts with # would become a heading and break the note apart, so it gets a backslash.
const protect=s=>s.replace(/\r\n?/g,'\n').trim().replace(/^(\\*#)/gm,'\\$1');
const unprotect=s=>s.trim().replace(/^\\(\\*#)/gm,'$1');
const ratingText=(d,m)=>ratingsOf(d,m).filter(r=>days[d][r.id]).map(r=>r.label+': '+r.words[days[d][r.id]-1]+' ('+days[d][r.id]+'/5)').join(', ');
function markdown(){
 const day=d=>'## '+heading(d)+'\n\n'+dateLine(d)+'\n'+momentsOf(d).map(m=>[questions[d][m],hasText(d,m)?protect(days[d][m]||''):'',ratingText(d,m)].filter(Boolean).join('\n\n')).join('\n\n');
 return allDays.map(d=>'[[#'+heading(d)+']]').join(' · ')+'\n\n'+allDays.map(day).join('\n\n')+'\n';
}
function readRatings(list,text){const found={};for(const r of list){const m=text.match(new RegExp('(?:^|, )'+r.label+': [a-z]+ \\(([1-5])/5\\)'));if(m)found[r.id]=+m[1]}return found}
const onlyRatings=/^(?:(?:Sleep|Energy|Mood|Energy level|Mental clarity): [a-z]+ \([1-5]\/5\)(?:, )?)+$/;
// The reverse of markdown(). Throws when the file is something else, so nothing is replaced by mistake.
function parse(md){
 const text='\n'+md.replace(/\r\n?/g,'\n'),found=allDays.map(()=>({}));
 for(const d of allDays){
  const start=text.indexOf('\n## '+heading(d)+'\n');if(start<0)throw Error('That file is not a copy of this journal.');
  const end=d<6?text.indexOf('\n## '+heading(d+1)+'\n',start+1):text.length;
  const part=text.slice(start,end<0?text.length:end)+'\n';let at=0;
  const spots=momentsOf(d).map(m=>{const line='\n'+questions[d][m]+'\n',i=part.indexOf(line,at);if(i<0)throw Error('A question is missing under '+heading(d)+' in that file.');at=i+line.length-1;return {m,i,from:at}});
  spots.forEach(({m,from},k)=>{
   let answer=part.slice(from,spots[k+1]?.i??part.length).trim();
   const last=answer.split('\n\n').pop();
   if(ratingsOf(d,m).length&&onlyRatings.test(last)){Object.assign(found[d],readRatings(ratingsOf(d,m),last));answer=answer.slice(0,answer.length-last.length)}
   if(hasText(d,m)&&answer.trim())found[d][m]=unprotect(answer);
  });
 }
 return found;
}
const hasEntries=list=>list.some(day=>Object.keys(day).length>0);
function restore(md){
 const before=days,found=clean(parse(md));if(!hasEntries(found))throw Error('That copy has no entries in it.');
 days=found;changedAt=Date.now();painted=totalFilled()*share();if(write())return;days=before;throw Error('This iPhone could not save the copy.');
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
function choose(d,m){day=d;moment=momentsOf(d).includes(m)?m:momentsOf(d)[0];done=false;painted=totalFilled()*share()}
// Before prep day the journal waits on Day 0. Afterwards it stays on the last day.
const openNow=name=>choose(Math.max(0,Math.min(6,programDay())),moments.includes(name)?name:momentNow());
const share=()=>25/totalMoments; // circle() counts in 25 meals, the journal in check-ins
const ring=total=>{const own=filledCount(day),before=(totalFilled()-own)*share();return circle(Math.min(before,total),total,{top:'Day',big:day===6?'after':day,sub:own+' of '+momentsOf(day).length+(done?' check-ins':''),word:day===6,action:'journalWeek'},moment==='evening')};
const rating=r=>'<div class="rate"><b>'+r.label+'<em>'+(r.words[days[day][r.id]-1]||'')+'</em></b><div role="group" aria-label="'+r.label+', 1 to 5">'+[1,2,3,4,5].map(v=>'<button data-journal-rate="'+r.id+'" data-value="'+v+'" aria-label="'+v+', '+r.words[v-1]+'" aria-pressed="'+(days[day][r.id]===v)+'">'+v+'</button>').join('')+'</div></div>';
const finishLabel=()=>filled(day,moment)?'Paint it in':'Skip for now';
function ask(){
 const ratings=ratingsOf(day,moment),sunday=day===6&&moment==='lunch'&&(days[0].lunch||'').trim();
 return (!hasText(day,moment)?'<h1>How are you this morning?</h1>':'')+ratings.map(rating).join('')
  +(hasText(day,moment)?'<h1><label for="journalText">'+esc(spoken(day,moment))+'</label></h1>'+(sunday?'<p class="sunday"><b>On Day 0 you wrote</b>'+esc(sunday)+'</p>':'')+'<textarea id="journalText" rows="'+(ratings.length?2:3)+'">'+esc(days[day][moment]||'')+'</textarea>':'')
  +'<button class="big primary" data-journal="finish">'+finishLabel()+'</button>';
}
function compare(){
 const rows=eveningRatings.filter(r=>days[0][r.id]&&days[6][r.id]);
 return rows.length?'<dl class="compare">'+rows.map(r=>'<div><dt>'+r.label+'</dt><dd>Day 0: '+r.words[days[0][r.id]-1]+'</dd><dd><em>now '+r.words[days[6][r.id]-1]+'</em></dd></div>').join('')+'</dl>':'';
}
function after(){
 const whole=totalFilled()===totalMoments,all=filledCount(day)===momentsOf(day).length;
 const title=!filled(day,moment)?'Nothing now is fine too':whole?'The circle is whole':all?(day===6?'The day after':'Day '+day)+' is painted in':momentName[moment]+' is painted in';
 return say(title)+(day===6&&moment==='evening'?compare():'')+(moment==='evening'&&totalFilled()?'<button class="big primary" data-journal="save">Save a copy</button>':'')+'<button class="textLink" data-journal="edit">Read or edit</button>';
}
const momentRow=()=>'<div class="bowls few">'+momentsOf(day).map(m=>'<button data-journal-moment="'+m+'"'+(m===moment?' aria-current="true"':'')+' aria-label="'+momentName[m]+(filled(day,m)?', written':'')+'"><span class="bowl">'+icon(momentIcon[m])+(filled(day,m)?'<i>'+tickMark+'</i>':'')+'</span>'+momentName[m]+'</button>').join('')+'</div>';
function screen(){
 document.body.classList.toggle('evening',moment==='evening');
 return '<div class="today journal'+(done?'':' asking')+'"><p class="date">'+longDate(day).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}).replace(',','')+'</p>'+ring(done?totalFilled()*share():painted)+'<div class="moment">'+(done?after():ask())+'</div>'+momentRow()+'</div>';
}
// Redraw only the circle on each frame, from where it was to where it is now.
function paint(){
 const from=painted,to=totalFilled()*share(),began=performance.now();painted=to;
 if(from===to||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const frame=now=>{
  const p=Math.min(1,(now-began)/900),brush=document.querySelector('.journal:not(.asking) .brush');if(!brush)return;
  const box=document.createElement('div');box.innerHTML=ring(from+(to-from)*(1-(1-p)**3));brush.replaceWith(box.querySelector('.brush'));
  if(p<1)requestAnimationFrame(frame);
 };
 frame(began);
}
function week(){
 openModal('<h2>Your week</h2><div class="week">'+allDays.map(d=>{const n=filledCount(d),of=momentsOf(d).length;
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
// words: what was written on a day, the evening first. eveningWords: the names of the evening ratings from 1 to 5.
window.journal={words:d=>(days[d]?.evening||'').trim()||(days[d]?.lunch||'').trim(),eveningWords:Object.fromEntries(eveningRatings.map(r=>[r.id,r.words])),screen,openNow,markdown,restore,lastCopy,hasEntries:()=>hasEntries(days),hasEntriesIn(md){try{return hasEntries(clean(parse(md)))}catch{return false}}};
// Today shows and saves the two evening ratings through these. day: 0 is prep day, 6 the day after.
window.journalFeel=d=>({energy:days[d]?.energy??null,clear:days[d]?.clear??null});
window.setJournalFeel=(d,values)=>{
 if(!days[d])return false;const wanted={};
 for(const id of ['energy','clear'])if(id in values){if(values[id]!==null&&!isRating(values[id]))return false;wanted[id]=values[id]}
 return change(d,wanted);
};
})();
