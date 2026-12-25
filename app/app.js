import { FaceLandmarker, FilesetResolver } from './vendor/vision_bundle.js';
import { loadNets, findFaces, cut, frame, angle, upright, rate, together, closer } from './vision.js';
import { pose, align, measure } from './engine.js';
import { skin } from './skin.js';
import { TRIS } from './mesh.js';
import { evaluate, isMan, says, full, odd } from './score.js';
import { moving, tween, countUp, scramble, burst, drawFace, rebuild, setLoad } from './fx.js';
import { openLab, closeLab, labPhoto, scanShow, tell } from './scan.js';
import { drawCard, portrait } from './card.js';

const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const nap = ms => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let tracker, stream, shown, last, run = 0;

// ---------- loading ----------
const say = (t, bad) => { $('status').textContent = t; $('status').classList.toggle('bad', !!bad); }, fail = t => { closeLab(); say(t, true); };
const ready = () => { $('cam').disabled = $('pick').disabled = !tracker; };
(async () => {
  try {
    const files = await FilesetResolver.forVisionTasks('./vendor/wasm'), got = {};
    // Real byte counts. Hosts compress files, so Content-Length can't be trusted; TOTAL is the unpacked size.
    const TOTAL = 9574032 + 3758596 + 14848852 + 229738 + 15206120 + 25028126;
    const fetchBytes = async url => {
      got[url] = 0; const r = await fetch(url); if (!r.ok) throw Error(`${url}: ${r.status}`);
      const rd = r.body.getReader(), parts = [];
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[url] += value.length; const q = Math.min(1, Object.values(got).reduce((a, b) => a+b)/TOTAL); $('load').value = q*100; setLoad(q*.98); }
      return new Blob(parts, { type: 'application/wasm' });
    };
    const get = url => fetchBytes(url).catch(() => nap(800).then(() => fetchBytes(url)));
    const bytes = url => get(url).then(b => b.arrayBuffer());
    const [wasm, model, ort, find, rater, second] = await Promise.all([get(files.wasmBinaryPath), bytes('./vendor/face_landmarker.task'), bytes('./vendor/ort/ort-wasm-simd-threaded.wasm'), bytes('./vendor/yunet.onnx'), bytes('./vendor/rater.onnx'), bytes('./vendor/second.onnx')]);
    say('Starting'); await nap(30);
    const wasmUrl = URL.createObjectURL(wasm); files.wasmBinaryPath = wasmUrl;
    await loadNets({ wasm: ort, find, rate: rater, second });
    tracker = await FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1,
      minFaceDetectionConfidence: .2, minFacePresenceConfidence: .2, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
    URL.revokeObjectURL(wasmUrl); $('load').hidden = true; setLoad(1); say(''); ready();
  } catch (e) { console.error(e); say('The face tracker did not load. Check your connection and reload the page.', true); $('load').hidden = true; }
})();

// ---------- one face ----------
const CHILD = 1; // from training/scale.py: stops nearly all children and hardly any grown-up
const between = (L, a, b) => ({ x: (L[a].x+L[b].x)/2, y: (L[a].y+L[b].y)/2 });
// Tracks 478 points on one face, turned upright and enlarged first, so tilt and size don't matter. From the far side of a
// full side view there is nothing to track; then lm stays null and only the whole-face rating is used.
function study(canvas, f, twice) {
  const up = upright(canvas, f), W = up.canvas.width, r = tracker.detect(up.canvas), s = { f, m: {}, lm: null, yaw: angle(f), pitch: 0, smile: 0, jaw: 0, blink: 0, light: 60, lightGap: 0, looks: [] };
  if (!r.faceLandmarks.length) return s;
  const L = r.faceLandmarks[0], q = pose(r.facialTransformationMatrixes[0].data), at = p => up.at(p.x, p.y);
  const [ax, ay] = at(between(L, 33, 133)), [bx, by] = at(between(L, 362, 263)), miss = Math.max(Math.hypot(ax-f.p[0][0], ay-f.p[0][1]), Math.hypot(bx-f.p[1][0], by-f.p[1][1]));
  if (miss > frame(f).half*.45) return s; // that was some other face
  const face = d => Object.fromEntries(d.faceBlendshapes[0].categories.map(c => [c.categoryName, c.score])), bs = face(r), looks = [{ b: bs, yaw: q.yaw, pitch: q.pitch }], { light, lightGap, ...sk } = skin(up.canvas.getContext('2d', { willReadFrequently: true }), L, W, W);
  const m = measure(align(L, W, W, r.facialTransformationMatrixes[0].data)); let yaw = Math.abs(q.yaw);
  // The tracker is never quite the same on both sides. So a photo is measured a second time, mirrored, and the average counts.
  if (twice) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = W; g.setTransform(-1, 0, 0, 1, W, 0); g.drawImage(up.canvas, 0, 0);
    const b = tracker.detect(c), M = b.faceLandmarks[0];
    if (M && Math.hypot(1-M[1].x-L[1].x, M[1].y-L[1].y) < .08) { const T = b.facialTransformationMatrixes[0].data, n = measure(align(M, W, W, T)), p = pose(T); for (const k in m) m[k] = (m[k]+n[k])/2; yaw = (yaw+Math.abs(p.yaw))/2; looks.push({ b: face(b), yaw: p.yaw, pitch: p.pitch }); }
  }
  const [x0, y0] = up.at(0, 0), [x1, y1] = up.at(1, 0), size = Math.hypot(x1-x0, y1-y0); // z is only for the head in 3D while analysing
  return Object.assign(s, { lm: L.map(p => { const [x, y] = at(p); return { x, y, z: p.z*size }; }), yaw, pitch: Math.abs(q.pitch-4), light, lightGap, looks,
    m: { ...m, ...sk },
    smile: (bs.mouthSmileLeft+bs.mouthSmileRight)/2, jaw: bs.jawOpen, blink: (bs.eyeBlinkLeft+bs.eyeBlinkRight)/2 });
}
// If the face finder sees nothing, the point tracker gets a try on the whole picture.
function lastTry(canvas) {
  const L = tracker.detect(canvas).faceLandmarks[0]; if (!L) return [];
  const P = p => [p.x*canvas.width, p.y*canvas.height], xs = L.map(p => p.x*canvas.width), ys = L.map(p => p.y*canvas.height), x = Math.min(...xs), y = Math.min(...ys);
  return [{ score: .5, box: [x, y, Math.max(...xs)-x, Math.max(...ys)-y], p: [between(L, 33, 133), between(L, 362, 263), L[1], L[61], L[291]].map(P) }];
}

// ---------- camera ----------
const NEED = 24, KEEP = 4, median = a => a.slice().sort((x, y) => x-y)[a.length >> 1];
function stopCam() { run++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null; $('view').hidden = $('stop').hidden = true; }
$('stop').addEventListener('click', () => { stopCam(); closeLab(); rebuild(); });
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
  stream = s; say(''); openLab('Show your face to the camera'); $('lab').className = '';
  const v = $('video'), live = $('live'); v.srcObject = s; $('view').hidden = $('stop').hidden = false; await v.play();
  // Every look at your face counts, from any angle. Good ones count more, so the hints speed it up but never block it.
  const cv = document.createElement('canvas'), good = []; let done = 0, best = [];
  const step = async () => {
    if (me !== run) return;
    if (v.videoWidth) {
      cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0);
      const f = (await findFaces(cv, true)).faces[0]; if (me !== run) return;
      let hint = 'Show your face to the camera', r = null;
      if (f) {
        r = study(cv, f); const share = f.box[2]/cv.width;
        hint = share < .12 ? 'Come a little closer' : share > .6 ? 'Move back a little' : r.lm && r.light < 28 ? 'More light would help'
          : r.yaw > 10 ? 'Any angle works. Face the camera to measure everything' : r.blink > .5 ? 'Open your eyes' : r.lightGap > 25 ? 'Light comes from one side. Face it' : '';
        done += hint ? .4 : 1; if (!hint) good.push(r);
        // Keep the clearest pictures for the rating.
        const value = (hint ? 0 : 1) + (r.lm ? .5 : 0) - r.yaw/90 - r.blink*.3 - odd(r.looks).all*.6 + Math.min(.3, share)*Math.random()*.2;
        if (best.length < KEEP || value > best.at(-1).value) {
          const c = best.length < KEEP ? document.createElement('canvas') : best.pop().c; c.width = cv.width; c.height = cv.height; c.getContext('2d', { willReadFrequently: true }).drawImage(cv, 0, 0);
          best.push({ value, r, c }); best.sort((a, b) => b.value-a.value);
        }
      }
      tell(hint || 'Hold still');
      live.width = cv.width; live.height = cv.height;
      if (f) { const g = live.getContext('2d'), pts = r.lm ? r.lm : f.p.map(([x, y]) => ({ x, y })), d = (r.lm ? .0035 : .012)*cv.width; g.fillStyle = `rgba(255,255,255,${hint ? .45 : .95})`; for (const p of pts) g.fillRect(p.x-d/2, p.y-d/2, d, d);
        if (r.lm) { g.strokeStyle = `rgba(255,255,255,${hint ? .12 : .3})`; g.lineWidth = d*.3; g.beginPath(); for (const [a, b, c] of TRIS) { g.moveTo(pts[a].x, pts[a].y); g.lineTo(pts[b].x, pts[b].y); g.lineTo(pts[c].x, pts[c].y); } g.stroke(); } }
      $('prog').style.width = Math.min(100, done/NEED*100) + '%';
      if (done >= NEED) {
        const nets = []; tell('Rating'); await nap(30);
        for (const b of best) { nets.push(await rate(b.c, b.r.f, 2)); await nap(0); if (me !== run) return; }
        const net = together(nets), b = best[0].r;
        const m = good.length < 5 ? b.m : Object.fromEntries(Object.keys(good[0].m).map(k => [k, median(good.map(x => x.m[k]))]));
        stopCam(); return finish({ ...b, m, net, live: true, looks: best.flatMap(x => x.r.looks) }, best[0].c, [b.f]);
      }
    }
    setTimeout(step, 50);
  };
  step();
});

// ---------- photo ----------
const BIG = 2400; // longest side worked with. Phones can't hold a full 48 megapixel picture in a canvas.
async function photo(file) {
  if (!file) return;
  if (stream) stopCam(); const me = ++run; say(''); $('cam').disabled = $('pick').disabled = true; openLab('Looking for a face');
  try {
    let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bmp = await viaTag(file); }
    const k = Math.min(1, BIG/Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width*k)); c.height = Math.max(1, Math.round(bmp.height*k));
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    labPhoto(c); await nap(moving() ? 650 : 30); const found = await findFaces(c); if (me !== run) return;
    if (!found.faces.length) found.faces = lastTry(found.canvas);
    if (!found.faces.length) return fail('No face found in this picture. Try one where the face is bigger or brighter.');
    await open(found.canvas, found.faces, 0, true);
  } catch (e) { console.error(e); if (me === run) fail('That file could not be opened as a picture. Try a JPG or PNG.'); }
  finally { $('file').value = ''; ready(); }
}
// Some browsers can't decode every format directly; an ordinary image tag knows more of them.
function viaTag(file) {
  const u = URL.createObjectURL(file), i = new Image(); i.src = u;
  return i.decode().then(() => { const c = document.createElement('canvas'), w = i.naturalWidth, h = i.naturalHeight, k = Math.min(1, BIG/Math.max(w, h)); if (!w) throw Error('empty picture'); c.width = Math.max(1, Math.round(w*k)); c.height = Math.max(1, Math.round(h*k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c; }).finally(() => URL.revokeObjectURL(u));
}
// Rates face number n of a picture. auto: nobody picked it, so if it is a child, the next face gets its turn.
async function open(canvas, faces, n, auto) {
  const me = run; openLab('Rating'); if (!auto) labPhoto(canvas); tell('Rating'); await nap(30);
  let c = canvas, f = faces[n], net = await rate(c, f);
  if (net.turn[0] < .5) { const z = await findFaces(cut(c, f)); if (z.faces.length) { c = z.canvas; f = z.faces[0]; net = await rate(c, f); } } // only this person lies on the side
  if (me !== run) return;
  if (net.child > CHILD && faces.length > 1) { if (!auto) { closeLab(); return 'child'; } if (n+1 < faces.length) return open(canvas, faces, n+1, true); }
  await finish({ ...study(c, f, true), net }, c, faces, n, canvas);
}
$('pick').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', e => photo(e.target.files[0]));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if ($('result').hidden && !$('cam').disabled) photo(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = [...e.clipboardData?.files || []].find(f => f.type.startsWith('image/')); if (f && $('result').hidden && !$('cam').disabled) photo(f); });

// ---------- result ----------
// The part of the picture around the face, enlarged to draw on. pts: the tracked points in it. five: eyes, nose and mouth corners.
function closeUp(canvas, r) {
  const { c: [cx, cy], half } = frame(r.f), R = half*1.55, L = clamp(cx-R, 0, canvas.width), T = clamp(cy-R, 0, canvas.height), w = clamp(cx+R, 0, canvas.width)-L, h = clamp(cy+R*1.05, 0, canvas.height)-T, k = 900/w;
  const c = document.createElement('canvas'); c.width = 900; c.height = Math.round(h*k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, L, T, w, h, 0, 0, c.width, c.height);
  return { c, pts: r.lm && r.lm.map(p => [(p.x-L)*k, (p.y-T)*k]), five: r.f.p.map(([x, y]) => [(x-L)*k, (y-T)*k]), mid: [(r.f.box[0]+r.f.box[2]/2-L)*k, (r.f.box[1]+r.f.box[3]/2-T)*k], wide: Math.max(r.f.box[2], r.f.box[3]*.8)*k };
}
async function finish(r, canvas, faces, n = 0, group = canvas) {
  const me = run, { net } = r; $('cam').disabled = $('pick').disabled = true;
  if (net.child > CHILD) { ready(); shown = null; $('result').hidden = true; $('start').hidden = false; return fail('This looks like a young child. Face Check does not rate children.'); }
  const wait = closer(net); r.odd = odd(r.looks, net); net.odd = r.odd.all; // the second network works while the scan runs
  r.before = last; const pic = closeUp(canvas, r), found = judge(r, canvas, faces), [x, y, w, h] = r.f.box, five = { five: r.f.p, mid: [x+w/2, y+h/2], wide: Math.max(w, h*.8) };
  const parts = found.e.items.filter(i => !i.skipped).map(i => ({ name: i.name, value: says(i, i.value), lines: i.lines, spots: i.spots || [], at: place(five, i.spot) }));
  await scanShow({ canvas, face: r.f, pts: r.lm, parts, wait }, () => { ready(); if (me === run) show(r, judge(r, canvas, faces), pic, canvas, faces, n, group); });
}
// What the numbers and the notes say. Runs again when someone switches between man and woman.
function judge(r, canvas, faces) {
  const { m, net } = r;
  const skip = {}, notes = [], drop = (ids, why) => ids.forEach(i => skip[i] = why);
  const smiling = r.lm ? r.smile > .35 : net.happy > 62;
  if (faces.length > 1) notes.push(`There are ${faces.length} faces in this picture. Pick another one under the photo.`);
  const o = r.odd, why = [o.mouth > .15 && 'your mouth was open without a smile', o.eyes > .15 && 'your eyes were shut', o.below > .15 && 'the camera was far below your face'].filter(Boolean);
  if (why.length) notes.push(`This picture caught an odd moment: ${why.join(' and ')}. That pulls the number far down.`);
  if (smiling) { notes.push('You were smiling. The mouth is only measured on a relaxed face.'); drop(['mouthWidth', 'mouthLevel', 'lipFull', 'lipRatio', 'noseWidth'], 'You were smiling, which stretches it.'); drop(['puffiness', 'eyeOpen'], 'Smiling lifts the cheeks and narrows the eyes.'); }
  if (r.jaw > .12) drop(['lowerThird', 'chin', 'faceRatio', 'lipFull', 'lipRatio', 'puffiness'], 'Your mouth was open.');
  if (r.blink > .5) drop(['eyeOpen', 'puffiness'], 'Your eyes were partly closed.');
  if (r.lightGap > 25 || r.light < 28) drop(['underEye', 'redness'], 'The light was too dark or came from one side.');
  if (r.pitch > 22) drop(['midface', 'lowerThird', 'chin', 'browHeight', 'faceRatio', 'lowerFace', 'puffiness'], 'The camera was too far above or below your face.');
  const e = evaluate(net, m, r.yaw, skip), missing = e.items.filter(i => i.skipped).length, guessed = e.items.filter(i => i.est && !i.skipped).length, puff = e.items.find(i => i.id === 'puffiness');
  if (r.yaw > 12) notes.push(`Your face was turned away. The total works from any angle.${guessed ? ` ${guessed} parts are estimates.` : ''} ${missing} of the ${e.items.length} parts need a photo from the front.`);
  const { c: [fx, fy], half } = frame(r.f), cut = Math.max(half-fx, fx+half-canvas.width, half-fy, fy+half-canvas.height)/half/2; // how much of the square around the face lies outside the photo
  if (cut > .1) notes.push('Your head is cut off at the edge of the photo. The number is more reliable when all of it is visible.');
  if (r.f.box[2] < 70) notes.push('The face is small in this picture, so take the number as a rough guess.');
  if (r.live && r.f.box[2]/canvas.width > .5) notes.push('The camera was close. That makes the nose look wider and the face narrower.');
  if (r.live && !puff.skipped && !puff.est) { // compare with the last camera scan of this visit
    if (r.before != null) notes.push(Math.abs(puff.value-r.before) < .4 ? 'Puffiness signs are about the same as in your last scan.' : `Puffiness signs are ${puff.value > r.before ? 'higher' : 'lower'} than in your last scan.`);
    last = puff.value;
  }
  const off = e.items.filter(i => i.level === 'clear' || i.level === 'slight').sort((a, b) => a.p-b.p), good = e.items.filter(i => i.level === 'good').sort((a, b) => b.p-a.p);
  return { e, notes, off, good };
}
function show(r, { e, notes, off, good }, pic, canvas, faces, n, group, again) {
  const { net } = r, same = again && e.items.find(i => i.id === shown.sel.id);
  shown = { e, r, pic, off, good, sel: null, filter: 'all', map: false, fresh: true, swap: s => { net.as = s; show(r, judge(r, canvas, faces), pic, canvas, faces, n, group, true); } };
  $('asM').setAttribute('aria-pressed', String(isMan(net))); $('asW').setAttribute('aria-pressed', String(!isMan(net)));
  $('num').textContent = e.overall.toFixed(1);
  $('groups').replaceChildren(...e.groups.filter(g => g.score != null).map((g, n) => {
    const row = el('div', null, 'g'), t = el('span', null, 't'), i = el('i');
    i.style.width = g.score*10 + '%'; i.style.setProperty('--i', n); t.append(i); const b = el('b', moving() ? '0.0' : g.score.toFixed(1)); setTimeout(() => countUp(b, g.score, 1100), moving() ? 500+n*120 : 0);
    row.append(el('span', g.name), b, t); return row;
  }));
  const from = e.overall, to = e.potential, N = e.fixes.length, pot = $('potNum'), late = moving() && !again ? 1500 : 0;
  pot.textContent = to.toFixed(1); $('potBy').textContent = N ? `with ${N} ${N > 1 ? 'fixes' : 'fix'}` : 'Nothing left to fix'; $('pot').disabled = $('fixes').hidden = !N; $('fixLead').textContent = `How to get to ${to.toFixed(1)}`;
  $('fixList').replaceChildren(...e.fixes.map((x, n) => {
    const li = el('li'), b = el('button', null, 'fix'); b.type = 'button'; b.dataset.fix = x.id; li.style.setProperty('--i', n); b.append(el('b', x.name), el('em', '+' + x.gain.toFixed(1)), el('span', x.how));
    b.addEventListener('click', () => { const i = e.items.find(i => i.id === x.id); if (i) select(i); toPhoto(); }); li.append(b); return li;
  }));
  $('arc2').setAttribute('stroke-dasharray', '0 100'); if (late) pot.textContent = from.toFixed(1);
  nap(late).then(() => tween(1300, t => { if (shown?.e !== e) return; const q = 1-(1-t)**3; pot.textContent = (from+(to-from)*q).toFixed(1); $('arc2').setAttribute('stroke-dasharray', `0 ${from*10} ${(to-from)*10*q} 100`); }));
  const top = $('face'), cut = portrait(pic, 5/6); top.width = 600; top.height = 720; top.getContext('2d').drawImage(pic.c, ...cut, 0, 0, 600, 720);
  $('notes').replaceChildren(...notes.map(n => el('li', n)));
  $('faces').hidden = faces.length < 2;
  $('faces').replaceChildren(...(faces.length < 2 ? [] : faces.slice(0, 12).map((f, j) => {
    const b = el('button'), c = upright(group, f, 96, 1.15).canvas; b.type = 'button'; b.setAttribute('aria-label', `Rate face ${j+1} of ${faces.length}`); b.setAttribute('aria-pressed', String(j === n)); b.append(c);
    b.addEventListener('click', async () => { if (j === n || $('faces').dataset.busy) return; $('faces').dataset.busy = 1; try { if (await open(group, faces, j) === 'child') { b.disabled = true; b.setAttribute('aria-label', 'A child, not rated'); $('faces').querySelector('p').textContent = 'That looks like a child. Face Check does not rate children.'; } } finally { delete $('faces').dataset.busy; } }); return b;
  })));
  if (faces.length > 1) { const p = el('p', '', 'small'); p.setAttribute('role', 'status'); $('faces').append(p); }
  $('standLead').textContent = 'Select any part to see it on your photo, with its details. ' + (off.length
    ? 'The ones with a bright edge are the least typical. Most faces have a few. Different is not wrong.'
    : 'Nothing stands out in this scan.');
  $('start').hidden = true; $('result').hidden = false;
  select(same || off[0] || good[0] || e.items.find(i => !i.skipped) || e.items[0]); if (!again) { scrollTo(0, 0); $('rh').focus({ preventScroll: true }); }
  countUp($('num'), e.overall);
  tween(1600, t => $('arc').setAttribute('stroke-dasharray', `${e.overall*10*(1-(1-t)**3)} 100`)).then(() => { const b = document.querySelector('.ring').getBoundingClientRect(); burst(b.left+b.width/2, b.top+b.height/2, 110); });
}
$('pot').addEventListener('click', () => $('fixes').scrollIntoView({ behavior: moving() ? 'smooth' : 'auto', block: innerWidth <= 900 ? 'start' : 'center' }));
for (const [b, s] of [['asM', 'm'], ['asW', 'w']]) $(b).addEventListener('click', () => { if ($(b).getAttribute('aria-pressed') !== 'true') shown.swap(s); });
const LABEL = { good: 'Strong point', typical: 'Typical', slight: 'A bit unusual', clear: 'Stands out' }, label = i => LABEL[i.level] + (i.est ? ', estimated' : '');
const pool = { all: () => [...shown.e.items.filter(i => !i.skipped), ...shown.e.items.filter(i => i.skipped)], off: () => shown.off, good: () => shown.good }, NONE = { off: 'Nothing stands out in this scan.', good: 'No single part is far above the rest in this scan.' };
const list = () => pool[shown.filter]();
function tiles() {
  const tile = i => {
    const b = el('button', null, 'tile' + (i.level === 'clear' || i.level === 'slight' ? ' off' : i.level === 'good' ? ' good' : i.skipped ? ' na' : '')); b.style.setProperty('--i', n++); b.type = 'button'; b.dataset.id = i.id;
    b.setAttribute('aria-pressed', String(!shown.map && shown.sel === i));
    b.append(el('span', i.name)); if (!i.skipped) b.append(el('b', i.score.toFixed(1)), el('small', label(i)));
    b.addEventListener('click', () => { select(i); toPhoto(); }); return b;
  };
  let n = 0; const fresh = shown.fresh; shown.fresh = false;
  const block = (name, L) => { const d = el('div', null, 'tiles' + (fresh ? ' in' : '') + (L[0].skipped ? ' few' : '')); d.append(...L.map(tile)); return name ? [el('h3', name), d] : [d]; };
  const kids = shown.filter !== 'all' ? (list().length ? block('', list()) : [el('p', NONE[shown.filter])])
    : [...shown.e.groups.map(g => [g.name, shown.e.items.filter(i => i.group === g.name && !i.skipped)]), ['Not visible in this photo', shown.e.items.filter(i => i.skipped)]].filter(([, L]) => L.length).flatMap(([name, L]) => block(name, L));
  const had = document.activeElement?.dataset?.id;
  $('tiles').replaceChildren(...kids);
  if (had) $('tiles').querySelector(`[data-id="${had}"]`)?.focus({ preventScroll: true });
  for (const [b, k] of [['fAll', 'all'], ['fOff', 'off'], ['fGood', 'good']]) $(b).setAttribute('aria-pressed', String(shown.filter === k));
  $('fMap').setAttribute('aria-pressed', String(shown.map));
}
// On narrow screens the photo sits above the list, so bring it back into view.
function toPhoto() { if (innerWidth <= 900) $('explore').scrollIntoView({ behavior: moving() ? 'smooth' : 'auto' }); }
for (const [b, k] of [['fAll', 'all'], ['fOff', 'off'], ['fGood', 'good']]) $(b).addEventListener('click', () => { shown.filter = k; shown.fresh = true; const L = list(); if (L.length && !L.includes(shown.sel)) select(L[0]); else tiles(); });
$('fMap').addEventListener('click', () => { shown.map = !shown.map; animate(); tiles(); if (shown.map) toPhoto(); });

// How much a part counts. All parts together are 100.
const care = r => r >= 8 ? 'Counts a lot.' : r >= 3 ? 'Counts a fair amount.' : 'Counts a little.';
function select(i) {
  shown.sel = i; shown.map = false;
  const head = el('div', null, 'dh'), left = el('div'), kids = [head], f = v => says(i, v);
  left.append(el('h3', i.name), el('p', i.skipped ? 'Not visible in this photo' : label(i), 'small')); head.append(left, el('b', i.skipped ? 'n/a' : i.score.toFixed(1)));
  const nav = el('div', null, 'nav');
  for (const [t, d] of [['Previous', -1], ['Next', 1]]) { const b = el('button', t); b.type = 'button'; b.id = 'nav' + t;
    b.addEventListener('click', () => { const L = list().includes(shown.sel) ? list() : pool.all(), n = L.length; select(L[(L.indexOf(shown.sel)+d+n)%n]); $('nav' + t).focus({ preventScroll: true }); }); nav.append(b); }
  if (i.skipped) kids.push(el('p', `${i.skipped} The total does not need it. A photo from the front with a relaxed face measures everything.`), nav);
  else {
    const change = i.level === 'clear' || i.level === 'slight', fix = shown.e.fixes.find(x => x.id === i.id), tips = fix && (fix.up ? i.tipsLo : i.tipsHi) || i.tips, sc = el('div', null, 'scale'), mark = el('u'), band = el('i');
    if (i.off) { band.style.left = 0; band.style.width = '33.33%'; }
    mark.style.left = clamp(i.off ? 16.67 + i.z*16.67 : 50 + i.z*16.67, 1, 99) + '%'; sc.append(band, mark);
    kids.push(el('p', change ? i.text : i.level === 'good' ? `${i.text} People tend to like that.` : `This is within the typical range${fix ? ', but it can still get better.' : '. There is nothing to change here.'}`), sc,
      el('p', `You: ${i.est ? 'about ' : ''}${full(i, i.value)}. Typical: ${i.off ? `up to ${f(i.to)}` : `${f(i.from)} to ${f(i.to)}`}. ${care(i.r)}${i.est ? ' Your head was turned, so this is an estimate.' : ''}`, 'small'), nav);
    if (change || fix) { const ul = el('ul'); ul.append(...tips.map(t => el('li', t))); kids.push(el('h4', `What you can do, if you want to${fix ? ` (+${fix.gain.toFixed(1)})` : ''}`), ul); }
  }
  $('detail').replaceChildren(...kids); $('detail').classList.add('pop'); scramble(left.firstChild, i.name); if (!i.skipped) countUp(head.lastChild, i.score, 600); animate(); tiles();
}
// Where a part sits when only eyes, nose and mouth corners are known: [x, y, radius]. The numbers run from the eyes (0) to the mouth (1).
const SPOT = { brow: [-.35, .3], eyes: [0, .3], mouth: [1, .34], chin: [1.6, .38] };
function place({ five: p, mid, wide }, k) {
  const e = [(p[0][0]+p[1][0])/2, (p[0][1]+p[1][1])/2], d = [(p[3][0]+p[4][0])/2-e[0], (p[3][1]+p[4][1])/2-e[1]], l = Math.hypot(...d);
  if (k === 'nose') return [...p[2], l*.34]; if (k === 'face') return [...mid, wide*.62];
  const [t, r] = SPOT[k]; return [e[0]+d[0]*t, e[1]+d[1]*t, l*r];
}
let paintRun = 0; // a newer selection cancels the drawing of the older one
function animate() { const me = ++paintRun; tween(shown.map ? 1500 : 650, t => { if (me === paintRun && shown) paint(1-(1-t)**3); }); }
function paint(grow = 1) {
  const { pic, sel, map, e } = shown, c = $('photo'), g = c.getContext('2d'), P = pic.pts; c.width = pic.c.width; c.height = pic.c.height; g.drawImage(pic.c, 0, 0); g.lineCap = 'round';
  if (P) { g.fillStyle = 'rgba(255,255,255,.55)'; for (let n = 0; n < 468; n++) g.fillRect(P[n][0]-1, P[n][1]-1, 2.4, 2.4); }
  const items = map ? e.items : [sel], N = items.length, thin = map ? .45 : 1;
  for (const [col, wd, blur] of [['rgba(0,0,0,.35)', 13, 0], ['#fff', 5, 44], ['#fff', 4.5, 14]]) {
    g.strokeStyle = g.fillStyle = col; g.lineWidth = wd*thin; g.shadowColor = '#fff'; g.shadowBlur = blur*thin;
    if (!P) { // side view: only eyes, nose and mouth are known, so a ring shows where the part is
      for (const [x, y] of pic.five) { g.beginPath(); g.arc(x, y, wd*.5, 0, 7); g.fill(); }
      for (const k of new Set(items.filter(i => !map || !i.skipped).map(i => i.spot))) { const [x, y, R] = place(pic, k); g.beginPath(); g.arc(x, y, R*(1.6-.6*grow), 0, 6.2832*grow); g.stroke(); }
      continue;
    }
    let idx = 0;
    for (const i of items) {
      const q = clamp(map ? grow*2-idx++/N : grow, 0, 1); if (!q) continue;
      for (const [a, b] of i.lines) { const A = P[a], B = P[b], M = [A[0]+(B[0]-A[0])*q, A[1]+(B[1]-A[1])*q]; g.beginPath(); g.moveTo(...A); g.lineTo(...M); g.stroke(); for (const n of [A, M]) { g.beginPath(); g.arc(...n, wd*thin*.9, 0, 7); g.fill(); } }
      for (const n of i.spots || []) { g.beginPath(); g.arc(...P[n], pic.wide*(.05+.12*(1-q)), 0, 7*q); g.stroke(); }
    }
  }
  g.shadowBlur = 0;
  c.setAttribute('aria-label', `Your photo with ${map ? 'all parts' : sel.name.toLowerCase()} drawn on it`);
}

// ---------- export ----------
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; // there pictures are saved through the share menu
let file;
const canSend = () => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } }, send = () => navigator.share({ files: [file] }).catch(() => {});
$('exp').addEventListener('click', async () => {
  const { e, pic } = shown, blob = await new Promise(done => drawCard(pic, e.overall, e.groups.filter(g => g.score != null)).toBlob(done, 'image/png')), url = URL.createObjectURL(blob), menu = APPLE;
  file = new File([blob], `face-check-${e.overall.toFixed(1)}.png`, { type: 'image/png' }); URL.revokeObjectURL($('card').src); $('card').src = url;
  const share = canSend(); $('send').hidden = !share || !menu && !matchMedia('(pointer:coarse)').matches; $('send').textContent = menu ? 'Save or share' : 'Share'; $('out').showModal();
  if (menu) { $('saved').textContent = share ? '' : 'Hold the picture to save it.'; if (share) send(); }
  else { const a = el('a'); a.href = url; a.download = file.name; a.click(); $('saved').textContent = 'Saved to your downloads.'; }
});
$('send').addEventListener('click', send); $('shut').addEventListener('click', () => $('out').close()); $('out').addEventListener('click', e => { if (e.target === $('out')) $('out').close(); });

$('again').addEventListener('click', () => { $('result').hidden = true; $('start').hidden = false; shown = null; $('photo').width = 0; rebuild(); drawFace(); scrollTo(0, 0); });
