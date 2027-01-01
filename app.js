'use strict';
// The ?v= that index.html gave this file. Backup shows it, and the update check at the end compares it.
const version=new URL(document.currentScript.src).searchParams.get('v')||'local';
const root=document.querySelector('#main'), dialog=document.querySelector('#dialog');
const slots=['Breakfast','Lunch','Snack','Dinner','Golden milk','Black coffee'];
const order=[5,0,1,2,3,4];
// An optional cup each day, logged as an extra, so it never counts as a meal. To take it off the shopping list, set onShoppingList to false.
const broth={name:'Vegetable broth powder (Gemüsebrühe)',label:'Vegetable broth · 1 cup',g:4,onShoppingList:true};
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
// Everyday amounts shown next to the grams: [grams in one, word for one, word for several]. Typical sizes and level spoons, so always approximate.
// Calories are still worked out from the grams. A fourth value of true switches to decilitres when the spoons get too many.
const everyday={
 'Almonds':[28.35/23,'whole','whole'],'Walnuts':[2,'half','halves'],'Medjool dates':[24,'date','dates'],
 'Carrots':[65,'medium','medium'],'Potatoes':[60,'egg-sized','egg-sized'],'Yellow onion':[80,'small','small'],
 'Red pepper':[120,'medium','medium'],'Zucchini':[200,'medium','medium'],'Fresh ginger':[2,'tsp grated','tsp grated'],
 'Raspberries':[60,'large handful','large handfuls'],'Blueberries':[50,'handful','handfuls'],'Lemon juice':[15,'tbsp','tbsp'],
 'Chopped tomatoes':[100,'dl','dl'],'Peas':[9,'tbsp','tbsp',true],'Silken tofu':[15,'tbsp','tbsp'],'Rolled oats':[5,'tbsp','tbsp',true],'Pumpkin seeds':[8,'tbsp','tbsp'],
 'Unsweetened almond milk':[1,'ml','ml'],'Brewed black coffee':[150,'small cup','small cups'],
 'Olive oil':[4.5,'tsp','tsp'],'Tamari':[6,'tsp','tsp'],'Smoked paprika':[2.3,'tsp','tsp'],'Dried dill':[1,'tsp','tsp'],'Ground turmeric':[3,'tsp','tsp'],'Ground cinnamon':[2.6,'tsp','tsp'],'Unsweetened cocoa':[1.8,'tsp','tsp'],'Vegetable broth powder (Gemüsebrühe)':[4,'tsp','tsp']
};
// What to put in the basket for the whole week: [edible grams in one, word for one, word for several]. Pack sizes differ by shop.
const packs={
 'Silken tofu':[400,'pack of 400 g','packs of 400 g'],'Unsweetened almond milk':[1000,'carton of 1 litre','cartons of 1 litre'],'Chopped tomatoes':[400,'tin of 400 g','tins of 400 g'],
 'Raspberries':[125,'punnet of 125 g','punnets of 125 g'],'Blueberries':[125,'punnet of 125 g','punnets of 125 g'],'Lemon juice':[35,'lemon','lemons'],'Fresh ginger':[25,'thumb-sized piece','thumb-sized pieces'],
 'Peas':[200,'small pack','small packs'],'Rolled oats':[500,'pack of 500 g','packs of 500 g'],'Almonds':[100,'small bag','small bags'],'Walnuts':[100,'small bag','small bags'],'Pumpkin seeds':[100,'small bag','small bags'],
 'Olive oil':[200,'small bottle','small bottles'],'Tamari':[100,'small bottle','small bottles'],'Unsweetened cocoa':[100,'small pack','small packs'],'Vegetable broth powder (Gemüsebrühe)':[80,'small jar','small jars'],
 'Smoked paprika':[20,'jar','jars'],'Dried dill':[8,'jar','jars'],'Ground turmeric':[20,'jar','jars'],'Ground cinnamon':[20,'jar','jars']
};
const fractions=[[0,''],[1/4,'¼'],[1/3,'⅓'],[1/2,'½'],[2/3,'⅔'],[3/4,'¾'],[1,'']];
function friendly(n){
 if(n>=8)return String(Math.round(n));
 const whole=Math.floor(n),near=fractions.reduce((a,b)=>Math.abs(b[0]-n+whole)<Math.abs(a[0]-n+whole)?b:a),count=whole+(near[0]===1?1:0);
 return count||near[1]?(count||'')+near[1]:'¼';
}
function everydayAmount(name,g){
 if(!own(everyday,name))return '';
 let [unit,one,many,dl]=everyday[name];
 if(dl&&g/unit>8){unit*=20/3;one=many='dl'}
 const n=name==='Almonds'?almondCount(g):g/unit,text=friendly(n);
 return text+' '+(/^([¼⅓½⅔¾]|1)$/.test(text)?one:many);
}
// Loose vegetables and dates are bought by the piece, rounded up.
function toBuy(name,g){
 const [size,one,many]=own(packs,name)?packs[name]:own(everyday,name)?everyday[name]:[];
 if(!size)return '';
 const n=Math.max(1,Math.ceil(g/size-.05));return n+' '+(n===1?one:many);
}
function displayIngredient(x){const about=everydayAmount(x.name,x.g);return grams(x.g)+' g '+esc(x.name)+(about?' <small class="about">≈ '+about+'</small>':'')}
function rows(md){return md.split(/\r?\n/).filter(l=>/^\|.*\|\s*$/.test(l)).map(l=>l.trim().slice(1,-1).split('|').map(s=>s.trim())).slice(2)}
function section(s,title){return (s.split('## '+title+'\n')[1]||'').split(/\n## /)[0].trim()}
function parseVault(f){
  if(!f['Plan.md']||!f['Pantry.md'])throw Error('Choose a Five Days folder containing Plan.md and Pantry.md.');
  const p=Object.create(null),r=Object.create(null);
  for(const [name,group,kcal] of rows(f['Pantry.md'])){if(!name||!group||!kcal||!(Number(kcal)>=0)||!Number.isFinite(+kcal)||own(p,name))throw Error('Check the Pantry.md table.');p[name]={group,kcal:+kcal}}
  // A recipe with a Berries section stands for several menu names that differ in one ingredient only.
  const variants=Object.create(null);
  for(const [path,raw] of Object.entries(f))if(path.startsWith('Recipes/'))for(const l of section(raw,'Berries').split('\n')){const m=l.match(/^- (.+?): ([\d.]+ g .+)$/);if(m)variants[m[1]]={file:path.slice(8,-3),line:'- '+m[2]}}
  const schedule=rows(f['Plan.md']).map((row,i)=>{
    if(+row[0]!==i+1||row.length!==7)throw Error('Plan.md needs five days and six slots per day.');
    return row.slice(1).map(name=>{
      if(own(r,name))return name;
      const variant=own(variants,name)?variants[name]:null,file=variant?variant.file:name;
      const raw=f['Recipes/'+file+'.md'];if(!raw)throw Error('Missing recipe: '+name);
      const ingredients=[...(variant?[variant.line]:[]),...section(raw,'Ingredients').split('\n')].map(l=>{
        const almond=l.match(/^- About (\d+) whole almonds <!-- weight: ([\d.]+) g -->$/);
        if(almond&&own(p,'Almonds')&&Number(almond[2])>0)return {g:Number(almond[2]),name:'Almonds'};
        const m=l.match(/^- ([\d.]+) g (.+)$/);if(!m||!(+m[1]>0)||!own(p,m[2]))throw Error('Check ingredient in '+name+': '+l);
        return {g:+m[1],name:m[2]};
      });
      const method=section(raw,'Method').split('\n').filter(Boolean).map(l=>l.replace(/^\d+\.\s*/,''));
      if(!method[0])throw Error('Missing method in '+name);
      r[name]={file,ingredients,method,kcal:ingredients.reduce((sum,x)=>sum+x.g*p[x.name].kcal/100,0)};return name;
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
const mealLink=name=>{const file=recipes[name].file;return '[['+file+']]'+(file===name?'':' · '+name.split(' ')[0].toLowerCase())};
function foodMd(d,log){
 const lines=slots.map((s,i)=>'| '+s+' | '+(plan[d-1]?.[i]?mealLink(plan[d-1][i]):'')+' | '+log.portions[i]+' | '+round(recipes[plan[d-1][i]].kcal*log.portions[i])+' |');
 const total=log.portions.reduce((sum,n,i)=>sum+round(n*recipes[plan[d-1][i]].kcal),0)+log.extra.reduce((sum,x)=>sum+x.kcal,0);
 return '# Day '+d+' · Food log\n\n[[Plan]] · [[Seven-Day-Fasting-Journal#Day '+d+']]\n\nPlanned: '+round(planned(d))+' kcal\nLogged: '+round(total)+' kcal\n\n| Meal | Recipe | Servings eaten | Logged kcal |\n| --- | --- | --- | --- |\n'+lines.join('\n')+'\n\n## Other food and drinks\n\n'+log.extra.map(x=>'- '+x.kcal+' kcal — '+x.label).join('\n')+'\n';
}
function food(d){const raw=files[dayPath(d,'Food')]||'';const rr=rows(raw);return {portions:slots.map((_,i)=>Math.max(0,Number(rr[i]?.[2])||0)),extra:raw.split('\n').map(l=>l.match(/^- ([\d.]+) kcal — (.+)$/)).filter(Boolean).map(m=>({kcal:Number(m[1]),label:m[2]}))}}
function allShopping(d=0){const totals=new Map();for(const dayPlan of d?[plan[d-1]]:plan)for(const name of dayPlan)for(const x of recipes[name].ingredients)if(x.name!=='Brewed black coffee')totals.set(x.name,(totals.get(x.name)||0)+x.g);if(broth.onShoppingList&&own(pantry,broth.name))totals.set(broth.name,broth.g*(d?1:plan.length));return totals}
function shoppingQuantity(n,g,d=0){if(n!=='Almonds')return quantity(n,g);const days=d?[plan[d-1]]:plan;const count=days.flat().flatMap(name=>recipes[name].ingredients).filter(x=>x.name===n).reduce((total,x)=>total+almondCount(x.g),0);return '≈ '+count+' whole almonds'}
function checkedSet(){return new Set((files['Shopping.md']||'').split('\n').map(l=>l.match(/^- \[x\] (.+?) — /i)?.[1]).filter(Boolean))}
function shoppingMd(checked){return '# Shopping list\n\nFive days · one person · edible weights\n\n'+[...allShopping()].sort(([a],[b])=>a.localeCompare(b)).map(([name,g])=>'- ['+(checked.has(name)?'x':' ')+'] '+name+' — '+shoppingQuantity(name,g)).join('\n')+'\n'}
function notify(msg){clearTimeout(toastId);const n=document.querySelector('#notice');n.textContent=msg;toastId=setTimeout(()=>n.textContent='',4500)}
function localSave(){if(window.fiveVault)return;try{const diff=Object.fromEntries(Object.entries(files).filter(([k,v])=>v!==seed[k]));localStorage.setItem(storeKey,JSON.stringify(diff));storageIssue=false}catch{storageIssue=true;notify('This iPhone did not save that. Go to Backup and download everything before you close the app.')}}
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
 }).catch(err=>{diskConflict=true;notify(err.message+' Go to Backup and download everything.');if(page==='backup')render()})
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
// Coarse on purpose: days and hours, then hours and minutes on the last stretch.
function clockText(ms){
 const minutes=Math.ceil(ms/60000),d=Math.floor(minutes/1440),h=Math.floor(minutes%1440/60),m=minutes%60;
 return d?d+(d===1?' day ':' days ')+h+' h':h?h+' h '+m+' m':m+' m';
}
function btn(action,label,cls=''){return '<button data-action="'+action+'" class="'+cls+'">'+label+'</button>'}
// Set to false to hide the painted dishes, for example if seeing food while fasting is unpleasant.
const showFood=true;
const dishes={'Morning black coffee':'coffee','Raspberry walnut oats':'raspberry-oats','Blueberry walnut oats':'blueberry-oats','Glow carrot and ginger soup':'carrot-soup','Tomato and red pepper soup':'tomato-soup','Lemony zucchini, pea and tofu soup':'zucchini-soup','Tamari almond and date plate':'almond-date-plate','Tamari almonds and cocoa date':'almonds-cocoa-date','Almond golden milk':'golden-milk','Soft oats with banana and yogurt':'banana-oats','Vegetable soup with rice and lentils':'carrot-soup','Rice bowl with vegetables and tofu':'rice-bowl'};
function dish(name){return showFood&&own(dishes,name)?'<img src="today/'+dishes[name]+'.webp" alt="">':''}
const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
const chevron=icon('M9 5l7 7-7 7'),tickMark=icon('M5 12.5l4.5 4.5L19 7.5');
// view: the day opened from the week, used only while followClock is off. resting: a meal was just ticked, so ask for nothing.
let view=0,resting=false,picked=null,hiddenAt=0;
const shownDay=()=>followClock?programDay():view;
const mealsBefore=d=>[1,2,3,4,5].filter(x=>x<d).reduce((sum,x)=>sum+mealsDone(x),0);
function openDay(n){view=n;followClock=n===programDay();day=Math.max(1,Math.min(5,n));resting=false;picked=null}
// The brush stroke starts at the top right and runs anticlockwise over 315 degrees, so the mask reveals it from the end.
function circle(before,total,core,dark){
 const at=q=>360-315*q,mask=(from,to)=>'--mask:conic-gradient(from 45deg at 43.4% 50%,transparent '+(from-3)+'deg,#000 '+(from+3)+'deg '+(to<360?to+'deg,transparent '+to+'deg':'360deg')+')';
 const ring='today/ring'+(dark?'-light':'')+'.webp',start=at(before/25),now=at(total/25);
 const paint=total>=25?'<img src="'+ring+'" alt="">':
  (total>before?'<div class="arc" style="'+mask(now,before?start+3:360)+'"><div class="apricot"></div></div>':'')+(before?'<img class="arc" src="'+ring+'" alt="" style="'+mask(start,360)+'">':'');
 return '<button class="circle" data-action="'+(core.action||'week')+'" aria-label="'+attr([core.top,core.big,core.sub].join(' ')+'. Show the week')+'"><span class="brush"><img class="shadow" src="today/shadow.webp" alt=""><img class="trace" src="'+ring+'" alt="">'+paint+'<img class="leaf" src="today/leaf.webp" alt=""></span><span class="core'+(core.word?' word':'')+'"><span>'+core.top+'</span><strong>'+core.big+'</strong><small'+(core.live?' class="clock"':'')+'>'+core.sub+'</small></span></button>';
}
const clockLine=c=>c.status==='Starts in'?'Starts in '+clockText(c.left):clockText(c.left)+' to go';
function say(title){return '<div class="say"><h1>'+title+'</h1></div>'}
function dishRow(name,kicker,action){return '<button class="dishRow" '+action+'>'+dish(name)+'<span><small>'+kicker+'</small><b>'+esc(name)+'</b></span>'+chevron+'</button>'}
function taskRow(label,side,action,done){return '<button class="taskRow" '+action+'>'+(done===undefined?'':'<i class="'+(done?'on':'')+'">'+(done?tickMark:'')+'</i>')+'<span>'+label+(done?'<span class="srOnly">, done</span>':'')+'</span><small>'+side+'</small>'+(done===undefined?chevron:'')+'</button>'}
function bowls(items,selected){
 return '<div class="bowls'+(items.length<5?' few':'')+'">'+items.map(x=>'<button '+x.action+(x.id===selected?' aria-current="true"':'')+' aria-label="'+attr(x.label+': '+x.name+(x.done?', eaten':''))+'"><span class="bowl'+(x.done?' eaten':'')+'">'+dish(x.name)+(x.done?'<i>'+tickMark+'</i>':'')+'</span>'+x.label+'</button>').join('')+'</div>';
}
function dayBowls(selected){const l=food(day),short={4:'Milk',5:'Coffee'};return bowls(order.map(i=>({id:i,label:short[i]||slots[i],name:plan[day-1][i],done:l.portions[i]>0,action:'data-pick="'+i+'"'})),selected)}
// The journal owns these ratings. Until it offers both functions, Today links to it instead.
const canRate=()=>typeof journalFeel==='function'&&typeof setJournalFeel==='function';
function ratings(n){
 const now=journalFeel(n)||{},base=journalFeel(0)||{};
 return [['mood','Overall mood'],['clear10','Mental clarity']].map(([key,label])=>'<div class="rate"><div class="rowend"><b>'+label+'</b>'+(n&&base[key]?'<small>Day 0: '+base[key]+'</small>':'')+'</div><div role="group" aria-label="'+label+', 1 to 10">'+Array.from({length:10},(_,i)=>i+1).map(v=>'<button data-rate="'+key+'" data-value="'+v+'" aria-pressed="'+(now[key]===v)+'">'+v+'</button>').join('')+'</div></div>').join('');
}
const feelButton=label=>btn('journal',label,'big primary');
// Opens whichever check-in fits the time of day.
const feelNow=style=>'<button class="'+style+'" data-action="journal" data-moment="now">How do you feel now?</button>';
// Three check-ins a day. The morning and lunch ones appear on the calm screen once that meal is ticked.
const checkins={0:['morning','How do you feel this morning?'],1:['lunch','How do you feel after lunch?']};
// From 20:00 the evening check-in is offered even when a meal was left out.
const isLate=()=>new Date().getHours()>=20;
const checkinLink=slot=>isLate()?btn('journal','How do you feel tonight?','textLink'):checkins[slot]?'<button class="textLink" data-action="journal" data-moment="'+checkins[slot][0]+'">'+checkins[slot][1]+'</button>':'';
function shoppingCount(){const all=[...allShopping().keys()],checked=checkedSet();return {done:all.filter(n=>checked.has(n)).length,all:all.length}}
function mealMoment(n){
 const l=food(day),today=n===programDay(),next=mealSlots.find(i=>!l.portions[i]),selected=picked??next;
 if(picked===null&&next===undefined)return today&&mealsBefore(6)===25?say('The circle is whole')+feelButton('How do you feel tonight?')
  :today?say('How do you feel tonight?')+(canRate()?ratings(n)+btn('journal','Write a line about today','textLink'):feelButton('Open the journal')):say('All five meals eaten')+dayBowls();
 if(today&&resting&&picked===null)return say('Nothing to do now')+'<button class="big outline" data-pick="'+next+'"><span><small>Next</small> <b>'+esc(plan[day-1][next])+'</b></span>'+chevron+'</button>'+checkinLink(resting.slot)+dayBowls();
 const name=plan[day-1][selected],done=l.portions[selected]>0,future=n>programDay();
 return dishRow(name,done?slots[selected]+' is done':selected===next?slots[selected]+' is next':slots[selected],'data-recipe="'+attr(name)+'"')
  +(done?'<button class="big outline center" data-eat="'+selected+'">Undo</button>':future?'<p class="quiet">You can tick this from '+dateLabel(n)+'.</p>':'<button class="big primary" data-eat="'+selected+'">I’ve eaten this</button>')+(today&&picked===null&&isLate()?checkinLink():'')+dayBowls(selected);
}
function moment(n,c){
 const shop=shoppingCount(),shopSide=shop.done+' of '+shop.all,total=mealsBefore(6),startLabel=new Date(c.start).toLocaleString('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit'}).replace(',','');
 const stopped=followClock&&c.status==='Ended early'?{top:'You reached',big:'Day '+c.d,sub:total+' of 25 meals',word:true}:null;
 // Adding food back belongs to the day after only, also when the fast ended early.
 if(stopped&&n<6)return {date:new Date(),before:total,total,core:stopped,body:say('You stopped here')+feelNow('big primary')};
 if(n<0){const d=Math.floor(Math.ceil(c.left/60000)/1440),h=Math.floor(Math.ceil(c.left/60000)%1440/60);return {date:new Date(),before:0,total:0,core:{top:'Starts in',big:d,sub:(d===1?'day':'days')+' and '+h+(h===1?' hour':' hours')},body:say('Get ready')+'<div class="tasks">'+taskRow('Shopping list',shopSide,'data-action="shopping"')+taskRow('What prep day looks like',dateLabel(0),'data-action="prep0"')+taskRow('What you cook on Day 1','','data-action="batch"')+'</div>'}}
 if(n===0){
  const session=files['Session.md']||'',oats=!!eventText(session,'Breakfast set out'),saved=Number.isFinite(Date.parse(eventText(session,'Start'))),ready=oats&&saved&&shop.done===shop.all;
  return {before:0,total:0,core:{top:'Day',big:0,sub:c.status==='Starts in'?clockLine(c):'Prep day',live:c.status==='Starts in'},body:say(ready?'Ready for tomorrow':'Three things tonight')+'<div class="tasks">'+taskRow('Fill the five breakfast jars','','data-action="oats"',oats)+taskRow('Check the shopping list',shopSide,'data-action="shopping"',shop.done===shop.all)+taskRow('Confirm your start time',startLabel,'data-action="timer"',saved)+'</div>'+feelNow('textLink')};
 }
 if(n===6)return {before:total,total,core:stopped||(n>programDay()?{top:'Day',big:'after',sub:'Still to come',word:true}:{top:'Five days',big:'Done',sub:total+' of 25 meals',word:true}),body:dishRow('Soft oats with banana and yogurt','A gentle first breakfast','data-action="prep6"')+(n>programDay()?'':feelNow('big primary'))+bowls([['Breakfast','Soft oats with banana and yogurt'],['Lunch','Vegetable soup with rice and lentils'],['Dinner','Rice bowl with vegetables and tofu']].map(([label,name])=>({id:label,label,name,action:'data-action="prep6"'})),'Breakfast')};
 if(n>6)return {date:new Date(),before:total,total,core:stopped||{top:'Five days',big:'Done',sub:total+' of 25 meals',word:true},body:say('Back to usual meals')+btn('prep7','Ideas for today','big primary')};
 const done=mealsDone(n),before=mealsBefore(n),allDone=done===5,finished=mealsBefore(6)===25;
 return {before,total:before+done,evening:n===programDay()&&allDone&&!finished&&picked===null,core:{top:'Day',big:n,sub:finished&&n===5?'25 of 25 meals':allDone?'All meals done':n===programDay()?clockLine(c):done+' of 5 meals',live:!allDone&&n===programDay()},body:mealMoment(n)};
}
const brothKcal=()=>round(broth.g*pantry[broth.name].kcal/100);
function brothRow(n,l){return own(pantry,broth.name)&&n<=programDay()?taskRow('Vegetable broth','optional · '+brothKcal()+' kcal','data-broth',l.extra.some(x=>x.label===broth.label)):''}
function longDate(n){const d=new Date(startTime());d.setDate(d.getDate()+n-1);return d}
function today(){
 const n=shownDay(),c=clockState(),m=moment(n,c),fasting=n>=1&&n<=5;
 document.body.classList.toggle('evening',!!m.evening);
 return '<div class="today"><p class="date">'+(m.date||longDate(n)).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}).replace(',','')+'</p>'+circle(m.before,m.total,m.core,m.evening)+'<div class="moment">'+m.body+'<div class="foot">'+(!followClock?btn('now','Back to today','textLink'):fasting&&picked!==null&&mealsDone(n)===5?btn('now','Done','textLink'):'')
  // Before Day 0 the list above already opens the same two guides.
  +(n<0?'':btn('more','More','textLink'))+'</div></div></div>';
}
// Everything that isn't needed at every meal. It sits behind "More", so Today fits on one screen.
function showMore(){
 const n=shownDay(),l=food(day),fasting=n>=1&&n<=5;
 openModal('<h2>'+(fasting?'Day '+n:'More')+'</h2><div class="more">'
  +(fasting?'<div class="moreRow"><span>Food so far</span><small>'+round(actual(n))+' of '+round(planned(n))+' kcal</small></div>'+brothRow(n,l)+l.extra.map((x,i)=>x.label===broth.label?'':'<div class="moreRow"><span>'+esc(x.label)+'</span><small>'+x.kcal+' kcal</small><button class="plain small" data-remove="'+i+'" aria-label="Remove '+attr(x.label)+'">Remove</button></div>').join('')+taskRow('Add an extra ingredient','','data-action="extra"'):'')
  +(n===programDay()&&fasting&&mealsDone(n)===5&&picked===null?taskRow('Change today’s meals','','data-pick="3"'):'')
  +taskRow('Cooking plan','','data-action="batch"')+taskRow('Prep day','','data-action="prep0"')+(n===6?taskRow('Adding food back','','data-action="prep6"'):'')
  +'</div>');
}
function openWeek(){
 const now=programDay(),shown=shownDay();
 openModal('<h2>Your week</h2><div class="week">'+[0,1,2,3,4,5,6].map(n=>{const meals=n>0&&n<6,done=meals?mealsDone(n):0;
  return '<button data-day="'+n+'"'+(n===shown?' aria-current="true"':'')+'><i class="'+(done===5?'on':'')+'">'+(done===5?tickMark:n===6?'+1':n)+'</i><span>'+dateLabel(n)+(n===now?' · today':'')+'</span><small>'+(meals?done+' of 5 meals':n?'Add food back':'Prep day')+'</small></button>'}).join('')+'</div>'+btn('timer','Change the start time','textLink'));
}
function openPhase(n){
 const raw=files['Prep and return.md']||'';
 const body=raw.split('## ').find(s=>s.startsWith('Day '+n+' ·'))||'';
 const [title,...lines]=body.trim().split('\n');
 openModal('<div class="recipeBody"><h2>'+esc(title)+'</h2>'+lines.filter(Boolean).map(l=>l.startsWith('- ')?'<p class="line">'+esc(l.slice(2))+'</p>':'<p class="sub">'+esc(l)+'</p>').join('')+'<details><summary>Extra groceries</summary><p>'+esc(section(raw,'Extra groceries for these three days'))+'</p></details>'+((n===6||n===7)?'<p class="hint">'+esc(section(raw,'Notes').split('\n')[0])+'</p>':'')+'</div>');
}
function titles(title,sub){return '<div class="sectionTitle"><h1>'+title+'</h1><p class="sub">'+sub+'</p></div>'}
// Names that share one recipe file, such as the raspberry and blueberry oats.
const siblings=name=>Object.keys(recipes).filter(n=>recipes[n].file===recipes[name].file);
const kcalRange=names=>{const k=names.map(n=>round(recipes[n].kcal)),a=Math.min(...k),b=Math.max(...k);return a===b?a:a+'–'+b};
function recipeGrid(){return Object.entries(recipes).filter(([n,r])=>siblings(n)[0]===n&&[r.file,...siblings(n)].some(x=>x.toLowerCase().includes(filter.toLowerCase()))&&(typeFilter==='All'||plan.some(row=>row[slots.indexOf(typeFilter)]===n))).map(([n,r])=>'<button class="recipeTile" data-recipe="'+attr(n)+'"><span class="slot">'+slots[plan.find(row=>row.includes(n)).indexOf(n)]+'</span><h3>'+esc(r.file)+'</h3><span class="hint">'+kcalRange(siblings(n))+' kcal · '+r.ingredients.length+' ingredient'+(r.ingredients.length===1?'':'s')+'</span></button>').join('')||'<p class="empty">No matching recipes.</p>'}
function recipePage(){return titles('Recipe book','Plant-based recipes for one, with weighed ingredients and step-by-step methods.')+'<section class="card prepLink"><div><h3>Two cooking sessions</h3><p class="hint">Day 0 · fill five dry breakfast jars. Day 1 · two portions each of carrot–ginger, tomato–pepper and lemony zucchini. Day 4 · two carrot–ginger, one tomato–pepper and one lemony zucchini.</p></div>'+btn('batch','Cooking plan')+'</section>'+(lookback.isOpen()?'<section class="card prepLink"><h3>Shopping list</h3>'+btn('shopping','Open')+'</section>':'')+'<div class="filters"><input id="search" aria-label="Search recipes" placeholder="Search recipes" value="'+attr(filter)+'"><select id="type" aria-label="Meal type">'+['All',...slots].map(s=>'<option '+(s===typeFilter?'selected':'')+'>'+s+'</option>').join('')+'</select></div><div id="recipeGrid" class="pageGrid">'+recipeGrid()+'</div>'}
function shopping(){const totals=allShopping(shoppingDay),checked=checkedSet(),groups=new Map();for(const [name,g] of [...totals].sort(([a],[b])=>a.localeCompare(b))){if(!showBought&&checked.has(name))continue;const group=pantry[name].group;if(!groups.has(group))groups.set(group,[]);groups.get(group).push([name,g])}return titles('Shopping list','What to buy for one person, with the exact amount you need on the right. Pack sizes vary by shop.')+'<div class="filters"><select id="shopday" aria-label="Shopping period">'+[0,1,2,3,4,5].map(d=>'<option value="'+d+'" '+(d===shoppingDay?'selected':'')+'>'+(d?'Day '+d:'All five days')+'</option>').join('')+'</select><label><input type="checkbox" id="bought" '+(showBought?'checked':'')+'> Show checked</label><span class="hint">'+[...totals.keys()].filter(n=>checked.has(n)).length+' / '+totals.size+' checked</span></div><div class="pageGrid">'+([...groups].sort(([a],[b])=>a.localeCompare(b)).map(([group,items])=>'<section class="card"><h3>'+esc(group)+'</h3>'+items.map(([n,g])=>'<label class="checkrow"><input type="checkbox" data-shop="'+attr(n)+'" '+(checked.has(n)?'checked':'')+'><span class="itemName">'+esc(n)+'<small class="about">'+(shoppingDay?'≈ '+everydayAmount(n,g):toBuy(n,g))+'</small></span><span class="quantity">'+grams(g)+' g</span></label>').join('')+'</section>').join('')||'<p>Everything is checked for this period.</p>')+'</div>'}
const journalFile='Seven-Day-Fasting-Journal.md';
function backup(){
 const perDay=[1,2,3,4,5].map(d=>round(planned(d))),low=Math.min(...perDay),high=Math.max(...perDay);
 return titles('Backup','Everything you enter stays on this iPhone. Save a copy now and then so you can’t lose it.')+'<div class="narrow backup"><section class="card"><h2>Your journal</h2><p class="sub">One text file with all seven days. After the fast, it goes into your Obsidian note.</p><p class="hint">'+journal.lastCopy()+'</p><button class="big primary" data-journal="save">Save a copy</button><button class="textLink" data-journal="copy">Copy as text</button><label class="file">Bring back a saved copy<input type="file" id="journalFile"></label></section><section class="card"><h2>Meals and shopping</h2><p class="sub">Your food log, shopping list, recipes and journal in one download.</p><button class="big primary" data-action="export">Download everything</button><label class="file">Bring back a download<input type="file" id="import" webkitdirectory multiple></label><p class="hint">Unzip the download in Files first, then choose the Five Days folder.</p></section><section class="card"><h2>About this menu</h2><p class="sub">Your menu is about '+(low===high?low:low+'–'+high)+' kcal a day. It is a homemade version. The diet in the study had about 1,100 kcal on the first day.</p><p class="hint"><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6816332/" target="_blank" rel="noreferrer">Read the study</a></p><p class="hint">App version '+esc(version)+'</p></section></div>';
}
// #journal/lunch opens the journal at one check-in, #journal/lunch/2 does so on Day 2. #notebook is the old name of Backup.
function route(){const [name,part,onDay]=location.hash.slice(1).split('/');return {name:name==='notebook'?'backup':['recipes','shopping','journal','backup'].includes(name)||name==='lookback'&&lookback.isOpen()?name:'today',part,onDay}}
function openRoute(){const {name,part,onDay}=route();if(name!=='journal')return;journal.openNow(part,onDay);
 // Forget the check-in once it is open. Otherwise a reload the next morning would open last night's again.
 if(part)history.replaceState(null,'','#journal')}
function render(){page=route().name;document.body.classList.toggle('onToday',page==='today'||page==='journal');document.body.classList.toggle('onLookback',page==='lookback');lookback.updateBar();document.body.classList.remove('evening');document.querySelectorAll('nav a').forEach(a=>{if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});root.innerHTML=({today,recipes:recipePage,shopping,journal:journal.screen,lookback:lookback.screen,backup})[page]();if(storageIssue)root.insertAdjacentHTML('afterbegin','<p class="storageError">This iPhone is not saving your entries. Go to Backup and download everything before you close the app.</p>')}
const modal=document.querySelector('#modal');
// showModal focuses the first field, which scrolls a long guide down to it. Focus the dialog itself and start at the top.
function openModal(html){modal.innerHTML=html;if(!dialog.open)dialog.showModal();dialog.tabIndex=-1;dialog.focus({preventScroll:true});dialog.scrollTop=0}
function recipeBatch(name,r,firstDay,lastDay){
 const count=plan.slice(firstDay-1,lastDay).flat().filter(x=>x===name).length;
 if(!count)return '';
 const water=r.method.join(' ').match(/\b(\d+) ml water\b/);
 return '<section class="recipeBatch"><h4>Prep day '+firstDay+' <span>· '+count+' portion'+(count===1?'':'s')+' for days '+firstDay+'–'+lastDay+'</span></h4><ul>'+r.ingredients.map(x=>'<li>'+displayIngredient({name:x.name,g:x.g*count})+'</li>').join('')+'</ul>'+(water?'<p class="hint">Start with '+(+water[1]*count)+' ml water. Divide into '+count+' portion'+(count===1?'':'s')+'.</p>':'<p class="hint">Portion into '+count+' serving'+(count===1?'':'s')+'.</p>')+'</section>';
}
function showRecipe(name){
 const r=recipes[name];if(!r)return;
 if(siblings(name).length>1){showBerryRecipe(name);return}
 const fresh=name==='Morning black coffee';
 const batches=fresh?'':recipeBatch(name,r,1,3)+recipeBatch(name,r,4,5);
 const one='<ul>'+r.ingredients.map(x=>'<li>'+displayIngredient(x)+'</li>').join('')+'</ul>';
 const method=r.method.map(x=>'<li>'+esc(batches?x.replace(/\b\d+ ml water\b/g,'the water listed for your batch'):x)+'</li>').join('');
 openModal('<div class="recipeBody"><span class="kicker">Recipe book</span><h2>'+esc(name)+'</h2><div class="stats"><span>1 portion ≈ '+round(r.kcal)+' kcal</span></div>'+(batches?'<p class="sub">The quantities below cover every planned portion, split across your two prep days.</p><h3>Make all planned portions</h3>'+batches+'<details class="singleServing"><summary>Amounts for one portion</summary>'+one+'</details>':'<h3>Ingredients for one portion</h3>'+one)+'<h3>Method</h3><ol>'+method+'</ol></div>')
}
// Dry jars keep all week, so they are filled once. Milk and berries are added to one jar at a time.
function showBerryRecipe(name){
 const names=siblings(name),r=recipes[name],jars=plan.flat().filter(n=>names.includes(n)).length,milk=r.ingredients.find(x=>x.name.includes('milk'));
 const dry=r.ingredients.slice(1).filter(x=>x!==milk),item=x=>'<li>'+displayIngredient(x)+'</li>',daysOf=n=>plan.map((row,i)=>row.includes(n)?i+1:0).filter(Boolean);
 const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1);
 openModal('<div class="recipeBody"><span class="kicker">Recipe book</span><h2>'+esc(r.file)+'</h2><div class="stats"><span>1 portion ≈ '+kcalRange(names)+' kcal</span></div>'
  +'<section class="recipeBatch"><h4>Once <span>· fill '+jars+' dry jars</span></h4><ul>'+dry.map(x=>item({name:x.name,g:x.g*jars})).join('')+'</ul><p class="hint">Per jar: '+dry.map(displayIngredient).join(' and ')+'.</p></section>'
  +'<section class="recipeBatch"><h4>Each day <span>· finish one jar</span></h4><ul>'+item(milk)+names.map(n=>'<li>'+displayIngredient(recipes[n].ingredients[0])+' on days '+list(daysOf(n))+'</li>').join('')+'</ul></section>'
  +'<h3>Method</h3><ol>'+r.method.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol></div>');
}
function batchLine(l){const m=l.match(/^([\d.]+) g (.+)$/),almonds=l.match(/^About (\d+) whole almonds$/);return almonds?displayIngredient({name:'Almonds',g:round(almonds[1]*28.35/23)}):m?displayIngredient({name:m[2],g:+m[1]}):esc(l)}
function openBatch(){
 const raw=files['Batch prep.md']||'';let i=0;
 const lines=raw.split('\n').map(l=>l.startsWith('# ')?'<h2>'+esc(l.slice(2))+'</h2>':l.startsWith('## ')?'<h3>'+esc(l.slice(3))+'</h3>':l.startsWith('### ')?'<h4>'+esc(l.slice(4))+'</h4>':/^- \[[ x]\] /.test(l)?'<label class="checkrow"><input data-prep="'+(i++)+'" type="checkbox" '+(l[3]==='x'?'checked':'')+'>'+esc(l.slice(6).replaceAll('[[','').replaceAll(']]',''))+'</label>':l.startsWith('- ')?'<div>'+batchLine(l.slice(2))+'</div>':l.startsWith('[Food')?'<a href="https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts" target="_blank" rel="noreferrer">Food storage guidance</a>':'<p>'+esc(l)+'</p>');
 openModal('<div class="recipeBody batch">'+lines.join('')+'</div>');
}
function showPortion(i){const name=plan[day-1][i],n=food(day).portions[i];openModal('<span class="kicker">Day '+day+' · '+slots[i]+'</span><h2>'+esc(name)+'</h2><form id="portionForm" data-slot="'+i+'"><label class="field">Servings eaten<input name="count" type="number" min="0" max="100" step="0.01" value="'+(n||1)+'" required></label><p class="hint">One serving is approximately '+round(recipes[name].kcal)+' kcal.</p><div class="actions"><button class="primary">Save portion</button>'+(n?'<button type="button" data-clearportion="'+i+'">Remove entry</button>':'')+'</div></form>')}
function extraEstimate(f){const name=f.elements.ingredient.value,amount=Number(f.elements.amount.value);const weight=name==='Almonds'?amount*28.35/23:amount;return round(weight*(pantry[name]?.kcal||0)/100)}
function updateExtra(f){const unit=f.elements.ingredient.value==='Almonds'?'whole almonds':'grams';f.querySelector('#amountUnit').textContent=unit;f.querySelector('output').textContent=extraEstimate(f)+' kcal'}
function showExtra(){openModal('<span class="kicker">Day '+day+' · Calorie tracker</span><h2>Extra ingredient</h2><form id="extraForm"><label class="field">Ingredient<select name="ingredient">'+Object.keys(pantry).sort().map(n=>'<option>'+esc(n)+'</option>').join('')+'</select></label><label class="field">Amount in <span id="amountUnit"></span><input name="amount" type="number" min="0.01" max="9999" step="any" required></label><p class="sub">Estimated energy · <output>0 kcal</output></p><button class="primary">Add to total</button></form>');updateExtra(document.querySelector('#extraForm'))}
function localDate(ts){const d=new Date(ts);return new Date(ts-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function saveSession(change){const raw=files['Session.md']||'',was=k=>eventText(raw,k),s={Start:was('Start'),Ended:was('Ended'),'Breakfast set out':was('Breakfast set out'),...change};saveFile('Session.md','# Session\n\nStart: '+s.Start+'\nEnded: '+s.Ended+'\n'+(s['Breakfast set out']?'Breakfast set out: '+s['Breakfast set out']+'\n':''))}
function timerForm(){const c=clockState();openModal('<span class="kicker">Five-day countdown</span><h2>Set your start time</h2><form id="timerForm"><label class="field">Start in your local time<input name="start" type="datetime-local" value="'+localDate(c.start||Date.now())+'" required></label><p class="hint">The countdown ends 120 hours after this time. Changing the timer keeps all your entries.</p><div class="actions"><button class="primary">Save start time</button>'+(c.status==='Time remaining'?btn('end','End cycle now'):'')+'</div></form>')}
// Notes the time of every meal or extra that this change added, altered or removed.
function stampLog(d,was,l){
 const list=log=>new Map([...log.portions.map((n,i)=>[slots[i],n]).filter(([,n])=>n>0),...log.extra.map(x=>['Extra: '+x.label,x.kcal])]),before=list(was),after=list(l);
 for(const what of new Set([...before.keys(),...after.keys()]))if(before.get(what)!==after.get(what))stampTime(d,what,after.has(what));
}
function setLog(d,l){const was=food(d);saveFile(dayPath(d,'Food'),foodMd(d,l));stampLog(d,was,l);render()}
function download(blob,name){if(window.fiveVault){window.fiveVault.download(blob,name).then(()=>notify('Saved to Exports in your vault.')).catch(()=>notify('Could not save the export.'));return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function exportMap(){const out={...files,'Shopping.md':shoppingMd(checkedSet()),[journalFile]:'# Seven-day journal\n\n'+journal.markdown(),'Times.json':lookback.exportTimes()};for(let d=1;d<=5;d++)out[dayPath(d,'Food')]=foodMd(d,food(d));out['Five Days.md']='# Five Days\n\n[[Plan]] · [[Batch prep]] · [[Prep and return]] · [[Pantry]] · [[Shopping]] · [[Session]] · [[Seven-Day-Fasting-Journal]]\n\n'+plan.map((_,i)=>'- [[Day '+(i+1)+' - Food]] · [[Seven-Day-Fasting-Journal#Day '+(i+1)+']]').join('\n')+'\n';return out}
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
function allowed(path){return ['Plan.md','Pantry.md','Shopping.md','Session.md','Five Days.md','Seven-Day-Fasting-Journal.md','Batch prep.md','Prep and return.md','Times.json'].includes(path)||/^Recipes\/[^/\\]+\.md$/.test(path)||/^Days\/Day [1-5] - (Food|Journal)\.md$/.test(path)}
async function importFiles(list){try{
 const selected=[...list].map(f=>[f.webkitRelativePath.split('/').slice(1).join('/'),f]).filter(([p])=>allowed(p));
 if(selected.length>300||selected.reduce((s,[,f])=>s+f.size,0)>4000000)throw Error('Choose just the Five Days folder.');
 const incoming=Object.fromEntries(await Promise.all(selected.map(async([p,f])=>[p,(await f.text()).replace(/\r\n/g,'\n')])));
 parseVault(incoming);if(!own(incoming,journalFile))incoming[journalFile]=seed[journalFile];const missing=Object.keys(defaults()).filter(k=>!own(incoming,k));if(missing.length)throw Error('That folder is not complete. Missing '+missing[0]);
 const entries=journal.hasEntriesIn(incoming[journalFile]);
 if(!confirm('Replace your meals, shopping list'+(entries?' and journal':'')+' with this download?'))return;
 if(entries){journal.restore(incoming[journalFile]);if(own(incoming,'Times.json'))lookback.restoreTimes(incoming['Times.json'])}delete incoming['Times.json'];
 incoming[journalFile]=seed[journalFile]; // the journal has its own storage
 const before=files;useVault(incoming);localSave();if(disk&&!diskConflict)for(const [p,c] of Object.entries(files))if(before[p]!==c)queueWrite(p,c);render();notify('Your download is back.')
 }catch(err){notify(err.message)}
}
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 if(t.classList.contains('dismiss')){dialog.close();return}
 const ds=t.dataset;
 if(ds.day){openDay(+ds.day);dialog.close();render();window.scrollTo(0,0);return}
 if(ds.pick!==undefined){picked=+ds.pick;resting=false;dialog.close();render();return}
 if(ds.eat!==undefined){const i=+ds.eat,l=food(day),eaten=!l.portions[i];l.portions[i]=eaten?1:0;picked=null;resting=eaten&&shownDay()===programDay()?{slot:i}:false;setLog(day,l);return}
 if(ds.rate){const v=+ds.value,n=shownDay(),now=(journalFeel(n)||{})[ds.rate];if(setJournalFeel(n,{[ds.rate]:now===v?null:v})===false)notify('Could not save your rating on this device.');render();return}
 if(ds.recipe){showRecipe(ds.recipe);return}
 if(ds.portion!==undefined){showPortion(+ds.portion);return}
 if(ds.clearportion!==undefined){const l=food(day);l.portions[+ds.clearportion]=0;dialog.close();setLog(day,l);return}
 if(ds.broth!==undefined){const l=food(day),i=l.extra.findIndex(x=>x.label===broth.label);if(i<0)l.extra.push({label:broth.label,kcal:brothKcal()});else l.extra.splice(i,1);setLog(day,l);showMore();return}
 if(ds.remove!==undefined){const l=food(day);l.extra.splice(+ds.remove,1);setLog(day,l);showMore();return}
 switch(ds.action){
 case 'more':showMore();break;
 case 'extra':showExtra();break;
 case 'batch':openBatch();break;
 case 'prep0':case 'prep6':case 'prep7':openPhase(Number(ds.action.slice(-1)));break;
 case 'timer':timerForm();break;
 case 'week':openWeek();break;
 case 'now':openDay(programDay());render();break;
 case 'shopping':location.hash='#shopping';break;
 case 'journal':location.hash='#journal/'+(ds.moment||'evening')+(followClock?'':'/'+view);break;
 case 'oats':saveSession({'Breakfast set out':eventText(files['Session.md']||'','Breakfast set out')?'':'yes'});render();break;
 case 'end':e.preventDefault();if(confirm('End the countdown now? Your entries stay.')){saveSession({Start:new Date(clockState().start).toISOString(),Ended:new Date().toISOString()});followClock=true;picked=null;dialog.close();render()}break;
 case 'export':if(window.fiveVault){window.fiveVault.backup().then(()=>notify('Saved to Exports in your vault.')).catch(()=>notify('Could not save the backup.'))}else download(zip(exportMap()),'Five-Days-Notebook.zip');break;
 }
});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.prep!==undefined){let i=0;const raw=files['Batch prep.md'].replace(/^- \[[ x]\] /gm,m=>i++===Number(t.dataset.prep)?(t.checked?'- [x] ':'- [ ] '):m);saveFile('Batch prep.md',raw);return}
 if(t.form?.id==='extraForm')updateExtra(t.form);
 if(t.dataset.shop){const checked=checkedSet();if(t.checked)checked.add(t.dataset.shop);else checked.delete(t.dataset.shop);saveFile('Shopping.md',shoppingMd(checked));render()}
 if(t.id==='shopday'){shoppingDay=+t.value;render()}if(t.id==='bought'){showBought=t.checked;render()}
 if(t.id==='type'){typeFilter=t.value;document.querySelector('#recipeGrid').innerHTML=recipeGrid()}
 if(t.id==='import'){importFiles(t.files);t.value=''}
});
document.addEventListener('input',e=>{const t=e.target;if(t.form?.id==='extraForm')updateExtra(t.form);if(t.id==='search'){filter=t.value;document.querySelector('#recipeGrid').innerHTML=recipeGrid()}});
document.addEventListener('submit',e=>{const f=e.target;if(!['timerForm','extraForm','portionForm'].includes(f.id))return;e.preventDefault();const data=new FormData(f);
 if(f.id==='timerForm'){const start=new Date(data.get('start'));if(!Number.isFinite(+start))return;saveSession({Start:start.toISOString(),Ended:''});day=clockState().d;followClock=true;picked=null}
 if(f.id==='portionForm'){const l=food(day);l.portions[+f.dataset.slot]=Number(data.get('count'));setLog(day,l)}
 if(f.id==='extraForm'){const name=data.get('ingredient'),amount=Number(data.get('amount'));if(!own(pantry,name)||!(amount>0))return;const l=food(day);l.extra.push({label:name+' · '+amount+(name==='Almonds'?' whole almonds':' g'),kcal:extraEstimate(f)});setLog(day,l)}
 dialog.close();render();
});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
window.addEventListener('hashchange',()=>{openRoute();render();window.scrollTo(0,0)});
window.addEventListener('storage',e=>{if(!disk&&e.key===storeKey&&e.newValue){try{useVault({...seed,...JSON.parse(e.newValue)});render()}catch{notify('Reload to see your latest changes.')}}});
// Coming back after a while usually means the next meal or a new day, so stop resting and return to today.
document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();return}if(Date.now()-hiddenAt>20*60000){openDay(programDay());if(page==='today')render()}});
let lastClock='';
function tick(){if(!plan.length)return;const c=clockState(),n=programDay(),key=[c.status,n,new Date().toDateString(),isLate(),n<0?clockLine(c):''].join();if(followClock&&c.d!==day&&page==='today'){day=c.d;resting=false;picked=null;render()}if(page==='today'&&lastClock!==key)render();else if(lastClock!==key)lookback.updateBar();lastClock=key;const clock=document.querySelector('.clock');if(clock)clock.textContent=clockLine(c)}
async function init(){try{
 let snapshot=window.fiveVault?{mode:"disk",files:window.fiveVault.notes}:null;if(!snapshot&&location.protocol!=='file:'){try{const res=await fetch('./_notes',{cache:'no-store',signal:AbortSignal.timeout(1500)});if(res.ok&&res.headers.get('content-type')?.includes('application/json'))snapshot=await res.json()}catch{}}
 // seed.js holds the same text as the vault folder, so opening the app needs no further downloads.
 const seedData=window.FIVE_DAYS_SEED;
 useVault({...seedData});const initial=defaults();seed={...initial,...seedData};useVault({...seed});seed['Shopping.md']=shoppingMd(new Set());
 if(snapshot?.mode==='disk'){disk=true;lastDisk={...snapshot.files};useVault({...seed,...snapshot.files});for(const [p,c] of Object.entries(seed))if(!own(lastDisk,p))queueWrite(p,c)}
 else{let diff={};try{diff=JSON.parse(localStorage.getItem(storeKey)||'{}')}catch{storageIssue=true}
  // A saved checklist from an earlier menu would hide the new cooking amounts. Imported downloads keep theirs.
  const batch=diff['Batch prep.md'];if(batch&&!diff['Plan.md']&&batch.replace(/^- \[x\] /gm,'- [ ] ')!==seed['Batch prep.md'])delete diff['Batch prep.md'];
  useVault({...seed,...diff})}
 day=clockState().d;openRoute();render();tick();setInterval(tick,1000)
 }catch(err){root.innerHTML='<h1>The app could not open</h1><p>'+esc(err.message)+'</p>'}}
init();
// Keeps the app available without a connection. See sw.js. The ?v= of this file goes along, so every release refreshes the saved copy.
if(location.protocol==='https:'||location.hostname==='127.0.0.1')navigator.serviceWorker?.register('sw.js?v='+version).catch(()=>{});
// Fetched early so the circle doesn't appear late when the screen turns dark.
new Image().src='today/ring-light.webp';
// A Home Screen app that is opened again usually wakes up as it was, so a new release would never arrive.
// So when it opens or comes back, it asks the server for the current version and reloads once if that differs.
async function checkForUpdate(){
 if(version==='local'||document.hidden||dialog.open||document.activeElement?.matches('input,textarea,select'))return;
 try{
  const page=await (await fetch('./',{cache:'no-store'})).text(),live=page.match(/app\.js\?v=([\w-]+)/)?.[1];
  if(!live||live===version||document.hidden||dialog.open||document.activeElement?.matches('input,textarea,select'))return;
  // Not again within ten minutes, so a slow connection that keeps serving the old page can't cause a loop.
  const [tried,at]=(sessionStorage.getItem('update')||'').split(' ');if(tried===live&&Date.now()-at<600000)return;
  sessionStorage.setItem('update',live+' '+Date.now());location.reload();
 }catch{}
}
let awaySince=0;
document.addEventListener('visibilitychange',()=>{if(document.hidden)awaySince=Date.now();else if(Date.now()-awaySince>30000)checkForUpdate()});
if((sessionStorage.getItem('update')||'').split(' ')[0]===version){sessionStorage.removeItem('update');notify('The app is up to date now.')}
checkForUpdate();
