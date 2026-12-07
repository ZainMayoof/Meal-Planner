// Replace with JWT verification (auth-admin branch). Routes depend only on req.userId/req.user.
import mongoose from 'mongoose';
import {User} from '../models/User.js';
import {AppError} from './errorHandler.js';

const resolveUser = required => async (req, res, next) => {
  const id = req.get('X-User-Id') || req.app.locals.config?.devUserId;
  if (!id) {
    if (required) throw new AppError('USER_REQUIRED', 'Send the X-User-Id header or set DEV_USER_ID.');
    return next();
  }
  if (!mongoose.isObjectIdOrHexString(id)) throw new AppError('VALIDATION_ERROR', 'The user id is not a valid ObjectId.');

  const user = await User.findById(id).lean();
  if (!user) throw new AppError('NOT_FOUND', 'User not found.');

  req.userId = user._id;
  req.user = user;
  next();
};

export const requireUser = resolveUser(true);
export const optionalUser = resolveUser(false);
