# ARUN handoff — current pickup point

Status: READY FOR INTEGRATION (pitch-readiness source pass; not production release). Next owner: Claude Code or equivalent repo-capable reviewer. Do not interpret this as a scheduled or automatic invocation.

Updated 2 December 2026 by Claude Code (NaN's session). Work packages 1 and 2 below are done on two branches, apart from what "Not done" lists. Status: READY FOR REVIEW (not production release).

## Latest handoff — pitch readiness, 2 December
Base: cdf6aaa03909b8788b0c7c1026e284b3dad36e79 after #41. City calendar #42 merged at 09aa9b0; city not changed in this pass.
Read PITCH-READINESS.md first, alongside SIMPLICITY.md. New source: deferred home instrument imports, failure fallback, no eager hero preload, compact Observatory ledger summary, lab topic disclosure. Updated startup/evidence/catalogue tests, not run. Source consistency checked only. Previous green tests are evidence about earlier snapshots, not the current branch.
Next: Claude claim and fetch latest #39 head, inspect diff from cdf6aaa, run full clean build and tests, fix issues, complete city/Observatory simplicity and measure startup; follow release gates. No new visible features. Do not merge to main or publish without authorization and actual release acceptance.
## Previous result, 2 December
- Root: [#41](https://github.com/NaNoBotCo/arun/pull/41), branch `integrate/2570`, code tested at 9da652e (main 11a5f9d merged in). City: [#42](https://github.com/NaNoBotCo/arun/pull/42), branch `integrate/river-calendar`, 135930c, from `touch-draft` ba70b9a. NaN approved both merges on 2 December: #42 is in `touch-draft` at 09aa9b0, #41 in `arun-2570/continuity` (this branch). Nothing is merged to main and nothing is published.
- Root, on macOS, Node 24.7.0: `npm test` 326 pass; `npm run test:site` 93 pass, 0 fail. `npm run build` and `npm run test:browser` (15 pass) ran before the typed-date fix and before main's docs-only CLAUDE.md was merged in.
- City: `npm test` 252 pass, 1 skipped. `test/touch-river-date.mjs` (new): 25 of 25 on Phnom Penh, 23 of 23 on Kampong Cham (no live feed there). touch-reality 62, touch-range 26, touch-horizon 44, touch-horizon-city 6, touch-today 57, touch-check 28, touch-industrial 63, touch-next 65, all pass. touch-today needs a build with the Mapbox token. The other touch suites were not run.

Fixed:
1. The front page's instruments did not start in the test server: `site/discovery.mjs` was sent as a download type. It is `site/discovery.js` now, like the other published modules. Not checked on GitHub Pages.
2. The river trace was drawn across the headline at every size. No check covered it; section E does now.
3. "Explore more" had 1.11:1 contrast in light mode.
4. An unknown `#name` was no longer named on screen: its notice was inside the closed fold.
5. A receipt link put its row at the top edge of the screen. It now lands lower, outlined.
6. Typing a date digit by digit could not reach another year on the front page: the field reset after the first year digit. The city's field had a similar fault.

New root checks: a shared link to 29 February 2024 opens at its date, hour, offset and place; older anchors inside the fold open it; the menu by keyboard; the evidence download; refresh and Back on a receipt.

Not done: simplifying the city, Observatory and Laboratory defaults (item 3 below); native English, Khmer and Thai review; a real Android phone; slow network; Safari and Firefox; startup cost of the folded instruments; independent witness. `docs/` was not rebuilt.

Previous next action superseded by pitch-readiness gate above.

## Start here
- Draft PR #39: https://github.com/NaNoBotCo/arun/pull/39
- Root implementation branch: arun-2570/continuity, implementation head 81aa21ce865c19871c627446271dff9fc2dab43c (before this coordination document).
- City source branch: touch-draft, river calendar commit ba70b9a642d847d94905f75c00291ee47d1bd365. Integrate this specific change with the current city source; do not blindly merge the entire city branch into main.
- Read team/2570/SIMPLICITY.md first; it supersedes prior interface ambitions. Then PLAN.md, TEMPORAL-LEDGER.md, DEVICE-READINESS.md. Do not resurrect discarded UI or add new instruments.

## Next work package
1. Fetch all relevant refs, inspect current main and both branch heads, preserve uncommitted work, identify conflicts and existing newer implementation. Use an integration branch or worktree. Claim work by commenting on PR #39 with agent, base SHA and scope; avoid overlapping writers.
2. Run existing full build and tests; resolve regressions in simplified arrival, menu and collapsed advanced instruments, date picker and deep links, archived evidence download. Verify a historical shared URL opens its exact state and date. Test the river date picker on the city branch independently, including missing dates, invalid date and forecast limits. Fix keyboard navigation, stale feed, layout and localizations. Maintain native dates and the one-time-control principle.
3. Simplify city and lab defaults; no new visible features beyond the approved calendar. Native EN/KM/TH review and low-end Android checks remain human gates. If full suite fails, report failing commands and do not claim success.
4. Preserve all evidence categories; no fabricated live feeds, no operational device control, no deployment of a public camera control surface. Independent witness and prospective collection are infrastructure backlog, not added UI.
5. Hand back on PR with commit SHA, actual commands and results, regressions, screenshot links where available, and remaining blockers. No silent production publish or merge without existing authorization/release process. Never overwrite generated pages by hand.

## Current evidence and caveats
Temporal pure module tests and archive projection checks were reported in prior handoff; independently rerun them against repo files. Browser acceptance assertions exist but have not been run in this ChatGPT session. Full build, native Android and locale review outstanding. The old PR description is obsolete: ledger code, simplified home, date picker and device readiness document exist. The city calendar is a separate branch commit. No independent witness/continuous production collector or actual control plane is deployed.

## Shared coordination rules
At start: fetch, read latest handoff and PR comments; establish actual state, do not rely on remembered chat. Mark CLAIMED with agent and scope. At end: mark READY FOR REVIEW, READY FOR HANDOFF or BLOCKED with exact refs, verified checks and one next action. Do not use READY TO RELEASE without release gates. Update this handoff on the active branch and link the updated location in PR discussion; use PR thread as notification log. If work changes branches/PRs, update default-branch CLAUDE.md pointer via a docs-only change after coordination. Treat concurrent claims as a conflict to resolve, not permission to overwrite.
