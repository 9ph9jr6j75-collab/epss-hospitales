'use strict';
// Prueba aislada con reloj virtual. Nunca consulta la red ni usa archivos reales de pacientes.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {webcrypto,createHash} = require('node:crypto');
const vm = require('node:vm');
const read = name=>readFileSync(join(__dirname,'../dist',name),'utf8');
const base='https://example.test/epss/';
const root=read('sw.js');
const cacheKey=root.match(/const CACHE='([^']+)'/)[1];
const catalogKey=root.match(/'([a-z]+\/catalogo\.json\?v=[^']+)'/)[1];
const docs=['uno','dos'].map((name,i)=>({
 file:'assets/'+name+'.pdf',
 sha256:createHash('sha256').update(i?'segundo':'primero').digest('hex')
}));
const viewer=['assets/pdfjs/pdf.mjs','assets/pdfjs/pdf.worker.mjs'];
const stored=new Map([
 ['assets/pdfjs/asset-manifest.json',Response.json({files:viewer})],
 [catalogKey,Response.json({documents:docs})]
]);
const cache={
 keys:async()=>[...stored.keys()].map(key=>({url:new URL(key,base).href})),
 match:async name=>stored.get(name)?.clone(),
 put:async (name,response)=>{stored.set(name,response);}
};
const caches={open:async name=>{assert.equal(name,cacheKey);return cache;},has:async key=>key===cacheKey};
const timers=new Map();
let now=5000,id=0;
const clock={
 Date:{now:()=>now},
 setTimeout(fn,ms){timers.set(++id,{fn,at:now+ms});return id;},
 clearTimeout(k){timers.delete(k);}
};
function advance(ms){
 now+=ms;
 for(const [k,{fn,at}] of timers)if(at<=now){timers.delete(k);fn();}
}
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const handlers={},calls=[];
let secondAttempt=0;
async function fetch(file,{signal}){
 calls.push(file);
 if(viewer.includes(file))return new Response('visor');
 if(file===docs[1].file){
  secondAttempt++;
  if(secondAttempt===1)return new Response('alterado');
  if(secondAttempt===2){
   advance(91000);
   assert.ok(signal.aborted,'Se debe abortar al agotar el plazo sin recibir datos');
   throw signal.reason;
  }
  return new Response('segundo');
 }
 assert.equal(file,docs[0].file);
 // Cada fragmento avanza el reloj 70 s. El total excede los tres minutos anteriores.
 const chunks=['pri','me','ro'];
 return new Response(new ReadableStream({
  async pull(stream){
   await wait();
   advance(70000);
   assert.equal(signal.aborted,false);
   stream.enqueue(new TextEncoder().encode(chunks.shift()));
   if(!chunks.length)stream.close();
  }
 },{highWaterMark:0}));
}
const transfer=vm.runInNewContext(root+'\n;transfer',{...clock,self:{location:{href:base+'sw.js'},addEventListener(type,fn){handlers[type]=fn;}},
 caches,fetch,URL,Response,Headers,Blob,AbortController,crypto:webcrypto});
let requests=0,closed=0;
class MessageChannel{
 constructor(){
  this.port1={close(){closed++;}};
  this.port2={postMessage: data=>this.port1.onmessage({data})};
 }
}
const btn={before(){},disabled:false};
const status={};
const navigator={onLine:false,serviceWorker:{
 addEventListener(){},controller:{
  postMessage(data,ports){
   requests++;
   handlers.message({data,ports,waitUntil:task=>task.catch(error=>assert.fail(error))});
  }
 }
}};
const document={baseURI:base,querySelector:()=>null,
 getElementById:id=>({'offline-btn':btn,'offline-status':status})[id],
 createElement:()=>({setAttribute(){},addEventListener(){},append(){}})};
const window={caches,addEventListener(){}};
const ui=vm.createContext({...clock,caches,document,window,navigator,URL,MessageChannel,location:{hash:''},
 documents:docs,$:q=>document.getElementById(q.slice(1))});
vm.runInContext(read('local-documents.js'),ui);
const app=read('app-v2.js');
vm.runInContext(app.slice(app.indexOf('async function cacheDocuments()'),app.indexOf('async function analytics()')),ui);
async function test(){
 const start=ui.cacheDocuments();
 assert.equal(requests,1,'El aviso del navegador no impide el intento manual');
 assert.ok(btn.disabled);
 await ui.cacheDocuments();
 assert.equal(requests,1,'Se rechazó el doble clic');
 const secondTab=[];
 handlers.message({data:{type:'CACHE_DOCUMENTS',files:docs.map(d=>d.file)},ports:[{postMessage:m=>secondTab.push(m)}]});
 assert.match(secondTab[0].error,/en curso/);
 await start;
 assert.ok(now>180000);
 assert.equal(btn.disabled,false);
 assert.match(status.textContent,/continuar/);
 assert.match(status.textContent,/no corresponde a la edición actual/,'El aviso distingue un archivo alterado de un problema de conexión');
 assert.equal(stored.get(docs[0].file).headers.get('X-Verified-SHA256'),docs[0].sha256);
 assert.equal(stored.has(docs[1].file),false,'Nunca se guarda una respuesta con la huella errónea');
 await ui.cacheDocuments();
 assert.match(status.textContent,/dejó de recibir datos/);
 assert.equal(btn.disabled,false);
 await ui.cacheDocuments();
 assert.match(status.textContent,/2 documentos guardados/);
 assert.equal(stored.get(docs[1].file).headers.get('X-Verified-SHA256'),docs[1].sha256);
 assert.deepEqual(calls,[...viewer,docs[0].file,...Array(3).fill(docs[1].file)],'Reanudar no vuelve a transferir los archivos verificados');
 assert.equal(closed,3);
 assert.equal(timers.size,0);
 const legacyCache={
   match:async name=>{
    if(name==='assets/catalogo.json')return Response.json({documents:docs});
    if(name===docs[0].file)return new Response('primero',{headers:{'X-Saved-At':'1234'}});
    if(name===docs[1].file)return new Response('alterado',{headers:{'X-Verified-SHA256':docs[1].sha256}});
   }
 };
 stored.delete(docs[0].file);stored.delete(docs[1].file);
 await transfer(legacyCache,cache);
 const migrated=stored.get(docs[0].file);
 assert.equal(migrated.headers.get('X-Saved-At'),'1234');
 assert.equal(migrated.headers.get('Content-Length'),'7');
 assert.equal(migrated.headers.get('X-Verified-SHA256'),docs[0].sha256);
 assert.ok(!stored.has(docs[1].file),'No se hereda una copia corrupta aunque la cabecera afirme lo contrario');
 const before=calls.length;
 await window.EPSSOffline.saveAll([docs[0].file]);
 assert.equal(calls.length,before,'Una copia migrada y verificada no requiere otra descarga');
 console.log('Guardado verificado: red lenta, interrupción, huellas, reanudación y exclusión entre pestañas y migración verificada.');
}
test().catch(error=>{console.error(error);process.exitCode=1;});
