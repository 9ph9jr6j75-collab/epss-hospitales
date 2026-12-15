#!/usr/bin/env node
'use strict';
// Pruebas del catálogo del repositorio. No se consultan sitios ni documentos externos.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const dist=path.resolve(process.argv[2]||path.join(__dirname,'../dist'));
const read=file=>fs.readFileSync(path.join(dist,file),'utf8');
const catalog=JSON.parse(read('assets/catalogo.json'));
const app=read('app-v2.js');
const sw=read('sw.js');
const hospital=app.includes('const HOSPITAL_APP=true;');
const groups=catalog.items.filter(i=>i.officialCodes?.length>1);
const nodes={};
const node=key=>nodes[key]??={value:'',innerHTML:'',addEventListener(){},classList:{toggle(){}}};
const ctx=vm.createContext({catalog,navigator:{},localStorage:{getItem(){return null;}},
 window:{addEventListener(){}},document:{addEventListener(){},querySelector:node}});
const run=s=>vm.runInContext(s,ctx);
run(app.replace(/\ninit\(\);\s*$/,'\n'));
run("all=catalog.items; archived=catalog.archivedItems||[]; activeView='complementarios';");
const api=run('({parseQuery,cieMatches,resolveItem,card,renderFavorites})');
function references(input){
 const query=api.parseQuery(input);
 return catalog.items.filter(it=>it.cie10?.some(e=>api.cieMatches(e,query))).map(it=>it.id).sort();
}
const expected=references('D50');
test('Referencias de D50 verificadas',()=>assert.equal(expected.length,hospital?6:7));
for(const input of ['CIE-10:D50','CIE-10: D50','cie 10 :  d50','CIE 10 D50','CIE-10  D50','CIE10 D50','CIE-10D50','CIE10D50','CIE 10D50','cie\u00a010\tD50']){
 test(input,()=>assert.deepEqual(references(input),expected));
}
test('La búsqueda conserva el apartado en la estrella y en la apertura de cada tarjeta',()=>{
 assert.ok(groups.length);
 for(const item of groups)for(const code of item.officialCodes){
  assert.equal(api.resolveItem(code),item);
  const html=api.card(item,api.parseQuery(code));
  for(const key of ['favorite','open','id'])assert.ok(html.includes('data-'+key+'="'+code+'"'),code+' data-'+key);
 }
});
for(const section of ['favorite','recent']){
 test('Cada apartado de grupo vuelve a abrirse desde '+(section==='favorite'?'Favoritas':'Recientes'),()=>{
  for(const item of groups)for(const code of item.officialCodes){
   ctx.code=code;
   run('favorites=new Set([code]);recent=[code];renderFavorites()');
   const html=node('#'+section+'-cards').innerHTML;
   assert.ok(html.includes('data-open="'+code+'"'),code);
   assert.ok(html.includes('<span class="code">'+code+' ·'),code);
  }
 });
}
test('Cada grupo guardado por su identificador anterior sigue siendo accesible',()=>{
 for(const item of groups){
  ctx.key=item.id;
  run('favorites=new Set([key]);recent=[key];if(typeof restoreBookmarks==="function")restoreBookmarks();renderFavorites()');
  for(const section of ['favorite','recent']){
   const id=node('#'+section+'-cards').innerHTML.match(/data-open="([^"]+)"/)?.[1];
   assert.equal(api.resolveItem(id)?.id,item.id);
  }
 }
});
test('Una sola ruta por catálogo para la instalación',()=>{
 const files=vm.runInNewContext(sw.slice(0,sw.indexOf('const BASE='))+'\nCORE');
 for(const name of hospital?['catalogo']:['catalogo','mr']){
  const entries=files.filter(file=>file.split('?')[0]==='assets/'+name+'.json');
  assert.equal(entries.length,1,name);
  assert.ok(entries[0].includes('?v=')&&app.includes(entries[0]));
 }
});
test('La instalación aprovecha la primera carga solo en su propia edición',async()=>{
 const handlers={},base='https://ejemplo.test/consulta/';
 const cacheName=sw.match(/const CACHE='([^']+)'/)[1];
 const version=app.match(/catalogo\.json\?v=([\w.-]+)/)[1];
 const paths=(hospital?['catalogo']:['catalogo','mr']).map(name=>'assets/'+name+'.json?v='+version);
 const first='inicio:'+cacheName;
 assert.match(app,new RegExp(first));
 for(const prepared of [true,false]){
  const network=[],copied=[],deleted=[];
  const current={
   async addAll(requests){network.push(...requests.map(r=>r.url));},
   async put(request,response){copied.push(response.url);},
   async match(){return undefined;}
  };
  const caches={
   async keys(){return [first];},
   async open(key){assert.equal(key,cacheName);return current;},
   async delete(key){deleted.push(key);return true;},
   async match(request,options){
    assert.equal(options.cacheName,first);
    return {status:200,redirected:false,url:prepared?request.url:request.url+'-anterior'};
   }
  };
  const self={location:{href:base+'sw.js'},addEventListener:(key,fn)=>handlers[key]=fn,skipWaiting:async()=>{}};
  vm.runInNewContext(sw,{self,caches,URL,Request});
  let result;
  handlers.install({waitUntil:p=>{result=p;}});
  await result;
  for(const path of paths){
   assert.equal(network.filter(u=>u===base+path).length,prepared?0:1,path);
   assert.equal(copied.filter(u=>u===base+path).length,prepared?1:0,path);
  }
  assert.deepEqual(deleted,[first]);
 }
});
