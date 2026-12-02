# Pickle Point Match — Dashboard source audit and cleanup

**Date:** 2 December 2026  
**Scope:** Dashboard page only (`dashboard.html`, `dashboard.css`, `dashboard.js`), plus this audit report.

## Audit findings

- `dashboard.html` referenced one dashboard stylesheet and one deferred dashboard script. There were no duplicate active asset imports.
- No duplicate top-level JavaScript declarations or obvious unreferenced top-level variables/functions were found in `dashboard.js` during static inspection.
- The repeated document-level click/change handlers are delegated to different `data-*` attributes, element IDs, or form fields. They handle distinct controls created dynamically by dashboard navigation and modals, so they were retained rather than combined into one large handler.
- The dashboard's refresh protections were retained: stale requests are aborted/ignored, unchanged data signatures do not force DOM replacement, active interactions and open modals defer rendering, dashboard updates patch existing nodes, and scroll positions are preserved.
- `dashboard.css` still contains layered rules for desktop, tablet/iPad, mobile and specific table states. Repeated selectors with different values or different layout roles were retained because they are active cascade overrides, not exact duplicates.

## Changes made

1. Removed **5 exact duplicate CSS declarations**. Matching was limited to the same selector, enclosing at-rule/media context, property, value and `!important` priority. The last declaration was preserved to retain the effective cascade. A second pass found **0 exact duplicate declarations** remaining under those criteria.
2. Merged the three identical local zero-padding helpers into one `pad2()` helper. This keeps date/time and match-duration formatting behavior unchanged while removing repeated helper definitions.
3. Moved the dashboard-only mobile navigation motion rules from the inline `<style>` block in `dashboard.html` into `dashboard.css`. The selectors, breakpoints, transitions and reduced-motion overrides were retained; the inline style block was removed.
4. Updated the dashboard CSS and JavaScript cache-busting query strings so browsers request the cleaned files.
5. Added this report. No application data, player records, match history, sessions, server routes, non-dashboard page files or other page styles/scripts were edited.

## Validation

- `node --check dashboard.js` passed.
- `dashboard.css` parsed successfully with PostCSS; the exact-duplicate declaration scan returned **0**.
- `dashboard.html` parsed successfully; it contains one local dashboard stylesheet reference, one deferred dashboard script reference, and no inline style block. Both local asset files exist.
- Static AST review found no duplicate top-level declarations and no obvious unused top-level bindings in `dashboard.js`.
- ZIP integrity and unchanged-file comparisons were checked for the resulting package.

## Testing limits

- A browser-rendered smoke test was attempted with Chromium, but the available browser environment blocked both local HTTP and local-file navigation. Therefore this package is **not** claimed to have passed a visual/device test.
- The hosted Render service, production database, real organizer account, physical phones and iPad Safari were not tested. Source-level validation is not a substitute for those checks.
- The project specifies Node.js 24–26. The available syntax-check runtime was Node.js 22; `node --check` passed, but the full application was not started under its declared runtime in this audit.

Keep the original uploaded ZIP as a rollback backup. Deploy only to the existing service after backing up and confirming the existing PostgreSQL database and environment variables; do not replace the hosted database with the local `data/` snapshot in this archive.
