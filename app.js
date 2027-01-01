'use strict';
const root=document.querySelector('#main'), dialog=document.querySelector('#dialog');
const slots=['Breakfast','Lunch','Snack','Dinner','Golden milk','Black coffee'];
const order=[5,0,1,2,3,4];
const dayNames=['one','two','three','four','five'], storeKey='five-days-markdown-v1';
const dayPath=(day,type)=>'Days/Day '+day+' - '+type+'.md';
let files={}, seed={}, recipes={}, pantry={}, plan=[], day=1, page='', followClock=true;
let disk=false, diskQueue=Promise.resolve(), lastDisk={}, diskConflict=false, storageIssue=false;
let filter='', typeFilter='All', shoppingDay=0, showBought=true, toastId;
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc, round=Math.round, grams=n=>Number(n.toFixed(2));
function almondCount(g){return Math.round(g*23/28.35)}
function quantity(name,g){return name==='Almonds'?'≈ '+almondCount(g)+' whole almonds':grams(g)+' g'}
function displayIngredient(x){return x.name==='Almonds'?quantity(x.name,x.g):quantity(x.name,x.g)+' '+esc(x.name)}
function rows(md){return md.split(/\r?\n/).filter(l=>/^\|.*\|\s*$/.test(l)).map(l=>l.trim().slice(1,-1).split('|').map(s=>s.trim())).slice(2)}
function section(s,title){return (s.split('## '+title+'\n')[1]||'').split(/\n## /)[0].trim()}
function parseVault(f){
  if(!f['Plan.md']||!f['Pantry.md'])throw Error('Choose a Five Days folder containing Plan.md and Pantry.md.');
  const p=Object.create(null),r=Object.create(null);
  for(const [name,group,kcal] of rows(f['Pantry.md'])){if(!name||!group||!kcal||!(Number(kcal)>=0)||!Number.isFinite(+kcal)||own(p,name))throw Error('Check the Pantry.md table.');p[name]={group,kcal:+kcal}}
  const schedule=rows(f['Plan.md']).map((row,i)=>{
    if(+row[0]!==i+1||row.length!==7)throw Error('Plan.md needs five days and six slots per day.');
    return row.slice(1).map(name=>{
      if(own(r,name))return name;
      const raw=f['Recipes/'+name+'.md'];if(!raw)throw Error('Missing recipe: '+name);
      const ingredients=section(raw,'Ingredients').split('\n').map(l=>{
        const almond=l.match(/^- About (\d+) whole almonds <!-- weight: ([\d.]+) g -->$/);
        if(almond&&own(p,'Almonds')&&Number(almond[2])>0)return {g:Number(almond[2]),name:'Almonds'};
        const m=l.match(/^- ([\d.]+) g (.+)$/);if(!m||!(+m[1]>0)||!own(p,m[2]))throw Error('Check ingredient in '+name+': '+l);
        return {g:+m[1],name:m[2]};
      });
      const method=section(raw,'Method').split('\n').filter(Boolean).map(l=>l.replace(/^\d+\.\s*/,''));
      if(!method[0])throw Error('Missing method in '+name);
      r[name]={ingredients,method,kcal:ingredients.reduce((sum,x)=>sum+x.g*p[x.name].kcal/100,0)};return name;
    })
  });
  if(schedule.length!==5)throw Error('The menu needs exactly five days.');
  return {r,p,schedule};
}
function useVault(f){const {r,p,schedule}=parseVault(f);files=f;recipes=r;pantry=p;plan=schedule}
const eventText=(s,k)=>s.split('\n').find(l=>l.startsWith(k+': '))?.slice(k.length+2)||'';
function defaults(){
 const out={'Session.md':'# Session\n\nStart: \nEnded: \n','Shopping.md':'# Shopping list\n'};
 for(let d=1;d<=5;d++){
  out[dayPath(d,'Food')]=foodMd(d,{portions:[0,0,0,0,0,0],extra:[]});

 }
 return out;
}
function foodMd(d,log){
 const lines=slots.map((s,i)=>'| '+s+' | '+(plan[d-1]?.[i]?'[['+plan[d-1][i]+']]':'')+' | '+log.portions[i]+' | '+round(recipes[plan[d-1][i]].kcal*log.portions[i])+' |');
 const total=log.portions.reduce((sum,n,i)=>sum+round(n*recipes[plan[d-1][i]].kcal),0)+log.extra.reduce((sum,x)=>sum+x.kcal,0);
 return '# Day '+d+' · Food log\n\n[[Plan]] · [[Seven-Day-Fasting-Journal#Day '+d+']]\n\nPlanned: '+round(planned(d))+' kcal\nLogged: '+round(total)+' kcal\n\n| Meal | Recipe | Servings eaten | Logged kcal |\n| --- | --- | --- | --- |\n'+lines.join('\n')+'\n\n## Other food and drinks\n\n'+log.extra.map(x=>'- '+x.kcal+' kcal — '+x.label).join('\n')+'\n';
}
function food(d){const raw=files[dayPath(d,'Food')]||'';const rr=rows(raw);return {portions:slots.map((_,i)=>Math.max(0,Number(rr[i]?.[2])||0)),extra:raw.split('\n').map(l=>l.match(/^- ([\d.]+) kcal — (.+)$/)).filter(Boolean).map(m=>({kcal:Number(m[1]),label:m[2]}))}}
function allShopping(d=0){const totals=new Map();for(const dayPlan of d?[plan[d-1]]:plan)for(const name of dayPlan)for(const x of recipes[name].ingredients)totals.set(x.name,(totals.get(x.name)||0)+x.g);return totals}
function shoppingQuantity(n,g,d=0){if(n!=='Almonds')return quantity(n,g);const days=d?[plan[d-1]]:plan;const count=days.flat().flatMap(name=>recipes[name].ingredients).filter(x=>x.name===n).reduce((total,x)=>total+almondCount(x.g),0);return '≈ '+count+' whole almonds'}
function checkedSet(){return new Set((files['Shopping.md']||'').split('\n').map(l=>l.match(/^- \[x\] (.+?) — /i)?.[1]).filter(Boolean))}
function shoppingMd(checked){return '# Shopping list\n\nFive days · one person · edible weights\n\n'+[...allShopping()].sort(([a],[b])=>a.localeCompare(b)).map(([name,g])=>'- ['+(checked.has(name)?'x':' ')+'] '+name+' — '+shoppingQuantity(name,g)).join('\n')+'\n'}
function notify(msg){clearTimeout(toastId);const n=document.querySelector('#notice');n.textContent=msg;toastId=setTimeout(()=>n.textContent='',4500)}
function localSave(){if(window.fiveVault)return;try{const diff=Object.fromEntries(Object.entries(files).filter(([k,v])=>v!==seed[k]));localStorage.setItem(storeKey,JSON.stringify(diff));storageIssue=false}catch{storageIssue=true;notify('Browser storage unavailable. Export your notebook before closing.')}}
function saveFile(path,content){
 if(files[path]===content)return;files[path]=content;localSave();
 if(disk&&!diskConflict)queueWrite(path,content);
}
function queueWrite(path,content){
 diskQueue=diskQueue.then(async()=>{
  if(diskConflict)return;
  const res=window.fiveVault?await window.fiveVault.write(path,lastDisk[path]??null,content):await fetch('/_notes',{method:'POST',headers:{'Content-Type':'application/json','X-Five-Days':'1'},body:JSON.stringify({path,before:lastDisk[path]??null,content})});
  if(!res.ok)throw Error(res.status===409?'A Markdown file changed on disk.':'Could not write to the Markdown folder.');
  lastDisk[path]=content;
 }).catch(err=>{diskConflict=true;notify(err.message+' Export your browser copy from Notebook.');if(page==='notebook')render()})
}
function planned(d){return plan[d-1].reduce((sum,n)=>sum+round(recipes[n].kcal),0)}
function actual(d){const l=food(d);return l.portions.reduce((sum,n,i)=>sum+round(n*recipes[plan[d-1][i]].kcal),0)+l.extra.reduce((sum,x)=>sum+x.kcal,0)}
// Used until a start time is saved. Month 0 is January; the time is local to the device.
const defaultStart=new Date(2027,0,4,8).getTime();
// Whole calendar days between two moments. Comparing dates in UTC avoids 23 and 25 hour days when clocks change.
function calendarDays(from,to){const a=new Date(from),b=new Date(to);return Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/86400000)}
function startTime(){const saved=Date.parse(eventText(files['Session.md']||'','Start'));return Number.isFinite(saved)?saved:defaultStart}
// -1 before prep day, 0 on prep day, 1 to 5 while fasting, 6 on the day after, 7 from then on. Changes at midnight.
function programDay(now=Date.now()){return Math.max(-1,Math.min(7,calendarDays(startTime(),now)+1))}
function clockState(now=Date.now()){
 const start=startTime(),end=Date.parse(eventText(files['Session.md']||'','Ended')),ended=Number.isFinite(end),span=120*3600000;
 const n=programDay(ended?end:now),d=Math.max(1,Math.min(5,n));
 if(ended)return {status:'Ended early',left:0,d,start};
 if(n>5||now>=start+span)return {status:'Cycle complete',left:0,d,start};
 if(now<start)return {status:'Starts in',left:start-now,d,start};
 return {status:'Time remaining',left:start+span-now,d,start};
}
// The five planned meals. Coffee is optional, so it never counts for or against a day.
const mealSlots=[0,1,2,3,4];
function mealsDone(d){const l=food(d);return mealSlots.filter(i=>l.portions[i]>0).length}
function dateLabel(n){const d=new Date(startTime());d.setDate(d.getDate()+n-1);return d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}
function clockDigits(ms){const s=Math.max(0,Math.ceil(ms/1000));return [Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map((v,i)=>'<span>'+String(v).padStart(2,'0')+'<small>'+['days','hours','min','sec'][i]+'</small></span>').join('')}
function days(){return '<div class="days" aria-label="Choose day">'+dayNames.map((_,i)=>'<button data-day="'+(i+1)+'" aria-pressed="'+(i+1===day)+'">Day '+(i+1)+'</button>').join('')+'</div>'}
function btn(action,label,cls=''){return '<button data-action="'+action+'" class="'+cls+'">'+label+'</button>'}
function heroText(c){
 const n=programDay(),wait=-calendarDays(c.start,Date.now())-1;
 if(c.status==='Ended early')return {kicker:'Ended early',title:'You stopped on day '+c.d,guide:6};
 if(n<0)return {kicker:'Starts '+dateLabel(1),title:wait===1?'Prep day is tomorrow':wait+' days until prep day',clock:'Day 1 starts in',guide:0};
 if(n===0)return {kicker:'Day 0 · '+dateLabel(0),title:'Prep day',clock:'Day 1 starts in',note:'Eat normally today. No calorie target.',guide:0};
 if(n>5)return {kicker:n===6?'Day after · '+dateLabel(6):'After the fast',title:'Five days done',guide:n};
 const title=day===n?['Day one','Day two','Halfway there','Day four','The last day'][n-1]:'Day '+day;
 return {kicker:'Day '+day+' of 5 · '+dateLabel(day),title,clock:c.status==='Starts in'?'Starts in':'To go',meals:true};
}
function hero(){
 const c=clockState(),h=heroText(c),done=mealsDone(day);
 return '<section class="hero"><div class="heroText"><div class="rowend"><span class="kicker">'+h.kicker+'</span><button class="timerLink" data-action="timer">Edit start <span aria-hidden="true">↗</span></button></div><h1>'+h.title+'</h1>'+(h.clock?'<p class="hint">'+h.clock+'</p><div class="clock" role="timer">'+clockDigits(c.left)+'</div>':'')+(h.note?'<p class="hint">'+h.note+'</p>':'')
 +(h.meals?'<div class="metric">'+done+' <small>of 5 meals</small></div><div class="progress"><div style="width:'+done*20+'%"></div></div><p class="hint">'+round(actual(day))+' of '+round(planned(day))+' kcal logged</p>':'')
 +(h.guide!==undefined?'<button class="timerLink heroGuide" data-action="prep'+h.guide+'">'+(['What to eat and set out'][h.guide]||(h.guide===6?'How to add food back':'Back to usual meals'))+'</button>':'')+'</div></section>';
}
function listMeals(){
 const log=food(day);
 return order.map(i=>{const name=plan[day-1][i],n=log.portions[i];
 return '<div class="meal"><label class="mealCheck"><input type="checkbox" data-tick="'+i+'" aria-label="'+attr('Log '+slots[i]+': '+name)+'" '+(n?'checked':'')+'></label><div class="mealName"><small>'+slots[i]+(i===5?' · optional':'')+'</small><button class="title" data-recipe="'+attr(name)+'">'+esc(name)+'</button></div><span class="mealCalories">'+round(recipes[name].kcal)+' kcal</span></div>';
 }).join('');
}
function intakeCard(){
 const l=food(day);
 return '<div class="extras"><button class="subtleButton" data-action="extra">Add an extra ingredient</button>'+(l.extra.length?l.extra.map((x,i)=>'<div class="rowend extraLine"><span>'+esc(x.label)+' · '+x.kcal+' kcal</span><button class="plain small" data-remove="'+i+'" aria-label="Remove '+attr(x.label)+'">Remove</button></div>').join(''):'')+'</div>';
}
function today(){
 return hero()+days()+'<div class="layout"><section class="card mealsCard"><div class="rowend cardHead"><h2>'+(programDay()===day?'Meals':'Day '+day+' meals')+'</h2><span class="hint">Tap to log</span></div>'+listMeals()+intakeCard()+'</section><div class="stack"><section class="card"><span class="kicker">Your week</span>'+phaseLinks()+'</section><section class="card"><span class="kicker">Cook twice</span><h3>Batch prep</h3><p class="sub">Day 1 · two portions of each soup. Day 4 · two carrot–ginger, one tomato–pepper, one lemony zucchini. Three small pots per session, kept refrigerated.</p>'+btn('batch','View cooking plan','primary')+'</section><section class="card journalCard"><span class="kicker">Reflection</span><h3>Seven-day journal</h3><p class="sub">Write in Obsidian.</p>'+journalButton(day)+'</section></div></div>';
}
function phaseLinks(){return '<div class="phaseLinks">'+btn('prep0','Day 0 · Prepare')+btn('prep6','Day 6 · Add food back')+btn('prep7','Day 7 · Usual meals')+'</div>'}
function openPhase(n){
 const raw=files['Prep and return.md']||'';
 const body=raw.split('## ').find(s=>s.startsWith('Day '+n+' ·'))||'';
 const [title,...lines]=body.trim().split('\n');
 openModal('<div class="recipeBody"><h2>'+esc(title)+'</h2>'+lines.filter(Boolean).map(l=>l.startsWith('- ')?'<p class="line">'+esc(l.slice(2))+'</p>':'<p class="sub">'+esc(l)+'</p>').join('')+'<details><summary>Extra groceries</summary><p>'+esc(section(raw,'Extra groceries for these three days'))+'</p></details>'+((n===6||n===7)?'<p class="hint">'+esc(section(raw,'Notes').split('\n')[0])+'</p>':'')+'</div>');
}
function titles(title,sub){return '<div class="sectionTitle"><h1>'+title+'</h1><p class="sub">'+sub+'</p></div>'}
function recipeGrid(){return Object.entries(recipes).filter(([n])=>n.toLowerCase().includes(filter.toLowerCase())&&(typeFilter==='All'||plan.some(row=>row[slots.indexOf(typeFilter)]===n))).map(([n,r])=>'<button class="recipeTile" data-recipe="'+attr(n)+'"><span class="slot">'+slots[plan.find(row=>row.includes(n)).indexOf(n)]+'</span><h3>'+esc(n)+'</h3><span class="hint">'+round(r.kcal)+' kcal · '+r.ingredients.length+' ingredient'+(r.ingredients.length===1?'':'s')+'</span></button>').join('')||'<p class="empty">No matching recipes.</p>'}
function recipePage(){return titles('Recipe book','Plant-based recipes for one, with weighed ingredients and step-by-step methods.')+'<section class="card prepLink"><div><h3>Two cooking sessions</h3><p class="hint">Day 1 · two portions each of carrot–ginger, tomato–pepper and lemony zucchini. Day 4 · two carrot–ginger, one tomato–pepper and one lemony zucchini.</p></div>'+btn('batch','Batch-prep checklist')+'</section><div class="filters"><input id="search" aria-label="Search recipes" placeholder="Search recipes" value="'+attr(filter)+'"><select id="type" aria-label="Meal type">'+['All',...slots].map(s=>'<option '+(s===typeFilter?'selected':'')+'>'+s+'</option>').join('')+'</select></div><div id="recipeGrid" class="pageGrid">'+recipeGrid()+'</div>'}
function shopping(){const totals=allShopping(shoppingDay),checked=checkedSet(),groups=new Map();for(const [name,g] of [...totals].sort(([a],[b])=>a.localeCompare(b))){if(!showBought&&checked.has(name))continue;const group=pantry[name].group;if(!groups.has(group))groups.set(group,[]);groups.get(group).push([name,g])}return titles('Shopping list','Combined edible weights for one person. Check off what you already have.')+'<div class="filters"><select id="shopday" aria-label="Shopping period">'+[0,1,2,3,4,5].map(d=>'<option value="'+d+'" '+(d===shoppingDay?'selected':'')+'>'+(d?'Day '+d:'All five days')+'</option>').join('')+'</select><label><input type="checkbox" id="bought" '+(showBought?'checked':'')+'> Show checked</label><span class="hint">'+[...totals.keys()].filter(n=>checked.has(n)).length+' / '+totals.size+' checked</span></div><div class="pageGrid">'+([...groups].sort(([a],[b])=>a.localeCompare(b)).map(([group,items])=>'<section class="card"><h3>'+esc(group)+'</h3>'+items.map(([n,g])=>'<label class="checkrow"><input type="checkbox" data-shop="'+attr(n)+'" '+(checked.has(n)?'checked':'')+'><span class="itemName">'+esc(n)+(n==='Brewed black coffee'?' (prepared)':'')+'</span><span class="quantity">'+shoppingQuantity(n,g,shoppingDay)+'</span></label>').join('')+'</section>').join('')||'<p>Everything is checked for this period.</p>')+'</div>'}
const journalFile='Seven-Day-Fasting-Journal.md';
// Note the "Open in Obsidian" buttons target. Separate from journalFile, which is the template's key for download, import and export.
const journalNote='! 2027-01 Fasting Reset Journaling';
const journalSection=n=>typeof n==='number'?'Day '+n:n;
function journalButton(n){return '<button data-openjournal="'+attr(journalSection(n))+'">Open in Obsidian</button>'}
function journalPage(){
 const vaultName=localStorage.getItem('five-days-obsidian-vault')||'';
 return titles('Journal','A seven-day Markdown note for your Obsidian vault.')+'<div class="narrow"><section class="card"><h2>Write in Obsidian</h2><p class="sub">The buttons open your note “'+esc(journalNote)+'”. Enter your vault’s exact name to open the matching day from here. Your writing stays in Obsidian.</p><label class="field">Obsidian vault name<input id="vaultName" value="'+attr(vaultName)+'" placeholder="Exact name as shown in Obsidian"></label><div class="actions">'+btn('downloadTemplate','Download journal template (.md)')+'</div>'+['Day 0',1,2,3,4,5,'Day after'].map(n=>'<div class="rowend line"><strong>'+esc(journalSection(n))+'</strong>'+journalButton(n)+'</div>').join('')+'</section></div>';
}
function notebook(){
 return titles('Markdown export','Your food log and shopping checks stay in this browser until you export.')+'<div class="narrow"><section class="card"><h2>Save to Obsidian</h2><p class="sub">Tap Export to download one ZIP containing the menu, recipes, shopping checks, batch prep, countdown, five food logs and the seven-day journal template. Unzip the Five Days folder into your Obsidian vault on iPhone or Mac.</p><button class="primary" data-action="export">Export Markdown ZIP</button><p class="hint" style="margin-top:16px">The browser does not write into Obsidian automatically. Export again after new checkmarks or meals. The journal template in the ZIP is blank because your reflections live in Obsidian.</p></section><section class="card"><h2>Continue on another device</h2><p class="sub">Your iPhone and Mac browsers have separate local storage. Import an exported Five Days folder to continue a food log elsewhere.</p><label class="file">Import exported folder<input type="file" id="import" webkitdirectory multiple></label></section><section class="card"><h2>About this menu</h2><p class="sub">Your five-day menu totals about 733–739 kcal per day. It is a homemade adaptation. The researched formulation used about 1,100 kcal on day 1.</p><p class="hint"><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6816332/" target="_blank" rel="noreferrer">Fasting-mimicking trial</a></p></section></div>';
}
function render(){page=location.hash.slice(1)||'today';if(!['today','recipes','shopping','journal','notebook'].includes(page))page='today';document.querySelectorAll('nav a').forEach(a=>{if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});root.innerHTML=({today,recipes:recipePage,shopping,journal:journalPage,notebook})[page]();if(storageIssue)root.insertAdjacentHTML('afterbegin','<p class="storageError">Browser storage unavailable. Export a backup from Notebook.</p>')}
const modal=document.querySelector('#modal');
function openModal(html){modal.innerHTML=html;if(!dialog.open)dialog.showModal()}
function recipeBatch(name,r,firstDay,lastDay){
 const count=plan.slice(firstDay-1,lastDay).flat().filter(x=>x===name).length;
 if(!count)return '';
 const water=r.method.join(' ').match(/\b(\d+) ml water\b/);
 return '<section class="recipeBatch"><h4>Prep day '+firstDay+' <span>· '+count+' portion'+(count===1?'':'s')+' for days '+firstDay+'–'+lastDay+'</span></h4><ul>'+r.ingredients.map(x=>'<li>'+displayIngredient({name:x.name,g:x.g*count})+'</li>').join('')+'</ul>'+(water?'<p class="hint">Start with '+(+water[1]*count)+' ml water. Divide into '+count+' portion'+(count===1?'':'s')+'.</p>':'<p class="hint">Portion into '+count+' serving'+(count===1?'':'s')+'.</p>')+'</section>';
}
function showRecipe(name){
 const r=recipes[name];if(!r)return;
 const fresh=name==='Morning black coffee';
 const batches=fresh?'':recipeBatch(name,r,1,3)+recipeBatch(name,r,4,5);
 const one='<ul>'+r.ingredients.map(x=>'<li>'+displayIngredient(x)+'</li>').join('')+'</ul>';
 const method=r.method.map(x=>'<li>'+esc(batches?x.replace(/\b\d+ ml water\b/g,'the water listed for your batch'):x)+'</li>').join('');
 openModal('<div class="recipeBody"><span class="kicker">Recipe book</span><h2>'+esc(name)+'</h2><div class="stats"><span>1 portion ≈ '+round(r.kcal)+' kcal</span></div>'+(batches?'<p class="sub">The quantities below cover every planned portion, split across your two prep days.</p><h3>Make all planned portions</h3>'+batches+'<details class="singleServing"><summary>Amounts for one portion</summary>'+one+'</details>':'<h3>Ingredients for one portion</h3>'+one)+'<h3>Method</h3><ol>'+method+'</ol></div>')
}
function openBatch(){
 const raw=files['Batch prep.md']||'';let i=0;
 const lines=raw.split('\n').map(l=>l.startsWith('# ')?'<h2>'+esc(l.slice(2))+'</h2>':l.startsWith('## ')?'<h3>'+esc(l.slice(3))+'</h3>':l.startsWith('### ')?'<h4>'+esc(l.slice(4))+'</h4>':/^- \[[ x]\] /.test(l)?'<label class="checkrow"><input data-prep="'+(i++)+'" type="checkbox" '+(l[3]==='x'?'checked':'')+'>'+esc(l.slice(6).replaceAll('[[','').replaceAll(']]',''))+'</label>':l.startsWith('- ')?'<div>'+esc(l.slice(2))+'</div>':l.startsWith('[Food')?'<a href="https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts" target="_blank" rel="noreferrer">Food storage guidance</a>':'<p>'+esc(l)+'</p>');
 openModal('<div class="recipeBody batch">'+lines.join('')+'</div>');
}
function showPortion(i){const name=plan[day-1][i],n=food(day).portions[i];openModal('<span class="kicker">Day '+day+' · '+slots[i]+'</span><h2>'+esc(name)+'</h2><form id="portionForm" data-slot="'+i+'"><label class="field">Servings eaten<input name="count" type="number" min="0" max="100" step="0.01" value="'+(n||1)+'" required></label><p class="hint">One serving is approximately '+round(recipes[name].kcal)+' kcal.</p><div class="actions"><button class="primary">Save portion</button>'+(n?'<button type="button" data-clearportion="'+i+'">Remove entry</button>':'')+'</div></form>')}
function extraEstimate(f){const name=f.elements.ingredient.value,amount=Number(f.elements.amount.value);const weight=name==='Almonds'?amount*28.35/23:amount;return round(weight*(pantry[name]?.kcal||0)/100)}
function updateExtra(f){const unit=f.elements.ingredient.value==='Almonds'?'whole almonds':'grams';f.querySelector('#amountUnit').textContent=unit;f.querySelector('output').textContent=extraEstimate(f)+' kcal'}
function showExtra(){openModal('<span class="kicker">Day '+day+' · Calorie tracker</span><h2>Extra ingredient</h2><form id="extraForm"><label class="field">Ingredient<select name="ingredient">'+Object.keys(pantry).sort().map(n=>'<option>'+esc(n)+'</option>').join('')+'</select></label><label class="field">Amount in <span id="amountUnit"></span><input name="amount" type="number" min="0.01" max="9999" step="any" required></label><p class="sub">Estimated energy · <output>0 kcal</output></p><button class="primary">Add to total</button></form>');updateExtra(document.querySelector('#extraForm'))}
function localDate(ts){const d=new Date(ts);return new Date(ts-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function timerForm(){const c=clockState();openModal('<span class="kicker">Five-day countdown</span><h2>Set your start time</h2><form id="timerForm"><label class="field">Start in your local time<input name="start" type="datetime-local" value="'+localDate(c.start||Date.now())+'" required></label><p class="hint">The countdown ends 120 hours after this time. Changing the timer keeps all your entries.</p><div class="actions"><button class="primary">Save start time</button>'+(c.status==='Time remaining'?btn('end','End cycle now'):'')+'</div></form>')}
function setLog(d,l){saveFile(dayPath(d,'Food'),foodMd(d,l));render()}
function download(blob,name){if(window.fiveVault){window.fiveVault.download(blob,name).then(()=>notify('Saved to Exports in your vault.')).catch(()=>notify('Could not save the export.'));return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function exportMap(){const out={...files,'Shopping.md':shoppingMd(checkedSet())};for(let d=1;d<=5;d++)out[dayPath(d,'Food')]=foodMd(d,food(d));out['Five Days.md']='# Five Days\n\n[[Plan]] · [[Batch prep]] · [[Prep and return]] · [[Pantry]] · [[Shopping]] · [[Session]] · [[Seven-Day-Fasting-Journal]]\n\n'+plan.map((_,i)=>'- [[Day '+(i+1)+' - Food]] · [[Seven-Day-Fasting-Journal#Day '+(i+1)+']]').join('\n')+'\n';return out}
// Uncompressed ZIP keeps every note directly readable and needs no external library.
function zip(notes){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0,csize=0;
 const crcTable=Uint32Array.from({length:256},(_,v)=>{for(let k=0;k<8;k++)v=v&1?0xedb88320^(v>>>1):v>>>1;return v>>>0});
 function fields(length){const a=new Uint8Array(length),v=new DataView(a.buffer);return {a,u16:(at,x)=>v.setUint16(at,x,true),u32:(at,x)=>v.setUint32(at,x,true)}}
 const now=new Date(),dt=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate(),tm=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
 for(const [path,md] of Object.entries(notes)){const name=enc.encode('Five Days/'+path),data=enc.encode(md);let crc=0xffffffff;for(const b of data)crc=crcTable[(crc^b)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
 const h=fields(30);h.u32(0,0x04034b50);h.u16(4,20);h.u16(6,0x800);h.u16(10,tm);h.u16(12,dt);h.u32(14,crc);h.u32(18,data.length);h.u32(22,data.length);h.u16(26,name.length);
 const c=fields(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(12,tm);c.u16(14,dt);c.u32(16,crc);c.u32(20,data.length);c.u32(24,data.length);c.u16(28,name.length);c.u32(42,offset);
 parts.push(h.a,name,data);central.push(c.a,name);offset+=30+name.length+data.length;csize+=46+name.length}
 const end=fields(22),n=Object.keys(notes).length;end.u32(0,0x06054b50);end.u16(8,n);end.u16(10,n);end.u32(12,csize);end.u32(16,offset);return new Blob([...parts,...central,end.a],{type:'application/zip'})
}
function allowed(path){return ['Plan.md','Pantry.md','Shopping.md','Session.md','Five Days.md','Seven-Day-Fasting-Journal.md','Batch prep.md','Prep and return.md'].includes(path)||/^Recipes\/[^/\\]+\.md$/.test(path)||/^Days\/Day [1-5] - (Food|Journal)\.md$/.test(path)}
async function importFiles(list){try{
 const selected=[...list].map(f=>[f.webkitRelativePath.split('/').slice(1).join('/'),f]).filter(([p])=>allowed(p));
 if(selected.length>300||selected.reduce((s,[,f])=>s+f.size,0)>4000000)throw Error('Choose just the Five Days notebook folder.');
 const incoming=Object.fromEntries(await Promise.all(selected.map(async([p,f])=>[p,(await f.text()).replace(/\r\n/g,'\n')])));
 parseVault(incoming);if(!own(incoming,journalFile))incoming[journalFile]=seed[journalFile];const missing=Object.keys(defaults()).filter(k=>!own(incoming,k));if(missing.length)throw Error('Choose a complete exported notebook. Missing '+missing[0]);
 if(!confirm('Replace the current menu and entries with this notebook? Export first to keep a copy.'))return;
 const before=files;useVault(incoming);localSave();if(disk&&!diskConflict)for(const [p,c] of Object.entries(files))if(before[p]!==c)queueWrite(p,c);render();notify('Notebook imported.')
 }catch(err){notify(err.message)}
}
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 if(t.classList.contains('dismiss')){dialog.close();return}
 const ds=t.dataset;
 if(ds.day){day=+ds.day;followClock=false;render();return}
 if(ds.recipe){showRecipe(ds.recipe);return}
 if(ds.portion!==undefined){showPortion(+ds.portion);return}
 if(ds.clearportion!==undefined){const l=food(day);l.portions[+ds.clearportion]=0;dialog.close();setLog(day,l);return}
 if(ds.remove!==undefined){const l=food(day);l.extra.splice(+ds.remove,1);setLog(day,l);return}
 if(ds.openjournal){if(window.fiveVault){window.fiveVault.openJournal(ds.openjournal).catch(()=>notify('Could not open the journal. Open Seven-Day-Fasting-Journal.md in your vault.'))}else{const vaultName=localStorage.getItem('five-days-obsidian-vault');if(!vaultName){notify('Enter your vault name on the Journal tab first.');location.hash='#journal';return}location.href='obsidian://open?vault='+encodeURIComponent(vaultName)+'&file='+encodeURIComponent(journalNote+'#'+ds.openjournal)}return}
 switch(ds.action){
 case 'extra':showExtra();break;
 case 'batch':openBatch();break;
 case 'prep0':case 'prep6':case 'prep7':openPhase(Number(ds.action.slice(-1)));break;
 case 'timer':timerForm();break;
 case 'end':e.preventDefault();if(confirm('End the countdown now? All entries will stay in the notebook.')){saveFile('Session.md','# Session\n\nStart: '+new Date(clockState().start).toISOString()+'\nEnded: '+new Date().toISOString()+'\n');dialog.close();render()}break;
 case 'export':if(window.fiveVault){window.fiveVault.backup().then(()=>notify('Saved to Exports in your vault.')).catch(()=>notify('Could not save the backup.'))}else download(zip(exportMap()),'Five-Days-Notebook.zip');break;
 case 'downloadTemplate':download(new Blob([window.FIVE_DAYS_SEED[journalFile]],{type:'text/markdown;charset=utf-8'}),journalFile);break;
 }
});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.prep!==undefined){let i=0;const raw=files['Batch prep.md'].replace(/^- \[[ x]\] /gm,m=>i++===Number(t.dataset.prep)?(t.checked?'- [x] ':'- [ ] '):m);saveFile('Batch prep.md',raw);return}
 if(t.dataset.tick!==undefined){const l=food(day);l.portions[Number(t.dataset.tick)]=t.checked?1:0;setLog(day,l);return}
 if(t.form?.id==='extraForm')updateExtra(t.form);
 if(t.dataset.shop){const checked=checkedSet();if(t.checked)checked.add(t.dataset.shop);else checked.delete(t.dataset.shop);saveFile('Shopping.md',shoppingMd(checked));render()}
 if(t.id==='vaultName'){localStorage.setItem('five-days-obsidian-vault',t.value.trim());return}
 if(t.id==='shopday'){shoppingDay=+t.value;render()}if(t.id==='bought'){showBought=t.checked;render()}
 if(t.id==='type'){typeFilter=t.value;document.querySelector('#recipeGrid').innerHTML=recipeGrid()}
 if(t.id==='import'){importFiles(t.files);t.value=''}
});
document.addEventListener('input',e=>{const t=e.target;if(t.form?.id==='extraForm')updateExtra(t.form);if(t.id==='search'){filter=t.value;document.querySelector('#recipeGrid').innerHTML=recipeGrid()}});
document.addEventListener('submit',e=>{const f=e.target;if(!['timerForm','extraForm','portionForm'].includes(f.id))return;e.preventDefault();const data=new FormData(f);
 if(f.id==='timerForm'){const start=new Date(data.get('start'));if(!Number.isFinite(+start))return;saveFile('Session.md','# Session\n\nStart: '+start.toISOString()+'\nEnded: \n');day=clockState().d;followClock=true}
 if(f.id==='portionForm'){const l=food(day);l.portions[+f.dataset.slot]=Number(data.get('count'));setLog(day,l)}
 if(f.id==='extraForm'){const name=data.get('ingredient'),amount=Number(data.get('amount'));if(!own(pantry,name)||!(amount>0))return;const l=food(day);l.extra.push({label:name+' · '+amount+(name==='Almonds'?' whole almonds':' g'),kcal:extraEstimate(f)});setLog(day,l)}
 dialog.close();render();
});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});
window.addEventListener('storage',e=>{if(!disk&&e.key===storeKey&&e.newValue){try{useVault({...seed,...JSON.parse(e.newValue)});render()}catch{notify('Reload to read the latest notebook changes.')}}});
let lastClock='';
function tick(){if(!plan.length)return;const c=clockState(),key=c.status+' '+programDay();if(followClock&&c.d!==day&&page==='today'){day=c.d;render()}if(page==='today'&&lastClock!==key)render();lastClock=key;const clock=document.querySelector('.clock');if(clock)clock.innerHTML=clockDigits(c.left)}
async function init(){try{
 let snapshot=window.fiveVault?{mode:"disk",files:window.fiveVault.notes}:null;if(!snapshot&&location.protocol!=='file:'){try{const res=await fetch('./_notes',{cache:'no-store'});if(res.ok&&res.headers.get('content-type')?.includes('application/json'))snapshot=await res.json()}catch{}}
 let seedData=window.FIVE_DAYS_SEED;
 if(location.protocol!=='file:'&&!snapshot){
  const entries=await Promise.all(Object.keys(seedData).map(async path=>{
   const res=await fetch('./vault/'+path.split('/').map(encodeURIComponent).join('/'),{cache:'no-cache'});
   if(!res.ok)throw Error('Could not load '+path+'. Reload when connected.');
   return [path,(await res.text()).replace(/\r\n/g,'\n')];
  }));seedData=Object.fromEntries(entries);
 }
 useVault({...seedData});const initial=defaults();seed={...initial,...seedData};useVault({...seed});seed['Shopping.md']=shoppingMd(new Set());
 if(snapshot?.mode==='disk'){disk=true;lastDisk={...snapshot.files};useVault({...seed,...snapshot.files});for(const [p,c] of Object.entries(seed))if(!own(lastDisk,p))queueWrite(p,c)}
 else{let diff={};try{diff=JSON.parse(localStorage.getItem(storeKey)||'{}')}catch{storageIssue=true}
  // A saved checklist from an earlier menu would hide the new cooking amounts. Imported notebooks keep theirs.
  const batch=diff['Batch prep.md'];if(batch&&!diff['Plan.md']&&batch.replace(/^- \[x\] /gm,'- [ ] ')!==seed['Batch prep.md'])delete diff['Batch prep.md'];
  useVault({...seed,...diff})}
 day=clockState().d;render();tick();setInterval(tick,1000)
 }catch(err){root.innerHTML='<h1>Notebook could not open</h1><p>'+esc(err.message)+'</p>'}}
init();
