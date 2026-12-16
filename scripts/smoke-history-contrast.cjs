'use strict';
// Prueba local con Playwright. No envía datos de uso ni necesita red.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const dist=path.resolve(__dirname,'../dist');
const history=JSON.parse(fs.readFileSync(path.join(dist,'assets/catalogo.json'),'utf8')).archivedItems;
async function main(){
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},colorScheme:'dark',serviceWorkers:'block',reducedMotion:'reduce'});
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const file=path.resolve(dist,url.pathname==='/'?'index.html':url.pathname.slice(1));
      if(url.origin!=='https://demo.test'||!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
      return route.fulfill({path:file});
    });
    await page.goto('https://demo.test/');
    await page.waitForSelector('#cards .ficha-card');
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    for(const item of history){
      await page.locator('#search').fill(item.id);
      await page.locator('#search-scopes [data-open="'+item.id+'"]').click();
      const notice=page.locator('#detail-modal .notice.small');
      await notice.waitFor();
      assert.equal(await notice.locator('button[data-open]').getAttribute('data-open'),item.replacedBy);
      const ratios=await notice.evaluate(box=>{
        const rgba=raw=>raw.match(/[\d.]+/g).map(Number);
        const luminance=rgb=>rgb.map(n=>n/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
          .reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
        const blend=(rgb,bg)=>bg.map((v,i)=>rgb[i]*(rgb[3]??1)+v*(1-(rgb[3]??1)));
        return ['b','p','button[data-open]'].map(selector=>{
          const el=box.querySelector(selector);
          if(!el||!el.getClientRects().length)return 0;
          const stack=[];
          for(let n=el;n;n=n.parentElement)stack.unshift(rgba(getComputedStyle(n).backgroundColor));
          const bg=stack.reduce((color,next)=>blend(next,color),[255,255,255]);
          const fg=blend(rgba(getComputedStyle(el).color),bg);
          const a=luminance(fg),b=luminance(bg);
          return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        });
      });
      console.log(item.id,ratios.map(value=>value.toFixed(2)).join(' / '));
      assert.ok(ratios.every(value=>value>=4.5),item.id+' requiere contraste mínimo de 4,5');
      await page.locator('#close-detail').click();
      await page.waitForSelector('#close-detail',{state:'hidden'});
      await page.waitForFunction(()=>!location.hash.includes('ficha='));
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
