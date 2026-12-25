// The black screen while a picture is analysed. It only draws: every value in it was really measured just before.
import { TRIS } from './mesh.js';
import { moving, setBusy, clamp, ease, soft, rnd, light, flare, orbits, gauge, lead } from './fx.js';
const $ = id => document.getElementById(id), lab = $('lab'), c = $('scan'), g = c.getContext('2d'), page = document.querySelectorAll('main,footer');
const EDGES = [...new Set(TRIS.flatMap(([a, b, d]) => [[a, b], [b, d], [d, a]].map(([p, q]) => Math.min(p, q)*1000+Math.max(p, q))))].map(v => [v/1000 | 0, v % 1000]);
const part = (t, a, b) => clamp((t-a)/(b-a)); // how far a step has come that runs from a to b
const FONT = '"Segoe UI Variable Text","SF Pro Text",-apple-system,"Segoe UI",system-ui,sans-serif';
let W, H, K, grey = null, hurry = null, shows = 0;

export const tell = t => { if ($('hint').textContent !== t) $('hint').textContent = t; };
const free = () => { for (const e of page) e.inert = false; };
export function openLab(text) {
  const fresh = lab.hidden || lab.className === 'end'; tell(text); lab.className = 'busy'; if (!fresh) return;
  shows++; lab.hidden = false; $('prog').style.width = 0; setBusy(true); for (const e of page) e.inert = true; fit();
}
export function closeLab() { lab.hidden = $('skip').hidden = $('stop').hidden = $('view').hidden = true; grey = null; c.width = c.height = 1; free(); setBusy(false); }
$('skip').addEventListener('click', () => hurry?.());

function fit() { W = innerWidth; H = innerHeight; K = Math.min(2, devicePixelRatio || 1, Math.sqrt(3.6e6/(W*H))); c.width = Math.round(W*K); c.height = Math.round(H*K); }
const clear = () => { if (innerWidth !== W || innerHeight !== H) fit(); g.setTransform(K, 0, 0, K, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H); };
// hold: the clock stands still at this point until ok() says yes.
const play = (ms, draw, hold = ms, ok = () => true) => new Promise(done => {
  let end = false, t0 = performance.now();
  const f = now => { if ((end || now-t0 > hold) && !ok()) { end = false; t0 = now-hold; } const t = end ? ms : clamp(now-t0, 0, ms); if (!end) draw(t); t < ms ? requestAnimationFrame(f) : done(); };
  hurry = () => { end = true; }; requestAnimationFrame(f);
});
// Where the face stands on the screen and how high it is. On narrow screens the values go below it instead of beside it.
const spot = () => { const slim = W < 900; return { slim, X: W/2, Y: H*(slim ? .39 : .465), S: slim ? Math.min(H*.42, W*.96) : Math.min(H*.6, W*.33) }; };
// The picture in grey. f: 1 is the whole picture, 0 the face. Everything beyond r fades into black.
function picture(X, Y, k, px, py, a, r) {
  g.globalAlpha = a; g.drawImage(grey.p, X-px*k, Y-py*k, grey.w*k, grey.h*k); g.globalAlpha = 1;
  const v = g.createRadialGradient(X, Y, r*.3, X, Y, r); for (const [p, o] of [[0, 0], [.35, .12], [.7, .62], [1, 1]]) v.addColorStop(p, `rgba(0,0,0,${o})`); g.fillStyle = v; g.fillRect(0, 0, W, H);
}
const whole = () => Math.min(W*.92/grey.w, H*.74/grey.h), far = () => Math.hypot(grey.w, grey.h)*whole()*.62;
// Shows the whole picture, dark, until its face is found.
export function labPhoto(canvas) {
  if (!moving()) return;
  const k = Math.min(1, 2000/Math.max(canvas.width, canvas.height)), p = document.createElement('canvas'), q = p.getContext('2d'); p.width = Math.max(1, canvas.width*k | 0); p.height = Math.max(1, canvas.height*k | 0);
  q.imageSmoothingQuality = 'high'; q.drawImage(canvas, 0, 0, p.width, p.height); q.globalCompositeOperation = 'saturation'; q.fillStyle = '#000'; q.fillRect(0, 0, p.width, p.height);
  grey = { p, w: canvas.width, h: canvas.height, of: canvas }; clear(); const { X, Y } = spot(); picture(X, Y, whole(), grey.w/2, grey.h/2, .4, far());
}

// canvas: the picture. face: the found face. pts: its tracked points in the picture, or null in a full side view. parts: name, value and place of everything measured.
// wait: something still being worked out, the last step doesn't start without it. reveal() puts the result on the page. It is called at the flash, so the result comes out of the light.
export async function scanShow({ canvas, face, pts, parts, wait }, reveal) {
  let busy = !!wait; if (wait) wait.then(() => { busy = false; });
  if (!moving()) { await wait; closeLab(); return reveal(); }
  if (grey?.of !== canvas) labPhoto(canvas);
  const me = shows; lab.className = ''; $('skip').hidden = false; $('prog').style.width = 0;
  const xs = pts?.map(p => p.x), ys = pts?.map(p => p.y), [bx, by, bw, bh] = pts ? [Math.min(...xs), Math.min(...ys), Math.max(...xs)-Math.min(...xs), Math.max(...ys)-Math.min(...ys)] : face.box, fx = bx+bw/2, fy = by+bh/2;
  const fly = pts?.map(() => ({ a: rnd(0, 7), s: rnd(1.2, 3), d: Math.random() })), Q = pts?.map(() => [0, 0, 0]), zs = pts && pts.reduce((s, p) => s+p.z, 0)/pts.length;
  const reach = pts && EDGES.map(([a, b]) => Math.hypot((pts[a].x+pts[b].x)/2-pts[4].x, (pts[a].y+pts[b].y)/2-pts[4].y)/bh), depth = new Float32Array(TRIS.length), order = TRIS.map((_, i) => i), tone = pts && tones(pts);
  // The steps in milliseconds: zoom in, points land and join up, the head comes out in 3D, every part is measured, all of it collapses into light.
  const LIFT = 1700, BACK = 3350, FROM = pts ? 3300 : 1500, STEP = 1550/Math.max(parts.length, 1), DONE = FROM+1550+550, END = DONE+430;
  // Each part gets a row beside the face. Sorted by height, so the thin lines to the rows hardly cross.
  const high = p => pts ? (p.lines.length ? p.lines.flat() : p.spots).reduce((s, n, _, L) => s+pts[n].y/L.length, 0) : p.at[1], rows = parts.map((p, i) => ({ p, i, y: high(p) })).sort((a, b) => a.y-b.y).map((r, j, L) => ({ ...r, left: j % 2 === 0, row: (j/2 | 0)-((L.length-1)/2 | 0)/2 }));

  await play(END, t => {
    clear(); const { slim, X, Y, S } = spot(), T = performance.now()/1000, z = part(t, 0, 850), zoom = z < .5 ? 8*z**4 : 1-(2-2*z)**4/2, kb = S/bh, ka = whole(), k = ka*(kb/ka)**zoom, f = Math.abs(kb/ka-1) < .02 ? 1-zoom : (kb/k-1)/(kb/ka-1);
    const px = fx+(grey.w/2-fx)*f, py = fy+(grey.h/2-fy)*f, cx = X+(fx-px)*k, cy = Y+(fy-py)*k, up = pts ? soft(part(t, LIFT, LIFT+450))*(1-soft(part(t, BACK-450, BACK))) : 0, out = part(t, DONE, END)**2.4, calm = part(t, FROM-200, FROM+300);
    tell(t < 850 ? 'Face found' : t < LIFT ? pts ? 'Tracking 478 points' : 'Reading the side view' : t < FROM ? 'Building your head in 3D' : t < DONE ? `Measuring ${parts.length} parts` : 'Rating'); $('prog').style.width = t/END*100+'%';
    // The photo lights up behind a beam.
    const run = part(t, 500, 1700), beam = (H+80)*soft(run)-40, r = far()+(S*.98-far())*zoom; picture(X, Y, k, px, py, (1-.95*up)*(1-out), r);
    if (up < 1) { g.fillStyle = `rgba(0,0,0,${.6*(1-up)})`; g.fillRect(0, beam, W, H-beam); g.fillStyle = `rgba(0,0,0,${.42*calm})`; g.fillRect(0, 0, W, beam); }
    if (run > 0 && run < 1) { const a = Math.sin(Math.PI*run)**.5; flare(g, X, beam, S*.95, 34, .55*a); flare(g, X, beam, S*.8, 3.5, a); }
    if (out) { g.translate(X, Y); g.scale(1-out*.97, 1-out*.97); g.rotate(out*1.1); g.translate(-X, -Y); }
    const a0 = 1-out*.4, u = clamp(S/480, .75, 1.6);

    if (pts) {
      const yaw = up*.85*Math.sin(part(t, LIFT+60, BACK-60)*6.2832), c = Math.cos(yaw), s = Math.sin(yaw), F = S*2.4;
      pts.forEach((p, n) => { const x = (p.x-fx)*k, y = (p.y-fy)*k, z = (p.z-zs)*k, d = z*c+x*s, q = 1+(F/(F+d)-1)*up; Q[n][0] = cx+(x*c-z*s)*q; Q[n][1] = cy+y*q; Q[n][2] = d; });
      if (up) head(up, S, T); // the head on its own, turning
      // Points rain in from all around and land on the face.
      g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 1.1*u; g.globalAlpha = .6*a0; g.beginPath(); const where = (n, q) => { const { a, s } = fly[n], e = 1-(1-q)**3.4, R = Math.max(W, H)*.62*(1-e), w = a+s*(1-e); return [Q[n][0]+Math.cos(w)*R, Q[n][1]+Math.sin(w)*R]; };
      const landed = []; for (let n = 0; n < 468; n++) { const q = part(t, 420+fly[n].d*620, 1220+fly[n].d*620); if (q >= 1) landed.push(n); else if (q > 0) { g.moveTo(...where(n, Math.max(0, q-.05))); g.lineTo(...where(n, q)); } } g.stroke();
      g.globalAlpha = (.75-.45*calm)*(1-.8*up)*a0; for (const n of landed) g.fillRect(Q[n][0]-.8*u, Q[n][1]-.8*u, 1.6*u, 1.6*u);
      // The net grows from the nose outwards, brightest at its edge.
      const R = part(t, 1050, 1800)*1.05, near = [[], [], []]; if (R) EDGES.forEach((e, i) => { const d = R-reach[i]; if (d > 0) near[d < .05 && R < 1.05 ? 0 : d < .16 && R < 1.05 ? 1 : 2].push(e); });
      near.forEach((L, i) => { g.globalAlpha = [.95, .5, .2-.1*calm][i]*(1-up)*a0; g.lineWidth = [1.5, 1, .7][i]*u; g.beginPath(); for (const [a, b] of L) { g.moveTo(Q[a][0], Q[a][1]); g.lineTo(Q[b][0], Q[b][1]); } g.stroke(); });
    } else side(t, k, cx, cy, S, u, a0*(1-.6*calm));

    // Corner marks snap onto the face.
    const lock = part(t, 120, 880), a = part(t, 120, 320)*(1-up)*(1-.75*calm)*a0*(1-.65*Math.sin(Math.PI*part(t, 880, 1100))); if (a) {
      const e = 1+2.2*(1-lock)**3-.16*Math.sin(Math.PI*lock)*lock, w = Math.max(S*.86, bw*kb*1.14)/2*e*(k/kb)**.4, h = S*.6*e*(k/kb)**.4, l = S*.09; g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = 2*u; g.beginPath();
      for (const p of [-1, 1]) for (const q of [-1, 1]) { g.moveTo(cx+p*w, cy+q*(h-l)); g.lineTo(cx+p*w, cy+q*h); g.lineTo(cx+p*(w-l), cy+q*h); } g.stroke(); for (const p of [-1, 1]) for (const q of [-1, 1]) light(g, cx+p*w, cy+q*h, 13*u, a*.6);
    }

    // Every part is drawn on the face and sends its value to a row.
    if (t > FROM) for (const { p, i, left, row } of rows) {
      const t0 = FROM+i*STEP, q = part(t, t0, t0+260); if (!q) continue; const e = ease(q), old = part(t, t0+300, t0+900), a = (1-.7*old)*a0, ends = pts ? [...p.lines.flat(), ...p.spots].map(n => Q[n]) : [[cx+(p.at[0]-fx)*k, cy+(p.at[1]-fy)*k]];
      if (pts) for (const [m, n] of p.lines) gauge(g, Q[m], Q[n], e, a, u*(1-.25*old)); g.strokeStyle = '#fff';
      if (!pts || !p.lines.length) for (const [x, y] of ends) { g.globalAlpha = a; g.lineWidth = 1.5*u; g.beginPath(); g.arc(x, y, S*(.045+.1*(1-e)), 0, 6.2832*e); g.stroke(); light(g, x, y, S*.07, a*.5); }
      if (slim) { // one at a time under the face, with a row of marks that fill up
        const w = Math.min(W-56, 360), x = X-w/2+w*(i+.5)/parts.length, y = Y+S*.5+92; g.globalAlpha = a0; g.fillStyle = '#fff'; g.fillRect(x-1, y-7*(2-e), 2, 14*(2-e)); if (old < .3) light(g, x, y, 14, a0*(1-old*3));
        if (t < t0+STEP || i === parts.length-1) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 17px '+FONT; g.fillStyle = '#a3a3a3'; g.fillText(p.name, X, Y+S*.5+26); g.fillStyle = '#fff'; g.font = '600 26px '+FONT; g.fillText(p.value, X, Y+S*.5+54); }
        continue;
      }
      const gap = Math.max(46, S*.17), cw = Math.min(300, W/2-S*.5-gap-28), rh = Math.min(42, H*.74/Math.ceil(parts.length/2)), sg = left ? -1 : 1, x = X+sg*(S*.5+gap), y = Y+row*rh, from = ends.reduce((p, c) => sg*c[0] > sg*p[0] ? c : p), v = part(t, t0+120, t0+420);
      lead(g, from, [x-sg*gap*.55, y], [x-sg*10, y], ease(part(t, t0+40, t0+330)), .55*(1-.78*old)*a0, 1);
      if (!v) continue; g.textBaseline = 'middle'; g.globalAlpha = v*a0; g.font = `600 ${clamp(rh*.43, 12, 18)}px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = left ? 'right' : 'left'; g.fillText(v < 1 ? [...p.value].map(c => /\d/.test(c) ? Math.random()*10 | 0 : c).join('') : p.value, x, y);
      g.font = `400 ${clamp(rh*.43, 12, 18)}px ${FONT}`; g.fillStyle = '#a3a3a3'; g.textAlign = left ? 'left' : 'right'; g.fillText(p.name, x+sg*cw, y); g.fillStyle = '#fff'; g.globalAlpha = .16*v*a0; g.fillRect(left ? x-cw*v : x, y+rh*.42, cw*v, 1);
    }
    g.setTransform(K, 0, 0, K, 0, 0); if (out) light(g, X, Y, 30+S*1.1*out, out);
  }, DONE, () => !busy);

  // The flash: the result appears while rings of light run outwards.
  const { X, Y, S } = spot(), bits = Array.from({ length: 170 }, () => ({ a: rnd(0, 6.2832), v: rnd(.12, 1), r: rnd(2, 8) })); $('skip').hidden = true; free(); reveal(); lab.className = 'end';
  await play(1000, t => {
    if (me !== shows) return; clear(); const q = t/1000, R = Math.hypot(W, H)*.62; light(g, X, Y, S*(1.1+q*1.6), (1-q)**2.2); g.strokeStyle = '#fff';
    for (const [d, w] of [[0, 3.5], [.13, 1.5], [.24, .8]]) { const p = clamp((q-d)/(1-d)); if (p) { g.globalAlpha = (1-p)**1.6*.9; g.lineWidth = w; g.beginPath(); g.arc(X, Y, R*ease(p), 0, 7); g.stroke(); } }
    for (const b of bits) { const d = R*b.v*ease(q); light(g, X+Math.cos(b.a+q*.3)*d, Y+Math.sin(b.a+q*.3)*d, b.r*(1.2-q*.6), (1-q)**1.4); }
  });
  if (me === shows) closeLab();

  // How bright the photo is at every triangle, so the head in 3D keeps the face's own light and dark.
  function tones(P) {
    const s = 260/bh, o = document.createElement('canvas'), q = o.getContext('2d', { willReadFrequently: true }), k = grey.p.width/grey.w; o.width = Math.ceil(bw*s)+2; o.height = 262; q.drawImage(grey.p, bx*k, by*k, bw*k, bh*k, 1, 1, bw*s, bh*s);
    const { data, width } = q.getImageData(0, 0, o.width, o.height), at = (x, y) => data[(clamp(Math.round((y-by)*s)+1, 0, 261)*width+clamp(Math.round((x-bx)*s)+1, 0, width-1))*4]/255;
    const v = TRIS.map(t => { const x = t.map(n => P[n].x), y = t.map(n => P[n].y), X = (x[0]+x[1]+x[2])/3, Y = (y[0]+y[1]+y[2])/3; return (at(X, Y)*2+[0, 1, 2].reduce((s, i) => s+at((X+x[i])/2, (Y+y[i])/2), 0))/5; }), L = [...v].sort((a, b) => a-b), lo = L[L.length*.04 | 0], hi = L[L.length*.94 | 0];
    return v.map(x => clamp((x-lo)/Math.max(.08, hi-lo)));
  }
  function head(up, S, T) {
    const { X, Y } = spot(), s = S/17.6; light(g, X, Y, S*1.15, .5*up); orbits(g, X, Y, s, T*1.5, up, false); g.lineJoin = 'round';
    TRIS.forEach(([a, b, d], i) => { depth[i] = Q[a][2]+Q[b][2]+Q[d][2]; }); order.sort((a, b) => depth[b]-depth[a]); const wave = Math.sin(T*2.6)*S*.62;
    for (const i of order) {
      const [a, b, d] = TRIS[i].map(n => Q[n]), ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = d[0]-a[0], vy = d[1]-a[1], vz = d[2]-a[2], nz = uy*vx-ux*vy; if (nz <= 0) continue; // seen from behind
      const nx = uz*vy-uy*vz, ny = ux*vz-uz*vx, l = Math.hypot(nx, ny, nz) || 1, lit = clamp((nx*-.45-ny*.4+nz*.8)/l), rim = (1-nz/l)**2.5, hit = clamp(1-Math.abs((a[1]+b[1]+d[1])/3-Y-wave)/(S*.05)), v = clamp(12+tone[i]*(60+190*lit**1.5)+rim*80+hit*150, 0, 255) | 0;
      g.globalAlpha = up; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); g.globalAlpha = up*(.14+hit*.6); g.strokeStyle = '#fff'; g.lineWidth = .8; g.stroke();
    }
    orbits(g, X, Y, s, T*1.5, up, true);
  }
  // In a full side view only eyes, nose and mouth are known: rings close in on them and lines join them.
  function side(t, k, cx, cy, S, u, a) {
    const P = face.p.map(([x, y]) => [cx+(x-fx)*k, cy+(y-fy)*k]); g.strokeStyle = '#fff';
    P.forEach(([x, y], i) => {
      const e = ease(part(t, 500+i*110, 1150+i*110)); if (!e) return; g.globalAlpha = a; g.lineWidth = 1.6*u; g.setLineDash([12*u, 6*u]); g.lineDashOffset = t*.09*u; g.beginPath(); g.arc(x, y, S*(.035+.3*(1-e)), 0, 7); g.stroke(); g.setLineDash([]); light(g, x, y, 16*u*e, a);
      g.globalAlpha = .45*a; g.lineWidth = u; g.beginPath(); for (const p of P) { g.moveTo(x, y); g.lineTo(x+(p[0]-x)*e, y+(p[1]-y)*e); } g.stroke();
    });
  }
}
