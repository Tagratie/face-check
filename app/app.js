import { FaceLandmarker, FilesetResolver } from './vendor/vision_bundle.js';
import { pose, align, measure } from './engine.js';
import { skin } from './skin.js';
import { evaluate, puffiness, FEATURES } from './score.js';
import { VERTS, TRIS } from './mesh.js';

const $ = id => document.getElementById(id);
const css = n => { const e = document.createElement('i'); e.style.color = `var(${n})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
let tracker, stream, shown, last, run = 0;

// ---------- start picture ----------
function drawMesh() {
  const c = $('mesh'), b = c.getBoundingClientRect(), k = devicePixelRatio || 1;
  if (!b.width) return;
  c.width = b.width*k; c.height = b.height*k;
  const g = c.getContext('2d'), s = Math.min(c.width/18.5, c.height/20.5), X = v => c.width/2 + v[0]*s, Y = v => c.height/2 - (v[1]+.4)*s;
  g.lineJoin = 'round'; g.strokeStyle = css('--ink'); g.lineWidth = .7*k;
  for (const t of TRIS) {
    const [a, d, e] = t.map(i => VERTS[i]), u = [d[0]-a[0], d[1]-a[1], d[2]-a[2]], w = [e[0]-a[0], e[1]-a[1], e[2]-a[2]];
    const n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], l = Math.hypot(...n) || 1;
    const light = Math.max(0, (n[0]*-.45 + n[1]*.45 + n[2]*.77)/l);
    g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(d), Y(d)); g.lineTo(X(e), Y(e)); g.closePath();
    g.fillStyle = `hsl(${338 - light*12} ${60 + light*30}% ${34 + light*52}%)`; g.fill(); g.globalAlpha = .28; g.stroke(); g.globalAlpha = 1;
  }
}
new ResizeObserver(drawMesh).observe($('mesh'));
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { drawMesh(); if (shown) paint(shown.sel); });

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
    const [wasm, model] = await Promise.all([fetchBytes(files.wasmBinaryPath, 0), fetchBytes('./vendor/face_landmarker.task', 1)]);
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
  drawMesh();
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
  stream = s; say('');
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
      if (r.lm) { const g = live.getContext('2d'); g.fillStyle = hint ? '#fff' : '#ffd83d'; for (const p of r.lm) g.fillRect(p.x*cv.width-1.5, p.y*cv.height-1.5, 3, 3); }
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
    say(''); finish(r, c);
  } catch (e) { console.error(e); say('That file could not be opened as a picture. Try a JPG or PNG.', true); }
  finally { $('file').value = ''; }
}
$('pick').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', e => photo(e.target.files[0]));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if ($('result').hidden && !$('cam').disabled) photo(e.dataTransfer.files[0]); });

// ---------- result ----------
function finish(r, canvas) {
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
  shown = { e, r, canvas, sel: null };
  $('num').textContent = e.overall.toFixed(1);
  $('groups').replaceChildren(...e.groups.map(g => {
    const row = el('div', null, 'g'), t = el('span', null, 't'), i = el('i');
    i.style.width = (g.score == null ? 0 : g.score*10) + '%'; t.append(i);
    row.append(el('span', g.name), t, el('b', g.score == null ? 'n/a' : g.score.toFixed(1))); return row;
  }));
  $('notes').replaceChildren(...notes.map(n => el('li', n)));
  const used = e.items.filter(i => !i.skipped), out = used.filter(i => i.level !== 'typical').sort((a, b) => Math.abs(b.z)-Math.abs(a.z));
  $('standLead').textContent = out.length
    ? 'These are furthest from average, strongest first. Most faces have three to six. Different is not wrong, and you do not have to change any of it.'
    : 'Nothing is far from average in this scan.';
  $('stand').replaceChildren(...out.map(card));
  $('fine').replaceChildren(...used.filter(i => i.level === 'typical').map(i => {
    const b = el('button', i.name); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { paint(i); $('photo').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }); b.dataset.id = i.id; return b;
  }));
  const sk = e.items.filter(i => i.skipped); $('skipWrap').hidden = !sk.length;
  $('skipped').replaceChildren(...sk.map(i => el('li', `${i.name}. ${i.skipped}`)));
  $('start').hidden = true; $('result').hidden = false;
  paint(out[0] || null); scrollTo(0, 0); $('rh').focus({ preventScroll: true });
}
function card(i) {
  const d = el('details'), s = el('summary'), box = el('div'), left = el('div'), right = el('div'), ul = el('ul');
  s.append(el('b', i.name), el('em', i.level === 'clear' ? 'Stands out' : 'Slightly off average'), el('span', i.text));
  const sc = el('div', null, 'scale'), mark = el('u'), band = el('i');
  if (i.kind !== 'two') { band.style.left = 0; band.style.width = '33.33%'; }
  mark.style.left = Math.max(1, Math.min(99, i.kind === 'two' ? 50 + i.z*16.67 : i.z*33.33)) + '%'; sc.append(band, mark);
  const f = v => v.toFixed(i.dp), lo = i.mid-i.sd, hi = i.mid+i.sd;
  left.append(el('h3', 'Where you are'), sc, el('p', `You: ${f(i.value)} ${i.unit}. Typical: ${i.kind === 'two' ? `${f(lo)} to ${f(hi)}` : `up to ${f(hi)}`}.`, 'vals'));
  i.tips.forEach(t => ul.append(el('li', t))); right.append(el('h3', 'What you can do, if you want to'), ul);
  const pic = el('canvas', null, 'pic'); pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `${i.name} drawn on your photo`);
  left.append(pic); box.append(left, right); d.append(s, box);
  d.addEventListener('toggle', () => { if (!d.open) return; paint(i); const p = $('photo'); pic.width = p.width; pic.height = p.height; pic.getContext('2d').drawImage(p, 0, 0); });
  return d;
}
function paint(i) {
  shown.sel = i;
  const { canvas, r } = shown, c = $('photo'), xs = r.lm.map(p => p.x*canvas.width), ys = r.lm.map(p => p.y*canvas.height);
  // Crop around the face so the overlay is easy to see.
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = (y1-y0)*.35;
  const L = Math.max(0, x0-pad), T = Math.max(0, y0-pad), w = Math.min(canvas.width, x1+pad)-L, h = Math.min(canvas.height, y1+pad*.7)-T;
  const k = 900/w; c.width = 900; c.height = Math.round(h*k);
  const g = c.getContext('2d'), P = n => [(xs[n]-L)*k, (ys[n]-T)*k];
  g.drawImage(canvas, L, T, w, h, 0, 0, c.width, c.height);
  g.fillStyle = 'rgba(255,255,255,.55)'; for (let n = 0; n < 468; n++) { const [x, y] = P(n); g.fillRect(x-1, y-1, 2.4, 2.4); }
  g.lineCap = 'round';
  for (const [col, wd] of [['#2a1230', 11], ['#ffd83d', 6]]) {
    g.strokeStyle = col; g.lineWidth = wd;
    for (const [a, b] of i?.lines || []) { g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke(); }
    for (const n of i?.spots || []) { g.beginPath(); g.arc(...P(n), (x1-x0)*k*.05, 0, 7); g.stroke(); }
  }
  $('caption').textContent = i ? `Showing: ${i.name}` : 'All 478 tracked points';
  for (const b of $('fine').children) b.setAttribute('aria-pressed', String(b.dataset.id === i?.id));
}
$('again').addEventListener('click', () => { $('result').hidden = true; $('start').hidden = false; shown = null; $('photo').width = 0; drawMesh(); scrollTo(0, 0); });
