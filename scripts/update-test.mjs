import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium, webkit } from 'playwright';

const dist = resolve('dist');
const prior = process.env.PREVIOUS_DIST || process.env.R3_DIST;
const previous = prior && resolve(prior);
const [, version, revision, original] = (await readFile(resolve(dist,'version.txt'),'utf8')).trim().split(' ');
const base = {hash:original,revision:Number(revision.slice(1)),version};
const future = [1,2,3].map(i=>({hash:'aaaaaaaaaaaaaaa'+i,revision:base.revision+i,version:version.replace(/\d+$/,n=>String(Number(n)+i))}));
let legacy=Boolean(previous), latest=base, stalePointer=false, badPointer=false, rejectShell=false, refuseRequests=false;
const priorVersion=previous && (await readFile(resolve(previous,'version.txt'),'utf8')).trim();
const requests=[];
const releases=[base,...future];
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
  if(refuseRequests)return req.socket.destroy();
  try{
    const u=new URL(req.url,'http://localhost');
    if(!/^\/mylist\/[\w.-]*$/.test(u.pathname)) throw Error();
    const name=u.pathname.split('/').pop()||'index.html';
    requests.push({name,query:u.search});
    let data;
    if(legacy) data=await readFile(resolve(previous,name));
    else if(name==='version.txt') {
      const r=u.searchParams.has('check')&&!stalePointer?latest:base;
      data=u.searchParams.has('check')&&badPointer?'not a release':('MyList '+r.version+' R'+r.revision+' '+r.hash+'\n');
    } else if((name==='index.html'||name==='sw.js')&&previous&&name==='index.html') {
      // CDN still has a cached previous homepage. Stable worker is the current build.
      data=await readFile(resolve(previous,'index.html'));
    } else {
      const match=/-([a-f0-9]{16})\.(?:js|css|html)$/.exec(name);
      const r=match?releases.find(x=>x.hash===match[1]):base;
      if(!r)throw Error();
      if(rejectShell&&name==='index-'+latest.hash+'.html')throw Error();
      const source=name.replace(r.hash,original);
      data=await readFile(resolve(dist,source));
      if(name.includes('index')&&name.endsWith('.html')||name.startsWith('sw')&&name.endsWith('.js'))
        data=data.toString().replaceAll(original,r.hash).replaceAll(base.version,r.version).replaceAll('R'+base.revision,'R'+r.revision);
    }
    res.writeHead(200,{'Content-Type':types[extname(name)]||'application/octet-stream','Cache-Control':'max-age=600'});res.end(data);
  } catch {res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/mylist/';
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try {
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:375,height:812},reducedMotion:'reduce'});
  const p=await ctx.newPage();p.setDefaultTimeout(35000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const waitBuild=async r=>{
    await p.waitForFunction(h=>document.querySelector('script[type=module]')?.src.includes(h)&&!!navigator.serviceWorker.controller,r.hash);
    await p.locator('#lists-screen').waitFor();
    await p.locator('.list-card').click();
    await p.getByRole('button',{name:'Cross off Milk',exact:true}).waitFor();
    assert.ok((await p.locator('#version-note').textContent()).includes('R'+r.revision));
  };
  const wake=()=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const pull=()=>p.evaluate(()=>{
    const send=(type,y)=>document.body.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{touches:[{clientX:80,clientY:y}]}));
    send('touchstart',40);send('touchmove',70);send('touchmove',170);send('touchend',170);
  });
  const settings=async()=>{
    if(await p.locator('#back').isVisible())await p.click('#back');
    await p.locator('[data-tab=settings]').click();
    await p.locator('#check-update').waitFor();
  };
  await p.goto(url);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.click('#new-list');await p.fill('#list-form input[name=name]','Groceries');await p.click('#list-form button[type=submit]');
  await p.fill('#item-name','Milk');await p.click('#add-button');await p.getByRole('button',{name:'Cross off Milk'}).waitFor();
  if(legacy) {
    legacy=false;
    if (Number(priorVersion.match(/ R(\d+) /)[1]) >= 6) {
      // Verify the actual update control used on an already installed R6+ app.
      await settings();
      await p.click('#check-update');
    } else {
    await p.evaluate(()=>new Promise(resolve=>{
      navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(true),{once:true});
      window.dispatchEvent(new Event('pageshow'));
    })).catch(()=>{});
    // The legacy controllerchange listener may already be navigating.
    // An aborted manual reload is expected if that navigation wins.
    if (!(await p.locator('script[type=module]').getAttribute('src').catch(()=>''))?.includes(base.hash)) {
      await p.reload().catch(e=>{if(!/ERR_ABORTED|interrupted by another navigation/i.test(e.message))throw e;});
    }
    }
    await waitBuild(base);
    console.log('PASS '+priorVersion+' → R'+base.revision+' with stale homepage, existing list and Milk');
  }
  // Let initial check settle. A real Settings check uses the fresh pointer.
  await p.waitForFunction(()=>document.getElementById('update-status')?.textContent.includes('up to date'));
  latest=future[0]; await pull();await waitBuild(latest);
  assert.ok(requests.some(r=>r.name==='version.txt'&&r.query.includes('check=')));
  assert.ok(requests.some(r=>r.name==='sw-'+latest.hash+'.js'));
  assert.ok(requests.some(r=>r.name==='index-'+latest.hash+'.html'));
  assert.equal(new URL(p.url()).pathname,'/mylist/');
  console.log('PASS pull checks uncached pointer, immutable worker and shell; canonical URL + stored item preserved despite stale stable files');
  await p.waitForFunction(()=>document.getElementById('update-status')?.textContent.includes('up to date'));
  // Delayed/wrong pointer must not downgrade the current installation.
  await settings();stalePointer=true;await p.click('#check-update');
  await p.waitForFunction(()=>document.getElementById('update-status')?.textContent.includes('catching up'));
  assert.ok((await p.locator('#version-note').textContent()).includes('R'+future[0].revision));
  stalePointer=false;
  badPointer=true;await p.click('#check-update');await p.waitForFunction(()=>document.getElementById('update-status')?.textContent.includes('Retrying'));
  assert.ok((await p.locator('#version-note').textContent()).includes('R'+future[0].revision));
  badPointer=false;latest=future[1];
  // Recover automatically, no second refresh needed.
  await waitBuild(latest);
  console.log('PASS stale pointer never downgrades; malformed pointer reports failure and automatic retry installs R'+future[1].revision);
  await p.waitForFunction(()=>document.getElementById('update-status')?.textContent.includes('up to date'));
  // A failed install must leave the last complete shell active.
  latest=future[2];rejectShell=true;await settings();await p.click('#check-update');
  await p.waitForFunction(()=>document.getElementById('update-status')?.textContent.includes('Retrying'),null,{timeout:40000});
  assert.ok((await p.locator('#version-note').textContent()).includes('R'+future[1].revision));
  await p.locator('[data-tab=lists]').click();await p.locator('.list-card').click();
  await p.getByRole('button',{name:'Cross off Milk'}).waitFor();
  rejectShell=false;
  console.log('PASS failed new shell installation retains current list and version');
  // Do not interrupt unsaved text, rename or scanner. A completed worker
  // installed by another tab also must not reload a busy client.
  await p.fill('#item-name','Unsaved text');latest=future[2];await wake();await pull();
  assert.equal(await p.inputValue('#item-name'),'Unsaved text');
  assert.ok((await p.locator('#version-note').textContent()).includes('R'+future[1].revision));
  await p.fill('#item-name','');await p.click('#shopping-menu-button');await p.click('#rename-list');
  await p.fill('#rename-form input','Unsaved rename');await wake();assert.equal(await p.inputValue('#rename-form input'),'Unsaved rename');
  await p.click('#rename-form [data-close]');
  await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new Error('test camera unavailable')};});
  await p.click('#scan');await p.locator('#scan-say').filter({hasText:'wouldn’t open'}).waitFor();
  await wake();assert.ok(await p.locator('#scan-screen').isVisible());
  await p.click('#scan-close');await waitBuild(latest);
  console.log('PASS no reload during draft, rename, scanner; automatic safe update after closing');
  await p.waitForFunction(()=>document.getElementById('update-status')?.textContent.includes('up to date'));
  if(process.env.WEBKIT)refuseRequests=true;else await ctx.setOffline(true);
  await p.reload();await waitBuild(latest);
  assert.deepEqual(errors,[]);
  console.log('PASS offline reopening retains Milk; no JavaScript errors');
}finally{await browser.close();server.close()}
