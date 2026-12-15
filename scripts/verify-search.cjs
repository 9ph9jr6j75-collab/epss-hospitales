#!/usr/bin/env node
'use strict';

// Prueba el buscador real sin iniciar la interfaz, hacer peticiones ni cargar Analytics.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dist = path.join(__dirname, '../dist');
const source = fs.readFileSync(path.join(dist, 'app-v2.js'), 'utf8');
assert.match(source, /\ninit\(\);\s*$/);
const element = {addEventListener(){}, classList:{toggle(){}}};
const api = vm.runInNewContext(source.replace(/\ninit\(\);\s*$/, '\n({parseQuery, rankItem, cieMatches, itemIndex})'), {
  window:{addEventListener(){}}, navigator:{}, localStorage:{getItem(){return null;}},
  document:{addEventListener(){}, querySelector(){return element;}}
});

const file = path.join(dist, 'assets/catalogo.json');
const original = fs.readFileSync(file);
const catalog = JSON.parse(original);
const rows = data => [...data.items, ...data.archivedItems];
const matches = (data, query) => {
  const q = api.parseQuery(query);
  return data.map(item => [item.id, api.rankItem(item, q)]).filter(([,rank]) => Number.isFinite(rank));
};
const samples = [
  {id:'a',title:'Control de DM2'},
  {id:'b',title:'Control de diabetes mellitus tipo II'},
  {id:'c',title:'Control de diabetes tipo 1'},
  {id:'d',title:'Control de DM I'},
  {id:'e',title:'Diabetes gestacional',fullText:'Tipo de control, 2 visitas'},
  {id:'f',title:'Diabetes sin clasificación'}
];
const variants = [
  ['DM2', 'DM 2', 'DM-II', 'DM tipo II', 'diabetes tipo 2', 'diabetes tipo II', 'diabetes mellitus tipo 2', 'Diabetes mellitus tipo Ⅱ'],
  ['DM1', 'DM 1', 'DM-I', 'DM tipo I', 'diabetes tipo 1', 'diabetes tipo I', 'diabetes mellitus tipo 1']
];
for (const [index,queries] of variants.entries()) {
  const expected = matches(catalog.items, queries[0]);
  for (const query of queries) {
    assert.deepEqual(matches(samples, query).map(([id]) => id), index ? ['c','d'] : ['a','b'], query);
    assert.deepEqual(matches(catalog.items, query), expected, query);
    const entry = {code:'E11',label:'Diabetes mellitus tipo 2',role:'Registro'};
    assert.equal(api.cieMatches(entry,api.parseQuery(query)), index === 0, query);
  }
}
assert.equal(matches(samples,'diabetes').length, samples.length);
for (const prefix of ['CIE 10 ', 'CIE-10  ', 'CIE10', 'CIE-10']) {
  const q=api.parseQuery(prefix+'D50');
  assert.equal(api.cieMatches({code:'D50',label:'Ejemplo ficticio'},q),true,prefix);
  assert.equal(api.cieMatches({code:'D51',label:'Ejemplo ficticio'},q),false,prefix);
}

assert.equal(api.cieMatches({code:'E11',label:'Diabetes mellitus tipo 2'},api.parseQuery('E10')),false);
assert.equal(api.cieMatches({code:'E11',label:'Diabetes mellitus tipo 2'},api.parseQuery('E11 DM2')),true);
assert.deepEqual(matches(catalog.items,'infecciones'),matches(catalog.items,'infección'));

// Solo el paquete de publicación omite el texto redundante. No se retiran campos
// de lectura, PDF ni datos usados para generar el índice local sin conexión.
const reduced = structuredClone(catalog);
for (const item of rows(reduced)) delete item.searchText;
const bytes = Buffer.from(JSON.stringify(reduced)+'\n');
const result = JSON.parse(bytes);
assert.deepEqual(result,reduced);
assert.deepEqual(rows(result).map(api.itemIndex), rows(catalog).map(api.itemIndex));
for (const query of ['DM2','diabetes','DM1','HTA','mamografía','IAAS','06-01-2.1','E11','E10-E14','menores de un año','Z51.5']) {
  assert.deepEqual(matches(rows(result), query),matches(rows(catalog), query),query);
}
if (process.argv.includes('--compact')) fs.writeFileSync(file,bytes);
console.log('Búsqueda verificada. Fichas:',rows(catalog).length,'DM2 vigentes:',matches(catalog.items,'DM2').length,'Bytes antes y después:', original.length, bytes.length);
