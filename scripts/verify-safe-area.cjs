'use strict';
// Esta comprobación estática complementa la prueba táctil con el navegador.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const read = path => readFileSync(join(__dirname, '..', 'dist', path), 'utf8');
const html = read('index.html');
const mobile = read('mobile.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, '');
const theme = read('theme.css').replace(/\s+/g, '');
assert.match(html, /<meta[^>]*viewport-fit=cover/);
assert.match(html, /href="mobile\.css\?v=[^"]+"/);
assert.match(html, /id="close-detail"/);
for (const side of ['top','right','bottom','left']) {
  assert.ok(mobile.includes('--safe-'+side+':env(safe-area-inset-'+side+',0px)'), 'Falta el margen '+side);
}
const rules = (selector) => Array.from(mobile.matchAll(/([^{}]+)\{([^{}]+)\}/g))
  .filter(([,group]) => group.split(',').includes(selector)).map(([, ,value]) => value);
const padding = rules('#detail-modal').filter(s => s.includes('padding:')).at(-1);
assert.ok(padding?.includes('padding:var(--safe-top)var(--safe-right)var(--safe-bottom)var(--safe-left)'), 'El panel debe reservar los cuatro márgenes');
assert.ok(rules('#install-modal').some(s => s.includes('var(--safe-top)')), 'Revisar el panel de instalación');
assert.ok(rules('body').some(s => s.includes('var(--safe-top)')), 'Revisar la cabecera de la página');
assert.ok(theme.includes('.close-btn{flex:none;min-width:44px;min-height:44px}'), 'Conservar los 44 px de Cerrar');
console.log('Reglas de área segura y tamaño de Cerrar verificadas.');
