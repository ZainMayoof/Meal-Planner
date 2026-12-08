import {readConfig} from '../../src/config.js';
import {signToken} from '../../src/security/tokens.js';

export const TEST_SECRET = 'test-secret-that-is-long-enough-for-hs256-0123456789';

// Test config: a fixed secret, cheap bcrypt and the given overrides.
export const testConfig = (env = {}) => readConfig({JWT_SECRET: TEST_SECRET, BCRYPT_ROUNDS: '4', ...env});

// Authorization header for a user document or id, as a real login would give.
export function bearer(user, config = testConfig()) {
  const subject = typeof user === 'object' && user._id ? user : {_id: user, tokenVersion: user?.tokenVersion ?? 0};
  return {Authorization: `Bearer ${signToken(subject, config)}`};
}
