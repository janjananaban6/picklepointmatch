# Queueing End Session Fix — 3 December 2026 (server-authoritative)

## Root cause found

The previous implementation made the End Session button wait for the entire Registered Player Cloud synchronization queue before it could mark the live queue as ended. That sync queue can remain pending when a cloud-record upload is slow, conflicts with another device, or needs retry. In those cases, the end handler stayed at “Saving session…” and never reached the queue reset/terminal-state write.

## Corrective change

1. Added authenticated `POST /api/end-session`. It ends the exact session ID against the latest server-side queue snapshot, rather than depending on whichever queue snapshot happened to be in the browser.
2. The endpoint serializes the end operation with the organizer's normal queue-state writes. It checks the session ID so a delayed click cannot end a newer session.
3. The server writes the terminal `sessionActive: false` + `sessionEndedAt` state, clears live queue arrays, saves the attendance roster before clearing, refreshes the public Live View state, and broadcasts the ended state to all connected devices.
4. The endpoint is idempotent: if another device has already ended the same session, it returns the confirmed terminal state instead of failing.
5. The browser still prepares and uploads the Registered Player Cloud archive, but waits only a short bounded time for that upload. A delayed archive upload no longer blocks the authoritative server-side session end; pending cloud sync remains locally queued for retry.
6. Updated Queueing cache-busters and `/api/health` build version to identify the new deployment.

## Preserved

- Existing End Session confirmation and attendee UI.
- Existing session archive format, match logs, Registered Player Cloud, and attendance structure.
- Queue, court, scoring, matching, Live View, registration, and dashboard styling/behavior.
- Existing organizer authentication and phone-access policy.

## Validation

- `node --check` passed for `server.js`, `script.js`, and `queueing-app-loader.js`.
- Confirmed the new API route is covered by same-origin mutation protection and organizer authentication.
- Ran an authenticated local HTTP integration test: seeded an active queue, called `POST /api/end-session`, and confirmed `/api/app-state` returned `sessionActive: false`, the original session ID, and an end timestamp.
- Confirmed attendance was persisted before queue arrays were cleared (2 test attendees).
- Confirmed same-session retries are idempotent, a different session ID receives HTTP 409, and a stale active write from the old session receives HTTP 409 without resurrecting the queue.
- The live hosted service and physical user devices are not accessible from this workspace, so production deployment and a real two-device smoke test remain necessary.
- ZIP integrity passed, and the package contains all required Queueing and server files.

## Deployment requirement

Deploy the complete updated project to the existing service, including both `server.js` and Queueing assets. After deployment, `/api/health` should report build `ppm-server-authoritative-end-session-20261203-v1`. A two-device live-host test is still required because this workspace cannot access the authenticated production server or connected user devices.
