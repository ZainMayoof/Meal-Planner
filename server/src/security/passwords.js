import bcrypt from 'bcryptjs';
import {z} from 'zod';

// bcrypt reads only the first 72 bytes, so longer passwords would be silently cut.
const MAX_PASSWORD_BYTES = 72;

export const passwordSchema = z.string()
  .min(8, 'Use at least 8 characters.')
  .refine(value => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES, 'Use at most 72 characters.')
  .refine(value => /\p{L}/u.test(value) && /\p{N}/u.test(value), 'Use at least one letter and one number.')
  .refine(value => value.trim() === value, 'Do not start or end with a space.');

export const hashPassword = (password, rounds) => bcrypt.hash(password, rounds);
export const checkPassword = (password, hash) => bcrypt.compare(password, hash);

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-0', 10);
export const checkAgainstDummy = password => bcrypt.compare(password, DUMMY_HASH).then(() => false);
