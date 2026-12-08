import {ipKeyGenerator, rateLimit} from 'express-rate-limit';
import helmet from 'helmet';
import {audit} from '../security/audit.js';
import {AppError} from './errorHandler.js';

// Security headers. The API only returns JSON and images, so the policy allows nothing else.
export const securityHeaders = () => helmet({
  contentSecurityPolicy: {useDefaults: false, directives: {defaultSrc: ["'none'"], frameAncestors: ["'none'"]}},
  // Recipe photos are shown by the web app, which runs on another origin.
  crossOriginResourcePolicy: {policy: 'cross-origin'},
  xFrameOptions: {action: 'deny'},
  strictTransportSecurity: {maxAge: 60 * 60 * 24 * 365, includeSubDomains: true}
});

// Sends plain HTTP to HTTPS. The host's health check is left alone, because it calls over HTTP.
export const httpsOnly = (req, res, next) => {
  if (req.secure || req.path === '/api/health') return next();
  if (req.method === 'GET' || req.method === 'HEAD') return res.redirect(308, `https://${req.hostname}${req.originalUrl}`);
  throw new AppError('FORBIDDEN', 'Use HTTPS.');
};

// Personal data must not be kept by browsers or shared caches.
export const noStore = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

const MAX_DEPTH = 8;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Finds keys that could change a MongoDB query ($where, $gt, a.b) or pollute prototypes.
function badKey(value, depth = 0) {
  if (depth > MAX_DEPTH) return 'nesting too deep';
  if (!value || typeof value !== 'object') return null;
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key)) return key;
    const nested = badKey(value[key], depth + 1);
    if (nested) return nested;
  }
  return null;
}

// NoSQL injection guard. Runs before the zod schemas, which also reject unknown fields.
export const rejectOperators = (req, res, next) => {
  const key = badKey(req.body) ?? badKey(req.query);
  if (key) throw new AppError('VALIDATION_ERROR', 'The request contains a field name that is not allowed.', [{field: key, message: 'Field names cannot start with $ or contain a dot.'}]);
  next();
};

const limited = message => (req, res, next, options) => {
  res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
  next(new AppError('RATE_LIMITED', message));
};

// Caps all API traffic from one address, against scraping and floods.
export const apiLimiter = config => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.apiMaxRequests,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limited('Too many requests. Wait a few minutes and try again.')
});

const emailOf = req => (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : '');

// UC01: after 5 failed logins for one email from one address, wait 15 minutes.
// Successful logins are not counted. Unknown emails are limited the same way, so the limit reveals nothing.
export const loginLimiter = config => rateLimit({
  windowMs: config.loginWindowMinutes * 60 * 1000,
  limit: config.loginMaxAttempts,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: req => `${ipKeyGenerator(req.ip)}|${emailOf(req)}`,
  handler: (req, res, next, options) => {
    audit(req, 'login_rate_limited', 'Too many failed logins', {email: emailOf(req)});
    limited(`Too many failed attempts. Try again in ${config.loginWindowMinutes} minutes.`)(req, res, next, options);
  }
});

// Failed password checks from one address across all emails, against guessing many accounts.
export const authLimiter = config => rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Math.max(20, config.loginMaxAttempts * 4),
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limited('Too many attempts from this network. Try again later.')
});

// New accounts from one address, against bulk account creation.
export const registerLimiter = config => rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.registerMaxPerHour,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limited('Too many new accounts from this network. Try again later.')
});
