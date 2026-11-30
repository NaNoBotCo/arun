# Sources

What the Phnom Penh city page reads, what was checked, and what was not. Dates are the day each line was checked. "Not read" means nobody opened the terms; it does not mean there are none.

## In the page

| Source | Used for | How it arrives | Checked | Licence / terms | Stored |
|---|---|---|---|---|---|
| DHRW daily bulletin, `dhrw-cam.org/bulletintbl.php` | River level at seven gauges, day change, difference from DHRW's average, rain, alarm level, three-day forecast | `tools/fetch-dhrw.mjs` → `data/river.json`, built into the page; `live-worker` `/river` for later days (written, not deployed) | 30 Nov 2026: fetched, parsed, 7 stations, no parser problems | None stated on the pages read (home, bulletin, about, station) | Parsed bulletins in `data/river.json`; raw pages under `data/raw/dhrw/` (not in git); two raw pages as test fixtures in `test/fixtures/dhrw/` |
| DHRW bulletin by date, `bulletintable_cond.php` (the page's own date form) | Bulletins of 1 Oct – 29 Nov 2026, for scoring forecasts against the readings that followed | Same tool, `--days 60`, one request every 1.5 s | 30 Nov 2026: 59 days returned, 5 Nov returned a table with no station rows; 31 Oct has no Koh Khel reading | As above | As above, each marked `backfilled: true` |
| DHRW chart feeds for Chaktomuk: `fetch_trend.php`, `fetch_cs.php`, `fetch_data.php`, `stations.php` | Ten-day readings; surveyed cross-section (42 points, metres above mean sea level, Ha Tien); daily levels for 2000, 2015, 2019, 2020, 2022–2026 and a long-term mean; gauge zero −1.02 m | Same tool | 30 Nov 2026 | As above. The survey date of the cross-section and the years behind the mean are not given | In `data/river.json` under `chaktomuk`; raw copies as fixtures |
| OpenAQ v3 | PM2.5 from sensors within 25 km that reported in the last 3 hours | `live-worker` `/now`, key stored as a worker secret | 28 Nov 2026 (in use since then) | Per sensor provider, passed through in the reply; the key is private under OpenAQ's terms | Edge cache, 10 minutes |
| Open-Meteo forecast API | Hourly rain, chance of rain, temperature, wind and cloud for the city centre, yesterday to two days ahead: a weather model's values, not a gauge | `live-worker` `/today` (and `/now`); saved copy `data/today.json` | 30 Nov 2026: fetched, 96 hours | Free plan is for non-commercial use | Edge cache, 10 minutes; one saved copy in the page |
| Open-Meteo air-quality API (CAMS global) | Hourly PM2.5 and US AQI, yesterday to two days ahead, one cell of about 45 km for the whole city | `live-worker` `/today` | 30 Nov 2026: fetched, 96 hours; AQI 30 at noon against sensors at 33 | As above; CAMS data are free with attribution | As above |
| Mapbox Directions, driving-traffic, with speed and congestion by stretch | Traffic on the main roads between the 28 corners, asked when the page is first seen, every 15 minutes while it is open and seen, and on a tap (four requests each time, so 16 an hour for a page left open; a hidden tab asks nothing) | From the phone, with the public token | 30 Nov 2026: 127 km, 19 km/h, 12% slower than usual at 12:10 | Product Terms of 20 Oct 2026, as for drive times: without a paid order traffic data is for internal evaluation; results are not stored | In memory for the visit |
| Mapbox Directions and Isochrone, driving-traffic | Drive time now against usual; ten-minute drive area, asked when a person taps | From the phone, with the public token | 28 Nov 2026 | Product Terms of 20 Oct 2026: traffic data without a paid order is for internal evaluation; results are not stored | Not stored |
| Mapillary | 360° street photos at the 28 camera corners, 2023 and 2026 | `tools/fetch-panos.mjs`, files in `data/panos/` | 28 Nov 2026 | CC BY-SA 4.0, credited per photo | In the repo |
| OpenStreetMap | Streets, water, traffic lights, bus lines and stops, schools, hospitals, markets | Build tools | 27–28 Nov 2026 | ODbL | In the repo |
| Overture Maps buildings 2026-11-18.0 | 189,258 footprints over the whole drawn ground (lon 104.85–105.00, lat 11.50–11.62); height measured for 52, from a floor count for 975, from a surface model for 175, estimated for the rest; 26,931 footprints under 25 m² left out. Until 30 Nov the file was cut to an 8 km square round the centre (81,153 of them) | `tools/fetch-buildings.py`, `tools/make-buildings.py` | 30 Nov 2026 | Per source inside Overture (OSM, Microsoft, Google) | `data/buildings.bin` |
| Psar Phnom Penh places (NaNoBotCo/phnom-penh `docs/data/places.js`, from Overture Maps places) | The places inside a tapped building or temple ground: name, category, and a link to the place's page (`#/p/<row>`) | `tools/make-things.mjs` → `data/things/<i>_<j>.json`, fetched by block when tapped | 30 Nov 2026: 73,337 rows, 59,782 on the drawn ground; file hash in `data/things.json` | CDLA-Permissive-2.0, © Overture Maps Foundation (release 2026-08-19.0, as that site records); most rows come from Facebook business pages through Meta | In the repo, beside the page |
| OpenStreetMap through Overpass | Street names (English and Khmer), park names, places of worship with their faith | `tools/fetch-streets.mjs --roads` and `tools/make-things.mjs` → the same block files | 30 Nov 2026: 2,841 named ways, 22 parks, 64 places of worship | ODbL | In the repo, beside the page |
| Copernicus GLO-30 | Ground heights | `tools/fetch-dem.mjs` | 27 Nov 2026 | Free with attribution | `data/terrain.json` |
| JRC Global Surface Water | Share of clear satellite views with water, 1984–2021, 30 m squares | `tools/fetch-gsw.mjs` | 27 Nov 2026 | Free with attribution | `data/terrain.json` |
| Meta high-resolution population 2020 | People per flood cell | `tools/make-pop.py` | 28 Nov 2026 | CC BY 4.0 | `data/pop.json` |

## Checked and not in the page

| Source | Result |
|---|---|
| MRC near-real-time monitoring, `monitoring.mrcmekong.org/station/033401` | A JavaScript application. Its data call, `api.mrcmekong.org/api/v1/time-series/telemetry/recent`, answered 401 Unauthorized without credentials (30 Nov 2026). Not used. Station coordinates were not obtained from it. |
| RiverWatch `riverwatch.onemekong.org` | Not fetched. The handoff reports it showing Chaktomuk 3.82 m with status "No data" on 30 Nov while DHRW published 3.60 m. The two are not merged; only DHRW is shown. |
| IQAir, Airleaf pages | Not fetched, not shown. |

## Not started

MRC flood forecast bulletin · CAMS / Open-Meteo air-quality model · NASA GPM IMERG · NASA FIRMS · Copernicus Sentinel-1 and -2 through STAC · Geofabrik extract refresh · Open Development Cambodia footprints · Cambodia Urban Database · EWS1294 · METAR.

## Two numbers that differ inside one source

DHRW's bulletin of 30 Nov 2026 puts Chaktomuk 1.93 m under its average, which makes that average 5.53 m. DHRW's hydrograph feed gives 5.68 m as the mean for 30 Nov. The page shows both, each named. `test/kernels/dhrw.test.mjs` has a test for it.

## Positions

The DHRW pages read give no coordinates for the gauges. The Chaktomuk marker on the map sits on the water where the rivers meet (`GAUGE_LL` in `src/touch/river.js`) and the page says it is a marker, not a surveyed position. The other six gauges are outside the mapped area and appear only in the card's list.

## Streets

- Main and secondary roads (`geo.major`, `geo.minor`): motorway to tertiary, the whole map, from the Phnom Penh map files (NaNoBotCo/phnom-penh `base.js`, OpenStreetMap, fetched 25 Sep 2026).
- Small streets (`geo.streets`): residential, pedestrian, living-street and unclassified ways. Inside the centre's box (lon 104.875–104.95, lat 11.515–11.605) from the same map files (`core.js`, fetched 29 Sep 2026): 4,627 runs, 759 km. Outside it, across the rest of the drawn ground, from OpenStreetMap through Overpass on 30 Nov 2026 (`tools/fetch-streets.mjs`): 4,491 runs, 809 km, cut at the box's edge on the same 1e-4° grid so the two sets meet. 22 parks and 24 places of worship outside the box came with them.
- OpenStreetMap has fewer small lanes mapped in the outer districts: 11,932 of 189,258 buildings are still more than 150 m from any mapped street (56,301 before).
