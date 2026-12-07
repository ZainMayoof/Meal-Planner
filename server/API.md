# Cooked API

Base path `/api`. All bodies are JSON. Errors are always:

```json
{"error": {"code": "VALIDATION_ERROR", "message": "Some fields are invalid.", "details": [{"field": "name", "message": "..."}]}}
```

"user" under **Input** means the request needs the `X-User-Id` header.

## Frontend integration

- Send `X-User-Id` on user routes. This is temporary until JWT login replaces it, and it is **not secure**: do not deploy publicly before then. In development, `DEV_USER_ID` in `.env` is used when the header is absent.
- All prices are estimates (`priceIsEstimate: true`): Talabat Mart listing prices, not live checkout prices.
- Budget input: strip " BD" and send a number.
- Weeks start on Sunday. Dates are `YYYY-MM-DD` in `APP_TIMEZONE` (default `Asia/Bahrain`).
- `imageUrl` is absolute when `PUBLIC_BASE_URL` is set, otherwise relative to the API (`/images/...`).
- Send diet values in lowercase.
- Send the plan's `revision` when changing a plan; on `409`, reload and try again.
- Set `CORS_ORIGIN` to the frontend's address, or browsers will block calls.

## Demo data (temporary)

Until authentication and profiles are done, `npm run seed:demo -w server` creates a demo user with a few fridge items and prints the id to set as `DEV_USER_ID`. Running it again replaces that user's fridge. Remove the script once real sign-up exists. `npm run seed:substitutions -w server` loads the starter substitutions and is meant to stay.

## Catalogue

### GET /health

Database status and catalogue counts. **Serves:** NFR06.

**Input:** none.

**Errors:** `INTERNAL_ERROR` 500

Answers `503` with `db: "down"` when the database is unreachable, and adds a `warning` when no recipes are found.

**Example response** (`200`, shortened):

```json
{
  "status": "ok",
  "db": "up",
  "catalogue": {
    "recipes": 40,
    "ingredients": 61,
    "products": 60,
    "images": 40
  }
}
```

### GET /recipes

Search and filter recipes (no user needed). **Serves:** UC04, FR05.

**Input:** query, all optional: `q` (title, ingredient name or alias), `meal` (`breakfast|lunch|dinner`), `diet` (`balanced|vegetarian|vegan`), `excludeAllergens` (CSV of allergen tags), `maxMinutes`, `maxKcal`, `minProteinG`, `maxCostPerServingBhd`, `sort` (`title|minutes|cost|kcal`), `page` (default 1), `limit` (default 12, max 40), `usePreferences` (`true|false`).

**Errors:** `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

With no results, `suggestion.relaxations` shows how many recipes each removed filter would give. Removing the allergen filter is never suggested.

**Example response** (`200`, shortened):

```json
{
  "items": [
    {
      "id": "cooked-08",
      "title": "Apple peanut butter oat squares",
      "eligibleMeals": [
        "breakfast"
      ],
      "estimatedMinutes": 35,
      "servings": 2,
      "kcalPerServing": 486.1,
      "proteinGPerServing": 19.6,
      "costPerServingBhd": 0.459,
      "priceIsEstimate": true,
      "allergens": [
        "egg",
        "..."
      ],
      "diet": {
        "vegetarian": true,
        "vegan": false
      },
      "imageUrl": "/images/cooked-08.jpg"
    },
    "..."
  ],
  "total": 10,
  "page": 1,
  "limit": 2,
  "appliedFilters": {
    "meal": "breakfast"
  }
}
```

### GET /recipes/:recipeId

One recipe, scaled. **Serves:** FR05.

**Input:** query: `servings` (1 to 12, default the recipe's own).

**Errors:** `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
{
  "id": "cooked-01",
  "title": "Banana blueberry pancakes",
  "eligibleMeals": [
    "breakfast"
  ],
  "estimatedMinutes": 20,
  "servings": 4,
  "servingDescription": "Four small pancakes",
  "ingredients": [
    {
      "ingredientId": "flour",
      "name": "All-purpose flour",
      "grams": 200,
      "preparation": "dry",
      "allergens": [
        "wheat"
      ],
      "talabatUrl": "https://www.talabat.com/bahrain/talabat-mart/product/kfmb-patent-all-purpose-flour-1kg/..."
    },
    "..."
  ],
  "instructions": [
    "Mash the banana; beat in the egg and milk.",
    "..."
  ],
  "nutrition": {
    "perServing": {
      "kcal": 358,
      "proteinG": 11,
      "carbsG": 58.9,
      "fatG": 9.1,
      "fiberG": 3.6
    }
  },
  "cost": {
    "currency": "BHD",
    "totalBhd": 2.2,
    "perServingBhd": 0.55,
    "priceIsEstimate": true
  },
  "allergens": [
    "egg",
    "..."
  ],
  "diet": {
    "vegetarian": true,
    "vegan": false
  },
  "imageUrl": "/images/cooked-01.jpg",
  "imageSourceUrl": "https://assets.wsimgs.com/wsimgs/rk/images/dp/recipe/202542/0004/img78l.jpg",
  "source": {
    "title": "Banana Blueberry Pancakes",
    "url": "https://spoonacular.com/recipes/banana-blueberry-pancakes-633998"
  },
  "kitchenTested": false
}
```

### GET /recipes/:recipeId/match

A recipe against the fridge, with safe substitutions. **Serves:** UC05, FR06.

**Input:** user. Query: `servings` (1 to 12, default `householdServings`).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

Expired lots and free-text items do not count. `coveragePct` is the share of ingredient lines fully available. Substitutions appear only on `partial` or `missing` lines and never conflict with the user's allergies or diet; `ratio` is grams of substitute per gram replaced.

**Example response** (`200`, shortened):

```json
{
  "recipeId": "cooked-01",
  "servings": 2,
  "ingredients": [
    {
      "ingredientId": "flour",
      "name": "All-purpose flour",
      "requiredGrams": 100,
      "availableGrams": 0,
      "status": "missing",
      "expiringSoon": false,
      "substitutions": []
    },
    "..."
  ],
  "summary": {
    "available": 4,
    "partial": 0,
    "missing": 3,
    "coveragePct": 57
  }
}
```

### GET /ingredients

Ingredient autocomplete. **Serves:** UC03.

**Input:** query: `q`, `limit` (default 20, max 100).

**Errors:** `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
[
  {
    "id": "egg",
    "name": "Whole egg",
    "allergens": [
      "egg"
    ],
    "product": {
      "name": "bahraini eggs 6 pcs",
      "packageQuantity": 6,
      "packageUnit": "piece",
      "priceBhd": 0.525,
      "priceIsEstimate": true,
      "url": "https://www.talabat.com/bahrain/talabat-mart/product/bahraini-eggs-6-pcs/s/903796"
    },
    "acceptedUnits": [
      "pcs",
      "..."
    ]
  }
]
```

### GET /images/:file

Recipe photos, served outside `/api` with a seven day cache. **Serves:** FR05. **Input:** file name, for example `/images/cooked-01.jpg`. **Errors:** `NOT_FOUND` 404. **Response:** the image.

## Profile

### GET /me

Profile and preferences. **Serves:** UC02, FR02.

**Input:** user.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
{
  "id": "6b16822f6b589b4ce3781413",
  "name": "Demo user",
  "email": "demo@cooked.invalid",
  "preferences": {
    "diet": "balanced",
    "allergies": [],
    "dailyCalorieTarget": 2000,
    "householdServings": 2,
    "weeklyBudgetBhd": 40
  }
}
```

### PATCH /me/preferences

Partial preference update. **Serves:** UC02, FR02.

**Input:** user. Body, at least one of: `diet` (`balanced|vegetarian|vegan`), `allergies` (array of `egg, milk, wheat, peanut, tree-nut, fish, soy, crustacean`), `dailyCalorieTarget` (800 to 5000), `proteinTargetG` (0 or more, `null` clears), `householdServings` (1 to 8), `weeklyBudgetBhd` (number above 0).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
{
  "id": "6b16822f6b589b4ce3781413",
  "name": "Demo user",
  "email": "demo@cooked.invalid",
  "preferences": {
    "diet": "balanced",
    "allergies": [],
    "dailyCalorieTarget": 2000,
    "householdServings": 2,
    "weeklyBudgetBhd": 40
  }
}
```

## Fridge

### GET /inventory

Fridge lots, soonest expiry first. **Serves:** UC03, FR04.

**Input:** user. Query: `status` (`active|empty|all`, default `active`), `expiringWithinDays` (includes already expired lots).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

`expiryState` is `expired`, `soon` (3 days or less) or `ok`.

**Example response** (`200`, shortened):

```json
{
  "items": [
    {
      "id": "6b16822f5f41325cfbfa80e9",
      "ingredientId": "spinach",
      "name": "Spinach",
      "category": "Produce",
      "quantity": 125,
      "unit": "g",
      "grams": 125,
      "gramsIsEstimate": false,
      "expiryDate": "2026-12-08",
      "status": "active",
      "createdAt": "2026-12-07T09:53:51.234Z",
      "updatedAt": "2026-12-07T09:53:51.234Z",
      "daysToExpiry": 1,
      "expiryState": "soon"
    },
    "..."
  ]
}
```

### POST /inventory

Add stock. **Serves:** UC03, FR04.

**Input:** user. Body: `ingredientId?`, `name` (2 to 60), `quantity` (above 0, whole for pcs, bags, cans, boxes), `unit` (`pcs, g, kg, ml, L, bags, cans, boxes, cups`), `expiryDate` (`YYYY-MM-DD`, not past), `category?` (`Produce|Pantry|Dairy`).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `UNIT_NOT_CONVERTIBLE` 422, `INTERNAL_ERROR` 500

`201` for a new lot, `200` with `merged: true` when the same ingredient and expiry date already exist (mixed units are shown in grams). Items without `ingredientId` have `grams: null`, are never merged and are not used for matching.

**Example response** (`201`, shortened):

```json
{
  "merged": false,
  "item": {
    "id": "6b16822f5f41325cfbfa815b",
    "ingredientId": "lentil",
    "name": "Red lentils",
    "category": "Pantry",
    "quantity": 1,
    "unit": "kg",
    "grams": 1000,
    "gramsIsEstimate": false,
    "expiryDate": "2027-01-30",
    "status": "active",
    "createdAt": "2026-12-07T09:53:51.401Z",
    "updatedAt": "2026-12-07T09:53:51.401Z",
    "daysToExpiry": 54,
    "expiryState": "ok"
  }
}
```

### PATCH /inventory/:itemId

Edit a lot. **Serves:** UC03, FR04.

**Input:** user. Body, at least one of: `quantity`, `unit`, `expiryDate`, `category`. A new `unit` needs `quantity` in that unit.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `UNIT_NOT_CONVERTIBLE` 422, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
{
  "id": "6b16822f5f41325cfbfa815b",
  "ingredientId": "lentil",
  "name": "Red lentils",
  "category": "Pantry",
  "quantity": 2,
  "unit": "kg",
  "grams": 2000,
  "gramsIsEstimate": false,
  "expiryDate": "2027-01-30",
  "status": "active",
  "createdAt": "2026-12-07T09:53:51.401Z",
  "updatedAt": "2026-12-07T09:53:51.410Z",
  "daysToExpiry": 54,
  "expiryState": "ok"
}
```

### POST /inventory/:itemId/use

Use some stock. **Serves:** UC03, FR04.

**Input:** user. Body: `quantity`, `unit` (`pcs, g, kg, ml, L, bags, cans, boxes, cups`).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `UNIT_NOT_CONVERTIBLE` 422, `INTERNAL_ERROR` 500

Using more than is there stops at zero, marks the lot `empty` and keeps it. Free-text items can only be used in their own unit.

**Example response** (`200`, shortened):

```json
{
  "item": {
    "id": "6b16822f5f41325cfbfa815b",
    "ingredientId": "lentil",
    "name": "Red lentils",
    "category": "Pantry",
    "quantity": 1.9,
    "unit": "kg",
    "grams": 1900,
    "gramsIsEstimate": false,
    "expiryDate": "2027-01-30",
    "status": "active",
    "createdAt": "2026-12-07T09:53:51.401Z",
    "updatedAt": "2026-12-07T09:53:51.418Z",
    "daysToExpiry": 54,
    "expiryState": "ok"
  },
  "usedGrams": 100
}
```

### DELETE /inventory/:itemId

Remove a lot. **Serves:** UC03, FR04.

**Input:** user.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Response:** `204`, no body.

## Meal plans

### POST /meal-plans/generate

Build a week. **Serves:** UC06, FR07, FR08.

**Input:** user. Body: `weekStart?` (a Sunday, default this week), `overwrite?` (default false), `seed?` (another seed gives another week).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409, `PLAN_INFEASIBLE` 422, `INTERNAL_ERROR` 500

Only today and later are planned. A meal's `estCostBhd` is what its new packs add, so leftovers can make it 0. `overwrite` keeps locked, cooked, skipped and past meals. `PLAN_INFEASIBLE` lists failed constraints in `details`. Warning codes: `OVER_BUDGET`, `VARIETY_RELAXED`, `SLOT_UNFILLED`, `DIET_MISMATCH`, `ALLERGEN_CONFLICT`, `RECIPE_UNAVAILABLE`.

**Example response** (`201`, shortened):

```json
{
  "id": "6b16822f5f41325cfbfa816c",
  "weekStart": "2026-12-06",
  "timezone": "Asia/Bahrain",
  "revision": 0,
  "generatedAt": "2026-12-07T09:53:51.521Z",
  "preferencesSnapshot": {
    "diet": "balanced",
    "allergies": [],
    "dailyCalorieTarget": 2000,
    "householdServings": 2,
    "weeklyBudgetBhd": 40
  },
  "budget": {
    "estimatedCostBhd": 39.165,
    "weeklyBudgetBhd": 40,
    "overBudget": false,
    "priceIsEstimate": true
  },
  "createdAt": "2026-12-07T09:53:51.527Z",
  "updatedAt": "2026-12-07T09:53:51.527Z",
  "meals": [
    {
      "id": "6b16822f5f41325cfbfa816d",
      "date": "2026-12-07",
      "slot": "breakfast",
      "recipeId": "cooked-06",
      "title": "Eggs in tomato sauce",
      "servings": 2,
      "kcalPerServing": 387.4,
      "estCostBhd": 3.575,
      "locked": false,
      "source": "generated",
      "status": "planned",
      "statusChangedAt": null,
      "deductions": [],
      "shortfall": []
    },
    "..."
  ],
  "days": [
    {
      "date": "2026-12-06",
      "weekday": "SUN",
      "meals": {
        "breakfast": null,
        "lunch": null,
        "dinner": null
      },
      "totals": {
        "kcal": 0,
        "proteinG": 0
      }
    },
    "..."
  ],
  "warnings": []
}
```

### GET /meal-plans/current

This week's plan. **Serves:** FR09.

**Input:** user.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
{
  "id": "6b16822f5f41325cfbfa816c",
  "weekStart": "2026-12-06",
  "timezone": "Asia/Bahrain",
  "revision": 0,
  "generatedAt": "2026-12-07T09:53:51.521Z",
  "preferencesSnapshot": {
    "diet": "balanced",
    "allergies": [],
    "dailyCalorieTarget": 2000,
    "householdServings": 2,
    "weeklyBudgetBhd": 40
  },
  "budget": {
    "estimatedCostBhd": 39.165,
    "weeklyBudgetBhd": 40,
    "overBudget": false,
    "priceIsEstimate": true
  },
  "createdAt": "2026-12-07T09:53:51.527Z",
  "updatedAt": "2026-12-07T09:53:51.527Z",
  "meals": [
    {
      "id": "6b16822f5f41325cfbfa816d",
      "date": "2026-12-07",
      "slot": "breakfast",
      "recipeId": "cooked-06",
      "title": "Eggs in tomato sauce",
      "servings": 2,
      "kcalPerServing": 387.4,
      "estCostBhd": 3.575,
      "locked": false,
      "source": "generated",
      "status": "planned",
      "statusChangedAt": null,
      "deductions": [],
      "shortfall": []
    },
    "..."
  ],
  "days": [
    {
      "date": "2026-12-06",
      "weekday": "SUN",
      "meals": {
        "breakfast": null,
        "lunch": null,
        "dinner": null
      },
      "totals": {
        "kcal": 0,
        "proteinG": 0
      }
    },
    "..."
  ],
  "warnings": []
}
```

### GET /meal-plans/week/:weekStart

A given week's plan. **Serves:** FR09.

**Input:** user. `weekStart` is a Sunday.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
{
  "id": "6b16822f5f41325cfbfa816c",
  "weekStart": "2026-12-06",
  "timezone": "Asia/Bahrain",
  "revision": 0,
  "generatedAt": "2026-12-07T09:53:51.521Z",
  "preferencesSnapshot": {
    "diet": "balanced",
    "allergies": [],
    "dailyCalorieTarget": 2000,
    "householdServings": 2,
    "weeklyBudgetBhd": 40
  },
  "budget": {
    "estimatedCostBhd": 39.165,
    "weeklyBudgetBhd": 40,
    "overBudget": false,
    "priceIsEstimate": true
  },
  "createdAt": "2026-12-07T09:53:51.527Z",
  "updatedAt": "2026-12-07T09:53:51.527Z",
  "meals": [
    {
      "id": "6b16822f5f41325cfbfa816d",
      "date": "2026-12-07",
      "slot": "breakfast",
      "recipeId": "cooked-06",
      "title": "Eggs in tomato sauce",
      "servings": 2,
      "kcalPerServing": 387.4,
      "estCostBhd": 3.575,
      "locked": false,
      "source": "generated",
      "status": "planned",
      "statusChangedAt": null,
      "deductions": [],
      "shortfall": []
    },
    "..."
  ],
  "days": [
    {
      "date": "2026-12-06",
      "weekday": "SUN",
      "meals": {
        "breakfast": null,
        "lunch": null,
        "dinner": null
      },
      "totals": {
        "kcal": 0,
        "proteinG": 0
      }
    },
    "..."
  ],
  "warnings": []
}
```

### GET /meal-plans/:planId/meals/:mealId/suggestions

Replacement options for a meal. **Serves:** UC07.

**Input:** user. Query: `limit` (default 5, max 20).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

**Example response** (`200`, shortened):

```json
{
  "items": [
    {
      "recipeId": "cooked-31",
      "title": "Creamy mushroom pasta",
      "kcalPerServing": 593,
      "estimatedMinutes": 25,
      "estCostBhd": 1.295,
      "priceIsEstimate": true,
      "imageUrl": "/images/cooked-31.jpg"
    },
    "..."
  ]
}
```

### PATCH /meal-plans/:planId/meals/:mealId

Change or lock a meal. **Serves:** UC07, FR09.

**Input:** user. Body: `revision` (required), at least one of `recipeId`, `servings` (1 to 12), `locked`; `acknowledgeAllergen?`.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409, `ALLERGEN_CONFLICT` 422, `INTERNAL_ERROR` 500

A recipe with one of the user's allergens needs `acknowledgeAllergen: true`. A diet mismatch is saved with a warning. Past, cooked and skipped meals cannot change recipe or servings.

**Example response** (`200`, shortened):

```json
{
  "id": "6b16822f5f41325cfbfa816c",
  "weekStart": "2026-12-06",
  "timezone": "Asia/Bahrain",
  "revision": 1,
  "generatedAt": "2026-12-07T09:53:51.521Z",
  "preferencesSnapshot": {
    "diet": "balanced",
    "allergies": [],
    "dailyCalorieTarget": 2000,
    "householdServings": 2,
    "weeklyBudgetBhd": 40
  },
  "budget": {
    "estimatedCostBhd": 39.165,
    "weeklyBudgetBhd": 40,
    "overBudget": false,
    "priceIsEstimate": true
  },
  "createdAt": "2026-12-07T09:53:51.527Z",
  "updatedAt": "2026-12-07T09:53:51.548Z",
  "meals": [
    {
      "id": "6b16822f5f41325cfbfa816d",
      "date": "2026-12-07",
      "slot": "breakfast",
      "recipeId": "cooked-06",
      "title": "Eggs in tomato sauce",
      "servings": 2,
      "kcalPerServing": 387.4,
      "estCostBhd": 3.575,
      "locked": false,
      "source": "generated",
      "status": "planned",
      "statusChangedAt": null,
      "deductions": [],
      "shortfall": []
    },
    "..."
  ],
  "days": [
    {
      "date": "2026-12-06",
      "weekday": "SUN",
      "meals": {
        "breakfast": null,
        "lunch": null,
        "dinner": null
      },
      "totals": {
        "kcal": 0,
        "proteinG": 0
      }
    },
    "..."
  ],
  "warnings": []
}
```

### POST /meal-plans/:planId/meals/:mealId/cook

Mark a meal cooked. **Serves:** UC10, FR14.

**Input:** user. Body: `revision?`.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409, `INTERNAL_ERROR` 500

Deducts the scaled recipe, earliest expiry first, expired lots included; what is lacking goes to `shortfall`. Cooking again answers `alreadyCooked: true` and changes no stock. Send `revision` so a late retry gets 409.

**Example response** (`200`, shortened):

```json
{
  "alreadyCooked": false,
  "plan": {
    "id": "6b16822f5f41325cfbfa816c",
    "weekStart": "2026-12-06",
    "timezone": "Asia/Bahrain",
    "revision": 2,
    "generatedAt": "2026-12-07T09:53:51.521Z",
    "preferencesSnapshot": {
      "diet": "balanced",
      "allergies": [],
      "dailyCalorieTarget": 2000,
      "householdServings": 2,
      "weeklyBudgetBhd": 40
    },
    "budget": {
      "estimatedCostBhd": 39.165,
      "weeklyBudgetBhd": 40,
      "overBudget": false,
      "priceIsEstimate": true
    },
    "createdAt": "2026-12-07T09:53:51.527Z",
    "updatedAt": "2026-12-07T09:53:51.563Z",
    "meals": [
      {
        "id": "6b16822f5f41325cfbfa816d",
        "date": "2026-12-07",
        "slot": "breakfast",
        "recipeId": "cooked-06",
        "title": "Eggs in tomato sauce",
        "servings": 2,
        "kcalPerServing": 387.4,
        "estCostBhd": 3.575,
        "locked": false,
        "source": "generated",
        "status": "planned",
        "statusChangedAt": null,
        "deductions": [],
        "shortfall": []
      },
      "..."
    ],
    "days": [
      {
        "date": "2026-12-06",
        "weekday": "SUN",
        "meals": {
          "breakfast": null,
          "lunch": null,
          "dinner": null
        },
        "totals": {
          "kcal": 0,
          "proteinG": 0
        }
      },
      "..."
    ],
    "warnings": []
  }
}
```

### POST /meal-plans/:planId/meals/:mealId/reset

Undo a cooked or skipped meal. **Serves:** UC10, FR14.

**Input:** user. Body: `revision?`.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409, `INTERNAL_ERROR` 500

Puts cooked stock back. Grams from lots deleted since are listed in `unrestored`.

**Example response** (`200`, shortened):

```json
{
  "unrestored": [],
  "plan": {
    "id": "6b16822f5f41325cfbfa816c",
    "weekStart": "2026-12-06",
    "timezone": "Asia/Bahrain",
    "revision": 3,
    "generatedAt": "2026-12-07T09:53:51.521Z",
    "preferencesSnapshot": {
      "diet": "balanced",
      "allergies": [],
      "dailyCalorieTarget": 2000,
      "householdServings": 2,
      "weeklyBudgetBhd": 40
    },
    "budget": {
      "estimatedCostBhd": 39.165,
      "weeklyBudgetBhd": 40,
      "overBudget": false,
      "priceIsEstimate": true
    },
    "createdAt": "2026-12-07T09:53:51.527Z",
    "updatedAt": "2026-12-07T09:53:51.569Z",
    "meals": [
      {
        "id": "6b16822f5f41325cfbfa816d",
        "date": "2026-12-07",
        "slot": "breakfast",
        "recipeId": "cooked-06",
        "title": "Eggs in tomato sauce",
        "servings": 2,
        "kcalPerServing": 387.4,
        "estCostBhd": 3.575,
        "locked": false,
        "source": "generated",
        "status": "planned",
        "statusChangedAt": null,
        "deductions": [],
        "shortfall": []
      },
      "..."
    ],
    "days": [
      {
        "date": "2026-12-06",
        "weekday": "SUN",
        "meals": {
          "breakfast": null,
          "lunch": null,
          "dinner": null
        },
        "totals": {
          "kcal": 0,
          "proteinG": 0
        }
      },
      "..."
    ],
    "warnings": []
  }
}
```

### POST /meal-plans/:planId/meals/:mealId/skip

Skip a meal. **Serves:** UC10, FR14.

**Input:** user. Body: `revision?`.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409, `INTERNAL_ERROR` 500

No stock change. A cooked meal must be reset first.

**Example response** (`200`, shortened):

```json
{
  "plan": {
    "id": "6b16822f5f41325cfbfa816c",
    "weekStart": "2026-12-06",
    "timezone": "Asia/Bahrain",
    "revision": 4,
    "generatedAt": "2026-12-07T09:53:51.521Z",
    "preferencesSnapshot": {
      "diet": "balanced",
      "allergies": [],
      "dailyCalorieTarget": 2000,
      "householdServings": 2,
      "weeklyBudgetBhd": 40
    },
    "budget": {
      "estimatedCostBhd": 39.165,
      "weeklyBudgetBhd": 40,
      "overBudget": false,
      "priceIsEstimate": true
    },
    "createdAt": "2026-12-07T09:53:51.527Z",
    "updatedAt": "2026-12-07T09:53:51.577Z",
    "meals": [
      {
        "id": "6b16822f5f41325cfbfa816d",
        "date": "2026-12-07",
        "slot": "breakfast",
        "recipeId": "cooked-06",
        "title": "Eggs in tomato sauce",
        "servings": 2,
        "kcalPerServing": 387.4,
        "estCostBhd": 3.575,
        "locked": false,
        "source": "generated",
        "status": "planned",
        "statusChangedAt": null,
        "deductions": [],
        "shortfall": []
      },
      "..."
    ],
    "days": [
      {
        "date": "2026-12-06",
        "weekday": "SUN",
        "meals": {
          "breakfast": null,
          "lunch": null,
          "dinner": null
        },
        "totals": {
          "kcal": 0,
          "proteinG": 0
        }
      },
      "..."
    ],
    "warnings": []
  }
}
```

### POST /meal-plans/:planId/replan

Regenerate the remaining meals. **Serves:** UC10, FR15, NFR06.

**Input:** user. Body: `fromDate?` (default today, not past), `seed?`, `revision?`.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409, `PLAN_INFEASIBLE` 422, `INTERNAL_ERROR` 500

Keeps locked, cooked, skipped and earlier meals unchanged. On any failure the stored plan is not changed. A fridge change during planning gives 409.

**Example response** (`200`, shortened):

```json
{
  "keptCount": 1,
  "replacedCount": 17,
  "plan": {
    "id": "6b16822f5f41325cfbfa816c",
    "weekStart": "2026-12-06",
    "timezone": "Asia/Bahrain",
    "revision": 5,
    "generatedAt": "2026-12-07T09:53:51.598Z",
    "preferencesSnapshot": {
      "diet": "balanced",
      "allergies": [],
      "dailyCalorieTarget": 2000,
      "householdServings": 2,
      "weeklyBudgetBhd": 40
    },
    "budget": {
      "estimatedCostBhd": 39.165,
      "weeklyBudgetBhd": 40,
      "overBudget": false,
      "priceIsEstimate": true
    },
    "createdAt": "2026-12-07T09:53:51.527Z",
    "updatedAt": "2026-12-07T09:53:51.598Z",
    "meals": [
      {
        "id": "6b16822f5f41325cfbfa81b5",
        "date": "2026-12-07",
        "slot": "breakfast",
        "recipeId": "cooked-06",
        "title": "Eggs in tomato sauce",
        "servings": 2,
        "kcalPerServing": 387.4,
        "estCostBhd": 3.575,
        "locked": false,
        "source": "generated",
        "status": "planned",
        "statusChangedAt": null,
        "deductions": [],
        "shortfall": []
      },
      "..."
    ],
    "days": [
      {
        "date": "2026-12-06",
        "weekday": "SUN",
        "meals": {
          "breakfast": null,
          "lunch": null,
          "dinner": null
        },
        "totals": {
          "kcal": 0,
          "proteinG": 0
        }
      },
      "..."
    ],
    "warnings": []
  }
}
```

## Shopping list and budget

### GET /shopping-list

What the plan needs beyond the fridge. **Serves:** UC08, FR10, FR11.

**Input:** user. Query: `weekStart?` (a Sunday).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

Worked out on every request; only the check-off state is stored. When nothing is missing, `message` is "Everything is in stock." A checked row stays. `paidBhd` is what it cost when checked. If more is needed than was bought, `extraPacks` is above 0 and `estCostBhd` includes those packs.

**Example response** (`200`, shortened):

```json
{
  "weekStart": "2026-12-06",
  "items": [
    {
      "ingredientId": "bread",
      "name": "Whole-wheat bread",
      "category": "Bakery",
      "neededGrams": 400,
      "packs": 1,
      "packLabel": "lusine sliced brown bread 600g",
      "estCostBhd": 0.655,
      "priceIsEstimate": true,
      "priceObservedOn": "2026-12-05",
      "talabatUrl": "https://www.talabat.com/bahrain/talabat-mart/product/lusine-sliced-brown-bread-600g/s/9...",
      "usedIn": [
        {
          "date": "2026-12-07",
          "slot": "breakfast",
          "title": "Eggs in tomato sauce"
        },
        "..."
      ],
      "purchased": false,
      "purchasedAt": null
    },
    "..."
  ],
  "totals": {
    "toBuyCount": 31,
    "estimatedCostBhd": 39.165,
    "purchasedCostBhd": 0
  },
  "mealsUsingFridgeItems": "17 of 17"
}
```

### PATCH /shopping-list/items/:ingredientId

Check or uncheck an item. **Serves:** UC08, FR11.

**Input:** user. Query: `weekStart?`. Body: `purchased`, `addToInventory?`, `expiryDate?` (required with `addToInventory`).

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `CONFLICT` 409, `INTERNAL_ERROR` 500

Checking records `packs` and cost. `addToInventory` adds the bought packs to the fridge once, either when the item is checked or in a later request if it was checked without it. **Unchecking does not remove stock.**

**Example response** (`200`, shortened):

```json
{
  "weekStart": "2026-12-06",
  "items": [
    {
      "ingredientId": "bread",
      "name": "Whole-wheat bread",
      "category": "Bakery",
      "neededGrams": 400,
      "packs": 1,
      "packLabel": "lusine sliced brown bread 600g",
      "estCostBhd": 0.655,
      "priceIsEstimate": true,
      "priceObservedOn": "2026-12-05",
      "talabatUrl": "https://www.talabat.com/bahrain/talabat-mart/product/lusine-sliced-brown-bread-600g/s/9...",
      "usedIn": [
        {
          "date": "2026-12-07",
          "slot": "breakfast",
          "title": "Eggs in tomato sauce"
        },
        "..."
      ],
      "purchased": true,
      "purchasedAt": "2026-12-07T09:53:51.613Z"
    },
    "..."
  ],
  "totals": {
    "toBuyCount": 30,
    "estimatedCostBhd": 39.165,
    "purchasedCostBhd": 0.655
  },
  "mealsUsingFridgeItems": "17 of 17"
}
```

### GET /budget

Budget against estimated and spent cost. **Serves:** UC09, FR12, FR13.

**Input:** user. Query: `weekStart?`.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

`cheaperAlternatives` appears only when over budget, and can be empty. Apply one with `PATCH` on the meal. **FR13 limitation:** only Talabat Mart prices exist, so providers cannot be compared.

**Example response** (`200`, shortened):

```json
{
  "weekStart": "2026-12-06",
  "weeklyBudgetBhd": 20,
  "estimatedCostBhd": 39.165,
  "spentBhd": 0.655,
  "remainingBhd": 19.345,
  "projectedRemainingBhd": -19.165,
  "overBudget": true,
  "overByBhd": 19.165,
  "priceIsEstimate": true,
  "note": "Talabat Mart listing prices observed 2026-12-05; not live checkout prices.",
  "byCategory": [
    {
      "category": "Produce",
      "estCostBhd": 17.39,
      "share": 0.444
    },
    "..."
  ],
  "cheaperAlternatives": [
    {
      "mealId": "6b16822f5f41325cfbfa81b8",
      "date": "2026-12-08",
      "slot": "breakfast",
      "currentTitle": "Berry almond yogurt",
      "alternativeRecipeId": "cooked-07",
      "alternativeTitle": "Spinach mushroom omelette",
      "savingBhd": 4.645
    },
    "..."
  ],
  "providers": [
    {
      "name": "Talabat Mart",
      "itemsPriced": 31,
      "itemsMissingPrice": 0
    }
  ]
}
```

## Dashboard

### GET /dashboard

Everything for the home screen. **Serves:** FR03.

**Input:** user.

**Errors:** `USER_REQUIRED` 400, `VALIDATION_ERROR` 400, `NOT_FOUND` 404, `INTERNAL_ERROR` 500

Without a plan for this week, `planId` and `budget` are `null`. `expiringSoon` holds up to 6 lots with 3 days or less (expired ones are not included).

**Example response** (`200`, shortened):

```json
{
  "today": "2026-12-07",
  "user": {
    "name": "Demo user"
  },
  "todaysMeals": [
    {
      "id": "6b16822f5f41325cfbfa81b5",
      "slot": "breakfast",
      "recipeId": "cooked-06",
      "title": "Eggs in tomato sauce",
      "servings": 2,
      "kcalPerServing": 387.4,
      "status": "planned",
      "imageUrl": "/images/cooked-06.jpg"
    },
    "..."
  ],
  "nutritionToday": {
    "kcal": 1373.8,
    "proteinG": 90.7,
    "targetKcal": 2000,
    "pct": 69
  },
  "expiringSoon": [
    {
      "id": "6b16822f5f41325cfbfa80e9",
      "ingredientId": "spinach",
      "name": "Spinach",
      "category": "Produce",
      "quantity": 125,
      "unit": "g",
      "grams": 125,
      "gramsIsEstimate": false,
      "expiryDate": "2026-12-08",
      "status": "active",
      "createdAt": "2026-12-07T09:53:51.234Z",
      "updatedAt": "2026-12-07T09:53:51.234Z",
      "daysToExpiry": 1,
      "expiryState": "soon"
    },
    "..."
  ],
  "shoppingPreview": {
    "items": [
      {
        "ingredientId": "bread",
        "name": "Whole-wheat bread",
        "category": "Bakery",
        "neededGrams": 400,
        "packs": 1,
        "packLabel": "lusine sliced brown bread 600g",
        "estCostBhd": 0.655,
        "priceIsEstimate": true,
        "priceObservedOn": "2026-12-05",
        "talabatUrl": "https://www.talabat.com/bahrain/talabat-mart/product/lusine-sliced-brown-bread-600g/s/9...",
        "usedIn": [
          {
            "date": "2026-12-07",
            "slot": "breakfast",
            "title": "Eggs in tomato sauce"
          },
          "..."
        ],
        "purchased": true,
        "purchasedAt": "2026-12-07T09:53:51.613Z"
      },
      "..."
    ],
    "totalCount": 31,
    "toBuyCount": 30
  },
  "budget": {
    "weeklyBudgetBhd": 40,
    "estimatedCostBhd": 39.165,
    "spentBhd": 0.655,
    "remainingBhd": 39.345,
    "projectedRemainingBhd": 0.835,
    "overBudget": false,
    "overByBhd": 0,
    "priceIsEstimate": true,
    "note": "Talabat Mart listing prices observed 2026-12-05; not live checkout prices.",
    "byCategory": [
      {
        "category": "Produce",
        "estCostBhd": 17.39,
        "share": 0.444
      },
      "..."
    ],
    "providers": [
      {
        "name": "Talabat Mart",
        "itemsPriced": 31,
        "itemsMissingPrice": 0
      }
    ]
  },
  "planId": "6b16822f5f41325cfbfa816c"
}
```
