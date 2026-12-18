import test from 'node:test';
import assert from 'node:assert/strict';
import { aisleFor, categories, categoryFor, nearMiss, sameItem, suggestions } from '../src/model.js';
import { drawingFor } from '../src/item-icons.js';

test('suggestions match anywhere and prioritize names starting with the search', () => {
  const history = [{ name: 'Oat Milk' }, { name: 'Milk' }, { name: 'Almond Milk' }, { name: 'Watermelon' }];
  assert.deepEqual(suggestions(history, ' miLK ').map(item => item.name), ['Milk', 'Almond Milk', 'Oat Milk']);
  assert.deepEqual(suggestions(history, ' '), []);
});

test('automatic categories match the shopping examples and respect household history', () => {
  assert.equal(categoryFor('Watermelon', [], 'Grocery'), 'Produce');
  assert.equal(categoryFor('Almond Milk', [], 'Grocery'), 'Beverages');
  assert.equal(categoryFor('  almond milk ', [{ name: 'Almond Milk', category: 'Dairy & Eggs' }], 'Grocery'), 'Dairy & Eggs');
  assert.equal(categoryFor('Watermelon', [], 'General'), 'Other');
});

test('a trailing s does not make a second item', () => {
  assert.ok(sameItem('Leeks', 'Leek'));
  assert.ok(sameItem('Paper Towels', 'paper towel'));
  assert.ok(!sameItem('Peas', 'Pears'));
});

test('near misses catch the typos people make, and leave real words alone', () => {
  const known = ['Cheese', 'Bananas', 'Paper Towels', 'Greek Yogurt', 'Leeks'];
  assert.equal(nearMiss('cheeese', known), 'Cheese');     // one letter too many
  assert.equal(nearMiss('chesee', known), 'Cheese');      // two letters swapped
  assert.equal(nearMiss('Bananna', known), 'Bananas');
  assert.equal(nearMiss('Papr Towels', known), 'Paper Towels');
  assert.equal(nearMiss('Cheese', known), null);          // it is the thing itself
  assert.equal(nearMiss('Leek', known), null);            // singular of a thing you have
  assert.equal(nearMiss('tea', known), null);             // too short to guess at
  assert.equal(nearMiss('Sourdough', known), null);       // nothing like it
});

test('meat and seafood have their own aisles, and older items still land somewhere', () => {
  assert.equal(categoryFor('Salmon Fillet', [], 'Grocery'), 'Seafood');
  assert.equal(categoryFor('Shrimp', [], 'Grocery'), 'Seafood');
  assert.equal(categoryFor('Chicken Thighs', [], 'Grocery'), 'Meat');
  assert.equal(categoryFor('Pork Belly', [], 'Grocery'), 'Meat');
  // Saved back when the two shared one aisle.
  assert.equal(aisleFor('Meat & Seafood'), 'Meat');
  assert.equal(aisleFor('Produce'), 'Produce');
  assert.equal(aisleFor(''), 'Other');
});

test('no aisle name is too long for the dropdown to show in full', () => {
  for (const name of categories) {
    assert.ok(name.length <= 13, name + ' is too long for the field');
  }
});

test('every aisle has a drawing of its own, so none falls back to the plain bag', () => {
  for (const name of categories) {
    if (name === 'Other') continue;
    assert.notEqual(drawingFor('nondescript thing', name), 'bag',
      name + ' has no drawing, so its items would show the generic one');
  }
});
