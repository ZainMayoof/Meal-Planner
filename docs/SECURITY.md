# Security measures

Cooked stores personal data: accounts, dietary needs, allergies, budgets and kitchen contents. This page lists the measures in place, where each one lives in the code, and how it is tested. It follows the security plan in the project proposal (section 6.2) and adds a few measures beyond it.

## 1. Login (authentication)

| Measure | How it works | Code |
|---|---|---|
| Registration | Name, email and password, with optional diet and calorie target so the first plan is already personal (UC01). Emails are trimmed and lowercased, so `Sara@x.com` and `sara@x.com` are one account. A second account with the same email is refused. | `server/src/routes/auth.js` |
| Password hashing | Passwords are hashed with **bcrypt** (work factor 12) before saving. The plain password is never stored or logged. The hash field is hidden from every query unless code asks for it. | `server/src/security/passwords.js`, `server/src/models/User.js` |
| Password rules | 8 to 72 characters (bcrypt ignores anything past 72 bytes), at least one letter and one number, no leading or trailing space, and not containing the email name. Checked in the browser for quick feedback and again on the server. | `passwordSchema`, `client/src/pages/Auth.jsx` |
| JWT sessions | A successful login returns a **JSON Web Token** signed with HS256. It holds only the user id and a token version, and expires after 8 hours (`JWT_EXPIRES_IN`). Verification accepts only HS256 with our issuer and audience, so forged, unsigned (`alg: none`) and expired tokens are refused. | `server/src/security/tokens.js` |
| Fresh checks on every request | The server loads the user on every request. A deleted, disabled or demoted user loses access at once, without waiting for the token to expire. | `server/src/middleware/currentUser.js` |
| Sign out everywhere | Each user has a token version. "Sign out everywhere", a password change and an admin disabling the account all raise it, which retires every token issued before. | `POST /auth/logout-all` |
| Same answer for wrong email or password | Login answers `Email or password is incorrect.` in both cases, and compares against a dummy hash when the email is unknown, so the reply and its timing do not reveal which accounts exist. A wrong password never returns a token. | `routes/auth.js` |
| Brute-force protection | After **5 failed logins for one email from one address in 15 minutes**, further attempts are refused with `429` (UC01). A second limit caps failed password checks from one address across all emails, and a third caps new accounts per address per hour. Successful logins are not counted. | `server/src/middleware/security.js` |
| Re-confirming the password | Changing the password and deleting the account both require the current password, so an unattended open session is not enough. | `routes/me.js` |
| Session handling in the browser | The token is kept in `sessionStorage` (ends when the tab closes) or, with "Keep me signed in", in `localStorage`. It is sent only in the `Authorization` header, never in cookies, so cross-site request forgery does not apply. The app signs out when the token expires or the API rejects it. | `client/src/auth.jsx`, `client/src/api.js` |

## 2. User permissions (authorization)

| Role | Can | Cannot |
|---|---|---|
| Guest | Browse recipes and ingredients, register, sign in | Reach any personal page or route |
| User | Manage their own fridge, plans, shopping list, budget and profile | See or change other users' data, open admin tools |
| Admin | Manage accounts (disable, enable, delete, change role), maintain substitution data, view stats and the security log | See a user's preferences, fridge or plans, unless that user grants support access |

- **Private routes need a token.** Every fridge, plan, shopping, budget, dashboard and profile route uses `requireUser`. Tests send a request without a token to each one and expect `401`.
- **Users only reach their own data.** Every database query for personal data filters by the signed-in user's id (`userId: req.userId`). Asking for someone else's item answers `404 Not found`, so not even its existence is revealed.
- **Role checks on the server.** Admin routes use `requireRole('admin')`. The role is read from the database, not from the token, and the web app's hidden admin menu is only a convenience. A non-admin who calls an admin route gets `403`, and the attempt is logged (UC11).
- **No self-promotion.** Registration refuses a `role` field, and every new account is a normal user. The first admin is made with `npm run make-admin -w server -- email`, which needs database access.
- **Admins cannot lock the platform.** An admin cannot disable, demote or delete themself, and the last active admin cannot be removed.
- **Privacy from admins (Table 2.1).** Admin account lists show name, email, role, status and last sign-in only. A user can allow support access for up to 30 days from their profile; only then can an admin view their kitchen, and each view is logged.
- **Right to erasure.** Users can delete their account, which also deletes their fridge, meal plans and shopping lists in one transaction.

## 3. Input validation

- **Every route validates on the server** with zod schemas, whatever the web app already checked. Schemas are strict: unknown fields such as `role`, `isAdmin` or `tokenVersion` are refused, not ignored.
- **Types, ranges and formats** are checked: emails, dates as `YYYY-MM-DD`, quantities above zero, calorie targets 800 to 5000, ids as valid ObjectIds, and so on. Mongoose schemas check again before saving.
- **NoSQL injection.** Field names that start with `$` or contain a dot (such as `{"email": {"$ne": null}}`) are refused before any route runs. Query strings are parsed without nesting. Admin search text is escaped before it is used in a regular expression.
- **Prototype pollution.** `__proto__`, `constructor` and `prototype` keys are refused.
- **Cross-site scripting (XSS).** Names accept only letters, numbers, spaces and `.'-`. React escapes everything it renders, and the web app is served with a strict Content Security Policy that only runs our own scripts.
- **Size limits.** Request bodies over 100 kB are refused, and text fields have maximum lengths.
- **Safe errors.** Errors return a code and a plain message. Stack traces and database details are never sent; unexpected errors answer `Something went wrong.` and are written to the admin log by name and message only.

## 4. Keeping passwords and keys out of the code

- The database connection string, the JWT secret and the recipe API key are read from **environment variables**. Locally they live in `.env`, which `.gitignore` excludes; in production they are set in the Render and Vercel dashboards.
- `.env.example` lists every setting with empty values and instructions, and is the only env file in Git.
- The API **refuses to start** without a `JWT_SECRET` of at least 32 characters, and in production without `CORS_ORIGIN`.
- The web app holds no secrets. Its only setting, `VITE_API_URL`, is public by design.
- The demo account's password comes from `DEMO_PASSWORD` or is generated randomly and printed once, never written in code.

## 5. Transport and browser protection

- **HTTPS.** Vercel and Render serve HTTPS. With `NODE_ENV=production` the API also redirects any plain HTTP request to HTTPS and sends `Strict-Transport-Security`, so browsers keep using HTTPS.
- **Security headers (helmet).** The API sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a `Content-Security-Policy` of `default-src 'none'`, a referrer policy and more, and hides `X-Powered-By`. The web app sends its own CSP, HSTS, frame, referrer and permissions headers (`client/vercel.json`).
- **CORS.** Only the origins in `CORS_ORIGIN` may call the API from a browser, with only the needed methods and headers.
- **No caching of personal data.** API responses carry `Cache-Control: no-store`.
- **Rate limiting** for the whole API (1000 requests per 15 minutes per address) on top of the login limits. Behind Render's proxy, `TRUST_PROXY=1` makes the limits use the real client address.

## 6. Monitoring (UC11)

A security log records sign-ups, logins (successful, failed and rate-limited), sign-outs everywhere, password changes, account deletions, refused admin access, every admin action, and server errors. Admins read it on the Admin page or at `GET /api/admin/logs`. Entries hold the type, user, email, IP address and a short message, never passwords, tokens or request bodies, and are deleted automatically after 90 days.

## Testing

`npm test` runs automated API tests for these measures (`server/test/api/auth.test.js` and `admin.test.js`), including:

- a wrong password returns an error and no token, and an unknown email gets the identical reply
- the sixth failed login is refused with `429`, while other accounts still work
- forged, expired, wrong-audience and unsigned tokens are refused
- every private route answers `401` without a token, and every admin route answers `403` for a normal user
- a user cannot read or change another user's data
- disabling an account, changing a password or signing out everywhere ends existing sessions
- `$` operators, prototype keys, oversized and malformed bodies are refused
- security headers, CORS and the HTTPS redirect are in place

The Postman collection in `server/postman/` signs in first and uses the token for the other requests.

## Known limits

- Rate-limit counters are kept in memory, so they reset when the API restarts and are not shared if it runs on several servers. A shared store such as Redis would fix that.
- Tokens cannot be revoked one at a time; "sign out everywhere" retires them all. Short expiry keeps the risk low.
- There is no email verification or password reset by email yet, because the project has no email service.
- Keep dependencies patched with `npm audit` (maintenance plan, section 6.3).
