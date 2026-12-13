'use strict';
const CACHE='epss-hospitales-dripssha-20261213-r4';
const VIEWER_MANIFEST='assets/pdfjs/asset-manifest.json';
const CORE=['mobile.css','theme.css','theme.css?v=20261213-r4','theme.js','local-documents.js','local-documents.js?v=20261213-r4','ficha-tools.css','ficha-tools.css?v=20261213-r4','search-enhancements.css','ficha-tools.js','ficha-tools.js?v=20261213-r4','./','index.html','styles.css','full-reader.js','document-viewer.js','document-viewer.css','app-v2.js','manifest.webmanifest','assets/icon.svg','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png','assets/social-preview.png','assets/catalogo.json?v=20261213-r4','assets/config.json','styles.css?v=20261213-r4','app-v2.js?v=20261213-r4',VIEWER_MANIFEST];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(file=>new Request(new URL(file,self.location.href),{cache:'reload'})))).then(()=>self.skipWaiting()));});
// Una actualización de la interfaz no debe borrar los documentos que siguen vigentes.
async function transfer(old,current) {
 const previous=await old.match('assets/catalogo.json',{ignoreSearch:true});
 const next=await current.match('assets/catalogo.json?v=20261213-r4');
 if(!previous||!next)return;
 const known=new Map((await previous.json()).documents.map(d=>[d.file,d.sha256]));
 for(const d of (await next.json()).documents) {
  if(!d.sha256||known.get(d.file)!==d.sha256)continue;
  const file=await old.match(d.file);
  if(!file?.ok)continue;
  const bytes=await file.clone().arrayBuffer();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest===d.sha256)await current.put(d.file,file);
 }
 const manifest=await old.match(VIEWER_MANIFEST);
 if(!manifest)return;
 const viewer=await (await current.match(VIEWER_MANIFEST)).json();
 if((await manifest.json()).version!==viewer.version)return;
 for(const f of viewer.files){
   const cached=await old.match(f);
   if(cached?.ok)await current.put(f,cached);
 }
}
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const current=await caches.open(CACHE);
 for(const k of await caches.keys()){
  if(!k.startsWith('epss-hospitales-dripssha-')||k===CACHE)continue;
  try{await transfer(await caches.open(k),current)}catch{/* La app puede abrirse aunque falte espacio para una copia. */}
  await caches.delete(k);
 }
 await self.clients.claim();
})()));

self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
 if(url.pathname.endsWith('.pdf')){event.respondWith(caches.match(event.request,{ignoreSearch:true}).then(cached=>cached||fetch(event.request)));return;}
 const viewerAsset=/\/assets\/pdfjs\/[^/]+$/.test(url.pathname);
 event.respondWith(fetch(event.request,{cache:'no-cache'}).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy));}return response;}).catch(()=>caches.match(event.request,{ignoreSearch:viewerAsset}).then(cached=>cached||(event.request.mode==='navigate'?caches.match('index.html'):Response.error()))));
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='CACHE_DOCUMENTS')return;
 event.waitUntil((async()=>{
  const port=event.ports[0],cache=await caches.open(CACHE);
  const files=[...new Set(event.data.files||[])].filter(file=>/^assets\/[a-zA-Z0-9/_-]+\.pdf$/.test(file));
  try{
   port?.postMessage({stage:'viewer'});
   const manifestResponse=await cache.match(VIEWER_MANIFEST)||await fetch(VIEWER_MANIFEST);
   if(!manifestResponse.ok)throw Error('Falta el visor PDF.');
   const manifest=await manifestResponse.json();
   const viewerFiles=[...new Set(manifest.files||[])].filter(file=>/^assets\/pdfjs\/[a-zA-Z0-9_.-]+$/.test(file));
   if(!viewerFiles.includes('assets/pdfjs/pdf.mjs')||!viewerFiles.includes('assets/pdfjs/pdf.worker.mjs'))throw Error('Visor PDF incompleto.');
   for(const file of viewerFiles)await cache.add(file);
   let count=0;
   const catalog=await cache.match('assets/catalogo.json?v=20261213-r4');
   const hashes=new Map(catalog?(await catalog.json()).documents.map(d=>[d.file,d.sha256]):[]);
   for(const file of files){
    const expected=hashes.get(file);
    if(expected){
     const previous=await cache.match(file);
     if(previous?.headers.get('X-Verified-SHA256')!==expected){
      const result=await fetch(file,{cache:'no-cache'});
      if(!result.ok)throw Error('No se pudo guardar el documento.');
      const bytes=await result.arrayBuffer();
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      if(digest!==expected)throw Error('La copia recibida no corresponde a la edición actual.');
      await cache.put(file,new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Length':String(bytes.byteLength),'X-Saved-At':String(Date.now()),'X-Verified-SHA256':digest}}));
     }
    }else await cache.add(file);
    count++;port?.postMessage({progress:count,total:files.length});
   }
   port?.postMessage({ok:true,count});
  }
  catch{port?.postMessage({ok:false,error:'No se guardaron todos los documentos. Compruebe la conexión y el espacio del dispositivo.'});}
 })());
});
