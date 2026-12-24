// All the show. Nothing here touches measurements, and every effect is skipped in calm mode.
import { VERTS, TRIS } from './mesh.js';
const $ = id => document.getElementById(id), root = document.documentElement;
// Always animated. ?calm in the address gives a still page, which the tests use for steady pictures.
const calm = new URLSearchParams(location.search).has('calm');
export const moving = () => !calm;
const rnd = (a, b) => a + Math.random()*(b-a), ease = t => 1 - (1-t)**3, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mouse = { x: innerWidth/2, y: innerHeight/2, on: false }, OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];

// Runs step(0..1) over ms. Resolves at the end, or at once when motion is off.
export function tween(ms, step) {
  if (calm) { step(1); return Promise.resolve(); }
  return new Promise(done => { const t0 = performance.now(); const f = now => { const t = clamp((now-t0)/ms, 0, 1); step(t); t < 1 && !calm ? requestAnimationFrame(f) : (t < 1 && step(1), done()); }; requestAnimationFrame(f); });
}
export const countUp = (node, to, ms = 1600) => tween(ms, t => { node.textContent = (to*ease(t)).toFixed(1); });
export function scramble(node, text) {
  const G = '01<>/[]{}+=*#';
  return tween(420, t => { const n = Math.floor(text.length*t); node.textContent = text.slice(0, n) + (t < 1 ? [...text.slice(n)].map(c => c === ' ' ? ' ' : G[Math.random()*G.length | 0]).join('') : ''); });
}

// ---------- sky: drifting network, comet trail, bursts ----------
const sky = $('sky'), sg = sky.getContext('2d'); let W, H, K, stars = [], trail = [], sparks = [];
function sizeSky() {
  K = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; sky.width = W*K; sky.height = H*K;
  stars = Array.from({ length: clamp(W*H/15000 | 0, 24, 90) }, () => ({ x: rnd(0, W), y: rnd(0, H), z: rnd(.4, 1.6), a: rnd(-.25, .25), b: rnd(-.25, .25) }));
}
export function burst(x, y, n = 70) {
  if (calm) return;
  for (let i = 0; i < n; i++) { const a = rnd(0, 7), v = rnd(1, 9); sparks.push({ x, y, a: Math.cos(a)*v, b: Math.sin(a)*v, l: 1, d: rnd(.008, .024) }); }
}
function drawSky() {
  sg.setTransform(K, 0, 0, K, 0, 0); sg.clearRect(0, 0, W, H); sg.lineWidth = 1;
  for (const s of stars) {
    const dx = s.x-mouse.x, dy = s.y-mouse.y, d = Math.hypot(dx, dy);
    if (mouse.on && d < 150 && d > 1) { s.x += dx/d*1.6; s.y += dy/d*1.6; }
    s.x = (s.x + s.a*s.z + W) % W; s.y = (s.y + s.b*s.z + H) % H;
    sg.fillStyle = s.z > 1.2 ? '#7ff0ff' : '#4d9dff'; sg.beginPath(); sg.arc(s.x, s.y, s.z*1.3, 0, 7); sg.fill();
  }
  for (let i = 0; i < stars.length; i++) for (let j = i+1; j < stars.length; j++) {
    const a = stars[i], b = stars[j], d = Math.hypot(a.x-b.x, a.y-b.y);
    if (d < 130) { sg.strokeStyle = `rgba(77,157,255,${.42*(1-d/130)})`; sg.beginPath(); sg.moveTo(a.x, a.y); sg.lineTo(b.x, b.y); sg.stroke(); }
  }
  if (mouse.on) trail.push([mouse.x, mouse.y]); if (trail.length > 22 || !mouse.on) trail.shift();
  trail.forEach(([x, y], i) => { const q = i/trail.length; sg.fillStyle = `rgba(60,200,255,${q*.35})`; sg.beginPath(); sg.arc(x, y, q*13, 0, 7); sg.fill(); });
  sparks = sparks.filter(s => (s.l -= s.d) > 0);
  for (const s of sparks) { s.x += s.a; s.y += s.b; s.a *= .975; s.b = s.b*.975+.05; sg.fillStyle = `rgba(${150+s.l*100|0},${220+s.l*30|0},255,${s.l})`; sg.beginPath(); sg.arc(s.x, s.y, 1+s.l*2.6, 0, 7); sg.fill(); }
}

// ---------- the 3D face: assembles, turns, follows the pointer, gets scanned ----------
const mesh = $('mesh'), born = { t: performance.now() }, look = { x: 0, y: 0 };
const bits = TRIS.map(t => { const c = [0, 1, 2].map(k => (VERTS[t[0]][k]+VERTS[t[1]][k]+VERTS[t[2]][k])/3), l = Math.hypot(...c) || 1; return { dir: c.map(v => v/l + rnd(-.6, .6)), far: rnd(8, 34), wait: rnd(0, .45) }; });
export const rebuild = () => { born.t = performance.now(); };
export function drawFace(now = performance.now()) {
  const box = mesh.getBoundingClientRect(); if (!box.width) return;
  const k = Math.min(1.5, devicePixelRatio || 1), w = Math.round(box.width*k), h = Math.round(box.height*k);
  if (mesh.width !== w || mesh.height !== h) { mesh.width = w; mesh.height = h; }
  const g = mesh.getContext('2d'), s = Math.min(w/19.5, h/21.5), T = now/1000, age = calm ? 9 : (now-born.t)/1900;
  g.clearRect(0, 0, w, h);
  const tx = calm ? 0 : clamp((mouse.x-box.left-box.width/2)/innerWidth, -.6, .6), ty = calm ? 0 : clamp((mouse.y-box.top-box.height/2)/innerHeight, -.5, .5);
  look.x += (tx-look.x)*.07; look.y += (ty-look.y)*.07;
  const yaw = calm ? 0 : Math.sin(T*.7)*.42 + look.x*.9, pit = calm ? 0 : Math.sin(T*.5)*.1 + look.y*.6;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
  const turn = ([x, y, z]) => { const X = x*cy+z*sy, Z = z*cy-x*sy; return [X, y*cp-Z*sp, y*sp+Z*cp]; };
  const V = VERTS.map(v => turn([v[0], v[1]+.4, v[2]])), at = v => { const p = 42/(42-v[2]); return [w/2+v[0]*s*p, h/2-v[1]*s*p]; };
  // halo and orbit rings
  g.save(); g.shadowColor = '#1f6bff'; g.shadowBlur = (calm ? 80 : 75+25*Math.sin(T*2))*k; g.fillStyle = '#1f6bff'; g.globalAlpha = clamp(age-.5, 0, 1);
  g.beginPath(); OVAL.forEach((n, j) => g[j ? 'lineTo' : 'moveTo'](...at(V[n]))); g.closePath(); g.fill(); g.restore();
  const wave = calm ? -99 : ((T*.38) % 1)*24-12;
  const faces = TRIS.map((t, i) => { const q = 1-ease(clamp((age-bits[i].wait)/.55, 0, 1)); let p = t.map(n => V[n]);
    if (q > 0) { const o = bits[i].dir.map(d => d*bits[i].far*q); p = p.map(v => v.map((c, j) => c+o[j])); }
    return { p, q, z: p[0][2]+p[1][2]+p[2][2] }; }).sort((a, b) => a.z-b.z);
  g.lineJoin = 'round'; g.lineWidth = .9*k;
  for (const { p: [a, b, c], q } of faces) {
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]], n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]], l = Math.hypot(...n) || 1;
    if (n[2] < 0 && !q) continue;
    const light = Math.max(0, (n[0]*-.45+n[1]*.45+n[2]*.77)/l), hit = Math.max(0, 1-Math.abs((a[1]+b[1]+c[1])/3-wave)/1.5);
    g.globalAlpha = 1-q*.75; g.beginPath(); g.moveTo(...at(a)); g.lineTo(...at(b)); g.lineTo(...at(c)); g.closePath();
    g.fillStyle = `hsl(${216-light*8-hit*24} 100% ${clamp(8+light**1.5*60+hit*26, 0, 94)}%)`; g.fill();
    g.globalAlpha *= .5+hit*.5; g.strokeStyle = hit > .1 ? '#c8fbff' : '#8fc2ff'; g.stroke();
  }
  g.globalAlpha = 1;
  if (!calm) for (let r = 0; r < 3; r++) {
    g.save(); g.translate(w/2, h/2); g.rotate(T*(r%2 ? -.35 : .28)+r); g.strokeStyle = r === 1 ? '#35e0ff' : '#4d9dff'; g.lineWidth = 2*k; g.setLineDash([s*(1+r), s*.8, s*.2, s*.8]); g.globalAlpha = .6;
    g.beginPath(); g.ellipse(0, 0, s*(9.2+r*.55), s*(9.2+r*.55)*(.35+.1*r), 0, 0, 7); g.stroke();
    const q = T*(1.2+r*.4); g.setLineDash([]); g.globalAlpha = 1; g.fillStyle = '#e8fdff'; g.beginPath(); g.arc(Math.cos(q)*s*(9.2+r*.55), Math.sin(q)*s*(9.2+r*.55)*(.35+.1*r), 4*k, 0, 7); g.fill(); g.restore();
  }
}
// Plays over the picture before the result: points light up behind a sweeping beam. Without tracked points (side views) rings close in on eyes, nose and mouth.
export async function scanShow({ c: photo, pts, five }) {
  if (calm) return;
  const c = $('scan'), g = c.getContext('2d'), w = c.width = photo.width, h = c.height = photo.height, u = w/500, all = pts || five;
  const ys = all.map(p => p[1]), top = Math.min(...ys)-h*.05, bot = Math.max(...ys)+h*.05; c.hidden = false;
  await tween(2100, t => {
    const y = top+(bot-top)*(t < .5 ? ease(t*2) : 1-ease(t*2-1)*.999), lit = t < .5 ? y : bot;
    g.drawImage(photo, 0, 0); g.fillStyle = `rgba(0,14,50,${.5*Math.sin(Math.PI*clamp(t*1.1, 0, 1))})`; g.fillRect(0, 0, w, h);
    if (pts) {
      g.strokeStyle = 'rgba(110,190,255,.5)'; g.lineWidth = .6*u; g.beginPath();
      for (const [a, b, d] of TRIS) if (pts[a][1] < lit) { g.moveTo(...pts[a]); g.lineTo(...pts[b]); g.lineTo(...pts[d]); } g.stroke();
      g.fillStyle = '#d6fbff'; for (let n = 0; n < 468; n++) if (ys[n] < lit) { const near = Math.max(0, 1-Math.abs(ys[n]-y)/(h*.06)); g.beginPath(); g.arc(...pts[n], (1+near*3)*u, 0, 7); g.fill(); }
    } else five.forEach(([X, Y], i) => {
      const q = ease(clamp(t*1.6-i*.12, 0, 1)); if (!q) return; g.strokeStyle = '#d6fbff'; g.lineWidth = 2*u; g.setLineDash([14*u, 7*u]); g.lineDashOffset = t*160*u;
      g.beginPath(); g.arc(X, Y, (14+90*(1-q))*u, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = '#d6fbff'; g.beginPath(); g.arc(X, Y, 3.5*u*q, 0, 7); g.fill();
      g.strokeStyle = 'rgba(110,190,255,.6)'; g.lineWidth = u; g.beginPath(); for (const p of five) { g.moveTo(X, Y); g.lineTo(X+(p[0]-X)*q, Y+(p[1]-Y)*q); } g.stroke();
    });
    const b = g.createLinearGradient(0, y-h*.07, 0, y+h*.07); b.addColorStop(0, 'rgba(53,224,255,0)'); b.addColorStop(.5, 'rgba(120,235,255,.75)'); b.addColorStop(1, 'rgba(53,224,255,0)'); g.fillStyle = b; g.fillRect(0, y-h*.07, w, h*.14);
  });
  c.hidden = true;
}

// ---------- pointer toys ----------
addEventListener('pointermove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = e.pointerType === 'mouse'; if (calm || !mouse.on) return;
  root.style.setProperty('--mx', e.clientX+'px'); root.style.setProperty('--my', e.clientY+'px');
  const t = e.target.closest?.('.tile,.panel,.ring,button,.agree'); if (!t) return;
  const b = t.getBoundingClientRect(), x = (e.clientX-b.left)/b.width-.5, y = (e.clientY-b.top)/b.height-.5, m = clamp(1600/b.width, 2, 14);
  t.style.setProperty('--ry', x*m+'deg'); t.style.setProperty('--rx', -y*m+'deg');
  if (!t.dataset.fx) { t.dataset.fx = 1; t.addEventListener('pointerleave', () => { t.style.removeProperty('--rx'); t.style.removeProperty('--ry'); }); }
}, { passive: true });
document.addEventListener('pointerleave', () => { mouse.on = false; });
addEventListener('pointerdown', e => {
  if (calm) return; burst(e.clientX, e.clientY, 26);
  const b = e.target.closest?.('button:not(:disabled)'); if (!b) return;
  const q = b.getBoundingClientRect(), r = document.createElement('i'); r.className = 'ripple'; r.style.left = e.clientX-q.left+'px'; r.style.top = e.clientY-q.top+'px'; b.append(r); setTimeout(() => r.remove(), 700);
});

// ---------- letters, clock ----------
for (const h of document.querySelectorAll('h1')) { // letters fly in one by one; screen readers get the plain title
  const text = h.textContent; let n = 0; h.setAttribute('aria-label', text);
  h.replaceChildren(...text.split(' ').flatMap(w => { const o = document.createElement('span'); o.className = 'w'; o.ariaHidden = 'true';
    o.append(...[...w].map(c => { const i = document.createElement('span'); i.className = 'ch'; i.textContent = c; i.style.setProperty('--i', n++); return i; })); return [o, ' ']; }));
}
let busy = false; export const setBusy = v => { busy = v; }; // the camera scan needs the processor more than the sky does
function loop(now) {
  if (calm) return;
  if (!busy) drawSky(); if (!mesh.hidden) drawFace(now);
  requestAnimationFrame(loop);
}
new ResizeObserver(() => { if (calm) drawFace(); }).observe(mesh); addEventListener('resize', sizeSky);
sizeSky(); root.classList.toggle('calm', calm);
if (calm) drawFace(); else requestAnimationFrame(loop);
