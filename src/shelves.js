// The words the app knows, and the aisle each one points at. This is the
// difference between an item landing where you will walk past it and an item
// waiting at the bottom of the list for you to file it by hand.
//
// Two rules decide which word wins when a name contains several of them, and
// between them they handle the way people actually write a shopping list:
//
//   The earliest word wins. "Frozen blueberries" starts with frozen, so it
//   goes in the freezer rather than with the fresh fruit, and the same goes
//   for canned, dried and smoked anything.
//
//   Where two words start in the same place, the longer one wins. "Peanut
//   butter" beats butter, "ice cream" beats cream, "chicken stock" beats
//   chicken.
//
// A trailing s or es is understood, so banana covers bananas and tomato
// covers tomatoes. Anything with an irregular plural is written out twice.
//
// Adding a word here is all it takes. Nothing needs reordering, because the
// two rules above do that on their own.
export const shelves = {
  'Produce': [
    'apple', 'banana', 'orange', 'clementine', 'mandarin', 'tangerine', 'grapefruit',
    'lemon', 'lime', 'grape', 'strawberry', 'strawberries', 'blueberry', 'blueberries',
    'raspberry', 'raspberries', 'blackberry', 'blackberries', 'berry', 'berries',
    'melon', 'watermelon', 'cantaloupe', 'honeydew', 'pineapple', 'mango', 'papaya',
    'kiwi', 'peach', 'pear', 'plum', 'nectarine', 'apricot', 'cherry', 'cherries',
    'pomegranate', 'fig', 'date', 'coconut', 'pumpkin',
    'avocado', 'tomato', 'tomatoes', 'cherry tomato', 'cherry tomatoes',
    'lettuce', 'butter lettuce', 'romaine', 'iceberg', 'spinach', 'kale', 'arugula',
    'salad', 'spring mix', 'mixed greens', 'greens', 'herb', 'basil', 'cilantro',
    'parsley', 'mint', 'rosemary', 'thyme', 'sage', 'dill', 'chive', 'lemongrass',
    'cabbage', 'napa cabbage', 'bok choy', 'broccoli', 'cauliflower', 'brussels sprouts',
    'carrot', 'celery', 'cucumber', 'zucchini', 'squash', 'butternut squash',
    'eggplant', 'pepper', 'bell pepper', 'jalapeno', 'chili', 'chilli', 'habanero',
    'onion', 'red onion', 'scallion', 'green onion', 'shallot', 'leek', 'garlic',
    'ginger', 'potato', 'potatoes', 'sweet potato', 'sweet potatoes', 'yam',
    'radish', 'daikon', 'beet', 'turnip', 'parsnip', 'corn', 'corn on the cob',
    'green bean', 'pea', 'snap pea', 'snow pea', 'asparagus', 'artichoke',
    'mushroom', 'sprout', 'bean sprouts', 'perilla', 'kimchi', 'scallions',
    'produce', 'fruit', 'vegetable', 'veg'
  ],
  'Meat': [
    'chicken', 'chicken breast', 'chicken thigh', 'chicken wing', 'drumstick',
    'ground chicken', 'beef', 'ground beef', 'steak', 'ribeye', 'sirloin', 'brisket',
    'short rib', 'short ribs', 'pork', 'pork chop', 'pork belly', 'rib', 'lamb',
    'veal', 'turkey', 'ground turkey', 'bacon', 'sausage', 'chorizo', 'salami',
    'pepperoni', 'prosciutto', 'ham', 'hot dog', 'deli meat', 'cold cuts',
    'meatball', 'mince', 'liver', 'duck', 'bulgogi', 'galbi', 'meat', 'poultry',
    'pastrami', 'corned beef', 'roast'
  ],
  'Seafood': [
    'salmon', 'smoked salmon', 'tuna', 'shrimp', 'prawn', 'cod', 'haddock',
    'halibut', 'tilapia', 'trout', 'sea bass', 'snapper', 'mackerel', 'sardine',
    'anchovy', 'anchovies', 'scallop', 'crab', 'crab meat', 'lobster', 'clam',
    'mussel', 'oyster', 'squid', 'calamari', 'octopus', 'fish', 'fish fillet',
    'seafood', 'caviar', 'roe', 'pollock', 'eel'
  ],
  'Dairy & Eggs': [
    'milk', 'whole milk', 'skim milk', 'chocolate milk', 'buttermilk',
    'half and half', 'cream', 'heavy cream', 'sour cream', 'whipped cream',
    'cream cheese', 'butter', 'margarine', 'cheese', 'cheddar', 'mozzarella',
    'parmesan', 'feta', 'goat cheese', 'brie', 'swiss', 'provolone', 'gouda',
    'string cheese', 'shredded cheese', 'sliced cheese', 'cottage cheese',
    'ricotta', 'mascarpone', 'yogurt', 'yoghurt', 'greek yogurt', 'egg', 'eggs',
    'egg white', 'creamer', 'kefir', 'dairy'
  ],
  'Bakery': [
    'bread', 'white bread', 'wheat bread', 'rye bread', 'sourdough', 'baguette',
    'bagel', 'roll', 'dinner roll', 'bun', 'hamburger bun', 'hot dog bun',
    'croissant', 'muffin', 'english muffin', 'tortilla', 'pita', 'naan', 'flatbread',
    'cake', 'carrot cake', 'banana bread', 'cornbread', 'corn bread', 'cupcake',
    'donut', 'doughnut', 'pastry', 'pastries', 'danish', 'pie', 'apple pie',
    'brownie', 'scone', 'challah', 'brioche', 'focaccia', 'biscuit', 'bakery',
    'bread crumbs', 'breadcrumbs'
  ],
  'Pantry': [
    'rice', 'jasmine rice', 'basmati rice', 'brown rice', 'pasta', 'spaghetti',
    'penne', 'macaroni', 'noodle', 'egg noodle', 'ramen', 'udon', 'soba',
    'couscous', 'quinoa', 'oat', 'oats', 'oatmeal', 'cereal', 'corn flakes',
    'granola', 'granola bar', 'protein bar', 'flour', 'sugar', 'brown sugar',
    'powdered sugar', 'baking powder', 'baking soda', 'yeast', 'vanilla',
    'vanilla extract', 'cocoa', 'chocolate', 'chocolate chip', 'milk chocolate',
    'salt', 'black pepper', 'spice', 'cinnamon', 'paprika', 'cumin', 'oregano',
    'chili powder', 'garlic powder', 'onion powder', 'bay leaves', 'curry powder',
    'turmeric', 'nutmeg', 'seasoning', 'olive oil', 'vegetable oil', 'canola oil',
    'sesame oil', 'coconut oil', 'oil', 'vinegar', 'balsamic', 'rice vinegar',
    'soy sauce', 'fish sauce', 'hot sauce', 'sriracha', 'gochujang', 'doenjang',
    'miso', 'mirin', 'ketchup', 'mustard', 'mayo', 'mayonnaise', 'relish',
    'salad dressing', 'dressing', 'ranch', 'bbq sauce', 'barbecue sauce', 'sauce',
    'pasta sauce', 'tomato sauce', 'tomato paste', 'marinara', 'salsa', 'pesto',
    'soup', 'chicken soup', 'broth', 'chicken broth', 'beef broth', 'chicken stock',
    'stock', 'bouillon', 'bean', 'black beans', 'chickpea', 'lentil', 'hummus',
    'peanut butter', 'almond butter', 'jam', 'jelly', 'marmalade', 'honey',
    'maple syrup', 'syrup', 'nutella', 'applesauce', 'apple sauce', 'nut',
    'almond', 'walnut', 'cashew', 'peanut', 'pistachio', 'pecan', 'sunflower seeds',
    'raisin', 'trail mix', 'cracker', 'chip', 'tortilla chip', 'potato chip',
    'pretzel', 'popcorn', 'cookie', 'candy', 'snack', 'jerky', 'beef jerky',
    'seaweed', 'nori', 'cornstarch', 'corn starch', 'pancake mix', 'pie crust',
    'taco shell', 'canned', 'dried', 'tinned', 'lemon juice', 'lime juice',
    'condensed milk', 'evaporated milk', 'shredded coconut', 'coconut flakes',
    'gelatin', 'sweetener', 'pantry'
  ],
  'Frozen': [
    'frozen', 'ice cream', 'vanilla ice cream', 'ice', 'ice cube', 'popsicle',
    'ice pop', 'sorbet', 'gelato', 'fries', 'french fries', 'tater tots',
    'waffle', 'nugget', 'chicken nugget', 'fish stick', 'dumpling', 'mandu',
    'pierogi', 'pierogies', 'edamame', 'garlic bread', 'onion rings', 'freezer'
  ],
  'Beverages': [
    'water', 'sparkling water', 'seltzer', 'club soda', 'tonic', 'soda', 'pop',
    'cola', 'coke', 'pepsi', 'sprite', 'ginger ale', 'root beer', 'cream soda',
    'juice', 'orange juice', 'apple juice', 'grape juice', 'cranberry juice',
    'tomato juice', 'lemonade', 'iced tea', 'ice tea', 'tea', 'green tea',
    'tea bags', 'coffee', 'coffee beans', 'ground coffee', 'instant coffee',
    'espresso', 'k cups', 'beer', 'wine', 'red wine', 'white wine', 'prosecco',
    'champagne', 'vodka', 'whiskey', 'whisky', 'gin', 'rum', 'tequila', 'cider',
    'apple cider', 'kombucha', 'gatorade', 'sports drink', 'energy drink',
    'smoothie', 'drink', 'soft drink', 'almond milk', 'oat milk', 'soy milk',
    'coconut milk', 'coconut water', 'rice milk', 'cashew milk', 'hot chocolate'
  ],
  'Household': [
    'paper towel', 'paper towels', 'toilet paper', 'tissue', 'kleenex', 'napkin',
    'paper plate', 'plate', 'cup', 'straw', 'cutlery', 'trash bag', 'garbage bag',
    'bin bag', 'freezer bag', 'sandwich bag', 'ziploc', 'foil', 'aluminum foil',
    'plastic wrap', 'cling film', 'parchment paper', 'wax paper', 'dish soap',
    'dishwasher', 'dish detergent', 'laundry detergent', 'detergent',
    'fabric softener', 'dryer sheets', 'bleach', 'cleaner', 'cleaning spray',
    'disinfectant', 'wipe', 'clorox', 'lysol', 'sponge', 'scrubber', 'scouring pad',
    'broom', 'mop', 'light bulb', 'battery', 'batteries', 'match', 'matches',
    'candle', 'air freshener', 'cat litter', 'dog food', 'cat food', 'pet food',
    'dog treat', 'charcoal', 'propane', 'lighter', 'bug spray', 'garbage'
  ],
  'Personal Care': [
    'shampoo', 'conditioner', 'body wash', 'soap', 'hand soap', 'bar soap',
    'deodorant', 'toothpaste', 'toothbrush', 'floss', 'mouthwash', 'razor',
    'shaving cream', 'lotion', 'moisturizer', 'sunscreen', 'hand sanitizer',
    'tampon', 'pad', 'panty liner', 'diaper', 'baby wipe', 'vitamin', 'ibuprofen',
    'advil', 'tylenol', 'acetaminophen', 'aspirin', 'band aid', 'bandaid',
    'bandage', 'cough syrup', 'cold medicine', 'medicine', 'allergy',
    'benadryl', 'nyquil', 'q tips', 'cotton swab', 'cotton ball', 'nail clipper',
    'hair gel', 'hairspray', 'makeup', 'face wash', 'chapstick', 'lip balm',
    'contact solution', 'eye drops', 'melatonin', 'probiotic', 'supplement',
    'first aid', 'tweezers', 'thermometer'
  ]
};

const escape = word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// One pass over the name, longest words before short ones, so the regular
// expression's own leftmost match gives the two rules described at the top.
const words = Object.entries(shelves)
  .flatMap(([aisle, list]) => list.map(word => [word, aisle]))
  .sort((a, b) => b[0].length - a[0].length);

const shelfOf = new Map(words);
const anyWord = new RegExp('\\b(?:' + words.map(([word]) => escape(word)).join('|') + ')(?:e?s)?\\b');

// The aisle the words in a name point at, or nothing when none of them is a
// word the app knows. The name has already been lowercased by the time it
// gets here.
export function shelfFromWords(name) {
  const hit = anyWord.exec(name);
  if (!hit) return '';
  const found = hit[0];
  return shelfOf.get(found)
    || shelfOf.get(found.replace(/s$/, ''))
    || shelfOf.get(found.replace(/es$/, ''))
    || '';
}
