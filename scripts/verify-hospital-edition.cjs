'use strict';
// Las metas conservan su cifra original. El plazo solo aparece si el PDF lo indica.
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');
const catalog = JSON.parse(read('assets/catalogo.json'));
const nodes = new Map();
function node(id){
  if(!nodes.has(id))nodes.set(id,{value:'',innerHTML:'',addEventListener(){},setAttribute(){},classList:{toggle(){}}});
  return nodes.get(id);
}
const ctx=vm.createContext({catalog,navigator:{},localStorage:{getItem(){return null;}},window:{addEventListener(){}},
  document:{querySelector:node,querySelectorAll:()=>[],addEventListener(){}}});
const run = code => vm.runInContext(code,ctx);
run(read('app-v2.js').replace(/\ninit\(\);\s*$/,'\n'));
run('all=catalog.items;archived=catalog.archivedItems;categories=catalog.categories;activeView="evaluacion";');
const {card,quickSummary,displayTarget,parseQuery,renderMatches}=run('({card,quickSummary,displayTarget,parseQuery,renderMatches})');
const html=read('index.html');
const id=html.match(/app-v2\.js\?v=([\w.-]+)/)[1];
assert.ok(html.includes('Edición '+id), 'La versión visible debe corresponder al código activo');
assert.ok(html.includes('>'+id.split('-').at(-1)+'</span>'));
for(const [key,value] of [['03-02-2.0','43 %'],['03-03-3.0','53 %']]){
  const item=catalog.items.find(row=>row.id===key);
  assert.equal(item.target,value);
  assert.ok(card(item).includes('Quinquenal · '+value));
  assert.ok(quickSummary(item).includes('Quinquenal · '+value));
  assert.equal(displayTarget({...item,fullText:''}),value);
  assert.equal(displayTarget({...item,target:'99 %'}),'99 %');
}
for(const item of catalog.items.filter(i=>!['03-02-2.0','03-03-3.0'].includes(i.id))){
  assert.equal(displayTarget(item),item.target,item.id);
}
function search(text){
  const result=renderMatches(parseQuery(text));
  return {ids:Array.from(result.list,item=>item.id),notice:node('#search-scopes').innerHTML};
}
for(const value of ['1-2-2.0','01-2-2.0','01.02.2.0']){
  const {ids,notice}=search(value);
  assert.match(notice,/No hay un código exacto/);
  if(ids.length)assert.match(notice,/coincidencias son aproximadas/);
}
for(const value of ['03-02','03-02-2.0','030220','03 02 2.0']){
  const {ids,notice}=search(value);
  assert.ok(ids.includes('03-02-2.0'),value);
  assert.doesNotMatch(notice,/approximate-code/);
}
for(const value of ['I21','10-19 años','IAM','09-03-2-1C','09-03-2.0'])assert.doesNotMatch(search(value).notice,/approximate-code/);
console.log('Revisión de portada, metas de anemia y advertencia de búsquedas aproximadas superada.');
