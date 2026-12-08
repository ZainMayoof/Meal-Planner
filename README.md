# Cooked – Meal Planner

Cooked is a web app that helps students and households plan a week of meals around the food they already have. It tracks what's in your fridge and what expires soon, then builds a weekly meal plan from it. From the plan it makes a shopping list for what's missing, with Talabat Mart links to buy those items. It also tracks your weekly grocery budget in Bahraini Dinar.

COSC 484 / 485 Web Engineering project, supervised by Dr. Husain Hameed.

**Live prototype:** https://zainmayoof.github.io/Meal-Planner/

> **Which is which?** The app is in [`client/`](client) (React) and [`server/`](server) (API). The early HTML prototype is kept in [`prototype/`](prototype) for reference and is not connected to the API. The live link above is served from the [`prototype` branch](https://github.com/ZainMayoof/Meal-Planner/tree/prototype).

![Cooked dashboard](docs/screenshots/dashboard.png)

## Interactive prototype (earlier milestone)

The [`prototype/`](prototype) folder holds a clickable front-end prototype built with HTML, CSS and JavaScript. Our instructor approved this in place of Figma. Every page is linked, and each form has working validation, error messages and success messages. Sample data and the browser's `localStorage` stand in for the backend.

### Run it locally

No install or build step is needed.

1. Clone the repo:
   ```bash
   git clone https://github.com/ZainMayoof/Meal-Planner.git
   cd Meal-Planner
   ```
2. Open `prototype/index.html` (or `prototype/pages/Sign-in.html`) in Chrome, Edge or Safari.
3. Enter any email and password to sign in. You can also create an account first: the name you choose then appears in the app.

Keep the `pages` and `assets` folders together. The pages load their styles, scripts and images from `assets`.

### Pages

All files below are in `prototype/`.

| Page | File | What it covers |
|---|---|---|
| Sign in / Sign up | `pages/Sign-in.html`, `pages/Sign-up.html` | Account creation with diet and calorie target, plus form validation (UC01, UC02) |
| Dashboard | `pages/Cooked.html` | Today's meals with Mark cooked / Undo, daily nutrition, expiring items, shopping list and budget summary (UC06, UC08–UC10) |
| Meal Planner | `pages/Meal-planner.html` | 7-day calendar of breakfast, lunch and dinner (UC06, UC07) |
| Fridge | `pages/Fridge.html` | Inventory with expiry badges and an Add item pop-up (UC03) |
| Shopping List | `pages/Shopping-list.html` | Checklist of missing items with Talabat Mart links (UC08) |
| Budget | `pages/Budget.html` | Weekly budget, spending by category, Edit budget pop-up (UC09) |
| Profile | `pages/Profile.html` | Diet, calorie target, budget and allergy preferences; sign out (UC02) |

### Navigation and user flows

![Navigation and user flow diagram](docs/navigation-flow.png)

### Responsive and accessible

- The layout works from 360 px phones to 1920 px desktops. On phones the sidebar becomes a scrolling tab bar, and grids collapse to one column.

<img src="docs/screenshots/mobile-dashboard.png" alt="Cooked dashboard on a phone" width="280">

- We checked all pages with the axe-core accessibility checker against WCAG 2.1 AA. The first scan found 97 problems, mostly text with too little contrast. After our fixes all pages pass with 0.
- Every form field has a label, and every page can be used with the keyboard alone. Screen readers announce feedback messages, and status badges use text as well as colour.

## Project structure

```
client/               React and Tailwind CSS web app
server/               Express REST API
catalogue/            Recipes, ingredients, prices, photos and their database models
prototype/            Early HTML prototype, kept for reference
  index.html            Redirects to the sign-in page
  pages/                One HTML file per screen
  assets/css/styles.css Shared styles and design tokens (colours, spacing)
  assets/js/app.js      Shared behaviour: pop-ups, messages, form validation, search
  assets/images/        Meal photos
docs/                 Screenshots and the navigation-flow diagram
```

## Run the API

Needs Node.js 22.14 or newer. From the repository root:

1. Install: `npm install`
2. Copy `.env.example` to `.env` and fill in `MONGODB_URI`, `MONGODB_DB` and `JWT_SECRET` (generate it with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`). Never commit `.env`.
3. Optional demo account: `npm run seed:demo -w server` creates `demo@cooked.invalid` and prints its password (or uses `DEMO_PASSWORD`).
4. Load the ingredient substitutions (once): `npm run seed:substitutions -w server`
5. Start: `npm run dev`
6. Check: `curl http://localhost:4000/api/health` (use your `PORT` if you changed it)

To make an admin, register in the app, then run `npm run make-admin -w server -- you@example.com`.

Run the tests with `npm test`. Routes are described in [`server/API.md`](server/API.md), and [`server/postman/`](server/postman) holds a Postman collection.

## Run the web app

The React and Tailwind CSS app is in [`client/`](client). Start the API first (above), then from the repository root:

1. Install: `npm install`
2. Start: `npm run dev:web`
3. Open the address Vite prints (normally http://localhost:5173)

In development the app forwards `/api` and `/images` to the API on your `PORT`. It reads and writes data only through the API, which is what connects to MongoDB Atlas.

**Deploying:** on Vercel set the root directory to `client`, set `VITE_API_URL` to the API address, and set `CORS_ORIGIN` on the API to the web address. See [`client/.env.example`](client/.env.example). On Render set `NODE_ENV=production`, `TRUST_PROXY=1`, a new `JWT_SECRET` and `CORS_ORIGIN`; never reuse the local secret.

## Security

Accounts use bcrypt-hashed passwords and expiring JWT logins, with user and admin roles, rate-limited login, server-side validation, and secrets kept in environment variables. Guests can browse recipes; everything else needs an account, and users only ever reach their own data. Details are in [`docs/SECURITY.md`](docs/SECURITY.md).

## Planned full stack

| Layer | Technology |
|---|---|
| Frontend | React, Tailwind CSS |
| Backend | Node.js, Express.js (REST API) |
| Database | MongoDB Atlas |
| Authentication | JWT, bcrypt |
| Recipe data | Our own catalogue of 40 recipes in MongoDB (no external recipe API) |
| External services | Talabat Mart product links |
| Hosting | Vercel (frontend), Render (backend), MongoDB Atlas |
| Testing | Jest, React Testing Library, Postman |

## Branches

| Branch | Purpose |
|---|---|
| `main` | Reviewed code only |
| `prototype` | HTML/CSS/JS interactive prototype (this milestone) |
| `frontend` | React layouts and reusable components |
| `auth-admin` | Authentication, profiles, roles and admin features |
| `database` | MongoDB Atlas setup, Mongoose models |
| `recipes` | Recipe discovery and the recipe catalogue |
| `meal-planner` | Weekly meal planning, shopping lists and budgeting |

All work is done on a feature branch and merged through a pull request after a teammate reviews it.

## Team

| Name | ID | Role |
|---|---|---|
| Alya Altawash | F2300202 | UI/UX design lead |
| Hamza Alkhaldi | F2300066 | Backend development and security |
| Hana Wahban | F2300076 | Database development |
| Zain Mayoof | A01095 | API integration, meal planning, UI support |
