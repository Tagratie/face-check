# Face Check

Double-click `Start Face Check.bat`. It opens http://localhost:8765 in your browser. Close the black window to stop it.

- `app/` is the whole site. It is static, so it can go on any https host (cameras need https away from localhost).
- `app/engine.js` geometry, `app/skin.js` pixel measures, `app/score.js` averages, limits, weights, wording and tips.
- Tracking: MediaPipe Face Landmarker 0.10.21 (Apache 2.0), bundled in `app/vendor`. Runs in the browser, photos never leave it.

## Where the averages come from
513 frontal official portraits of US members of Congress (public domain), aggregate values only. The images are not kept.
That set is mostly older and mostly white. Swap in a broader one with `node tests/calibrate.mjs <folder of jpgs>` and update `mid` / `sd` in `score.js`.
Puffiness is a guess from lower-face fullness and eye openness, not a measurement of fluid.

## Tests
`node tests/ui.mjs <folder of jpg portraits> <output folder>` (headless Edge). Needs `neutral.txt` next to the portrait folder,
written by `node tests/calibrate.mjs <folder> <path to neutral.txt>`.

## Putting it online
Push this folder to a public GitHub repository, branch `main`, with Settings > Pages > Source set to "GitHub Actions".
`.github/workflows/pages.yml` then publishes only `app/`. Any other static https host works too: upload the contents of `app/`.
