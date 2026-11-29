# Menu Action Filter and Player Edit Fix

Date: 2026-11-28

## Changes

- Normalized Menu Action Filter values so saved booleans and compatible legacy string values are read consistently.
- Kept the checkbox chip's checked appearance synchronized after taps, including on browsers that do not support the CSS `:has()` selector.
- Updated Save Settings to write the preferences and then read them back from `/api/organizer-settings` before reporting success. If the running server does not retain the selection, the dialog remains open and shows an actionable error.
- Updated the Player Menu Edit click handler to refresh Registered Player data once when the selected player reference is stale, then open the editor if the player still exists.
- Updated frontend cache keys and the server build identifier so a deployment can be distinguished from an older build.

## Verification

- `node --check dashboard.js` passed.
- `node --check server.js` passed.
- Local API test confirmed `playersEdit: true` after PATCH and GET read-back.
- Local persistence test confirmed `playersEdit: true` remained saved after restarting the server and signing in again.
- This is a local source/API test. The live Render service has not been deployed or tested from this workspace.
