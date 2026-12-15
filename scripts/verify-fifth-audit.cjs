#!/usr/bin/env node
'use strict';
// Pruebas locales con los dos catálogos de la edición. El buscador no inicia red ni carga documentos.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const catalog=JSON.parse(read('assets/catalogo.json'));
const app=read('app-v2.js'),hospital=app.includes('const HOSPITAL_APP=true;');
const mr=hospital?[]:JSON.parse(read('assets/mr.json')).currentSet.items;
const nodes=new Map();
function node(key){
 if(!nodes.has(key))nodes.set(key,{value:'',innerHTML:'',addEventListener(){},setAttribute(){},classList:{toggle(){}}});
 return nodes.get(key);
}
const ctx=vm.createContext({catalog,mr,navigator:{},window:{addEventListener(){}},
 document:{querySelector:node,querySelectorAll:()=>[],addEventListener(){}},localStorage:{getItem(){return null;}}});
const run=code=>vm.runInContext(code,ctx);
run(app.replace(/\ninit\(\);\s*$/,'\n'));
run('all=catalog.items; archived=catalog.archivedItems;'+
 (hospital?'':'mrByFamily=new Map(mr.map(x=>[x.family,x]));'));
const {parseQuery,cieMatches,rankItem,renderMatches,emptyResults,badgeForResult}=run('({parseQuery,cieMatches,rankItem,renderMatches,emptyResults,badgeForResult})');
function search(text,view=hospital?'evaluacion':'mr',topic='all'){
 ctx.view=view;ctx.topic=topic;run('activeView=view;activeTopic=topic;');
 const q=parseQuery(text),r=renderMatches(q,!hospital&&view==='mr');
 const nav=node('#search-scopes').innerHTML;
 return {ids:Array.from(r.list,x=>x.id),nav,copy:r.list.length?'':emptyResults(r.others,q,r.filtered)};
}
const ids=q=>search(q).ids;
const ref=q=>catalog.items.filter(i=>i.cie10.some(e=>cieMatches(e,parseQuery(q)))).map(x=>x.id);
const matches=q=>catalog.items.filter(i=>Number.isFinite(rankItem(i,parseQuery(q)))).map(x=>x.id);
test('Los separadores no cambian el indicador consultado',()=>{
 for(const item of [...catalog.items,...catalog.archivedItems]){
  const code=item.code;
  if(!/^\d{2}-\d{2}-\d+\.\d+$/.test(code))continue;
  const expected=matches(code);
  for(const alias of [code.replaceAll('-',' '),code.replace('-',''),code.replaceAll('-',''),code.replaceAll('-','\u00a0')]){
   assert.deepEqual(matches(alias),expected,alias);
   assert.ok(Number.isFinite(rankItem(item,parseQuery(alias))),alias);
  }
 }
});
test('No mezclar una cifra suelta con números de versiones',()=>{
 for(const n of ['0','1','2','9'])assert.deepEqual(matches(n),[],n);
});
test('No asignar tipo 2 al tipo I ni a una cifra aislada',()=>{
 for(const q of ['tipo I','tipo-1','0'])assert.doesNotMatch(search(q).copy,/diabetes tipo 2|DM2/);
});
test('Un prefijo no altera la familia ni el intervalo',()=>{
 for(const code of ['D50','Z51.5','I10-I15','E10-E14','Z50-Z54']){
  assert.deepEqual(ref('CIE-10: '+code),ref(code));
  assert.deepEqual(matches('CIE 10 '+code),matches(code));
 }
});
test('Un intervalo recupera sus referencias aun si son de exclusión',()=>{
 for(const [interval,family] of hospital?[['Z50-Z54','Z51.5']]:[['E10-E14','E11'],['E11-E14','E11'],['I10-I15','I10']]){
   for(const lookup of [ref,matches]){
    const expected=lookup(family);
    assert.ok(expected.length);
    for(const id of expected)assert.ok(lookup(interval).includes(id),interval+' / '+id);
   }
 }
 if(hospital)assert.match(badgeForResult(catalog.items.find(x=>x.id==='12-05-1.0'),parseQuery('Z50-Z54')),/exclusi[oó]n/i);
});
test('Intersección de rangos, extremos, prefijos y límites sin códigos ajenos',()=>{
 const covered=(a,b)=>cieMatches({code:a},parseQuery(b));
 assert.ok(covered('F32.0-F32.3; F32.8-F33.2; F33.4','F32.7-F32.9'));
 assert.ok(!covered('F32.0-F32.3; F32.8-F33.2; F33.4','F32.4-F32.7'));
 assert.ok(covered('C09.9','CIE 10: C08–C09'));
 assert.ok(!covered('C09.9','C08-C09.8'));
 for(const input of ['C10-C08','Z08-Z10','C08-Z10','C10-C11'])assert.ok(!covered('C09.9',input),input);
});
test('Variantes de la sigla preservan DM1 y DM2 por separado',()=>{
 for(const n of [1,2])for(const q of ['D.M.'+n,'d m '+n,'D. M. '+n,'D.M. '+(n===1?'I':'II')]){
  assert.deepEqual(matches(q),matches('DM'+n),q);
  assert.equal(Number.isFinite(rankItem({title:'Control DM2'},parseQuery(q))),n===2);
 }
});
test('Los números de grupo se mantienen en los apartados',()=>{
 const grouped=catalog.items.flatMap(i=>(i.officialCodes||[]).filter(c=>c.endsWith('C')));
 for(const code of grouped){
  for(const variant of [code.replaceAll('-',' '),code.replaceAll('-','')]){
   assert.deepEqual(matches(variant),matches(code),variant);
  }
 }
});
if(hospital){
 test('Las consultas de primer nivel orientan si no hay coincidencias',()=>{
  for(const q of ['D.M.2','d m 2','control de DM2','E11','06-01-2.1','06 01 2.1']){
   const r=search(q);assert.deepEqual(r.ids,[],q);assert.match(r.copy,/Áreas de Salud/,q);
  }
  assert.match(search('D.M.2','evaluacion','06').copy,/filtros/i);
 });
 test('Una consulta ambigua pide precisar el tema',()=>{
  for(const q of ['tipo II','tipo 2','tipo-2']){
   const r=search(q);assert.deepEqual(r.ids,[]);assert.match(r.copy,/si .*diabetes/i);
  }
 });
 test('No se confunde la ficha histórica con un código erróneo',()=>{
  const r=search('11-01-2.0');assert.match(r.nav,/Versión histórica/);assert.doesNotMatch(r.copy,/Revise el código/);
 });
 test('Código ausente y búsqueda temática quedan separados',()=>{
  for(const q of ['I21','I21.0','CIE-10: I21']){
   assert.deepEqual(ref(q),[]);assert.deepEqual(matches(q),[]);
   assert.match(search(q).nav,/data-suggest="IAMCEST"/);
  }
  assert.ok(ids('STEMI').includes('10-01-1.1'));
  assert.deepEqual(matches('Q99.9'),[]);assert.doesNotMatch(search('Q99.9').nav,/data-suggest/);
 });
 test('Abreviaturas y orientación temática en infecciones',()=>{
  for(const q of ['C. difficile','C difficile','Clostridium difficile'])assert.ok(ids(q).includes('15-02-1.0'),q);
  assert.match(search('Clostridium').nav,/data-suggest="Clostridioides"/);
 });
}else{
 test('Las cohortes históricas con un mismo reemplazo conservan su identidad',()=>{
  const cohort=catalog.archivedItems.filter(x=>x.replacedBy==='02-07-1.0');
  assert.equal(cohort.length,4);
  for(const i of cohort){
   assert.equal(ids(i.title)[0],i.id);
   assert.equal(ids(i.title.split(': ')[0]+' '+i.title.split(': ')[1])[0],i.id);
   const query=i.title.replace('Educación en ','').replace(':','');
   // Sin «Educación» también puede haber una ficha de cobertura de la misma edad.
   for(const set of [ids(query),search(query,'mr','02').ids]){
    assert.ok(set.includes(i.id),query);
    assert.ok(!cohort.some(other=>other!==i&&set.includes(other.id)),query);
   }
  }
  for(const q of ['salud oral','salud oral 10 a 19','salud oral 10-19','Educación en salud oral: 0 a 9 años']){
   const r=search(q);assert.ok(r.ids.length>=Number(r.nav.match(/MR 2026 <b>(\d+)/)[1]),q);
   assert.equal(new Set(r.ids).size,r.ids.length);
  }
  assert.equal(ids('salud oral 10-19')[0],'02-04-1.0');
  assert.equal(ids('DM2').length,21);assert.ok(!ids('DM2').includes('06-01-2.0'));
 });
 test('Las variantes no recuperan términos aislados de la ficha',()=>{
  assert.ok(ids('adultos mayores').includes('04-01-1.0'));
  assert.ok(ids('gestante').includes('01-04-2.1'));
  for(const q of ['glicemia','glucemia'])assert.ok(ids(q).includes('06-02-1.0'));
  assert.match(search('IRC').nav,/data-suggest="renal"/);
  assert.match(search('presión alta').nav,/data-suggest="hipertensión"/);
 });
 test('Orientación para consultas hospitalarias sin resultados',()=>{
  for(const q of ['IAAS','15-04-1.0'])assert.match(search(q).copy,/EPSS Hospitales/);
 });
}
