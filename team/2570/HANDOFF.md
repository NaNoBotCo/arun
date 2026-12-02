# ARUN handoff — current pickup point

Status: READY FOR INTEGRATION (not production release). Next owner: Claude Code or an equivalent repo-capable coding agent. Do not interpret this as a scheduled or automatic invocation.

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
