# Quality checks

Checked on 12 December 2026 against the production build (`npm run build -w client`, served with `vite preview`) and the API with the full 40-recipe catalogue. Signed-in pages were checked with a demo account that has a fridge, a meal plan and a shopping list.

## 1. Lighthouse (Chrome)

Lighthouse 13, default mobile settings (slow 4G, mid-range phone).

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Start page (guest) | 99 | 100 | 100 | 100 |
| Recipes | 99 | 100 | 100 | 100 |
| Recipe detail | 99 | 100 | 100 | 100 |
| Sign in | 100 | 100 | 100 | 100 |
| Today (dashboard) | 96 | 100 | 100 | 100 |
| Meal planner | 98 | 100 | 100 | 100 |
| Fridge | 96 | 100 | 100 | 100 |
| Shopping list | 98 | 100 | 100 | 100 |
| Budget | 99 | 100 | 100 | 100 |
| Profile | 97 | 100 | 100 | 100 |

Screenshot: [`lighthouse-summary.png`](lighthouse-summary.png). Full reports: [`lighthouse/`](lighthouse) (open the `.report.html` files in a browser). Performance moves by a point or two between runs.

## 2. Nu HTML Checker (W3C validator)

The rendered HTML of every page (start page, sign in, sign up, recipes, recipe detail, today, meal planner, fridge, shopping list, budget, profile and admin) was checked with the Nu HTML Checker, the program behind validator.w3.org/nu. Result for every page: **no errors or warnings**. Screenshot: [`w3c-validator.png`](w3c-validator.png).

To check the live site yourself, open `https://validator.w3.org/nu/?doc=https://cooked-ph7.pages.dev/`. Note that the online validator only sees the HTML file the server sends, before React adds the page content; to check a full page, open it in Chrome, copy the page's HTML from DevTools (Elements, right-click `<html>`, Copy outer HTML) and paste it into the validator's "Text input".

## 3. Two browsers

The same flows were run in Chrome 158 and Firefox 155 at 1440 px and 390 px wide: create an account (including a rejected weak password), add a fridge item, plan next week, open a meal, swap its recipe, close the dialog with Escape, check off a shopping item, filter recipes, save preferences, sign out, sign in on a phone-sized screen and use the bottom tab bar. Every step worked in both browsers and the pages look the same. Firefox screenshots are the `*-firefox.png` files in this folder; Chrome screenshots are in [`../screenshots/`](../screenshots).

## 4. Problems found and fixed

| Problem | Found by | Fix |
|---|---|---|
| Small green labels (`forest-soft` on the mint cards) had a contrast of 4.46:1, just under WCAG AA | Lighthouse accessibility | Darkened the colour to `#356c4f` (5.35:1) |
| The profile link and the week picker had an `aria-label` that did not contain their visible text | Lighthouse accessibility (label-content-name-mismatch) | Visible text now names the control; screen-reader-only text added where needed |
| Recipe photos were 300 KB or more each and came from the API, which sleeps on Render's free plan | Lighthouse performance (image delivery) | WebP copies at 160, 360 and 720 px (about 5 to 40 KB) ship with the web app and use `srcset` |
| All screens were in one JavaScript file | Lighthouse performance (unused JavaScript) | Each screen is its own file, loaded on first visit (`React.lazy`) |
| Fonts fell back to whatever the system had (Segoe UI, Arial) | Visual review | Self-hosted Figtree and Bricolage Grotesque, allowed by the existing `font-src 'self'` policy |
| Security headers in `vercel.json` were not applied on Cloudflare Pages | Checking the live site's response headers | Added `client/public/_headers` with the same policy |
| A `<button>` inside a `<label>` on the sign-in form, and `<dd>` before `<dt>` on the recipe page | Nu HTML Checker | Restructured the markup |
| `robots.txt`, a sitemap, a canonical link and social preview tags were missing | Lighthouse SEO and review | Added `robots.txt`, `sitemap.xml` (all 40 recipes), canonical URL, Open Graph image and JSON-LD |
| Every page's canonical link pointed at the start page, so Lighthouse SEO was 92 on nine pages of the live site | Lighthouse SEO on the live site (desktop) | Each page now sets its own canonical address |
| The faded "Profile and settings" label in the sidebar failed contrast on the Profile page | Lighthouse accessibility on the live site | Uses a solid muted colour instead of 75% opacity |
| The Meat & Fish aisle heading on the shopping list had an `id` with spaces in it | W3C validator (validator.w3.org) on the live Shopping list | Aisle ids are now lowercase words joined by hyphens, such as `aisle-meat-fish` |
