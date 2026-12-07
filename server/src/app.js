import cors from 'cors';
import express from 'express';
import {fileURLToPath} from 'node:url';
import {readConfig} from './config.js';
import {errorHandler, notFound} from './middleware/errorHandler.js';
import {healthRouter} from './routes/health.js';
import {ingredientsRouter} from './routes/ingredients.js';
import {recipesRouter} from './routes/recipes.js';

const imagesDir = fileURLToPath(new URL('../../catalogue/assets/', import.meta.url));

export function createApp(config = readConfig()) {
  const app = express();
  app.locals.config = config;

  app.use(cors({origin: config.corsOrigins.length ? config.corsOrigins : false}));
  app.use(express.json());
  app.use('/images', express.static(imagesDir, {maxAge: '7d'}));
  app.use('/api/health', healthRouter);
  app.use('/api/recipes', recipesRouter);
  app.use('/api/ingredients', ingredientsRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
