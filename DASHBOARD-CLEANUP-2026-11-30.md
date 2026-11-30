# Pickle Point Match — Dashboard cleanup

**Date:** 30 November 2026  
**Scope:** Dashboard page only (`dashboard.html`, `dashboard.css`, `dashboard.js`).

## Changes made

- Removed 102 exact duplicate CSS declarations from `dashboard.css`. A declaration was removed only when its selector, enclosing at-rule/media context, property, value, and `!important` priority matched exactly. The last occurrence was retained to preserve the existing cascade.
- Removed one empty CSS rule (`.dupr-export-modal .modal-body { }`).
- Removed three unreferenced dashboard backup copies: `dashboard - Copy.html`, `dashboard - Copy.css`, and `dashboard - Copy.js`. They are not referenced by the active dashboard or server static-file allowlist.
- Updated the dashboard CSS cache-busting query string so browsers request the cleaned stylesheet.
- Kept `dashboard.js` and all non-dashboard application files unchanged.
- Left responsive overrides with different values in place. In particular, later tablet/iPad rules intentionally override earlier values; flattening or deleting those rules without browser regression testing could change the layout.

## Validation

- `dashboard.js` passes `node --check`.
- `dashboard.css` parses successfully with PostCSS.
- No exact duplicate declaration remains under the same selector and enclosing at-rule context.
- The active dashboard still references one stylesheet and one deferred JavaScript file; both files exist.
- No reference to the removed `dashboard - Copy` files was found in the project outside those files.

## Testing limits

No live Render deployment was performed. Hands-on visual testing in desktop Chrome, iPad Safari, and mobile browsers was not available in this source-level cleanup. The original uploaded ZIP should be kept as a backup until the updated package is tested on the hosted site.
