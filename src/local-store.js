// Local-only durable adapter. All mutations (including aisle memory) commit
// atomically before notifying the UI. No network, credentials or seed data.
import { categories, normalize, unknownAisle } from './model.js';
import { iconChoices } from './icons.js';

const DB = 'mylist-v1';
const PATHS = ['lists', 'items', 'history', 'barcodes'];
const blank = () => ({ schema: 1, lists: [], items: [], history: [], barcodes: [] });
const copy = v => structuredClone(v);
const uid = () => crypto.randomUUID();
const fail = message => { throw new Error(message); };
const text = (value, max, empty = false) => {
  if (typeof value !== 'string' || value.length > max || (!empty && !value.trim())) fail('Invalid text');
  return value;
};
const idText = v => text(v, 128);
const boolean = v => typeof v === 'boolean' ? v : fail('Invalid flag');
const enumeration = (v, allowed) => allowed.includes(v) ? v : fail('Invalid choice');
const number = (v, min, max) => Number.isFinite(v) && v >= min && v <= max ? v : fail('Invalid number');
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const category = v => enumeration(v, [...categories, unknownAisle]);
const optional = (v, fn) => v === undefined ? {} : fn(v);

// Construct an allowlisted snapshot rather than trusting arbitrary imported fields.
export function validateSnapshot(input) {
  if (!plain(input) || input.schema !== 1) fail('Unsupported backup format');
  const result = blank();
  const map = (path, fn) => {
    if (!Array.isArray(input[path]) || input[path].length > 50000) fail('Invalid collection');
    const ids = new Set();
    result[path] = input[path].map(record => {
      if (!plain(record)) fail('Invalid record');
      const id = idText(record.id);
      if (ids.has(id)) fail('Duplicate record');
      ids.add(id);
      return { id, ...fn(record) };
    });
  };
  map('lists', r => ({
    name: text(r.name, 80), store: text(r.store, 80), type: enumeration(r.type, ['Grocery', 'General']),
    ...optional(r.icon, v => ({ icon: enumeration(v, iconChoices.map(c => c.key)) })),
    ...optional(r.position, v => ({ position: number(v, 0, 50000) }))
  }));
  const listIds = new Set(result.lists.map(r => r.id));
  map('items', r => ({
    listId: listIds.has(r.listId) ? r.listId : fail('Item has no list'),
    name: text(r.name, 120), category: category(r.category), done: boolean(r.done),
    ...optional(r.quantity, v => ({ quantity: text(v, 20, true) })),
    ...optional(r.packageSize, v => ({ packageSize: text(v, 40, true) })),
    ...optional(r.addedName, v => ({ addedName: text(v, 120) })),
    ...optional(r.addedAt, v => ({ addedAt: number(v, 0, 8640000000000000) })),
    ...optional(r.checkChange, v => ({ checkChange: text(v, 128, true) }))
  }));
  map('history', r => ({ name: text(r.name, 120), category: enumeration(r.category, categories) }));
  map('barcodes', r => {
    if (!/^[0-9]{8,14}$/.test(r.id)) fail('Invalid barcode');
    return { name: text(r.name, 120) };
  });
  if (JSON.stringify(result).length > 5_000_000) fail('Backup too large');
  return result;
}

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other MyList windows and try again'));
    request.onsuccess = () => resolve(request.result);
  });
}

// Transactions read the newest committed state, even in another tab, then
// commit the complete replacement in the same transaction. Never overwrite
// unreadable data with an empty list.
function transaction(db, mutate) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', mutate ? 'readwrite' : 'readonly');
    const records = tx.objectStore('state');
    let output, problem;
    const req = records.get('snapshot');
    req.onsuccess = () => {
      try {
        let state = req.result === undefined ? blank() : validateSnapshot(req.result);
        const result = mutate ? mutate(state) : undefined;
        if (mutate) {
          state = validateSnapshot(state);
          records.put(state, 'snapshot');
        }
        output = { state, result };
      } catch (e) { problem = e; tx.abort(); }
    };
    tx.oncomplete = () => resolve(output);
    tx.onabort = () => reject(problem || tx.error || new Error('Storage write interrupted'));
    tx.onerror = () => {}; // abort handler reports the actual failure
  });
}

export async function connect() {
  const db = await openDB();
  await transaction(db);
  const listeners = new Map(PATHS.map(k => [k, new Set()]));
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(DB) : null;
  const notify = state => {
    for (const path of PATHS) for (const listener of listeners.get(path)) {
      try { listener.callback(copy(state[path])); } catch (e) { console.error('MyList display error', e); }
    }
  };
  const read = async () => (await transaction(db)).state;
  const refresh = async () => { const s = await read(); notify(s); return s; };
  const change = async fn => {
    const { state, result } = await transaction(db, fn);
    notify(state);
    channel?.postMessage('changed');
    return result;
  };
  if (channel) channel.onmessage = () => refresh().catch(() => {});
  const find = (s, path, id) => s[path].find(r => r.id === id) || fail('Record no longer exists');
  const remember = (s, name, aisle) => {
    if (!aisle || aisle === unknownAisle) return;
    const old = s.history.find(r => normalize(r.name) === normalize(name));
    if (old) Object.assign(old, { name, category: aisle });
    else s.history.push({ id: uid(), name, category: aisle });
  };
  return {
    watch(path, callback, onError) {
      const entry = { callback, onError };
      listeners.get(path).add(entry);
      read().then(s => { if (listeners.get(path).has(entry)) callback(copy(s[path])); })
        .catch(e => onError?.(e));
      return () => listeners.get(path).delete(entry);
    },
    refresh,
    async snapshot() { return read(); },
    async replace(snapshot) {
      const validated = validateSnapshot(snapshot);
      await change(s => Object.assign(s, validated));
    },
    close() { channel?.close(); db.close(); },
    createList(record) {
      return change(s => { const id = uid(); s.lists.push({ ...record, id }); return id; });
    },
    renameList(id, update) { return change(s => Object.assign(find(s, 'lists', id), update)); },
    deleteList(id) { return change(s => {
      s.lists = s.lists.filter(r => r.id !== id);
      s.items = s.items.filter(r => r.listId !== id);
    }); },
    clearItems(ids) { return change(s => { const gone = new Set(ids); s.items = s.items.filter(r => !gone.has(r.id)); }); },
    restoreItems(entries) { return change(s => {
      for (const entry of entries) if (!s.items.some(r => r.id === entry.id)) s.items.push(copy(entry));
    }); },
    setListOrder(entries) { return change(s => {
      for (const [id, position] of entries) find(s, 'lists', id).position = position;
    }); },
    saveItem(id, item, rememberedCategory) { return change(s => {
      if (id) Object.assign(find(s, 'items', id), item);
      else s.items.push({ ...item, id: uid(), addedName: item.name, addedAt: Date.now(), checkChange: '' });
      if (rememberedCategory) remember(s, item.name, rememberedCategory);
    }); },
    refileItems(moves, memories, field = 'to') { return change(s => {
      for (const move of moves) find(s, 'items', move.id).category = move[field];
      for (const memory of memories) remember(s, memory.name, memory[field]);
    }); },
    saveBarcode(code, item) { return change(s => {
      const old = s.barcodes.find(r => r.id === code);
      if (old) Object.assign(old, item);
      else s.barcodes.push({ ...item, id: code });
    }); },
    setDone(id, expected, done, previousChange) { return change(s => {
      const item = s.items.find(r => r.id === id);
      if (!item || item.done !== expected || (item.checkChange || '') !== previousChange) return null;
      item.done = done;
      item.checkChange = uid();
      return item.checkChange;
    }); }
  };
}

export function validateBackup(input) {
  if (!plain(input) || input.app !== 'MyList' || input.format !== 1) fail('Not a MyList backup');
  const state = validateSnapshot(input.data);
  const prefs = input.preferences;
  if (!plain(prefs)) fail('Invalid preferences');
  return { state, preferences: {
    tapMode: enumeration(prefs.tapMode, ['single', 'double']),
    showDoneDefault: boolean(prefs.showDoneDefault),
    sortMode: enumeration(prefs.sortMode, ['alpha', 'manual'])
  } };
}
