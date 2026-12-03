// GENERATED from supabase/seed.sql by scripts/gen-demo-data.py. Do not edit by hand.
// Fictional venue. Allergen data is SAMPLE DATA for demonstration only.
export interface DemoItem {
  menu: string; section: string; name: string; description: string; pricePence: number;
  tags: string[]; dietary: string[]; contains: string[]; mayContain: string[];
}
export const DEMO_ITEMS: DemoItem[] = [
  {
    "menu": "Main",
    "section": "Starters",
    "name": "Crispy chilli chicken bites",
    "description": "Buttermilk chicken, sweet chilli glaze, spring onion",
    "pricePence": 750,
    "tags": [
      "chicken",
      "spicy"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "eggs",
      "soya"
    ],
    "mayContain": [
      "sesame"
    ]
  },
  {
    "menu": "Main",
    "section": "Starters",
    "name": "Garlic and herb flatbread",
    "description": "Wood-fired flatbread, garlic butter, parsley",
    "pricePence": 595,
    "tags": [
      "bread"
    ],
    "dietary": [
      "vegetarian"
    ],
    "contains": [
      "gluten",
      "milk"
    ],
    "mayContain": [
      "sesame"
    ]
  },
  {
    "menu": "Main",
    "section": "Starters",
    "name": "Salt and pepper squid",
    "description": "Lemon mayo, pea shoots",
    "pricePence": 795,
    "tags": [
      "seafood"
    ],
    "dietary": [],
    "contains": [
      "molluscs",
      "gluten",
      "eggs",
      "mustard"
    ],
    "mayContain": [
      "crustaceans",
      "fish"
    ]
  },
  {
    "menu": "Main",
    "section": "Starters",
    "name": "Roasted tomato soup",
    "description": "Basil oil, toasted seeds (bread on request)",
    "pricePence": 625,
    "tags": [
      "soup"
    ],
    "dietary": [
      "vegan",
      "vegetarian"
    ],
    "contains": [
      "celery"
    ],
    "mayContain": [
      "sesame"
    ]
  },
  {
    "menu": "Main",
    "section": "Mains",
    "name": "Beer-battered fish and chips",
    "description": "Haddock, chunky chips, mushy peas, tartare",
    "pricePence": 1695,
    "tags": [
      "fish",
      "classic"
    ],
    "dietary": [],
    "contains": [
      "fish",
      "gluten",
      "eggs",
      "mustard",
      "sulphites"
    ],
    "mayContain": []
  },
  {
    "menu": "Main",
    "section": "Mains",
    "name": "Chicken, leek and ham pie",
    "description": "Shortcrust pastry, mash, greens, gravy",
    "pricePence": 1595,
    "tags": [
      "chicken",
      "pie",
      "classic"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "eggs",
      "celery",
      "mustard",
      "sulphites"
    ],
    "mayContain": []
  },
  {
    "menu": "Main",
    "section": "Mains",
    "name": "Grilled chicken salad",
    "description": "Charred chicken breast, gem lettuce, avocado, lemon dressing",
    "pricePence": 1450,
    "tags": [
      "chicken",
      "salad",
      "light"
    ],
    "dietary": [],
    "contains": [
      "mustard"
    ],
    "mayContain": []
  },
  {
    "menu": "Main",
    "section": "Mains",
    "name": "Sausage and mash",
    "description": "Pork sausages, buttery mash, red onion gravy",
    "pricePence": 1495,
    "tags": [
      "pork",
      "classic"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "sulphites",
      "celery"
    ],
    "mayContain": []
  },
  {
    "menu": "Main",
    "section": "Mains",
    "name": "Chickpea and spinach curry",
    "description": "Coconut curry, basmati rice, coriander",
    "pricePence": 1395,
    "tags": [
      "curry",
      "spicy"
    ],
    "dietary": [
      "vegan",
      "vegetarian"
    ],
    "contains": [
      "mustard"
    ],
    "mayContain": [
      "peanuts",
      "tree_nuts"
    ]
  },
  {
    "menu": "Main",
    "section": "Mains",
    "name": "8oz sirloin steak",
    "description": "Chips, grilled tomato, peppercorn sauce",
    "pricePence": 2695,
    "tags": [
      "beef",
      "steak"
    ],
    "dietary": [],
    "contains": [
      "milk",
      "sulphites",
      "celery"
    ],
    "mayContain": []
  },
  {
    "menu": "Main",
    "section": "Desserts",
    "name": "Sticky toffee pudding",
    "description": "Toffee sauce, vanilla ice cream",
    "pricePence": 725,
    "tags": [
      "dessert"
    ],
    "dietary": [
      "vegetarian"
    ],
    "contains": [
      "gluten",
      "milk",
      "eggs"
    ],
    "mayContain": [
      "tree_nuts"
    ]
  },
  {
    "menu": "Main",
    "section": "Desserts",
    "name": "Dark chocolate brownie",
    "description": "Vegan brownie, berry compote, oat ice cream",
    "pricePence": 695,
    "tags": [
      "dessert",
      "chocolate"
    ],
    "dietary": [
      "vegan",
      "vegetarian"
    ],
    "contains": [
      "gluten",
      "soya"
    ],
    "mayContain": [
      "tree_nuts",
      "peanuts"
    ]
  },
  {
    "menu": "Sunday Roast",
    "section": "Roasts",
    "name": "Roast beef",
    "description": "Yorkshire pudding, roast potatoes, seasonal veg, gravy",
    "pricePence": 1995,
    "tags": [
      "beef",
      "roast"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "eggs",
      "celery",
      "sulphites"
    ],
    "mayContain": []
  },
  {
    "menu": "Sunday Roast",
    "section": "Roasts",
    "name": "Roast chicken",
    "description": "Half chicken, stuffing, roast potatoes, seasonal veg, gravy",
    "pricePence": 1795,
    "tags": [
      "chicken",
      "roast"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "eggs",
      "celery",
      "sulphites"
    ],
    "mayContain": []
  },
  {
    "menu": "Sunday Roast",
    "section": "Roasts",
    "name": "Nut roast",
    "description": "Cashew and lentil roast, vegan gravy",
    "pricePence": 1595,
    "tags": [
      "roast"
    ],
    "dietary": [
      "vegan",
      "vegetarian"
    ],
    "contains": [
      "tree_nuts",
      "celery",
      "mustard"
    ],
    "mayContain": [
      "peanuts"
    ]
  },
  {
    "menu": "Burgers",
    "section": "Burgers",
    "name": "Classic beef burger",
    "description": "Brioche bun, cheddar, pickles, burger sauce, fries",
    "pricePence": 1595,
    "tags": [
      "beef",
      "burger"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "eggs",
      "mustard",
      "sesame"
    ],
    "mayContain": []
  },
  {
    "menu": "Burgers",
    "section": "Burgers",
    "name": "Buttermilk chicken burger",
    "description": "Crispy chicken, slaw, chipotle mayo, fries",
    "pricePence": 1550,
    "tags": [
      "chicken",
      "burger",
      "spicy"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "eggs",
      "mustard",
      "sesame"
    ],
    "mayContain": []
  },
  {
    "menu": "Burgers",
    "section": "Burgers",
    "name": "Plant burger",
    "description": "Plant-based patty, vegan cheese, gem, tomato, fries",
    "pricePence": 1495,
    "tags": [
      "burger"
    ],
    "dietary": [
      "vegan",
      "vegetarian"
    ],
    "contains": [
      "gluten",
      "soya",
      "mustard",
      "sesame"
    ],
    "mayContain": []
  },
  {
    "menu": "Pizza",
    "section": "Pizza",
    "name": "Margherita",
    "description": "Tomato, mozzarella, basil",
    "pricePence": 1195,
    "tags": [
      "pizza"
    ],
    "dietary": [
      "vegetarian"
    ],
    "contains": [
      "gluten",
      "milk"
    ],
    "mayContain": []
  },
  {
    "menu": "Pizza",
    "section": "Pizza",
    "name": "BBQ chicken pizza",
    "description": "Smoky BBQ base, chicken, red onion, peppers",
    "pricePence": 1495,
    "tags": [
      "chicken",
      "pizza"
    ],
    "dietary": [],
    "contains": [
      "gluten",
      "milk",
      "mustard",
      "celery"
    ],
    "mayContain": []
  },
  {
    "menu": "Drinks",
    "section": "Soft drinks",
    "name": "Elderflower presse",
    "description": "Sparkling, 275ml",
    "pricePence": 395,
    "tags": [
      "soft"
    ],
    "dietary": [
      "vegan",
      "vegetarian"
    ],
    "contains": [],
    "mayContain": []
  },
  {
    "menu": "Drinks",
    "section": "Beer",
    "name": "House pale ale",
    "description": "4.2%, pint",
    "pricePence": 625,
    "tags": [
      "beer",
      "alcohol"
    ],
    "dietary": [
      "vegan",
      "vegetarian"
    ],
    "contains": [
      "gluten"
    ],
    "mayContain": []
  }
];
