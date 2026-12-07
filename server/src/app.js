import cors from 'cors';
import express from 'express';
import {fileURLToPath} from 'node:url';
import {readConfig} from './config.js';
import {errorHandler, notFound} from './middleware/errorHandler.js';
import {healthRouter} from './routes/health.js';
import {ingredientsRouter} from './routes/ingredients.js';
import {inventoryRouter} from './routes/inventory.js';
import {mealPlansRouter} from './routes/mealPlans.js';
import {meRouter} from './routes/me.js';
import {budgetRouter} from './routes/budget.js';
import {dashboardRouter} from './routes/dashboard.js';
import {shoppingListRouter} from './routes/shoppingList.js';
import {recipesRouter} from './routes/recipes.js';

const imagesDir = fileURLToPath(new URL('../../catalogue/assets/', import.meta.url));

export function createApp(config = readConfig(), {clock} = {}) {
  const app = express();
  app.locals.config = config;
  app.locals.clock = clock;

  app.use(cors({origin: config.corsOrigins.length ? config.corsOrigins : false}));
  app.use(express.json());
  app.use('/images', express.static(imagesDir, {maxAge: '7d'}));
  app.use('/api/health', healthRouter);
  app.use('/api/recipes', recipesRouter);
  app.use('/api/ingredients', ingredientsRouter);
  app.use('/api/me', meRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/meal-plans', mealPlansRouter);
  app.use('/api/shopping-list', shoppingListRouter);
  app.use('/api/budget', budgetRouter);
  app.use('/api/dashboard', dashboardRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
