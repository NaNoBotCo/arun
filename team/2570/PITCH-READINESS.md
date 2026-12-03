# ARUN — pitch-readiness gate (P0)
2 December 2026. Supersedes the plan to expand visible functionality. Audience: Zia and a Phnom Penh infrastructure partner using the app uncoached, primarily on Android. The app is the pitch; not a presentation about the app.

## Outcome
A visitor sees a useful, honestly dated fact immediately, can enter a recognisable city, explore time and find the source. A partner discovers why regional computation and durable evidence matter by exploring existing instruments, not reading a sales brochure. No new dashboard or primary control. No invented customers, forecasts, live cameras or guaranteed infrastructure benefits.

## Scope and acceptance
| Priority | Surface | Pass condition |
|---|---|---|
| P0 | Home | Default route: one fact, one city action, one evidence link, one disclosure. No portal module network request before disclosure or an explicit legacy/shared deep link. Open works; reopening does not import entry modules again. Failed module leaves city and evidence accessible. |
| P0 | Observatory | One real comparison plus archive trust label and source. Full technical summary/digest/export behind a disclosure. Exact receipt links still open the matching row. Never replace missing or corrected data silently. |
| P0 | Lab | First topic expanded, four others folded; all 21 exhibits remain accessible, with provenance labels and direct addresses. Back, language and keyboard tested. |
| P0 | City | Preserve working calendar. Remove competing overlays and duplicate actions. One canvas, one timeline (calendar contextual), one contextual sheet. Water/rain together. No new sensor UI. Separate real, predicted, simulated and unavailable information. No forced flythrough; honor reduced motion. |
| P0 | Partner | Existing regional workload comparison labelled synthetic; existing benchmarks labelled measured and scoped. Show value via city coverage, repeatable evidence, fault tolerance and future authorized sensor ingestion. Don't imply an operational deployment or customer demand. |

## Performance
Measure on a real low-end Android in Cambodia/Thailand-like conditions and on desktop. Cold cache, 1.5 Mbps downstream / 750 kbps upstream / 150 ms RTT (chosen lab proxy, not a measured local network), plus offline/reconnect. Record device, browser, viewport, exact commit, cache state and actual timings. Proposed acceptance: readable home and usable city link within 3 seconds at the proxy; zero advanced module requests on untouched home; no animation/timer-driven hidden computation on untouched home; first disclosure should respond immediately with truthful loading state. Measure LCP, bytes, long tasks, memory, responsiveness and time until first city interaction separately. Record actual measurements and exceptions, not estimates. Current change defers module imports; it does not eliminate the large inline advanced markup, live river request, or all image/font costs. Do not claim faster timings until measured. If startup still fails, move advanced markup into an on-demand fragment with fallback and preserve legacy links. Do not add a loader to the main city action.

## Human test — no coaching
Use [UNCOACHED-USABILITY.md](UNCOACHED-USABILITY.md) as the detailed session script and gate. Michael is proposed owner for observation and defect triage; Beer coordinates recruitment/native review. No automatic hint until an observed usability defect justifies it.
Five first-time users including a Khmer speaker (native Khmer and Thai copy review separately). Give them the app URL, not instructions about the controls. Ask only outcome questions: find the city; find a dated fact and its source; change the day; get back; explain what is real vs simulated and why a regional data center might matter. Target four of five find city in 10s and evidence in 30s without help. Record elapsed time, wrong taps, exact words, where they stop, and discomfort. No filming people without permission. Use device screenshots with no sensitive content. Stop adding UI until this gate passes.

## Release checklist
- Root npm ci, npm test, npm run build, npm run test:site, npm run test:browser; check current package scripts and run publisher to a staging output, never hand-edit docs. Repeat at final source SHA. Browser suites on Chromium, Firefox and WebKit where installed. Review new startup, failure, evidence, lab and date tests.
- City source touch-draft at or after 09aa9b0 (calendar fix merged): build and test independently; preserve all sibling outputs in root publisher. No blind city branch merge. Run all relevant city suites, both city variants plus Siem Reap smoke; verify native date input and Back on device.
- Native English/Khmer/Thai copy; portrait/landscape, keyboard, light/dark, slow/offline, permission denied, reduced motion, no sideways scroll. Confirm no stale source or unsupported live claims.
- Verify share preview image; removed home hero preload must not affect card generation. Verify #home legacy explicit deep link, p/world state and exact receipt. Rebuild generated docs only in approved publishing workflow; verify actual public URL and retain rollback commit.
- No independent timestamp claim or operational device control. No production publication until owner authorization and gates recorded. Report blockers rather than invent passes.

## Ownership
ChatGPT: root source and acceptance plan. Claude Code: clean build, review changes, fix defects, complete city simplification in isolated branch; report actual commands/results. Wai Tun: touch interactions and low-end Android. Beer: uncoached tests and native review coordination (not presumed Khmer fluency). Marcus: benchmark claims and evidence validation. Michael: integration and release decision support. Assignments proposed, not accepted commitments.

## Implementation checkpoint
On arun-2570/continuity, root modules now load on disclosure or legacy/shared link; loading and failure states, inert controls during load, and direct city/evidence fallback. Removed home hero preload; lazy image. Observatory technical archive summary folded. Lab first topic expanded and four folded. Added/updated browser acceptance cases. Source consistency checked by connector; full build/browser tests not executed in ChatGPT. Previous green results were for the earlier Claude integration snapshot, not this source. City source unchanged in this pass. Actual Android, cross-browser, native copy, startup measurement, remaining Observatory and city simplification, and publication outstanding.
