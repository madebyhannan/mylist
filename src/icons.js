// Line icons only, 24 grid, 1.8 stroke, round caps and joins, no fills.
// Same rule the activity tracker uses, so the two apps feel related.

const shapes = {
  cart: `<circle cx="9.5" cy="20" r="1.4"/><circle cx="18.6" cy="20" r="1.4"/>
    <path d="M2.4 3h2.7l2.4 11.3a1.9 1.9 0 0 0 1.86 1.5h8.5a1.9 1.9 0 0 0 1.86-1.5L21.3 7.3H6.1"/>`,
  basket: `<path d="M8.4 7.2 12 2.8l3.6 4.4"/>
    <path d="M2.6 7.2h18.8l-1.9 11.3a2 2 0 0 1-1.97 1.7H6.47a2 2 0 0 1-1.97-1.7z"/>
    <path d="M9.6 11.4v4.9m4.8-4.9v4.9"/>`,
  bag: `<path d="M6 8h12l1 12.2a1.6 1.6 0 0 1-1.6 1.8H6.6A1.6 1.6 0 0 1 5 20.2z"/>
    <path d="M8.8 10.4V6.6a3.2 3.2 0 0 1 6.4 0v3.8"/>`,
  box: `<path d="M3.2 7.6 12 3.2l8.8 4.4v8.8L12 20.8 3.2 16.4z"/>
    <path d="M3.2 7.6 12 12l8.8-4.4M12 12v8.8"/>`,
  cross: `<rect x="2.9" y="3.7" width="18.2" height="16.6" rx="3.6"/>
    <path d="M12 8.3v7.4M8.3 12h7.4"/>`,
  tool: `<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>`,
  leaf: `<path d="M5 19C5 10.7 10.7 5 19 5c0 8.3-5.7 14-14 14z"/><path d="M5 19 15 9"/>`,
  gift: `<rect x="3.4" y="9.2" width="17.2" height="11.4" rx="1.6"/>
    <path d="M2.6 9.2h18.8M12 9.2v11.4"/>
    <path d="M12 9.2S10.4 4 7.9 4a2.4 2.4 0 0 0 0 5.2M12 9.2s1.6-5.2 4.1-5.2a2.4 2.4 0 0 1 0 5.2"/>`,
  clipboard: `<rect x="4.6" y="4.4" width="14.8" height="16.2" rx="2.4"/>
    <path d="M9.2 3.2h5.6v3.2H9.2z"/><path d="M8.8 11.6h6.4M8.8 15.6h4.2"/>`,
  house: `<path d="M3.2 10.4 12 3.4l8.8 7"/>
    <path d="M5.5 11.8v8.6h13v-8.6"/>
    <path d="M9.8 20.4v-5.2h4.4v5.2"/>`
};

// The ten you can pick from, in the order they appear in the sheet.
export const iconChoices = [
  { key: 'cart', label: 'Cart' },
  { key: 'basket', label: 'Basket' },
  { key: 'bag', label: 'Bag' },
  { key: 'box', label: 'Box' },
  { key: 'cross', label: 'Pharmacy' },
  { key: 'tool', label: 'Hardware' },
  { key: 'leaf', label: 'Garden' },
  { key: 'gift', label: 'Gifts' },
  { key: 'clipboard', label: 'To do' },
  { key: 'house', label: 'Home' }
];

export const defaultIcon = 'cart';

const pharmacy = /\b(cvs|walgreens|rite aid|pharmacy|chemist|duane reade)\b/i;
const hardware = /\b(hardware|home depot|lowe'?s|ace)\b/i;

// Lists made before you could choose keep the icon they already show, so
// nothing on screen changes underneath you.
export function iconFor(list) {
  if (list.icon && shapes[list.icon]) return list.icon;
  const text = list.name + ' ' + (list.store || '');
  if (pharmacy.test(text)) return 'cross';
  if (hardware.test(text)) return 'tool';
  if (list.type === 'General') return 'house';
  return defaultIcon;
}

export function drawShape(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('store-icon');
  svg.innerHTML = shapes[key] || shapes[defaultIcon];
  return svg;
}

export const drawIcon = list => drawShape(iconFor(list));
