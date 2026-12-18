// A barcode is only a number. Two things can turn it into a name: the ones
// you have named yourself, which are always right, and a free grocery
// database, which knows the big brands and is thin on own labels.


// Eight to fourteen digits covers every barcode on a grocery shelf. Anything
// else is a misread, and asking about it would only waste your time.
export const looksLikeBarcode = code => /^[0-9]{8,14}$/.test(code);

// American barcodes are twelve digits and the rest of the world uses
// thirteen, the same number with a nought on the front. The camera reports
// the short form and the databases mostly file the long one, so everything
// is kept under the long form and the same packet always lands in one place.
export function canonicalBarcode(code) {
  return /^[0-9]{12}$/.test(code) ? '0' + code : code;
}

// Both spellings, longest first, because a shop's own label is often only
// filed under one of them.
export function barcodeForms(code) {
  const long = canonicalBarcode(code);
  return long === code ? [code] : [long, code];
}

// Official product titles are written for a packet, not a shopping list. This
// keeps the brand and the thing and drops the rest, because a list you can
// read at arm's length is the whole point.
export function readableName(product) {
  const name = String(product?.product_name || '').replace(/\s+/g, ' ').trim();
  if (!name) return '';
  const brand = String(product?.brands || '').split(',')[0].replace(/\s+/g, ' ').trim();
  const full = brand && !name.toLowerCase().includes(brand.toLowerCase())
    ? brand + ' ' + name
    : name;
  return full.length > 60 ? full.slice(0, 60).trimEnd() : full;
}

// The database files every packet under a trail of categories, from the
// broadest down to the fussiest. These are the ones that mean an aisle in a
// shop. Anything not here, and there are thousands of them, is skipped.
const aisleTags = {
  'Frozen': ['frozen-foods', 'ice-cream', 'ice-creams', 'frozen-desserts',
    'frozen-vegetables', 'frozen-fruits', 'frozen-pizzas', 'frozen-meals'],
  'Produce': ['fruits', 'vegetables', 'fresh-fruits', 'fresh-vegetables',
    'salads', 'herbs', 'fresh-foods', 'legumes-and-their-products'],
  'Meat': ['meats', 'meat', 'poultry', 'hams', 'sausages', 'bacons',
    'charcuteries', 'prepared-meats', 'beef', 'pork', 'chicken'],
  'Seafood': ['seafood', 'fishes', 'fish', 'shellfish', 'crustaceans',
    'molluscs', 'smoked-fish'],
  'Dairy & Eggs': ['dairies', 'dairy', 'milks', 'cheeses', 'yogurts', 'butters',
    'creams', 'eggs', 'fermented-milk-products', 'fermented-dairy-desserts'],
  'Bakery': ['breads', 'bread', 'viennoiseries', 'pastries', 'bakery',
    'bakery-products', 'sandwich-bread'],
  'Pantry': ['groceries', 'canned-foods', 'pastas', 'rice', 'cereals',
    'breakfast-cereals', 'cereals-and-potatoes', 'condiments', 'sauces',
    'spreads', 'snacks', 'sweet-snacks', 'salty-snacks', 'biscuits',
    'biscuits-and-cakes', 'chocolates', 'confectioneries', 'nuts',
    'legumes', 'vegetable-oils', 'olive-oils', 'vinegars', 'honeys', 'jams',
    'spices', 'soups', 'crisps', 'chips', 'tinned-foods', 'dried-products',
    'baking-ingredients'],
  'Beverages': ['beverages', 'waters', 'spring-waters', 'juices',
    'fruit-juices', 'sodas', 'teas', 'coffees', 'alcoholic-beverages', 'wines',
    'beers', 'plant-based-beverages', 'carbonated-drinks'],
  'Household': ['household-cleaning', 'household-products', 'cleaners',
    'laundry', 'paper-products'],
  'Personal Care': ['hygiene', 'body-care', 'cosmetics', 'hair-care',
    'oral-hygiene', 'personal-care']
};

const aisleOfTag = new Map(Object.entries(aisleTags)
  .flatMap(([aisle, tags]) => tags.map(tag => [tag, aisle])));

// The fussiest category the database knows about is the most useful one, so
// the trail is read from its end. An ice cream is filed under dairy as well
// as frozen, and the freezer is where you would go looking for it.
export function aisleFromProduct(product) {
  const trail = Array.isArray(product?.categories_tags) ? product.categories_tags : [];
  for (let i = trail.length - 1; i >= 0; i--) {
    const aisle = aisleOfTag.get(String(trail[i]).replace(/^[a-z]{2}:/, ''));
    if (aisle) return aisle;
  }
  return '';
}

// Keep the confirmation sheet concise while crediting the actual catalog.
const catalogs = new Map([
  ['food', { name: 'Open Food Facts', url: 'https://world.openfoodfacts.org/' }],
  ['beauty', { name: 'Open Beauty Facts', url: 'https://world.openbeautyfacts.org/' }],
  ['petfood', { name: 'Open Pet Food Facts', url: 'https://world.openpetfoodfacts.org/' }],
  ['product', { name: 'Open Products Facts', url: 'https://world.openproductsfacts.org/' }]
]);
export const catalogSource = type => catalogs.get(type) || catalogs.get('food');

// Yours first, always. If you have named this barcode once, that name beats
// anything a database thinks, because you were holding the thing.
export async function lookUpBarcode(code, remembered, fetchJson = askTheDatabase, signal) {
  if (!looksLikeBarcode(code)) return null;
  const forms = barcodeForms(code);
  const yours = (remembered || []).find(entry => forms.includes(entry.id));
  if (yours?.name) return { name: yours.name, mine: true };
  for (const form of forms) {
    const product = await fetchJson(form, signal);
    const name = readableName(product);
    if (name) return { name, aisle: aisleFromProduct(product), source: catalogSource(product.product_type) };
  }
  return null;
}

// The universal read endpoint redirects cosmetics, pet food and other
// products to the appropriate partner. No camera frames or list data leave.
async function askTheDatabase(code, signal) {
  if (globalThis.navigator?.onLine === false) throw new Error('Offline');
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal?.throwIfAborted();
  signal?.addEventListener('abort', cancel, { once: true });
  // Beauty and household matches can require a second HTTPS connection.
  const timer = setTimeout(cancel, 12000);
  try {
    const url = 'https://world.openfoodfacts.org/api/v3/product/' + encodeURIComponent(code)
      + '?product_type=all&fields=code,product_name,product_name_en,brands,categories_tags,product_type'
      + '&lc=en&app_name=MyList&app_version=1.0.7';
    const response = await fetch(url, {
      signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Product lookup unavailable');
    const body = await response.json();
    const item = body?.product;
    if (body?.result?.id === 'product_not_found') return null;
    if (!item || canonicalBarcode(String(item.code ?? body.code)) !== canonicalBarcode(code)) {
      throw new Error('Unexpected product response');
    }
    const name = [item.product_name_en, item.product_name].find(v => typeof v === 'string' && v.trim());
    return { product_name: name, brands: typeof item.brands === 'string' ? item.brands : '',
      categories_tags: item.categories_tags, product_type: item.product_type };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
