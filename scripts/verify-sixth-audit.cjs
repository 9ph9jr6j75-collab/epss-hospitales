#!/usr/bin/env node
'use strict';
// El catálogo de la entrega es la referencia. No se abren documentos ni sitios externos.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');
const app=read('app-v2.js'),hospital=app.includes('const HOSPITAL_APP=true;');
const catalog=JSON.parse(read('assets/catalogo.json'));
const groups=catalog.items.filter(i=>i.officialCodes?.length>1);
const nodes=new Map();
function node(id){
 if(!nodes.has(id))nodes.set(id,{value:'',innerHTML:'',addEventListener(){},setAttribute(){},classList:{toggle(){}}});
 return nodes.get(id);
}
const ctx=vm.createContext({catalog,mr:hospital?[]:JSON.parse(read('assets/mr.json')).currentSet.items,
 navigator:{},localStorage:{getItem(){return null;}},window:{addEventListener(){}},
 document:{querySelector:node,querySelectorAll:()=>[],addEventListener(){}}});
const run=s=>vm.runInContext(s,ctx);
run(app.replace(/\ninit\(\);\s*$/,'\n'));
run('all=catalog.items;archived=catalog.archivedItems;categories=catalog.categories;'+
 (hospital?'':'mrByFamily=new Map(mr.map(x=>[x.family,x]));'));
const {parseQuery,card,renderMatches,requestedVersion,suggestion}=run('({parseQuery,card,renderMatches,requestedVersion,suggestion})');
function search(text,topic='all',view=hospital?'evaluacion':'mr'){
 Object.assign(ctx,{topic,view});run('activeTopic=topic; activeView=view;');
 const query=parseQuery(text);
 const match=renderMatches(query,!hospital&&view==='mr'&&!!query.raw);
 return {ids:Array.from(match.list,i=>i.id),nav:node('#search-scopes').innerHTML};
}
test('Cada código recupera su rótulo en tarjeta, cabecera, favoritas y recientes',()=>{
 assert.ok(groups.length);
 let seen=0;
 for(const item of groups)for(const code of item.officialCodes){
  const label=item.officialCodeLabels?.[code];
  if(!label)continue;
  seen++;
  const query=parseQuery(code.replaceAll('-',''));
  const output=card(item,query);
  assert.ok(output.includes(label),code);
  assert.ok(requestedVersion(item,query.id).includes(label),code);
  assert.ok(!output.includes(item.population),code+' debe diferenciarse del resumen general');
  ctx.code=code;
  run('favorites=new Set([code]);recent=[code];renderFavorites()');
  for(const area of ['favorite','recent']){
   const saved=node('#'+area+'-cards').innerHTML;
   assert.ok(saved.includes(label),code);
   assert.ok(saved.includes('data-open="'+code+'"'),code);
  }
 }
 assert.ok(seen>0);
});
test('El grupo general no selecciona por defecto su primer código',()=>{
 for(const item of groups){
  const html=card(item);
  assert.ok(html.includes(item.officialCodes.length+' apartados'),item.id);
  assert.ok(!html.includes('data-open="'+item.officialCodes[0]+'"'),item.id);
 }
});
test('Sin rótulo se remite a la fuente y se omite la población general en la tarjeta',()=>{
 for(const item of [...groups,{id:'grupo',title:'Ejemplo',officialCodes:['01-12-1C','01-12-2C']}]){
  for(const code of item.officialCodes){
   if(item.officialCodeLabels?.[code])continue;
   assert.match(requestedVersion(item,code),/ficha original/,code);
   if(item.id!=='grupo'){
    const html=card(item,parseQuery(code));
    assert.match(html,/ficha original/,code);
    assert.ok(!html.includes('<p>'+run('short')(item.population)+'</p>'),code);
   }
  }
 }
});
test('Siglas y abreviaturas completas, sin expandir fragmentos aislados',()=>{
 for(const view of ['evaluacion','complementarios']){
  for(const [term,aliases] of [['HTA',['H.T.A.','h t a','H. T. A.']],['cáncer de mama',['ca de mama','CA. de mama','Ca mama']]]){
   for(const alias of aliases)assert.deepEqual(search(alias,'all',view).ids,search(term,'all',view).ids,alias);
  }
 }
 assert.equal(search('ca de mama').ids[0],'09-03-3.0');
 assert.ok(!Array.from(parseQuery('ca').terms).includes('cancer'));
});
test('Los símbolos aislados restauran la lista sin arrastrar una búsqueda',()=>{
 for(const s of ['---...', '🩺','  !!  ']){
  assert.equal(parseQuery(s).raw,'');
  assert.deepEqual(search(s).ids,search('').ids);
 }
 assert.ok(parseQuery('0').incomplete);
});
test('La expresión coloquial conserva el texto y permite buscar por tema',()=>{
 for(const phrase of ['azucar alta','Azúcar alta','presión alta']){
  const r=search(phrase);
  assert.deepEqual(r.ids,[]);
  const alternative=r.nav.match(/data-suggest="([^"]+)"/)?.[1];
  assert.ok(alternative,phrase);
  assert.ok(['evaluacion','complementarios'].some(view=>search(alternative,'all',view).ids.length>0),alternative);
 }
});
if(hospital){
 test('I21 tiene una alternativa temática visible que no se confunde con un código oficial',()=>{
  for(const code of ['I21','CIE-10 I21.0','I21 IAMCEST','I21 infarto']){
   const r=search(code);
   assert.deepEqual(r.ids,[]);
   assert.match(r.nav,/data-suggest="IAMCEST"/);
   assert.match(r.nav,/5 (?:fichas|indicadores)/);
   assert.match(suggestion(parseQuery(code),true),/data-search="IAMCEST"/);
  }
  assert.doesNotMatch(search('I21 anemia').nav,/IAMCEST/);
  assert.ok(search('IAMCEST').ids.includes('10-01-1.1'));
 });
}else{
 test('En empate por texto la evaluación vigente va primero',()=>{
  for(const [term,code] of [['HTA','07-01-2.1'],['hipertensión','07-01-2.1'],['anemia','03-01-2.0']])assert.equal(search(term).ids[0],code,term);
 });
 test('DM2 conserva 21 resultados y avisa que un filtro restringe a 12',()=>{
  for(const term of ['DM2','d m 2','D.M.2']){
   const all=search(term),filtered=search(term,'06');
   assert.equal(all.ids.length,21);
   assert.equal(filtered.ids.length,12);
   assert.match(filtered.nav,/Diabetes mellitus tipo 2/);
   assert.match(filtered.nav,/data-relax/);
   assert.match(filtered.nav,/21/);
   assert.deepEqual(all.ids,search('DM2').ids);
  }
 });
}
