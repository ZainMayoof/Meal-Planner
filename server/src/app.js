import cors from 'cors';
import express from 'express';
import {fileURLToPath} from 'node:url';
import {MIN_SECRET_LENGTH, readConfig} from './config.js';
import {errorHandler, notFound} from './middleware/errorHandler.js';
import {apiLimiter, authLimiter, httpsOnly, loginLimiter, noStore, registerLimiter, rejectOperators, securityHeaders} from './middleware/security.js';
import {adminRouter} from './routes/admin.js';
import {authRouter} from './routes/auth.js';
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
  // Without a strong secret anyone could forge a login token.
  if (!config.jwtSecret || config.jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
  }

  const app = express();
  app.locals.config = config;
  app.locals.clock = clock;
  app.locals.limiters = {
    api: apiLimiter(config),
    login: loginLimiter(config),
    auth: authLimiter(config),
    register: registerLimiter(config)
  };

  app.disable('x-powered-by');
  // Behind Render's proxy the client IP and HTTPS flag come from X-Forwarded-* headers.
  app.set('trust proxy', config.trustProxy);
  app.set('query parser', 'simple');

  app.use(securityHeaders());
  if (config.forceHttps) app.use(httpsOnly);
  app.use(cors({
    origin: config.corsOrigins.length ? config.corsOrigins : false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600
  }));
  app.use('/images', express.static(imagesDir, {maxAge: '7d', dotfiles: 'deny', index: false}));

  app.use('/api', app.locals.limiters.api, noStore, express.json({limit: '100kb'}), rejectOperators);
  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/recipes', recipesRouter);
  app.use('/api/ingredients', ingredientsRouter);
  app.use('/api/me', meRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/meal-plans', mealPlansRouter);
  app.use('/api/shopping-list', shoppingListRouter);
  app.use('/api/budget', budgetRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
