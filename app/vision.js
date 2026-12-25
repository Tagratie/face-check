// Finds faces at any angle and size, cuts them out upright, and runs the rating network.
// training/common.py does exactly the same steps, so change both together.
import * as ort from './vendor/ort/ort.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let finder, rater, closely;
const SHARE = .35; // how much of the say the second network has on women, tested best
export async function loadNets({ wasm, find, rate, second }) {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.logLevel = 'error';
  const make = b => ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const own = thread(wasm, second).then(f => { closely = f; }, e => console.warn('The second network did not start, the first one rates alone.', e));
  finder = await make(find); rater = await make(rate); await own;
}
// Starts second.js in its own thread. Gives back a function: cut-outs of a face in, how close it comes to the examples out.
async function thread(wasm, model) {
  const w = new Worker(new URL('./second.js', import.meta.url), { type: 'module' }), wait = new Map(); let n = 0;
  w.onmessage = ({ data: { id, v, error } }) => { const [ok, no] = wait.get(id); wait.delete(id); if (error) no(Error(error)); else ok(v); };
  w.onerror = e => { for (const [, no] of wait.values()) no(e); wait.clear(); };
  const ask = m => new Promise((ok, no) => { wait.set(++n, [ok, no]); w.postMessage({ ...m, id: n }); });
  await ask({ wasm, model }); return views => ask({ views });
}

// ---------- pixels ----------
export const pixels = canvas => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
// Reads a W x H patch: o is its top left corner, u one patch pixel to the right, v one patch pixel down (all in picture
// pixels). Averages several samples when shrinking, repeats the edge outside the picture. Same result in every browser.
function patch(img, [ox, oy], [ux, uy], [vx, vy], W, H, put) {
  const { data, width: w, height: h } = img, k = Math.max(Math.hypot(ux, uy), Math.hypot(vx, vy)), n = k < 1.5 ? 1 : Math.min(10, Math.round(k)), q = 1/(n*n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let R = 0, G = 0, B = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = x+(i+.5)/n, b = y+(j+.5)/n, X = clamp(ox+a*ux+b*vx-.5, 0, w-1), Y = clamp(oy+a*uy+b*vy-.5, 0, h-1);
      const x0 = X|0, y0 = Y|0, fx = X-x0, fy = Y-y0, A = (y0*w+x0)*4, dx = x0 < w-1 ? 4 : 0, dy = y0 < h-1 ? w*4 : 0;
      const p = (1-fx)*(1-fy), r = fx*(1-fy), s = (1-fx)*fy, t = fx*fy;
      R += data[A]*p + data[A+dx]*r + data[A+dy]*s + data[A+dx+dy]*t;
      G += data[A+1]*p + data[A+dx+1]*r + data[A+dy+1]*s + data[A+dx+dy+1]*t;
      B += data[A+2]*p + data[A+dx+2]*r + data[A+dy+2]*s + data[A+dx+dy+2]*t;
    }
    put(y*W+x, R*q, G*q, B*q);
  }
}

// ---------- finding faces (YuNet) ----------
// A face is { score, box: [x, y, w, h], p: [eye, eye, nose, mouth corner, mouth corner] } in picture pixels, image-left first.
async function find(img, side, thr) {
  const k = side/Math.max(img.width, img.height), w = Math.max(1, Math.round(img.width*k)), h = Math.max(1, Math.round(img.height*k));
  const W = Math.ceil(w/32)*32, H = Math.ceil(h/32)*32, t = new Float32Array(3*W*H), N = W*H, sx = img.width/w, sy = img.height/h;
  patch(img, [0, 0], [sx, 0], [0, sy], w, h, (i, r, g, b) => { const o = (i/w|0)*W + i%w; t[o] = b; t[o+N] = g; t[o+2*N] = r; });
  const out = await finder.run({ [finder.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, H, W]) }), L = [];
  for (const s of [8, 16, 32]) {
    const c = out['cls_'+s].data, o = out['obj_'+s].data, b = out['bbox_'+s].data, q = out['kps_'+s].data, n = W/s;
    for (let i = 0; i < c.length; i++) {
      const score = Math.sqrt(clamp(c[i], 0, 1)*clamp(o[i], 0, 1)); if (score < thr) continue;
      const gx = i%n, gy = i/n|0, cx = (gx+b[i*4])*s, cy = (gy+b[i*4+1])*s, bw = Math.exp(b[i*4+2])*s, bh = Math.exp(b[i*4+3])*s;
      L.push({ score, box: [(cx-bw/2)*sx, (cy-bh/2)*sy, bw*sx, bh*sy], p: [0, 1, 2, 3, 4].map(j => [(q[i*10+j*2]+gx)*s*sx, (q[i*10+j*2+1]+gy)*s*sy]) });
    }
  }
  L.sort((a, b) => b.score-a.score); const keep = [];
  for (const a of L) if (!keep.some(b => overlap(a.box, b.box) > .3)) keep.push(a);
  return keep;
}
function overlap(a, b) {
  const x = Math.max(0, Math.min(a[0]+a[2], b[0]+b[2])-Math.max(a[0], b[0])), y = Math.max(0, Math.min(a[1]+a[3], b[1]+b[3])-Math.max(a[1], b[1])), i = x*y;
  return i/(a[2]*a[3]+b[2]*b[3]-i);
}
function turned(canvas, quarter) {
  const c = document.createElement('canvas'), odd = quarter%2; c.width = odd ? canvas.height : canvas.width; c.height = odd ? canvas.width : canvas.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.translate(c.width/2, c.height/2); g.rotate(quarter*Math.PI/2); g.drawImage(canvas, -canvas.width/2, -canvas.height/2); return c;
}
// Cuts out one face with plenty of room around it, to look at it separately.
export function cut(canvas, f) {
  const [x, y, w, h] = f.box, R = Math.max(w, h)*1.6, X = clamp(Math.floor(x+w/2-R), 0, canvas.width-1), Y = clamp(Math.floor(y+h/2-R), 0, canvas.height-1), c = document.createElement('canvas');
  c.width = Math.max(1, Math.min(canvas.width-X, Math.ceil(2*R))); c.height = Math.max(1, Math.min(canvas.height-Y, Math.ceil(2*R))); c.getContext('2d', { willReadFrequently: true }).drawImage(canvas, -X, -Y); return c;
}
// How far a face leans, in degrees: 0 is upright.
const lean = f => { const e = mid(f.p[0], f.p[1]), m = mid(f.p[3], f.p[4]); return Math.abs(Math.atan2(m[0]-e[0], m[1]-e[1])*180/Math.PI); };
// Every face in a picture, biggest first. Copes with close-ups, tiny faces, and pictures lying on their side or head.
// Returns the picture too, because a sideways one is turned upright. quick: one pass, for live video.
export async function findFaces(canvas, quick) {
  const look = async (img, sides, thr) => { for (const s of sides) { const L = await find(img, s, thr); if (L.length) return order(L, img); } return []; };
  let img = pixels(canvas), faces = await look(img, quick ? [320, 160] : Math.max(img.width, img.height) > 900 ? [640, 320, 160, 1280] : [640, 320, 160], .6);
  if (quick) return { canvas, faces };
  // Is it the right way up? The rating network can tell, because it has seen turned faces too. The finder can't.
  const up = async (c, L) => L.length ? (await rate(c, L[0], 1)).turn : [0, .4, .2, .4], worth = (L, p) => L.length ? L[0].score*p-(lean(L[0]) > 50 ? .3 : 0) : 0;
  const p = await up(canvas, faces); let best = { v: worth(faces, p[0]), canvas, faces };
  if (best.v < .5) for (const q of [1, 2, 3].sort((a, b) => p[b]-p[a])) {
    const c = turned(canvas, q), L = await look(pixels(c), [640, 320], .6), v = worth(L, (await up(c, L))[0]);
    if (v > best.v+.1) best = { v, canvas: c, faces: L }; if (v > .6) break;
  }
  if (!best.faces.length) best.faces = await look(img, [640], .35); // last try: accept a doubtful one
  return { canvas: best.canvas, faces: best.faces };
}
const order = (L, img) => { const v = f => f.box[2]*f.box[3]*f.score*(1-.3*Math.abs((f.box[0]+f.box[2]/2)/img.width-.5)); return L.sort((a, b) => v(b)-v(a)); };

// ---------- the upright square around a face ----------
const mid = (a, b) => [(a[0]+b[0])/2, (a[1]+b[1])/2];
export function frame(f) {
  const [a, b, , c, d] = f.p, e = mid(a, b), m = mid(c, d), ee = [b[0]-a[0], b[1]-a[1]], em = [m[0]-e[0], m[1]-e[1]];
  let x = [ee[0]+em[1], ee[1]-em[0]]; const l = Math.max(1e-6, Math.hypot(...x)); x = [x[0]/l, x[1]/l];
  const half = .95*Math.max(Math.hypot(...ee)*2, Math.hypot(...em)*1.8), s = .5*((f.box[0]+f.box[2]/2-(e[0]+m[0])/2)*x[0] + (f.box[1]+f.box[3]/2-(e[1]+m[1])/2)*x[1]);
  return { c: [e[0]+em[0]*.1+x[0]*s, e[1]+em[1]*.1+x[1]*s], x: [x[0]*half, x[1]*half], half };
}
// How far the head is turned, in degrees, from the five points alone: 0 is straight, about 50 a half and 75 a full side view.
export function angle(f) {
  const [a, b, n, c, d] = f.p, e = mid(a, b), m = mid(c, d), em = [m[0]-e[0], m[1]-e[1]], l = Math.max(1e-6, Math.hypot(...em));
  const across = (p, q) => Math.abs((q[0]-p[0])*em[1]-(q[1]-p[1])*em[0])/l/l;
  return Math.atan2(2.4*across(mid(e, m), n), (across(a, b)+across(c, d))/1.7)*180/Math.PI;
}
// A canvas with the face upright, for the landmark model. at() maps its 0..1 coordinates back to the picture.
export function upright(canvas, f, size = 640, zoom = 1.7) {
  const { c, x } = frame(f), X = [x[0]*zoom, x[1]*zoom], Y = [-X[1], X[0]], o = document.createElement('canvas'), g = o.getContext('2d', { willReadFrequently: true });
  o.width = o.height = size; g.imageSmoothingQuality = 'high'; const L2 = X[0]**2+X[1]**2, s = size/2;
  g.setTransform(X[0]/L2*s, Y[0]/L2*s, X[1]/L2*s, Y[1]/L2*s, s-(c[0]*X[0]+c[1]*X[1])/L2*s, s-(c[0]*Y[0]+c[1]*Y[1])/L2*s); g.drawImage(canvas, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
  return { canvas: o, at: (a, b) => [c[0]+(2*a-1)*X[0]+(2*b-1)*Y[0], c[1]+(2*a-1)*X[1]+(2*b-1)*Y[1]] };
}

// ---------- rating ----------
export const SIZE = 224;
// What the network says about a face. look: how people would rate it next to everyday people of the same apparent age and
// gender (0 is ordinary, 1 is one step above; only used for training). age in years; gender, weight, happy and well-groomed as raters see them, 0 to 100.
// fresh: rested (+) or tired (-). child: above 0 it is more likely a child than a grown-up. Then its estimate of single parts, as they would measure from the front, whatever the angle.
// likeM, likeW: how close a man's or a woman's face comes to the example faces that count as a clear 10 (0 is ordinary, 1 is one step above). closer() sharpens both.
// male: above 0 it is a man, close to 0 unsure.
// After those come four chances: upright, or turned left by 90, 180, 270 degrees. The first view is not mirrored, so it decides.
const OUT = ['look', 'age', 'gender', 'weight', 'happy', 'well-groomed', 'fresh', 'child', 'faceRatio', 'jaw', 'lowerFace', 'midface', 'lowerThird', 'chin', 'eyeSpacing', 'eyeWidth', 'eyeOpen', 'eyeTilt', 'browHeight', 'noseWidth', 'mouthWidth', 'lipFull', 'likeM', 'likeW', 'male'];
const VIEWS = [[1, 0, 1], [1, 0, -1], [.93, 3, 1], [1.08, -3, -1]]; // zoom, tilt in degrees, mirrored. Averaging them steadies the result.
export async function rate(canvas, f, count = 4) {
  const { c, x, half } = frame(f), R = half*1.7, X0 = clamp(Math.floor(c[0]-R), 0, canvas.width-1), Y0 = clamp(Math.floor(c[1]-R), 0, canvas.height-1);
  const w = Math.max(1, clamp(Math.ceil(c[0]+R), 1, canvas.width)-X0), h = Math.max(1, clamp(Math.ceil(c[1]+R), 1, canvas.height)-Y0), img = canvas.getContext('2d', { willReadFrequently: true }).getImageData(X0, Y0, w, h);
  const N = SIZE*SIZE, t = new Float32Array(count*3*N), ox = c[0]-X0, oy = c[1]-Y0;
  VIEWS.slice(0, count).forEach(([z, deg, flip], n) => {
    const a = deg*Math.PI/180, X = [(x[0]*Math.cos(a)-x[1]*Math.sin(a))*z, (x[0]*Math.sin(a)+x[1]*Math.cos(a))*z], Y = [-X[1], X[0]], k = 2/SIZE, o = n*3*N;
    patch(img, [ox-X[0]*flip-Y[0], oy-X[1]*flip-Y[1]], [X[0]*k*flip, X[1]*k*flip], [Y[0]*k, Y[1]*k], SIZE, SIZE, (i, r, g, b) => { t[o+i] = r/255; t[o+N+i] = g/255; t[o+2*N+i] = b/255; });
  });
  const out = (await rater.run({ [rater.inputNames[0]]: new ort.Tensor('float32', t, [count, 3, SIZE, SIZE]) }))[rater.outputNames[0]], K = out.dims[1], M = OUT.length, r = Object.fromEntries(OUT.map(k => [k, 0]));
  for (let n = 0; n < count; n++) OUT.forEach((k, i) => { r[k] += out.data[n*K+i]/count; });
  r.angle = angle(f); r.wide = f.box[2]; r.turn = [...out.data.slice(M, M+4)];
  return keep(r, t);
}
// The cut-outs for the second network. Hidden, so that averages and copies of the numbers leave them out.
const keep = (net, views) => Object.defineProperty(net, 'views', { value: views, writable: true });
// Several pictures of one person: the average of all numbers, and one cut-out of each picture, every other one mirrored.
export function together(nets) {
  const N = 3*SIZE*SIZE, views = new Float32Array(nets.length*N); nets.forEach((n, i) => views.set(n.views.subarray(i%2*N, (i%2+1)*N), i*N));
  return keep(Object.fromEntries(Object.keys(nets[0]).filter(k => k !== 'turn').map(k => [k, nets.reduce((t, n) => t+n[k], 0)/nets.length])), views);
}
// The second network has the last word on likeM and a part of the say on likeW. It is asked once per face. If it can't run on this device or never answers, the first network's own answers stay.
export async function closer(net) {
  const { views } = net; net.views = null; if (!closely || !views) return;
  try { const [m, w] = await Promise.race([closely(views), new Promise((_, no) => setTimeout(no, 45000, Error('The second network took too long.')))]); net.likeM = m; net.likeW += SHARE*(w-net.likeW); } catch (e) { console.warn(e); }
}
