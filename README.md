# Linchpin

Personal lifestyle hub for Elliot & Kayla — meals, climbing schedules, recipes, shopping list, climbing log. Single-page web app, no build step, no accounts, no tracking.

## How to use (iPhone)

1. On your iPhone, open the deployed URL in **Safari**.
2. Tap the **Share** button.
3. Scroll down and tap **Add to Home Screen**.
4. The app launches full-screen, behaves like a native app, and remembers your state in `localStorage`.

## Local development

No build step. Just serve the folder over HTTP (the app `fetch()`es JSON from `data/`, which won't work over `file://`).

```bash
cd linchpin
python3 -m http.server 8000
# open http://localhost:8000
```

## Files

- `index.html` — PWA shell with iOS meta tags
- `manifest.json` — PWA manifest
- `styles.css` — all styling, dark + lime accent
- `app.js` — vanilla JS app (hash router, localStorage state)
- `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` — home-screen icons
- `data/recipes.json` — 28 recipes (full schema)
- `data/meal_plans.json` — 4 weekly plans
- `data/climbing_elliot.json` — Elliot's V7 projecting block
- `data/climbing_kayla.json` — Kayla's V3 progression block
- `data/projects.json` — sample projects

## State

Everything user-side persists in `localStorage` under `linchpin.v1`:
- active user, week
- session log (climbing log)
- shopping list checks
- recipe ingredient & step ticks
- per-recipe serving overrides

Reset everything from the **More** tab.
