const prefix='tambola-master-'+self.registration.scope+'-';
const cacheName=prefix+'v6';
const files=['./index.html','./style.css','./script.js','./manifest.json','./assets/menu.jpg','./assets/icons/icon-192.png','./assets/icons/icon-512.png'];
for(const voice of ['af_heart','bf_emma','am_michael','bm_george']){
  for(let i=1;i<=90;i++) files.push('./assets/audio/'+voice+'/'+i+'.mp3');
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  for(let i=0;i<files.length;i+=16) await cache.addAll(files.slice(i,i+16));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim())
));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||!url.href.startsWith(self.registration.scope)) return;
  const key=url.pathname===new URL(self.registration.scope).pathname?'./index.html':event.request;
  event.respondWith(caches.open(cacheName).then(cache=>cache.match(key,{ignoreSearch:true})).then(r=>r||fetch(event.request)));
});
