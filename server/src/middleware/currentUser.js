import mongoose from 'mongoose';
import {User} from '../models/User.js';
import {audit} from '../security/audit.js';
import {verifyToken} from '../security/tokens.js';
import {AppError} from './errorHandler.js';

const signIn = message => new AppError('UNAUTHENTICATED', message);

function bearerToken(req) {
  const header = req.get('Authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw signIn('Send the token as "Authorization: Bearer <token>".');
  return token;
}

// Checks the token and loads the user it belongs to. Throws when the session is not usable.
async function authenticate(req, token) {
  let claims;
  try {
    claims = verifyToken(token, req.app.locals.config);
  } catch (error) {
    throw signIn(error.name === 'TokenExpiredError' ? 'Your session has expired. Sign in again.' : 'Your session is not valid. Sign in again.');
  }
  if (!mongoose.isObjectIdOrHexString(claims.sub)) throw signIn('Your session is not valid. Sign in again.');

  const user = await User.findById(claims.sub).lean();
  // A deleted account, or a token issued before a password change or "sign out everywhere".
  if (!user || (user.tokenVersion ?? 0) !== claims.ver) throw signIn('Your session has ended. Sign in again.');
  if (user.disabled) throw new AppError('ACCOUNT_DISABLED', 'This account has been disabled. Contact support.');
  return user;
}

// Private routes: the request must carry a valid login token (FR01).
export async function requireUser(req, res, next) {
  const token = bearerToken(req);
  if (!token) throw signIn('Sign in to continue.');
  const user = await authenticate(req, token);
  req.userId = user._id;
  req.user = user;
  next();
}

// Public routes that personalise for a signed-in user. A missing or stale token means a guest.
export async function optionalUser(req, res, next) {
  let token;
  try {
    token = bearerToken(req);
  } catch {
    return next();
  }
  if (!token) return next();
  try {
    const user = await authenticate(req, token);
    req.userId = user._id;
    req.user = user;
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
  }
  next();
}

// Role-based access control. Use after requireUser.
export const requireRole = (...roles) => async (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    await audit(req, 'forbidden', `${req.method} ${req.originalUrl}`);
    throw new AppError('FORBIDDEN', 'You do not have permission to do that.');
  }
  next();
};
