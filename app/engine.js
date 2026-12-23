// Pure measuring code. No DOM, no network. Takes MediaPipe's 478 landmarks plus
// its head-pose matrix, returns proportions that no longer depend on head tilt.
import { PAIRS } from './pairs.js';

const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const len = a => Math.hypot(...a);
const unit = a => { const l = len(a) || 1; return a.map(v => v/l); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const DEG = 180/Math.PI;

// m is column-major 4x4. Angles in degrees.
export function pose(m) {
  const c = i => unit([m[i], m[i+1], m[i+2]]);
  const x = c(0), y = c(4), z = c(8);
  return { yaw: Math.atan2(z[0], z[2])*DEG, pitch: Math.asin(Math.max(-1, Math.min(1, -z[1])))*DEG,
           roll: Math.atan2(x[1], x[0])*DEG, axes: [x, y, z] };
}

// Rotate landmarks into a face-aligned frame: x across, y up, z out, origin on the midline.
export function align(lm, w, h, matrix) {
  const raw = lm.map(p => [p.x*w, -p.y*h, -p.z*w]);
  const { axes } = pose(matrix);
  const p = raw.map(v => axes.map(a => dot(a, v)));
  // Refine left/right axis from the mirrored pairs, so leftover yaw/roll isn't read as asymmetry.
  let d = [0,0,0], o = [0,0,0];
  for (const [l, r] of PAIRS) for (let k = 0; k < 3; k++) { d[k] += p[r][k]-p[l][k]; o[k] += (p[r][k]+p[l][k])/2; }
  o = o.map(v => v/PAIRS.length);
  const X = unit(d), Z = unit(cross(X, [0,1,0])), Y = cross(Z, X);
  return p.map(v => { const q = sub(v, o); return [dot(q,X), dot(q,Y), dot(q,Z)]; });
}

export function measure(p) {
  const dx = (a,b) => Math.abs(p[a][0]-p[b][0]), dy = (a,b) => Math.abs(p[a][1]-p[b][1]);
  const d2 = (a,b) => Math.hypot(p[a][0]-p[b][0], p[a][1]-p[b][1]);
  const W = dx(234,454), H = dy(10,152), mean = (a,b) => (a+b)/2;
  const tilt = (inner, outer) => Math.atan2(p[outer][1]-p[inner][1], dx(outer,inner))*DEG;
  let asym = 0;
  for (const [l, r] of PAIRS) asym += Math.hypot(p[l][0]+p[r][0], p[l][1]-p[r][1]);
  const eyeY = (a,b) => mean(p[a][1], p[b][1]);
  return {
    symmetry: asym/PAIRS.length/W*100,
    eyeLevel: Math.abs(eyeY(33,133)-eyeY(263,362))/W*100,
    browLevel: Math.abs(p[105][1]-p[334][1])/W*100,
    mouthLevel: dy(61,291)/W*100,
    noseCentre: Math.abs(mean(p[1][0], p[2][0]))/W*100,
    chinCentre: Math.abs(p[152][0])/W*100,
    faceRatio: W/H, jaw: dx(58,288)/W, lowerFace: dx(136,365)/W,
    midface: dy(168,2)/H, lowerThird: dy(2,152)/H, chin: dy(17,152)/H,
    eyeSpacing: dx(133,362)/W, eyeWidth: mean(d2(33,133), d2(263,362))/W,
    eyeOpen: mean(d2(159,145)/d2(33,133), d2(386,374)/d2(263,362)),
    eyeTilt: mean(tilt(133,33), tilt(362,263)),
    browHeight: mean(dy(105,159), dy(334,386))/H,
    noseWidth: dx(64,294)/W, mouthWidth: d2(61,291)/W,
    lipFull: (dy(0,13)+dy(14,17))/H, lipRatio: dy(0,13)/(dy(14,17)||1),
  };
}
