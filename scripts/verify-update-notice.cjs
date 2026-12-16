'use strict';
// Verifica la pestaña abierta mientras el nuevo trabajador transfiere los PDF.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const {setImmediate: flush} = require('node:timers/promises');
const app = readFileSync(join(__dirname,'../dist/local-documents.js'),'utf8');
function view(){
  const notices = [];
  let saved = true, refreshes = 0;
  const element = () => ({
    before(){}, after(el){notices.push(el);}, setAttribute(){}, append(child){this.button=child;}
  });
  const document = {
    baseURI:'https://demo.test/',
    querySelector(){return null;}, createElement:element,
    getElementById(id){return ['offline-btn','offline-status'].includes(id)?element():null;}
  };
  const cache = {has:async()=>saved,open:async()=>({keys:async()=>[],match:async()=>({json:async()=>({files:[],documents:[]})})})};
  const serviceWorker = new EventTarget();
  const worker = new EventTarget();
  const window = {caches:cache, addEventListener(){}};
  vm.runInNewContext(app,{
    URL,window,document,caches:cache,navigator:{serviceWorker,onLine:true},
    location:{hash:'',reload(){refreshes++;}}
  });
  return {
    notices,
    outdated(){saved=false;},
    control(state){worker.state=state;serviceWorker.controller=worker;serviceWorker.dispatchEvent(new Event('controllerchange'));},
    settle(state){worker.state=state;worker.dispatchEvent(new Event('statechange'));},
    refreshes:()=>refreshes
  };
}
(async()=>{
  const next=view();
  next.control('activating');
  await flush();
  assert.equal(next.notices.length,0,'No interrumpir la copia de PDF');
  next.outdated();
  next.settle('activated');
  await flush();
  assert.equal(next.notices.length,1,'Al terminar la transferencia se debe ofrecer la nueva edición');
  assert.equal(next.notices[0].button.textContent,'Actualizar ahora');
  assert.equal(next.refreshes(),0,'No recargar durante la lectura');
  next.notices[0].button.onclick();
  assert.equal(next.refreshes(),1);
  next.control('activated');
  await flush();
  assert.equal(next.notices.length,1,'No duplicar el aviso');
  const first=view();
  first.control('activated');
  await flush();
  assert.equal(first.notices.length,0,'No anunciar actualización en una instalación nueva');
  const late=view();
  late.outdated();
  late.control('activated');
  await flush();
  assert.equal(late.notices.length,1,'Controlador ya activado al cambiar de versión');
  const cancelled=view();
  cancelled.control('activating');
  cancelled.outdated();
  cancelled.settle('redundant');
  await flush();
  assert.equal(cancelled.notices.length,0,'No anunciar una activación cancelada');
  console.log('Aviso de actualización verificado antes y después de la activación, sin duplicar ni recargar de oficio.');
})().catch(error=>{console.error(error);process.exitCode=1;});
