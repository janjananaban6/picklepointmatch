# Pickle Point Match — Dashboard performance review

**Date:** 30 November 2026  
**Scope:** Dashboard experience across desktop, tablet/iPad, and mobile viewports; `dashboard.html`, `dashboard.js`, and the dashboard API response in `server.js`.

## Performance findings and changes

- **Large dashboard response:** The bundled historical cloud-record sample contains about 1,016,243 bytes of JSON records. A GZIP level-1 test reduced that sample to 129,229 bytes (about 87.3% smaller). The authenticated `/api/organizer-dashboard` response now uses GZIP when the browser advertises support and the JSON body is at least 1 KB. Non-GZIP clients and small responses continue to receive ordinary JSON.
- **Historical-record processing:** The server now groups filtered match logs by session once per dashboard request and builds a first-match session lookup map. This avoids repeatedly scanning all match logs and archived sessions for every session. The original log order and `Array.find` first-match behavior are preserved.
- **Global search:** Rendering is debounced by 140 ms while the organizer types. Clearing the search remains immediate, and pending searches are cancelled when navigating to another page. Search matching and displayed results are unchanged.
- **Background work:** Dashboard-only court clocks and map-marker status updates are skipped while the tab is hidden or the organizer is on another dashboard section. Clock values are refreshed immediately when the tab becomes visible again.
- **Browser cache:** The dashboard JavaScript asset version and server build identifier were updated so deployed devices can identify and fetch the new code.

## Validation performed

- `node --check` passed for `dashboard.js`, `server.js`, and the main application scripts checked.
- PostCSS parsed `dashboard.css` successfully.
- `dashboard.html` parsed successfully and references the expected dashboard CSS/JS assets.
- GZIP helper tests passed for compressed round-trip, clients that decline GZIP, and small-payload fallback.
- The per-session log grouping and first-match session lookup were compared against the previous algorithm using the 833-log / 12-session sample bundled with the project; results matched.
- A local Chromium smoke test with mock API data loaded the dashboard at 1440×900, 1024×768, 768×1024, 390×844, and 320×740. The dashboard rendered at each viewport, the document body width matched the viewport, mobile navigation visibility followed the responsive breakpoint, the search control remained usable, and no page-level JavaScript errors were reported.

## Testing limits

- The mock-data Chromium test is a responsive viewport smoke test, not a test on physical phones or iPads.
- No live Render deployment, production network timing, production database timing, or real organizer-account test was performed.
- The external MapLibre CDN and live map tiles were not validated as part of this performance pass. A slow external map/tile service or weak connection can still make the map appear later even while the rest of the dashboard is usable.
- No UI layout, wording, player/session/match records, or organizer workflows were intentionally changed.

Keep the previous cleanup ZIP as a rollback backup until this package has been deployed and checked on the live Render service.
