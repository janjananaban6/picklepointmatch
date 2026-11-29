# Player Rename History Synchronization — v2

Date: 2026-11-28

## Changes

- Registered Player remains the canonical source for a player's current name.
- Historical attendance resolves through registered cloud ID, DUPR ID, and saved name aliases.
- Historical match participants now also resolve their queue-local player IDs through the attendance roster of the same session. This handles older match rows where the saved team name is `UNSPECIFIED` and the match snapshot does not contain a registered cloud ID.
- Match Records, recent match rows, attendance views, session rankings, and Player Rankings use the current registered name whenever a stable identity link is available.
- Unresolved blank/placeholder names are not inserted as historical-only leaderboard players.
- Match scores, winner/loser side, match IDs, dates, durations, session IDs, and attendance counts are preserved.
- Dashboard asset cache key and backend build identifier have been advanced to v2 so the updated files can be recognized after deployment.

## Verification

- `node --check dashboard.js` passed.
- `node --check server.js` passed.
- Targeted regression fixtures passed for: (1) historical old-name alias lookup, (2) `UNSPECIFIED` match snapshot resolved through the session's queue-player ID and registered cloud ID, and (3) DUPR ID fallback when no cloud ID is present.
- The test is local source verification. The live Render service has not been deployed or tested from this workspace.
