import assert from 'node:assert/strict';

export async function testShopping(browser,url) {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const click=s=>page.locator(s).click();
  const create=async name=>{
    await click('#new-list');await page.fill('#list-form input[name=name]',name);
    await click('#list-form button[type=submit]');await page.locator('#item-name').waitFor();
  };
  const edit=async()=>{
    await click('[aria-label="Edit Pears"]');
    await page.selectOption('#edit-form select[name=listId]',{label:'Market'});
    await page.selectOption('#edit-form select[name=category]',{label:'Produce'});
    await click('#edit-form button[type=submit]');
    await page.locator('#undo').waitFor();
  };
  const rows=page.locator('.list-card strong');
  await page.goto(url);await create('Market');await click('#back');await create('Corner shop');
  await page.fill('#item-name','Pears');await click('#add-button');
  await edit();await click('#undo');await page.locator('[aria-label="Cross off Pears"]').waitFor();
  await edit();await click('#back');await click('[aria-label^="Market,"]');
  await page.locator('#items').filter({hasText:'Pears'}).waitFor();
  assert.match(await page.innerText('#items'),/Produce/);
  await click('#back');await click('#list-menu-button');await click('#menu-sort');await click('[data-sort=alpha]');
  await page.reload();await rows.first().waitFor();
  assert.deepEqual(await rows.allTextContents(),['Corner shop','Market']);
  await click('#list-menu-button');await click('#menu-sort');await click('[data-sort=manual]');
  await click('#list-menu-button');await click('#menu-edit');
  const order=await rows.allTextContents();
  const handles=page.locator('.drag-handle');
  const a=await handles.first().boundingBox(), b=await handles.last().boundingBox();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});await page.mouse.up();
  await page.waitForFunction(first=>document.querySelector('.list-card strong').textContent!==first,order[0]);
  await click('#editing-done');await page.reload();await rows.first().waitFor();
  assert.deepEqual(await rows.allTextContents(),order.reverse());
  await click('[data-tab=settings]');await page.uncheck('#double-tap');await page.check('#show-done-default');
  await click('#tidy-aisles');await click('#tidy-dialog [data-close]');await page.reload();
  await click('[aria-label^="Market,"]');await click('[aria-label="Cross off Pears"]');
  await page.locator('[aria-label="Put back Pears"]').waitFor();
  await click('#back');await click('#list-menu-button');await click('#menu-edit');
  await click('#select-all');await click('#delete-picked');await click('#confirm-dialog [data-close]');
  assert.equal(await rows.count(),2);
  await click('#delete-picked');await click('#confirm-go');
  await page.waitForFunction(()=>!document.querySelector('.list-card'));
  await page.reload();await page.locator('#lists').filter({hasText:'Create a list'}).waitFor();
  assert.deepEqual(errors,[]);await page.close();
  console.log('PASS item move and Undo, category, alphabetical and manual reorder, tidy dialog, single tap, visibility defaults, cancel and delete');
}
