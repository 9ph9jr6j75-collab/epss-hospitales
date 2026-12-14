'use strict';
const CACHE='epss-hospitales-dripssha-20261213-r6';
const VIEWER_MANIFEST='assets/pdfjs/asset-manifest.json';
const CORE=['mobile.css','theme.css','theme.css?v=20261213-r6','theme.js','local-documents.js','local-documents.js?v=20261213-r6','ficha-tools.css','ficha-tools.css?v=20261213-r6','search-enhancements.css','ficha-tools.js','ficha-tools.js?v=20261213-r6','./','index.html','styles.css','full-reader.js','document-viewer.js','document-viewer.css','app-v2.js','manifest.webmanifest','assets/icon.svg','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png','assets/social-preview.png','assets/catalogo.json?v=20261213-r6','assets/config.json','styles.css?v=20261213-r6','app-v2.js?v=20261213-r6',VIEWER_MANIFEST];
const BASE=new URL('./',self.location.href);
const shell=new Set(CORE.map(name=>new URL(name,BASE).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 // Descargar un conjunto íntegro, incluidos los recursos sin parámetro de versión.
 const cache=await caches.open(CACHE);
 try{
  await cache.addAll(CORE.map(file=>new Request(new URL(file,BASE),{cache:'reload'})));
  // Un portal de acceso puede devolver HTML con HTTP 200 al pedir código o estilos.
  for(const name of CORE.filter(f=>/\.(?:js|css|json)(?:\?|$)/.test(f))){
   const file=await cache.match(name);
   if(file&&(file.redirected||/text\/html/i.test(file.headers?.get('Content-Type')||'')))throw Error('Recurso no disponible.');
  }
  const home=await cache.match('./');
  if(home&&!(await home.text()).includes('app-v2.js?v=20261213-r6'))throw Error('La portada pertenece a otra entrega.');
  const catalog=await cache.match('assets/catalogo.json?v=20261213-r6');
  if(catalog&&!(await catalog.json()).documents?.length)throw Error('Catálogo incompleto.');
  const code=await cache.match('app-v2.js?v=20261213-r6');
  if(code&&!(await code.text()).includes('assets/catalogo.json?v=20261213-r6'))throw Error('Catálogo y aplicación de distintas entregas.');
 }catch(error){await caches.delete(CACHE);throw error;}
 await self.skipWaiting();
})()));
// Una actualización de la interfaz no debe borrar los documentos que siguen vigentes.
async function transfer(old,current) {
 const previous=await old.match('assets/catalogo.json',{ignoreSearch:true});
 const next=await current.match('assets/catalogo.json?v=20261213-r6');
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
  try{await transfer(await caches.open(k),current);await caches.delete(k);}catch{/* Otra activación puede reintentar la copia sin perder la anterior. */}
 }
 await self.clients.claim();
})()));

self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||!url.href.startsWith(BASE.href))return;
 // Mantener juntos la portada, los estilos, el código y el catálogo. Una respuesta de
 // error o de un portal de acceso no debe reemplazar la aplicación ya verificada.
 const home=request.mode==='navigate'&&(url.pathname===BASE.pathname||url.pathname===BASE.pathname+'index.html');
 if(home||shell.has(url.href)||url.pathname.endsWith('.pdf')){
  event.respondWith(caches.match(home?BASE.href:request,{cacheName:CACHE,ignoreSearch:url.pathname.endsWith('.pdf')})
   .catch(()=>null).then(saved=>saved||fetch(request,{cache:'no-cache'})));
  return;
 }
 const viewerAsset=/\/assets\/pdfjs\/[^/]+$/.test(url.pathname);
 event.respondWith((async()=>{
  // Al guardar el visor se conserva su versión exacta. Una red lenta
  // no debe bloquear la apertura del PDF que ya está en el dispositivo.
  if(viewerAsset){
   try{
    const cache=await caches.open(CACHE);
    const stored=await cache.match(request,{ignoreSearch:true});
    if(stored?.status===200)return stored;
   }catch{}
  }
  try{
   const response=await fetch(request,{cache:'no-cache'});
   if(response.ok&&!response.redirected&&!(viewerAsset&&/text\/html/.test(response.headers.get('Content-Type')||'')))return response;
  }catch{}
  const cached=await caches.match(request,{cacheName:CACHE,ignoreSearch:viewerAsset});
  if(cached)return cached;
  if(request.mode==='navigate')return await caches.match(BASE.href,{cacheName:CACHE})||Response.error();
  return Response.error();
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='CACHE_DOCUMENTS')return;
 event.waitUntil((async()=>{
  const port=event.ports[0];
  const files=[...new Set(event.data.files||[])].filter(file=>/^assets\/[a-zA-Z0-9/_-]+\.pdf$/.test(file));
  try{
   const cache=await caches.open(CACHE);
   port?.postMessage({stage:'viewer'});
   const manifestResponse=await cache.match(VIEWER_MANIFEST)||await fetch(VIEWER_MANIFEST);
   if(!manifestResponse.ok)throw Error('Falta el visor PDF.');
   const manifest=await manifestResponse.json();
   const viewerFiles=[...new Set(manifest.files||[])].filter(file=>/^assets\/pdfjs\/[a-zA-Z0-9_.-]+$/.test(file));
   if(!viewerFiles.includes('assets/pdfjs/pdf.mjs')||!viewerFiles.includes('assets/pdfjs/pdf.worker.mjs'))throw Error('Visor PDF incompleto.');
   // Al reanudar una descarga, las bibliotecas completas no necesitan otra transferencia.
   for(const file of viewerFiles){
    if((await cache.match(file))?.status===200)continue;
    await cache.add(file);
    const saved=await cache.match(file);
    if(saved&&(saved.redirected||/text\/html/i.test(saved.headers?.get('Content-Type')||''))){
      await cache.delete(file);throw Error('No se pudo guardar el visor.');
    }
   }
   let count=0;
   const catalog=await cache.match('assets/catalogo.json?v=20261213-r6');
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
    }else if(catalog)throw Error('Documento no incluido en el catálogo.');
    else await cache.add(file);
    count++;port?.postMessage({progress:count,total:files.length});
   }
   port?.postMessage({ok:true,count});
  }
  catch{port?.postMessage({ok:false,error:'No se guardaron todos los documentos. Compruebe la conexión y el espacio del dispositivo.'});}
 })());
});
