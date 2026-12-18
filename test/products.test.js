import test from 'node:test';
import assert from 'node:assert/strict';
import { looksLikeBarcode, lookUpBarcode, readableName, catalogSource } from '../src/products.js';

test('only real barcode lengths are worth looking up', () => {
  assert.ok(looksLikeBarcode('0048001267153'));
  assert.ok(looksLikeBarcode('50184453'));
  assert.ok(!looksLikeBarcode('1234'));
  assert.ok(!looksLikeBarcode('004800126715399'));
  assert.ok(!looksLikeBarcode('abc12345'));
  assert.ok(!looksLikeBarcode(''));
});

test('a product name reads like something you would write on a list', () => {
  assert.equal(readableName({ product_name: 'Marinara Sauce', brands: 'Carbone' }),
    'Carbone Marinara Sauce');
  // The brand is already in the name, so it is not said twice.
  assert.equal(readableName({ product_name: 'Carbone Marinara', brands: 'Carbone' }),
    'Carbone Marinara');
  assert.equal(readableName({ product_name: '  Greek   Yogurt ', brands: '' }), 'Greek Yogurt');
  assert.equal(readableName({}), '');
  assert.equal(readableName(null), '');
});

test('a very long product title is cut to something readable', () => {
  const long = readableName({
    product_name: 'Organic Extra Virgin Cold Pressed First Harvest Italian Olive Oil In Glass',
    brands: 'Kirkland Signature'
  });
  assert.ok(long.length <= 60, long);
  assert.ok(long.startsWith('Kirkland Signature Organic'));
});

test('a barcode you have named yourself beats the database', async () => {
  const remembered = [{ id: '0048001267153', name: 'Carbone Marinara' }];
  const found = await lookUpBarcode('0048001267153', remembered, async () => {
    throw new Error('the database should not have been asked');
  });
  assert.deepEqual(found, { name: 'Carbone Marinara', mine: true });
});

test('an unknown barcode comes back as nothing, so you get asked', async () => {
  assert.equal(await lookUpBarcode('0048001267153', [], async () => null), null);
  // Found, but with no name on it, is no use either.
  assert.equal(await lookUpBarcode('0048001267153', [], async () => ({ brands: 'Goya' })), null);
});

test('a database answer is used when nothing of yours matches', async () => {
  const found = await lookUpBarcode('0048001267153', [{ id: '50184453', name: 'Something else' }],
    async () => ({ product_name: 'Marinara Sauce', brands: 'Carbone' }));
  assert.deepEqual(found, { name: 'Carbone Marinara Sauce', aisle: '', source: catalogSource('food') });
});

test('a packet arrives with the aisle its own database files it under', async () => {
  const found = await lookUpBarcode('0048001267153', [], async () => ({
    product_name: 'Marinara Sauce',
    brands: 'Carbone',
    categories_tags: ['en:groceries', 'en:sauces', 'en:tomato-sauces']
  }));
  assert.deepEqual(found, { name: 'Carbone Marinara Sauce', aisle: 'Pantry', source: catalogSource('food') });
});

test('a name you gave a barcode yourself brings no aisle with it', async () => {
  const found = await lookUpBarcode('0048001267153', [{ id: '0048001267153', name: 'Favorite sauce' }],
    async () => { throw new Error('should not have asked'); });
  assert.deepEqual(found, { name: 'Favorite sauce', mine: true });
});

test('a misread is never sent anywhere', async () => {
  let asked = false;
  const found = await lookUpBarcode('12', [], async () => { asked = true; return null; });
  assert.equal(found, null);
  assert.equal(asked, false);
});

test('catalog returns a product only for the requested code and requests all product types', async t => {
  const code = '3017624010701';
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(new URL(url).searchParams.get('product_type'), 'all');
    return Response.json({product:{code,product_name:'Example',product_name_en:'English name'}});
  });
  assert.equal((await lookUpBarcode(code, [])).name, 'English name');
  mock.mock.mockImplementation(async () => Response.json({product:{code:'5000112637922',product_name:'Wrong'}}));
  await assert.rejects(lookUpBarcode(code, []), /Unexpected product/);
});

test('HTTP errors, missing items, malformed catalog data and cancellation are distinct', async t => {
  const code = '3017624010701';
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null,{status:404}));
  assert.equal(await lookUpBarcode(code, []), null);
  mock.mock.mockImplementation(async () => new Response(null,{status:429}));
  await assert.rejects(lookUpBarcode(code, []), /unavailable/);
  mock.mock.mockImplementation(async () => new Response('invalid'));
  await assert.rejects(lookUpBarcode(code, []), SyntaxError);
  mock.mock.mockImplementation(async (_, {signal}) => new Promise((_, reject) =>
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true})));
  const user = new AbortController();
  const pending = lookUpBarcode(code, [], undefined, user.signal);
  user.abort();
  await assert.rejects(pending, {name:'AbortError'});
});


test('catalog credit identifies the correct partner and never uses unsanitized external links', async () => {
  for (const [type, name] of [['food','Open Food Facts'],['beauty','Open Beauty Facts'],['petfood','Open Pet Food Facts'],['product','Open Products Facts']]) {
    const found = await lookUpBarcode('0048001267153', [], async () => ({product_name:'Test item',product_type:type}));
    assert.equal(found.source.name,name);
    assert.equal(new URL(found.source.url).protocol,'https:');
  }
  assert.equal(catalogSource('__proto__').name,'Open Food Facts');
});
