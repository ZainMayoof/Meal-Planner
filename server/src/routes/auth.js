import {Router} from 'express';
import {z} from 'zod';
import {requireUser} from '../middleware/currentUser.js';
import {AppError} from '../middleware/errorHandler.js';
import {validate} from '../middleware/validate.js';
import {User} from '../models/User.js';
import {emailSchema, nameSchema, preferenceFields} from '../schemas.js';
import {audit} from '../security/audit.js';
import {checkAgainstDummy, checkPassword, hashPassword, passwordSchema} from '../security/passwords.js';
import {expiresAt, signToken} from '../security/tokens.js';

// Rate limiters live on the app, so each app (and each test) has its own counters.
export const limit = name => (req, res, next) => req.app.locals.limiters[name](req, res, next);

const registerBody = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  // UC01: sign-up asks for diet and calories, so the first plan is already personal.
  preferences: z.strictObject(preferenceFields).partial().optional()
}).refine(body => {
  const local = body.email.split('@')[0];
  return local.length < 4 || !body.password.toLowerCase().includes(local);
}, {
  path: ['password'],
  message: 'Do not use your email address in your password.'
});

// Login only checks the shape: password rules are not revealed to someone guessing.
const loginBody = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(200)
});

export const presentUser = user => ({
  id: user._id,
  name: user.name,
  email: user.email ?? null,
  role: user.role ?? 'user',
  supportAccessUntil: user.supportAccessUntil ?? null,
  preferences: user.preferences
});

export const session = (user, config) => {
  const token = signToken(user, config);
  return {token, expiresAt: expiresAt(token), user: presentUser(user)};
};

const WRONG_LOGIN = 'Email or password is incorrect.';

export const authRouter = Router();

// UC01, FR01
authRouter.post('/register', limit('register'), validate({body: registerBody}), async (req, res) => {
  const {config} = req.app.locals;
  const {name, email, password, preferences = {}} = req.valid.body;
  if (await User.exists({email})) {
    throw new AppError('CONFLICT', 'An account with this email already exists. Sign in instead.', [{field: 'email', message: 'Already registered.'}]);
  }
  // The role is never taken from the request: every new account is a normal user.
  const user = (await User.create({
    name,
    email,
    passwordHash: await hashPassword(password, config.bcryptRounds),
    preferences,
    lastLoginAt: new Date()
  })).toObject();
  await audit(req, 'register', '', {userId: user._id, email});
  res.status(201).json(session(user, config));
});

// UC01, FR01
authRouter.post('/login', limit('login'), limit('auth'), validate({body: loginBody}), async (req, res) => {
  const {config} = req.app.locals;
  const {email, password} = req.valid.body;
  const user = await User.findOne({email}).select('+passwordHash').lean();

  // The same answer, and about the same delay, whether the email or the password is wrong.
  const ok = user?.passwordHash ? await checkPassword(password, user.passwordHash) : await checkAgainstDummy(password);
  if (!ok) {
    await audit(req, 'login_failed', '', {userId: user?._id ?? null, email});
    throw new AppError('UNAUTHENTICATED', WRONG_LOGIN);
  }
  if (user.disabled) {
    await audit(req, 'login_disabled', '', {userId: user._id, email});
    throw new AppError('ACCOUNT_DISABLED', 'This account has been disabled. Contact support.');
  }

  await User.updateOne({_id: user._id}, {$set: {lastLoginAt: new Date()}});
  await audit(req, 'login_success', '', {userId: user._id, email});
  res.json(session(user, config));
});

// Ends every session of this user, on every device, by retiring the current tokens.
authRouter.post('/logout-all', requireUser, async (req, res) => {
  await User.updateOne({_id: req.userId}, {$inc: {tokenVersion: 1}});
  await audit(req, 'logout_all');
  res.status(204).end();
});
