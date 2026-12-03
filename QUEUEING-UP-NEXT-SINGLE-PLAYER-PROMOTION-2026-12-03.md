# Queueing Up Next Single-Player Promotion — 2026-12-03

## Follow-up change

- The next Up Next / Waiting Court group is now eligible for promotion as soon as it has **at least one assigned player**.
- This covers Doubles counts from 1/4 through 4/4 and Singles counts from 1/2 through 2/2.
- When a playing court finishes, the group moves from Up Next into the newly available regular Ready Court. It does **not** automatically start a match.
- The existing Ready Court UI and `startMatch()` still prevent matchmaking from starting until all required player slots are filled.
- Original slot positions are preserved, remaining Up Next courts keep their order, and the existing shared-state sync distributes the promotion to connected Queueing devices.

## Cache update

- Bumped the Queueing loader and app script cache-busting key to `queue-up-next-single-player-promotion-20261203-v2` so browsers fetch the updated logic after refresh.

## Validation

- `node --check script.js`
- `node --check queueing-app-loader.js`
- Promotion eligibility checks: 1/4, 2/4, 3/4, and 4/4 are all eligible; 0/4 is not.
- Start-gate checks: 1/4, 2/4, and 3/4 cannot start; 4/4 can pass the player-count guard.

## Scope

Only the Up Next promotion threshold, its cache-busting references, and this change note were updated. Other functionality and styling remain unchanged.
