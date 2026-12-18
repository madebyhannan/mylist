import test from 'node:test';
import assert from 'node:assert/strict';
import { aisleFor, categories, categoryFor, unknownAisle, worthRemembering } from '../src/model.js';
import { drawingFor } from '../src/item-icons.js';

// An item the app has never seen waits at the bottom under "New" instead of
// being filed into an aisle it only guessed at, where you would walk past it.

test('something the app has never seen is new, not Other', () => {
  assert.equal(categoryFor('Dragonfruit Powder', [], 'Grocery'), unknownAisle);
  assert.equal(categoryFor('Tahini', [], 'Grocery'), unknownAisle);
});

test('a word it does know still goes straight to its aisle', () => {
  assert.equal(categoryFor('Bananas', [], 'Grocery'), 'Produce');
  assert.equal(categoryFor('Sourdough Bread', [], 'Grocery'), 'Bakery');
});

test('once it has seen the thing before, it is no longer new', () => {
  const learned = [{ name: 'Tahini', category: 'Pantry' }];
  assert.equal(categoryFor('Tahini', learned, 'Grocery'), 'Pantry');
  assert.equal(categoryFor('  tahini  ', learned, 'Grocery'), 'Pantry');
});

test('a list with no aisles has nothing to be new in', () => {
  assert.equal(categoryFor('Dragonfruit Powder', [], 'General'), 'Other');
});

test('new is not an aisle you can pick', () => {
  assert.ok(!categories.includes(unknownAisle),
    'New would show up in the aisle dropdown as something to choose');
});

test('new survives the trip through aisleFor unchanged', () => {
  assert.equal(aisleFor(unknownAisle), unknownAisle);
  // An item saved with nothing at all is still Other, not new, because the
  // app did not decide that; it just never knew.
  assert.equal(aisleFor(''), 'Other');
});

test('new sorts below every real aisle', () => {
  const order = new Map(categories.map((name, index) => [name, index]));
  const place = category => order.get(aisleFor(category)) ?? 99;
  for (const name of categories) {
    assert.ok(place(name) < place(unknownAisle),
      name + ' would sit below New instead of above it');
  }
});

test('the heading fits the dropdown rule the other aisles follow', () => {
  assert.ok(unknownAisle.length <= 13, unknownAisle + ' is too long');
});

test('a new item still gets a drawing rather than breaking the row', () => {
  // The plain bag is the right answer here: the app does not know what the
  // thing is, so it should not pretend by drawing a carrot.
  assert.equal(drawingFor('Dragonfruit Powder', unknownAisle), 'bag');
  // A name it recognises keeps its own drawing even while it waits under New.
  assert.notEqual(drawingFor('Tahini Jar', unknownAisle), undefined);
});

test('an aisle the app only guessed is never written down as learned', () => {
  // The bug this guards: adding an unknown item used to record "New" against
  // its name, which taught the app the thing lived at the bottom of the list
  // and meant it never moved, even after you said where it really goes.
  assert.equal(worthRemembering(unknownAisle), false);
  assert.equal(worthRemembering(''), false);
  assert.equal(worthRemembering(undefined), false);
});

test('a real aisle is worth remembering', () => {
  for (const name of categories) assert.equal(worthRemembering(name), true, name);
});
