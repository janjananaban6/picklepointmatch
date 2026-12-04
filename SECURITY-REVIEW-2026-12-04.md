# Pickle Point Match — Security Review Follow-up

Date: 2026-12-04  
Build: `ppm-two-live-sessions-security-hardening-20261204-v3`

## Changes in this package

1. **DUPR player-detail lookup:** Added a strict same-origin browser-request check to `GET /api/registration-player-details`. The route accepts same-origin Fetch Metadata, a matching `Origin`, or a matching `Referer` fallback for browsers that do not send Fetch Metadata. Cross-origin, cross-site, and requests without browser-origin evidence are rejected with HTTP 403. Existing active-DUPR-session validation, single-selected-player response, IP rate limiting, and `Cache-Control: no-store` are retained.
2. **Runtime data excluded:** The deployment archive contains only `data/.gitkeep`; populated JSON/CSV runtime records are omitted. This prevents organizer account records, player profiles, match history, and session/attendance data from being bundled into a source deployment ZIP. The original uploaded ZIP is not modified and remains the private source backup.
3. **Dependency install:** Render now uses `npm ci --omit=dev`, based on the checked-in lockfile. `node_modules/` is omitted from the deployment ZIP.
4. **Build verification:** Updated `APP_BUILD_VERSION` and the README health-check instructions to the same build identifier.
5. **Deployment notes:** Clarified that the sanitized ZIP must only be deployed after confirming the existing PostgreSQL database already contains the required records, or after importing the private backup with the supplied non-destructive migration script.

## Preserved

- No HTML, CSS, image, or frontend layout files were changed.
- Queueing, two-session limits, Dashboard, Live View, Registration forms, and existing player/session data structures were not redesigned.
- No runtime data was deleted from the original uploaded ZIP or from the separate working copy used for testing.
- No archived attendance buckets were deleted or modified.

## Verification performed

- All standalone project JavaScript files passed `node --check`.
- Local server `/api/health` returned the new build identifier and `storage: json-file` in the isolated test environment.
- Public registration directory response did not contain `duprId` or `selfRating` fields.
- The DUPR detail endpoint returned HTTP 200 for same-origin Fetch Metadata, matching Origin, and matching Referer requests.
- The DUPR detail endpoint returned HTTP 403 for cross-site Fetch Metadata, cross-origin Origin, and requests with no browser-origin evidence.
- The successful detail response contained only `cloudId`, `duprId`, and `selfRating` for the one requested selected player.

## Important limits and owner action

- The DUPR detail lookup remains intentionally available to a visitor using the active public registration page during an active DUPR session, because that is how returning-player check-in prefills saved DUPR details. The same-origin check reduces cross-site browser access but **does not verify the visitor's real-world identity**. If DUPR details must be private even from other visitors of the public QR page, the workflow must be changed to manual DUPR ID entry or an authenticated organizer-assisted flow.
- Three attendance buckets in the supplied private data did not match a currently archived or active session ID during the audit. They were deliberately preserved; inspect them in the organizer dashboard before considering any cleanup.
- The package declares Node.js `>=24 <27` and includes `.node-version` 24. The audit container ran Node.js 22.16.0, so local runtime smoke tests were done on Node 22 only; the Render deployment should run Node 24. A full online npm advisory scan was not completed in this environment.
- The included Render Blueprint still uses Free plans to avoid changing billing without owner approval. The existing checklist describes the database retention/backup limitations. Confirm production PostgreSQL backups and plan before using it for long-term club/player records.

## Deployment safety

Do not deploy this source-only ZIP to an empty database. First check the current service `/api/health` reports `storage: postgresql`, and confirm its records are present. If migration is needed, use the original private ZIP as the source for `DATA_DIR` and follow `DEPLOYMENT-SECURITY-CHECKLIST.md`. Keep the original ZIP and any exported data backup private.
