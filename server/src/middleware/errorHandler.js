const STATUS = {
  VALIDATION_ERROR: 400,
  USER_REQUIRED: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PLAN_INFEASIBLE: 422,
  ALLERGEN_CONFLICT: 422,
  UNIT_NOT_CONVERTIBLE: 422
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

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  let known = error instanceof AppError ? error : null;
  if (error.type === 'entity.parse.failed') known = new AppError('VALIDATION_ERROR', 'Request body is not valid JSON.');

  if (!known) {
    console.error(error);
    return res.status(500).json({error: {code: 'INTERNAL_ERROR', message: 'Something went wrong.'}});
  }
  const {code, message, details} = known;
  res.status(known.status).json({error: {code, message, ...(details && {details})}});
}
