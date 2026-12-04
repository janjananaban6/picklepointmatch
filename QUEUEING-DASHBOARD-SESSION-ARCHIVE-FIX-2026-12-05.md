# Queueing / Dashboard Session Archive Fix — 2026-12-05

## Problem

Ending a live queue previously depended on the browser finishing a separate Registered Player Cloud sync. The server could successfully clear the live Queueing state even when the separate session archive upload was delayed, conflicted, or failed. The Dashboard reads completed sessions from the shared cloud session archive, so those sessions could be missing from the Dashboard.

## Changes

- The server now creates or updates the completed session record from its latest authoritative Queueing state as part of `POST /api/end-session`.
- The server saves the session metadata, match logs, and a cumulative attendance snapshot before clearing the live queue.
- Match logs are tagged with the session and organizer IDs and merged by match ID to avoid duplicate entries.
- If the server cannot persist the completed session archive, it returns an error and leaves the live queue available for retry instead of silently ending without a saved archive.
- The terminal Queueing state retains a compact `completedSessionArchive` summary. The Dashboard API uses this metadata and saved attendance to repair ended sessions from older builds when the archive row is missing.
- Recovery also repairs partial archive rows that already exist but are missing their end timestamp or other metadata. It merges attendee snapshots and any match logs still present in the ended app-state without duplicating existing records.
- Queueing no longer waits for the browser's separate cloud-record sync queue before calling the server End Session endpoint. The existing local archive step remains in place for player profile and statistics updates.
- Queueing script URLs and the server build identifier were updated to avoid stale cached code.

## Verification

- `node --check server.js`
- `node --check script.js`
- `node --check queueing-app-loader.js`
- Integration test: End Session produced a Dashboard session row, match log, and attendance roster; the server returned a terminal state.
- Recovery test: a previously ended session without a cloud archive row was recreated by the Dashboard API from the retained terminal metadata and attendance snapshot.
- Uploaded-project-data recovery test: the December 4, 2026 ended session already had a partial Completed archive row but no `endedAt`. On the first Dashboard API request, recovery filled the saved end time from the ended app-state, retained its session name and attendee snapshot, and returned one completed session row. A second request confirmed the operation is idempotent (no duplicate rows). This supplied backup contains one attendee and zero match logs for that session, so no individual match scores can be reconstructed from the supplied files.

The changes are included in the project source ZIP. Deploy the updated project and restart the server for the fix to take effect on the hosted application.
