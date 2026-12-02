# ARUN: start here

For Marcus and Wai Tun. 2 December 2026. ARUN is yours from here: code, design, direction. NaN has stepped back from active development.

## See it

| | |
|---|---|
| Staging, this baseline | https://arun-staging.nanobotco.workers.dev/arun/ |
| Live, the earlier version | https://nanobotco.github.io/arun/ |
| Repository | https://github.com/NaNoBotCo/arun |

Staging shows saved readings: the live feed `arun-live` answers only the live site and localhost. Traffic is off there because it was built without a Mapbox token. Search engines are told not to index it.

## Two branches

| Branch | Holds | Tested commit | Pull request |
|---|---|---|---|
| `arun-2570/continuity` | Front door, Observatory, Laboratory, Infrastructure, Evidence | `a96159f` | [#39](https://github.com/NaNoBotCo/arun/pull/39), open, into `main` |
| `touch-draft` | City pages: Phnom Penh, Kampong Cham, Siem Reap | `fbd1857` | [#7](https://github.com/NaNoBotCo/arun/pull/7), open; leave it open, the branch is the live pages' source |

`main` holds the published output in `docs/`. GitHub Pages serves that folder. The city branch never merges into `main`; its built pages are copied in (below).

## Set up

Node 24. Then, for the site:

```
git clone https://github.com/NaNoBotCo/arun.git
cd arun
git switch arun-2570/continuity
npm ci
npx playwright-core install chromium
npm test
npm run test:site
npm run test:browser
npm run site:preview        # http://127.0.0.1:8790/arun/
```

And for the city:

```
git worktree add ../arun-city touch-draft
cd ../arun-city/phnom-penh
npm ci
ARUN_NO_MAPBOX=1 npm run build:touch     # dist/arun-touch.html
npm test
npm run test:touch                       # builds, then fifteen suites, about 13 minutes
```

`test:touch` takes names after `--`, for example `npm run test:touch -- next river-date`. The suite `today` needs a Mapbox public token (`ARUN_MAPBOX_TOKEN=pk.…`) in the build. A free Mapbox account gives one. On Windows, set the variable first with `set`.

## Where things are

| Path | What |
|---|---|
| `site/` | Platform pages, words in EN, TH and KM, route registry. `site/README.md` has publishing and rollback |
| `src/kernels/`, `src/exhibits/` | The 21 experiments: one kernel, one exhibit, one test each. `CONTRACT.md` |
| `site/temporal-*.mjs` | Forecast and outcome ledger |
| `phnom-penh/src/touch/` (city branch) | City page: map, time bar, cards, What if |
| `phnom-penh/tools/` (city branch) | City builds, data fetchers, `site-touch.mjs` publisher |
| `phnom-penh/live-worker/` (city branch) | `arun-live`, the Cloudflare Worker behind the river, air and weather readings |
| `team/2570/` | SIMPLICITY, TEMPORAL-LEDGER, DEVICE-READINESS, PITCH-READINESS, UNCOACHED-USABILITY |

## Test results, 2 December

Chrome for Testing 149 on an M2 Mac.

| What | Result |
|---|---|
| Root kernels | 326 pass |
| Site, with the new city pages in place | 99 pass |
| Laboratory browser suite | 15 pass |
| City kernels | 252 pass, 1 skipped |
| Phnom Penh touch suites | 15 of 15 suites pass |
| Kampong Cham | 42 of 42, river date 23 of 23 |
| Siem Reap | 38 of 38, What if suite pass |

Fixed in this pass: older links such as `#how` and `#r-region` landed off screen after the deferred loading; a refresh of a receipt link showed the wrong row; three old checks expected the previous page. City tests now find Chromium on Mac, Windows and Linux; they have been run on a Mac only.

Wai Tun's 1 December bug (simulated camera showing while the side panel is dragged) was fixed and has been live since 2 December.

## Not done

- A real Android phone, Safari, Firefox
- Native Khmer and Thai reading
- The five-person uncoached test
- Startup times on a slow connection
- Release of this baseline

## Known and small

- The grip on the time bar looks like a pause sign beside the Play button.
- `?tour=1` does not reopen the tour after someone has closed it in the same visit.
- On a phone, "0.8 mm · 3.4…" is cut short in the Water chip.

## Next, as suggestions

1. **Wai Tun:** open staging on a real Android phone. Find the city, change the time, open the river card, go back. Fix the first thing that slows you down.
2. **Marcus:** measure startup at 1.5 Mbps with a cold cache (PITCH-READINESS has the numbers) and check the ledger and the compute comparison against their sources. Decide what experiment comes next.
3. Together: the uncoached test, then release.

Swap them, split them differently or replace them.

## Release

1. On `touch-draft`, build with the Mapbox public token: `ARUN_MAPBOX_TOKEN=pk.… npm run build:touch`. Built without it, the live Phnom Penh page loses its traffic. The token in use now is public and is in the published page.
2. Copy the pages into a checkout of `arun-2570/continuity` (or `main` after #39): `node tools/site-touch.mjs <checkout>/docs city`. Another city: `ARUN_NO_MAPBOX=1 node tools/build-touch.mjs --city siem-reap --out dist/arun-siem-reap.live.html`, then `node tools/site-touch.mjs <checkout>/docs city/siem-reap --city siem-reap`. Commit the changed `cities/<id>/published.json` on the city branch.
3. In the checkout: set the route dates in `site/routes.mjs`, run `node tools/extract-city.mjs --ref <city commit>`, `npm test`, `npm run test:site`, `npm run site`.
4. Pull request into `main`. Merging it publishes. `git revert -m 1 <merge commit>` takes it back.

`SIMPLICITY.md` and `PITCH-READINESS.md` list the gates set for this release. The team's release goes through Michael, as HANDOFF.md sets out.

## Accounts

Local work, tests and a Pages release use no private key. Each of you has an invitation to this repository with write access; it is at https://github.com/NaNoBotCo/arun/invitations. The Cloudflare account (`arun-live`, `arun-staging`) and the Mapbox account are NaNoBotCo's. Requests for access go through Michael. Keys do not go in Discord or Git.

## မြန်မာ

ARUN ကို Marcus နဲ့ Wai Tun တို့ ဆက်လက်ဦးဆောင်ပါပြီ။ ကုဒ်၊ ဒီဇိုင်းနဲ့ ဦးတည်ချက်ကို ကိုယ်တိုင်ဆုံးဖြတ်နိုင်ပါတယ်။

1. GitHub ဖိတ်ကြားချက်ကို လက်ခံပါ။ https://github.com/NaNoBotCo/arun/invitations
2. စမ်းသပ်ဆိုက်ကို Android ဖုန်းနဲ့ ဖွင့်ကြည့်ပါ။ https://arun-staging.nanobotco.workers.dev/arun/
3. အပေါ်က "Set up" အတိုင်း ကွန်ပျူတာမှာ တပ်ဆင်ပါ။
4. ကြိုက်တဲ့အလုပ်ကို ရွေးပြီး စလုပ်ပါ။
