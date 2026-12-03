# Queueing Podium Nickname Uniformity — 3 December 2026

## Root cause found and corrected

- `queueing.html` linked `queueing-premium-fonts.css`, but the server's `allowedFiles` set omitted that filename. The static-file route therefore returned 404 for the stylesheet, so the earlier nickname override never reached Queueing devices.
- Multiple responsive rules used `.podium-player span`, which matched both the category/status badges and the nickname span nested inside the player-name `<b>`. These rules are now scoped to `.podium-player > span`, so only the direct-child badges receive badge styling.

## Change

- Add `queueing-premium-fonts.css` to the server static-file allowlist.
- Scope all podium badge rules in `style.css` and `queueing-premium-fonts.css` to direct child spans.
- Keep the podium nickname override muted gray and semibold, with no badge background, border, padding, or rounded corners.
- Bump both Queueing stylesheet cache keys so devices request the corrected assets.

## Preserved

- Team 1 / Team 2 win confirmation behavior.
- Podium category chips and playing badges.
- Ranking calculations, player data, responsive layout, and all other Queueing functionality.
