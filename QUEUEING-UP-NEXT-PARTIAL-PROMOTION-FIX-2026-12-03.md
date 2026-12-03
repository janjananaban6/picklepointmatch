# Queueing Up Next Partial Promotion Fix — 2026-12-03

## Change

- When a playing court finishes, the next Up Next / Waiting Court group with at least two assigned players can now be promoted into the newly available regular Ready Court.
- This supports incomplete Doubles groups (2/4 or 3/4) as well as complete groups. Singles groups still require two players.
- Player positions are preserved during promotion, including empty slots, so players are not shifted to different teams.
- The promoted court remains Ready and is not started automatically. The existing Ready Court UI disables START MATCHMAKING until the required player count is present, and `startMatch()` independently enforces the same check.
- Waiting groups with fewer than two players remain in Up Next.
- Updated the Queueing loader and app script cache-busting versions so connected devices fetch the updated bundle after refresh. The existing shared app-state sync continues to distribute the promoted court state to connected devices.

## Validation

- `node --check script.js`
- `node --check queueing-app-loader.js`
- Isolated promotion tests passed for Doubles 3/4, sparse slot preservation, a one-player group remaining in Up Next, and Singles 2/2.
- Start-gate tests passed: incomplete Doubles cannot start; a full court can start.

## Scope

Only Queueing promotion logic and its script cache-busting references were changed. Other queueing behavior and styling were left unchanged. The existing phone-only Queueing access restriction was not changed; the updated shared Queueing logic applies to devices where the Queueing page is currently enabled (desktop and tablet).
