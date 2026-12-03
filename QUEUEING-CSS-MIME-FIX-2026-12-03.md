# Queueing CSS MIME Error Fix — 3 December 2026

## What changed

- Moved the Queueing-only rules from `queueing-premium-fonts.css` directly into a `<style>` block in the `<head>` of `queueing.html`.
- This removes the separate browser request that could receive a JSON 404/error response and trigger the stylesheet MIME-type warning.
- Preserved the CSS declarations byte-for-byte inside the inline style block (apart from the final newline).
- Kept `queueing-premium-fonts.css` and its server allowlist entry for compatibility; it is no longer requested by Queueing.
- Updated the server build marker to `ppm-queueing-premium-fonts-inline-20261203-v2`.

## Scope and preservation

Only `queueing.html` and the build-version string in `server.js` were changed, plus this report. No queue behavior, player data, match logic, court assignment, cloud sync, or other page styles were changed.

## Verification

The Queueing page no longer contains a `<link>` to `queueing-premium-fonts.css`; the same rules are present inline in the document head. Run `node --check server.js` and refresh Queueing after starting this build to verify the new version is active.
