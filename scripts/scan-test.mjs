import assert from 'node:assert/strict';
import { modulesFor } from '../test/barcode-fixture.js';

// Use real video frames and the production ZXing decoder. Only the camera
// and the catalog are fixtures. No public service calls during npm tests.
export async function testScanner(browser, url) {
  const ctx = await browser.newContext({viewport:{width:375,height:812}, isMobile:true, hasTouch:true, reducedMotion:'reduce'});
  const page = await ctx.newPage();
  const errors = [], calls = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.cameraStreams = [];
    window.pendingCamera = [];
    navigator.mediaDevices.getUserMedia = async constraints => {
      window.lastCameraConstraints = constraints;
      if (window.denyCamera) throw new DOMException('Test permission denied', 'NotAllowedError');
      if (window.deferCamera) await new Promise(resolve => window.pendingCamera.push(resolve));
      const c = document.createElement('canvas');
      c.width = 720; c.height = 1280;
      const pen = c.getContext('2d');
      const video = c.captureStream(12);
      const paint = () => {
        pen.fillStyle = 'white'; pen.fillRect(0,0,720,1280);
        pen.fillStyle = 'black';
        [...(window.bars || '')].forEach((bar,i) => { if (bar === '1') pen.fillRect(126+i*4,510,4,185); });
        if (video.getTracks()[0].readyState === 'live') requestAnimationFrame(paint);
      };
      paint();
      window.cameraStreams.push(video);
      return video;
    };
  });
  let mode = 'match', releaseLookup, holdStarted;
  await page.route('https://world.openfoodfacts.org/**', async route => {
    const req = route.request(), endpoint = new URL(req.url());
    calls.push(endpoint.pathname);
    assert.equal(endpoint.searchParams.get('product_type'),'all');
    assert.equal(req.method(),'GET');
    assert.ok(!req.headers().referer && !req.headers().cookie && !req.postData());
    if (mode === 'hold') {
      await new Promise(resolve => { releaseLookup = resolve; holdStarted?.(); });
      return route.fulfill({json:{product:{code:endpoint.pathname.split('/').pop(),product_name:'Late answer'}}}).catch(()=>{});
    }
    const code = endpoint.pathname.split('/').pop();
    await route.fulfill({status:mode==='match'?200:mode==='miss'?404:503,
      json:{product:{code,product_name:'Nail Polish Remover',brands:'Test Brand',product_type:'beauty'}}});
  });
  const feed = digits => page.evaluate(bits => window.bars = bits,digits ? modulesFor(digits) : '');
  const click = s => page.locator(s).click();
  const wait = s => page.locator(s).waitFor({state:'visible'});
  await page.goto(url); await click('#new-list');
  await page.fill('#list-form input[name=name]','Shopping');
  await click('#list-form button[type=submit]');
  const noCamera = () => page.waitForFunction(() => window.cameraStreams.every(s =>
    s.getTracks().every(t => t.readyState === 'ended')) && !document.querySelector('#scan-view').srcObject);
  const started = () => page.waitForFunction(() => !!document.querySelector('#scan-view').srcObject);
  const closed = () => page.locator('#scan-screen').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => window.cameraStreams.length), 0);
  await feed('');
  // Regression: the browser can return a camera stream even after Close.
  await page.evaluate(() => window.deferCamera = true);
  await click('#scan'); await page.waitForFunction(() => window.pendingCamera.length === 1);
  await click('#scan-close'); await closed();
  const initialCount = await page.evaluate(() => window.cameraStreams.length);
  await page.evaluate(() => { window.deferCamera = false; window.pendingCamera.shift()(); });
  await page.waitForFunction(count => window.cameraStreams.length > count, initialCount);
  await noCamera();
  // If the scanner opens again, a late result from the old request must
  // stop only its own stream, leaving the new scanner working.
  await page.evaluate(() => window.deferCamera = true);
  await click('#scan'); await page.waitForFunction(() => window.pendingCamera.length === 1);
  await click('#scan-close'); await closed();
  await page.evaluate(() => window.deferCamera = false);
  await click('#scan'); await started();
  await page.evaluate(() => { window.currentCamera = document.querySelector('#scan-view').srcObject; window.pendingCamera.shift()(); });
  await page.waitForFunction(() => window.cameraStreams.length >= 3);
  assert.ok(await page.evaluate(() => document.querySelector('#scan-view').srcObject === window.currentCamera &&
    window.cameraStreams.filter(s => s !== window.currentCamera).every(s => s.getTracks().every(t => t.readyState === 'ended'))));
  // Backgrounding and navigation both release the current camera.
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await noCamera();
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await started();
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await closed(); await noCamera();
  // Permission refusal is handled without activating another camera.
  await page.evaluate(() => window.denyCamera = true);
  await click('#scan'); await page.locator('#scan-say').filter({hasText:'camera was refused'}).waitFor();
  await noCamera(); await click('#scan-close'); await closed();
  await page.evaluate(() => window.denyCamera = false);
  assert.equal(await page.evaluate(() => window.lastCameraConstraints.audio), false);
  console.log('PASS scanner permissions, delayed camera cancellation, rapid close/reopen, background and pagehide track release');
  await feed('0012000161155'); await click('#scan'); await wait('#scan-found'); await noCamera();
  assert.equal(await page.textContent('#scan-found-name'),'Test Brand Nail Polish Remover');
  assert.deepEqual(calls,['/api/v3/product/0012000161155']);
  assert.ok(!(await page.textContent('#items')).includes('Nail Polish Remover'));
  await feed(''); await click('#scan-yes'); await page.waitForFunction(()=>document.querySelector('#items').textContent.includes('Nail Polish Remover'));
  mode='miss'; await feed('5000112637922'); await wait('#scan-name'); await noCamera();
  assert.match(await page.textContent('#scan-ask-note'),/No product/);
  await page.fill('#scan-name input','Discard this');
  await page.evaluate(() => {
    Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>355});
    Object.defineProperty(visualViewport,'offsetTop',{configurable:true,get:()=>44});
    visualViewport.dispatchEvent(new Event('resize'));
  });
  const bounds = await page.locator('#scan-close').boundingBox();
  assert.ok(bounds.y >= 44 && bounds.y + bounds.height <= 399);
  await click('#scan-close'); await closed(); await noCamera();
  assert.ok(!(await page.textContent('#items')).includes('Discard this'));
  await page.evaluate(() => {
    delete visualViewport.height; delete visualViewport.offsetTop;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await click('#scan'); await wait('#scan-name');
  await feed(''); await page.fill('#scan-name input','Favorite tea'); await click('#scan-name button[type=submit]');
  await page.waitForFunction(()=>document.querySelector('#items').textContent.includes('Favorite tea'));
  await click('#scan-close'); await page.reload(); await click('.list-card');
  await ctx.setOffline(true);
  await feed('5000112637922'); await click('#scan'); await wait('#scan-found');
  assert.equal(await page.textContent('#scan-found-name'),'Favorite tea');
  await feed('3017624010701'); await click('#scan-no'); await wait('#scan-name');
  assert.match(await page.textContent('#scan-ask-note'),/offline/);
  assert.equal(calls.length,3);
  await click('#scan-close'); await ctx.setOffline(false); mode='error';
  await click('#scan'); await wait('#scan-name');
  assert.match(await page.textContent('#scan-ask-note'),/unavailable/);
  assert.equal(calls.length,4); await click('#scan-close'); await noCamera();
  mode='hold'; const held = new Promise(resolve => holdStarted = resolve); await click('#scan');
  await held;
  await page.locator('#scan-say').filter({hasText:'Looking that up'}).waitFor();
  await noCamera();
  await click('#scan-close'); await closed(); await noCamera();
  assert.equal(calls.length,5);
  releaseLookup?.();
  await page.waitForTimeout(200);
  assert.ok(await page.locator('#scan-screen').isHidden());
  assert.ok(!(await page.textContent('#items')).includes('Late answer'));
  console.log('PASS X dismisses unknown-item keyboard form and pending catalog lookup without saving');
  assert.deepEqual(errors,[]); await ctx.close();
  console.log('PASS camera simulation, UPC and EAN, automatic product match, confirmation, unknown item, offline memory and outages');
}
