# How the rating was made

A large network (the teacher) learns from real human ratings how people judge faces. A small network copies it and runs in the browser.
You need Python 3.12 with PyTorch, an NVIDIA graphics card with 8 GB or more, and about 40 GB of disk space. The scripts read and write `../data` and `../models`.

The network on the site was stopped after about a third of the planned training. The rating itself is put together by hand from its answers:

1. **What raters say.** The extra output `impression`: how attractive people find a face, on one scale for everybody. It replaces `look`, which compared a face with people of the same apparent age.
2. **Closeness to a clear 10.** The extra outputs `likeM` and `likeW` are plain averages, not training: the teacher's view of example faces minus its view of ordinary people, scaled by how much everyday faces vary. Half of the weight has two people picked by the person who made this page, the other half has about 80 other people known for their looks. Built from the small network's own view, this half could not tell ordinary men apart well, so now most of it comes from the teacher.
3. **Man or woman.** The extra output `male`. The first version was often unsure with young men and then compared them with women.
4. **The parts.** `norms.js` says what is usual. Which direction looks good, and how much a part counts, was set by hand after checking it against the London raters.
5. **The scale.** Set by hand so that everyday faces fill the whole range from 1 to 10. Men have their own top end.

The extra outputs are new rows of the network's last layer, fitted by least squares to the teacher's answers on 37,800 faces. `likeM` uses only the men among them, and young men count four times. The network itself was not trained again.
Two things were then taken out of these rows: what only comes from a worse camera or another background (measured on the same faces with changed photos), and what only makes a man look more masculine.

## Data
| What | Used for | Licence |
|---|---|---|
| [One Million Impressions](https://github.com/jcpeterson/omi): 1,004 generated faces, each rated by about 37 people per question | The human ratings | CC BY-NC-SA 4.0 |
| [Flickr-Faces-HQ](https://github.com/NVlabs/ffhq-dataset) | Everyday faces, mostly from the front | CC BY-NC-SA 4.0 |
| [Open Images](https://storage.googleapis.com/openimages/web/index.html) | Everyday faces at every angle | Photos CC BY 2.0, annotations CC BY 4.0 |
| [Synthetic Faces High Quality](https://github.com/SelfishGene/SFHQ-dataset) | More variety | MIT |
| [Face Research Lab London Set](https://figshare.com/articles/dataset/Face_Research_Lab_London_Set/5047666): 102 people from five angles, rated by 2,500 people | Checking, and choosing between versions that were made by hand. Never training | CC BY 4.0 |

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
Ratings carry the habits and prejudices of the raters. Levelling the averages of all backgrounds removes some of that, not all of it.
The raters took part online and don't stand for the whole world, and two thirds of the 102 people from London were white.
