#!/usr/bin/env node
'use strict';
// Ejecutar con el catálogo local sin descargar documentos ni iniciar mediciones de uso.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../dist'));
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const app=read('app-v2.js');
const html=read('index.html'),worker=read('sw.js'),offline=read('local-documents.js');
const catalog=JSON.parse(read('assets/catalogo.json'));
const hospital=app.includes('const HOSPITAL_APP=true;');
const mr=hospital?[]:JSON.parse(read('assets/mr.json')).currentSet.items;
const nodes={};
function node(key){return nodes[key]??={value:'',innerHTML:'',addEventListener(){},setAttribute(){},classList:{toggle(){}}};}
const ctx=vm.createContext({
 window:{addEventListener(){}},document:{addEventListener(){},querySelector:node},
 navigator:{},localStorage:{getItem(){return null;}},catalog,mr
});
vm.runInContext(app.replace(/\ninit\(\);\s*$/,'\n'),ctx);
vm.runInContext('all=catalog.items; archived=catalog.archivedItems;'+
 (hospital?'':'mrByFamily=new Map(mr.map(x=>[x.family,x]));'),ctx);
function search(query,view='evaluacion',topic='all'){
 Object.assign(ctx,{query,view,topic});
 const result=vm.runInContext('(function(){activeView=view;activeTopic=topic;const q=parseQuery(query),r=renderMatches(q);return {ids:r.list.map(x=>x.id), total:usage.results.search,message:r.list.length?"":emptyResults(r.others,q,r.filtered)}})()',ctx);
 return {...result,nav:node('#search-scopes').innerHTML};
}
const failures=[];
let passed=0;
function check(name,body){
 try{body();passed++;}
 catch(error){failures.push(name+' ('+error.message.slice(0,120)+')');}
}
check('Sugerir diabetes si coincide en el cuerpo',()=>{
 assert.match(search('diabtes').nav,/data-suggest="diabetes"/);
 assert.ok(search('diabetes').total>0);
});
check('No sugerir ante códigos',()=>assert.doesNotMatch(search('06-01-9.9').nav,/data-suggest/));
check('No sugerir si hay coincidencias',()=>assert.doesNotMatch(search('diabetes').nav,/data-suggest/));
if(hospital){
 check('DM2 indica dónde consultar el primer nivel',()=>{
  const q=search('diabetes tipo II');
  assert.equal(q.total,0);assert.match(q.message,/Áreas de Salud/);
 });
 check('Filtros no equivalen a ausencia en el catálogo',()=>{
  assert.match(search('DM2','evaluacion','inexistente').message,/con estos filtros/);
 });
 check('Mamografía conserva coincidencias',()=>assert.ok(search('mamografía').total>0));
 check('La ficha de apoyo no entra en la evaluación',()=>{
  assert.ok(!search('').ids.includes('15-04-1.0'));assert.ok(search('','complementarios').ids.includes('15-04-1.0'));
 });
}else{
 check('DM2 distingue los períodos en la navegación',()=>{
  const nav=search('DM2').nav;assert.match(nav,/MR 2026/);assert.match(nav,/Evaluación 2027/);
 });
 check('Una sola coincidencia entre versiones del mismo indicador',()=>assert.equal(search('DM2').total,21));
 check('Consulta histórica y vigente diferenciadas',()=>{
  const current=search('DM2'),reference=search('DM2','mr');
  assert.equal(current.ids.length,7);assert.equal(search('DM2','complementarios').ids.length,14);
  assert.ok(current.ids.includes('06-01-2.1')&&!current.ids.includes('06-01-2.0'));
  assert.ok(reference.ids.includes('06-01-2.0')&&!reference.ids.includes('06-01-2.1'));
 });
 check('El código histórico sigue accesible',()=>assert.match(search('06-01-2.0').nav,/data-open="06-01-2\.0"/));
}
check('Los recursos CSS y JS se cargan y precargan con la misma edición',()=>{
 const version=html.match(/app-v2\.js\?v=([\w.-]+)/)[1];
 const files=Array.from(html.matchAll(/(?:src|href)="([\w./-]+\.(?:css|js))(\?[^"]*)?"/g));
 assert.ok(files.length>=12);
 for(const [,file,query] of files){
  assert.equal(query,'?v='+version,file);
  assert.ok(worker.includes("'"+file+query+"'"),file);
  assert.ok(fs.existsSync(path.join(root,file)),file);
 }
 assert.ok(worker.includes('assets/catalogo.json?v='+version));
 assert.ok(app.includes('assets/catalogo.json?v='+version));
 assert.ok(offline.includes(worker.match(/const CACHE='([^']+)'/)[1]));
});
check('El visor evita mostrar progreso por componentes',()=>assert.doesNotMatch(offline,/Componente del visor/));
check('El botón de regreso no cubre el pie de página',()=>{
 const code=html.match(/<script>\s*([\s\S]*?getElementById\('back-to-start'\)[\s\S]*?)<\/script>/)[1];
 const handlers={},button={style:{},matches:()=>false,addEventListener(){}},footer={getBoundingClientRect:()=>({top:2000})};
 const state={window:{scrollY:1500,addEventListener:(name,fn)=>handlers[name]=fn},innerHeight:750,
  document:{documentElement:{scrollHeight:3000},getElementById:()=>button,querySelector:s=>s==='.page-footer'?footer:{offsetHeight:60}}};
 vm.runInNewContext(code,state);
 state.window.scrollY=1400;handlers.scroll();assert.equal(button.hidden,false);
 footer.getBoundingClientRect=()=>({top:500});state.window.scrollY=2250;handlers.scroll();assert.equal(button.hidden,true);
});
console.log(passed+' comprobaciones correctas, '+failures.length+' fallidas.');
for(const error of failures)console.error(error);
if(failures.length)process.exitCode=1;
