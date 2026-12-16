'use strict';
// Comprueba la paleta de cada ficha histórica durante la publicación.
// smoke-history-contrast.cjs mide los colores que finalmente pinta Chromium.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const read = name=>readFileSync(join(__dirname,'../dist',name),'utf8');
const theme = read('theme.css');
const archived = JSON.parse(read('assets/catalogo.json')).archivedItems;
const dark = theme.match(/html\[data-theme=dark\]\s*\{([^}]+)\}/)[1];
function palette(styles){
  return Object.fromEntries([...styles.matchAll(/(--[\w-]+)\s*:\s*#([a-f0-9]{6})\s*;/ig)].map(m=>[m[1],m[2]]));
}
function luminance(hex){
  assert.match(hex,/^[a-f0-9]{6}$/i);
  return hex.match(/../g).map(pair=>parseInt(pair,16)/255)
    .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
    .reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
}
assert.match(theme,/html\[data-theme=dark\]\s+#detail-modal\s+\.notice[^{]*\{[^}]*background:\s*var\(--ap-subtle\)/);
for(const id of ['09-03-2.0','11-01-2.0','11-02-3.0'])assert.ok(archived.some(row=>row.id===id),id);
const colors=palette(dark);
const bg=luminance(colors['--ap-subtle']);
for(const item of archived){
  assert.ok(item.historical&&item.replacedBy,item.id);
  const family=theme.split('[data-family="'+item.categoryId+'"]')[1].split('}')[0];
  const link=palette(family)['--night-ink'];
  for(const [part,hex] of [['título',colors['--ap-accent']],['texto',colors['--ink']],['enlace',link]]){
    const fg=luminance(hex),ratio=(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
    assert.ok(ratio>=4.5,item.id+' · '+part+' con contraste insuficiente '+ratio.toFixed(2));
  }
}
console.log('Contraste del aviso y enlace de las '+archived.length+' fichas históricas verificado.');
