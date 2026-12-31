# BiBis Wreck

A car wrecking game for the browser, set in a block of downtown Beirut. Ram the other drivers, collect tokens, repair when you can afford it, and be the last car running.

This is step 1, "prove the fun": one block, three cars, computer drivers, crash damage, tokens and one repair shop.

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

Gamepads work too.

## Where things are

- `public/src/sim/` the rules: driving, crashes, computer drivers, the match. No graphics in here, so the same code can run on a server for online play later. Car numbers are in `cars.js`, match rules at the top of `match.js`.
- `public/src/view/` what you see and hear: city, car models, effects, sound, camera, display. Every texture, model and sound is made in code.
- `public/src/data/city.js` the street plan, made by `tools/build_city.py`.
- `public/vendor/` three.js r180 (MIT licence).

## Tests

    npm install
    npm run robots      # 100 matches between computer drivers: balance, match length, stuck cars
    npm run handling    # how each car accelerates, brakes and turns
    npm run play        # plays the real page in headless Chrome (set CHROME to your Chrome program)

## Credits

Street plan and building outlines © OpenStreetMap contributors, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/), via [Overture Maps Foundation](https://overturemaps.org). Building heights and facades are invented. Real places of worship appear only as scenery.
