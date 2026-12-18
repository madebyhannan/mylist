import { installUpdates } from './updates.js';
import './style.css';
import './appearance.js';
import { connect, validateBackup } from './local-store.js';
import { installPullRefresh } from './pull-refresh.js';
import { installSettings } from './settings.js';
import { aisleFor, categories, categoryFor, clearedLabel, crossedOff, misfiled, nearMiss, normalize, sameItem, staleMemories, suggestions, unknownAisle, worthRemembering } from './model.js';
import { defaultIcon, drawIcon, drawShape, iconChoices, iconFor } from './icons.js';
import { itemIcon } from './item-icons.js';
import { installScanner } from './scanner.js';
import { canonicalBarcode, lookUpBarcode } from './products.js';

const el = id => document.getElementById(id);
const status = message => { el('status').textContent = message; };
const nameInput = el('item-name');
const listForm = el('list-form');
const editForm = el('edit-form');
const numberFormat = new Intl.NumberFormat(document.documentElement.lang);
let lists = [], items = [], history = [], barcodes = [];
let selectedId, editingId, showDone = false;
let stops = [];
let lastTap = null;
let activeSession;
let lastChange;
let actionSequence = 0;
let lastAction = 0;
let tapMode = 'double';
let showDoneDefault = false;
let recentList;
const updating = new Set();
const collectionErrors = new Map();
const current = () => lists.find(list => list.id === selectedId);
const remaining = id => items.filter(item => item.listId === id && !item.done).length;
const countLabel = count => count === 0 ? 'No items remaining'
  : count + (count === 1 ? ' item remaining' : ' items remaining');

function node(tag, label, className) {
  const element = document.createElement(tag);
  if (label) element.textContent = label;
  if (className) element.className = className;
  return element;
}

function button(label, action, className) {
  const element = node('button', label, className);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}

function openList(id, alreadyAnimated) {
  const direction = id ? 'forward' : 'back';
  const update = () => {
    selectedId = id;
    if (id) {
      recentList = id;
      try { localStorage.setItem('mylist.recent', id); } catch { /* Keep it for this visit. */ }
    }
    lastTap = null;
    justAdded = undefined;
    insisted = '';
    sayByTheField('');
    showDone = showDoneDefault;
    showComposer(false);
    nameInput.value = '';
    render();
    window.scrollTo(0, 0);
    el(current() ? 'list-title' : 'brand').focus({ preventScroll: true });
  };
  if (!alreadyAnimated && document.startViewTransition &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.dataset.navigationDirection = direction;
    document.startViewTransition(update).finished.finally(() => {
      delete document.documentElement.dataset.navigationDirection;
    });
  } else {
    update();
  }
}

function showComposer(open) {
  el('item-composer').hidden = !open;
  // Nothing on a to do list has a barcode, so the camera stays out of the
  // way until you are on a shopping list.
  el('scan').hidden = !open || current()?.type !== 'Grocery';
  if (open) renderSuggestions();
}

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
let sortMode = 'manual';
let editingLists = false;
let view = 'lists';
const byPosition = (a, b) =>
  (a.position ?? 999) - (b.position ?? 999) || a.name.localeCompare(b.name);

// Press and hold a list, then drag it where you want it. The rest of the rows
// slide out of the way to show where it will land.
let justDragged = -Infinity;
let activeDrag = null;
let pendingLists = false;
const dragging = () => Boolean(activeDrag);
const endDrag = () => { activeDrag?.end(); };
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);
addEventListener('blur', endDrag);

function enableReorder(sheet) {
  let press = null;
  let drag = null;

  const stopPress = () => {
    if (press) clearTimeout(press.timer);
    press = null;
  };

  const lift = (row, pointerId, startY) => {
    const rows = [...sheet.children];
    drag = {
      row, rows, startY,
      height: row.getBoundingClientRect().height,
      from: rows.indexOf(row),
      to: rows.indexOf(row)
    };
    activeDrag = { end: finish };
    row.classList.add('lifting');
    sheet.classList.add('reordering');
    row.setPointerCapture?.(pointerId);
    navigator.vibrate?.(8);
  };

  const follow = y => {
    const shift = y - drag.startY;
    drag.row.style.transform = 'translateY(' + shift + 'px)';
    const to = Math.max(0, Math.min(drag.rows.length - 1,
      drag.from + Math.round(shift / drag.height)));
    if (to === drag.to) return;
    drag.to = to;
    drag.rows.forEach((other, index) => {
      if (other === drag.row) return;
      let gap = 0;
      if (drag.from < to && index > drag.from && index <= to) gap = -drag.height;
      else if (drag.from > to && index >= to && index < drag.from) gap = drag.height;
      other.style.transform = gap ? 'translateY(' + gap + 'px)' : '';
    });
  };

  async function drop() {
    const { rows, row, from, to, height } = drag;
    drag = null;
    activeDrag = null;
    justDragged = performance.now();

    // Let the row fly to where it is going instead of jumping there.
    const settled = new Promise(resolve => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return resolve();
      row.classList.remove('lifting');
      row.classList.add('landing');
      row.style.transform = 'translateY(' + (to - from) * height + 'px)';
      const done = () => { row.removeEventListener('transitionend', done); resolve(); };
      row.addEventListener('transitionend', done);
      setTimeout(done, 320);
    });
    await settled;

    for (const other of rows) other.style.transform = '';
    row.classList.remove('lifting', 'landing');
    sheet.classList.remove('reordering');
    if (from === to) {
      if (pendingLists) renderLists();
      return;
    }
    const order = rows.map(entry => entry.dataset.listId);
    order.splice(to, 0, ...order.splice(from, 1));
    const positions = order.map((id, index) => [id, index]);
    for (const [id, position] of positions) {
      const list = lists.find(entry => entry.id === id);
      if (list) list.position = position;
    }
    renderLists();
    try {
      await store.setListOrder(positions);
    } catch {
      status('That new order did not save. Pull down to refresh.');
    }
  }

  function finish() {
    stopPress();
    if (drag) drop();
  }

  sheet.addEventListener('pointerdown', event => {
    const row = event.target.closest('.list-card');
    if (!row || drag || event.button) return;
    if (event.target.closest('.drag-handle')) {
      event.preventDefault();
      lift(row, event.pointerId, event.clientY);
      return;
    }
    press = {
      timer: setTimeout(() => { press = null; lift(row, event.pointerId, event.clientY); }, 360),
      startY: event.clientY,
      startX: event.clientX
    };
  });

  sheet.addEventListener('pointermove', event => {
    if (drag) { event.preventDefault(); follow(event.clientY); return; }
    if (!press) return;
    if (Math.abs(event.clientY - press.startY) > 8 || Math.abs(event.clientX - press.startX) > 8) stopPress();
  });

  sheet.addEventListener('pointerup', finish);
  sheet.addEventListener('pointercancel', finish);
}

function visibleLists() {
  const query = normalize(el('search').value);
  return lists.filter(list => normalize(list.name).includes(query) ||
    normalize(list.store).includes(query));
}

function renderLists() {
  if (dragging()) { pendingLists = true; return; }
  pendingLists = false;
  const query = normalize(el('search').value);
  const matches = lists.filter(list => normalize(list.name).includes(query) ||
    normalize(list.store).includes(query)).sort(sortMode === 'alpha' ? byName : byPosition);

  const sheet = node('section', '', 'store-group');
  for (const list of matches) {
    const row = editingLists ? editRow(list) : listRow(list);
    row.dataset.listId = list.id;
    sheet.append(row);
  }
  if (!query && matches.length > 1 && sortMode === 'manual') enableReorder(sheet);

  el('lists').replaceChildren(...(matches.length ? [sheet] : []));
  if (!matches.length) {
    el('lists').append(node('p', query ? 'No lists match your search.' : 'Create a list to get started.', 'empty'));
  }
}

function listRow(list) {
  const row = button('', () => {
    if (performance.now() - justDragged > 300) openList(list.id);
  }, 'list-card');
  const left = remaining(list.id);
  const details = node('span', '', 'list-details');
  const text = node('span', '', 'list-text');
  text.append(node('strong', list.name));
  row.setAttribute('aria-label', list.name + ', ' + countLabel(left));
  details.append(drawIcon(list), text);
  row.append(details);
  if (left) row.append(node('span', numberFormat.format(left), 'list-count'));
  const chevron = node('span', '', 'chevron');
  chevron.setAttribute('aria-hidden', 'true');
  row.append(chevron);
  return row;
}

// Tidying up is picking the ones you mean, then saying what happens to
// them, so the whole row is the target rather than a small circle.
function editRow(list) {
  const row = button('', () => pick(list.id), 'list-card editing');
  const ring = node('span', '', 'pick');
  ring.setAttribute('aria-hidden', 'true');
  const details = node('span', '', 'list-details');
  const text = node('span', '', 'list-text');
  text.append(node('strong', list.name));
  details.append(drawIcon(list), text);
  row.append(ring, details);
  row.classList.toggle('row-picked', picked.has(list.id));
  row.setAttribute('aria-pressed', String(picked.has(list.id)));
  row.setAttribute('aria-label', list.name);
  // No handle when the lists are in alphabetical order, because then there
  // is nothing a drag could change.
  if (sortMode === 'manual') {
    const handle = node('span', '', 'drag-handle');
    handle.setAttribute('aria-hidden', 'true');
    row.append(handle);
  }
  return row;
}

const picked = new Set();

function pick(id) {
  if (performance.now() - justDragged <= 300) return;
  if (picked.has(id)) picked.delete(id);
  else picked.add(id);
  renderLists();
  renderPicked();
}

// What you have ticked, said once, beside the thing that acts on it.
function renderPicked() {
  const count = picked.size;
  el('picked-count').textContent = count ?
    count + (count === 1 ? ' list selected' : ' lists selected') : '';
  el('delete-picked').disabled = !count;
  const all = visibleLists();
  const everyOne = all.length > 0 && all.every(list => picked.has(list.id));
  el('select-all').textContent = everyOne ? 'Deselect All' : 'Select All';
}

async function removeList(list) {
  await store.deleteList(list.id);
  if (selectedId === list.id) openList(undefined);
}

function renderSuggestions() {
  const area = el('suggestions');
  const matches = current() ? suggestions(history, nameInput.value) : [];
  area.hidden = el('item-composer').hidden || !matches.length;
  area.replaceChildren(...matches.map(item => {
    const row = node('li');
    const choice = button(item.name, () => addItem(item.name), 'suggestion');
    choice.addEventListener('pointerdown', event => event.preventDefault());
    row.append(choice);
    return row;
  }));
}

function renderItems() {
  const list = current();
  if (!list) return;
  const all = items.filter(item => item.listId === list.id);
  const visible = all.filter(item => showDone || !item.done);
  const focused = document.activeElement;
  const restoreFocus = focused?.dataset.itemId && focused.matches(':focus-visible');
  const focusIndex = restoreFocus ? [...el('items').querySelectorAll('.tile')]
    .findIndex(control => control.dataset.itemId === focused.dataset.itemId) : -1;
  el('list-title').textContent = list.name;
  const left = numberFormat.format(all.filter(item => !item.done).length);
  el('remaining').textContent = all.length
    ? left + ' of ' + numberFormat.format(all.length) + ' remaining'
    : 'No items yet';
  // The eye only appears once there is something crossed off to look at.
  const anyDone = all.some(item => item.done);
  const eye = el('visibility');
  eye.hidden = !anyDone;
  eye.setAttribute('aria-pressed', String(showDone));
  eye.setAttribute('aria-label', showDone ? 'Hide crossed-off items' : 'Show crossed-off items');

  const order = new Map(categories.map((name, index) => [name, index]));
  const byAisle = (a, b) =>
    (order.get(aisleFor(a.category)) ?? 99) - (order.get(aisleFor(b.category)) ?? 99) ||
    a.name.localeCompare(b.name);
  const sections = [];

  // Everything still to buy, gathered under the aisle it belongs to. A list
  // that is not a grocery shop has no aisles, so it gets no headings.
  const toBuy = all.filter(item => !item.done).sort(byAisle);
  if (!toBuy.length) {
    const empty = node('section', '', 'item-group');
    empty.append(node('p', all.length ? 'Everything is crossed off.' : 'Nothing to buy yet.', 'empty'));
    sections.push(empty);
  } else if (list.type === 'General') {
    const only = node('section', '', 'item-group');
    only.append(itemRows(toBuy));
    sections.push(only);
  } else {
    const aisles = new Map();
    for (const item of toBuy) {
      const aisle = aisleFor(item.category);
      if (!aisles.has(aisle)) aisles.set(aisle, []);
      aisles.get(aisle).push(item);
    }
    for (const [aisle, entries] of aisles) {
      const section = node('section', '', 'item-group');
      section.append(node('h2', aisle), itemRows(entries));
      sections.push(section);
    }
  }

  // What you crossed off, ready to tap back on.
  const crossed = all.filter(item => item.done).sort(byAisle);
  if (crossed.length && showDone) {
    const section = node('section', '', 'item-group');
    section.append(node('h2', 'Crossed off'));
    section.append(itemRows(crossed));
    sections.push(section);
  }

  el('items').replaceChildren(...sections);
  if (restoreFocus) {
    const controls = [...el('items').querySelectorAll('button')];
    const same = controls.find(control => control.dataset.itemId === focused.dataset.itemId &&
      control.className === focused.className);
    const checks = controls.filter(control => control.classList.contains('tile'));
    (same || checks[Math.min(focusIndex, checks.length - 1)] || el('list-title')).focus({ preventScroll: true });
  }

  if (justAdded && performance.now() - justAdded.at < 4000) {
    const landed = [...el('items').querySelectorAll('.tile')]
      .find(row => normalize(row.querySelector('b')?.textContent || '') === justAdded.name);
    if (landed) {
      justAdded = undefined;
      requestAnimationFrame(() => bringIntoView(landed));
    }
  }
}

let store;

// Something you have just added should land where you can see it, not behind
// the keyboard. Move the list only as far as it takes to clear the composer.
let justAdded;

function bringIntoView(row) {
  // Measure against what is on the screen, not the page. With the keyboard up
  // those are two different things.
  const view = window.visualViewport;
  const seenTop = view ? view.offsetTop : 0;
  const seenBottom = seenTop + (view ? view.height : innerHeight);
  const dock = document.querySelector('.dock-inner');
  const floor = Math.min(seenBottom,
    el('item-composer').hidden ? seenBottom : dock.getBoundingClientRect().top) - 12;
  const ceiling = Math.max(seenTop, document.querySelector('header').getBoundingClientRect().bottom) + 12;
  const box = row.getBoundingClientRect();
  let move = 0;
  if (box.bottom > floor) move = box.bottom - floor;
  else if (box.top < ceiling) move = box.top - ceiling;
  if (Math.abs(move) < 2) return;
  window.scrollBy({
    top: move,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  });
}

// Everything you have ever bought, each name once.
function knownNames() {
  const seen = new Map();
  for (const entry of [...history, ...items]) {
    const key = normalize(entry.name);
    if (!seen.has(key)) seen.set(key, entry.name);
  }
  return [...seen.values()];
}

// A red flash, a shake, and a word about why. Nothing is blocked for long:
// pressing add a second time takes your spelling as final.
let insisted = '';
let noteTimer;
function sayByTheField(message, warning) {
  const note = el('add-note');
  note.textContent = message;
  note.hidden = !message;
  note.classList.toggle('is-warning', !!warning);
  clearTimeout(noteTimer);
  if (message) noteTimer = setTimeout(() => { note.hidden = true; }, 6000);
}

function queryIt(message, suggestion) {
  const form = el('add-item');
  form.classList.remove('not-right');
  void form.offsetWidth;
  form.classList.add('not-right');
  setTimeout(() => form.classList.remove('not-right'), 1600);
  sayByTheField(message, true);
  if (suggestion) {
    const row = node('li');
    const choice = button(suggestion, () => addItem(suggestion), 'suggestion');
    choice.addEventListener('pointerdown', event => event.preventDefault());
    row.append(choice);
    const area = el('suggestions');
    area.replaceChildren(row);
    area.hidden = false;
  }
  nameInput.focus();
}

// Scanned items come in from the camera, where there is no field to talk
// back to and no keyboard to keep out of the way. So the same adding happens
// either way, and a scan gets its answer returned instead of shown.
async function addItem(rawName, { scanned, aisle } = {}) {
  const list = current();
  if (!list || !rawName.trim()) return { say: '' };

  // Already here? Say so rather than letting the same thing on twice. If it
  // was crossed off, you clearly want it again, so it goes back on.
  const already = items.filter(item => item.listId === list.id)
    .find(item => sameItem(item.name, rawName));
  if (already) {
    if (!scanned) {
      nameInput.value = '';
      renderSuggestions();
    }
    if (already.done) {
      // Typing a name is asking for the thing, not changing your mind about
      // having crossed it off. Week after week the same things go on, get
      // crossed off at the till and go on again, so this is the ordinary way
      // to use the list rather than anything worth remarking on. It goes
      // quietly back on, and the row moving up out of the crossed-off part
      // of the list is the whole of the answer. The scanner still says it,
      // because there you are looking at the camera and not at the list.
      await toggleItem(already, undefined, { quiet: true });
      if (scanned) return { say: already.name + ' was already here, crossed off. It’s back on.' };
      sayByTheField('');
      nameInput.focus();
    } else {
      if (scanned) return { say: already.name + ' is already on this list' };
      queryIt(already.name + ' is already on this list.');
    }
    return { say: '' };
  }

  // Looks like a slip of the thumb? Offer the thing you meant. Press add
  // again and your spelling wins. A scanned name is not a typo, so it is
  // taken as read.
  if (!scanned && normalize(rawName) !== insisted) {
    const near = nearMiss(rawName, knownNames());
    if (near) {
      insisted = normalize(rawName);
      queryIt('Did you mean ' + near + '?', near);
      return { say: '' };
    }
  }
  insisted = '';

  let inputBeforeSave = '';
  if (!scanned) {
    nameInput.focus();
    sayByTheField('');
    inputBeforeSave = nameInput.value;
    nameInput.value = '';
    renderSuggestions();
  }
  status('');
  justAdded = { name: normalize(rawName), at: performance.now() };
  // What you have told the app before, then the words in the name, and only
  // then the aisle a barcode's own database suggests. A database knows the
  // packet; you know the shop.
  const known = categoryFor(rawName, history, 'Grocery');
  const guess = worthRemembering(known) ? known
    : categories.includes(aisle) ? aisle
    : unknownAisle;
  const value = {
    listId: list.id,
    name: rawName,
    // Only a real aisle is worth remembering. Writing "New" against a name
    // would teach the app that the thing lives at the bottom of the list, and
    // it would never ask again.
    category: list.type === 'General' ? 'Other' : guess,
    done: false
  };
  try {
    await store.saveItem(null, value, taught && worthRemembering(guess) ? guess : null);
  } catch {
    if (scanned) return { say: 'Couldn’t add that. Check your available device storage and try again.' };
    if (selectedId === list.id && !nameInput.value) {
      nameInput.value = inputBeforeSave || rawName;
      renderSuggestions();
    }
    status('Couldn’t add ' + rawName + '. Check your available device storage and try again.');
    return { say: '' };
  }
  return { say: rawName + ' added' };
}

// The banner says its piece and then gets out of the way on its own.
let justRestored;
let undoTimer;
let undoClear;
function renderUndo() {
  clearTimeout(undoTimer);
  clearTimeout(undoClear);
  const bar = el('undo-bar');
  bar.classList.remove('leaving');
  bar.hidden = !lastChange;
  el('undo-message').textContent = !lastChange ? '' :
    lastChange.kind === 'cleared' ? clearedLabel(lastChange.entries.length) :
    lastChange.kind === 'move' ? lastChange.name + ' moved to ' + lastChange.toName :
    lastChange.name + (lastChange.done ? ' crossed off' : ' restored');
  if (!lastChange) return;
  // Clearing takes away a whole shop's worth at once, so that one waits
  // longer before the way back disappears. Five seconds for a cleared list.
  const linger = lastChange.kind === 'cleared' ? 5000 : 2000;
  undoTimer = setTimeout(() => {
    bar.classList.add('leaving');
    undoClear = setTimeout(() => {
      lastChange = undefined;
      bar.classList.remove('leaving');
      bar.hidden = true;
    }, 440);
  }, linger);
}

async function toggleItem(item, control, { quiet } = {}) {
  if (updating.has(item.id)) return;
  const row = control?.closest('.tile');
  row?.classList.add('is-changing');
  row?.classList.toggle('will-complete', !item.done);
  const user = activeSession;
  const action = ++actionSequence;
  updating.add(item.id);
  // Marked before the write, not after. The list redraws the moment the
  // change lands on the phone, which is while the write is still on its way
  // to the server, so anything set afterwards is too late to be drawn and
  // the row slid back into the list with nothing to catch the eye.
  if (item.done) justRestored = { id: item.id, at: performance.now() };
  try {
    const change = await store.setDone(item.id, item.done, !item.done, item.checkChange || '');
    if (change && activeSession === user && action > lastAction) {
      lastAction = action;
      // Quiet means the change was not a change of mind, so there is nothing
      // to offer to take back.
      if (quiet) return;
      lastChange = { ...item, done: !item.done, change };
      renderUndo();
    }
  } catch {
    status('Couldn’t update the item. Try again.');
  } finally {
    updating.delete(item.id);
    setTimeout(() => row?.classList.remove('is-changing', 'will-complete'), 360);
  }
}

el('undo').onclick = async () => {
  const previous = lastChange;
  if (!previous) return;
  if (previous.kind === 'cleared') {
    el('undo').disabled = true;
    try {
      await store.restoreItems(previous.entries);
      if (lastChange === previous) {
        lastChange = undefined;
        renderUndo();
      }
    } catch {
      status('Couldn’t put those items back. Try again.');
    } finally {
      el('undo').disabled = false;
    }
    return;
  }
  if (updating.has(previous.id)) return;
  updating.add(previous.id);
  el('undo').disabled = true;
  try {
    if (previous.kind === 'move') {
      await store.saveItem(previous.id, { listId: previous.from, done: previous.wasDone });
      if (lastChange === previous) {
        lastChange = undefined;
        renderUndo();
      }
      return;
    }
    const restored = await store.setDone(previous.id, previous.done, !previous.done, previous.change);
    if (previous.done) justRestored = { id: previous.id, at: performance.now() };
    if (lastChange === previous) {
      lastChange = undefined;
      renderUndo();
    }
    if (!restored) status('That item changed on another device.');
  } catch {
    status('Couldn’t undo the change. Try again.');
  } finally {
    updating.delete(previous.id);
    el('undo').disabled = false;
  }
};


function itemRows(entries) {
  const sheet = node('div', '', 'shelf');
  for (const item of entries) {
    const row = button('', event => {
      if (event.detail === 0 || tapMode === 'single') {
        lastTap = null;
        toggleItem(item, row);
        return;
      }
      const now = performance.now();
      if (lastTap?.id === item.id && now - lastTap.time < 420) {
        lastTap = null;
        toggleItem(item, row);
      } else {
        lastTap = { id: item.id, time: now };
      }
    }, item.done ? 'tile done' : 'tile');
    row.dataset.itemId = item.id;
    row.setAttribute('aria-pressed', String(item.done));
    row.setAttribute('aria-label', (item.done ? 'Put back ' : 'Cross off ') + item.name);
    const text = node('span', '', 'tile-text');
    text.append(node('b', item.name));
    const detail = [item.quantity, item.packageSize]
      .map(part => (part || '').trim()).filter(Boolean).join(', ');
    if (detail) text.append(node('small', detail));
    row.append(itemIcon(item.name, item.category), text);
    if (justRestored?.id === item.id && performance.now() - justRestored.at < 1200 && !item.done) {
      justRestored = undefined;
      row.classList.add('arriving');
      setTimeout(() => row.classList.remove('arriving'), 400);
    }

    const edit = button('', event => { event.stopPropagation(); openEdit(item); }, 'tile-edit');
    edit.dataset.itemId = item.id;
    edit.setAttribute('aria-label', 'Edit ' + item.name);
    edit.append(el('edit-icon').content.cloneNode(true));
    row.append(edit);
    sheet.append(row);
  }
  return sheet;
}

function openEdit(item) {
  editingId = item.id;
  editForm.elements.name.value = item.name;
  // "New" is not an aisle you can pick, so it is only offered while the item
  // is still sitting in it, and it goes again the moment you choose a real
  // one. That way the picker tells the truth about where the item is.
  const aisle = aisleFor(item.category);
  const aisles = editForm.elements.category;
  aisles.querySelector('option[value="' + unknownAisle + '"]')?.remove();
  if (aisle === unknownAisle) aisles.prepend(new Option(unknownAisle));
  aisles.value = aisle;
  editForm.elements.quantity.value = item.quantity || '';
  editForm.elements.packageSize.value = item.packageSize || '';
  el('category-field').hidden = current().type === 'General';
  // Which shop it is on, and the way off it. Nowhere to go with one list,
  // so the field stays out of the way until there is somewhere.
  const picker = editForm.elements.listId;
  picker.replaceChildren(...[...lists].sort(sortMode === 'alpha' ? byName : byPosition)
    .map(entry => new Option(entry.name, entry.id)));
  picker.value = item.listId;
  el('item-store-field').hidden = lists.length < 2;
  openSheet(el('edit-dialog'));
}

function render() {
  const shopping = Boolean(current());
  const settingsView = !shopping && view === 'settings';
  el('lists-screen').hidden = shopping || settingsView;
  el('settings-screen').hidden = !settingsView;
  el('list-screen').hidden = !shopping;
  el('lists-header').hidden = shopping || settingsView || editingLists;
  el('edit-header').hidden = shopping || settingsView || !editingLists;
  el('edit-bar').hidden = shopping || settingsView || !editingLists;
  el('settings-header').hidden = !settingsView;
  el('shopping-header').hidden = !shopping;
  el('tabs').hidden = shopping || !activeSession || editingLists;
  for (const tab of document.querySelectorAll('.tab')) {
    const here = tab.dataset.tab === (settingsView ? 'settings' : 'lists');
    if (here) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  showComposer(shopping);
  if (current()) {
    renderItems();
    renderSuggestions();
  } else {
    renderLists();
  }
}

// Whether what the app has learned has arrived yet. The screen no longer
// waits for it, so until it is here the app must not write to it: an item
// added in those first moments would otherwise record the word list's answer
// over an aisle you had chosen yourself.
let taught = false;

const collections = {
  lists: data => { lists = data; },
  items: data => { items = data; },
  history: data => { history = data; taught = true; },
  // The barcodes you have named yourself. Stored locally and always
  // trusted ahead of anything a database says.
  barcodes: data => { barcodes = data; }
};

function watchCollections() {
  stops.forEach(stop => stop());
  collectionErrors.clear();
  // Draw as soon as there is something to draw. The lists and what is on
  // them are the screen; what the app has learned and the barcodes you have
  // named are needed only once you start adding, and waiting for all four
  // meant staring at "Loading your lists" until the slowest one answered.
  const needed = new Set(['lists', 'items']);
  stops = Object.entries(collections).map(([path, consume]) => store.watch(path, data => {
    consume(data);
    needed.delete(path);
    if (needed.size || collectionErrors.size) return;
    status('');
    render();
  }, error => {
    collectionErrors.set(path, error);
    status('Couldn’t read your saved lists. Refresh to try again.');
  }));
}

function setup(dataStore) {
  store = dataStore;
  activeSession = Symbol('local session');
  document.documentElement.classList.add('pull-refresh-enabled');
  status('Loading your lists…');
  watchCollections();
}

installPullRefresh(
  document.body,
  el('pull-refresh'),
  // Not while a sheet is up, and not while the camera is. Pulling the page
  // about under the scanner swallowed the taps meant for its buttons.
  () => Boolean(activeSession) && !document.querySelector('dialog[open]')
    && !document.documentElement.classList.contains('scanning'),
  async () => {
    const user = activeSession;
    try {
      checkForUpdate();
      await store.refresh(Object.keys(collections));
      if (activeSession !== user) return false;
      status('');
      if (collectionErrors.size) watchCollections();
      return true;
    } catch (error) {
      if (activeSession !== user) return false;
      status('Couldn’t read your saved lists. Try again.');
      return false;
    }
  }
);

const preferenceKey = 'mylist.preferences';
try {
  recentList = localStorage.getItem('mylist.recent');
  const saved = JSON.parse(localStorage.getItem(preferenceKey));
  tapMode = saved?.tapMode === 'single' ? 'single' : 'double';
  showDoneDefault = saved?.showDoneDefault === true;
  sortMode = saved?.sortMode === 'alpha' ? 'alpha' : 'manual';
} catch {
  // Keep the defaults when preferences cannot be read.
}
const settings = installSettings({
  read: () => ({ tapMode, showDoneDefault }),
  save(next) {
    localStorage.setItem(preferenceKey, JSON.stringify({ ...next, sortMode }));
    if (showDoneDefault !== next.showDoneDefault) showDone = next.showDoneDefault;
    ({ tapMode, showDoneDefault } = next);
    lastTap = null;
    renderItems();
  }
});

// Remembering the choice made with the eye, so it holds from one shop to the
// next and from one visit to the next instead of resetting underneath you.
function rememberPreferences() {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify({ tapMode, showDoneDefault, sortMode }));
  } catch {
    // It still holds for this visit.
  }
}
el('search').oninput = () => { renderLists(); renderPicked(); };
el('back').onclick = () => openList(undefined);

// Thumb swipe from the left edge, the way every iOS app goes back.
// Swiping back the way a phone does it. The screen you are on follows your
// thumb one to one, and the screen you came from is there underneath it the
// whole way, sliding in at a third of the pace.
//
// Two things make or break this. The first is that iPhones claim a swipe from
// the left edge for their own back gesture, and the only moment you can take
// it back is the instant the finger lands, which means a touchstart listener
// that is allowed to say no. The second is that moving things by custom
// property makes the browser rethink the whole page on every frame, which is
// what turns a slide into a stutter. Everything here is moved directly.
// Keeping the list on screen while the keyboard is up.
//
// An iPhone does not shrink the page for the keyboard in a home screen app.
// The moment you tap the add field it hunts for that field and scrolls the
// whole page to find it, and it does that before anything here has had the
// chance to lift the field clear. Then it never scrolls back, which is how
// the shop ends up above the top of the screen.
//
// Two things stop it. The field is put where it is going to end up the
// instant you tap, using the keyboard height measured last time, so there is
// nothing left to hunt for. And the page is pinned where you left it for as
// long as the keyboard takes to slide up, so a scroll that slips through is
// undone within a frame.
const keyboardKey = 'mylist.keyboard';

function trackKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  let known = 0;
  let holdUntil = 0;
  let holdAt = 0;

  try { known = Number(localStorage.getItem(keyboardKey)) || 0; } catch { /* First run. */ }

  const place = covered => {
    root.style.setProperty('--keyboard', covered + 'px');
    root.classList.toggle('keyboard-up', covered > 90);
  };

  let shown = -1;
  const update = () => {
    const covered = Math.max(0, Math.round(innerHeight - view.height - view.offsetTop));
    // A modal must fit the *visible* viewport, not the layout viewport.
    // Keep this independent of the composer's keyboard prediction.
    const visibleHeight = Math.round(view.height);
    const visibleTop = Math.max(0, Math.round(view.offsetTop));
    root.style.setProperty('--sheet-height', visibleHeight + 'px');
    root.style.setProperty('--sheet-bottom', Math.max(0, innerHeight - visibleTop - visibleHeight) + 'px');
    root.classList.toggle('sheet-viewport-reduced', innerHeight - visibleHeight > 90 && view.scale <= 1.05);
    if (covered !== shown) {
      shown = covered;
      place(covered);
    }
    if (covered > 90 && covered !== known) {
      known = covered;
      try { localStorage.setItem(keyboardKey, String(known)); } catch { /* Fine for now. */ }
    }
  };

  // A home screen app does not always tell us the keyboard arrived. It
  // quietly shrinks the part you can see and says nothing, so while a field
  // has the cursor we look for ourselves every frame instead of waiting to
  // be told.
  let watching = false;
  const watch = () => {
    update();
    if (watching) requestAnimationFrame(watch);
  };

  const hold = () => {
    if (performance.now() > holdUntil) return;
    if (Math.abs(window.scrollY - holdAt) > 1) window.scrollTo(0, holdAt);
    requestAnimationFrame(hold);
  };

  addEventListener('focusin', event => {
    if (!event.target.matches('input, textarea')) return;
    // A sheet is pinned where it is, so it needs the keyboard measured but
    // not the page held still underneath it.
    if (!event.target.closest('dialog')) {
      holdAt = window.scrollY;
      holdUntil = performance.now() + 700;
      if (known) { shown = known; place(known); }
      requestAnimationFrame(hold);
    }
    if (!watching) { watching = true; requestAnimationFrame(watch); }
  }, true);

  addEventListener('focusout', () => {
    watching = false;
    // The keyboard takes a moment to leave; catch up once it has gone.
    setTimeout(update, 60);
    setTimeout(update, 400);
  }, true);

  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  update();
}
trackKeyboard();

function enableEdgeBack() {
  const shell = document.body;
  const edge = 28;
  const commit = 6;
  const settleTime = 300;
  let swipe = null;
  let stage = null;
  let frame = 0;
  let pending = 0;
  let settleTimer;

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function goingBackTo() {
    if (document.querySelector('dialog[open]')) return null;
    return current() && !editingLists ? 'list' : null;
  }

  // A still copy of the screen of lists, to sit behind the one you are leaving.
  function buildGhost() {
    renderLists();
    const layer = node('div', '', 'back-ghost');
    layer.setAttribute('aria-hidden', 'true');
    const head = document.querySelector('header').cloneNode(true);
    const body = document.querySelector('main').cloneNode(true);
    head.querySelector('#lists-header').hidden = false;
    head.querySelector('#edit-header').hidden = true;
    head.querySelector('#settings-header').hidden = true;
    head.querySelector('#shopping-header').hidden = true;
    body.querySelector('#lists-screen').hidden = false;
    body.querySelector('#list-screen').hidden = true;
    body.querySelector('#settings-screen').hidden = true;
    for (const inside of [head, body]) {
      for (const tagged of inside.querySelectorAll('[id]')) tagged.removeAttribute('id');
    }
    layer.append(head, body, node('div', '', 'back-shade'));
    shell.append(layer);
    return layer;
  }

  function buildStage() {
    shell.classList.add('swiping');
    const ghost = buildGhost();
    // One surface behind the header, the list and the dock, so the screen you
    // are leaving travels as a single card and nothing shows through the gaps.
    const cover = node('div', '', 'swipe-cover');
    shell.append(cover);
    return {
      movers: [cover, document.querySelector('header'), document.querySelector('main'), document.querySelector('.dock')],
      ghost,
      shade: ghost.querySelector('.back-shade'),
      extra: [cover, ghost]
    };
  }

  function paint(dx) {
    if (!stage) return;
    const part = Math.min(1, Math.max(0, dx / innerWidth));
    for (const mover of stage.movers) mover.style.transform = 'translate3d(' + dx + 'px, 0, 0)';
    // The screen underneath never moves. It is the sheet of paper the top one
    // is being slid off, and it only lightens as more of it comes into view.
    if (stage.shade) stage.shade.style.opacity = String(0.12 * (1 - part));
  }

  function schedule(dx) {
    pending = dx;
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; paint(pending); });
  }

  function clear() {
    clearTimeout(settleTimer);
    cancelAnimationFrame(frame);
    frame = 0;
    shell.classList.remove('swiping', 'settling');
    if (stage) {
      // Put everything back with transitions held off for the frame, so the
      // real screen is simply there and never slides in behind the swipe.
      for (const mover of stage.movers) {
        mover.style.transition = 'none';
        mover.style.removeProperty('transform');
      }
      void shell.offsetWidth;
      for (const mover of stage.movers) mover.style.removeProperty('transition');
      for (const gone of stage.extra) gone.remove();
    }
    stage = null;
  }

  const release = event => {
    if (!swipe) return;
    const { dx, active, target } = swipe;
    // A thumb that paused before lifting was not flicking, whatever it was
    // doing a moment ago.
    const paused = event && event.timeStamp - swipe.lastAt > 120;
    const speed = paused ? 0 : swipe.speed;
    swipe = null;
    if (!active) { clear(); return; }
    const far = dx > innerWidth * 0.33 || (speed > 0.45 && dx > 48);
    const finish = () => {
      openList(undefined, true);
      clear();
    };
    if (calm()) { if (far) finish(); else clear(); return; }
    cancelAnimationFrame(frame);
    frame = 0;
    shell.classList.add('settling');
    paint(far ? innerWidth : 0);
    settleTimer = setTimeout(far ? finish : clear, settleTime);
  };

  // Not passive. Saying no here is the only way to stop the iPhone running its
  // own back gesture over the top of this one.
  addEventListener('touchstart', event => {
    if (event.touches.length !== 1) return;
    const target = goingBackTo();
    if (!target) return;
    const touch = event.touches[0];
    if (touch.clientX > edge) return;
    if (event.cancelable) event.preventDefault();
    clearTimeout(settleTimer);
    shell.classList.remove('settling');
    swipe = {
      x: touch.clientX, y: touch.clientY, dx: 0, active: false, target,
      lastX: touch.clientX, lastAt: event.timeStamp, speed: 0
    };
  }, { passive: false });

  addEventListener('touchmove', event => {
    if (!swipe) return;
    const touch = event.touches[0];
    const dx = touch.clientX - swipe.x;
    const dy = touch.clientY - swipe.y;
    if (!swipe.active) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < commit) return;
      if (dx <= Math.abs(dy)) { swipe = null; return; }
      swipe.active = true;
      stage = buildStage(swipe.target);
    }
    if (event.cancelable) event.preventDefault();
    // Smoothed, and blind to gaps too short to measure, so one stray frame
    // cannot read as a flick.
    const gap = event.timeStamp - swipe.lastAt;
    if (gap >= 4) {
      const instant = (touch.clientX - swipe.lastX) / gap;
      swipe.speed = swipe.speed * 0.4 + instant * 0.6;
      swipe.lastX = touch.clientX;
      swipe.lastAt = event.timeStamp;
    }
    swipe.dx = Math.max(0, dx);
    schedule(Math.min(swipe.dx, innerWidth));
  }, { passive: false });

  addEventListener('touchend', release);
  addEventListener('touchcancel', release);
}
enableEdgeBack();
el('visibility').onclick = () => {
  showDone = !showDone;
  showDoneDefault = showDone;
  rememberPreferences();
  settings.sync();
  lastTap = null;
  renderItems();
};
el('item-composer').onkeydown = event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  nameInput.value = '';
  nameInput.blur();
};
// The ten icons, laid out the same way whether you are making a list or
// changing one.
function buildIconGrid(host, selected) {
  const grid = host.querySelector('.icon-grid');
  const picks = iconChoices.map(choice => {
    const pick = button('', () => {
      for (const other of picks) other.setAttribute('aria-pressed', String(other === pick));
      grid.dataset.icon = choice.key;
    }, 'icon-pick');
    pick.setAttribute('aria-pressed', String(choice.key === selected));
    pick.setAttribute('aria-label', choice.label);
    pick.append(drawShape(choice.key), node('span', choice.label));
    return pick;
  });
  grid.dataset.icon = selected;
  grid.replaceChildren(...picks);
}
const chosenIcon = host => host.querySelector('.icon-grid').dataset.icon || defaultIcon;

el('new-list').onclick = () => {
  listForm.reset();
  buildIconGrid(el('icon-choice'), defaultIcon);
  openSheet(el('list-dialog'));
};
for (const category of categories) editForm.elements.category.append(new Option(category));
document.querySelectorAll('[data-close]').forEach(control => {
  control.onclick = () => closeSheet(control.closest('dialog'));
});

// A sheet takes the focus itself, so no row sits there looking chosen, and
// a tap on the dimmed part behind it is a way out when you came to look
// rather than to change anything.
// The sheet takes the focus itself. Left to the browser the first field
// grabs it, the keyboard arrives before you asked for it, and in a home
// screen app the phone drags the heading off the top looking for the field.
function openSheet(sheet) {
  sheet.showModal();
  sheet.focus({ preventScroll: true });
}
for (const sheet of document.querySelectorAll('.bottom-sheet')) {
  sheet.addEventListener('click', event => {
    if (event.target === sheet) closeSheet(sheet);
  });
  sheet.addEventListener('cancel', event => {
    event.preventDefault();
    closeSheet(sheet);
  });
}

function closeSheet(sheet) {
  if (!sheet.classList.contains('bottom-sheet')) { sheet.close(); return; }
  sheet.classList.add('sheet-closing');
  setTimeout(() => { sheet.classList.remove('sheet-closing'); sheet.close(); }, 240);
}
nameInput.oninput = () => { sayByTheField(''); renderSuggestions(); };
el('add-button').onpointerdown = event => event.preventDefault();
el('add-item').onsubmit = event => { event.preventDefault(); addItem(nameInput.value); };

// Look up only codes that have no local name. Keep a failed request
// distinct from a successful search with no match.
const scanner = installScanner({
  onBarcode: async (code, signal) => {
    let found;
    try {
      found = await lookUpBarcode(code, barcodes, undefined, signal);
    } catch {
      return { ask: true, note: navigator.onLine
        ? 'Product lookup is unavailable. Try again later or name this item.'
        : 'You’re offline. Try again online or name this item.' };
    }
    if (!found) return { ask: true, note: 'No product name found. Name it once to remember it on this device.' };
    return {
      name: found.name,
      aisle: found.aisle,
      note: found.mine ? 'You named this one yourself.' : '',
      source: found.source
    };
  },
  onConfirm: (name, aisle) => addItem(name, { scanned: true, aisle }),
  onName: async (code, name) => {
    const added = await addItem(name, { scanned: true });
    try {
      await store.saveBarcode(canonicalBarcode(code), { name });
    } catch {
      return { say: 'Couldn’t remember this barcode. Check device storage.' };
    }
    return added;
  }
});

el('scan').onclick = () => {
  const list = current();
  if (list) scanner.open(list.name);
};

async function saveForm(event, errorMessage, save) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    await save(form);
    form.closest('dialog').close();
  } catch {
    let error = form.querySelector('.form-error');
    if (!error) {
      error = node('p', '', 'form-error');
      error.setAttribute('role', 'alert');
      form.querySelector('.actions').before(error);
    }
    error.textContent = errorMessage;
  } finally {
    submit.disabled = false;
  }
}
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('close', () => dialog.querySelector('form .form-error')?.remove());
});
listForm.onsubmit = event => saveForm(event, 'Couldn’t create the list. Check the name and try again.', async form => {
  const name = form.elements.name.value.trim();
  if (!name) throw new Error('Empty list name');
  const type = form.elements.aisles.checked ? 'Grocery' : 'General';
  const id = await store.createList({ name, store: name, type, icon: chosenIcon(el('icon-choice')) });
  openList(id);
});
const renameForm = el('rename-form');
el('rename-list').onclick = () => {
  closeMenus();
  const list = current();
  if (!list) return;
  renameForm.elements.name.value = list.name;
  buildIconGrid(el('rename-icon-choice'), iconFor(list));
  openSheet(el('rename-dialog'));
};
renameForm.onsubmit = event => saveForm(event, 'Couldn’t rename the list. Check the name and try again.', async form => {
  const list = current();
  const name = form.elements.name.value.trim();
  if (!list || !name) throw new Error('Empty list name');
  await store.renameList(list.id, { name, store: name, icon: chosenIcon(el('rename-icon-choice')) });
});

editForm.onsubmit = event => saveForm(event, 'Couldn’t save that. Try again in a moment.', async form => {
  const name = form.elements.name.value.trim();
  if (!name) throw new Error('Empty item name');
  const was = items.find(entry => entry.id === editingId);
  const goingTo = el('item-store-field').hidden ? '' : form.elements.listId.value;
  // Moved because the shop did not have it, so it arrives wanting buying
  // rather than carrying its tick across. Its aisle comes with it.
  const moving = was && goingTo && goingTo !== was.listId;
  await store.saveItem(editingId, {
    name,
    category: form.elements.category.value,
    quantity: form.elements.quantity.value.trim(),
    packageSize: form.elements.packageSize.value.trim(),
    ...(moving ? { listId: goingTo, done: false } : {})
    // Leaving it under New teaches the app nothing, so the item stays at the
    // bottom until you tell it where the thing actually lives.
  }, current()?.type === 'Grocery' && worthRemembering(form.elements.category.value)
    ? form.elements.category.value : null);
  if (moving) {
    lastChange = {
      kind: 'move', id: was.id, name,
      from: was.listId, wasDone: Boolean(was.done),
      toName: lists.find(entry => entry.id === goingTo)?.name || 'the other list'
    };
    renderUndo();
  }
});

// The tab bar. Two places to be, and the one you are in is lit.
for (const tab of document.querySelectorAll('.tab')) {
  tab.onclick = () => {
    if (tab.dataset.tab === 'settings') settings.sync();
    else setEditingLists(false);
    view = tab.dataset.tab;
    render();
  };
}

// The menu under the three dots.
// Two menus, one on the lists screen and one inside a list. They behave the
// same: tap the dots to open, tap anywhere else or press Escape to close.
const menus = [['list-menu', 'list-menu-button'], ['shopping-menu', 'shopping-menu-button']];

function showMenu(panel, open) {
  el(panel).hidden = !open;
  const button = menus.find(([name]) => name === panel)[1];
  el(button).setAttribute('aria-expanded', String(open));
}
function closeMenus() {
  for (const [panel] of menus) if (!el(panel).hidden) showMenu(panel, false);
}
function openMenu(open) { showMenu('list-menu', open); }

for (const [panel, button] of menus) {
  el(button).onclick = event => {
    event.stopPropagation();
    const wasShut = el(panel).hidden;
    closeMenus();
    // Work out what the rows say before anyone sees them.
    if (panel === 'shopping-menu') renderClearDone();
    showMenu(panel, wasShut);
  };
}
document.addEventListener('click', event => {
  for (const [panel] of menus) {
    if (!el(panel).hidden && !el(panel).contains(event.target)) showMenu(panel, false);
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeMenus();
});

el('menu-sort').onclick = () => {
  openMenu(false);
  for (const choice of document.querySelectorAll('.sort-choice')) {
    choice.setAttribute('aria-pressed', String(choice.dataset.sort === sortMode));
  }
  openSheet(el('sort-dialog'));
};
for (const choice of document.querySelectorAll('.sort-choice')) {
  choice.onclick = () => {
    sortMode = choice.dataset.sort;
    rememberPreferences();
    renderLists();
    closeSheet(el('sort-dialog'));
  };
}

el('menu-edit').onclick = () => { openMenu(false); setEditingLists(true); };

// Clearing out after a shop. One tap takes away everything you crossed off
// on this list, and the Undo bar waits longer than usual, because that is a
// lot to lose to a mistap.
function renderClearDone() {
  const gone = current() ? crossedOff(items, current().id) : [];
  el('menu-clear-done').disabled = gone.length === 0;
  el('clear-done-count').textContent = gone.length || '';
  return gone;
}

let clearing = false;
el('menu-clear-done').onclick = async () => {
  const gone = renderClearDone();
  closeMenus();
  if (!gone.length || clearing) return;
  clearing = true;
  const user = activeSession;
  try {
    await store.clearItems(gone.map(item => item.id));
    if (activeSession !== user) return;
    lastAction = ++actionSequence;
    lastChange = { kind: 'cleared', entries: gone.map(({ id, ...rest }) => ({ id, ...rest })) };
    renderUndo();
  } catch {
    status('Couldn’t clear those items. Try again.');
  } finally {
    clearing = false;
  }
};
// Putting older things where they belong now. The app only ever filed an
// item at the moment it went on a list, so anything added before it knew a
// word is still sitting wherever it guessed back then. Worse, it wrote that
// guess down as though you had taught it, so adding the thing again brought
// it straight back to the wrong aisle.
//
// Nothing moves until you have seen the whole list of what would move.
let tidying = false;
el('tidy-aisles').onclick = () => {
  const moves = misfiled(items, lists);
  const memories = staleMemories(history);
  const sheet = el('tidy-dialog');
  const names = el('tidy-moves');
  names.textContent = '';

  if (!moves.length && !memories.length) {
    el('tidy-title').textContent = 'Nothing to tidy';
    el('tidy-detail').textContent = 'Everything is already where it belongs.';
    el('tidy-go').hidden = true;
  } else {
    el('tidy-title').textContent = 'Move these?';
    el('tidy-detail').textContent = moves.length
      ? 'Only things the app guessed at. Anything you filed yourself stays put.'
      : 'Nothing on your lists moves. This only corrects what the app thinks it learned.';
    el('tidy-go').hidden = false;
    // The same thing can be on more than one list. It is one decision, so it
    // reads as one line, and the note above says how many items that is.
    const shown = new Map();
    for (const move of moves) {
      const key = move.name + '|' + move.from + '|' + move.to;
      if (!shown.has(key)) shown.set(key, move);
    }
    if (moves.length > shown.size) {
      el('tidy-detail').textContent = moves.length + ' items, some on more than one list. '
        + 'Anything you filed yourself stays put.';
    }
    for (const move of shown.values()) {
      const row = node('li');
      row.append(node('b', move.name), node('small', move.from + ' to ' + move.to));
      names.append(row);
    }
  }
  openSheet(sheet);
};

el('tidy-go').onclick = async () => {
  if (tidying) return;
  const moves = misfiled(items, lists);
  const memories = staleMemories(history);
  if (!moves.length && !memories.length) return closeSheet(el('tidy-dialog'));
  tidying = true;
  el('tidy-go').disabled = true;
  const user = activeSession;
  try {
    await store.refileItems(moves, memories);
    closeSheet(el('tidy-dialog'));
    if (activeSession !== user) return;
    // No way back offered. The sheet showed every move before you agreed to
    // it, so there is nothing here you have not already seen and said yes
    // to. Clearing crossed-off items keeps its Undo because that one just
    // happens, with nothing shown first.
    status('');
  } catch {
    el('tidy-detail').textContent = 'Couldn’t move those. Check your available device storage and try again.';
  } finally {
    tidying = false;
    el('tidy-go').disabled = false;
  }
};

// How tall the bottom bar is right now, so whatever is docked at the foot of
// the screen can sit above it. Measured rather than guessed: the safe area
// below it is a different size on every phone.
const measureTabs = () => {
  const bar = el('tabs');
  const height = bar.hidden ? 0 : Math.round(bar.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--tabs', height + 'px');
};
measureTabs();
new ResizeObserver(measureTabs).observe(el('tabs'));
new MutationObserver(measureTabs).observe(el('tabs'), { attributes: true, attributeFilter: ['hidden'] });

el('editing-done').onclick = () => setEditingLists(false);

// While you are tidying, a list row offers to go rather than to open.
function setEditingLists(on) {
  editingLists = on;
  picked.clear();
  document.body.classList.toggle('editing-lists', on);
  renderLists();
  renderPicked();
  render();
}

el('select-all').onclick = () => {
  const all = visibleLists();
  if (all.length && all.every(list => picked.has(list.id))) picked.clear();
  else for (const list of all) picked.add(list.id);
  renderLists();
  renderPicked();
};

el('delete-picked').onclick = () => {
  const going = lists.filter(list => picked.has(list.id));
  if (!going.length) return;
  el('confirm-title').textContent = going.length === 1 ?
    'Delete ' + going[0].name + '?' : 'Delete ' + going.length + ' lists?';
  el('confirm-detail').textContent = going.length === 1 ?
    'This takes the list and everything on it, and you can\u2019t undo it.' :
    'This takes them and everything on them, and you can\u2019t undo it.';
  openSheet(el('confirm-dialog'));
};

el('confirm-go').onclick = async () => {
  const going = lists.filter(list => picked.has(list.id));
  const go = el('confirm-go');
  go.disabled = true;
  try {
    for (const list of going) await removeList(list);
    picked.clear();
    closeSheet(el('confirm-dialog'));
    renderLists();
    renderPicked();
  } catch {
    el('confirm-detail').textContent = 'Couldn\u2019t delete those. Try again.';
  } finally {
    go.disabled = false;
  }
};



status('Opening MyList…');
connect().then(setup).catch(() => status('Couldn’t open device storage. Check browser storage settings and reload.'));


// Data stays on the device. A separate backup file protects against cleared
// website data. No customer files are sent anywhere.
function backupMessage(message) { el('settings-error').textContent = message; }
el('export-backup').onclick = async () => {
  try {
    const data = await store.snapshot();
    const payload = { app: 'MyList', format: 1, data, preferences: { tapMode, showDoneDefault, sortMode } };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'MyList-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    backupMessage('Backup prepared. Keep the downloaded file somewhere safe.');
  } catch { backupMessage('Couldn’t create a backup. Try again.'); }
};
el('import-backup').onclick = () => el('backup-file').click();
let pendingBackup;
el('backup-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 15_000_000) throw new Error('File too large');
    pendingBackup = validateBackup(JSON.parse(await file.text()));
    el('restore-detail').textContent = 'Replace all saved lists, items and preferences with this backup? This cannot be undone. Export a backup first if needed.';
    openSheet(el('restore-dialog'));
  } catch { pendingBackup = undefined; backupMessage('That file is not a valid MyList backup. Nothing changed.'); }
};
el('restore-dialog').addEventListener('close', () => { pendingBackup = undefined; });
el('restore-go').onclick = async () => {
  if (!pendingBackup) return;
  const control = el('restore-go');
  control.disabled = true;
  const candidate = pendingBackup;
  let previousPrefs, preferencesWritten = false, dataRestored = false;
  try {
    previousPrefs = localStorage.getItem(preferenceKey);
    localStorage.setItem(preferenceKey, JSON.stringify(candidate.preferences));
    preferencesWritten = true;
    await store.replace(candidate.state);
    dataRestored = true;
    ({ tapMode, showDoneDefault, sortMode } = candidate.preferences);
    showDone = showDoneDefault;
    selectedId = undefined;
    lastChange = undefined;
    renderUndo(); settings.sync(); render();
    closeSheet(el('restore-dialog'));
    backupMessage('Backup restored.');
  } catch {
    if (preferencesWritten && !dataRestored) {
      try { previousPrefs === null ? localStorage.removeItem(preferenceKey) : localStorage.setItem(preferenceKey, previousPrefs); } catch {}
    }
    el('restore-detail').textContent = dataRestored ? 'Lists restored, but the screen could not refresh. Reload MyList.' : 'Couldn’t restore the backup. Your list data was not replaced.';
  } finally { control.disabled = false; }
};
el('install-help').onclick = () => openSheet(el('install-dialog'));
el('privacy-help').onclick = () => openSheet(el('privacy-dialog'));
const checkForUpdate = installUpdates(
  () => Boolean(document.querySelector('dialog[open]')) || scanner.isOpen()
    || nameInput.value.trim() !== '' || el('search').value.trim() !== ''
    || editingLists || updating.size > 0 || Boolean(lastChange),
  message => { el('update-status').textContent = message; }
);
el('check-update').onclick = () => checkForUpdate();
