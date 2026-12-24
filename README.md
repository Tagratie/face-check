# Face Check

Live: https://tagratie.github.io/face-check/

Double-click `Start Face Check.bat` to run it on this PC. It opens http://localhost:8765 in your browser. Close the black window to stop it.

## How a photo gets its number
1. `app/vision.js` finds every face with YuNet, at any angle, tilt and size, and turns the main one upright.
2. The rating network `app/vendor/rater.onnx` looks at the whole face. It says how people would rate it, how close it comes to example faces that count as a clear 10, and whether to compare it with men or with women. If it picks the wrong one, there is a switch under the number.
3. `app/engine.js` and `app/skin.js` measure 27 parts from MediaPipe's 478 points. From the side only some of them can be measured.
4. `app/score.js` puts the total together: 70 to 80% the whole face, 20 to 30% all parts, each scored by how good it looks. It also picks the words and tips. `app/norms.js` holds what is usual at each head turn, and the scale.

The scale uses the whole range from 1 to 10. Men are compared with men and women with women. Age is not taken into account. A serious face loses nothing against a smiling one, and a worse camera or another background hardly changes the number. The example faces and the scale follow the taste of the person who made this page.

Everything runs in the browser. Photos never leave the device. The site is static, so any https host works.

## How good it is
Agreement with 2,500 human raters on 102 people the network had never seen (1 is perfect, 0 is guessing):

| View | Women | Men |
|---|---|---|
| Front, total | 0.75 | 0.79 |
| Front, whole face only | 0.73 | 0.78 |
| Half side, whole face only | 0.71 | 0.66 |
| Side, whole face only | 0.67 | 0.59 |

Everyday photos of grown-ups: 25% get less than 3, 26% get 7 or more, 2.5% get 9 or more. The head turn does not change these shares.
At the same age, the averages of different backgrounds still differ by up to about 1 point. About 7% of women are compared with men by mistake, and about 1% of men with women (4% of men under 30).

## How it was made
See `training/README.md`.

## Tests
`node tests/ui.mjs <folder with front.jpg, turned.jpg, side.jpg, child.jpg> <output folder> [sub]` drives the real page in headless Edge.
All other pictures (sideways, tilted, tiny, dark, blurred, two people) are made from those. `sub` serves the site from a subfolder, like GitHub Pages does.

## Putting it online
Push to `main`. `.github/workflows/pages.yml` publishes only `app/`.

## Licences
The code has no licence of its own. The rating network and `norms.js` are CC BY-NC-SA 4.0, because they were learned from data under that licence: no commercial use.
All sources and the licences of the libraries are listed on the privacy page (`app/privacy.html`).
