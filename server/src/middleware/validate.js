import {AppError} from './errorHandler.js';

// Usage: validate({body: schema, query: schema, params: schema}).
// Parsed values are placed on req.valid, because req.query is read-only in Express 5.
export const validate = schemas => (req, res, next) => {
  req.valid = {};
  const details = [];

  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) req.valid[part] = result.data;
    else for (const issue of result.error.issues) {
      details.push({field: issue.path.join('.') || part, message: issue.message});
    }
  }

  if (details.length) throw new AppError('VALIDATION_ERROR', 'Some fields are invalid.', details);
  next();
};
