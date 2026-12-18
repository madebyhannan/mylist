import { shelfFromWords } from './shelves.js';

export const categories = ['Produce', 'Meat', 'Seafood', 'Dairy & Eggs', 'Bakery',
  'Pantry', 'Frozen', 'Beverages', 'Household', 'Personal Care', 'Other'];

// Meat and seafood shared an aisle until they were separated. Anything saved
// under the old name still reads as Meat, so nothing already on a list ends
// up in an aisle the app no longer knows about.
const retired = { 'Meat & Seafood': 'Meat' };
export const aisleFor = category => retired[category] || category || 'Other';

// Where an item sits when the app has never seen it and cannot guess. It is
// not an aisle, so it is not in the list above and never appears in the aisle
// picker as something to choose. It sorts last, so a new item waits at the
// bottom of the list rather than being filed into the wrong aisle, where it
// would be walked past. Once you tell the app where it lives, or it learns
// from a previous shop, it moves up to its real aisle.
export const unknownAisle = 'New';

// Whether an aisle is worth writing down against a name for next time. "New"
// never is: it means the app does not know, and remembering it would teach
// the app that the thing lives at the bottom of the list forever.
export const worthRemembering = category => Boolean(category) && category !== unknownAisle;

export const normalize = value => value.normalize('NFKC').trim().toLowerCase();
export function suggestions(history, query) {
  const term = normalize(query);
  if (!term) return [];
  return history.filter(item => normalize(item.name).includes(term))
    .sort((a, b) => Number(normalize(b.name).startsWith(term)) -
      Number(normalize(a.name).startsWith(term)) || a.name.localeCompare(b.name)).slice(0, 5);
}

// Where a thing belongs. What you have told the app before always wins,
// because you were the one standing in the shop. Failing that it reads the
// name for a word it knows. Failing that it says so, rather than guessing.
export function categoryFor(name, history, type) {
  if (type === 'General') return 'Other';
  const prior = history.find(item => normalize(item.name) === normalize(name));
  if (prior) return aisleFor(prior.category);
  return shelfFromWords(normalize(name)) || unknownAisle;
}

// Two names that differ only by a trailing s are the same thing in a trolley,
// so Leek and Leeks never count as two items or as a near miss.
const root = name => normalize(name).replace(/s$/, '');
export const sameItem = (a, b) => root(a) === root(b);

// How many slips of the thumb apart two words are. A swapped pair of letters
// counts as one, because that is the typo people actually make. Gives up as
// soon as it is further apart than we care about.
export function slips(a, b, cap) {
  if (a === b) return 0;
  const rows = [[...Array(b.length + 1).keys()]];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i, ...Array(b.length).fill(0)];
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let step = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        step = Math.min(step, rows[i - 2][j - 2] + 1);
      }
      rows[i][j] = step;
      if (step < best) best = step;
    }
    if (best > cap) return cap + 1;
  }
  return rows[a.length][b.length];
}

// The closest thing you have bought before, when what you typed looks like a
// slip rather than something new. Short words are left alone, because tea and
// pea are both real and one letter apart.
export function nearMiss(name, known) {
  const typed = normalize(name);
  if (typed.length < 4) return null;
  const allowed = typed.length >= 7 ? 2 : 1;
  let best = null;
  for (const candidate of known) {
    if (sameItem(candidate, name)) return null;
    const other = normalize(candidate);
    if (Math.abs(other.length - typed.length) > allowed) continue;
    const apart = slips(typed, other, allowed);
    if (apart <= allowed && (!best || apart < best.apart)) best = { name: candidate, apart };
  }
  return best && best.name;
}

// What a shop leaves behind: everything on this list you crossed off. These
// are the ones "Clear crossed off" takes away.
export const crossedOff = (items, listId) =>
  items.filter(item => item.listId === listId && item.done);

export const clearedLabel = count =>
  count === 1 ? '1 item cleared' : count + ' items cleared';

// Things sitting in the wrong place because of what the app used to know.
// Only Other and New are worth moving. Any real aisle is either something
// you chose or something the app got right, and neither is ours to touch.
// A list without aisles is left alone entirely.
export function misfiled(items, lists) {
  const byAisle = new Set(lists.filter(list => list.type !== 'General').map(list => list.id));
  return items
    .filter(item => byAisle.has(item.listId))
    .map(item => {
      const from = aisleFor(item.category);
      if (from !== 'Other' && from !== unknownAisle) return null;
      const to = shelfFromWords(normalize(item.name));
      return to && to !== from ? { id: item.id, name: item.name, from, to } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// The same for what the app believes it has learned. An entry saying Other
// was most likely never your choice: until recently every new name wrote the
// app's own guess here, and Other was what it said when it did not know.
// Left alone, that memory keeps pulling the thing back to the wrong place
// every time you add it again.
export function staleMemories(history) {
  return history
    .map(entry => {
      const from = aisleFor(entry.category);
      if (from !== 'Other' && from !== unknownAisle) return null;
      const to = shelfFromWords(normalize(entry.name));
      return to && to !== from ? { name: entry.name, from, to } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

