# What the city page needs to do to join the platform

Nothing in this change edits the city page: its source was being worked on in another checkout. Until it does the five things below, the platform links into the city and the city does not link back.

Each item is small and none touches the renderer.

1. **A way out.** The brand mark `ARUN` in `#top` becomes one quiet menu: Observatory · Laboratory · Infrastructure · Evidence, each `../<path>/`. No header bar; the map keeps the whole screen. Labels are in `site/routes.mjs` (`label.en / km / th`).

2. **Remember where the person was.** Before following one of those links, call `history.replaceState(history.state, '', encodeView(viewState()))` and `sessionStorage.setItem('arun.return', encodeView(viewState()))`. Back then reopens the same minute, camera and card (the page already restores from `#v=1&…`), and the platform page shows “Back to the city”. The platform accepts only a value matching `^#v=1&[\w=&.,%-]{1,300}$`.

3. **Language.** Read `localStorage arun.lang` after the link's `l=` and `?lang=`, before `navigator.language`; write it when the person picks a language. A shared link's `l=` shows that language without overwriting the stored choice.

4. **Receipts point at the Evidence page.** In `src/touch/evidence.js`, an evidence box gains one link, “About this source”, to `../evidence/#src-<id>`: `dhrw`, `openaq`, `openmeteo`, `mapbox`, `mapillary`, `osm`, `overture`, `glo30`, `gsw`, `hrsl`, `commons`.

5. **A scenario in the link.** `link.js` gains `rise=<metres>` for the Water card's raised river (`w` is taken: it names the world, today or storm), clamped to the slider's 0–14 in steps of 0.5, and the card reopens with it. The front door's “What if the river rose?” then opens the scenario itself, labelled What if. Today it opens the Water card with the slider at 0.

Not asked for: any link from a city card to a Laboratory exhibit as “how this works”. No exhibit runs the city page's model (`src/taxonomy.js`, `same: false` for all 21), so such a link would say more than is true. The Evidence page's Methods section is the place to send people.

After the change, add to `test/site/run.mjs`: leave the city for the Observatory, press Back, and find the same card, minute and camera.
