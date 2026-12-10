# Pickle Point Match

This repository is packaged for GitHub + Render with browser assets placed directly in the repository root. Keep the project files at the same level as `render.yaml`, `package.json`, and `server.js`.

## File layout

- Root-level `*.js` — browser JavaScript and the two Node maintenance/import utilities
- Root-level `*.css` — browser stylesheets
- Root-level `registration-avatar-*.png` — registration/player avatar images
- Root-level HTML and PNG files — application pages and shared images
- `data/` — local runtime/backup data; private records are intentionally not included in this deployment package and are ignored by Git
- `docs/` — project documentation

The application uses root-relative asset URLs such as `/style.css`, `/login.js`, and `/registration-avatar-01.png`. The server also redirects old `/css/`, `/js/`, and `/avatarProfile/` URLs to the flattened root-level assets for compatibility.

## Deploy on Render

1. Extract this ZIP and upload the **contents** of the extracted archive directly to the GitHub repository root. Do not upload an extra enclosing project folder.
2. In Render, use the existing service and its existing PostgreSQL database. Do not create a replacement database or change its `DATABASE_URL`, `SESSION_SECRET`, or organizer credentials.
3. Keep the Render Root Directory empty (or `.`), so Render sees `render.yaml`, `package.json`, and `server.js` at the root.
4. The Blueprint uses `npm ci --omit=dev` for build and `npm start` to start the service. Node.js 24 is specified by `.node-version` and `package.json`.

The `data/` folder in this deployment package contains only `.gitkeep`. Keep any local JSON/CSV backup files private and do not upload them to a public GitHub repository. Existing live records should remain in the existing Render PostgreSQL database.
