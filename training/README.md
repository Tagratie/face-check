# How the rating was made

A large network (the teacher) learns from human ratings to describe faces: age, weight, grooming, how rested they look and more. A small network copies it and runs in the browser.
You need Python 3.12 with PyTorch, an NVIDIA graphics card with 8 GB or more, and about 40 GB of disk space. The scripts read and write `../data` and `../models`.

The network on the site was stopped after about a third of the planned training. The rating itself is put together by hand from its answers:

1. **Closeness to a clear 10.** The extra outputs `likeM` and `likeW` are plain averages, not training: the teacher's view of example faces minus its view of ordinary people, scaled by how much everyday faces vary. The examples are about 80 people known for their looks and one woman and one man picked by the person who made this page. For women that one example has half of the weight, for men 5%. With half of the weight on one man, everyone who looked a bit like him got a very high number. For women 40% of it is built the same way from the small network's own view. The second network below then takes over for men and adds its part for women.
2. **Man or woman.** The extra output `male`. The first version was often unsure with young men and then compared them with women.
3. **The parts.** `norms.js` says what is usual. Which direction looks good was set by hand. How much a part counts is 30% set by hand and 70% how much good-looking and ordinary people differ in it. All parts together are a third of the number.
4. **The scale.** Set by hand so that everyday faces fill the whole range from 1 to 10. It is the same for women and men.

How attractive raters find a face (`look`, `impression`) was part of earlier versions. It no longer counts.

The extra outputs are new rows of the network's last layer, fitted by least squares to the teacher's answers on 37,800 faces. `likeM` uses only the men among them and `likeW` only the women, and young people count four times. The network itself was not trained again.
Two things were then taken out of these rows: what only comes from a worse camera, another background, a smile or a turned head (measured on photos of the same people), and what only makes a face look more masculine or more feminine.
The same faces cut out, lit and photographed a little differently also show which inner values of the network only wobble by chance. Those count less, so two photos of the same person end up closer together.

## The second network
The small network copied the teacher too loosely for men: on men it had never seen, its `likeM` went together with the teacher's only with r = 0.57 to 0.60. That gave some ordinary faces an 8. So `second.onnx` answers the same question again. It is Meta's [PE-Core small](https://huggingface.co/facebook/PE-Core-S16-384) (Apache License 2.0) at 384 pixels. It was not trained here. Only the last step is new: two rows for its 384 values, fitted by least squares to the teacher's closeness.

- **Men:** fitted on 20,700 everyday men, young men counting four times. It reaches r = 0.67 and replaces the first network's `likeM`.
- **Women:** fitted on 18,600 everyday women. The one woman picked by the person who made this page has three quarters of the weight in it. It gets 35% of the say, the first network's `likeW` keeps 65%. That told actresses known for their looks from others better than either share alone (0.95 instead of 0.91), and two photos of the same woman stay as close together as before.

What comes only from a masculine look, an open mouth or a poor phone camera was taken out of both rows.
In the browser it gets the same four cut-outs of 224 pixels as the first network and enlarges them itself. Its weights are stored in 8 bits, which moves the answers by 0.02 (men) and 0.05 (women) of the usual spread.

## Data
| What | Used for | Licence |
|---|---|---|
| [One Million Impressions](https://github.com/jcpeterson/omi): 1,004 generated faces, each rated by about 37 people per question | The human ratings | CC BY-NC-SA 4.0 |
| [Flickr-Faces-HQ](https://github.com/NVlabs/ffhq-dataset) | Everyday faces, mostly from the front | CC BY-NC-SA 4.0 |
| [Open Images](https://storage.googleapis.com/openimages/web/index.html) | Everyday faces at every angle | Photos CC BY 2.0, annotations CC BY 4.0 |
| [Synthetic Faces High Quality](https://github.com/SelfishGene/SFHQ-dataset) | More variety | MIT |
| [Face Research Lab London Set](https://figshare.com/articles/dataset/Face_Research_Lab_London_Set/5047666): 102 people from five angles, rated by 2,500 people | Checking, choosing between versions that were made by hand, and measuring what a smile and a turned head change. Never training | CC BY 4.0 |

Only OMI has human ratings. The other faces get their labels from the teacher.

## Steps
1. `embed.py`, `label.py`: find every face, cut it out upright and store the teacher's view of it (CLIP ViT-L/14 at 336 pixels). `label.py` also packs the small crops for training.
2. `kid.py`: child or grown-up, learned from Open Images' own labels (boy, girl, man, woman). Children are left out of everything that follows, and the page refuses to rate them.
3. `look.py`: the target. How good-looking people find a face, compared with everyday people of the same apparent age and gender. The averages of all backgrounds are levelled, and so is the effect of a turned head.
4. `crops.py`, `measure.mjs`, `parts.py`: measure 20,000 faces with the page's own code, then learn to estimate those measurements from any angle.
5. `fresh.py`: rested or tired, without the effect of smiling, age and gender.
6. `train.py`: the small network copies all of that. It also learns which way up a picture is.
7. `check.py`: compares it with the 2,500 London raters, from every angle.
8. `student.py`, `scale.py`: run it on everyday faces it has never seen. The scale from `scale.py` was later replaced by the one described above.
9. `norms.py`: what everyday faces measure at each head turn. Writes `norms.js`. The directions and weights of the parts were then set by hand.
10. `export.py`: the file for the browser. The extra outputs are added here, from `../data/rows.npz`.

## Known limits
The examples are the taste of one person. The network also learned to describe faces from human ratings, so some habits and prejudices of the raters can still be in it. At the same age, the averages of different backgrounds differ by up to about 1 point.
The raters took part online and don't stand for the whole world, and two thirds of the 102 people from London were white.
