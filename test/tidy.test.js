import test from 'node:test';
import assert from 'node:assert/strict';
import { misfiled, staleMemories } from '../src/model.js';

const lists = [{ id: 'shop', type: 'Grocery' }, { id: 'todo', type: 'General' }];
const on = (name, category, listId = 'shop') => ({ id: name, listId, name, category });

test('an old guess the app can now better is offered as a move', () => {
  assert.deepEqual(misfiled([on('Strawberries', 'Other')], lists),
    [{ id: 'Strawberries', name: 'Strawberries', from: 'Other', to: 'Produce' }]);
});

test('something still waiting at the bottom is offered too', () => {
  assert.deepEqual(misfiled([on('Shampoo', 'New')], lists),
    [{ id: 'Shampoo', name: 'Shampoo', from: 'New', to: 'Personal Care' }]);
});

// The whole promise of the sheet: it only touches what the app itself got
// wrong. If either of these breaks, a tidy starts overruling the user.
test('an aisle already set is never moved', () => {
  assert.deepEqual(misfiled([
    on('Strawberries', 'Produce'),
    on('Ice', 'Pantry'),
    on('Carbone sauce', 'Pantry')
  ], lists), []);
});

test('a word the app still does not know is left alone', () => {
  assert.deepEqual(misfiled([on('Birthday card', 'Other'), on('Zyzzyva', 'New')], lists), []);
});

test('a list without aisles is left alone entirely', () => {
  assert.deepEqual(misfiled([on('Milk', 'Other', 'todo')], lists), []);
});

test('an item on no list at all is left alone', () => {
  assert.deepEqual(misfiled([on('Milk', 'Other', 'deleted')], lists), []);
});

test('the moves read in the order you would scan them', () => {
  const moves = misfiled([on('Shampoo', 'Other'), on('Bananas', 'Other'), on('Milk', 'Other')], lists);
  assert.deepEqual(moves.map(move => move.name), ['Bananas', 'Milk', 'Shampoo']);
});

test('a memory of Other it can now better is corrected', () => {
  assert.deepEqual(staleMemories([{ name: 'Strawberries', category: 'Other' }]),
    [{ name: 'Strawberries', from: 'Other', to: 'Produce' }]);
});

test('a memory you gave it yourself is left alone', () => {
  assert.deepEqual(staleMemories([
    { name: 'Ice', category: 'Pantry' },
    { name: 'Birthday card', category: 'Other' }
  ]), []);
});
