# Beirut Wreck

A car wrecking game for the browser, set in the streets of Gemmayzeh and Mar Mikhael in Beirut. Ram the other drivers, collect tokens, repair when you can afford it, and be the last car running.

This is step 1, "prove the fun": two long parallel streets (Gouraud and Armenia, and the Charles Helou highway) with side streets, a delivery scooter and ten cars (old taxi, fancy car, small SUV, small white hatchback, boxy 1980s saloon, worn minibus, mountain bus, army Hummer, yellow tow truck, painted truck), rounds of up to ten cars (you and nine computer drivers, fewer in the settings), crash damage, tokens, ramps and two repair shops.

At zero health a car is not out yet: it burns, still drives and hits harder for up to half a minute, unless it reaches a repair shop first. After 7 minutes the shops close and every hit hurts 50% more, so matches always end.

## Play it on your computer

The game is a plain web page, but browsers only load it from a web server. From this folder:

    npx serve public

Then open the address it prints. Or `python3 -m http.server -d public`.

| Key | Does |
| --- | --- |
| W A S D or arrows | drive |
| Space | handbrake |
| Shift | superpower |
| E | fill your superpower now for 3 tokens |
| R | unstick the car |
| C, Q, M, P, H | camera, look back, sound, pause, horn |

Gamepads work too. On a phone, the left thumb steers and the right thumb drives (`view/touch.js`, `view/device.js`). Test it with `PHONE=1 node tests/shot.mjs tests/phone.mjs`.

## Where things are

- `public/src/sim/` the rules: driving, crashes, computer drivers, the match. No graphics in here, so the same code can run on a server for online play later. Car numbers are in `cars.js`, match rules at the top of `match.js`.
- `public/src/view/` what you see and hear: city, car models, effects, sound, camera, display. Every texture, model and sound is made in code.
- `public/src/data/city.js` the street plan, made by `tools/build_city.py`.
- `public/vendor/` three.js r180 (MIT licence).

## Playing online

`npm install`, then `npm start`, serves the game with its rooms on port 8080. The same pages without this server (the single-player link) simply do not show the "Play online" button.

- `server/room.js` is one room: who is in it, and the real match. It runs `sim/` 63 steps a second and sends the cars every third step. `server/index.js` hands out the files and guards the door (limits per address, no other websites).
- `public/src/net/mirror.js` is the match as one browser sees it. It looks like any other match to `view/`, drives all cars ahead of the server with the same physics (`handle`, `knock`, `tug` in `sim/match.js`), starts again from every server message and lets the difference fade out. Dents, health, bolts and wrecks only ever come from the server.
- `public/src/net/wire.js` lists everything that travels. **When you add a power:** put what it does to the driving into `handle()`, add new fields of a car that `handle()` or the screen needs to `CARF`, and new lists of loose things to `LISTS`. Report effects as events.
- Somebody who loses the connection keeps their car for 90 seconds while a computer driver holds the wheel. Who opens the link in the middle of a round gets the car of a computer driver, unless they were already in that round: then they get their own car back, or wait in the room if it is wrecked.
- A room is private (only with the link) or public (in the list everybody sees, the host is whoever came first, and the next in line takes over when they leave; only the host starts the round, the others say when they are ready). `server/words.js` keeps the plainest insults out of public names; the host can remove people.
- Tests: `node tests/rooms.mjs` (joining, leaving, coming back and the list, 10 s), `node tests/round.mjs` (a whole round, every screen must agree, 20 s), `node tests/online.mjs 10 40 60 25 250` (ten friends; seconds, delay, jitter and stalls in ms), `node tests/friends.mjs` (two real pages, one on a phone, about 100 s).

### The game as an app

Pages from the online server can be installed (Android, iPhone, computers) and start without internet. `public/app.webmanifest` describes the app, `view/install.js` has the button and the steps for Safari, and `node tests/shot.mjs tests/icon.mjs` draws the icons.

- `public/sw.js` keeps the files on the device. Every start asks the server for `/files.json` (a fingerprint of every file, made when the server starts) and loads only what changed, so nobody stays on an old version. There is no version number to raise. Files in `public/` are found by themselves.
- A page that was left open loads the new version when it is looked at again in the menu. The server refuses an old page (`why: 'old'`), which then loads itself again.
- An installed game can come back with an empty bar on top after it was closed; a tap then asks for the full screen again (`wide()` and below it in `view/main.js`, test: `PHONE=1 W=885 H=357 node tests/shot.mjs tests/bar.mjs`).
- Never rename `sw.js`: installed games look for it there. Test: `node tests/app.mjs` (a minute).

### Putting it online

1. At [Hetzner Cloud](https://console.hetzner.cloud) make a server: a place in Germany, Ubuntu 26.04, the smallest shared plan (1 CPU and 1 GB are enough for several full rooms).
2. Paste the contents of `deploy/cloud-config.yaml` into the field "Cloud config" and create it.
3. After about five minutes the game answers at the server's number with dashes, for example `https://203-0-113-7.sslip.io`. With a domain of your own: add A records for `@` and `www` with the server's number at the place that sold it, and write the name after `DOMAIN` in `deploy/compose.yaml`. The server takes it from `main` by itself, and the first address keeps working.

The server looks for a new version of `main` every five minutes and takes it as soon as nobody is playing.

## The map

The streets inside the green zone (George Haddad Avenue to the river, Charles Helou Avenue to Gouraud and Armenia Street) are the real ones at real size: plan, names, widths, bridges, ramps, underpasses and ground heights. `tools/build_map.py` writes `public/src/data/city.js` from Overture Maps extracts and terrain tiles; do not edit that file by hand. Streets that leave the zone continue on their real course until they meet the map again; a few links under 30 m, the turning circles of real dead ends and the turning places where the river bridges close are invented. Most building heights are typical values and the repair shops are invented.

- `sim/ground.js`: street heights, bridges and underpasses. `sim/world.js`: collisions on every level.
- `view/roads.js`: lines, crossings, barriers, gantries, name plates. `view/bridges.js`: everything on another level. `view/pack.js`: small vertices, so that the whole map fits in memory.

## Graphics settings

Fastest (-1), Light (0), Balanced (1) and Rich (2), stored as `bw-q2`. `guess()` in `view/device.js` picks the first one from the name of the graphics chip. `pace()` in `view/main.js` measures the menu for two seconds and goes down a setting when it is slow; `adapt()` does the same during a round, after it has lowered sharpness and view distance.

- `view/lean.js` is Fastest: shorter light sums (in shader code: `#ifdef ${LEAN}`), city shadows drawn once every 16 m, one step to the screen. When you write a new material with many texture lookups, give it a short version there too.
- `node tests/shot.mjs tests/slow.mjs` with `PHONE=1` plays pretended frame times and checks that slow phones go down and fast ones do not.

## Tests

`node tests/roads.mjs` looks for walls, trees, narrow places and dead ends on every street and bridge, and for bridge parapets that stick out into the mouth of a street (`APRON` and `FLAT` in `sim/ground.js` keep the foot of a bridge level there); `node tests/drive.mjs taxi` (or `bus 0 2` for half of it) drives every street both ways. `node tests/shot.mjs tests/drawn.mjs` compares the picture with the collisions: walls, fences and houses drawn where cars can drive. Run all three after every change to the map, the houses or the port. `node tests/decks.mjs` drives every bridge and underpass both ways. `node tests/coins.mjs` checks that every street and bridge has a bolt nearby and that every hiding place can be reached. `node tests/shot.mjs tests/underpass.mjs` checks that no pavement and no sea hangs in the underpasses. `node tests/shot.mjs tests/watch.mjs` loses on purpose and watches the rest. `node tests/shot.mjs tests/leave.mjs` (also with `PHONE=1`) checks that every way out of a round asks first (`view/back.js` catches the Back button). `node tests/shot.mjs tests/sky.mjs` starts every sky. `node tests/shot.mjs tests/price.mjs` (also with `PHONE=1`) checks the repair price on the screen. `node tests/shot.mjs tests/sound.mjs` listens after losing, pausing and changing the car. `PHONE=1 W=435 H=200 node tests/shot.mjs tests/black.mjs` puts broken pixels into the picture and checks that they do not turn it black (`view/solid.js`).


    npm install
    npm run robots      # 100 matches between computer drivers: balance, match length, stuck cars
    npm run handling    # how each car accelerates, brakes and turns
    npm run play        # plays the real page in headless Chrome (set CHROME to your Chrome program)


## Buildings

- `tools/build_skyline.py` writes `public/src/data/skyline.js`: heights and red roofs for every house in the game, and plain outlines of the city around it.
- `tools/bake/` models every piece of a facade (arches, shutters, shop fronts, balconies' doors, bare sides) as real geometry, and renders it once with soft shadows into `public/facades/*.webp`. `node tools/bake/bake.mjs` renders all pieces (about 8 minutes); add names to render only some, as a test, into `shots/`. The list of pieces is `public/src/view/modules.js`.
- `public/src/view/skin.js` draws a whole column of windows as one rectangle. The shader picks another variant, paint, open or closed shutters, wear and lit windows for every window.
- `public/src/view/houses.js` decides what each house is (`character()`): old and worn, renovated, or modern, by its height, roof and street. `KNOWN` holds the real buildings. Balconies, cornices, brackets and shops are real geometry near the camera.
- `public/src/view/places.js` has the mosque and the stairs.
## Credits

Street plan and building outlines © OpenStreetMap contributors, with footprints by Microsoft, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/), via [Overture Maps Foundation](https://overturemaps.org). Everything in the game may be used in a game that is sold, as long as these credits stay in the game (Controls sheet) and `public/src/data/` stays available under the same license. Tower heights are mapped in OpenStreetMap or published for that building; the other building heights are typical values chosen by `typical()` in `tools/build_skyline.py`, not measurements. Until January 2027 they came from a data set for non-commercial use only (GlobalBuildingAtlas, CC BY-NC 4.0): do not take heights from old versions. Ground heights: Mapzen terrain tiles (SRTM, NASA and USGS). Red tile roofs were found in Copernicus Sentinel-2 pictures (contains modified Copernicus Sentinel data). House fronts are invented, except for a few modelled by hand after photos. Real places of worship appear only as scenery.

## How damage works

- `view/street.js` builds the road surface, pavements, poles, cables and litter; it was modelled after photos of Gemmayzeh and Mar Mikhael.
- `view/frame.js`: each car has a lattice of 275 nodes joined by beams. A crash pushes the true shape of the obstacle (wall, lamp post, other car) into it; beams bend for good and snap when overstretched. All panels are skinned to the lattice.
- `view/sky.js` is the time of day and the weather: colours per hour, sun, moon, clouds, rain, power cuts. Street lamps are one small picture of the whole city that every lit material reads; headlights are a short loop in the same place.
- `view/garage.js` holds the ten cars (the delivery scooter is in `view/bike.js`), built with `view/sculpt.js` (a body is a formula; windows, doors and arches are cut out of its skin) and painted by `view/paintwork.js` (livery, dirt, rust).
- `view/carskin.js`: the bending itself runs on the graphics card. One small data texture per car holds the node positions and how each panel hangs; a car is a handful of meshes, with a rough copy for shadows and distance. Dents ease in over a fraction of a second.
- `view/carmodels.js`: `panels()` cuts each body into nose, tail, fenders and quarters and adds a core, radiator and battery behind them; `BREAK` lists when each part falls off.
- `sim/match.js`: `c.broken` holds breakdowns (radiator, gearbox, steering, exhaust) and `step` applies what they do to the driving. Looks never feed back into the rules.
