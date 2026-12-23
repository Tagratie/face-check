import { FaceLandmarker, FilesetResolver } from './vendor/vision_bundle.js';
import { pose, align, measure } from './engine.js';
import { skin } from './skin.js';
import { evaluate, puffiness, FEATURES } from './score.js';
import { moving, tween, countUp, scramble, burst, drawFace, rebuild, scanShow, setBusy } from './fx.js';

const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
let tracker, stream, shown, last, run = 0;

// ---------- tracker ----------
const say = (t, bad) => { $('status').textContent = t; $('status').classList.toggle('bad', !!bad); };
const ready = () => { const on = tracker && $('agree').checked; $('cam').disabled = $('pick').disabled = !on; };
$('agree').addEventListener('change', ready);
(async () => {
  try {
    const files = await FilesetResolver.forVisionTasks('./vendor/wasm'), got = [0, 0];
    // Real byte counts. Hosts compress files, so Content-Length can't be trusted; TOTAL is the unpacked size.
    const TOTAL = 9574032 + 3758596;
    const fetchBytes = async (url, n) => {
      const r = await fetch(url); if (!r.ok) throw Error(`${url}: ${r.status}`);
      const rd = r.body.getReader(), parts = [];
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[n] += value.length; $('load').value = Math.min(100, (got[0]+got[1])/TOTAL*100); }
      return new Blob(parts, { type: n ? 'application/octet-stream' : 'application/wasm' });
    };
    const get = (url, n) => fetchBytes(url, n).catch(() => { got[n] = 0; return new Promise(r => setTimeout(r, 800)).then(() => fetchBytes(url, n)); });
    const [wasm, model] = await Promise.all([get(files.wasmBinaryPath, 0), get('./vendor/face_landmarker.task', 1)]);
    const wasmUrl = URL.createObjectURL(wasm); files.wasmBinaryPath = wasmUrl;
    tracker = await FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), delegate: 'CPU' },
      runningMode: 'IMAGE', numFaces: 2, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
    URL.revokeObjectURL(wasmUrl); $('load').hidden = true; say(''); ready();
  } catch (e) { console.error(e); say('The face tracker did not load. Check your connection and reload the page.', true); $('load').hidden = true; }
})();

// One look at one image. Returns a problem in plain words, or everything measured.
function look(canvas) {
  const w = canvas.width, h = canvas.height, r = tracker.detect(canvas);
  if (!r.faceLandmarks.length) return { problem: 'No face found', fatal: true };
  if (r.faceLandmarks.length > 1) return { problem: 'More than one face. Only one at a time', fatal: true };
  const lm = r.faceLandmarks[0], mat = r.facialTransformationMatrixes[0].data, q = pose(mat);
  const bs = Object.fromEntries(r.faceBlendshapes[0].categories.map(c => [c.categoryName, c.score]));
  const size = Math.hypot((lm[234].x-lm[454].x)*w, (lm[234].y-lm[454].y)*h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const m = { ...measure(align(lm, w, h, mat)), ...skin(ctx, lm, w, h) };
  const out = { lm, m, yaw: Math.abs(q.yaw), pitch: Math.abs(q.pitch-4), size, share: size/w,
    smile: (bs.mouthSmileLeft+bs.mouthSmileRight)/2, jaw: bs.jawOpen, blink: (bs.eyeBlinkLeft+bs.eyeBlinkRight)/2 };
  const xs = lm.map(p => p.x), ys = lm.map(p => p.y);
  if (Math.min(...xs) < 0 || Math.max(...xs) > 1 || Math.min(...ys) < 0 || Math.max(...ys) > 1) return { ...out, problem: 'Your whole face needs to be in the picture', fatal: true };
  if (size < 90) return { ...out, problem: 'Your face is too small in the picture. Come closer', fatal: true };
  if (out.yaw > 15) return { ...out, problem: 'Turn your face straight to the camera', fatal: true };
  if (out.pitch > 16) return { ...out, problem: 'Hold the camera level with your eyes', fatal: true };
  return out;
}

// ---------- camera ----------
const NEED = 24, median = a => a.slice().sort((x, y) => x-y)[a.length >> 1];
function stopCam() {
  run++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null;
  for (const i of ['video', 'live', 'coach', 'stop']) $(i).hidden = true;
  for (const i of ['mesh', 'cam', 'pick']) $(i).hidden = false;
  setBusy(false); rebuild(); drawFace();
}
$('stop').addEventListener('click', stopCam);
$('cam').addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getUserMedia) return say('This browser cannot use the camera here. Choose a photo instead.', true);
  const me = ++run; say('Waiting for the camera');
  let s;
  try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } } }); }
  catch (e) {
    return say(e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in the address bar, or choose a photo.'
      : e.name === 'NotFoundError' ? 'No camera found. Choose a photo instead.' : 'The camera could not start. Another app may be using it.', true);
  }
  if (me !== run) return s.getTracks().forEach(t => t.stop());
  stream = s; say(''); setBusy(true);
  const v = $('video'), live = $('live'); v.srcObject = s; await v.play();
  for (const i of ['video', 'live', 'coach', 'stop']) $(i).hidden = false;
  for (const i of ['mesh', 'cam', 'pick']) $(i).hidden = true;
  const cv = document.createElement('canvas'), good = []; let best = null;
  const step = () => {
    if (me !== run) return;
    if (v.videoWidth) {
      cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0);
      const r = look(cv);
      const hint = r.problem || (r.yaw > 5 ? 'Turn your face straight to the camera' : r.pitch > 10 ? 'Hold the camera level with your eyes'
        : r.share > .5 ? 'Move back a little' : r.smile > .35 || r.jaw > .12 ? 'Relax your face and close your mouth'
        : r.m.light < 28 ? 'Too dark. Find more light' : r.m.lightGap > 25 ? 'Light is coming from one side. Face it' : '');
      $('hint').textContent = hint || 'Hold still';
      live.width = cv.width; live.height = cv.height;
      if (r.lm) { const g = live.getContext('2d'); g.fillStyle = hint ? '#fff' : '#1f6bff'; for (const p of r.lm) g.fillRect(p.x*cv.width-1.5, p.y*cv.height-1.5, 3, 3); }
      if (!hint && r.blink < .45) {
        good.push(r);
        if (!best || r.yaw < best.r.yaw) { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); best = { r, c }; }
      }
      $('prog').style.width = good.length/NEED*100 + '%';
      if (good.length >= NEED) {
        const m = Object.fromEntries(Object.keys(good[0].m).map(k => [k, median(good.map(x => x.m[k]))]));
        stopCam(); return finish({ ...best.r, m }, best.c);
      }
    }
    setTimeout(step, 60);
  };
  step();
});

// ---------- photo ----------
async function photo(file) {
  if (!file) return;
  run++; if (stream) stopCam();
  say('Measuring');
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1400/Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width*k); c.height = Math.round(bmp.height*k);
    c.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    const r = look(c);
    if (r.problem) return say(r.problem + '. Try another photo.', true);
    say(''); await finish(r, c);
  } catch (e) { console.error(e); say('That file could not be opened as a picture. Try a JPG or PNG.', true); }
  finally { $('file').value = ''; }
}
$('pick').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', e => photo(e.target.files[0]));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if ($('result').hidden && !$('cam').disabled) photo(e.dataTransfer.files[0]); });

// ---------- result ----------
async function finish(r, canvas) {
  const me = run; $('cam').disabled = $('pick').disabled = true; say(moving() ? 'Measuring 478 points' : '');
  try { await scanShow(canvas, r.lm); } finally { say(''); ready(); }
  if (me !== run) return;
  const skip = {}, damp = {}, notes = [], m = r.m;
  const drop = (ids, why) => ids.forEach(i => skip[i] = why);
  m.puffiness = puffiness(m);
  if (r.smile > .35) { notes.push('You were smiling, so the mouth, nose width and eye openness were left out. A relaxed face gives a fuller result.'); drop(['mouthWidth', 'mouthLevel', 'lipFull', 'lipRatio', 'noseWidth'], 'You were smiling, which stretches it.'); drop(['puffiness', 'eyeOpen'], 'Smiling lifts the cheeks and narrows the eyes.'); }
  if (r.jaw > .12) drop(['lowerThird', 'chin', 'faceRatio', 'lipFull', 'lipRatio', 'puffiness'], 'Your mouth was open.');
  if (r.blink > .5) drop(['eyeOpen', 'puffiness'], 'Your eyes were partly closed.');
  if (m.lightGap > 25 || m.light < 28) drop(['underEye', 'redness'], 'The light was too dark or came from one side.');
  if (r.yaw > 5) { for (const f of FEATURES) if (f.group === 'Symmetry') damp[f.id] = .4; notes.push('Your head was turned a little, which looks like asymmetry. Symmetry counts for less here.'); }
  if (r.share > .5) notes.push('The camera was close. That makes the nose look wider and the face narrower.');
  if (r.size < 180) notes.push('Your face is small in this picture, so fine details are rough.');
  const e = evaluate(m, skip, damp);
  if (last && Number.isFinite(last.puffiness) && !skip.puffiness) {
    const d = m.puffiness - last.puffiness;
    notes.push(Math.abs(d) < .4 ? 'Puffiness signs are about the same as in your last scan.' : `Puffiness signs are ${d > 0 ? 'higher' : 'lower'} than in your last scan.`);
  }
  last = skip.puffiness ? last : { puffiness: m.puffiness };
  const off = e.items.filter(i => i.level && i.level !== 'typical').sort((a, b) => Math.abs(b.z)-Math.abs(a.z));
  shown = { e, r, canvas, off, sel: null, filter: 'all', map: false, fresh: true };
  $('num').textContent = e.overall.toFixed(1);
  $('groups').replaceChildren(...e.groups.map((g, n) => {
    const row = el('div', null, 'g'), t = el('span', null, 't'), i = el('i');
    i.style.width = (g.score == null ? 0 : g.score*10) + '%'; i.style.setProperty('--i', n); t.append(i);
    row.append(el('span', g.name), t, el('b', g.score == null ? 'n/a' : g.score.toFixed(1))); return row;
  }));
  $('notes').replaceChildren(...notes.map(n => el('li', n)));
  $('standLead').textContent = 'Select any feature to see it on your photo, with its details. ' + (off.length
    ? 'The ones with a bright edge are furthest from average. Most faces have three to six. Different is not wrong.'
    : 'Nothing is far from average in this scan.');
  $('start').hidden = true; $('result').hidden = false;
  select(off[0] || e.items[0]); scrollTo(0, 0); $('rh').focus({ preventScroll: true });
  countUp($('num'), e.overall);
  tween(1600, t => $('arc').setAttribute('stroke-dasharray', `${e.overall*10*(1-(1-t)**3)} 100`)).then(() => { const b = document.querySelector('.ring').getBoundingClientRect(); burst(b.left+b.width/2, b.top+b.height/2, 130); });
}
const LABEL = { typical: 'Typical', slight: 'Slightly off average', clear: 'Stands out' };
const list = () => shown.filter === 'off' ? shown.off : shown.e.items;
function tiles() {
  const tile = i => {
    const b = el('button', null, 'tile' + (i.level && i.level !== 'typical' ? ' off' : '')); b.style.setProperty('--i', n++); b.type = 'button'; b.dataset.id = i.id;
    b.setAttribute('aria-pressed', String(!shown.map && shown.sel === i));
    b.append(el('span', i.name), el('b', i.skipped ? 'n/a' : i.score.toFixed(1)), el('small', i.skipped ? 'Not scored this time' : LABEL[i.level]));
    b.addEventListener('click', () => { select(i); toPhoto(); }); return b;
  };
  let n = 0; const fresh = shown.fresh; shown.fresh = false;
  const block = (name, L) => { const d = el('div', null, 'tiles' + (fresh ? ' in' : '')); d.append(...L.map(tile)); return name ? [el('h3', name), d] : [d]; };
  const kids = shown.filter === 'off' ? (shown.off.length ? block('', shown.off) : [el('p', 'Nothing is far from average in this scan.')])
    : shown.e.groups.flatMap(g => block(g.name, shown.e.items.filter(i => i.group === g.name)));
  const had = document.activeElement?.dataset?.id;
  $('tiles').replaceChildren(...kids);
  if (had) $('tiles').querySelector(`[data-id="${had}"]`)?.focus({ preventScroll: true });
  $('fAll').setAttribute('aria-pressed', String(shown.filter === 'all')); $('fOff').setAttribute('aria-pressed', String(shown.filter === 'off')); $('fMap').setAttribute('aria-pressed', String(shown.map));
}
// On narrow screens the photo sits above the list, so bring it back into view.
function toPhoto() { if (innerWidth <= 900) $('explore').scrollIntoView({ behavior: moving() ? 'smooth' : 'auto' }); }
$('fAll').addEventListener('click', () => { shown.filter = 'all'; shown.fresh = true; tiles(); });
$('fOff').addEventListener('click', () => { shown.filter = 'off'; shown.fresh = true; if (shown.off.length && !shown.off.includes(shown.sel)) select(shown.off[0]); else tiles(); });
$('fMap').addEventListener('click', () => { shown.map = !shown.map; animate(); tiles(); if (shown.map) toPhoto(); });

function select(i) {
  shown.sel = i; shown.map = false;
  const head = el('div', null, 'dh'), left = el('div'), kids = [head], pc = i.unit.startsWith('of face'), f = v => pc ? (v*100).toFixed(1) : v.toFixed(i.dp), lo = i.mid-i.sd, hi = i.mid+i.sd;
  left.append(el('h3', i.name), el('p', i.skipped ? 'Not scored this time' : LABEL[i.level], 'small')); head.append(left, el('b', i.skipped ? 'n/a' : i.score.toFixed(1)));
  const nav = el('div', null, 'nav');
  for (const [t, d] of [['Previous', -1], ['Next', 1]]) { const b = el('button', t); b.type = 'button'; b.id = 'nav' + t;
    b.addEventListener('click', () => { const L = list(), n = L.length; select(L[(L.indexOf(shown.sel)+d+n)%n]); $('nav' + t).focus({ preventScroll: true }); }); nav.append(b); }
  if (i.skipped) kids.push(el('p', `${i.skipped} The photo shows where it is measured. Scan again to get a score.`));
  else {
    const typical = i.level === 'typical', sc = el('div', null, 'scale'), mark = el('u'), band = el('i');
    if (i.kind !== 'two') { band.style.left = 0; band.style.width = '33.33%'; }
    mark.style.left = Math.max(1, Math.min(99, i.kind === 'two' ? 50 + i.z*16.67 : i.z*33.33)) + '%'; sc.append(band, mark);
    kids.push(el('p', typical ? 'This is within the typical range. There is nothing to change here.' : i.text), sc,
      el('p', `You: ${f(i.value)}${pc ? '%' : ''} ${i.unit}. Typical: ${i.kind === 'two' ? `${f(lo)} to ${f(hi)}` : `up to ${f(hi)}`}${pc ? '%' : ''}.`, 'small'));
    kids.push(nav);
    if (!typical) { const ul = el('ul'); ul.append(...i.tips.map(t => el('li', t))); kids.push(el('h4', 'What you can do, if you want to'), ul); }
  }
  if (i.skipped) kids.push(nav);
  $('detail').replaceChildren(...kids); $('detail').classList.add('pop'); scramble(left.firstChild, i.name); if (!i.skipped) countUp(head.lastChild, i.score, 600); animate(); tiles();
}
let paintRun = 0; // a newer selection cancels the drawing of the older one
function animate() { const me = ++paintRun; tween(shown.map ? 1500 : 650, t => { if (me === paintRun && shown) paint(1-(1-t)**3); }); }
function paint(grow = 1) {
  const { canvas, r, sel, map, e } = shown, c = $('photo'), xs = r.lm.map(p => p.x*canvas.width), ys = r.lm.map(p => p.y*canvas.height);
  // Crop around the face so the overlay is easy to see.
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = (y1-y0)*.35;
  const L = Math.max(0, x0-pad), T = Math.max(0, y0-pad), w = Math.min(canvas.width, x1+pad)-L, h = Math.min(canvas.height, y1+pad*.7)-T;
  const k = 900/w; c.width = 900; c.height = Math.round(h*k);
  const g = c.getContext('2d'), P = n => [(xs[n]-L)*k, (ys[n]-T)*k];
  g.drawImage(canvas, L, T, w, h, 0, 0, c.width, c.height);
  const N = map ? e.items.length : 1; let idx = 0;
  g.fillStyle = 'rgba(255,255,255,.7)'; for (let n = 0; n < 468; n++) { const [x, y] = P(n); g.fillRect(x-1, y-1, 2.4, 2.4); }
  g.lineCap = 'round';
  const items = map ? e.items : [sel], thin = map ? .45 : 1;
  for (const [col, wd, blur] of [['#1f6bff', 14, 46], ['#1f6bff', 11, 18], ['#fff', 4.5, 0]]) {
    g.strokeStyle = g.fillStyle = col; g.lineWidth = wd*thin; g.shadowColor = '#1f6bff'; g.shadowBlur = blur*thin;
    idx = 0;
    for (const i of items) {
      const q = Math.max(0, Math.min(1, map ? grow*2-idx++/N : grow)); if (!q) continue;
      for (const [a, b] of i.lines) { g.beginPath(); g.moveTo(...P(a)); const A = P(a), B = P(b), M = [A[0]+(B[0]-A[0])*q, A[1]+(B[1]-A[1])*q]; g.lineTo(...M); g.stroke(); for (const n of [A, M]) { g.beginPath(); g.arc(...n, wd*thin*.9, 0, 7); g.fill(); } }
      for (const n of i.spots || []) { g.beginPath(); g.arc(...P(n), (x1-x0)*k*(.05+.12*(1-q)), 0, 7*q); g.stroke(); }
    }
  }
  g.shadowBlur = 0;
  c.setAttribute('aria-label', `Your photo with ${map ? 'all features' : sel.name.toLowerCase()} drawn on it`);
}
$('again').addEventListener('click', () => { $('result').hidden = true; $('start').hidden = false; shown = null; $('photo').width = 0; rebuild(); drawFace(); scrollTo(0, 0); });
