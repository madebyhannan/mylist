import { testShopping } from './shopping-test.mjs';
import { testScanner } from './scan-test.mjs';
import { testScanWindow } from './scan-window-test.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, webkit } = createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const dist = resolve('dist');
const source = resolve('src');
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.txt':'text/plain'};
// Playwright #42775: WebKit offline emulation blocks even service-worker responses.
// Refuse every request at the origin instead. Keep Chromium fully offline.
let refuseRequests = false;
const server = createServer(async (req,res) => {
  if (refuseRequests) return req.socket.destroy();
  try {
    const url = new URL(req.url,'http://localhost');
    if (!url.pathname.startsWith('/mylist/')) {res.writeHead(404);res.end();return;}
    const testSource = url.pathname.startsWith('/mylist/__test/src/');
    const base = testSource ? source : dist;
    const path = resolve(base, '.' + url.pathname.slice(testSource ? '/mylist/__test/src'.length : '/mylist'.length));
    if (!(path === base || path.startsWith(base + '/'))) throw new Error('outside');
    const file = (await stat(path)).isDirectory() ? resolve(path,'index.html') : path;
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});
    res.end(await readFile(file));
  } catch {res.writeHead(404);res.end();}
});
await new Promise(r => server.listen(0,'127.0.0.1',r));
const url = 'http://127.0.0.1:' + server.address().port + '/mylist/';
let browser;
try {
  browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless:true,args:['--no-sandbox'] });
  console.log(process.env.WEBKIT ? 'WebKit' : 'Chromium',browser.version(),'Playwright', (await import('node:module')).createRequire(import.meta.url)('playwright/package.json').version);
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,acceptDownloads:true,reducedMotion:'reduce'});
  const page=await context.newPage();
  const errors=[], external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:')) external.push(r.url())});
  const waitVisible=async selector=>page.locator(selector).waitFor({state:'visible'});
  const click=async selector=>page.locator(selector).click();
  const hasText=async (selector,pattern)=>{await page.locator(selector).filter({hasText:pattern}).waitFor();};
  const add=async name=>{await page.locator('#item-name').fill(name);await click('#add-button');await page.getByRole('button',{name:'Cross off '+name,exact:true}).waitFor();};
  const open=async name=>{await page.getByRole('button',{name:new RegExp('^'+name+',')}).click();await hasText('#list-title',name);};
  const create=async (name,grocery=true)=>{await click('#new-list');await page.locator('#list-form input[name=name]').fill(name);if(!grocery)await page.locator('#list-form input[name=aisles]').uncheck();await page.getByRole('button',{name:'Create list',exact:true}).click();await hasText('#list-title',name);};
  await page.goto(url); await waitVisible('#lists-screen'); await hasText('#lists','Create a list to get started');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const manifest=await page.evaluate(async()=>await (await fetch('./manifest.webmanifest')).json());assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'./');
  console.log('PASS clean startup, no account, scoped service worker, install manifest');
  await create('Weekly groceries');
  await add('Apples');await add('Milk');
  await hasText('#items','Produce');await hasText('#items','Dairy & Eggs');
  await page.getByRole('button',{name:'Edit Milk',exact:true}).click();
  await page.locator('#edit-form input[name=quantity]').fill('2');
  await page.locator('#edit-form input[name=packageSize]').fill('1 gallon');
  await page.locator('#edit-form button[type=submit]').click();await hasText('#items','1 gallon');
  await page.getByRole('button',{name:'Cross off Apples',exact:true}).dblclick();await hasText('#remaining','1 of 2 remaining');
  await click('#undo');await hasText('#remaining','2 of 2 remaining');
  await page.getByRole('button',{name:'Cross off Apples',exact:true}).dblclick();await hasText('#remaining','1 of 2 remaining');
  await click('#visibility');await hasText('#items','Crossed off');
  await mkdir('docs/screenshots',{recursive:true});
  await page.screenshot({path:'docs/screenshots/shopping-light.png',fullPage:true});
  console.log('PASS create, add, categorization, quantities, double tap, Undo, crossed-off view');
  await page.reload();await waitVisible('#lists-screen');await open('Weekly groceries');
  await hasText('#remaining','1 of 2 remaining');await hasText('#items','1 gallon');await hasText('#items','Crossed off');
  console.log('PASS real IndexedDB and preferences survive reload');
  await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.querySelector('meta[name=theme-color]').content==='#000000');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector(".tile")).backgroundColor==="rgb(28, 28, 30)");
  await page.screenshot({path:'docs/screenshots/shopping-dark.png',fullPage:true});
  if (process.env.WEBKIT) refuseRequests=true; else await context.setOffline(true);
  await page.reload();await waitVisible('#lists-screen');await open('Weekly groceries');await add('Bananas');
  await click('#shopping-menu-button');await click('#menu-clear-done');await hasText('#remaining','2 of 2 remaining');
  await click('#undo');await hasText('#remaining','2 of 3 remaining');
  await click('#back');await waitVisible('#lists-screen');
  await create('Weekend errands',false);await add('Picture hooks');assert.equal(await page.locator('#scan').isVisible(),false);
  await click('#back');await waitVisible('#lists-screen');
  await page.locator('#search').fill('weekend');assert.equal(await page.locator('.list-card').count(),1);await page.locator('#search').fill('');
  await page.locator('[data-tab=settings]').click();await waitVisible('#settings-screen');
  const checkSettingsLayout=async p=>{
    assert.deepEqual(await p.locator('#settings-screen > h3').evaluateAll(els=>els.map(el=>el.id)), ['settings-shopping','settings-data','settings-about']);
    assert.deepEqual(await p.locator('[aria-labelledby="settings-data"] > button').evaluateAll(els=>els.map(el=>el.id)), ['export-backup','import-backup','install-help','check-update']);
    assert.equal(await p.locator('[aria-labelledby="settings-shopping"] > .settings-row').count(),3);
    assert.equal(await p.locator('#settings-screen .settings-note').count(),0);
    assert.equal(await p.locator('#privacy-dialog').isVisible(),false);
    await p.click('#privacy-help');await p.locator('#privacy-dialog').waitFor();
    assert.match(await p.locator('#privacy-dialog').innerText(),/Lists stay on this device/);
    assert.match(await p.locator('#privacy-dialog').innerText(),/Camera images stay on this device/);
    assert.equal(await p.locator('#privacy-dialog a').count(),5);
    assert.equal(await p.locator('#privacy-dialog a').last().getAttribute('href'),'https://opendatacommons.org/licenses/odbl/1-0/');
    await p.locator('#privacy-dialog [data-close]').click();await p.locator('#privacy-dialog').waitFor({state:'hidden'});
    await p.evaluate(()=>window.scrollTo(0,0));
  };
  await checkSettingsLayout(page);
  await page.screenshot({path:'docs/screenshots/settings-dark.png',fullPage:true});
  console.log('PASS ordered Settings groups, privacy sheet content, license links and dismissal in dark mode');
  assert.equal(await page.locator('#double-tap').isChecked(),true);
  await page.locator('#double-tap').uncheck();
  const dl=page.waitForEvent('download',{timeout:10000});await click('#export-backup');const download=await dl;
  const backup=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(backup.data.lists.length,2);assert.equal(backup.data.items.length,4);assert.equal(backup.preferences.tapMode,'single');
  const bad=structuredClone(backup);bad.data.items[0].listId='missing';
  await page.locator('#backup-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
  await hasText('#settings-error','not a valid MyList backup');
  assert.equal(await page.locator('#restore-dialog').isVisible(),false);
  const good=structuredClone(backup);good.data.lists[0].name='Restored groceries';good.data.lists[0].store='Restored groceries';
  await page.locator('#backup-file').setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(good))});
  await waitVisible('#restore-dialog');await click('#restore-go');await hasText('#settings-error','Backup restored.');
  await page.reload();await waitVisible('#lists-screen');await open('Restored groceries');await hasText('#remaining','2 of 3 remaining');
  console.log('PASS offline reload, offline edits, clear and Undo, general list, search, settings, backup export, reject malformed backup, valid restore and offline persistence');
  // Test independent browser storage and narrow layout, with no inherited fixtures.
  if (process.env.WEBKIT) refuseRequests=false; else await context.setOffline(false);
  const isolated=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,colorScheme:'light',reducedMotion:'reduce'});
  const narrow=await isolated.newPage();await narrow.goto(url);await narrow.locator('#lists-screen').waitFor({state:'visible'});
  assert.match(await narrow.locator('#lists').innerText(),/Create a list/);
  assert.equal(await narrow.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await narrow.locator('#new-list').click();await narrow.locator('#list-form input[name=name]').fill('Narrow list');await narrow.locator('#list-form button[type=submit]').click();await narrow.locator('#item-name').waitFor({state:'visible'});
  await narrow.locator('#item-name').fill('Tomatoes');await narrow.locator('#add-button').click();await narrow.getByRole('button',{name:'Cross off Tomatoes'}).waitFor();
  assert.equal(await narrow.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await narrow.screenshot({path:'docs/screenshots/shopping-320.png',fullPage:true});
  await narrow.locator('#back').click();await narrow.locator('[data-tab=settings]').click();
  await narrow.locator('#settings-screen').waitFor();
  await checkSettingsLayout(narrow);
  assert.equal(await narrow.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await narrow.screenshot({path:'docs/screenshots/settings-light-320.png'});
  console.log('PASS compact Settings and privacy sheet at 320px in light mode');
  await isolated.close();
  console.log('PASS fresh isolated profile, 320px layout, no shared records');
  // Simulate the visual viewport of an installed phone app with keyboard
  // open while retaining its full layout viewport. Not a native iOS test.
  const keyboard=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const kp=await keyboard.newPage();
  await kp.goto(url);await kp.locator('#lists-screen').waitFor();
  const setVisual=async (height,top=0)=>kp.evaluate(({height,top})=>{
    Object.defineProperties(window.visualViewport,{height:{configurable:true,get:()=>height},offsetTop:{configurable:true,get:()=>top}});
    window.visualViewport.dispatchEvent(new Event('resize'));
  },{height,top});
  const keyboardBounds=async (id,height,top=0)=>{
    await setVisual(height,top);
    await kp.waitForFunction(()=>document.documentElement.classList.contains('sheet-viewport-reduced'));
    const result=await kp.locator(id).evaluate((sheet)=>{
      const rect=sheet.getBoundingClientRect(), actions=sheet.querySelector('.actions').getBoundingClientRect();
      const fields=sheet.querySelector('.form-fields');
      return {top:rect.top,bottom:rect.bottom,actionsTop:actions.top,actionsBottom:actions.bottom,scrollable:fields.scrollHeight>fields.clientHeight};
    });
    assert.ok(result.top>=top-1 && result.bottom<=top+height+1,JSON.stringify(result));
    assert.ok(result.actionsTop>=top && result.actionsBottom<=top+height-5,JSON.stringify(result));
    return result;
  };
  await kp.setViewportSize({width:375,height:812});
  await kp.locator('#new-list').click();
  await kp.locator('#list-form input[name=name]').fill('Costco');
  const checkPicker = async (id, full) => {
    const geometry = await kp.locator(id).evaluate(sheet => {
      const rect = s => sheet.querySelector(s).getBoundingClientRect();
      return {
        store: getComputedStyle(sheet.querySelector('label')).rowGap,
        icon: rect('.icon-grid').top - rect('legend').bottom,
        clearance: rect('.form-fields').bottom - rect('.icon-grid').bottom,
        targets: [...sheet.querySelectorAll('.icon-pick')].every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
        fits: sheet.scrollWidth <= sheet.clientWidth
      };
    });
    assert.equal(geometry.store, '6px');
    assert.equal(geometry.icon, 6);
    assert.ok(geometry.targets && geometry.fits && (!full || geometry.clearance >= -0.1), JSON.stringify(geometry));
  };
  for (const [height,top] of [[392,51],[355,44],[320,20],[280,44]]) {
    const bounds = await keyboardBounds('#list-dialog',height,top);
    await checkPicker('#list-dialog',height >= 320);
    assert.equal(bounds.scrollable,height < 355);
  }
  await kp.locator('#list-dialog .form-fields').evaluate(f => f.scrollTop = f.scrollHeight);
  assert.ok(await kp.locator('#list-dialog').evaluate(s =>
    s.querySelector('.sheet-switch').getBoundingClientRect().bottom <= s.querySelector('.actions').getBoundingClientRect().top));
  await kp.locator('#list-dialog .form-fields').evaluate(f => f.scrollTop = 0);
  await keyboardBounds('#list-dialog',392,51);
  await kp.screenshot({path:'docs/screenshots/new-list-keyboard-simulated.png'});
  await kp.locator('#list-dialog .icon-pick').nth(1).click();
  await kp.locator('#list-form input[name=aisles]').uncheck();
  await kp.locator('#list-form button[type=submit]').click();await kp.locator('#item-name').waitFor();
  await kp.setViewportSize({width:390,height:844});
  await setVisual(844);await kp.waitForFunction(()=>!document.documentElement.classList.contains('sheet-viewport-reduced'));
  await kp.locator('#shopping-menu-button').click();await kp.locator('#rename-list').click();
  await kp.locator('#rename-form input[name=name]').fill('Costco weekend');
  await keyboardBounds('#rename-dialog',355,44);
  await checkPicker('#rename-dialog',true);
  await kp.locator('#rename-form button[type=submit]').click();await kp.locator('#list-title').filter({hasText:'Costco weekend'}).waitFor();
  await setVisual(844);await kp.locator('#item-name').fill('Milk');await kp.locator('#add-button').click();
  await kp.getByRole('button',{name:'Edit Milk',exact:true}).click();
  await kp.emulateMedia({colorScheme:'dark'});
  await kp.locator('#edit-form input[name=quantity]').fill('2');
  await keyboardBounds('#edit-dialog',310,24);
  await kp.locator('#edit-form button[type=submit]').click();await setVisual(844);
  await kp.locator('#items').filter({hasText:'Milk'}).waitFor();
  await kp.reload();await kp.getByRole('button',{name:/^Costco weekend,/}).click();await kp.getByRole('button',{name:'Cross off Milk'}).waitFor();
  await keyboard.close();
  console.log('PASS simulated mobile keyboard: new, rename and edit forms stay inside visual viewport; actions accessible, fields scroll, edits persist after reload');
  // Direct real IndexedDB contract, without mocks or the app's UI guardrails.
  const contract=await browser.newContext();const cp=await contract.newPage();await cp.goto(url);await cp.locator('#lists-screen').waitFor();
  const evidence=await cp.evaluate(async()=>{
    const {connect}=await import('./__test/src/local-store.js');const a=await connect(),b=await connect();
    const list=await a.createList({name:'Contract',store:'Contract',type:'Grocery',icon:'cart'});
    await a.saveItem(null,{listId:list,name:'Pears',category:'Produce',done:false},'Produce');
    let state=await b.snapshot();const item=state.items[0];const initial=JSON.stringify(state);
    let rejected=false;try{await a.saveItem(item.id,{listId:'invalid',quantity:'x'.repeat(21)},'Produce')}catch{rejected=true}
    const unchanged=JSON.stringify(await b.snapshot())===initial;
    const mark=await a.setDone(item.id,false,true,'');
    const stale=await b.setDone(item.id,false,true,'');
    const current=(await b.snapshot()).items[0];
    await a.deleteList(list);const after=await b.snapshot();
    a.close();b.close();
    return {rejected,unchanged,marked:!!mark,stale:stale===null,done:current.done,cascade:after.lists.length===0&&after.items.length===0,history:after.history.length===1};
  });
  assert.deepEqual(evidence,{rejected:true,unchanged:true,marked:true,stale:true,done:true,cascade:true,history:true});await contract.close();
  console.log('PASS real storage contract: rejected malformed write with atomic rollback, stale checkout rejected, durable checkout, cascade deletion, history retained');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS no JavaScript errors and zero external network requests');
  await context.close();
  await testScanWindow(browser, url);
  if (!process.env.WEBKIT) await testScanner(browser, url);
  await testShopping(browser,url);
} finally {await browser?.close();await new Promise(r=>server.close(r));}
