/* Catálogo y documentos descargados en este navegador. No usa búsquedas ni datos personales. */
(() => {
 'use strict';
 const btn=document.getElementById('offline-btn'),status=document.getElementById('offline-status');
 if(!btn||!status)return;
 const report=document.createElement('p');
 report.className='local-report';report.hidden=true;report.setAttribute('role','status');
 btn.before(report);
 const banner=document.createElement('div');
 banner.className='network-hint';banner.hidden=true;banner.setAttribute('role','status');
 document.querySelector('main')?.prepend(banner);
 const key='epss-hospitales-dripssha-20261213-r6';
 const here=new URL('./',document.baseURI);
 const stamp=date=>new Intl.DateTimeFormat('es-CR',{dateStyle:'short',timeStyle:'short',hour12:false,timeZone:'America/Costa_Rica'}).format(date);
 const detail=document.getElementById('detail-body');
 let checkId=0,manifest,files,available,updating=false,saving=false;
 const fileFor=a=>new URL(a.href).pathname.slice(here.pathname.length);
 // La estrella conserva el acceso a la ficha. Los archivos se guardan solo a petición.
 function detailState(){
   const box=detail?.querySelector('.ft-refs .ft-content');
   const original=detail?.querySelector('.detail-actions a[data-pdf]');
   if(!box||!original||!available)return;
   const list=[...new Set([original,...box.querySelectorAll('a[href*=".pdf"]')].map(fileFor))].filter(f=>files.includes(f));
   if(!list.length)return;
   let msg=box.querySelector('[data-pdf-state]');
   if(!msg){
     msg=document.createElement('p');msg.dataset.pdfState='';msg.className='ft-muted no-print';msg.setAttribute('role','status');
     const save=document.createElement('button');
     save.type='button';save.dataset.savePdf='';
     save.textContent=list.length===1?'Guardar PDF para uso sin conexión':'Guardar estos PDF para uso sin conexión';
     save.addEventListener('click',()=>saveSelection(list,msg));
     const actions=document.createElement('div');
     actions.className='ft-actions no-print';actions.append(save);box.append(msg,actions);
   }
   const save=box.querySelector('[data-save-pdf]');
   const all=available.ready&&list.every(f=>available.saved.has(f));
   save.parentElement.hidden=all||!navigator.onLine||updating;
   save.disabled=saving||btn.disabled;
   const originalReady=available.ready&&available.saved.has(fileFor(original));
   if(!saving)msg.textContent=all?(list.length>1?'Todos los PDF de esta ficha están disponibles sin conexión.':'PDF disponible sin conexión.'):
     (originalReady?'PDF original guardado. Otras fuentes requieren conexión.':'El PDF original requiere conexión.');
   let note=detail.querySelector('[data-original-state]');
   if(!navigator.onLine){
     if(!note){
       note=document.createElement('p');note.dataset.originalState='';note.className='small-text no-print';
       original.closest('.detail-actions').after(note);
     }
     note.textContent=originalReady?'Sin conexión. Puede abrir el PDF guardado.':'Sin conexión. Puede leer la ficha, pero el PDF original requiere internet.';
   }else note?.remove();
 }
 async function saveSelection(list,msg){
   if(saving||updating||btn.disabled||!navigator.onLine||!navigator.serviceWorker?.controller)return;
   saving=true;detailState();msg.textContent='Preparando el visor y los documentos…';
   const channel=new MessageChannel();
   let timer;
   try{
     await new Promise((resolve,reject)=>{
       timer=setTimeout(()=>reject(Error('No se completó la descarga. Intente de nuevo.')),180000);
       channel.port1.onmessage=({data})=>{
         if(data.stage)return;
         if(data.progress){msg.textContent='Guardando PDF '+data.progress+' de '+data.total+'…';return;}
         data.ok?resolve():reject(Error(data.error));
       };
       navigator.serviceWorker.controller.postMessage({type:'CACHE_DOCUMENTS',files:list},[channel.port2]);
     });
     saving=false;await check();
   }catch(error){
     saving=false;await check();msg.textContent=error.message;
   }finally{clearTimeout(timer);channel.port1.close();}
 }
 async function check(){
   const token=++checkId;
   banner.hidden=navigator.onLine;
   if(!navigator.onLine)banner.textContent='Sin conexión. Consulte las fichas y los PDF guardados en este dispositivo.';
   if(!('caches' in window)||!('serviceWorker' in navigator))return;
   try{
     if(!await caches.has(key)||!navigator.serviceWorker.controller)return;
     const cache=await caches.open(key);
     const cachedNames=new Set((await cache.keys()).map(r=>r.url));
     const downloaded=name=>cachedNames.has(new URL(name,here).href);
     manifest??=await (await cache.match('assets/pdfjs/asset-manifest.json')).json();
     const ready=manifest.files.every(downloaded);
     if(!files){
       const catalog=await (await cache.match('assets/catalogo.json?v=20261213-r6')).json();
       files=[...new Set(catalog.documents.map(d=>d.file))];
     }
     const saved=files.filter(downloaded);
     if(token!==checkId)return;
     available={ready,saved:new Set(saved)};detailState();
     const text=saved.length+' de '+files.length+' PDF guardados. '+(ready?'Visor disponible sin conexión.':'Para usar el visor sin conexión, complete la descarga.');
     report.hidden=false;
     report.textContent=text;
     if(!navigator.onLine){
       banner.textContent='Sin conexión. '+text+' ';
       const link=document.createElement('a');link.href='#fuentes';link.textContent='Ver disponibilidad';
       link.addEventListener('click',()=>setTimeout(()=>report.scrollIntoView({block:'center'}),100));
       banner.append(link);
     }
     // No abrir decenas de archivos en cada navegación solo para calcular la fecha.
     if(location.hash==='#fuentes'||!document.getElementById('view-fuentes')?.classList.contains('hidden')){
       const dates=(await Promise.all(saved.map(async file=>Number((await cache.match(file))?.headers.get('X-Saved-At')||0)))).filter(Boolean);
       if(token===checkId&&dates.length)report.textContent+=' Última descarga el '+stamp(Math.max(...dates))+'.';
     }
   }catch{if(token===checkId){report.hidden=false;report.textContent='No se pudo verificar el contenido guardado en este navegador.';}}
 }
 for(const e of ['online','offline','pageshow','hashchange'])window.addEventListener(e,check);
 window.addEventListener('online',()=>navigator.serviceWorker?.getRegistration().then(reg=>reg?.update()).catch(()=>{}));
 navigator.serviceWorker?.addEventListener('controllerchange',async()=>{
   await check();
   if(!('caches' in window)||!navigator.serviceWorker?.controller)return;
   try{
     if(await caches.has(key))return;
     updating=true;detailState();
     const notice=document.createElement('div');notice.className='network-hint';notice.setAttribute('role','status');
     notice.textContent='Hay una versión nueva. ';
     const reload=document.createElement('button');reload.className='text-link';reload.type='button';
     reload.textContent='Actualizar ahora';reload.onclick=()=>location.reload();notice.append(reload);
     banner.after(notice);
   }catch{}
 });
 const sources=document.getElementById('view-fuentes');
 if(sources)new MutationObserver(()=>{if(!sources.classList.contains('hidden'))check();})
   .observe(sources,{attributes:true,attributeFilter:['class']});
 if(detail)new MutationObserver(records=>{
   if(records.some(r=>[...r.addedNodes].some(n=>n.matches?.('.detail-actions,.ft-refs'))))detailState();
 }).observe(detail,{childList:true});
 new MutationObserver(()=>{if(!btn.disabled)check();else detailState();}).observe(btn,{attributes:true,attributeFilter:['disabled']});
 btn.addEventListener('click',e=>{
   if(updating||saving||!navigator.onLine||!navigator.serviceWorker?.controller||!('caches' in window)){
     e.preventDefault();e.stopImmediatePropagation();
     status.textContent=updating?'Abra la versión nueva antes de descargar.':saving?'Espere a que se guarden los documentos de la ficha.':navigator.onLine?'El guardado aún no está listo. Verifique que el navegador permita el almacenamiento y vuelva a abrir la aplicación en línea.':'Vuelva a conectarse para guardar los documentos que falten.';
   }
 },true);
 check();
})();
