# ARUN handoff

Audit baseline December 2, 2026, main `f3d98d3`. [GitHub Pages](https://nanobotco.github.io/arun/) returned HTTP 200 and the Pages API reports a built site from main's `docs/`. The live root matched the tracked index byte for byte. Other deployed routes were outside this byte comparison.

## Implementation and prior work

ARUN publishes an English, Khmer and Thai city front door, Observatory, offline Laboratory, Infrastructure and Evidence. Phnom Penh storm and resilience builds are separate sibling artifacts. The December 2 portal work added solar geometry, paired Monte Carlo, sensor and history instruments, shareable experiment inputs, a seeded forkable worlds engine, a 651-world choice atlas, and a shared-compute comparison. Models and actual observations have separate evidence labels. The [portal handoff](team/flagship/OBSERVATORY-PORTAL-HANDOFF-2026-12-02.md) describes earlier validation and missing production evidence.

Commit credits verify Claude involvement in city publishing, region evidence, site language and navigation changes, the same-demand scale comparison and its developer harness. The latest planetary portal/world engine commits establish delivered scope. They do not establish ChatGPT or Claude authorship. No private chat/session logs were inspected.

Open PRs were [#30](https://github.com/NaNoBotCo/arun/pull/30) for the planetary portal and draft [#7](https://github.com/NaNoBotCo/arun/pull/7), [#4](https://github.com/NaNoBotCo/arun/pull/4), [#3](https://github.com/NaNoBotCo/arun/pull/3), and [#2](https://github.com/NaNoBotCo/arun/pull/2) for city experiments and the strategy workbench. No open issues were listed. Compare #30 to current main before deciding which changes remain, since main already contains portal work. GitHub reported merge conflicts for #30, #7 and #3, a clean merge state for #4, and an unknown state for #2. Outstanding work also lives in [TEAM-HANDOFF.md](TEAM-HANDOFF.md).

## City pages: the source is on touch-draft

Added 2 December from the Mac side. `/arun/city/`, `/arun/city/kampong-cham/` and `/arun/city/siem-reap/` are built from branch `touch-draft` (`6a0296d`). `main` has the built output in `docs/city` and no `phnom-penh/src/touch`. [#7](https://github.com/NaNoBotCo/arun/pull/7) is the draft PR for that branch; deleting the branch would remove the live pages' source from GitHub. City work has been merged in pairs, first into `touch-draft`, then the rebuilt pages into `main` (#31 and #32, #33 and #34, #35 and #36).

To publish: pull `touch-draft` and `main` first, since a build from an older branch takes newer work off the live page. From `phnom-penh/` on `touch-draft`, Phnom Penh is `node tools/site-touch.mjs <docs> city`. Another city is `ARUN_NO_MAPBOX=1 node tools/build-touch.mjs --city <id> --out dist/arun-<id>.live.html`, then `node tools/site-touch.mjs <docs> city/<id> --city <id>`. A new city also needs a sibling route in `site/routes.mjs` and `tools/make-region.mjs`. Then on `main`: extract-city, extract-profile, `npm run site`, tests, PR.

Phnom Penh's live build uses a public Mapbox token supplied outside Git. `tools/make-region.mjs` reads `phnom-penh/cities/_cache/region-rivers.json`, which Git ignores; a copy is in the owner's private storage.

## Verification and next work

- Cloud Node 24 with locked dependencies passed 303 root kernel tests, the root build, and 91 Phnom Penh kernel tests. The public Phnom Penh artifact built.
- The site browser run passed 74 of 76 checks. The expected portal control was outside the tested Tab sequence, and the river story link reached the city with the expected hash but did not open the river card. Triage both before expanding the portal.
- The Laboratory browser suite's required `file://` navigation was blocked by the managed Chromium policy. Run the prescribed offline test in a browser environment that permits local file navigation.
- The Phnom Penh main browser runner now uses shared cross-platform Chromium discovery. On Linux it rendered the external artifact across four viewport sizes with WebGL. 32 of 35 checks passed. The camera message, greater-than-30-fps, and opening-within-17-seconds checks failed in that run. Validate camera behavior and performance on real hardware. Other specialist runners still contain Mac-specific browser paths.
- Prioritize keyboard and mobile acceptance, a production route check, real and fallback Worker checks, native Thai and Khmer review, and Safari/Firefox coverage. Keep the existing team list for the later science and accessibility tasks.

## Cloud setup and private inputs

Use the steps in [AGENTS.md](AGENTS.md). Cloud requires Node, npm, lockfile dependencies and a compatible Chromium. For a sandbox with an unwritable default npm cache, set `npm_config_cache` to a writable directory. GitHub repository access and Pages publishing permission are needed to release. Public builds and tests require no paid API or production credentials. External public data and source licenses are documented in the site; live upstream reachability is separate from fixture tests.

MacBook source is unnecessary for public development. A Mac or Apple test service is useful for native Safari/VoiceOver acceptance. The private Phnom Penh edition requires the owner-controlled `phnom-penh/private/evidence.js` absent from Git. Recover it only if that edition is in scope, then keep it in approved private storage. Use the external edition for cloud development and public publication.
