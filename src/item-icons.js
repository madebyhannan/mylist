// Drawings for the tiles. Same rule as the list icons: 24 grid, line only,
// 1.8 stroke, rounded ends, nothing filled.

export const drawings = {
  apple: '<path d="M12 8.4c-1.1-1.5-2.9-2.2-4.5-1.5C5.4 7.8 4.4 10.6 5.3 13.6c.9 3.1 3 6.2 4.8 6.2.8 0 1.3-.3 1.9-.6.6.3 1.1.6 1.9.6 1.8 0 3.9-3.1 4.8-6.2.9-3-.1-5.8-2.2-6.7-1.6-.7-3.4 0-4.5 1.5z"/><path d="M12 8.4V5.8"/><path d="M12 6.4c1.3-1.6 3-1.8 3.8-1.7.1.8-.1 2.4-1.6 3.4"/>',
  banana: '<path d="M4.9 7.4c-.6 6.3 4 11.4 10.2 11.4 1.7 0 3-.3 3.9-.7.5-.2.4-.9-.1-1.1-2.1-.8-3.5-2.8-3.8-5.2"/><path d="M4.9 7.4c0-.6.5-1 1.1-.9.6.1 1 .6.9 1.2"/>',
  citrus: '<circle cx="12" cy="13.4" r="6.6"/><path d="M12 6.8v13.2M5.4 13.4h13.2"/><path d="M12 4.6v2.2"/>',
  melon: '<path d="M3.4 8.6h17.2A8.6 8.6 0 0 1 3.4 8.6z"/><path d="M5.8 8.6a6.2 6.2 0 0 0 12.4 0"/><circle cx="10" cy="12.4" r=".8"/><circle cx="14" cy="12.4" r=".8"/><circle cx="12" cy="15.2" r=".8"/>',
  avocado: '<path d="M12 4.2c-3.4 0-6 3.3-6 7.4 0 4.7 2.7 8.2 6 8.2s6-3.5 6-8.2c0-4.1-2.6-7.4-6-7.4z"/><ellipse cx="12" cy="13.6" rx="2.6" ry="3"/>',
  carrot: '<path d="M9.6 12 4.8 19.2c-.4.7.3 1.4 1 1l7.6-4.6z"/><path d="M13.4 11.6c1.4-2.6 4-4 6.4-3.8.2 2.4-1.2 5-3.8 6.4"/>',
  tomato: '<circle cx="12" cy="14" r="6.2"/><path d="M12 7.8V5.4"/><path d="M8.6 5.6c1 .9 2.2 1.4 3.4 1.4s2.4-.5 3.4-1.4"/>',
  leaf: '<path d="M19.4 4.6C10.8 4 5 8.2 5 14.2c0 2.2.8 4 1.8 5.2"/><path d="M19.4 4.6c.8 8.6-3.6 13.4-9.6 13.4-1.4 0-2.6-.3-3.4-.8"/><path d="M6.8 19.4C8 14.4 11.6 10.4 16.4 8.6"/>',
  milk: '<path d="M8 3.2h8l2 4v12.6a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7.2z"/><path d="M6 7.2h12"/><path d="M10.2 3.2v4"/>',
  eggs: '<ellipse cx="8.8" cy="14.2" rx="4" ry="5.3"/><ellipse cx="16.2" cy="15.8" rx="3.2" ry="4.2"/>',
  cheese: '<path d="M3.6 11.8 12.4 6.4l8 4.4v7.6a1.2 1.2 0 0 1-1.2 1.2H4.8a1.2 1.2 0 0 1-1.2-1.2z"/><circle cx="8.2" cy="14.6" r="1.1"/><circle cx="14.2" cy="16.4" r="1.1"/>',
  butter: '<path d="m3.6 13.4 5-5h11.8v6.2l-5 5H3.6z"/><path d="M3.6 13.4h11.8v6.2M15.4 13.4l5-5"/>',
  yogurt: '<path d="M6.4 7.6h11.2l-1.2 11.2a1.4 1.4 0 0 1-1.4 1.2H9a1.4 1.4 0 0 1-1.4-1.2z"/><path d="M5.2 4.8h13.6v2.8H5.2z"/>',
  bread: '<path d="M4.2 11.6c0-2.5 2-4.5 4.5-4.5h6.6c2.5 0 4.5 2 4.5 4.5 0 1.1-.9 2-2 2v5.4a1 1 0 0 1-1 1H7.2a1 1 0 0 1-1-1v-5.4c-1.1 0-2-.9-2-2z"/>',
  bagel: '<circle cx="12" cy="12.6" r="8"/><circle cx="12" cy="12.6" r="2.8"/>',
  chicken: '<path d="M18.4 5.6a4.8 4.8 0 0 0-7.8 5.2l-3.2 3.2a3.2 3.2 0 1 0 2.6 2.6l3.2-3.2a4.8 4.8 0 0 0 5.2-7.8z"/><path d="m7.4 16.6-2.8 2.8"/>',
  fish: '<path d="M3.4 12.6c3.4-4.4 7.4-6.6 12-6.6 2 0 3.6.4 4.8 1-1.2 1.4-1.8 3.2-1.8 5.6s.6 4.2 1.8 5.6c-1.2.6-2.8 1-4.8 1-4.6 0-8.6-2.2-12-6.6z"/><circle cx="8" cy="11.2" r=".9"/>',
  bag: '<path d="M6.4 8.4h11.2l1.2 11a1.4 1.4 0 0 1-1.4 1.6H6.6a1.4 1.4 0 0 1-1.4-1.6z"/><path d="M9 8.4V6.6a3 3 0 0 1 6 0v1.8"/>',
  pasta: '<path d="M5.4 8.6h13.2v8.6a3.2 3.2 0 0 1-3.2 3.2H8.6a3.2 3.2 0 0 1-3.2-3.2z"/><path d="M8.6 8.6V4.4M12 8.6V3.8M15.4 8.6V4.4"/>',
  bottle: '<path d="M10 3.2h4v2.6l2 2.8v10.2a1.4 1.4 0 0 1-1.4 1.4H9.4A1.4 1.4 0 0 1 8 18.8V8.6l2-2.8z"/><path d="M8 12h8"/>',
  jar: '<path d="M6.6 8.6h10.8v10.2a1.6 1.6 0 0 1-1.6 1.6H8.2a1.6 1.6 0 0 1-1.6-1.6z"/><path d="M5.8 4.6h12.4v4H5.8z"/>',
  can: '<ellipse cx="12" cy="6.4" rx="6.2" ry="2.4"/><path d="M5.8 6.4v11.2c0 1.3 2.8 2.4 6.2 2.4s6.2-1.1 6.2-2.4V6.4"/>',
  frozen: '<path d="M12 3.4v17.2M4.6 7.8l14.8 8.4M19.4 7.8 4.6 16.2"/><path d="M12 7.2 9.6 5.2M12 7.2l2.4-2M12 16.8l-2.4 2M12 16.8l2.4 2"/>',
  coffee: '<path d="M4.6 7.6h12v6.6a4.6 4.6 0 0 1-4.6 4.6H9.2a4.6 4.6 0 0 1-4.6-4.6z"/><path d="M16.6 9.4h1.6a2.4 2.4 0 0 1 0 4.8h-1.6"/><path d="M7.4 4.2v1.8M11 4.2v1.8"/>',
  paper: '<rect x="6.4" y="4.2" width="11.2" height="15.6" rx="2.4"/><ellipse cx="12" cy="4.2" rx="5.6" ry="1.8"/><path d="M12 7.6v8.8"/>',
  spray: '<path d="M8.4 8.6h6.4v11a1.4 1.4 0 0 1-1.4 1.4H9.8a1.4 1.4 0 0 1-1.4-1.4z"/><path d="M9.8 8.6V5.4h3.6v3.2"/><path d="M15 5.4h3.2M15 3.4h2.4M15 7.4h2.4"/>',
  soap: '<rect x="5.6" y="10.6" width="12.8" height="9.4" rx="3"/><path d="M12 10.6V7.4a3 3 0 0 1 3-3h2.6"/>',
  tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  dot: '<circle cx="12" cy="12" r="7.2"/>'
};

// Word in the item's name wins; otherwise its aisle decides.
const byWord = [
  [/\b(apple|apples)\b/i, 'apple'],
  [/\b(banana|bananas|plantain)\b/i, 'banana'],
  [/\b(orange|oranges|mandarin|clementine|lemon|lime|grapefruit)\b/i, 'citrus'],
  [/\b(watermelon|melon|cantaloupe|honeydew)\b/i, 'melon'],
  [/\b(avocado|avocados|guacamole)\b/i, 'avocado'],
  [/\b(carrot|carrots)\b/i, 'carrot'],
  [/\b(tomato|tomatoes|salsa|marinara)\b/i, 'tomato'],
  [/\b(lettuce|spinach|kale|herbs?|basil|cilantro|parsley|scallions?|greens|arugula|salad)\b/i, 'leaf'],
  [/\b(milk|cream|half and half)\b/i, 'milk'],
  [/\b(egg|eggs)\b/i, 'eggs'],
  [/\b(cheese|cheddar|mozzarella|parmesan|feta)\b/i, 'cheese'],
  [/\b(butter|margarine|ghee)\b/i, 'butter'],
  [/\b(yogurt|yoghurt|skyr|sour cream)\b/i, 'yogurt'],
  [/\b(bread|sourdough|baguette|loaf|rolls?|tortillas?|pita)\b/i, 'bread'],
  [/\b(bagel|bagels|donut|doughnut)\b/i, 'bagel'],
  [/\b(chicken|turkey|drumstick|wings?)\b/i, 'chicken'],
  [/\b(fish|salmon|tuna|shrimp|cod|seafood)\b/i, 'fish'],
  [/\b(pasta|spaghetti|penne|noodles?|rice|quinoa|couscous)\b/i, 'pasta'],
  [/\b(oil|vinegar|syrup|honey|soy sauce)\b/i, 'bottle'],
  [/\b(jam|jelly|peanut butter|gochujang|sauce|paste|pickles?|salsa)\b/i, 'jar'],
  [/\b(beans|soup|tuna can|canned|tomatoes? paste|chickpeas)\b/i, 'can'],
  [/\b(frozen|ice cream|peas|popsicle)\b/i, 'frozen'],
  [/\b(coffee|espresso|cold brew|tea|latte)\b/i, 'coffee'],
  [/\b(water|seltzer|soda|juice|drink|beer|wine|kombucha)\b/i, 'bottle'],
  [/\b(paper towels?|toilet paper|napkins?|tissues?)\b/i, 'paper'],
  [/\b(spray|cleaner|bleach|detergent|dish soap)\b/i, 'spray'],
  [/\b(soap|shampoo|conditioner|lotion|toothpaste|deodorant)\b/i, 'soap'],
  [/\b(hook|screws?|nails?|tape|batteries|bulbs?|tools?)\b/i, 'tool']
];

const byCategory = {
  'Produce': 'leaf',
  'Meat': 'chicken',
  'Seafood': 'fish',
  'Meat & Seafood': 'chicken',   // saved before the two aisles were split
  'Dairy & Eggs': 'milk',
  'Bakery': 'bread',
  'Pantry': 'can',
  'Frozen': 'frozen',
  'Beverages': 'bottle',
  'Household': 'spray',
  'Personal Care': 'soap',
  'Other': 'bag'
};

export function drawingFor(name, category) {
  for (const [pattern, key] of byWord) if (pattern.test(name)) return key;
  return byCategory[category] || 'bag';
}

export function itemIcon(name, category) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = drawings[drawingFor(name, category)] || drawings.bag;
  return svg;
}
