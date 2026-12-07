# Cooked API

Base path `/api`. Errors are always `{ "error": { "code", "message", "details"? } }`.

User routes need an `X-User-Id` header (or `DEV_USER_ID` in `.env`) until JWT login replaces it.

| Method and path | Purpose |
|---|---|
| `GET /health` | Database status and catalogue counts |
| `GET /recipes` | Search and filter recipes |
| `GET /recipes/:recipeId?servings=` | One recipe, scaled |
| `GET /recipes/:recipeId/match?servings=` | Recipe against the user's fridge, with safe substitutions |
| `GET /ingredients?q=&limit=` | Ingredient autocomplete with `acceptedUnits` |
| `GET /me` | Profile and preferences |
| `PATCH /me/preferences` | Partial preference update |
| `GET /inventory?status=&expiringWithinDays=` | Fridge lots, soonest expiry first |
| `POST /inventory` | Add stock (200 when merged into a lot, 201 when new) |
| `PATCH /inventory/:itemId` | Change quantity, unit, expiry date or category |
| `DELETE /inventory/:itemId` | Remove a lot |
| `POST /inventory/:itemId/use` | Subtract stock |

| `POST /meal-plans/generate` | Build a week: `{ weekStart?, overwrite?, seed? }` |
| `GET /meal-plans/current`, `GET /meal-plans/week/:weekStart` | Plan with `days[]` for the calendar |
| `GET /meal-plans/:planId/meals/:mealId/suggestions?limit=` | Replacement options |
| `PATCH /meal-plans/:planId/meals/:mealId` | `{ revision, recipeId?, servings?, locked?, acknowledgeAllergen? }` |

| `POST /meal-plans/:planId/meals/:mealId/cook`, `/skip`, `/reset` | Mark cooked or skipped, or undo |
| `POST /meal-plans/:planId/replan` | Regenerate the remaining meals: `{ fromDate?, seed?, revision? }` |

Recipe photos are served at `/images/:file`, outside the base path.

## Demo data (temporary)

Until authentication and profiles are done, `npm run seed:demo -w server` creates a demo user with a few fridge items and prints the id to set as `DEV_USER_ID`. Running it again replaces that user's fridge. Remove the script once real sign-up exists.

## Meal plans

- Weeks start on Sunday. Only today and later are planned, so a plan made mid-week has fewer than 21 meals.
- A meal's `estCostBhd` is what the new packs it needs add to the week, so a meal that uses leftovers can cost 0. All prices are estimates.
- Day totals are per person.
- Regenerating with `overwrite: true` keeps locked, cooked, skipped and past meals. A different `seed` gives a different week.
- A `PATCH` must send the plan's `revision`; if the plan changed since, the answer is 409. Past meals cannot be edited.
- Diet and allergy warnings are checked against the user's current preferences on every response.
- Warning codes: `OVER_BUDGET`, `VARIETY_RELAXED`, `SLOT_UNFILLED`, `DIET_MISMATCH`, `ALLERGEN_CONFLICT`, `RECIPE_UNAVAILABLE`.
- `PLAN_INFEASIBLE` lists the failed constraints in `details`. Suggestions never propose dropping an allergy.

## Cooking and replanning

- `cook` deducts the scaled recipe from fridge lots, earliest expiry first, expired lots included. What the fridge lacks is recorded in the meal's `shortfall`. Cooking again answers `alreadyCooked: true` and changes nothing.
- `skip` changes no stock. A cooked meal must be reset before it can be skipped.
- `reset` returns a meal to `planned` and puts cooked stock back. Grams from lots deleted since are listed in `unrestored`.
- These three answer with `plan`. They do not recalculate the budget.
- Send the plan's `revision` in the body of these three, so a late retry gets 409 instead of acting again. It is optional.
- If an emptied lot has been replaced by a new one with the same ingredient and expiry date, `reset` adds to the new lot.
- `replan` keeps locked, cooked, skipped and earlier meals unchanged and answers `replacedCount`, `keptCount` and `plan`. If it fails, the stored plan is not changed. `fromDate` cannot be in the past. A fridge change during replanning gives 409.

## Recipe match

Needs a user. `servings` defaults to `householdServings`. Expired lots and free-text items do not count. `coveragePct` is the share of ingredient lines that are fully available. Substitutions appear only on `partial` or `missing` lines, and never include one that conflicts with the user's allergies or diet. `ratio` is the grams of substitute that replace one gram of the ingredient.

Load the starter substitutions with `npm run seed:substitutions -w server`.

## Preferences

`diet` (`balanced`, `vegetarian`, `vegan`), `allergies` (`egg`, `milk`, `wheat`, `peanut`, `tree-nut`, `fish`, `soy`, `crustacean`), `dailyCalorieTarget` (800 to 5000), `proteinTargetG` (0 or more, `null` to clear), `householdServings` (1 to 8), `weeklyBudgetBhd` (more than 0).

`weeklyBudgetBhd` must be a number. The frontend strips " BD" before sending.

## Fridge

`POST /inventory` takes `{ ingredientId?, name, quantity, unit, expiryDate, category? }`. `category` is `Produce`, `Pantry` or `Dairy` (default `Pantry`). Units are `pcs`, `g`, `kg`, `ml`, `L`, `bags`, `cans`, `boxes`, `cups`; `pcs`, `bags`, `cans` and `boxes` take whole numbers when entered.

- Items without an `ingredientId` have `grams: null`, are never merged and are not used for recipe matching. They can only be used in their own unit.
- Adding the same ingredient with the same expiry date merges into one lot. If the units differ, the lot is shown in grams.
- Changing `unit` with `PATCH` needs `quantity` in the new unit.
- Using more than is in stock clamps to zero, returns `usedGrams` and marks the lot `empty`.
