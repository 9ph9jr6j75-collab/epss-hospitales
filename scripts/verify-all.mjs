#!/usr/bin/env node
// La comprobación local y la de solicitudes de cambio no modifican dist.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';

process.chdir(resolve(import.meta.dirname, '..'));
const read = path => readFileSync(path, 'utf8');
const html = read('dist/index.html');
const worker = read('dist/sw.js');
const app = read('dist/app-v2.js');
const version = html.match(/src="app-v2\.js\?v=([\w.-]+)"/)?.[1];
assert(version, 'Falta la versión de la aplicación en la portada');
assert(worker.match(/const\s+CACHE\s*=\s*['"]([^'"]+)/)?.[1].endsWith('-' + version),
  'La caché no corresponde a la versión de la portada');
const catalog = 'assets/catalogo.json?v=' + version;
assert(app.includes(catalog) && worker.includes(catalog), 'El catálogo no corresponde a la versión publicada');
for (const [, file, tag] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:css|js))\?v=([\w.-]+)"/g)) {
  assert.equal(tag, version, 'Versión distinta en ' + file);
  assert(worker.includes(file + '?v=' + version), 'Falta en la precarga: ' + file);
}

const options = {stdio: 'inherit'};
for (const file of readdirSync('dist').filter(f => f.endsWith('.js')).sort()) {
  execFileSync(process.execPath, ['--check', 'dist/' + file], options);
}
execFileSync(process.execPath, ['--check', '.github/workflows/espejos.cjs'], options);
// Descubrir pruebas nuevas sin perder las obligatorias si se borra un archivo.
const tests = new Set([
  'check-install.mjs', 'verify-analytics.cjs', 'verify-document-viewer.cjs',
  'verify-full-reader.cjs', 'verify-offline-save.cjs', 'verify-search.cjs',
  'verify-hospital-catalog.py', 'verify-hospital-reading.py'
]);
// verify-catalog.py es un alias de verify-hospital-catalog.py.
for (const file of readdirSync('scripts')) {
  if (file !== 'verify-all.mjs' && file !== 'verify-catalog.py' && /^(?:test|check|verify)-.+\.(?:[cm]?js|py)$/.test(file)) tests.add(file);
}
for (const file of tests) {
  console.log('Comprobando', file);
  execFileSync(file.endsWith('.py') ? 'python3' : process.execPath, ['scripts/' + file], options);
}
console.log('Verificación completa de EPSS. Versión', version);
