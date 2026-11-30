# A city that senses — a draft for the devs to riff on

**The problem:** viewers read the Phnom Penh demo as a weather app and found it hard to use.

**What the owner asked for:**
- more visual, and a lot cooler to look at
- a street view with traffic, using Face Shield
- moving back and forward in time
- weather and water level
- alerts, shown working
- a PM2.5 tracker and AQI
- an early warning system

This draft does all of that on the same map and kernels, with the Day 3 rules: no prices, few words, cameras at junctions, and Face Shield and Sky Reach in the first minute. It is a sketch to take apart, not a replacement for the Day 2–3 plan.

`dist/arun-touch.html` is one offline file (4 MB). `test/results/touch/video/demo.mp4` is a 59 s walk-through.

## What a visitor sees

- **Opening, Friday 27 Nov at 07:40, simulated.** The 3D city sits under a morning haze. Twenty-eight junction cameras glow, and a few glow violet where the air is unhealthy. An alert at the top reads *Unhealthy air · 9 junctions · 4 h 10 min ahead*: the air sensors' forecast warned of it at 03:10. Under the map, four chips show AQI, rain, river and traffic. At the bottom is the time bar.
- **The time bar** covers 48 hours, Friday 00:00 to Sunday 00:00. Day and night are drawn from the real sun. Each alert appears as a thin line from its warning to its event, then a bar while it lasts. You can drag it, press play, or use the keys (it is a native range input underneath). Everything follows the time: sun and sky, the storm's clouds and rain, traffic as moving lights (head and tail lights at night), the PM2.5 haze, the beacons, the alerts and the cards.
- **Touch a camera** to open the junction street view. It is a code-drawn CCTV scene with traffic at the simulated flow, signals, queues, rain, standing water and haze. Drag the Face Shield line across it: on the left is what the camera sees, on the right what leaves the camera, with faces and plates covered and counting lines. Covers sometimes miss, at an illustrative 10% rate, and the miss shows. Below are the counts and the exact packet that leaves, about 150 bytes every 5 minutes. The picture stays on the camera.
- **16:00:** the cameras (rain read from their own pixels) and the gauges see the storm moving. The existing nowcast kernel warns all 28 junctions, with a median of 16 minutes before heavy rain. Five junctions on the west edge are warned too late, because the rain reached them first, and the card says so. Water at the kerb follows, warned a median of 28 minutes ahead. Queues over 250 m raise traffic alerts. Afterwards, rain clears the air.
- **The chips and alerts open cards:**
  - Air: AQI with the forecast made at that moment, dashed.
  - Rain and early warning: every warning and its lead.
  - Water: the simulated river at Chaktomuk, water at the kerb, and *Possible water level*, a Sky Reach ruler that floods low ground and counts the km of street under water.
- **The computing node** floating over the city opens *One city. Many public uses.*: cameras and gauges → Face Shield on the camera → small packets → shared computing → public uses (municipal services, disaster preparedness, public health, humanitarian coordination, research). It states that this is a possible partnership, not an existing one. It shows the time this phone took to simulate the 48 hours (65 ms).
- **Touch the ground** for local facts: AQI, rain, height above the river, and the satellite water record. *How far from here* lights the streets reachable in 10 minutes by tuk-tuk; this is the earlier reach draft, now one question among several.
- **Coach:** one short line, which moves on only when the visitor acts: *Touch a camera at a junction* → *Drag the line across the street* → *Slide time to the afternoon storm*. It can be skipped.

## What is real and what is simulated

- **Real:** streets (OpenStreetMap), 81,153 buildings (Overture), ground heights (Copernicus), the satellite water record (JRC), the sun, and the landmarks.
- **Simulated, and labelled on screen:** traffic, PM2.5, the storm, water at the kerb, the river level, the queues, and every camera and gauge.
- **From the existing kernels:**
  - rain warnings: `nowcast.js` on readings from `observe.js`
  - water at the kerb: `hydro.js`
  - possible water level: `skyreach.js`
  - reach: `route.js`
- **New and tested:**
  - `src/touch/sim.js`: traffic profile, junction queues (Q′ = max(0, Q + arrivals − departures)), PM2.5 field, EPA NowCast and AQI (2024 breakpoints), air forecast and alerts
  - `src/touch/street.js`: the street view (built by a helper session to a written contract)

## Day 3 handoff, item by item

| Day 3 | Here |
|---|---|
| No pricing anywhere | No prices, costs, ROI or tiers in any reachable text. |
| Fewer words | 16 words on the first screen, not counting map labels, the simulation status and numbers. The check enforces 18 or fewer. |
| Cameras at junctions, shown | 28 junctions picked by a fixed rule: three or more major or minor roads meet, busiest first, at least 700 m apart. They are labelled *Simulated camera*, not an inventory. |
| W01 living junction / Face Shield | The street view with the divider, the aggregate packet with a key allowlist test, the queue model, and visible cover misses. |
| W02 river memory / Sky Reach | *Possible water level* in the Water card, the satellite water record in the ground card, and the river series. |
| W03 connected city | *How far from here* (reach), plus the computing node card. |
| Partnership by role, no logos | The computing node card. |
| Cached worlds | `src/touch/fixture.js` builds the junction sites and their nowcast warnings at build time. The test rebuilds it and checks that it matches `nowcast.warning()`. |
| Map at least 75% | 85% of the screen height at rest at 390 × 844. |
| Coach | Three lines, each moved on only by the visitor's own action. |

## Files

- `src/touch/sim.js` — the 48 hours: traffic, queues, air, AQI, alerts and the river. Pure functions.
- `src/touch/fixture.js` — the cached world, with `warnings()` (`nowcast.warning()` for many points at once, same rule).
- `src/touch/street.js` — the junction street view (canvas 2D, about 1–2 ms a frame).
- `src/touch/layers.js` — traffic lights, PM2.5 haze, junction beacons, water, alert rings, and packets flying to the computing node (three.js on `world.js`'s scene).
- `src/touch/timebar.js`, `main.js`, `words.js` (EN, KM, TH), `touch.css`, `index.html`
- `src/touch/reach.js`, `streets.js` — reach from a touched spot.
- `tools/build-touch.mjs` → `dist/arun-touch.html` (+ `.artifact.html`).
- Tests:
  - `test/kernels/touch-sim.test.mjs` (6), `touch-reach.test.mjs` (6), `street.test.mjs` (8)
  - `test/touch-check.mjs` (28 browser checks), `touch-look.mjs` (frames), `touch-demo.mjs` (video), `street-look.mjs`

No shared file was changed. The draft uses `world.js` as it is.

```
node tools/build-touch.mjs
node --test test/kernels/*.test.mjs        # 111
node test/touch-check.mjs                   # 28 → test/results/touch/check.json
node test/touch-demo.mjs                    # test/results/touch/video/demo.mp4
```

## Measured (Chrome for Testing on an M2 Mac, GPU on; not a phone)

- **First frame:** 0.37 s, with everything ready in 0.77 s. With the CPU slowed 4×: 1.06 s, and 2.3 s for everything.
- **The 48-hour simulation on the page:** 65 ms. With the CPU slowed 4×: 0.25 s.
- **One time step with the CPU slowed 4×:** 83 ms. **Frame rate** with a street view open: 58 fps.

## Riff on

- **Lead with the street view.** It is the most "wow" thing, and the map could open into it.
- **Alerts as notifications.** A lock-screen-style card when an alert crosses into "now", and a sound off by default.
- **Better air.** A wind field, burning season and a regional layer. The air forecast is persistence times the daily rhythm; a learned model can replace it and be scored against the same sensors.
- **Better rain.** The west edge is warned too late. More cameras or gauges upwind shift it, and the existing Build tools could move here.
- **The street view counts:** `perMin` comes from counting-line crossings in the scene. A test could compare them with the simulated flow (a detector check on synthetic frames).
- **Native Khmer and Thai reading.** The Khmer and Thai are a first pass.

## Not done

- Not tried on a real Android phone, with TalkBack, or with unbriefed viewers.
- There is no 2D fallback without WebGL2.
- The river series is simulated, not gauge data. The possible water level has no dikes or drains.
- The street view's west and south queues are out of frame.
- Map labels are display only. The beacons and chips are the touch targets.

## Review of 30 Nov: what changed, and where

The review's items, each with the file that carries the change. `node test/touch-next.mjs` checks them on the built page (59 checks); `node test/touch-dive.mjs` checks the street view (83).

| Review item | Now | Where |
|---|---|---|
| Major 1 · tour cannot be skipped | × on the tour card; the visit remembers it (sessionStorage `arun.tour`); the last card closes with Done or by itself after 9 s; Tour in the layers menu starts it again | `main.js` tourOff, tourOn, storyGo |
| Major 2 · twist reversed | clockwise fingers turn the map clockwise; pinch and twist act about the point between the fingers | `render/world.js` camera control |
| Major 3 · phone on its side | one bottom bar carries play, the four readings and time; a card takes 44% at the right | `touch.css` `[data-mode="side"]`, `main.js` layout |
| Major 4 · stray taps | a tap is one finger down and up, nothing else: not after two fingers, a cancel, a hold, or the touch that closed a menu | `render/world.js` end(), `main.js` outside() |
| Major 5 · no loader | a sun that rises with the share of the page that has arrived, then with each start-up step | `index.html` #boot, `boot.js`, `tools/build-touch.mjs` (data in 16 pieces) |
| Major 6 · wheel zoom | zooms toward the cursor, eased; a trackpad pinch too | `render/world.js` zoomAbout, stepMove |
| Major 7 · wide screens | a panel at the left, a third of the screen; drag its edge between a quarter and a half, or to the edge to fold it away; the tour is also a list in the panel | `touch.css` `[data-mode="wide"]`, `main.js` layout, grip |
| Minor 1 · recentre | whole-city button in the rail; key 0 | `main.js` goHome |
| Minor 2 · layers menu | a second press closes it; a touch outside closes it and opens nothing | `main.js` menu, outside |
| Minor 3 · header backdrop | ARUN sits on a dark pill | `touch.css` .brand |
| Minor 4 · "headlights" behind vehicles, 16:40–17:50 | that was the wake in standing water, drawn as a pale wedge; now two thin ripple lines | `street.js` wake |

Added with them:

- Opening: the first visit starts before dawn, high up; the sun and the buildings rise as the view comes down to 07:40. One touch skips it. `main.js` startOpening.
- Dials: a ring on each warned corner drains from the warning to the moment heavy rain, then water, reaches it in the simulation, with the minutes left. `main.js` placeEtas.
- Press and hold: light runs through the streets from the finger as far as a tuk-tuk gets, up to 15 minutes, with the count of buildings. `main.js` holdAt.
- Street view: keep zooming in on a camera, or press Stand here on its card, to land in the real 360° photo, full screen; the phone's movement turns the view; the simulated hour's rain, evening and water are drawn over it. `dive.js`.
- Glide after a flick, keys (space, arrows, + −, 0, N, Esc), a short buzz when time crosses a warning or an event.

Layout is chosen in `layout()`: `side` when the screen is wider than tall and at most 520 px high, `wide` from 900 px, else `tall`.

## Reality layer, 30 Nov: what is measured, and how the page shows it

Built from the handoff of 30 Nov (`ARUN_Reality_Layer_Claude_Handoff_2026-11-30.md`). P0 only: the river, the sun, the words on each number, and a link to one view.

| Asked | Now | Where |
|---|---|---|
| Dated DHRW fixture and a parser | Today's bulletin and 59 earlier days (1 Oct – 30 Nov 2026), fetched from DHRW; a parser that reads the Khmer table by its headings, gives `null` for a missing cell, and lists anything odd | `src/live/dhrw.js`, `tools/fetch-dhrw.mjs`, `data/river.json`, `test/fixtures/dhrw/`, `test/kernels/dhrw.test.mjs` (19) |
| The river remembers tomorrow | Tap the river, the Chaktomuk label or the Water card's river row: the reading on DHRW's surveyed riverbed with the alarm and flood levels; a day slider from 1 Oct to the last forecast day (past the last reading the water line is the forecast, dashed and gold); the forecast beside a straight line and "no change"; how far off each has been; this year against other years; the other six gauges, each on its own zero | `src/touch/river.js`, `src/kernels/river.js`, `test/kernels/river.test.mjs` (13) |
| What would have been known | Drag to a past day: readings up to that day are bright, the forecast made that day is drawn, later readings are dim, and the scores use only bulletins up to that day. A test rewrites every later bulletin and checks that nothing known on the day changes | `river.js` `asOf()`, `kernels/river.js` `knownAt`, `pairs`, `score` |
| The sun moves through the city | Building shadows on the ground from the sun's position, turning with the time bar; none at night, faded under the storm. Touch a spot: in the sun or in shade now, the day as a strip from sunrise to sunset, and what share of that shade comes from buildings whose height is estimated. Touch a building: its height, how the height is known, the length of its shadow now | `render/world.js` (opt-in `shadows: true`), `src/kernels/shade.js`, `src/touch/shade.js`, `test/kernels/shade.test.mjs`, `test/touch-shade.mjs` (13) |
| Evidence words | Measured · Satellite · Calculated · Forecast · What if · No recent data, plus Simulated for the simulated 48 hours. Each is a button: one tap gives who, when, where, unit and the source link; then the record; then the SHA-256 of the stored page | `src/touch/evidence.js`, `src/live/records.js`, `evidenceFor()` in `main.js` |
| Deep links | The share button on a card makes a link with the minute, the camera, the card, the river day, the language and the hash and date of the river record. A page with a different record says so | `src/touch/link.js`, `test/kernels/link.test.mjs` (5) |
| Live snapshot endpoint | `GET /river` on the worker: today's bulletin, stored once per day in KV when a namespace is bound; a later, different version of a day goes beside the first; a failed fetch leaves the stored days and reports the failure. Written and tested with a made-up store. Not deployed | `live-worker/worker.js`, `test/kernels/worker-river.test.mjs` (7) |
| Source register | What is read, what was checked and when, what the terms say | `data/SOURCES.md` |

`node test/touch-reality.mjs` runs 60 checks on the built page: the card against the stored payload, 3.41 m on 3 Dec as a forecast and not a reading, a day with no bulletin, a record five days old (the tag turns to No recent data, the last value and its age stay, no alert appears), the live copy arriving, failing seven ways and malformed, the evidence trail, links round trip and malformed, Khmer and Thai, reduced motion, a wide screen, and what leaves the page.

Run on the final build, 30 Nov (Chrome for Testing on an M2 Mac, not a phone): kernel 168 of 168; `touch-reality` 60 of 60; `touch-shade` 13 of 13; `touch-check` 28 of 28; `touch-next` 65 of 65; `touch-dive` 83 of 83; `touch-real` 22 of 22; `touch-drive` 21 of 21; `touch-light` 17 of 17; `touch-gestures` 9 of 9; the other edition's `run.mjs` 35 of 35.

Shadows, frame rate with them off and on (headless Chrome on the M2's GPU, frame cap off, median of 3): between 2% and 23% lower with shadows on; the lowest figure measured was 168 frames a second (high tier, CPU slowed 4×, opening view, 08:00). The sun's position differs from an independent set of formulas by at most 0.21° over a dozen moments of 2026. The drawn shadow's far edge and the kernel's agree within one pixel (0.25 m) at 08:00, 12:00 and 15:00.

### Found in the data

- 1 Oct – 30 Nov 2026 at Chaktomuk: the river fell from 7.99 m to 3.60 m. DHRW's forecast was off by 4.0 cm on average one day ahead, 6.7 cm at two days, 10.5 cm at three (57, 56 and 55 forecasts). A straight line through the last three readings: 3.6, 6.5, 10.2 cm. "No change": 7.8, 15.1, 22.1 cm. At Kampong Cham the forecast is about twice as close as the line (5.4, 8.6, 12.5 cm against 7.3, 15.3, 23.4).
- DHRW's bulletin and DHRW's chart give different averages for 30 Nov at Chaktomuk: 5.53 m and 5.68 m. Both are on the card.
- 5 Nov 2026 has no bulletin in DHRW's archive (the table comes back without station rows); 31 Oct has no Koh Khel reading.
- MRC's telemetry API answers 401 without credentials.

### Not done from the handoff

- The worker's `/river` route is not deployed, so the published page would show the copy saved at build time ("Saved copy of 30 Nov 2026") and, two days on, "No recent data".
- B (wind and air model), C (lakes over time), D (street photos through segmentation) and F (walking network) are not started. Nor are FIRMS, IMERG, Sentinel, CAMS or first-party sensors.
- The main time bar still covers the simulated 48 hours of 27–28 Nov; the river's own days are on the card's slider. Live mode on wall-clock time is not built.
- Shadows fall on flat ground only: not on walls or roofs, and trees are not in the data. A shade figure for a walking route (`shadeAlongDay` in the kernel) has no screen yet.
- Share cards with a timestamp per link need a server to draw them; the page's one card is unchanged.
- No real Android phone, no screen reader, no unbriefed viewer.

## Every building on the drawn ground, 30 Nov

The building file had been cut to an 8 km square round the centre (lon 104.890–104.965, lat 11.525–11.600): 81,153 buildings. Overture has 216,189 on the ground the page draws. `tools/fetch-buildings.py` now fetches all of them and `tools/make-buildings.py` writes 189,258 of them (footprints under 25 m² are left out, as before). `data/buildings.bin` grows from 1.7 MB to 3.9 MB and the page from 4.65 MB to 6.78 MB.

So that a phone copes with 2.3 times the buildings (`render/world.js`, each behind an option the city page sets):

- `lod: metres`. A block of buildings farther than that from the camera is drawn from its first run of triangles alone: every roof and the walls of buildings 18 m and taller. Far ground takes a built-up tone from the footprints, which `addWindowLights` paints into the blue channel of the lights picture. Whole-city view: 0.47 million triangles in place of 4.2 million.
- `lazyBuildings: metres`. Blocks within that distance of the origin are made at start; the other 45 arrive one a frame, nearest first, each with its night lights.
- `K.prepareCity(..., { lazy: true })`. Buildings are tied to their nearest street in slices after start; anything that reads them finishes the rest first.

`node test/touch-load.mjs [url]` prints start-up time and frame rate with the CPU slowed four times.

The shade kernel's walk over its grid sampled the ray every half cell and could skip a cell the ray clipped, naming a farther building as the one casting the shadow. It now steps cell by cell. Sun or shade was right before; `by` is right now, and a day's shade takes 2 ms in place of 9.

## Small streets on the whole drawn ground, 30 Nov

`tools/fetch-streets.mjs` fetches residential, pedestrian, living-street and unclassified ways, parks and places of worship for the terrain grid through Overpass; `tools/make-geo.mjs` joins what lies outside the centre's box to the centre's layer, cut at the box edge on the same grid. Small streets go from 759 km to 1,568 km; the street graph from 19,650 to 31,868 nodes. Royal Palace to Central Market is 1,831 m as before. Buildings within ten minutes by tuk-tuk: from a spot on the east bank, 7,081 where there was no street to start from; from the south-west, 43,436 (34,651 before); from the centre, 41,780, unchanged. `streetsUnder` now counts every class everywhere (main roads inside the centre's box were left out before).

## The real day in front, the simulated storm behind What if, 30 Nov

Her words: "Nothing simulated should be featured if something real (or at least forecasting) is available", and of the traffic dots: "we have that actual data and should use it."

The page has two worlds on one map (`WHAT` in `main.js`):

- **today** (the default): the time bar is today and tomorrow in Phnom Penh (`sun.js` `setEpoch`), opening at now. Air: the median of the PM2.5 sensors that reported in the last three hours (OpenAQ, Measured), else the CAMS air model's hour (Calculated for hours gone, Forecast for hours to come). Rain, temperature, wind, cloud: a weather model's hours (Open-Meteo). River: DHRW's reading or forecast for the day under the bar. Traffic: Mapbox, asked by a tap. Alerts come from these alone: sensors at AQI 101 or more now, the air forecast reaching 101 in the next 24 hours, or 2 mm of rain at 50% or more. On a quiet day there is no alert. `src/touch/today.js`, worker route `/today`, saved copy `data/today.json` (`tools/fetch-today.mjs`).
- **storm**: the simulated Friday and Saturday as before, with its cameras, Face Shield, warnings and tour. Reached by the "What if ›" button in the header, the data-center card, a corner card, or the tour's last step; the header then reads "Simulated storm" with "‹ Today". Switching reopens the page (`?what=storm`). A link made before today's change opens the storm it was made in.

Traffic (`src/touch/flow.js`): since the afternoon of 30 Nov (her word: "Load with page") the page asks Mapbox when it is first seen, four requests, again every 15 minutes while it is open and seen (her word: "Refresh by itself"), and on "Check again". A tab nobody is looking at asks nothing and asks at once when it is seen again with a reading that is due; the share-card picture and the simulated storm ask nothing. During a refresh the roads already drawn stay until every answer is in. A refused or failed ask is tried again 15 minutes later. A reading that was not renewed comes off the map at 16 minutes. One ask is four requests (two runs of corners each way; a request takes up to 25 points) with `annotations=congestion,speed,distance,duration`. Each stretch has its measured speed; dots are slices of travel time, so they bunch where it is slow, and move 12 times faster than life on the right-hand side. The card gives mean speed, against usual, share by congestion and the slowest stretches. Part of an answer is not shown. After 15 minutes the reading comes off the map. The storm's modelled cars now keep right too.

Checks: `test/touch-today.mjs` (44) sets the page's clock to 12:00 on 30 Nov 2026 and answers the live route from the Open-Meteo replies saved that day and a stand-in for Mapbox. The older suites open the storm world (their page servers set `window.__ARUN_MODE`).

First real readings, 30 Nov 12:25: sensors 3.6, 5.9 and 22.2 µg/m³ (median AQI 33, Good), air model AQI 30; 32 °C, no rain; traffic 19 km/h on 127 km of main roads, 12% slower than usual. The simulated Friday shows unhealthy air at the same hour of its own day.

## A tap on each kind of thing, and a plainer face, 30 Nov

On the real day a tap finds what is under the finger (`src/touch/things.js`) and each kind opens a card of its own. In the simulated storm a tap on the ground works as before.

| Tapped | Card | From |
|---|---|---|
| Building | The places inside it, each a link to its page on Psar Phnom Penh; height, floors, footprint; its shadow now; "Look around from here". The roof turns gold. | Overture buildings; Psar Phnom Penh places |
| Street | Its name; share of the stretch in shade for each quarter hour of the day; Mapbox speed near it once traffic was asked for; "How far from here". The stretch is marked. | OpenStreetMap; `src/kernels/shade.js` |
| Park | Name, size, buildings and people within a ten-minute walk | OpenStreetMap; Meta population |
| Place of worship | Name, faith, today's sunrise and sunset with bearings, drawn as two lines; places inside | OpenStreetMap; solar position |
| Pond or lake | How often satellites saw water there; land where water was seen in a quarter or more of clear views turns blue, with the buildings on it (2,831) | JRC Global Surface Water |
| Traffic light | The roads that meet there; Mapbox speeds through it, or a button that asks | OpenStreetMap; Mapbox |
| Bus line | Stops, length, a ride along the line | OpenStreetMap |
| Sky | The sun's height now, its curve for the day, sunrise, highest point, sunset, daylight | Solar position |
| River, corner, landmark, bus stop, data center, gauge label, sensor label | As before | |

The tap walks down the line of sight and takes the first building whose roof is above the line (`world.pickRay`), so a tap on a tower's wall opens the tower and not the street behind it.

Places and names are not in the page file. `tools/make-things.mjs` cuts them into 59 block files (`data/things/<i>_<j>.json`, 2.2 km squares, 4 MB in all): 59,782 of Psar Phnom Penh's 73,337 places that fall on the drawn ground, 2,841 named ways, 22 parks, 64 places of worship. A block is fetched when something in it is first tapped. The one-file copy has no block files; there a building still gives its height and shadow, and says the places load on the web page.

A link carries the new cards: `k=bld|street|park|wat|lake` with `p=x,y`, `k=signal|bus` with `i=`, `k=sky`.

The look:

- Ground: roads drawn with an edge and a fill in three classes (main roads gold, like a paper street map), greener parks, temple grounds in ochre (`paintGround(..., 'city')`).
- The four readings each carry a picture (air, rain, river, traffic) beside the word; the value has the full width.
- The date line says where on the bar the page is: "Now", "Earlier" or "Forecast". Away from now a round "Now" button leads back.
- Every evidence tag ends in "›", the mark the page uses for "opens".
- Corner marks on the real day are small dots for the street photos; the camera beacons belong to the simulated storm.
- Place names stay whole: they move clear of the round buttons and the screen edge.
- The tour has one more step, "Tap anything", which opens the Central Market building.
- The bus ride moves at 110–170 m a second on the map, whatever the line's length.

Checks: `test/touch-things.mjs` (48) taps or opens each kind and compares the card with the block files. `test/touch-today.mjs` has two more (46).


## City packs and the factory, 30 Nov

One engine, one pack per city. `cities/<id>/city.json` (`arun.city.pack.v1`) holds what makes a page that city's page: names in English, Khmer and Thai, the drawn ground and its origin, time zone, camera poses, first labels, the sun's site, the river gauge (a DHRW station code and a marker that is not a surveyed position) or null, the source registry with each licence as the source states it, and the capability inventory: every capability the Phnom Penh page has, with the status expected before a run. `tools/new-pack.mjs` writes a pack; `tools/build-touch.mjs --city <id>` builds `dist/arun-<id>.html` from the pack and `cities/<id>/data/`.

`src/touch/city.js` is the page's one place for those facts (`DATA.city`, and the small `#arun-city` tag for modules that need a value when they load). A page built without a pack has Phnom Penh's values.

`node tools/city-build.mjs --city <id>` runs the adapters in order for the pack's extent, builds the page, runs `test/touch-city.mjs`, and writes `manifest.json` and `receipt.json` (`arun.city.provision.v1`, checked by `tools/validate-city.mjs` for structure and by `test/kernels/city-pack.test.mjs` for every hash). A step that fails is recorded and the run goes on; the receipt lists what is missing. A template pack (`status: template`) gets a receipt of `not_started`.

| Capability | Adapter | A city page has it when |
|---|---|---|
| Buildings | `fetch-buildings.py`, `make-buildings.py` (Overture, DuckDB over the public bucket) | Overture has footprints in the extent |
| Main roads, small streets, parks, places of worship | `fetch-streets.mjs --roads` (Overpass), `make-geo.mjs` | OpenStreetMap has them |
| River and lake outlines | `fetch-water.py` (Overture base theme) | Overture has water polygons |
| Ground heights, satellite water | `fetch-dem.mjs`, `fetch-gsw.mjs`, `make-terrain.mjs` | the tiles cover the extent (worldwide coverage) |
| People | `make-pop.py` (Meta, Cambodia 2020 from HDX) | the city is in Cambodia |
| Traffic lights, places, bus lines, landmark names | `fetch-signals.mjs`, `fetch-places.mjs`, `fetch-landmarks.mjs` | OpenStreetMap has them |
| Street photos | `fetch-panos.mjs` (Mapillary, needs a token in the environment) | Mapillary has panoramas near the junctions |
| River readings, section and forecast | `fetch-dhrw.mjs --days 60` | the pack names a DHRW station |
| Weather and air hours | `fetch-today.mjs` (a saved copy; no live route) | the model answers for the point |
| Names of streets | `make-things.mjs` (no Psar rows outside Phnom Penh) | OpenStreetMap names them |
| Landmark photos and texts, sensors, live route, live traffic | none | a gap in every city but Phnom Penh |

The storm world is computed from the city's own streets and labelled Simulated. The region view reads `data/region.json` (`tools/make-region.mjs`).

## The way between pages, the region, the forecast's range, and one laptop's timings, 30 Nov

Built from the handoff of 30 Nov (`ARUN_Industrialization_Claude_Handoff_2026-11-30`). Her instruction in it: "I did this by myself in 5 days with a macbook and can transfer full capabilities to any city in <24 hours. WTF do i need a datacenter for? And wordlessly highlight the benefit to the datacenter owner for partnering with motdang/hongdam."

| Asked | Now | Where |
|---|---|---|
| A way out of the city page (`site/CITY-CONTRACT.md` item 1) | The ARUN mark is a button: one menu to Observatory, Laboratory, Infrastructure and Evidence. Under `/city/` the links are relative; a copy of the page anywhere else opens the published pages in a new tab | `main.js` WAYS, `menu()`; `index.html` #brand |
| Remember where the person was (item 2) | Before leaving, the address bar takes the view's link and `sessionStorage arun.return` takes it without the clock time and the language (the other pages accept letters, digits and `= & . , % -` there). Back, and the other page's "Back to the city", reopen the same card, minute and camera | `main.js` leaveFor |
| Language (item 3) | A link's `l=`, then `?lang=`, then `localStorage arun.lang`, then the browser. Picking a language stores it; a link's language does not | `main.js` boot, #lang |
| Receipts point at the Evidence page (item 4) | An evidence box has "About this source ›" to `../evidence/#src-<id>` for DHRW, OpenAQ, Open-Meteo, Mapbox, JRC water, GLO-30 heights, OpenStreetMap and Overture. A simulated value has none | `evidence.js` about; `main.js` srcOf |
| A scenario in the link (item 5) | `rise=<metres>` (0 to 14 in steps of 0.5) with `k=water`: the Water card reopens with the river raised, labelled What if | `link.js`; `main.js` viewState, boot |
| Frozen view beside the present | The share box gives the link as made, "This place, now" (same card and camera, no moment, no river record) and a record of what the page showed: each value with its label, the river record's hash, the page's build | `main.js` viewRecord, shareView |
| The river forecast's range | A band round DHRW's three forecast days made from that forecast's own past misses (10th to 90th), drawn as it would have been on the chosen day, with the count of later readings that fell inside on days the band had not seen | `kernels/river.js` errors, range, rangeCheck; `touch/river.js` |
| Out past the city | Pull out past the map's far limit (wheel, pinch or the − key), or use the data-center card or the tour: seven cities where they are, each marked as this page's city, built, or template; a shared service drawn as a dock at the map's edge and marked proposed | `render/world.js` maxDist, onZoomOutLimit; `touch/region.js` |
| The same requests on one node and on eight | One simulated day. Each city switched on sends 6 requests an hour; both sides get the same requests. Slots light up, the queue grows, the numbers are the kernel's. "Stop the service 09–12" runs the same day with a three-hour stop: work in hand waits, each side says when its last result came and when it caught up | `kernels/region.js` (the Laboratory's E19 queue as it is); `touch/region.js` |
| What one laptop does | `data/profile.json`: eleven jobs made of the page's own kernels, timed on one M2 laptop that was in use, and three batches on 1, 2, 4 and 8 workers with identical outputs. Arithmetic for a stated nightly batch sits apart and is labelled Calculated | `tools/profile.mjs`, `test/results/profile/profile.txt` |

The region's arithmetic. `compare(cities, 8)` is the handoff prototype's model carried over without change, and a test checks it is equal to that prototype for one to six cities. The stop is done with E19 itself: the stopped hours do not exist on the service's own clock, so arrivals are moved onto that clock, E19 runs them as an explicit list, and start and end times are moved back. A test checks that nothing starts or finishes inside the stop and that no request's hours of work change. Requests, nodes, slots and hours are assumptions and the page says so on the tag (Simulated ›), which also gives the record.

Numbers at the end of the simulated day (waiting, one node against eight): 1 city 17 / 0; 3 cities 288 / 0; 6 cities 718 / 10. With the stop and 3 cities, eight nodes catch up at 14:25 and one node does not by midnight.

The range at Chaktomuk, tested on the stored record to 30 Nov: 35 of 43 later readings inside at one day ahead, 27 of 41 at two days, 20 of 39 at three. At Kampong Cham: 37 of 43, 35 of 41, 29 of 39. The card shows the counts as they are.

Checks: `node test/touch-industrial.mjs` (63) covers the menu, Back, language, source links, the raised river, the share box and the region at 1366 × 768, 390 × 844, 360 × 640 and 844 × 390, with reduced motion, in three languages. `node test/touch-range.mjs` (26) covers the band. `test/kernels/region.test.mjs` (11), `river-range.test.mjs` (11), `profile.test.mjs` (11). `node test/touch-demo-industrial.mjs` records sixty seconds with no words added.

Not done from the handoff: no shared service runs anywhere (the page works everything out on the device and says the service is a proposal); the Laboratory's other exhibits (E04, E15, E16, E17, E18) are not connected to the city; no real Android phone, no screen reader, no viewer who was not briefed; the Khmer and Thai are a first pass with no native reader.
