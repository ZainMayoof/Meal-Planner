# Cooked recipe catalogue

40 independent recipe formulations linked to Spoonacular references: 10 breakfast, 15 lunch and 15 dinner. Lunch and dinner are cross-eligible. No runtime Spoonacular dependency.

```powershell
cd catalogue
npm ci
npm run build
npm test
npm run validate
```

- `catalogue/data/recipes.json`: meals, ingredients, servings, instructions, estimated calories and BHD costs.
- `catalogue/data/ingredients.json`: normalized grams and public-domain USDA nutrition references.
- `catalogue/data/products.json`: Talabat Bahrain grocery-store package prices and evidence dates.
- `catalogue/data/images.json` and `catalogue/assets/`: recipe photos and their source links.
- `catalogue/src/models.mjs`: Mongoose models.
- `catalogue/reports/status.json`: current coverage. `catalogue/data/product-gaps.json`: unresolved matches.

Prices are dated public listing snapshots, not live checkout quotes. Edible yields and liquid densities are explicit estimates. Recipes are independently written and not kitchen-tested. Calories/macros are calculated from ingredient weights; unreported fibre stays null. Photos may show different sides, garnishes or plating. All ingredient amounts cover two servings.

The current dataset has 40 calorie estimates, 59 product snapshots and 40 complete cost estimates. Maftoul replaces instant couscous in one salad; affected cost estimates are null.

`npm run seed` checks readiness without connecting. It passes offline with the complete catalogue. Once gaps are resolved and a connection is supplied, set `MONGODB_URI` and `MONGODB_DB` in the process environment, then run `npm run seed -- --apply`. It uses transactional upserts and requires a replica set/Atlas. No live database import has been tested or performed.

For optional discovery only, put `SPOONACULAR_API_KEY` in the ignored root `.env`, then run `npm run discover -- pancakes` from `catalogue`. Only IDs, titles and image URLs are retained.

Sources: [Spoonacular terms](https://spoonacular.com/food-api/terms), [USDA SR Legacy](https://fdc.nal.usda.gov/download-datasets/), [USDA data licence](https://fdc.nal.usda.gov/api-guide/), [cooking temperatures](https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures). Individual product and photo links are in the JSON.
