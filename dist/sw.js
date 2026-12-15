'use strict';
const CACHE='epss-hospitales-dripssha-20261214-r3';
const VIEWER_MANIFEST='assets/pdfjs/asset-manifest.json';
const CORE=['mobile.css','mobile.css?v=20261214-r3','theme.css','theme.css?v=20261214-r3','theme.js','theme.js?v=20261214-r3','local-documents.js','local-documents.js?v=20261214-r3','ficha-tools.css','ficha-tools.css?v=20261214-r3','search-enhancements.css','search-enhancements.css?v=20261214-r3','ficha-tools.js','ficha-tools.js?v=20261214-r3','./','index.html','styles.css','full-reader.js','full-reader.js?v=20261214-r3','document-viewer.js','document-viewer.js?v=20261214-r3','document-viewer.css','document-viewer.css?v=20261214-r3','app-v2.js','manifest.webmanifest','assets/icon.svg','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png','assets/social-preview.png','assets/catalogo.json?v=20261214-r3','assets/config.json','styles.css?v=20261214-r3','app-v2.js?v=20261214-r3',VIEWER_MANIFEST];
const BASE=new URL('./',self.location.href);
const shell=new Set(CORE.map(name=>new URL(name,BASE).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 // Descargar un conjunto íntegro, incluidos los recursos sin parámetro de versión.
 const cache=await caches.open(CACHE);
 const initial='inicio:'+CACHE;
 const staged=(await caches.keys()).includes(initial);
 try{
  // Solo se reutilizan respuestas recién obtenidas por la primera página
  // de esta edición y cuya URL, versión y origen coinciden exactamente.
  const pending=[];
  for(const file of CORE){
   const request=new Request(new URL(file,BASE),{cache:'reload'});
   if(staged&&/^assets\/(catalogo|mr)\.json\?v=/.test(file)){
    const copy=await caches.match(request,{cacheName:initial});
    if(copy?.status===200&&!copy.redirected&&copy.url===request.url){
     await cache.put(request,copy);
     continue;
    }
   }
   pending.push(request);
  }
  await cache.addAll(pending);
  // Un portal de acceso puede devolver HTML con HTTP 200 al pedir código o estilos.
  for(const name of CORE.filter(f=>/\.(?:js|css|json)(?:\?|$)/.test(f))){
   const file=await cache.match(name);
   if(file&&(file.redirected||/text\/html/i.test(file.headers?.get('Content-Type')||'')))throw Error('Recurso no disponible.');
  }
  const home=await cache.match('./');
  if(home&&!(await home.text()).includes('app-v2.js?v=20261214-r3'))throw Error('La portada pertenece a otra entrega.');
  const catalog=await cache.match('assets/catalogo.json?v=20261214-r3');
  if(catalog&&!(await catalog.json()).documents?.length)throw Error('Catálogo incompleto.');
  const code=await cache.match('app-v2.js?v=20261214-r3');
  if(code&&!(await code.text()).includes('assets/catalogo.json?v=20261214-r3'))throw Error('Catálogo y aplicación de distintas entregas.');
 }catch(error){await caches.delete(CACHE);throw error;}
 finally{if(staged)await caches.delete(initial).catch(()=>{});}
 await self.skipWaiting();
})()));
// Una actualización de la interfaz no debe borrar los documentos que siguen vigentes.
async function transfer(old,current) {
 const previous=await old.match('assets/catalogo.json',{ignoreSearch:true});
 const next=await current.match('assets/catalogo.json?v=20261214-r3');
 if(!previous||!next)return;
 const known=new Map((await previous.json()).documents.map(d=>[d.file,d.sha256]));
 for(const d of (await next.json()).documents) {
  if(!d.sha256||known.get(d.file)!==d.sha256)continue;
  const file=await old.match(d.file);
  if(!file?.ok)continue;
  const bytes=await file.arrayBuffer();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==d.sha256)continue;
  // Las copias anteriores pueden carecer de marcador de verificación o de tamaño.
  const headers=new Headers({'Content-Type':'application/pdf','Content-Length':String(bytes.byteLength),'X-Verified-SHA256':digest});
  const savedAt=file.headers.get('X-Saved-At');
  if(savedAt)headers.set('X-Saved-At',savedAt);
  await current.put(d.file,new Response(bytes,{headers}));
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
// El plazo se aplica al silencio de la red, no a la colección completa.
// Los archivos de esta edición se validan antes de incorporarlos a la caché.
const NETWORK_IDLE_MS=90000;
async function download(file,notify){
 const controller=new AbortController();
 let timer,reported=0;
 const reset=()=>{
  clearTimeout(timer);
  timer=setTimeout(()=>controller.abort(),NETWORK_IDLE_MS);
 };
 try{
  reset();
  const result=await fetch(file,{cache:'no-cache',signal:controller.signal});
  if(result.status!==200||result.redirected||/text\/html/i.test(result.headers.get('Content-Type')||'')){
   controller.abort();
   throw Error(result.status===404?'No se encontró el archivo en el servidor.':
     result.status===403?'El servidor no permite obtener el archivo.':
     'El servidor no entregó el archivo solicitado.');
  }
  const reader=result.body?.getReader();
  if(!reader)return result;
  const parts=[];
  let received=0;
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(!value.byteLength)continue;
   reset();parts.push(value);received+=value.byteLength;
   if(Date.now()-reported>=1500){reported=Date.now();notify(received);}
  }
  if(!received)throw Error('Archivo vacío.');
  // El cuerpo ya se decodificó. No conservar el encabezado de compresión.
  const headers=new Headers(result.headers);
  headers.delete('Content-Encoding');headers.set('Content-Length',String(received));
  return new Response(new Blob(parts),{headers});
 }finally{clearTimeout(timer);}
}

// La misma instalación puede estar abierta en más de una pestaña.
let savingDocuments=false;
self.addEventListener('message',event=>{
 if(event.data?.type!=='CACHE_DOCUMENTS')return;
 const port=event.ports[0];
 const send=data=>{try{port?.postMessage(data);}catch{/* Se cerró la pestaña que inició el guardado. */}};
 if(savingDocuments){send({ok:false,error:'Ya hay un guardado en curso. Espere a que termine antes de reintentar.'});return;}
 if(event.data.edition&&event.data.edition!==CACHE){send({ok:false,error:'La aplicación se actualizó. Vuelva a abrirla antes de guardar.'});return;}
 savingDocuments=true;
 event.waitUntil((async()=>{
  try{
   const files=[...new Set(event.data.files||[])];
   if(!files.length||files.some(file=>!/^assets\/[a-zA-Z0-9/_-]+\.pdf$/.test(file)))throw Error('Lista de documentos no válida.');
   const cache=await caches.open(CACHE);
   const catalog=await cache.match('assets/catalogo.json?v=20261214-r3');
   if(!catalog&&event.data.edition)throw Error('Catálogo no disponible.');
   const hashes=new Map(catalog?(await catalog.json()).documents.map(d=>[d.file,d.sha256]):[]);
   if(catalog&&files.some(file=>!hashes.get(file)))throw Error('Documento no incluido en el catálogo.');
   const activity=(part,index,total,bytes)=>{
    if(event.data.edition)send({stage:'transfer',part,index,total,bytes});
   };
   send({stage:'viewer'});
   const manifestResponse=await cache.match(VIEWER_MANIFEST);
   if(!manifestResponse?.ok)throw Error('Falta el visor PDF.');
   const manifest=await manifestResponse.json();
   const viewerFiles=[...new Set(manifest.files||[])].filter(file=>/^assets\/pdfjs\/[a-zA-Z0-9_.-]+$/.test(file));
   if(!viewerFiles.includes('assets/pdfjs/pdf.mjs')||!viewerFiles.includes('assets/pdfjs/pdf.worker.mjs'))throw Error('Visor PDF incompleto.');
   for(const [index,file] of viewerFiles.entries()){
    if((await cache.match(file))?.status===200)continue;
    const update=bytes=>activity('viewer',index+1,viewerFiles.length,bytes);
    update(0);
    if(typeof AbortController==='undefined'){
     await cache.add(file);
     const saved=await cache.match(file);
     if(saved&&(saved.redirected||/text\/html/i.test(saved.headers?.get('Content-Type')||''))){
      await cache.delete(file);throw Error('No se pudo guardar el visor.');
     }
    }else await cache.put(file,await download(file,update));
   }
   let count=0;
   for(const file of files){
    const expected=hashes.get(file);
    if(expected){
     const previous=await cache.match(file);
     if(previous?.headers.get('X-Verified-SHA256')!==expected){
      const update=bytes=>activity('document',count+1,files.length,bytes);
      update(0);
      const result=await download(file,update);
      const bytes=await result.arrayBuffer();
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      if(digest!==expected)throw Error('La copia recibida no corresponde a la edición actual.');
      await cache.put(file,new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Length':String(bytes.byteLength),'X-Saved-At':String(Date.now()),'X-Verified-SHA256':digest}}));
     }
    }else await cache.add(file);
    count++;send({progress:count,total:files.length});
   }
   send({ok:true,count});
  }catch(error){
   const reason=error.name==='QuotaExceededError'?'Falta espacio en el dispositivo.':
     error.name==='AbortError'?'La descarga dejó de recibir datos.':
     error.name==='SecurityError'?'El navegador no permite guardar documentos en este sitio.':
     error.name==='TypeError'?'No se pudo completar la transferencia. Compruebe la conexión.':
     error instanceof Error&&error.name==='Error'&&error.message?error.message:'No se completó el guardado.';
   send({ok:false,error:reason+' Vuelva a pulsar Guardar para continuar con los archivos que falten.'});
  }finally{savingDocuments=false;}
 })());
});
