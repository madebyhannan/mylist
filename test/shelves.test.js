import test from 'node:test';
import assert from 'node:assert/strict';
import { categories, categoryFor, unknownAisle } from '../src/model.js';
import { shelves, shelfFromWords } from '../src/shelves.js';
import { aisleFromProduct } from '../src/products.js';

const guess = name => categoryFor(name, [], 'Grocery');

test('every word points at an aisle the app actually has', () => {
  for (const aisle of Object.keys(shelves)) {
    assert.ok(categories.includes(aisle), aisle + ' is not an aisle');
  }
});

test('every word in the list finds its own aisle', () => {
  for (const [aisle, words] of Object.entries(shelves)) {
    for (const word of words) {
      assert.equal(shelfFromWords(word), aisle, word + ' did not come back as ' + aisle);
    }
  }
});

test('no word is written down twice', () => {
  const all = Object.values(shelves).flat();
  assert.equal(all.length, new Set(all).size);
});

test('a plural is the same thing as a single one', () => {
  assert.equal(guess('bananas'), 'Produce');
  assert.equal(guess('tomatoes'), 'Produce');
  assert.equal(guess('potatoes'), 'Produce');
  assert.equal(guess('batteries'), 'Household');
  assert.equal(guess('eggs'), 'Dairy & Eggs');
});

// The two rules the list is built on. If either of these breaks, items start
// turning up in the wrong part of the shop.
test('the earliest word in the name wins', () => {
  assert.equal(guess('frozen blueberries'), 'Frozen');
  assert.equal(guess('frozen peas'), 'Frozen');
  assert.equal(guess('canned tomatoes'), 'Pantry');
  assert.equal(guess('dried cranberries'), 'Pantry');
  assert.equal(guess('smoked salmon'), 'Seafood');
});

test('where two words start together, the longer one wins', () => {
  assert.equal(guess('peanut butter'), 'Pantry');
  assert.equal(guess('ice cream'), 'Frozen');
  assert.equal(guess('chicken stock'), 'Pantry');
  assert.equal(guess('cream cheese'), 'Dairy & Eggs');
  assert.equal(guess('tortilla chips'), 'Pantry');
  assert.equal(guess('black pepper'), 'Pantry');
  assert.equal(guess('hand soap'), 'Personal Care');
  assert.equal(guess('dish soap'), 'Household');
});

test('the aisles that had no words at all now have them', () => {
  assert.equal(guess('toilet paper'), 'Household');
  assert.equal(guess('paper towels'), 'Household');
  assert.equal(guess('trash bags'), 'Household');
  assert.equal(guess('shampoo'), 'Personal Care');
  assert.equal(guess('toothpaste'), 'Personal Care');
  assert.equal(guess('tylenol'), 'Personal Care');
});

test('a word it has never heard still waits at the bottom', () => {
  assert.equal(guess('zyzzyva'), unknownAisle);
  assert.equal(guess('widget 9000'), unknownAisle);
  assert.equal(shelfFromWords('zyzzyva'), '');
});

test('what you told it before beats any word in the name', () => {
  const history = [{ name: 'Ice cream', category: 'Pantry' }];
  assert.equal(categoryFor('ice cream', history, 'Grocery'), 'Pantry');
});

test('a to do list has no aisles', () => {
  assert.equal(categoryFor('frozen peas', [], 'General'), 'Other');
});

test('a packet is filed by the fussiest category its database knows', () => {
  assert.equal(aisleFromProduct({
    categories_tags: ['en:dairies', 'en:desserts', 'en:frozen-foods', 'en:ice-creams']
  }), 'Frozen');
  assert.equal(aisleFromProduct({ categories_tags: ['en:beverages', 'en:sodas'] }), 'Beverages');
  assert.equal(aisleFromProduct({ categories_tags: ['fr:boissons', 'en:waters'] }), 'Beverages');
});

test('a packet nothing recognises brings back no aisle at all', () => {
  assert.equal(aisleFromProduct({ categories_tags: ['en:some-category-nobody-has'] }), '');
  assert.equal(aisleFromProduct({}), '');
  assert.equal(aisleFromProduct(null), '');
});
