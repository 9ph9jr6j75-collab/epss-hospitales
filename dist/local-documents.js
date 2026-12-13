/* Estado real del catálogo descargado en este navegador. No usa búsquedas ni datos personales. */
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
 const key='epss-hospitales-dripssha-20261213-r2';
 const stamp=(date=new Date())=>new Intl.DateTimeFormat('es-CR',{dateStyle:'short',timeStyle:'short',hour12:false,timeZone:'America/Costa_Rica'}).format(date);
 let checkId=0;
 async function check(){
   const token=++checkId;
   banner.hidden=navigator.onLine;
   if(!navigator.onLine)banner.textContent='Sin conexión. Consulte las fichas y los PDF guardados en este dispositivo.';
   if(!('caches' in window)||!('serviceWorker' in navigator))return;
   try{
     if(!await caches.has(key)||!navigator.serviceWorker.controller)return;
     const cache=await caches.open(key);
     const cachedNames=new Set((await cache.keys()).map(r=>r.url)),here=new URL('./',document.baseURI);
     const downloaded=name=>cachedNames.has(new URL(name,here).href);
     const manifest=await (await cache.match('assets/pdfjs/asset-manifest.json')).json();
     const ready=manifest.files.every(downloaded);
     const catalog=await (await cache.match('assets/catalogo.json?v=20261213-r2')).json();
     const files=[...new Set(catalog.documents.map(d=>d.file))],n=files.filter(downloaded).length;
     const saved=files.filter(downloaded);
     const dates=(await Promise.all(saved.map(async file=>Number((await cache.match(file))?.headers.get('X-Saved-At')||0)))).filter(Boolean);
     if(token!==checkId)return;
     const text=n+' de '+files.length+' PDF guardados. '+(ready?'Visor disponible sin conexión.':'Para usar el visor sin conexión, complete la descarga.');
     report.hidden=false;
     report.textContent=text+(dates.length?' Última descarga el '+stamp(Math.max(...dates))+'.':'')+' Comprobado el '+stamp()+'.';
     if(!navigator.onLine){
       banner.textContent='Sin conexión. '+text+' ';
       const link=document.createElement('a');link.href='#fuentes';link.textContent='Ver disponibilidad';banner.append(link);
     }
   }catch{report.hidden=false;report.textContent='No se pudo verificar el contenido guardado en este navegador.'}
 }
 for(const e of ['online','offline','pageshow','hashchange'])window.addEventListener(e,check);
 navigator.serviceWorker?.addEventListener('controllerchange',check);
 new MutationObserver(()=>{if(!btn.disabled)check()}).observe(btn,{attributes:true,attributeFilter:['disabled']});
 // Evita dejar la descarga pendiente si el navegador bloqueó la instalación.
 btn.addEventListener('click',async e=>{
   if(!navigator.onLine||!navigator.serviceWorker?.controller||!('caches' in window)){
     e.preventDefault();e.stopImmediatePropagation();
     status.textContent=navigator.onLine?'El guardado aún no está listo. Verifique que el navegador permita el almacenamiento y vuelva a abrir la aplicación en línea.':'Vuelva a conectarse para guardar los documentos que falten.';
   }
 },true);
 check();
})();
