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

`test:touch` takes names after `--`, for example `npm run test:touch -- next river-date`. The suite `today` needs live traffic in the build: run `npm run build:release`, then `node test/touch-all.mjs today`. On Windows, set a variable first with `set`.

For live readings in a local preview, open http://localhost:8790/arun/ (the feed answers `localhost`).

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

1. On `touch-draft`, in `phnom-penh/`: `npm run build:release`. It takes the public Mapbox token from the live page, so traffic stays on and no Mapbox account is needed.
2. Copy the pages into a checkout of `arun-2570/continuity` (or `main` after #39): `node tools/site-touch.mjs <checkout>/docs city`. Another city: `ARUN_NO_MAPBOX=1 node tools/build-touch.mjs --city siem-reap --out dist/arun-siem-reap.live.html`, then `node tools/site-touch.mjs <checkout>/docs city/siem-reap --city siem-reap`. Commit the changed `cities/<id>/published.json` on the city branch.
3. In the checkout: set the route dates in `site/routes.mjs`, run `node tools/extract-city.mjs --ref <city commit>`, `npm test`, `npm run test:site`, `npm run site`.
4. Pull request into `main`. Merging it publishes. `git revert -m 1 <merge commit>` takes it back.

`SIMPLICITY.md` and `PITCH-READINESS.md` list the gates set for this release. The team's release goes through Michael, as HANDOFF.md sets out.

Rehearsed on 3 December in a fresh clone on a Mac, for the Phnom Penh page: steps 1 to 3 without the route dates, 326 kernel and 99 site checks pass. Step 4 was not run.

## Your own staging, with GitHub only

1. Fork the repository.
2. On a branch of your own, do release steps 1 to 3, commit `docs/`, push the branch to your fork.
3. In the fork: Settings, Pages, deploy from that branch, folder `/docs`.

It opens at `https://<your name>.github.io/arun/`. Nobody else has to do anything. This has not been tried from a fork yet. Search engines can find it; its canonical links point to the live site.

## Accounts

You need GitHub. Your invitation, with write access, is at https://github.com/NaNoBotCo/arun/invitations.

| | Needed from NaNoBotCo |
|---|---|
| Local work, tests, release | Nothing |
| Mapbox | Nothing. `build:release` reads the token in the live page. To use your own: `ARUN_MAPBOX_TOKEN=pk.… npm run build:touch` |
| Staging | Nothing. Use your fork, above. `arun-staging` is a fixed copy of 2 December |
| Live feed `arun-live` | Nothing. It runs by itself and is public to read |

To change the feed, run your own copy. From `phnom-penh/live-worker/` on the city branch:

```
npx wrangler dev -c wrangler.own.toml        # on your computer, no account
npx wrangler deploy -c wrangler.own.toml     # in your own free Cloudflare account
```

Then put its address in `site/pages.mjs` (`FEED`), and on the city branch in `phnom-penh/src/touch/city.js` and `phnom-penh/cities/phnom-penh/city.json`. Tests name the old address too: search for `arun-live`. Air sensors need a free OpenAQ key. Keeping past river days needs a KV namespace; `wrangler.own.toml` says how, and https://arun-live.nanobotco.workers.dev/river gives up to the last 14 days.

The feed answers the live site and `localhost`. `live-worker/wrangler.toml` also lists `arun-staging` and your two GitHub Pages addresses; that list is not deployed yet, so a staging page shows saved readings until then. Keys do not go in Discord or Git.

## မြန်မာ

ARUN ကို Marcus နဲ့ Wai Tun တို့ ဆက်လက်ဦးဆောင်ပါပြီ။ ကုဒ်၊ ဒီဇိုင်းနဲ့ ဦးတည်ချက်ကို ကိုယ်တိုင်ဆုံးဖြတ်နိုင်ပါတယ်။

1. GitHub ဖိတ်ကြားချက်ကို လက်ခံပါ။ https://github.com/NaNoBotCo/arun/invitations
2. စမ်းသပ်ဆိုက်ကို Android ဖုန်းနဲ့ ဖွင့်ကြည့်ပါ။ https://arun-staging.nanobotco.workers.dev/arun/
3. အပေါ်က "Set up" အတိုင်း ကွန်ပျူတာမှာ တပ်ဆင်ပါ။
4. ကြိုက်တဲ့အလုပ်ကို ရွေးပြီး စလုပ်ပါ။
