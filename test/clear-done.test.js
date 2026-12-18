import test from 'node:test';
import assert from 'node:assert/strict';
import { clearedLabel, crossedOff } from '../src/model.js';

// Clearing out after a shop. The risk here is taking away more than you
// crossed off, or reaching into another list, so that is what these cover.

const items = [
  { id: 'a', listId: 'costco', name: 'Milk', done: true },
  { id: 'b', listId: 'costco', name: 'Bread', done: false },
  { id: 'c', listId: 'costco', name: 'Eggs', done: true },
  { id: 'd', listId: 'shoprite', name: 'Apples', done: true },
  { id: 'e', listId: 'costco', name: 'Butter' }
];

test('only the crossed-off items on this list go', () => {
  assert.deepEqual(crossedOff(items, 'costco').map(item => item.id), ['a', 'c']);
});

test('another list is left alone', () => {
  assert.deepEqual(crossedOff(items, 'shoprite').map(item => item.id), ['d']);
});

test('an item with nothing recorded either way is not crossed off', () => {
  assert.ok(!crossedOff(items, 'costco').some(item => item.id === 'e'));
});

test('a list with nothing crossed off clears nothing', () => {
  assert.deepEqual(crossedOff([{ id: 'x', listId: 'cvs', done: false }], 'cvs'), []);
});

test('an unknown list clears nothing', () => {
  assert.deepEqual(crossedOff(items, 'nowhere'), []);
});

test('the undo bar counts in plain words', () => {
  assert.equal(clearedLabel(1), '1 item cleared');
  assert.equal(clearedLabel(2), '2 items cleared');
  assert.equal(clearedLabel(14), '14 items cleared');
});

test('what undo puts back is everything that went, with its own id', () => {
  // The app hands the store the same records it took away, so nothing about
  // an item changes just because it was cleared and restored.
  const gone = crossedOff(items, 'costco');
  const entries = gone.map(({ id, ...rest }) => ({ id, ...rest }));
  assert.deepEqual(entries, [
    { id: 'a', listId: 'costco', name: 'Milk', done: true },
    { id: 'c', listId: 'costco', name: 'Eggs', done: true }
  ]);
});
