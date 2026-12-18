import test from 'node:test';
import assert from 'node:assert/strict';
import { looksLikeBarcode, lookUpBarcode, readableName } from '../src/products.js';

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
  assert.deepEqual(found, { name: 'Carbone Marinara Sauce', aisle: '' });
});

test('a packet arrives with the aisle its own database files it under', async () => {
  const found = await lookUpBarcode('0048001267153', [], async () => ({
    product_name: 'Marinara Sauce',
    brands: 'Carbone',
    categories_tags: ['en:groceries', 'en:sauces', 'en:tomato-sauces']
  }));
  assert.deepEqual(found, { name: 'Carbone Marinara Sauce', aisle: 'Pantry' });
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
