// All the show on the pages. Nothing here changes a measurement, and in calm mode everything stands still.
import { VERTS, TRIS } from './mesh.js';
import { measure } from './engine.js';
import { FEATURES, full } from './score.js';
const $ = id => document.getElementById(id), root = document.documentElement;
// Always animated. ?calm in the address gives a still page, which the tests use for steady pictures.
const calm = new URLSearchParams(location.search).has('calm');
export const moving = () => !calm;
export const rnd = (a, b) => a + Math.random()*(b-a), ease = t => 1 - (1-t)**3, soft = t => t*t*(3-2*t), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// Runs step(0..1) over ms. Resolves at the end, or at once when motion is off.
export function tween(ms, step) {
  if (calm) { step(1); return Promise.resolve(); }
  return new Promise(done => { const t0 = performance.now(); const f = now => { const t = clamp((now-t0)/ms); step(t); t < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });
}
export const countUp = (node, to, ms = 1600) => tween(ms, t => { node.textContent = (to*ease(t)).toFixed(1); });
export function scramble(node, text) {
  const G = '01/|+=-.:';
  return tween(420, t => { const n = Math.floor(text.length*t); node.textContent = text.slice(0, n) + (t < 1 ? [...text.slice(n)].map(c => c === ' ' ? ' ' : G[Math.random()*G.length | 0]).join('') : ''); });
}

// ---------- light ----------
// A soft white light, painted once and then only copied. Far cheaper than a blur on every dot.
const lamp = document.createElement('canvas'); lamp.width = lamp.height = 256;
{ const g = lamp.getContext('2d'), f = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [p, a] of [[0, 1], [.06, .8], [.16, .4], [.34, .15], [.62, .04], [1, 0]]) f.addColorStop(p, `rgba(255,255,255,${a})`); g.fillStyle = f; g.fillRect(0, 0, 256, 256); }
export function light(g, x, y, r, a = 1) { g.globalAlpha = clamp(a); g.drawImage(lamp, x-r, y-r, 2*r, 2*r); g.globalAlpha = 1; }
// The same light stretched into a beam.
export const flare = (g, x, y, w, h, a = 1) => { g.globalAlpha = clamp(a); g.drawImage(lamp, x-w, y-h, 2*w, 2*h); g.globalAlpha = 1; };
// Rings of light around a head. One half of each lies behind it, the other in front.
export function orbits(g, x, y, s, T, a, front) {
  for (let r = 0; r < 3; r++) {
    const R = s*(9.7+r*.85), flat = .17+.08*r, q = T*(.9+r*.22)+r*2.1;
    g.save(); g.translate(x, y); g.rotate((r % 2 ? -.42 : .34)+Math.sin(T*.35+r)*.13); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s*.055); g.globalAlpha = a*(front ? .55 : .2);
    g.setLineDash([s*(3+r*2), s*.5, s*.12, s*.5]); g.lineDashOffset = T*s*(r % 2 ? 1.5 : -1.2); g.beginPath(); g.ellipse(0, 0, R, R*flat, 0, front ? 0 : Math.PI, front ? Math.PI : 2*Math.PI); g.stroke(); g.setLineDash([]);
    if (Math.sin(q) > 0 === front) light(g, Math.cos(q)*R, Math.sin(q)*R*flat, s*.8, a*(front ? 1 : .45)); g.restore();
  }
}
// A measuring line that grows out of its middle, with end marks like on a technical drawing. e: how far it has grown, a: how bright.
export function gauge(g, A, B, e, a, u = 1) {
  const x = (A[0]+B[0])/2, y = (A[1]+B[1])/2, p = (B[0]-A[0])/2*e, q = (B[1]-A[1])/2*e, l = Math.hypot(p, q) || 1, n = -q/l*5*u, m = p/l*5*u; g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (const [w, o] of [[12, .08], [5.5, .2], [1.8, 1]]) {
    g.globalAlpha = a*o; g.lineWidth = w*u; g.beginPath(); g.moveTo(x-p, y-q); g.lineTo(x+p, y+q);
    if (w < 3) for (const d of [-1, 1]) { g.moveTo(x+d*p-n, y+d*q-m); g.lineTo(x+d*p+n, y+d*q+m); } g.stroke();
  }
  light(g, x-p, y-q, 11*u, a*.8); light(g, x+p, y+q, 11*u, a*.8);
}
// A thin line from a measurement to its label: slanted first, then straight in. mid: where it bends.
export function lead(g, A, M, B, e, a, u = 1) {
  const l1 = Math.hypot(M[0]-A[0], M[1]-A[1]), l2 = Math.hypot(B[0]-M[0], B[1]-M[1]), d = e*(l1+l2), p = clamp(d/(l1 || 1)), q = clamp((d-l1)/(l2 || 1)), at = q ? [M[0]+(B[0]-M[0])*q, M[1]+(B[1]-M[1])*q] : [A[0]+(M[0]-A[0])*p, A[1]+(M[1]-A[1])*p];
  g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = u; g.beginPath(); g.moveTo(...A); if (q) g.lineTo(...M); g.lineTo(...at); g.stroke(); g.globalAlpha = 1; if (e < 1) light(g, ...at, 9*u, a*1.6);
}

// ---------- sky: dust that rises through the light, now and then a streak ----------
const sky = $('sky'), sg = sky.getContext('2d'); let W, H, K, dust = [], sparks = [], streak = { at: 4, l: 1 }, then = 0;
function sizeSky() {
  K = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; sky.width = W*K; sky.height = H*K;
  dust = Array.from({ length: clamp(W*H/8500 | 0, 40, 260) }, () => ({ x: rnd(0, W), y: rnd(0, H), z: rnd(.35, 1)**2, p: rnd(0, 7), f: rnd(.25, .9) }));
}
// Sparks of light. Only the score sets them off.
export function burst(x, y, n = 70) {
  if (calm) return;
  for (let i = 0; i < n; i++) { const a = rnd(0, 7), v = rnd(.5, 1)**2*11; sparks.push({ x, y, a: Math.cos(a)*v, b: Math.sin(a)*v, l: 1, d: rnd(.008, .022) }); }
}
function drawSky(T, d) {
  sg.setTransform(K, 0, 0, K, 0, 0); sg.clearRect(0, 0, W, H);
  for (const s of dust) {
    s.y -= s.z*.3*d; s.x += Math.sin(T*.4+s.p)*.12*s.z*d; if (s.y < -9) { s.y = H+9; s.x = rnd(0, W); }
    light(sg, s.x, s.y, 1.6+s.z*6.5, (.12+.88*Math.sin(T*s.f+s.p)**2)*(.25+.6*s.z));
  }
  if (T > streak.at) streak = { at: T+rnd(4, 9), x: rnd(-.1, .8)*W, y: rnd(0, .5)*H, a: rnd(.25, .6), l: 0 };
  if (streak.l < 1) {
    streak.l += .014*d; const q = streak.l*W*.55, x = streak.x+Math.cos(streak.a)*q, y = streak.y+Math.sin(streak.a)*q, L = 170, f = sg.createLinearGradient(x, y, x-Math.cos(streak.a)*L, y-Math.sin(streak.a)*L), o = Math.sin(Math.PI*clamp(streak.l));
    f.addColorStop(0, `rgba(255,255,255,${.75*o})`); f.addColorStop(1, 'rgba(255,255,255,0)'); sg.strokeStyle = f; sg.lineWidth = 1.3; sg.beginPath(); sg.moveTo(x, y); sg.lineTo(x-Math.cos(streak.a)*L, y-Math.sin(streak.a)*L); sg.stroke(); light(sg, x, y, 8, o);
  }
  sparks = sparks.filter(s => (s.l -= s.d*d) > 0);
  for (const s of sparks) { s.x += s.a*d; s.y += s.b*d; s.a *= .965**d; s.b = s.b*.965**d+.03*d; light(sg, s.x, s.y, 2+s.l*7, s.l); }
}

// ---------- the 3D face on the start page: builds itself while the page loads, then gets measured part by part ----------
const mesh = $('mesh'), spot = $('spot'), wheel = $('wheel'), GREY = Array.from({ length: 256 }, (_, v) => `rgb(${v},${v},${v})`);
const bits = TRIS.map(t => { const c = [0, 1, 2].map(k => (VERTS[t[0]][k]+VERTS[t[1]][k]+VERTS[t[2]][k])/3), l = Math.hypot(...c) || 1; return { dir: c.map(v => v/l + rnd(-.8, .8)), far: rnd(5, 20), wait: rnd(0, .72) }; });
const V = VERTS.map(() => [0, 0, 0]), depth = new Float32Array(TRIS.length), order = TRIS.map((_, i) => i), STAY = 2500; // each part stays for 2.5 seconds
let load = calm ? 1 : 0, grown = calm ? 1 : 0, on = -1, since = 0;
export const setLoad = v => { load = Math.max(load, v); };
export const rebuild = () => { if (!calm) { grown = 0; on = -1; wheel.classList.remove('go'); } };
const own = measure(VERTS); // the model head's real proportions
wheel.append(...FEATURES.map(f => { const li = document.createElement('li'), s = document.createElement('small'), v = own[f.id]; li.textContent = f.name; s.textContent = Number.isFinite(v) ? full(f, v) : f.group; li.append(s); return li; }));
function turnWheel(i, now) {
  on = i; since = now; const n = FEATURES.length; wheel.classList.add('go');
  [...wheel.children].forEach((li, j) => { const d = ((j-i+n*1.5) % n)-(n-1)/2-.5; li.style.setProperty('--d', d); li.style.setProperty('--k', d > 0 ? '1.4em' : '0em'); li.style.setProperty('--e', Math.min(7, Math.abs(d))); li.classList.toggle('on', j === i); });
}
export function drawFace(now = performance.now(), d = 1) {
  const box = mesh.getBoundingClientRect(), q = spot.getBoundingClientRect(); if (!box.width || !q.width) return;
  const k = Math.min(2, devicePixelRatio || 1, Math.sqrt(3.6e6/(box.width*box.height))), w = Math.round(box.width*k), h = Math.round(box.height*k); if (mesh.width !== w || mesh.height !== h) { mesh.width = w; mesh.height = h; }
  const g = mesh.getContext('2d'), T = now/1000, s = Math.min(q.width/(innerWidth < 901 ? 18.5 : 22.5), q.height/20.5)*k, X = (q.left-box.left+q.width/2)*k, Y = (q.top-box.top+q.height/2)*k; g.clearRect(0, 0, w, h); g.lineJoin = 'round';
  if (!calm) grown += clamp((load < 1 ? load*.9 : 1)-grown, -1, .011*d);
  const yaw = calm ? .32 : Math.sin(T*.5)*.52, pit = calm ? 0 : Math.sin(T*.37)*.09, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
  VERTS.forEach(([x, y, z], n) => { y += .5; const a = x*cy+z*sy, b = z*cy-x*sy; V[n][0] = a; V[n][1] = y*cp-b*sp; V[n][2] = y*sp+b*cp; });
  const at = v => { const p = 42/(42-v[2]); return [X+v[0]*s*p, Y-v[1]*s*p]; }, a0 = soft(clamp(grown*1.4-.3));
  light(g, X, Y, s*(21+(calm ? 0 : Math.sin(T*1.3))), .5*a0); orbits(g, X, Y, s, T, a0, false);
  const wave = calm ? -99 : 13-(T*.2 % 1)*46; // a beam runs down the face every five seconds
  TRIS.forEach(([a, b, c], i) => { depth[i] = V[a][2]+V[b][2]+V[c][2]; }); order.sort((a, b) => depth[a]-depth[b]); g.lineWidth = Math.max(.6, .75*k);
  for (const i of order) {
    let [a, b, c] = TRIS[i].map(n => V[n]); const { dir, far, wait } = bits[i], e = 1-ease(clamp((grown-wait)/.28));
    if (e > 0) { const t = T*.35, o = [(dir[0]*Math.cos(t)+dir[2]*Math.sin(t))*far*e, dir[1]*far*e, (dir[2]*Math.cos(t)-dir[0]*Math.sin(t))*far*e], add = v => [v[0]+o[0], v[1]+o[1], Math.min(30, v[2]+o[2])]; a = add(a); b = add(b); c = add(c); }
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2], nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx; if (nz < 0 && !e) continue;
    const l = Math.hypot(nx, ny, nz) || 1, lit = clamp((nx*-.52+ny*.42+nz*.74)/l), rim = (1-Math.max(0, nz/l))**3, hit = clamp(1-Math.abs((a[1]+b[1]+c[1])/3-wave)/1.7);
    g.globalAlpha = 1-e*.8; g.fillStyle = GREY[clamp(7+lit**2.2*165+rim*95+hit*120, 0, 255) | 0]; g.beginPath(); g.moveTo(...at(a)); g.lineTo(...at(b)); g.lineTo(...at(c)); g.closePath(); g.fill();
    g.globalAlpha *= .13+hit*.6+(e > 0 ? .25 : 0); g.strokeStyle = '#fff'; g.stroke();
  }
  g.globalAlpha = 1; orbits(g, X, Y, s, T, a0, true);
  if (grown < .995) return;
  if (on < 0 || now-since > STAY) turnWheel(calm ? 7 : (on+1) % FEATURES.length, now);
  // The part being measured: its lines on the face and a thin line over to its name.
  const f = FEATURES[on], t = calm ? 1 : clamp((now-since)/STAY), e = ease(clamp(t*4)), a = clamp((1-t)*7), r = wheel.getBoundingClientRect(), side = r.left > q.right-30, u = k*clamp(s/k/26, .8, 1.5);
  const L = f.lines.map(p => p.map(n => at(V[n]))), O = (f.spots || []).map(n => at(V[n])); for (const [A, B] of L) gauge(g, A, B, e, a, u);
  for (const [x, y] of O) { g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = 1.6*u; g.beginPath(); g.arc(x, y, s*(1.05+2*(1-e)), 0, 6.2832*e); g.stroke(); light(g, x, y, s*1.7, a*.4); }
  const ends = [...L.flat(), ...O], from = side ? ends.reduce((p, c) => c[0] > p[0] ? c : p) : L[0] ? [(L[0][0][0]+L[0][1][0])/2, (L[0][0][1]+L[0][1][1])/2] : ends[0], to = side ? [(r.left-box.left-14)*k, (r.top-box.top+r.height/2)*k] : [(r.left-box.left+r.width/2)*k, (r.top-box.top-4)*k];
  if (r.width) lead(g, from, side ? [to[0]-46*k, to[1]] : [to[0], to[1]-26*k], to, ease(clamp(t*4-.5)), a*.6, k); g.globalAlpha = 1;
}

// ---------- letters, clock ----------
for (const h of document.querySelectorAll('h1')) { // letters come in one by one; screen readers get the plain title
  const text = h.textContent; let n = 0; h.setAttribute('aria-label', text);
  h.replaceChildren(...text.split(' ').flatMap(w => { const o = document.createElement('span'); o.className = 'w'; o.ariaHidden = 'true';
    o.append(...[...w].map(c => { const i = document.createElement('span'); i.className = 'ch'; i.textContent = c; i.style.setProperty('--i', n++); return i; })); return [o, ' ']; }));
}
let busy = false; export const setBusy = v => { busy = v; }; // the analysis needs the processor more than the background does
function loop(now) {
  const d = clamp((now-then)/16.7, .1, 4); then = now; if (!busy) { drawSky(now/1000, d); if (mesh.offsetParent) drawFace(now, d); }
  requestAnimationFrame(loop);
}
new ResizeObserver(() => { if (calm) drawFace(); }).observe(mesh); addEventListener('resize', sizeSky);
sizeSky(); root.classList.toggle('calm', calm);
if (calm) drawFace(); else requestAnimationFrame(loop);
