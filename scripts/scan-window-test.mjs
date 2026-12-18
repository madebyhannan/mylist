import assert from 'node:assert/strict';
import { modulesFor } from '../test/barcode-fixture.js';

// Real frames enter the real bundled decoder in both browser engines.
// The hardware camera and catalog transport are simulated; no real products
// or user data are transmitted. WebKit's canvas stream supplies pixels.
export async function testScanWindow(browser, url) {
  const ctx = await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page = await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.testStreams=[];
    window.lookupURLs=[];
    const originalFetch=window.fetch;
    window.fetch=(u,o)=>{
      if(!String(u).startsWith('https://world.openfoodfacts.org/'))return originalFetch(u,o);
      window.lookupURLs.push(String(u));
      return Promise.resolve(new Response(JSON.stringify({product:{code:new URL(u).pathname.split('/').pop(),product_name:'Test item',product_type:window.scanFixture.productType}}),{headers:{'Content-Type':'application/json'}}));
    };
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
      const {width,height,x,y,moduleWidth,barHeight,bits}=window.scanFixture;
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const pen=canvas.getContext('2d'),stream=canvas.captureStream(12);
      const paint=()=>{
        pen.fillStyle='white';pen.fillRect(0,0,width,height);
        pen.fillStyle='black';[...bits].forEach((bar,i)=>{if(bar==='1')pen.fillRect(x+i*moduleWidth,y,moduleWidth,barHeight)});
        if(stream.getTracks()[0].readyState==='live')requestAnimationFrame(paint);
      };
      paint();window.testStreams.push(stream);return stream;
    }}});
  });
  try {
    await page.goto(url);
    await page.click('#new-list');await page.fill('#list-form input[name=name]','Scan window test');await page.click('#list-form button[type=submit]');
    const fixtures=[
      {label:'small landscape UPC',productType:'beauty',code:'0012000161155',width:1280,height:720,x:523,y:305,moduleWidth:2,barHeight:55},
      {label:'portrait EAN',productType:'food',code:'3017624010701',width:720,height:1280,x:126,y:510,moduleWidth:4,barHeight:185},
    ];
    for(const {label,code,...spec} of fixtures){
      await page.evaluate(f=>window.scanFixture=f,{...spec,bits:modulesFor(code)});
      await page.click('#scan');
      await page.locator('#scan-found').waitFor({state:'visible',timeout:10000});
      assert.equal(await page.textContent('#scan-found-name'),'Test item');
      const credit = page.locator('#scan-credit');
      const summary = credit.locator('summary');
      const credits = credit.locator('#scan-credit-links');
      assert.equal(await summary.locator('span').first().textContent(),'That’s the name on the packet.');
      assert.equal(await credit.getAttribute('open'),null);
      assert.ok(!(await credits.isVisible()),'source is not displayed until requested');
      assert.ok(await summary.evaluate(e=>e.getBoundingClientRect().height <= 25),'confirmation fits one line');
      await summary.click();
      await credits.waitFor({state:'visible'});
      assert.equal(await credits.locator('a').first().textContent(), spec.productType==='beauty'?'Open Beauty Facts':'Open Food Facts');
      assert.equal(await credits.locator('a').first().getAttribute('href'), spec.productType==='beauty'?'https://world.openbeautyfacts.org/':'https://world.openfoodfacts.org/');
      assert.equal(await credits.locator('a').last().getAttribute('href'),'https://opendatacommons.org/licenses/odbl/1-0/');
      await summary.click();
      assert.ok(!(await credits.isVisible()));
      const result=await page.evaluate(()=>({url:window.lookupURLs.at(-1),stopped:window.testStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))}));
      assert.equal(new URL(result.url).pathname.split('/').pop(),code);assert.ok(result.stopped);
      await page.click('#scan-close');await page.locator('#scan-screen').waitFor({state:'hidden'});
      console.log('PASS scan guide native pixels, '+label+', lookup code and camera release');
    }
    assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
}
