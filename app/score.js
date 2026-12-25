// Turns the network's rating and the measurements into numbers from 1 to 10, words and tips.
// The total: two thirds the whole face as the network sees it (from any angle), one third all single parts together.
// A part is measured, compared with everyday people (norms.js) and scored by how good it looks. Measuring needs both halves
// of the face, so on turned heads the network's own estimate steps in for every part it can judge well from there.
import { NORMS, TURN, QP, SCALE, EVEN, WHOLE } from './norms.js';

const eyes = [[33,133],[362,263]];
// max: how far the head may be turned (degrees) before this can't be measured any more. est: how far the network's estimate is good
// enough. Checked on 102 people: estimate from the side against the measurement from the front. spot: where it is, for side views.
export const FEATURES = [
 {id:'symmetry',name:'Overall symmetry',group:'Symmetry',max:12,spot:'face',unit:'% offset',dp:2,lines:[[10,152]],
  hi:'The two halves of your face differ more than usual.',
  tips:['Part your hair on the other side. An off-centre part draws the eye away from the midline.','If you always chew on one side or rest your chin on one hand, even it out. It eases muscle tension, though it will not move bone.','If you want it looked at properly, a dentist or orthodontist can check whether your bite is part of it.']},
 {id:'eyeLevel',name:'Eye level',group:'Symmetry',max:12,spot:'eyes',unit:'% offset',dp:2,lines:[[33,263]],
  hi:'One eye sits higher than the other.',tips:['Glasses can be adjusted at an optician so the frame sits level with your eyes.','A tiny head tilt evens it out in photos.']},
 {id:'browLevel',name:'Eyebrow level',group:'Symmetry',max:12,spot:'brow',unit:'% offset',dp:2,lines:[[105,334]],
  hi:'One eyebrow sits higher than the other.',tips:['Shape the higher brow from its top edge, or fill the lower one slightly along the top.','Many people lift one brow without noticing. Relax your forehead and scan again.']},
 {id:'mouthLevel',name:'Mouth level',group:'Symmetry',max:12,spot:'mouth',unit:'% offset',dp:2,lines:[[61,291]],
  hi:'One corner of your mouth sits higher.',tips:['Check that your face was fully relaxed. A half smile does this.','If it has always been there it is ordinary variation. If it came on suddenly, get medical help straight away.']},
 {id:'noseCentre',name:'Nose centring',group:'Symmetry',max:12,spot:'nose',unit:'% offset',dp:2,lines:[[168,2]],
  hi:'Your nose sits to one side of the midline.',tips:['Turning your face slightly to one side hides it completely in photos. Try both.','If one nostril is often blocked, an ear, nose and throat doctor can check the septum.']},
 {id:'chinCentre',name:'Chin centring',group:'Symmetry',max:12,spot:'chin',unit:'% offset',dp:2,lines:[[2,152]],
  hi:'Your chin sits to one side of the midline.',tips:['A beard can be trimmed a little fuller on the shorter side.','If your jaw clicks, hurts or your bite feels off, ask a dentist. Otherwise it needs nothing.']},

 {id:'faceRatio',name:'Face width to length',group:'Proportions',max:25,est:90,spot:'face',unit:'times as wide as long',dp:2,lines:[[234,454],[10,152]],
  hi:'Your face is wide for its length.',lo:'Your face is long for its width.',
  tipsHi:['Add height on top and keep the sides short or tucked back. That lengthens the shape more than anything else.','Angular or rectangular glasses work better than small round ones.','Facial hair kept short on the cheeks and longer at the chin adds length.','Cheekbone width is bone, so losing weight will not change it much.'],
  tipsLo:['Add volume at the sides and avoid extra height on top. A fringe shortens the face quickly.','Wider or deeper glasses frames break up the length.','Keep a beard fuller at the sides and short under the chin.']},
 {id:'jaw',name:'Jaw width',group:'Proportions',max:25,est:60,spot:'face',unit:'of face width',dp:2,lines:[[58,288]],
  hi:'Your jaw is wide compared with your cheekbones.',lo:'Your jaw is narrow compared with your cheekbones.',
  tipsHi:['Layers or texture around the cheekbones balance a strong jaw.','If you clench or grind your teeth, the chewing muscles get bigger. A dentist can fit a night guard.'],
  tipsLo:['A beard with fuller sides adds width at the jaw.','Hair that ends around the jawline adds width there too.']},
 {id:'lowerFace',name:'Lower face taper',group:'Proportions',max:25,spot:'chin',unit:'of face width',dp:2,lines:[[136,365]],
  hi:'Your lower face is full and tapers less.',lo:'Your lower face tapers sharply to the chin.',
  tipsHi:['A crisp beard line, or a clean shave with a neat neckline, defines the edge.','Camera slightly above eye level gives a sharper jawline in photos.','See the puffiness section. Some of this can be fluid that comes and goes.'],
  tipsLo:['Stubble or a short full beard adds weight to the lower face.','Chin-length hair fills the space beside the jaw.']},
 {id:'midface',name:'Midface length',group:'Proportions',max:25,est:60,spot:'nose',unit:'of face length',dp:2,lines:[[168,2]],
  hi:'Your midface, from eyes to nose base, is long.',lo:'Your midface, from eyes to nose base, is short.',
  tipsHi:['Glasses with a lower bridge visually shorten the midface.','A moustache or blush placed across the cheeks breaks up the length.'],
  tipsLo:['Glasses with a high or clear bridge lengthen the midface.','Keeping hair off the forehead opens the upper face.']},
 {id:'lowerThird',name:'Lower third',group:'Proportions',max:40,est:90,spot:'chin',unit:'of face length',dp:2,lines:[[2,152]],
  hi:'The part from your nose to your chin is long.',lo:'The part from your nose to your chin is short.',
  tipsHi:['A moustache or short beard divides the area.','Volume at the crown balances a longer lower face.'],
  tipsLo:['A beard kept slightly longer at the chin adds length.','If your teeth are worn or you overclose, a dentist can check your bite height.']},
 {id:'chin',name:'Chin height',group:'Proportions',max:40,est:90,spot:'chin',unit:'of face length',dp:2,lines:[[17,152]],
  hi:'Your chin is tall.',lo:'Your chin is short.',
  tipsHi:['Stubble or a short beard softens a tall chin.','A camera at eye level, not from below, keeps the chin in proportion.'],tipsLo:['A goatee or fuller chin beard adds height.','Holding your head slightly forward and down shows more chin in photos.']},

 {id:'eyeSpacing',name:'Eye spacing',group:'Eyes and brows',max:18,est:60,spot:'eyes',unit:'of face width',dp:2,lines:[[133,362]],
  hi:'Your eyes are set wide apart.',lo:'Your eyes are set close together.',
  tipsHi:['Let brows start slightly closer to the nose.','Glasses with a dark or thick bridge bring the eyes together.'],
  tipsLo:['Clean up the inner ends of the brows to open the space.','Glasses with a clear or thin bridge spread the eyes.','Close-up selfies exaggerate this. Step back and scan again.']},
 {id:'eyeWidth',name:'Eye size',group:'Eyes and brows',max:25,est:90,spot:'eyes',unit:'of face width',dp:2,lines:eyes,
  hi:'Your eyes are large for your face.',lo:'Your eyes are small for your face.',
  tipsHi:['Nothing to balance here unless you want to. Heavier frames calm it down.'],
  tipsLo:['Tidy brows and curled lashes open the eyes.','If you wear strong minus lenses, thinner high-index lenses or contacts stop them shrinking your eyes.']},
 {id:'eyeOpen',name:'Eye openness',group:'Eyes and brows',max:40,est:60,spot:'eyes',unit:'times as high as wide',dp:2,lines:[[159,145],[386,374]],
  hi:'Your eyes are very open.',lo:'Your eyelids sit low, which can look tired.',
  tipsHi:['Check that you were not opening your eyes wide for the camera.'],
  tipsLo:['Short sleep, allergies, salt and alcohol all make lids puffy. Compare a rested day.','Bright light makes you squint. Scan again in soft light.','If a lid droops into your view, or it is new, see an eye doctor.']},
 {id:'eyeTilt',name:'Eye tilt',group:'Eyes and brows',max:30,est:60,spot:'eyes',unit:'degrees',dp:1,lines:eyes,
  hi:'Your eyes tilt upward at the outer corners.',lo:'Your eyes tilt downward at the outer corners.',
  tipsHi:['Straighter brows balance a strong upward tilt.'],tipsLo:['Let the brow tail end a little higher.','Glasses with lifted outer corners raise the line.']},
 {id:'browHeight',name:'Eyebrow height',group:'Eyes and brows',max:45,est:90,spot:'brow',unit:'of face length',dp:2,lines:[[105,159],[334,386]],
  hi:'Your eyebrows sit high above your eyes.',lo:'Your eyebrows sit low, close to your eyes.',
  tipsHi:['Shape from above, never from below.','Relax your forehead and scan again. Raised brows are easy to miss.'],tipsLo:['Tidy the underside of the brow to open the space.']},

 {id:'noseWidth',name:'Nose width',group:'Nose and mouth',max:25,est:90,spot:'nose',unit:'of face width',dp:2,lines:[[64,294]],
  hi:'Your nose is wide for your face.',lo:'Your nose is narrow for your face.',
  tipsHi:['Phone cameras up close make a nose look clearly wider. Use arm\'s length or more, then zoom.','Glasses that sit clear of the nose, or a moustache, shift the balance.'],
  tipsLo:['Nothing to fix. Thinner frames keep the balance.']},
 {id:'mouthWidth',name:'Mouth width',group:'Nose and mouth',max:30,est:90,spot:'mouth',unit:'of face width',dp:2,lines:[[61,291]],
  hi:'Your mouth is wide for your face.',lo:'Your mouth is narrow for your face.',
  tipsHi:['A fuller moustache or beard balances it.'],tipsLo:['Keep a moustache trimmed clear of the corners.','A relaxed smile widens it straight away.']},
 {id:'lipFull',name:'Lip fullness',group:'Nose and mouth',max:40,est:90,spot:'mouth',unit:'of face length',dp:2,lines:[[0,17]],
  hi:'Your lips are full for your face.',lo:'Your lips are thin for your face.',
  tipsHi:['Nothing to fix. Lip balm keeps them even.'],tipsLo:['Pressed lips measure thinner. Relax your mouth and scan again.','Balm with sunscreen helps, because dry lips look thinner.','Trim a moustache off the upper lip.']},
 {id:'lipRatio',name:'Upper to lower lip',group:'Nose and mouth',max:30,spot:'mouth',unit:'times the lower lip',dp:2,lines:[[0,13],[14,17]],
  hi:'Your upper lip is full compared with the lower one.',lo:'Your upper lip is thin compared with the lower one.',
  tipsHi:['Nothing to fix.'],tipsLo:['Keep a moustache clear of the lip line.']},

 {id:'fullness',name:'Face fullness',group:'Puffiness, skin and care',max:90,spot:'face',cap:75,unit:'out of 100',dp:0,lines:[[58,288],[136,365]],
  hi:'Your face looks fuller than most.',lo:'Your face is lean.',
  tipsHi:['Some of it can be water. Less salt and alcohol and enough sleep show in the face within days.','A face gets leaner together with the rest of the body. Face exercises do not do it. Go slowly, and only if your weight is above the healthy range. A doctor can tell you.','Hair with some height and short sides slims the shape, and so does a beard that is shorter on the cheeks.','Keep the camera at eye level or a little higher, and step back.'],
  tipsLo:['Nothing to change. If you have lost weight without wanting to, see a doctor.']},
 {id:'puffiness',name:'Puffiness signs',group:'Puffiness, skin and care',max:25,est:90,spot:'face',cap:75,unit:'index',dp:1,lines:[[136,365],[159,145],[386,374]],
  hi:'Your face shows signs of puffiness: a fuller lower face with less open eyes.',lo:'There are no signs of puffiness.',
  tipsHi:['Compare a scan from the morning with one from the evening. Fluid changes within a day, bone does not.','Go easier on salty food and alcohol in the evening and drink water normally.','Sleep enough, with your head slightly raised.','A cool compress for ten minutes brings eye puffiness down.','Treat allergies. They are a very common cause.','Swelling that is new, painful or does not go away needs a doctor.'],tipsLo:['Nothing to change.']},
 {id:'fresh',name:'Rested look',group:'Puffiness, skin and care',max:90,spot:'eyes',unit:'out of 100',dp:0,lines:[[159,145],[386,374]],
  hi:'Your face looks awake and rested.',lo:'Your face looks tired in this photo.',
  tipsHi:['Nothing to change.'],tipsLo:['Sleep does the most. Compare a photo after a few good nights.','Face a window. Light from above digs shadows under the eyes.','Cold water on the face or ten minutes outside helps before a photo.','Look into the lens with your chin slightly forward. Half-closed lids look tired.','If you are tired all the time although you sleep enough, ask a doctor.']},
 {id:'underEye',name:'Under-eye darkness',group:'Puffiness, skin and care',max:22,spot:'eyes',cap:75,unit:'lightness gap',dp:1,lines:[],spots:[230,450],
  hi:'The skin under your eyes is darker than your cheeks.',lo:'The skin under your eyes is as light as your cheeks.',
  tipsHi:['Light from above deepens this. Face a window and scan again.','Regular sleep helps some people. For many it is inherited, and concealer one shade lighter is the quick answer.','Daily sunscreen stops it getting darker.'],tipsLo:['Nothing to change.']},
 {id:'redness',name:'Cheek redness',group:'Puffiness, skin and care',max:22,spot:'nose',cap:75,unit:'redness gap',dp:1,lines:[],spots:[50,280],
  hi:'Your cheeks are redder than your forehead.',lo:'Your cheeks are paler than your forehead.',
  tipsHi:['Use a gentle cleanser, a plain moisturiser and daily sunscreen. Skip harsh scrubs.','Heat, cold, exercise and make-up all cause it for a while.','If it stays or stings, ask a doctor about rosacea. It is treatable.'],tipsLo:['Nothing to fix. Colour comes back with fresh air and movement.']},
 {id:'care',name:'Grooming',group:'Puffiness, skin and care',max:90,spot:'face',unit:'out of 100',dp:0,lines:[],spots:[10,105,334,152],
  hi:'Hair, brows, beard and skin look well cared for.',lo:'Hair, brows, beard or skin look less groomed than in most photos.',
  tipsHi:['Nothing to change.'],tipsLo:['A fresh haircut makes the biggest difference. Ask for a shape that suits your face.','Tidy the brows. If you have a beard, give it a clean line on the cheeks and neck.','Cleanse, moisturise and use sunscreen every day.','Take the photo again in soft daylight. Messy light looks like messy skin.']},
];

// A measured value as text, like 78.2% or 0.87. full() adds its unit.
export const says = (f, v) => f.unit.startsWith('of face') ? (v*100).toFixed(1)+'%' : v.toFixed(f.dp);
export const full = (f, v) => says(f, v)+(f.unit[0] === '%' ? '' : ' ')+f.unit;
// What a person can change without surgery. up: more of it looks better, down: less of it does. max: how far it can realistically move, in steps of
// the usual spread between people. For care, sleep and skin that is about twice what the same people differ from photo to photo; for brows, lips and
// beard it is the two or three millimetres they really add. to: never better than this many of 100 people (85 if not given). face: how much the
// whole face moves along, checked on several photos of the same people: only a leaner face changes it. That fix stops at an ordinary face, so
// nobody average or lean is told to lose weight. only: just for men or women. Bone, eye distance, nose and the like are left out on purpose.
const FIX = {
 care:{up:{max:.8,name:'Better grooming',how:'Tidy the brows, get a fresh cut and care for your skin every day.',man:'Get a fresh cut, give your beard and neck a clean line and tidy the brows.'}},
 fresh:{up:{max:.85,name:'A more rested look',how:'Sleep enough for a few nights in a row. Cold water on the face helps before a photo.'}},
 puffiness:{down:{max:.75,name:'Less puffiness',how:'Less salt and alcohol in the evening, enough sleep, head slightly raised.'}},
 fullness:{down:{max:1.2,to:40,face:.25,name:'A leaner face',how:'Lose weight slowly, but only if you are above the healthy range.'}},
 underEye:{down:{max:1,name:'Lighter under the eyes',how:'Regular sleep and daily sunscreen. Concealer one shade lighter works right away.'}},
 redness:{down:{max:1,name:'Calmer skin',how:'Gentle cleanser, plain moisturiser, daily sunscreen, no harsh scrubs.'}},
 browLevel:{down:{max:1,name:'Even eyebrows',how:'Shape the higher one from its top edge or fill the lower one along the top.'}},
 browHeight:{up:{max:.35,name:'More space above the eyes',how:'Tidy the underside of the eyebrows.'},down:{max:.35,name:'Lower eyebrows',how:'Shape them from above, never from below, and keep your forehead relaxed.'}},
 eyeOpen:{up:{max:.35,name:'More open eyes',how:'Enough sleep and treated allergies. Both make the lids heavy.'}},
 jaw:{up:{max:.7,only:'man',name:'A wider jaw',how:'Let the beard grow fuller at the sides.'}},
 lowerThird:{up:{max:.5,only:'man',name:'A longer chin',how:'Keep the beard a little longer at the chin.'}},
 lipFull:{up:{max:.35,only:'woman',name:'Fuller lips',how:'Lip liner a touch outside the edge, and balm against dryness.'}},
};
const MOST = 6; // no more fixes than this in the list
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), one = v => Math.round(v*10)/10;
// Straight lines between the points of a table [[x, y], ...], flat beyond its ends.
const along = (T, x) => { let i = 1; while (i < T.length-1 && x > T[i][0]) i++; const [a, b] = T[i-1], [c, d] = T[i]; return b + (d-b)*clamp((x-a)/(c-a), 0, 1); };
const at = (X, Y, x) => along(X.map((v, i) => [v, Y[i]]), x);
export const toScore = v => one(clamp(along(SCALE, v), 1, 10));
// Men are compared with men and women with women. net.as ('m' or 'w') is what someone picked on the page, otherwise the network decides.
export const isMan = net => net.as ? net.as === 'm' : net.male > 0;
// The whole face: how close it comes to example faces that are a clear 10. 0 is an ordinary face, 1 is one step above.
// Age counts for nothing extra here, neither way. EVEN gives turned heads the same chance as faces from the front.
// An odd picture loses steps, see odd(). The better the face, the more it loses, so that an odd picture never gets a high number.
export function whole(net, odd = net.odd || 0) {
  const g = +isMan(net), t = net.angle || 0, E = EVEN[g], v = (clamp(g ? net.likeM : net.likeW, -3.5, 4)-WHOLE.mid[g])/WHOLE.sd[g], [a, k] = WHOLE.top[g];
  const x = (along(E.map(e => [e[0], e[1]]), t) + along(E.map(e => [e[0], e[2]]), t)*v)*(g ? 1 : along(WHOLE.small, net.wide ?? 999));
  const y = x > a ? a+(x-a)*k : x; return y - odd*(2.8+.8*odd*Math.max(0, y));
}
// How odd a picture is, 0 is normal, 1 a pulled face: the mouth open without a smile, both eyes shut, the camera far below. looks: what the tracker said
// each time it looked at the face: b the expression, yaw and pitch how the head is turned (below 0 the camera looks up at it). A low jaw with shut lips
// (mouthClose) is not an open mouth. The network helps out where the tracker is wrong: happy is how much of a smile it sees, angle how far it sees the head
// turned, because in a side view the tracker can't tell. On 612 studio pictures of 102 people, serious and smiling, nothing counts.
const ramp = (v, a, b) => clamp((v-a)/(b-a), 0, 1);
export function odd(looks = [], { happy = 0, angle = 0 } = {}) {
  const all = f => looks.reduce((s, l) => s+f(l)/looks.length, 0), two = k => all(l => (l.b[k+'Left']+l.b[k+'Right'])/2), smile = two('mouthSmile'), seen = looks.length ? 1-ramp(Math.max(angle, all(l => Math.abs(l.yaw))), 35, 50) : 0;
  const mouth = seen*(1-ramp(happy, 50, 64))*ramp(Math.max(all(l => l.b.jawOpen-l.b.mouthClose), (two('mouthUpperUp')+two('mouthLowerDown'))/2)-smile, .2, .35);
  const eyes = seen*(1-ramp(smile, .2, .5))*ramp(all(l => Math.min(l.b.eyeBlinkLeft, l.b.eyeBlinkRight)), .6, .8), below = seen*ramp(-all(l => l.pitch), 18, 34);
  return { mouth, eyes, below, all: Math.min(1, mouth+.7*eyes+.6*below) };
}
// How good a part looks compared with everyday people (0-100), as a number from 1 to 10 and as steps from the middle.
const PART = [[0,1],[2,1.5],[10,2.3],[25,3.4],[50,5],[75,6.9],[90,8.3],[97,9.3],[100,10]], STEP = [-2.33,-1.64,-1.04,-.52,0,.52,1.04,1.64,2.33];
// How good a part looks at z steps from the usual, 0-100. n: its norms.
const looks = (n, z) => at(n.q, QP, n.b[0]*z + n.b[1]*z*z);
// How one measurement compares with everyday people at the same head turn. z: steps away from usual, p: 0-100, how good it looks. r: how much it counts, all parts together are 100. up: above 0 if more of it would look better.
function place(id, v, g, yaw) {
  const N = NORMS[id], x = N.log ? Math.log(v+.15) : v, o = { z: 0, p: 0, from: 0, to: 0, r: 0, b: 0, up: 0 };
  for (const [n, s] of [[N.w, 1-g], [N.m, g]]) {
    if (!s) continue;
    const mid = at(TURN, n.mid, yaw), sd = at(TURN, n.sd, yaw), z = clamp((x-mid)/sd, -4, 4);
    o.z += s*z; o.p += s*looks(n, z); o.from += s*(mid-sd); o.to += s*(mid+sd); o.r += s*n.r; o.b += s*n.b[0]; o.up += s*(n.b[0] + 2*n.b[1]*z);
  }
  if (N.log) { o.from = 0; o.to = Math.exp(o.to)-.15; }
  return o;
}
// Fuller lower face with less open eyes. Needs the other measurements first.
function puffiness(m, net, yaw = 0) {
  const g = +isMan(net), Z = id => place(id, m[id], g, yaw).z;
  return (Z('lowerFace') + .5*Z('jaw') + .5*Z('faceRatio') + Z('fullness') - Z('eyeOpen'))/4;
}

// net: the network's outputs. m: measurements by feature id. skip: {id: reason}.
export function evaluate(net, m, yaw = 0, skip = {}) {
  const g = +isMan(net), wide = net.wide ?? 999, clear = clamp((wide-60)/140, .1, 1); // small faces are too coarse to compare both halves
  m = { ...m, fullness: net.weight, care: net['well-groomed'], fresh: 50+15*net.fresh }; if (Number.isFinite(m.jaw)) m.puffiness = puffiness(m, net, yaw);
  const guess = { ...net, puffiness: puffiness({ ...net, fullness: net.weight }, net) };
  const items = FEATURES.map(f => {
    const est = !(Number.isFinite(m[f.id]) && yaw <= f.max), v = est ? guess[f.id] : m[f.id];
    const why = skip[f.id] || (est && !(yaw <= (f.est ?? -1)) ? f.group === 'Symmetry' ? 'Comparing the two halves needs a photo from the front.' : 'It can\'t be seen well enough from this angle.' : '');
    if (why) return { ...f, value: v, skipped: why };
    const c = place(f.id, v, g, est ? 0 : yaw), off = NORMS[f.id].log, p = Math.min(c.p, f.cap ?? 100), side = off || c.z >= 0 ? 'hi' : 'lo', far = off ? c.z > 1 : Math.abs(c.z) > 1;
    const level = p <= 7 && far ? 'clear' : p <= 18 && far ? 'slight' : p >= 85 && Math.abs(c.b) > .08 && !off ? 'good' : 'typical';
    return { ...f, value: v, est, z: c.z, p, off, from: c.from, to: c.to, r: c.r, level, text: f[side], tips: f.tips || (side === 'hi' ? f.tipsHi : f.tipsLo), own: along(PART, p), q: c.p, up: c.up, good: at(QP, STEP, c.p), weight: c.r*(f.group === 'Symmetry' ? clear : 1) };
  });
  const used = items.filter(i => !i.skipped), avg = (L, k) => L.reduce((s, i) => s+i[k]*i.weight, 0)/L.reduce((s, i) => s+i.weight, 0);
  // The rating: one third is measured (all parts together), two thirds are the whole face. With more than a third it got worse at telling good-looking from ordinary people it had never seen. On small faces parts are hard to measure and count less. The root keeps the spread the same for every share.
  const face = whole(net), k = used.length ? WHOLE.parts*clamp((wide-40)/110, .3, 1) : 0, parts = used.length ? clamp((avg(used, 'good')-WHOLE.c0[g])/WHOLE.c1[g], -3, 3) : 0,
    norm = Math.sqrt((1-k)**2 + k*k + 2*WHOLE.link*k*(1-k)), total = ((1-k)*face + k*parts)/norm, overall = toScore(total);
  // A part's own number starts from the total and moves with what was measured there, so parts and total fit together.
  const mean = used.length ? avg(used, 'own') : 0; for (const i of used) i.score = one(clamp(overall + (i.own-mean), 1, 10));
  const groups = [{ name: 'Whole face', score: toScore(face) }, ...[...new Set(FEATURES.map(f => f.group))].map(name => { const L = used.filter(i => i.group === name); return { name, score: L.length ? one(avg(L, 'score')) : null }; })];
  // The potential: the same rating once more with everything better that the person can change. Each fix gets its share of the difference in
  // tenths of a point, so that the number plus all fixes is exactly the potential.
  const all = used.reduce((s, i) => s+i.weight, 0), fixes = used.map(i => {
    const x = FIX[i.id]?.[i.up > 0 ? 'up' : 'down'], to = x?.to ?? 85, n = NORMS[i.id][g ? 'm' : 'w']; if (!x || x.only && (x.only === 'man') !== !!g || i.q >= to) return null;
    let q = i.q; for (let s = .05; s <= x.max+.001 && q < to; s += .05) q = Math.min(to, looks(n, clamp(i.z + (i.up > 0 ? s : -s), -4, 4)));
    const step = at(QP, STEP, q)-i.good;
    return { id: i.id, name: x.name, how: g && x.man || x.how, up: i.up > 0, add: ((1-k)*(x.face || 0)*step + k*step*i.weight/all/WHOLE.c1[g])/norm };
  }).filter(Boolean).sort((a, b) => b.add-a.add).slice(0, MOST);
  if (net.odd > .02) { fixes.unshift({ id: 'moment', name: 'A normal picture', how: 'Relaxed face, eyes open, camera at eye level.', up: true, add: (1-k)*(whole(net, 0)-face)/norm }); fixes.length = Math.min(fixes.length, MOST); }
  const most = fixes.reduce((s, x) => s+x.add, 0), potential = Math.max(overall, toScore(total+most)), tenths = Math.round((potential-overall)*10);
  for (const x of fixes) { x.part = x.add/most*tenths; x.gain = Math.floor(x.part+1e-9); }
  for (const x of [...fixes].sort((a, b) => (b.part-b.gain)-(a.part-a.gain)).slice(0, tenths-fixes.reduce((s, x) => s+x.gain, 0))) x.gain++;
  return { items, groups, overall, total, potential, fixes: fixes.filter(x => x.gain > 0).map(x => ({ ...x, gain: x.gain/10 })).sort((a, b) => b.gain-a.gain) };
}
