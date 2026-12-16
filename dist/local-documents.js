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
 const key='epss-hospitales-dripssha-20261215-r7';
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
   save.parentElement.hidden=all||updating;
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
     note.textContent=originalReady?'El PDF guardado se puede abrir sin conexión.':'Puede leer la ficha. El PDF original todavía requiere internet.';
   }else note?.remove();
 }
 async function saveSelection(list,msg){
   if(saving||btn.disabled)return;
   if(updating||!navigator.serviceWorker?.controller||!('caches' in window)){
     msg.textContent=updating?'Abra la versión nueva antes de descargar.':'El guardado aún no está listo. Compruebe que el navegador permita el almacenamiento y vuelva a abrir la aplicación en línea.';
     return;
   }
   saving=true;btn.disabled=true;detailState();
   msg.textContent='Preparando el visor y los documentos. Mantenga abierta esta página…';
   let channel,timer,errorMessage;
   try{
     channel=new MessageChannel();
     const result=await new Promise((resolve,reject)=>{
       // El trabajador informa al recibir bytes y al verificar cada archivo.
       // También se libera la interfaz si el sistema cierra el trabajador.
       const reset=()=>{
         clearTimeout(timer);
         timer=setTimeout(()=>reject(Error('Se perdió la comunicación con el guardado. Compruebe los documentos disponibles y pulse Guardar para continuar.')),120000);
       };
       reset();
       channel.port1.onmessage=({data})=>{
         reset();
         if(data.stage==='viewer'){msg.textContent='Preparando el visor de PDF…';return;}
         if(data.stage==='transfer'){
           const progress=data.part==='viewer'?'Preparando el visor para consultar sin conexión…':
             'Guardando el documento '+data.index+' de '+data.total+'…';
           if(msg.textContent!==progress)msg.textContent=progress;
           return;
         }
         if(data.progress){msg.textContent='Documentos verificados: '+data.progress+' de '+data.total+'…';return;}
         data.ok?resolve(data):reject(Error(data.error));
       };
       navigator.serviceWorker.controller.postMessage({type:'CACHE_DOCUMENTS',edition:key,files:list},[channel.port2]);
     });
     msg.textContent=result.count===1?'Documento guardado en este dispositivo.':result.count+' documentos guardados en este dispositivo.';
   }catch(error){
     errorMessage=error.message||'No se completó el guardado. Pulse Guardar para continuar.';
   }finally{
     clearTimeout(timer);channel?.port1.close();
     await check();
     saving=false;btn.disabled=false;
     detailState();
     if(errorMessage)msg.textContent=errorMessage;
   }
 }
 window.EPSSOffline={saveAll:list=>saveSelection(list,status)};
 async function check(){
   const token=++checkId;
   banner.hidden=navigator.onLine;
   if(!navigator.onLine)banner.textContent='El navegador indica que no hay conexión. Puede consultar las fichas e intentar guardar los PDF.';
   if(!('caches' in window)||!('serviceWorker' in navigator))return;
   try{
     if(!await caches.has(key)||!navigator.serviceWorker.controller)return;
     const cache=await caches.open(key);
     const cachedNames=new Set((await cache.keys()).map(r=>r.url));
     const downloaded=name=>cachedNames.has(new URL(name,here).href);
     manifest??=await (await cache.match('assets/pdfjs/asset-manifest.json')).json();
     const ready=manifest.files.every(downloaded);
     if(!files){
       const catalog=await (await cache.match('assets/catalogo.json?v=20261215-r7')).json();
       files=[...new Set(catalog.documents.map(d=>d.file))];
     }
     const saved=files.filter(downloaded);
     if(token!==checkId)return;
     available={ready,saved:new Set(saved)};detailState();
     const text=saved.length+' de '+files.length+' PDF guardados. '+(ready?'Visor disponible sin conexión.':'Para usar el visor sin conexión, complete la descarga.');
     report.hidden=false;
     report.textContent=text+(saved.length===files.length&&ready?'':' La colección completa con el visor ocupa aproximadamente 21 MB. Se conservan los archivos ya verificados.');
     if(!navigator.onLine){
       banner.textContent='El navegador indica que no hay conexión. '+text+' ';
       const link=document.createElement('a');link.href='#fuentes';link.textContent='Ver disponibilidad';
       link.addEventListener('click',()=>setTimeout(()=>report.scrollIntoView({block:'center'}),100));
       banner.append(link);
     }
     // No abrir decenas de archivos en cada navegación solo para calcular la fecha.
     if(location.hash==='#fuentes'||!document.getElementById('view-fuentes')?.classList.contains('hidden')){
       let total=0,latest=0,known=0;
       for(const file of saved){
         if(token!==checkId)return;
         const headers=(await cache.match(file))?.headers;
         const size=Number(headers?.get('Content-Length'));
         const when=Number(headers?.get('X-Saved-At'));
         if(size>0){total+=size;known++;}
         if(when>latest&&Number.isFinite(new Date(when).getTime()))latest=when;
       }
       if(token!==checkId)return;
       if(known&&known===saved.length)report.textContent+=' Tamaño de los PDF guardados: '+(total/1000000).toLocaleString('es-CR',{maximumFractionDigits:2})+' MB.';
       if(latest)report.textContent+=' Última descarga el '+stamp(latest)+'.';
     }
   }catch{if(token===checkId){report.hidden=false;report.textContent='No se pudo verificar el contenido guardado en este navegador.';}}
 }
 for(const e of ['online','offline','pageshow','hashchange'])window.addEventListener(e,check);
 window.addEventListener('online',()=>navigator.serviceWorker?.getRegistration().then(reg=>reg?.update()).catch(()=>{}));
 async function verifyController(){
   await check();
   if(updating||!('caches' in window)||!navigator.serviceWorker?.controller)return;
   try{
     if(await caches.has(key)||updating)return;
     updating=true;detailState();
     const notice=document.createElement('div');notice.className='network-hint';notice.setAttribute('role','status');
     notice.textContent='Hay una versión nueva. ';
     const reload=document.createElement('button');reload.className='text-link';reload.type='button';
     reload.textContent='Actualizar ahora';reload.onclick=()=>location.reload();notice.append(reload);
     banner.after(notice);
   }catch{}
 }
 navigator.serviceWorker?.addEventListener('controllerchange',()=>{
   // El navegador puede cambiar de controlador antes de terminar la copia de los PDF.
   // Esperar a que concluya la activación para comparar las versiones de la caché.
   const worker=navigator.serviceWorker.controller;
   if(!worker)return;
   function ready(){
     if(worker.state!=='activated'&&worker.state!=='redundant')return;
     worker.removeEventListener('statechange',ready);
     if(worker.state==='activated'&&worker===navigator.serviceWorker.controller)verifyController();
   }
   worker.addEventListener('statechange',ready);
   ready();
 });
 const sources=document.getElementById('view-fuentes');
 if(sources)new MutationObserver(()=>{if(!sources.classList.contains('hidden'))check();})
   .observe(sources,{attributes:true,attributeFilter:['class']});
 if(detail)new MutationObserver(records=>{
   if(records.some(r=>[...r.addedNodes].some(n=>n.matches?.('.detail-actions,.ft-refs'))))detailState();
 }).observe(detail,{childList:true});
 check();
})();
