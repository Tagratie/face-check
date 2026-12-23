// Turns measurements into a 1-10 evaluation. `mid` and `sd` come from tests/calibrate.mjs
// (513 frontal portraits), widened where features vary a lot with ancestry and age.
// kind 'off': only distance above zero counts. kind 'two': both directions count.
const eyes=[[33,133],[362,263]];
export const FEATURES = [
 {id:'symmetry',name:'Overall symmetry',group:'Symmetry',kind:'off',mid:.76,sd:.32,w:3,unit:'% offset',dp:2,lines:[[10,152]],
  hi:'The two halves of your face differ more than usual.',
  tips:['Part your hair on the other side. An off-centre part draws the eye away from the midline.','If you always chew on one side or rest your chin on one hand, even it out. It eases muscle tension, though it will not move bone.','If you want it looked at properly, a dentist or orthodontist can check whether your bite is part of it.']},
 {id:'eyeLevel',name:'Eye level',group:'Symmetry',kind:'off',mid:.24,sd:.26,w:1,unit:'% offset',dp:2,lines:[[33,263]],
  hi:'One eye sits higher than the other.',tips:['Glasses can be adjusted at an optician so the frame sits level with your eyes.','A tiny head tilt evens it out in photos.']},
 {id:'browLevel',name:'Eyebrow level',group:'Symmetry',kind:'off',mid:.62,sd:.60,w:1,unit:'% offset',dp:2,lines:[[105,334]],
  hi:'One eyebrow sits higher than the other.',tips:['Shape the higher brow from its top edge, or fill the lower one slightly along the top.','Many people lift one brow without noticing. Relax your forehead and scan again.']},
 {id:'mouthLevel',name:'Mouth level',group:'Symmetry',kind:'off',mid:.52,sd:.58,w:1,unit:'% offset',dp:2,lines:[[61,291]],
  hi:'One corner of your mouth sits higher.',tips:['Check that your face was fully relaxed. A half smile does this.','If it has always been there it is ordinary variation. If it came on suddenly, get medical help straight away.']},
 {id:'noseCentre',name:'Nose centring',group:'Symmetry',kind:'off',mid:.34,sd:.40,w:1,unit:'% offset',dp:2,lines:[[168,2]],
  hi:'Your nose sits to one side of the midline.',tips:['Turning your face slightly to one side hides it completely in photos. Try both.','If one nostril is often blocked, an ear, nose and throat doctor can check the septum.']},
 {id:'chinCentre',name:'Chin centring',group:'Symmetry',kind:'off',mid:.78,sd:.75,w:1,unit:'% offset',dp:2,lines:[[2,152]],
  hi:'Your chin sits to one side of the midline.',tips:['A beard can be trimmed a little fuller on the shorter side.','If your jaw clicks, hurts or your bite feels off, ask a dentist. Otherwise it needs nothing.']},

 {id:'faceRatio',name:'Face width to length',group:'Proportions',kind:'two',mid:.835,sd:.037,w:2,unit:'ratio',dp:2,lines:[[234,454],[10,152]],
  hi:'Your face is wide for its length.',lo:'Your face is long for its width.',
  tipsHi:['Add height on top and keep the sides short or tucked back. That lengthens the shape more than anything else.','Angular or rectangular glasses work better than small round ones.','Facial hair kept short on the cheeks and longer at the chin adds length.','Cheekbone width is bone, so losing weight will not change it much.'],
  tipsLo:['Add volume at the sides and avoid extra height on top. A fringe shortens the face quickly.','Wider or deeper glasses frames break up the length.','Keep a beard fuller at the sides and short under the chin.']},
 {id:'jaw',name:'Jaw width',group:'Proportions',kind:'two',mid:.91,sd:.019,w:1.5,unit:'of face width',dp:2,lines:[[58,288]],
  hi:'Your jaw is wide compared with your cheekbones.',lo:'Your jaw is narrow compared with your cheekbones.',
  tipsHi:['Layers or texture around the cheekbones balance a strong jaw.','If you clench or grind your teeth, the chewing muscles get bigger. A dentist can fit a night guard.'],
  tipsLo:['A beard with fuller sides adds width at the jaw.','Hair that ends around the jawline adds width there too.']},
 {id:'lowerFace',name:'Lower face taper',group:'Proportions',kind:'two',mid:.71,sd:.019,w:1,unit:'of face width',dp:2,lines:[[136,365]],
  hi:'Your lower face is full and tapers less.',lo:'Your lower face tapers sharply to the chin.',
  tipsHi:['A crisp beard line, or a clean shave with a neat neckline, defines the edge.','Camera slightly above eye level gives a sharper jawline in photos.','See the puffiness section. Some of this can be fluid that comes and goes.'],
  tipsLo:['Stubble or a short full beard adds weight to the lower face.','Chin-length hair fills the space beside the jaw.']},
 {id:'midface',name:'Midface length',group:'Proportions',kind:'two',mid:.286,sd:.014,w:1,unit:'of face length',dp:2,lines:[[168,2]],
  hi:'Your midface, from eyes to nose base, is long.',lo:'Your midface, from eyes to nose base, is short.',
  tipsHi:['Glasses with a lower bridge visually shorten the midface.','A moustache or blush placed across the cheeks breaks up the length.'],
  tipsLo:['Glasses with a high or clear bridge lengthen the midface.','Keeping hair off the forehead opens the upper face.']},
 {id:'lowerThird',name:'Lower third',group:'Proportions',kind:'two',mid:.42,sd:.019,w:1,unit:'of face length',dp:2,lines:[[2,152]],
  hi:'The part from your nose to your chin is long.',lo:'The part from your nose to your chin is short.',
  tipsHi:['A moustache or short beard divides the area.','Volume at the crown balances a longer lower face.'],
  tipsLo:['A beard kept slightly longer at the chin adds length.','If your teeth are worn or you overclose, a dentist can check your bite height.']},
 {id:'chin',name:'Chin height',group:'Proportions',kind:'two',mid:.22,sd:.021,w:.7,unit:'of face length',dp:2,lines:[[17,152]],
  hi:'Your chin is tall.',lo:'Your chin is short.',
  tipsHi:['Stubble or a short beard softens a tall chin.'],tipsLo:['A goatee or fuller chin beard adds height.','Holding your head slightly forward and down shows more chin in photos.']},

 {id:'eyeSpacing',name:'Eye spacing',group:'Eyes and brows',kind:'two',mid:.241,sd:.015,w:1.3,unit:'of face width',dp:2,lines:[[133,362]],
  hi:'Your eyes are set wide apart.',lo:'Your eyes are set close together.',
  tipsHi:['Let brows start slightly closer to the nose.','Glasses with a dark or thick bridge bring the eyes together.'],
  tipsLo:['Clean up the inner ends of the brows to open the space.','Glasses with a clear or thin bridge spread the eyes.','Close-up selfies exaggerate this. Step back and scan again.']},
 {id:'eyeWidth',name:'Eye size',group:'Eyes and brows',kind:'two',mid:.185,sd:.013,w:1,unit:'of face width',dp:2,lines:eyes,
  hi:'Your eyes are large for your face.',lo:'Your eyes are small for your face.',
  tipsHi:['Nothing to balance here unless you want to. Heavier frames calm it down.'],
  tipsLo:['Tidy brows and curled lashes open the eyes.','If you wear strong minus lenses, thinner high-index lenses or contacts stop them shrinking your eyes.']},
 {id:'eyeOpen',name:'Eye openness',group:'Eyes and brows',kind:'two',mid:.32,sd:.055,w:.8,unit:'height to width',dp:2,lines:[[159,145],[386,374]],
  hi:'Your eyes are very open.',lo:'Your eyelids sit low, which can look tired.',
  tipsHi:['Check that you were not opening your eyes wide for the camera.'],
  tipsLo:['Short sleep, allergies, salt and alcohol all make lids puffy. Compare a rested day.','Bright light makes you squint. Scan again in soft light.','If a lid droops into your view, or it is new, see an eye doctor.']},
 {id:'eyeTilt',name:'Eye tilt',group:'Eyes and brows',kind:'two',mid:3.2,sd:2.6,w:.6,unit:'degrees',dp:1,lines:eyes,
  hi:'Your eyes tilt upward at the outer corners.',lo:'Your eyes tilt downward at the outer corners.',
  tipsHi:['Straighter brows balance a strong upward tilt.'],tipsLo:['Let the brow tail end a little higher.','Glasses with lifted outer corners raise the line.']},
 {id:'browHeight',name:'Eyebrow height',group:'Eyes and brows',kind:'two',mid:.10,sd:.016,w:.8,unit:'of face length',dp:2,lines:[[105,159],[334,386]],
  hi:'Your eyebrows sit high above your eyes.',lo:'Your eyebrows sit low, close to your eyes.',
  tipsHi:['Shape from above, never from below.','Relax your forehead and scan again. Raised brows are easy to miss.'],tipsLo:['Tidy the underside of the brow to open the space.']},

 {id:'noseWidth',name:'Nose width',group:'Nose and mouth',kind:'two',mid:.275,sd:.028,w:1,unit:'of face width',dp:2,lines:[[64,294]],
  hi:'Your nose is wide for your face.',lo:'Your nose is narrow for your face.',
  tipsHi:['Phone cameras up close make a nose look clearly wider. Use arm\'s length or more, then zoom.','Glasses that sit clear of the nose, or a moustache, shift the balance.'],
  tipsLo:['Nothing to fix. Thinner frames keep the balance.']},
 {id:'mouthWidth',name:'Mouth width',group:'Nose and mouth',kind:'two',mid:.38,sd:.028,w:.8,unit:'of face width',dp:2,lines:[[61,291]],
  hi:'Your mouth is wide for your face.',lo:'Your mouth is narrow for your face.',
  tipsHi:['A fuller moustache or beard balances it.'],tipsLo:['Keep a moustache trimmed clear of the corners.','A relaxed smile widens it straight away.']},
 {id:'lipFull',name:'Lip fullness',group:'Nose and mouth',kind:'two',mid:.08,sd:.019,w:.6,unit:'of face length',dp:2,lines:[[0,17]],
  hi:'Your lips are full for your face.',lo:'Your lips are thin for your face.',
  tipsHi:['Nothing to fix. Lip balm keeps them even.'],tipsLo:['Pressed lips measure thinner. Relax your mouth and scan again.','Balm with sunscreen helps, because dry lips look thinner.','Trim a moustache off the upper lip.']},
 {id:'lipRatio',name:'Upper to lower lip',group:'Nose and mouth',kind:'two',mid:.60,sd:.12,w:.5,unit:'ratio',dp:2,lines:[[0,13],[14,17]],
  hi:'Your upper lip is full compared with the lower one.',lo:'Your upper lip is thin compared with the lower one.',
  tipsHi:['Nothing to fix.'],tipsLo:['Keep a moustache clear of the lip line.']},

 {id:'puffiness',name:'Puffiness signs',group:'Puffiness and skin',kind:'high',mid:0,sd:.62,w:1.2,unit:'index',dp:1,lines:[[136,365],[159,145],[386,374]],
  hi:'Your face shows signs of puffiness: fuller lower face with less open eyes.',
  tips:['Compare a scan from the morning with one from the evening. Fluid changes within a day, bone does not.','Go easier on salty food and alcohol in the evening and drink water normally.','Sleep enough, with your head slightly raised.','A cool compress for ten minutes brings eye puffiness down.','Treat allergies. They are a very common cause.','Swelling that is new, painful or does not go away needs a doctor.']},
 {id:'underEye',name:'Under-eye darkness',group:'Puffiness and skin',kind:'high',mid:-1,sd:6,w:.7,unit:'lightness gap',dp:1,lines:[],spots:[230,450],
  hi:'The skin under your eyes is darker than your cheeks.',
  tips:['Light from above deepens this. Face a window and scan again.','Regular sleep helps some people. For many it is inherited, and concealer one shade lighter is the quick answer.','Daily sunscreen stops it getting darker.']},
 {id:'redness',name:'Cheek redness',group:'Puffiness and skin',kind:'high',mid:3,sd:3.5,w:.5,unit:'redness gap',dp:1,lines:[],spots:[50,280],
  hi:'Your cheeks are redder than your forehead.',
  tips:['Use a gentle cleanser, a plain moisturiser and daily sunscreen. Skip harsh scrubs.','Heat, cold, exercise and make-up all cause it for a while.','If it stays or stings, ask a doctor about rosacea. It is treatable.']},
];
export const ZERO = Object.fromEntries(FEATURES.map(f => [f.id, f]));
const Z = (m, id) => (m[id]-ZERO[id].mid)/ZERO[id].sd;
export const puffiness = m => (Z(m,'lowerFace') + Z(m,'jaw')*.5 + Z(m,'faceRatio')*.5 - Z(m,'eyeOpen'))/3;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// skip: {id: reason}. damp: {id: factor} lowers the weight of less reliable measures.
export function evaluate(m, skip = {}, damp = {}) {
  const items = FEATURES.map(f => {
    const v = m[f.id];
    if (skip[f.id] || !Number.isFinite(v)) return { ...f, value: v, skipped: skip[f.id] || 'Could not be measured.' };
    let z = (v-f.mid)/f.sd;
    if (f.kind !== 'two') z = Math.max(0, z);
    const a = Math.abs(z), s = 1 + 9*Math.exp(-(a**2)/(2*1.5**2));
    const level = a < 1 ? 'typical' : a < 2 ? 'slight' : 'clear';
    return { ...f, value: v, z, score: s, level, dir: z >= 0 ? 'hi' : 'lo',
      text: z >= 0 ? f.hi : f.lo, tips: f.tips || (z >= 0 ? f.tipsHi : f.tipsLo), weight: f.w*(damp[f.id] ?? 1) };
  });
  const avg = L => L.reduce((s,i) => s+i.score*i.weight, 0)/L.reduce((s,i) => s+i.weight, 0);
  const used = items.filter(i => !i.skipped);
  const stretch = v => clamp(SPREAD.mid + (v-SPREAD.raw)*(v > SPREAD.raw ? SPREAD.up : SPREAD.down), 1, 10);
  const groups = [...new Set(FEATURES.map(f => f.group))].map(g => {
    const L = used.filter(i => i.group === g); return { name: g, score: L.length ? stretch(avg(L)) : null };
  });
  const raw = avg(used);
  return { items, groups, raw, overall: Math.round(stretch(raw)*10)/10 };
}
// Averages of many features bunch together, so totals and group scores are spread out again.
export const SPREAD = { raw: 8.95, mid: 6.5, up: 2.8, down: 1.6 };
