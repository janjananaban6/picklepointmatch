# Queueing End Session Animation Update — 2026-12-03

- The confirmation button now switches immediately to `SAVING SESSION.`.
- Its trailing dots cycle through one, two, and three dots while the archive/server save is in progress.
- The End Session dialog begins its transition before the attendee roster is rendered, avoiding a pause on large sessions.
- The browser is given a paint frame before synchronous archive preparation so the saving state appears without waiting for that work to finish.
- The save animation is stopped on success and restored to the original `End Session` state if saving fails, keeping retry behavior intact.
- Added a small press transition to the topbar End button and a short fade for the saving label. Existing colors, layout, server end-session behavior, and other Queueing features remain unchanged.
- Bumped Queueing asset versions to prevent devices from reusing cached old scripts/styles.
