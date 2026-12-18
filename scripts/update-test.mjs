import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium, webkit } from 'playwright';

const dist = resolve('dist');
const prior = process.env.PREVIOUS_DIST || process.env.R3_DIST;
const previous = prior && resolve(prior);
const original = (await readFile(resolve(dist,'version.txt'),'utf8')).trim().split(' ').at(-1);
let old = Boolean(previous), revision = original;
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.txt':'text/plain'};
// Simulate future releases in memory. Different asset names and worker cache
// keys let the browser perform a real update without changing the build.
// Playwright #42775: WebKit offline emulation blocks even service-worker responses.
// Refuse every request at the origin instead. Keep Chromium fully offline.
let refuseRequests = false;
const server = createServer(async(req,res) => {
  if (refuseRequests) return req.socket.destroy();
  try {
    const path = new URL(req.url,'http://localhost').pathname;
    if (!/^\/mylist\/[\w.-]*$/.test(path)) throw Error();
    const name = path.split('/').pop() || 'index.html';
    let data = await readFile(resolve(old ? previous : dist, old ? name : name.replace(revision,original)));
    if (!old && ['sw.js','index.html','version.txt'].includes(name)) data = data.toString().replaceAll(original,revision);
    res.writeHead(200,{'Content-Type':types[extname(name)],'Cache-Control':'no-cache'});res.end(data);
  } catch { res.writeHead(404);res.end(); }
});
await new Promise(r => server.listen(0,'127.0.0.1',r));
const url = 'http://127.0.0.1:'+server.address().port+'/mylist/';
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try {
  const ctx = await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:375,height:812},reducedMotion:'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(12000);
  const errors=[]; p.on('pageerror', e=>errors.push(e.message));
  const waitBuild = async hash => {
    await p.waitForFunction(h=>document.querySelector('script[type=module]')?.src.includes(h) && !!navigator.serviceWorker.controller,hash);
    await p.locator('#lists-screen').waitFor();
    await p.locator('.list-card').click();
    await p.getByRole('button',{name:'Cross off Milk',exact:true}).waitFor();
  };
  const wake = () => p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const pull = () => p.evaluate(()=>{
    const send = (type,y)=>document.body.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{touches:[{clientX:80,clientY:y}]}));
    send('touchstart',40);send('touchmove',70);send('touchmove',170);send('touchend',170);
  });
  await p.goto(url);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.click('#new-list');await p.fill('#list-form input[name=name]','Groceries');await p.click('#list-form button[type=submit]');
  await p.fill('#item-name','Milk');await p.click('#add-button');await p.getByRole('button',{name:'Cross off Milk'}).waitFor();
  if (old) {
    old=false;
    await p.evaluate(()=>new Promise(resolve=>{
      navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(true),{once:true});
      window.dispatchEvent(new Event('pageshow'));
    }));
    await p.reload();await waitBuild(original);
    console.log('PASS previous worker replaced, current build reopens with existing list and Milk');
  }
  revision='aaaaaaaaaaaaaaa1';
  await wake(); await waitBuild(revision);
  console.log('PASS visible app updates automatically, stored item survives');
  revision='aaaaaaaaaaaaaaa2';
  await pull(); await waitBuild(revision);
  console.log('PASS pull to refresh loads a newer cached app');
  await p.fill('#item-name','Unsaved text');
  revision='aaaaaaaaaaaaaaa3';
  await p.evaluate(()=>new Promise(resolve=>{
    navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(true),{once:true});
    navigator.serviceWorker.ready.then(reg=>reg.update());
  }));
  await wake();await pull();
  assert.equal(await p.inputValue('#item-name'),'Unsaved text');
  await p.fill('#item-name',''); await p.click('#shopping-menu-button'); await p.click('#rename-list');
  await p.fill('#rename-form input','Unsaved rename');await wake();
  assert.equal(await p.inputValue('#rename-form input'),'Unsaved rename');
  await p.click('#rename-form [data-close]');
  await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new Error('test camera unavailable')};});
  await p.click('#scan');await p.locator('#scan-say').filter({hasText:'wouldn’t open'}).waitFor();
  await p.evaluate(()=>window.dispatchEvent(new Event('pageshow'))); await p.locator('#scan-screen').waitFor();
  await p.click('#scan-close');
  await p.waitForFunction(()=>!document.body.dataset.pullState); await pull();await waitBuild(revision);
  if (process.env.WEBKIT) refuseRequests=true; else await ctx.setOffline(true);
  await p.reload();await waitBuild(revision);
  assert.deepEqual(errors,[]);
  console.log('PASS draft, rename, scanner defer ready update, safe pull applies it, offline reopen');
} finally {await browser.close();server.close();}
