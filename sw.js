'use strict';
// Keeps a copy of the app on the phone, so it opens without a connection.
// Network first: a published update always wins. The copy is used only when the network fails or takes longer than 3 seconds.
const store='2027-reset-files';
// Saves the new version of a file and removes the older ones, which differ only in ?v=.
const keep=async(request,response)=>{
 if(!response.ok)return response;
 const copy=response.clone(),cache=await caches.open(store),url=new URL(request.url||request,location.href);
 await cache.put(request,copy);
 for(const old of await cache.keys(url.href,{ignoreSearch:true}))if(old.url!==url.href)await cache.delete(old);
 return response;
};
self.addEventListener('install',event=>event.waitUntil((async()=>{
 // Read index.html for the current file names, so this list can never go out of date.
 const html=await (await fetch('./',{cache:'no-cache'})).text(),files=[...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m=>m[1]);
 // Every picture or font that the scripts and styles name in full is found here. The painted dishes are built from a name, so they are listed.
 const named=(await Promise.all(files.filter(f=>/\.(js|css)\b/.test(f)).map(async f=>(await (await fetch(f)).text()).match(/today\/[\w.-]+\.\w+/g)||[]))).flat();
 const dishes=['almond-date-plate.webp','almonds-cocoa-date.webp','banana-oats.webp','blueberry-oats.webp','carrot-soup.webp','coffee.webp','golden-milk.webp','raspberry-oats.webp','rice-bowl.webp','tomato-soup.webp','zucchini-soup.webp'].map(f=>'today/'+f),cache=await caches.open(store);
 await cache.addAll([...new Set(['./',...files])]);
 // One missing picture must not stop the app from working offline.
 await Promise.allSettled([...new Set(['reset-mark.webp',...named,...dishes])].map(f=>cache.add(f)));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==location.origin||url.pathname.endsWith('/_notes'))return;
 const key=request.mode==='navigate'?'./':request;
 // no-cache: ask the server whether the page changed, so an update shows at once and not after ten minutes.
 const network=(request.mode==='navigate'?fetch(url.href,{cache:'no-cache'}):fetch(request)).then(response=>keep(key,response));
 event.waitUntil(network.catch(()=>{}));
 const saved=()=>caches.match(key).then(hit=>hit||caches.match(key,{ignoreSearch:true}));
 event.respondWith((async()=>{
  const slow=new Promise(done=>setTimeout(done,3000)).then(saved);
  const first=await Promise.race([network.catch(()=>null),slow]);
  return first||await saved()||network;
 })());
});
