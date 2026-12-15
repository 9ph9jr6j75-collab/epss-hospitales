#!/usr/bin/env node
'use strict';
// Ejecución opcional con Playwright y Chromium. Solo se sirve la aplicación local.
// El servidor descarta las mediciones de uso y no acepta solicitudes de PDF.
const http=require('node:http');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const dist=path.resolve(process.argv[2]||path.join(__dirname,'../dist'));
const catalog=JSON.parse(fs.readFileSync(path.join(dist,'assets/catalogo.json')));
const groups=catalog.items.filter(item=>item.officialCodes?.length>1);
const hospital=fs.readFileSync(path.join(dist,'app-v2.js'),'utf8').includes('const HOSPITAL_APP=true;');
const types={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',png:'image/png',json:'application/json',webmanifest:'application/manifest+json'};
const counts=new Map();
const errors=[];
const check=(cond,msg)=>{if(!cond)errors.push(msg);};
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
 const file=path.resolve(dist,name);
 const mime=types[path.extname(file).slice(1)];
 if(!file.startsWith(dist+path.sep)||!mime||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 counts.set(name,(counts.get(name)||0)+1);
 res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});
 res.end(name==='assets/config.json'?'{}':fs.readFileSync(file));
});
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-proxy-server']});
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port+'/';
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await page.goto(base+'#complementarios');
  await page.waitForSelector('#cards [data-open]');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const first=()=>['assets/catalogo.json',...hospital?[]:['assets/mr.json']].map(name=>[name,counts.get(name)]);
  console.log('Instalación sin caché HTTP',first());
  for(const [name,total] of first())check(total===1,name+' se descargó '+total+' veces');
  // Recuperar favoritas antiguas, incluidas fichas con un único código.
  const legacy=[...groups.map(i=>i.id),catalog.items[0].id];
  await page.evaluate(legacy=>localStorage.setItem(STORE,JSON.stringify({favorites:legacy,recent:legacy.slice(-3)})),legacy);
  await page.goto(base+'#favoritas');
  await page.reload();
  await page.waitForSelector('#favorite-cards [data-open]');
  const migrated=await page.locator('#favorite-cards [data-open]').evaluateAll(els=>els.map(e=>resolveItem(e.dataset.open)?.id));
  assert.deepEqual(migrated.sort(),[...new Set(legacy)].sort());
  // Guardar cada apartado desde la ficha e inspeccionar el historial tras el regreso.
  await page.evaluate(()=>{favorites.clear();recent=[];persist();setView('complementarios');});
  const codes=groups.flatMap(item=>item.officialCodes);
  const observed=await page.evaluate(codes=>{
   const wrong=[];
   for(const code of codes){
    openFicha(code,{noHash:true,requested:code});
    const button=document.querySelector('#detail-body [data-favorite]');
    if(!button.matches('[aria-pressed="true"]'))button.click();
    closeDetail(true);
    const recent=document.querySelector('#recent-cards [data-open]');
    if(recent?.dataset.open!==code||!recent.closest('article').querySelector('.code').textContent.startsWith(code+' ·'))wrong.push(code);
   }
   return wrong;
  },codes);
  check(!observed.length,'Recientes perdió '+observed.length+' de '+codes.length+' apartados');
  await page.goto(base+'#favoritas');
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('#favorite-cards [data-open]');
  const saved=await page.locator('#favorite-cards [data-open]').evaluateAll(els=>els.map(e=>e.dataset.open));
  check(saved.length===codes.length&&codes.every(id=>saved.includes(id)),'Favoritas no conservó todos los apartados al reiniciar sin red');
  const reopened=await page.evaluate(()=>{
   const values=[];
   const codes=[...document.querySelectorAll('#favorite-cards [data-open]')].map(e=>e.dataset.open);
   for(const code of codes){
    const entry=document.querySelector('#favorite-cards [data-open="'+CSS.escape(code)+'"]');
    entry.click();
    const shown=document.querySelector('.detail-code').textContent.split(' ·')[0];
    if(shown===code&&location.hash==='#ficha='+code)values.push(code);
    closeDetail(true);
   }
   return values;
  });
  check(reopened.length===codes.length,'Reapertura exacta '+reopened.length+'/'+codes.length);
  console.log('Grupos',groups.length,'Apartados',codes.length,'Reaperturas exactas',reopened.length,'Migración',migrated.length);
  for(const [name,total] of first())check(total===1,name+' acumuló '+total+' solicitudes');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
