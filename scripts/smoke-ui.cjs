#!/usr/bin/env node
// Prueba de aceptación opcional. Requiere Playwright y Chromium.
// No se conecta a Internet ni abre documentos. La ruta sirve solo la interfaz local.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const dist=path.resolve(process.argv[2]||path.join(__dirname,'../dist'));
const hospital=fs.readFileSync(path.join(dist,'app-v2.js'),'utf8').includes('const HOSPITAL_APP=true;');
async function run(){
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
 const failures=[];
 try {
  for(const width of [320,390,1024,1280]){
   const errors=[];
   const page=await browser.newPage({viewport:{width,height:750},hasTouch:width<1024,
    colorScheme:width===390||width===1024?'dark':'light',serviceWorkers:'block'});
   page.setDefaultTimeout(4000);
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    const file=path.resolve(dist,u.pathname==='/'?'index.html':u.pathname.slice(1));
    if(u.origin!=='https://demo.test'||!file.startsWith(dist+path.sep)||!/\.(?:html|css|js|json|webmanifest)$/.test(file)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   });
   await page.goto('https://demo.test/');
   await page.waitForSelector('#cards .ficha-card');
   const check=(test,label)=>{if(!test)failures.push(width+'px '+label)};
   const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
   const targets=async(kind)=>{
    check(await noOverflow(),kind+' con desplazamiento horizontal');
    if(width>=1024)return;
    const undersized=await page.evaluate(()=>{
     const sel='.close-btn,.favorite-btn,.topbar-actions .icon-btn,.topbar .edition .icon-btn,.detail-actions .icon-btn,.mr-context .btn,.code-result-header button,.edition-links .text-link,.edition-links .source-link,#catalog-status .source-link,.search-suggestion button,.catalog-scope button';
     const visible=Array.from(document.querySelectorAll(sel)).filter(el=>el.getClientRects().length);
     return [...new Set(visible.filter(el=>{const r=el.getBoundingClientRect();return Math.min(r.width,r.height)<43.98;}).map(el=>el.id||el.className))];
    });
    check(!undersized.length,kind+' controles pequeños '+undersized.join(','));
   };
   await targets('Inicio');
   if(!hospital){
    // A01 parte de la portada sin un filtro impuesto por la dirección.
    await page.locator('#search').fill('DM2');
    const visibleCodes=()=>page.locator('#cards .ficha-card:visible').evaluateAll(els=>els.map(el=>el.dataset.id));
    const jump=async key=>page.locator('#search-scopes [data-result-view="'+key+'"]').click();
    const initial=await visibleCodes();
    check(initial.length===21&&new Set(initial).size===21,'DM2 al entrar mostró '+initial.length+' tarjetas');
    check(initial.includes('06-01-2.1')&&!initial.includes('06-01-2.0'),'edición inicial DM2');
    await jump('evaluacion');
    const evaluation=await visibleCodes();
    await jump('complementarios');
    const support=await visibleCodes();
    check(evaluation.length===7&&support.length===14,'listas por sección DM2');
    check([...evaluation,...support].every(code=>initial.includes(code)),'faltan tarjetas al entrar');
    if(await page.locator('[data-result-view="todas"]').count()){
     await jump('todas');
     assert.deepEqual(await visibleCodes(),initial);
    }else check(false,'no se puede volver a Todas');
    await jump('evaluacion');
   }
   await page.locator('#search').fill('diabtes');
   check(await page.locator('[data-suggest="diabetes"]').count()===1,'sin sugerencia para diabtes');
   await targets('Sugerencia');
   check(await page.inputValue('#search')==='diabtes','se cambió la consulta sin autorización');
   await page.locator('[data-suggest="diabetes"]').click();
   check(await page.inputValue('#search')==='diabetes','la sugerencia no se aplicó al pulsarla');
   check(await page.locator('[data-suggest]').count()===0,'sugiere un cambio aun con la palabra correcta');
   if(hospital)check(await page.locator('#search-scopes [data-result-view="complementarios"] b').innerText()==='1','diabetes sin su ficha complementaria');
   await page.locator('#search').fill('DM2');
   if(hospital){
    check((await page.locator('#cards').innerText()).includes('Áreas de Salud'),'sin orientación para DM2');
    await page.locator('#topic-chips button:not([data-topic="all"])').first().click();
    check((await page.innerText('#cards')).includes('con estos filtros'),'H04 no distingue el tema sin coincidencias');
    await page.locator('#topic-chips [data-topic="all"]').click();
    check(await page.inputValue('#search')==='DM2'&&(await page.innerText('#cards')).includes('Áreas de Salud'),'H04 perdió la consulta');
    await page.fill('#search','diabetes tipo II');
    check(!(await page.locator('#cards .ficha-card').count())&&(await page.innerText('#cards')).includes('Áreas de Salud'),'orientación de primer nivel');
    await page.fill('#search','06-01-9.9');
    check(!(await page.locator('[data-suggest]').count()),'sugirió otro código');
    await page.fill('#search','15-04-1.0');
    check(!(await page.locator('#cards [data-id="15-04-1.0"]').count()),'15-04-1.0 en evaluación');
    await page.locator('#search-scopes [data-result-view="complementarios"]').click();
    check(/de apoyo/i.test(await page.innerText('#cards [data-id="15-04-1.0"]')),'15-04-1.0 sin rotular');
    await page.locator('#cards [data-open="15-04-1.0"]').click();
    await page.waitForSelector('#detail-modal .detail-title');
    check((await page.innerText('#detail-body')).includes('15-04-1.0'),'ficha abierta incorrecta');
    await page.goBack();
    await page.locator('#detail-modal').waitFor({state:'hidden'});
    await page.locator('#search-scopes [data-result-view="evaluacion"]').click();
    await page.locator('#search').fill('mamografía');
    check(!!(await page.locator('#cards [data-id="09-03-3.0"]').count()),'sin mamografía en evaluación');
   }else{
    check(await page.locator('#cards .ficha-card').count()===7,'evaluación DM2');
    check(await page.locator('#cards [data-id="06-01-2.1"]').count()===1,'vigente 2027');
    check(await page.locator('#cards [data-id="06-01-2.0"]').count()===0,'histórica en vigentes');
    await page.locator('#search-scopes [data-result-view="mr"]').click();
    check(await page.locator('#cards [data-id="06-01-2.0"]').count()===1,'histórica MR 2026');
    check(await page.locator('#cards [data-id="06-01-2.1"]').count()===0,'vigente en MR 2026');
    check((await page.locator('#search-scopes').innerText()).includes('2026'),'MR sin período en búsqueda');
    check(await page.evaluate(()=>usage.results.search===21),'total entre versiones DM2');
    await page.fill('#search','06-01-2.0');
    check((await page.innerText('#search-scopes')).includes('Versión histórica'),'06-01-2.0 sin aviso histórico');
    await page.fill('#search','DM2');
   }
   await page.locator('#cards .card-title-button').first().click();
   await page.waitForSelector('#detail-modal .detail-title');
   check(await page.evaluate(()=>getComputedStyle(document.querySelector('#detail-modal .detail-panel')).animationName==='none'),'ficha translúcida durante apertura');
   await targets('Ficha');
   await page.locator('#close-detail').click();
   await page.evaluate(()=>document.querySelector('button[data-view="codigos"]').click());
   for(const text of ['D50','CIE-10:D50','CIE-10: D50']){
    await page.locator('#code-search').fill(text);
    const count=await page.locator('#code-count').innerText();
    check(count.includes((hospital?6:7)+' referencias'),text+' → '+count);
   }
   await page.locator('#code-search').fill(hospital?'I21':'E11');
   await targets('CIE-10');
   await page.evaluate(()=>document.querySelector('button[data-view="fuentes"]').click());
   await page.waitForSelector('#view-fuentes:not(.hidden)');
   await page.locator('#install-help-btn').click();
   await page.waitForSelector('#install-modal:not(.hidden)');
   await targets('Guía de instalación');
   await page.locator('#close-install').click();
   await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   check(await page.evaluate(()=>{
    const button=document.querySelector('#back-to-start').getBoundingClientRect();
    const link=document.querySelector('.page-footer [data-feedback]').getBoundingClientRect();
    return !button.width||button.right<=link.left||button.left>=link.right||button.top>=link.bottom||button.bottom<=link.top;
   }),'el retorno tapa el enlace del pie de página');
   await targets('Fuentes');
   // Simulamos los bytes de la fuente. El motor PDF.js y los PDF institucionales no se solicitan.
   if(width===390){
    const result=await page.evaluate(async()=>{
     const api=window.EPSSDocumentViewer;
     if(!api.setCatalog)return {original:false};
     const data=new TextEncoder().encode('Solo datos simulados para la prueba');
     const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');
     const file='assets/simulacion.pdf',originalFetch=window.fetch;
     let calls=0;
     window.fetch=async url=>{
      if(String(url)!==new URL(file,document.baseURI).href)throw Error('Ruta de prueba inesperada');
      calls++;return new Response(data);
     };
     try{
      api.setCatalog([{file,sha256}]);
      await api.open(file);
      const enabled=()=>!document.querySelector('[data-doc-action="download"]').disabled;
      const first=enabled();
      api.close(false);
      await api.open(file+'#page=2');
      const second=enabled()&&calls===1;
      api.close(false);
      api.setCatalog([{file,sha256:'0'.repeat(64)}]);
      await api.open(file);
      const blocked=!enabled()&&calls===2&&document.querySelector('[data-doc-status]').textContent.includes('verificar');
      api.close(false);
      return {first,second,blocked};
     }finally{window.fetch=originalFetch;}
    });
    check(result.first&&result.second&&result.blocked,'reapertura o huella incorrecta en el visor '+JSON.stringify(result));
   }
   check(!errors.length,'error JS '+errors.join(' / '));
   await page.close();
  }
  assert.deepEqual(failures,[]);
  console.log('Interfaz verificada en Chromium a 320, 390, 1024 y 1280 px, sin acceso a la red.');
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
