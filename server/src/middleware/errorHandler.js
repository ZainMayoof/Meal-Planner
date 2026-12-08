import {audit} from '../security/audit.js';

const STATUS = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  ACCOUNT_DISABLED: 403,
  SUPPORT_ACCESS_REQUIRED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  PLAN_INFEASIBLE: 422,
  ALLERGEN_CONFLICT: 422,
  UNIT_NOT_CONVERTIBLE: 422,
  RATE_LIMITED: 429
};

export class AppError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.status = STATUS[code] ?? 500;
    this.details = details;
  }
}

export function notFound(req) {
  throw new AppError('NOT_FOUND', `No route for ${req.method} ${req.path}.`);
}

// Turns errors from Express and Mongoose into the API's error body, without leaking internals.
function translate(error) {
  if (error instanceof AppError) return error;
  if (error.type === 'entity.parse.failed') return new AppError('VALIDATION_ERROR', 'Request body is not valid JSON.');
  if (error.type === 'entity.too.large') return new AppError('PAYLOAD_TOO_LARGE', 'Request body is too large.');
  if (error.code === 11000) return new AppError('CONFLICT', 'That record already exists.');
  if (error.name === 'CastError') return new AppError('VALIDATION_ERROR', `${error.path} is not valid.`);
  if (error.name === 'ValidationError' && error.errors) {
    const details = Object.values(error.errors).map(issue => ({field: issue.path, message: issue.message}));
    return new AppError('VALIDATION_ERROR', 'Some fields are invalid.', details);
  }
  return null;
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const known = translate(error);
  if (!known) {
    console.error(error);
    // Kept for the admin log (UC11). Only the name and message: no stack, body or headers.
    audit(req, 'server_error', `${req.method} ${req.path}: ${error.name}: ${error.message}`.slice(0, 500));
    return res.status(500).json({error: {code: 'INTERNAL_ERROR', message: 'Something went wrong.'}});
  }
  const {code, message, details} = known;
  res.status(known.status).json({error: {code, message, ...(details && {details})}});
}
