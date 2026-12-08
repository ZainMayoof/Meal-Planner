import jwt from 'jsonwebtoken';

const ISSUER = 'cooked-api';
const AUDIENCE = 'cooked-web';
const ALGORITHM = 'HS256';

// The token carries only the user id and the token version. The role and the disabled flag
// are read from the database on every request, so a change takes effect at once.
export function signToken(user, {jwtSecret, jwtExpiresIn}) {
  return jwt.sign({ver: user.tokenVersion ?? 0}, jwtSecret, {
    subject: String(user._id),
    expiresIn: jwtExpiresIn,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: ALGORITHM
  });
}

// Throws for a bad signature, a wrong algorithm (including "none"), issuer or audience, or an expired token.
export const verifyToken = (token, {jwtSecret}) => jwt.verify(token, jwtSecret, {
  algorithms: [ALGORITHM],
  issuer: ISSUER,
  audience: AUDIENCE
});

export const expiresAt = token => new Date(jwt.decode(token).exp * 1000).toISOString();
