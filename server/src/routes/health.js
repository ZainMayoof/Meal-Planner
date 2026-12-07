import {Router} from 'express';
import {getCatalogue} from '../catalogue/cache.js';
import {isDbUp} from '../db.js';

export const healthRouter = Router();

// NFR06
healthRouter.get('/', async (req, res) => {
  const up = isDbUp();
  const counts = {recipes: 0, ingredients: 0, products: 0, images: 0};
  if (up) {
    const catalogue = await getCatalogue();
    for (const key of Object.keys(counts)) counts[key] = catalogue[key].size;
  }
  res.status(up ? 200 : 503).json({
    status: up && counts.recipes > 0 ? 'ok' : 'degraded',
    db: up ? 'up' : 'down',
    catalogue: counts,
    ...(up && counts.recipes === 0 && {warning: 'No recipes found. MONGODB_DB probably points at the wrong database.'})
  });
});
