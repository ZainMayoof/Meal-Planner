const GROUPS = {
  Produce: ['banana', 'blueberry', 'strawberry', 'pumpkin', 'tomato', 'onion', 'pepper', 'garlic', 'spinach', 'mushroom',
    'apple', 'avocado', 'lettuce', 'lemon', 'carrot', 'peas', 'ginger', 'potato', 'zucchini', 'cucumber'],
  Pantry: ['flour', 'olive-oil', 'baking-powder', 'cocoa', 'oats', 'cinnamon', 'cumin', 'peanut-butter', 'almond', 'rice',
    'brown-rice', 'pasta', 'couscous', 'chickpea', 'soy-sauce', 'orange-juice', 'honey', 'curry', 'paprika', 'lentil',
    'breadcrumbs', 'salt', 'water', 'black-pepper', 'oregano', 'coconut-milk', 'sugar'],
  Dairy: ['egg', 'milk', 'yogurt', 'parmesan', 'cheddar', 'cream', 'mozzarella'],
  Bakery: ['bread', 'tortilla'],
  'Meat & Fish': ['chicken', 'tuna', 'beef', 'shrimp', 'salmon']
};

export const CATEGORY_BY_INGREDIENT = Object.fromEntries(
  Object.entries(GROUPS).flatMap(([category, ids]) => ids.map(id => [id, category]))
);

export const categoryOf = ingredientId => CATEGORY_BY_INGREDIENT[ingredientId] ?? 'Pantry';

// The fridge has fewer categories than the shopping list.
export const fridgeCategory = ingredientId => ({Bakery: 'Pantry', 'Meat & Fish': 'Produce'})[categoryOf(ingredientId)]
  ?? categoryOf(ingredientId);
