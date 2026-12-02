# Queueing Nickname & Typography Stabilization — 2 December 2026

## Scope

Follow-up to the Queueing-only code cleanup. Changes are limited to `queueing.html`, `script.js`, `queueing-app-loader.js`, `style.css` (removal of one Queueing-only rule), and the new `queueing-premium-fonts.css`.

## Fixes

1. **Nickname rendering:** Added one shared name-parts helper for plain-text and HTML rendering. It normalizes Unicode and whitespace and suppresses a nickname that duplicates the full name (case-insensitively), preventing output such as `Alex (Alex)`. Search highlighting remains escaped.
2. **Light-gray nickname styling:** Moved the Queueing-only nickname color/weight rules into the Queueing typography stylesheet. Nicknames retain the existing muted gray (`#9ca3af`) and use Dashboard-aligned semibold weight `650`; nested search marks inherit the nickname color and weight.
3. **Late font application:** Moved the ordered premium font-weight rules from a `<style>` block at the bottom of the page body into `queueing-premium-fonts.css`, loaded in `<head>`. This applies the same typography before the Queueing UI paints and avoids the late font recalculation caused by the body-end style block.
4. **Duplicate nickname rules:** Removed the old `600` nickname-weight declarations and retained one Queueing-only `650` rule plus one inherited search-highlight rule. The dedicated premium stylesheet now has **376 font-weight declarations** and **zero duplicate exact selectors within the same media/support context**. Existing base stylesheet weights remain where needed; these are intentional page-specific overrides, not duplicate declarations in the new typography source.
5. **Cache refresh:** Updated the Queueing stylesheet and dynamically loaded Queueing script version strings so browsers request the corrected assets.

## Preserved

- No change to matching, scoring, court assignment, queue actions, cloud synchronization, or stored player data.
- No change to font family, font sizes, line heights, spacing, borders, or layout. The nickname keeps its existing light-gray color.
- No changes to Dashboard, Registration, Session, or Live View behavior.
- Existing responsive CSS and current device-access rules remain intact.

## Validation

- `queueing.html` parsed; **213 IDs** checked with **zero duplicates**; the typography stylesheet is in `<head>` and the old body-end font block is removed.
- All 5 Queueing JavaScript assets and 6 inline JavaScript blocks passed syntax checks.
- All 5 linked CSS stylesheets parsed with PostCSS.
- The premium typography stylesheet has **376 font-weight declarations**, with **zero duplicate exact selectors in the same context**.
- Name helper cases passed for ordinary nicknames, case-only duplicates, whitespace duplicates, Unicode-normalized duplicates, missing full names, HTML escaping, and search highlighting.
- ZIP archive integrity checked after packaging.

## Testing limits

An attempted headless Chromium style check did not complete in this runtime, so no browser-rendering result is claimed. No authenticated production session or physical desktop/tablet/phone device was available for a full end-to-end interaction test. Static checks passed; visual regression testing on the deployment environment is still recommended.
