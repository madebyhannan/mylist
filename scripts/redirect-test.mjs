import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const old=process.env.R1_DIST ? resolve(process.env.R1_DIST) : null;
const dist=resolve('dist');
let version=old||dist, rejectRoot=false;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');if(!url.pathname.startsWith('/mylist/')){res.writeHead(404);res.end();return;}
  if(url.pathname==='/mylist/index.html'){res.writeHead(302,{Location:'/mylist/'});res.end();return;}
  if(url.pathname==='/mylist/login' || url.searchParams.has('code')){res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><title>Host login fixture</title><h1>Host authentication</h1></html>');return;}
  if(rejectRoot&&(url.pathname==='/mylist/' || /^\/mylist\/index-[a-f0-9]{16}\.html$/.test(url.pathname))){res.writeHead(302,{Location:'/mylist/login'});res.end();return;}
  const path=resolve(version,'.'+url.pathname.slice('/mylist'.length));if(!(path===version||path.startsWith(version+'/')))throw new Error('outside');
  const file=(await stat(path)).isDirectory()?resolve(path,'index.html'):path;
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/mylist/';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 let page=await context.newPage();
 await page.goto(url);await page.locator('#lists-screen').waitFor();
 await page.evaluate(async()=>await navigator.serviceWorker.ready.then(()=>true));await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.locator('#new-list').click();await page.locator('#list-form input[name=name]').fill('Costco');await page.locator('#list-form button[type=submit]').click();await page.locator('#item-name').waitFor();
 await page.locator('#item-name').fill('Milk');await page.locator('#add-button').click();await page.getByRole('button',{name:'Cross off Milk'}).waitFor();
 if(old){
  // The preceding release caches a redirect and serves it on a navigation.
  const redirected=await page.evaluate(async()=>{
   for(const name of await caches.keys()){const hit=await (await caches.open(name)).match('./index.html');if(hit?.redirected)return true;}return false;
  });
  assert.equal(redirected,true,'R1 should cache redirected response');
  console.log('NEGATIVE CONTROL R1: redirected app shell found in actual CacheStorage');
  let failed=false;
  try{await page.reload({waitUntil:'domcontentloaded',timeout:10000});await page.locator('#lists-screen').waitFor({timeout:3000});}catch{failed=true;}
  console.log('R1 reload on Chromium redirect fixture:',failed?'failed (reproduced)':'browser accepted redirected response; cache flaw reproduced independently');
  version=dist;
  // Browser fetches the new worker even if original navigation failed.
  // A same-origin page outside the SW scope is unnecessary; Chromium can
  // perform an explicit service-worker update via CDP when navigation failed.
  const session=await context.newCDPSession(page);await session.send('ServiceWorker.enable');
  await session.send('ServiceWorker.updateRegistration',{scopeURL:url});
  // Wait until the R6 canonical cached root exists, then reopen.
  for(let i=0;i<30;i++){try{await page.goto(url,{waitUntil:'domcontentloaded',timeout:3000});if(await page.locator('#lists-screen').isVisible())break;}catch{}await new Promise(r=>setTimeout(r,300));}
  await page.locator('#lists-screen').waitFor({timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#version-note')?.textContent.includes('R6'));
  console.log('PASS updated from R1 on same origin');
 }
 await page.close();page=await context.newPage();await page.goto(url);await page.locator('#lists-screen').waitFor();
 await page.getByRole('button',{name:/^Costco,/}).click();await page.getByRole('button',{name:'Cross off Milk'}).waitFor();
 const cached=await page.evaluate(async()=>{
  for(const name of await caches.keys()){const hit=await (await caches.open(name)).match('./');if(hit)return {redirected:hit.redirected,body:(await hit.text()).includes('<title>MyList</title>')};}return null;
 });
 assert.deepEqual(cached,{redirected:false,body:true});
 await context.setOffline(true);await page.close();page=await context.newPage();await page.goto(url);await page.locator('#lists-screen').waitFor();await page.getByRole('button',{name:/^Costco,/}).click();await page.getByRole('button',{name:'Cross off Milk'}).waitFor();
 await context.setOffline(false);await page.goto(url+'login');await page.getByRole('heading',{name:'Host authentication'}).waitFor();await page.goto(url+'?code=fixture');await page.getByRole('heading',{name:'Host authentication'}).waitFor();
 console.log('PASS R6 reopen with stored Milk, offline reopen, clean cached response and auth route/query bypass');
 await context.close();
 // Ensure a fresh login redirect never installs a poisoned worker cache.
 const denied=await browser.newContext();const p=await denied.newPage();await p.goto(url);await p.locator('#lists-screen').waitFor(); // new context installs quickly; force a fresh context below
 await denied.close();
 const poison=await browser.newContext();const pp=await poison.newPage();
 // Load the same origin's auth path, not the app; register the worker directly.
 rejectRoot=true;await pp.goto(url+'login');
 await pp.evaluate(async()=>{const r=await navigator.serviceWorker.register('./sw.js',{scope:'./'}); const w=r.installing||r.waiting||r.active;if(w&&w.state!=='redundant')await new Promise(resolve=>{const timeout=setTimeout(resolve,5000);w.addEventListener('statechange',()=>{if(['redundant','activated'].includes(w.state)){clearTimeout(timeout);resolve();}});});});
 const poisonResult=await pp.evaluate(async()=>({cacheNames:await caches.keys(),controlled:!!navigator.serviceWorker.controller}));
 assert.deepEqual(poisonResult,{cacheNames:[],controlled:false});
 console.log('PASS authentication redirect rejected during installation; no poisoned cache');
 await poison.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
