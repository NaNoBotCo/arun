# The platform pages and the one publisher

`/arun/` is the portal into the regional city atlas, laboratory and supporting sections. Phnom Penh remains the flagship city one level down.

| Address | What | Built by |
|---|---|---|
| `/arun/` | Portal: three city builds, computational exhibits, proposed partnership model, and Phnom Penh stories | `tools/site.mjs` |
| `/arun/city/` | The city page (flagship) | branch `touch-draft`, `phnom-penh/tools/site-touch.mjs` |
| `/arun/observatory/` | Source-backed numbers, each opening the city | `tools/site.mjs` |
| `/arun/laboratory/` | The 21 experiments, by topic; the offline bundle | `tools/build.mjs` + `tools/site.mjs` |
| `/arun/infrastructure/` | What runs today beside what is proposed | `tools/site.mjs` |
| `/arun/evidence/` | Sources, methods, limits, tests, feed status, corrections | `tools/site.mjs` |
| `/arun/s/<story>/` | One share page per curated story | `tools/site.mjs` |
| `/arun/phnom-penh/` | Storm forecasting sandbox | `phnom-penh/tools/site.mjs` |
| `/arun/resilience/` | Infrastructure resilience simulator (synthetic) | `phnom-penh/tools/site-resilience.mjs` |

## Where things are

- `site/routes.mjs`: the route registry. Nav, footer, metadata, `sitemap.xml` and `llms.txt` come from it. A route's `updated` is the day its content changed; set it by hand with the change.
- `site/legacy.mjs`: older addresses (`/arun/#e02`, `/arun/#tour`, …) and where each lands. Fragments do not reach a server, so the front door moves them in the browser.
- `src/taxonomy.js`: the exhibits by topic, each with its question, level and what the city page has on the same subject. Presentation only: no exhibit's meta, kernel or saved-run format changes.
- `site/words/`: strings in English, Khmer and Thai. `*-data.mjs` holds the Evidence page's table rows.
- `site/data/city.json`: river readings, scores and counts, read out of the city branch at a named commit by `tools/extract-city.mjs`. Numbers are counted there, not typed.
- `site/data/sources.mjs`: the source catalogue and the corrections list. It follows `phnom-penh/data/SOURCES.md` on the city branch; change both together.
- `site/assets/`: stills of the city page made by `tools/capture-city.mjs` (`stills.json` records the city file each came from). `site/cards/`: share cards, remade with `--cards`.
- `site/pages.mjs`, `site/shell.css`, `site/shell.client.js`: the pages.
- `team/flagship/migration-manifest.json`: every route, every moved address and all 21 exhibit mappings, written by the publisher.

## Publish

```
npm test                         # 293 kernel tests
node tools/build.mjs && node test/browser/run.mjs     # the Laboratory: 14 browser checks
npm run test:site                # builds into dist/site and runs the site checks
npm run site                     # writes docs/
```

Then `pr-push` as for any change. `tools/site.mjs` reads `docs/city/`, `docs/phnom-penh/` and `docs/resilience/` and stops if one of their files changed during its run.

When the city page is republished from a newer commit: `node tools/extract-city.mjs --ref <commit>` (the commit that was published; the city branch's tip may be ahead of it), set the city route's `updated` in `site/routes.mjs`, `node tools/capture-city.mjs` if the look of the city changed, then publish as above. The city's own script no longer needs to touch `sitemap.xml` or `llms.txt`.

The sandbox and the simulator: `cd phnom-penh && node tools/build.mjs --edition external && node tools/site.mjs` (add `--no-card` to leave `card.jpg` as it is); `node tools/build-resilience.mjs && node tools/site-resilience.mjs`.

Chromium for cards and tests is found by `tools/chromium.mjs`: `ARUN_CHROMIUM`, then the Playwright cache for the platform, then Playwright's own path.

## Roll back

The whole change is one merge. `git revert -m 1 <merge commit>` on `main` puts back the old root page, `sitemap.xml` and `llms.txt`, and removes the new folders. Until then every old address keeps working: the front door moves `/arun/#e02`-style links to `/arun/laboratory/#e02`, and `/arun/city/`, `/arun/phnom-penh/` and `/arun/resilience/` do not move.

## Storage shared between the pages

| Key | Values | Set by | Read by |
|---|---|---|---|
| `localStorage arun.lang` | `en` `km` `th` | platform pages, Laboratory | platform pages, Laboratory |
| `localStorage arun.motion` | `full` `reduced` | platform pages, Laboratory | platform pages, Laboratory |
| `localStorage arun.runs` | saved Laboratory runs | Laboratory | Laboratory (same origin, so runs saved at `/arun/` are there at `/arun/laboratory/`) |
| `sessionStorage arun.return` | a city view link `#v=1&…` | the city page, once it adopts `site/CITY-CONTRACT.md` | platform pages, to offer “Back to the city” |

Order for language on a platform page: `?lang=` in the address, the stored choice, the browser's languages, English. Links into the city carry `?lang=` because the published city page reads its language from the address.
