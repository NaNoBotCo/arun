# ARUN · Observatory of Possible Worlds
## Implementation handoff — 2026-12-02

**Release:** e84c6ebf7825b8dcebdff8e56f70aec5e4290ad5
**Previous production source:** a536d86a83f1835eee164a81994a414f4b34394f
**Public route:** https://nanobotco.github.io/arun/#home
**Development branch:** arun-observatory-portal

### What is implemented

- The root front door is now a planetary observatory with the original two straplines. The geographic outline is pre-rendered from Natural Earth (not claimed as live), followed by the existing E01 globe and computed solar lighting. Tap, rotate, scrub time ±24 hours, use keyboard controls, and restore the present. No automatic camera movement. A regional beacon reveals three existing city models.
- A real 64-path preview opens the 1,000-path paired E03 investment ensemble. Touch a path and year to reconstruct its seeded storms and avoided loss; change efficacy to recompute. The standalone hazard/damage/financial assumptions are fictional. The default capex is USD 1.8m, deliberately chosen to illustrate mixed outcomes; this is not investment advice.
- E04 optimal interpolation displays estimated rain and posterior uncertainty. Add/remove gauges and change assumed noise. Held-out error is calculated using the existing synthetic kernel; no actual sensor deployment is claimed.
- E12 phyllotaxis renders 1,600 calculated points. Angle and petal modulation are controllable.
- E11 classical logistic dynamics: bifurcation diagram, selectable growth parameter, orbit and Lyapunov exponent. Not a physical time crystal or retrocausal experiment.
- Hindsight: the DHRW Chaktomuk archive embedded from site/data/city.json (2026-10-01 through 2026-11-30 in this build). Select an eligible past bulletin, view observations and then-issued forecast, reveal subsequent observed values, and calculate the mean absolute miss over available matched days. Missing observations remain missing. The archive is not a live feed.
- Discovery URLs encode a versioned, validated input state and a selected instant. JSON export includes result, inputs, seed, method, evidence qualification and URL. Historical replay identifies the bulletin by date; archive updates can make a previously shared bulletin unavailable. Dynamic Open Graph imagery and permanent versioned archival replay are not implemented.
- The atlas links to Phnom Penh, Kampong Cham (reported 22 min build), and Siem Reap (reported 54 min automated build). Build times are registry assertions, not independently measured here.
- Original city applications, their separate builds, Observatory, Laboratory, Infrastructure and Evidence routes remain in place. Old root city material is still accessible further down the page. No new mandatory accounts, paid APIs, or third-party dependencies.

### Where to work

| Path | Purpose |
|---|---|
| site/portal.mjs | Markup, styles, geographic first-paint SVG and exact module copy manifest |
| site/portal.client.js | Portal orchestration, interactions, localization, discovery state, chart rendering |
| site/portal.worker.js | Same-origin Monte Carlo worker; main-thread fallback |
| site/pages.mjs | Front-door generation, restricted root CSP, embedded history archive |
| site/legacy.mjs | Existing hash routing plus the two new anchors |
| site/routes.mjs | Root metadata |
| tools/site.mjs | Publisher; copies exact module sources into docs/portal/ |
| docs/index.html, docs/portal/ | Generated deployable files; do not hand edit as a permanent workflow |
| test/site/run.mjs | Updated first-viewport tests and new interaction regression assertions |

### Verification completed

- Syntax checks on the new modules via V8 after stripping ES module wrappers.
- Five pure-kernel smoke checks: solar geometry, paired Monte Carlo/path reproduction, E04 held-out scoring, E12 point generation, E11 logistic orbit.
- Mocked DOM/canvas execution using the real kernels (not a physical/browser rendering test): current solar readout; +12-hour change; 1,000-path default positive net benefit 59.1%; zero efficacy 0.0%; sensor held-out error 7.64 mm at default and updated after adding a gauge; golden angle 137.508° to 120.000°; serialized discovery preserves angle; classical temporal experiment; archived 2026-11-29 reading 3.60 m, revealed 2.0 cm miss over the available matched day.
- Generated markup and client copies match their source; portal IDs are unique; archived readings and archive record hash match site/data/city.json.
- Root main ref was fast-forwarded with an expected-head check. No city sibling files changed in the implementation commits.
- Full npm build/kernel/browser suite **not run** in the implementation environment; no live rendered screenshot, real Web Worker execution, physical device test, independent language review, accessibility audit, performance measurement, Pages deployment confirmation or cross-app state-transfer verification. Do not claim these were passed.

### Immediate team work (before expanding scope)

**Wai Tun — P0 usability / interaction quality**

1. Run the official preview and tests: npm ci; npm test; npm run test:browser; npm run test:site. Use the repo's configured Playwright/Chromium installation and test setup. Check the generated root against production, not just source.
2. Record screen videos for 360×640, 390×844, 640×360 landscape and desktop 1366×768. Use actual Android and iOS if available. Validate initial viewport, globe drag direction, pinch/native scroll, focus order, keyboard navigation, text size, contrast, button hit targets, and calm motion. No automatic camera moves. Fix any bugs first.
3. Test main-thread fallback and real module Worker independently. Verify rapid slider scrubbing, cancel on mode switch, no stale export, and share replay. Profile actual devices and tune globe resolution and canvas labels. Check root CSP and MIME types.
4. Polish the first viewport so it has a single visual focus and extraordinary computed detail, not another dashboard. The 64-path preview should feel like a visible invitation, not an extra menu.

**Marcus — P0 scientific / commercial communication**

1. Audit the evidence labels and units. Validate the history replay against the archived DHRW bulletins; check missing days and forecast horizons. Preserve the difference between observed, issued forecast, synthetic model and mathematical experiment.
2. Develop one three-level discovery from each instrument; do not imply the city and lab models share state until adapters exist.
3. Verify city build manifests and show missing-data differences. Work on reproducible Face Shield and Sky Reach demos as explicit next integrations, not unsupported claims of deployment.
4. Build shareable visual discoveries, then dynamic share image/export support. Keep provenance and caveats visible in screenshots.

**Beer — P0 first-person comprehension**

Test with English/Thai/Khmer speakers, especially people unfamiliar with GIS. Ask them to explain ARUN after 15 seconds, find another city, change time and reveal a forecast outcome. Report confusing words and interactions without teaching the answer first. Arrange Khmer/Thai native review of all new UI strings. Consolidate rain and water in city-facing taxonomy; report remaining inconsistency.

**Michael — P1 commercial and optionality review**

Test the Futures interaction. Decide which client questions the model makes useful and what it does not answer. Keep intervention assumptions visible, separate robustness/irreversibility/distribution from net benefit, and identify the next paying-use-case demo. Do not turn the portal into a price sheet.

**Research follow-on**: shared temporal schema between city and lab, supported state transfer, validated replay by model version, optionality metrics without collapsing into a single welfare score, and actual linked scenario adapters. Keep temporal physics research explicitly separate from forecasts and physical experiment claims.

### Guardrails and release procedure

- Preserve existing route/deep-link contracts; no sweeping changes to sibling city builds.
- Keep root CSP narrowly scoped. Avoid arbitrary third-party scripts.
- No fake live data, fake sensor deployments, fake computation counters or implied operational forecasts.
- No automatic camera movement; use computed changes in local phenomena.
- Do not add tracking or collect personal location by default.
- First-load and responsiveness targets remain targets, not measured results.
- Rebuild with the publisher and compare generated files. If a new release breaks the root, revert the three implementation commits through a normal Git revert or restore the previous root/source files in a new commit. Avoid force-pushing main.
- Human acceptance: first useful touch within ten seconds, first unexpected discovery within thirty seconds, clear evidence distinction, and an obvious deeper experiment. Device and language evidence should be attached to the team's next handback.
