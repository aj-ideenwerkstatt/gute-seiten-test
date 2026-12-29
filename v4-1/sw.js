'use strict';
const CACHE='gute-seiten-v41-'+new URL(self.registration.scope).pathname.replace(/[^a-zA-Z0-9]/g,'-')+'-1';
const ASSETS=['./','./index.html','./app.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./datenschutz.html','./impressum.html','../data/news.json'];
const resolved=new Set(ASSETS.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!resolved.has(event.request.url))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{const response=await fetch(event.request);if(response.ok)await cache.put(event.request,response.clone());return response}
    catch(e){const old=await cache.match(event.request);if(old)return old;return new Response('Keine Verbindung',{status:503})}
  })());
});
