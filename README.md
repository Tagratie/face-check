# Face Check

Live: https://tagratie.github.io/face-check/

Double-click `Start Face Check.bat` to run it on this PC. It opens http://localhost:8765 in your browser. Close the black window to stop it.

## How a photo gets its number
1. `app/vision.js` finds every face with YuNet, at any angle, tilt and size, and turns the main one upright.
2. The rating network `app/vendor/rater.onnx` looks at the whole face. It says how close it comes to example faces that count as a clear 10, and whether to compare it with men or with women. If it picks the wrong one, there is a switch next to the number. A second network, `app/vendor/second.onnx`, looks closer. For men it has the last word on that, for women it has 35% of the say. It runs in its own thread (`app/second.js`) while the scan animation plays. If a device can't run it, the first network's answer stays.
3. `app/engine.js` and `app/skin.js` measure 27 parts from MediaPipe's 478 points. A photo is measured twice, once mirrored, and the average counts. From the side only some of them can be measured.
4. `app/score.js` puts the total together: two thirds the whole face, one third all parts, each scored by how good it looks. It also picks the words and tips. `app/norms.js` holds what is usual at each head turn, and the scale.

The scale uses the whole range from 1 to 10. Men are compared with men and women with women. Age is not taken into account. A serious face loses nothing against a smiling one, a turned head nothing against a front view, and a worse camera or another background hardly changes the number. The example faces and the scale follow the taste of the person who made this page. What human raters think of a face is not part of the number.

### Odd pictures
A picture that caught an odd moment gets a very low number, however good the face looks: the mouth open without a smile, both eyes shut, or the camera far below the face. `odd` in `app/score.js` works that out from what MediaPipe says about the expression and the head. Laughing and slightly parted lips lose nothing. The page says why the number is low, and a normal picture is then the first fix under Potential. About 4% of everyday photos lose something, about 1% a lot.

### Potential
The same sum once more, with everything better that a person can change without surgery (`FIX` in `app/score.js`): care, sleep, puffiness, skin, brows, a leaner face, beard or lip liner. How far each one moves is limited. For care, sleep and skin it is about twice what the same people differ from photo to photo, for brows, lips and beard the two or three millimetres they add. The whole face only moves with a leaner face, because nothing else changed it measurably on several photos of the same people. Nobody with an average or lean face is told to lose weight. The number plus the listed fixes is always exactly the potential.

## The page
`app/fx.js` draws the start page: the 3D face, the dust and the light. `app/scan.js` is the black screen while a photo is analysed. `app/card.js` draws the picture that Export saves: the face, the number next to it, the areas below. None of them changes a number. `?calm` in the address turns all motion off, for the tests.

Everything runs in the browser. Photos never leave the device. The site is static, so any https host works.

## How good it is
| Check | Women | Men |
|---|---|---|
| Telling actors known for their looks from other actors, in TV series the examples don't come from (1 is perfect, 0.5 is guessing) | 0.92 | 0.89 |
| Agreement with 2,500 human raters on 102 people (1 is perfect, 0 is guessing). Only a check, the number doesn't try to match them | 0.74 | 0.65 |

Two photos of the same person usually differ by about 0.6 points, more if years lie between them. Smiling changes the number by about 0.4. Turning the head to the half side changes it by about 0.4 for women and 0.7 for men. For men the hair counts too, so a photo that cuts it off can be far off. The page says so when that happens.

Everyday photos of grown-ups: 24% get less than 3, 28% get 7 or more, 1% get 9 or more. The head turn hardly changes these shares.
At the same age, the averages of different backgrounds still differ by up to about 1 point. About 6% of women are compared with men by mistake, and about 1% of men with women (4% of men under 30).

## How it was made
See `training/README.md`.

## Tests
`node tests/ui.mjs <folder with front.jpg, turned.jpg, side.jpg, child.jpg> <output folder> [sub]` drives the real page in headless Edge.
All other pictures (sideways, tilted, tiny, dark, blurred, mouth open, two people) are made from those. `sub` serves the site from a subfolder, like GitHub Pages does.

## Putting it online
Push to `main`. `.github/workflows/pages.yml` publishes only `app/`.

## Licences
The code has no licence of its own. The rating network, the added outputs of the second network and `norms.js` are CC BY-NC-SA 4.0, because they were learned from data under that licence: no commercial use. The second network itself is PE-Core small by Meta, Apache License 2.0.
All sources and the licences of the libraries are listed on the privacy page (`app/privacy.html`).
