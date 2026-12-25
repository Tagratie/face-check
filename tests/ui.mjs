// node tests/ui.mjs <folder with front.jpg turned.jpg side.jpg child.jpg> <out folder> [sub]
// Drives the real page in headless Edge. All other pictures (sideways, tilted, tiny, huge, mouth open, group ...) are made from front.jpg and turned.jpg.
import fs from 'node:fs'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { serve, launch } from './browser.mjs';
const [dir, out] = process.argv.slice(2), root = fileURLToPath(new URL('..', import.meta.url)); fs.mkdirSync(out, { recursive: true });
execFileSync('python', ['-c', `
import cv2,sys,numpy as np
d,o,net=sys.argv[1:]; R=lambda n:cv2.imread(d+'/'+n+'.jpg'); W=lambda n,i:cv2.imwrite(o+'/'+n+'.png',i)
f,t,s,c=[R(n) for n in('front','turned','side','child')]; h=900
fit=lambda i,h:cv2.resize(i,(round(i.shape[1]*h/i.shape[0]),h),interpolation=cv2.INTER_AREA if i.shape[0]>h else cv2.INTER_CUBIC)
f,t,s,c=[fit(i,h) for i in(f,t,s,c)]; W('front',f); W('turned',t); W('side',s); W('child',c)
for n,k in(('rot90',cv2.ROTATE_90_CLOCKWISE),('rot180',cv2.ROTATE_180),('rot270',cv2.ROTATE_90_COUNTERCLOCKWISE)): W(n,cv2.rotate(f,k))
H,w=f.shape[:2]; W('tilt',cv2.warpAffine(f,cv2.getRotationMatrix2D((w/2,H/2),32,.8),(w,H),borderMode=cv2.BORDER_REPLICATE))
b=np.full((1500,2200,3),(150,160,150),np.uint8); q=fit(f,240); b[600:840,300:300+q.shape[1]]=q; W('tiny',b)
W('grey',cv2.cvtColor(cv2.cvtColor(f,cv2.COLOR_BGR2GRAY),cv2.COLOR_GRAY2BGR)); W('dark',(f*.35).astype(np.uint8)); W('blur',cv2.resize(cv2.resize(f,None,fx=.16,fy=.16,interpolation=cv2.INTER_AREA),(w,H),interpolation=cv2.INTER_CUBIC))
W('two',np.hstack([f,fit(t,700+200)])); q=fit(f,560); z=np.full((900,q.shape[1],3),170,np.uint8); z[170:730]=q; W('mix',np.hstack([c,z])); W('blank',np.full((400,400,3),200,np.uint8)); W('mirror',f[:,::-1]); W('close',f[int(.3*H):int(.73*H),int(.34*w):int(.66*w)])
cv2.imwrite(o+'/big.jpg',cv2.resize(f,(round(w*8064/H),8064),interpolation=cv2.INTER_CUBIC)); cv2.imwrite(o+'/web.webp',f); cv2.imwrite(o+'/clear.png',np.dstack([f,np.where(f.min(2)>190,0,255).astype(np.uint8)]))
e=b'Exif\\0\\0MM\\0*\\0\\0\\0\\x08\\0\\x01\\x01\\x12\\0\\x03\\0\\0\\0\\x01\\0\\x06'+bytes(6); j=cv2.imencode('.jpg',cv2.rotate(f,cv2.ROTATE_90_COUNTERCLOCKWISE))[1].tobytes(); open(o+'/exif.jpg','wb').write(j[:2]+b'\\xff\\xe1'+(len(e)+2).to_bytes(2,'big')+e+j[2:]) # a phone photo stored sideways
open(o+'/bad.png','w').write('nope')
# the same face with its mouth wide open: everything below the lips moves down, dark in between
q=cv2.FaceDetectorYN.create(net,'',(w,H)).detect(f)[1][0]; x,y,r=(q[10]+q[12])/2,(q[11]+q[13])/2,abs(q[12]-q[10])*.42; X,Y=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(H,dtype=np.float32)); u=Y-y
g=cv2.GaussianBlur(.9*r*np.sqrt(np.clip(1-((X-x)/r)**2,0,1)),(9,1),0); k=cv2.GaussianBlur(((u>0)&(u<g)).astype(np.float32),(5,5),0)[...,None]
W('odd',(cv2.remap(f,X,np.where(u>g,Y-g*np.clip(1-(u-g)/(2.7*r),0,1),Y).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)*(1-k)+np.float32([35,22,45])*k).astype(np.uint8))
cv2.imwrite(o+'/cam.png',fit(f,480)); cv2.imwrite(o+'/cams.png',fit(s,480))
for n,i in(('cam',fit(f,480)),('cams',fit(s,480))):
    a=np.full((480,640,3),150,np.uint8); i=i[:,:640]; x=(640-i.shape[1])//2; a[:,x:x+i.shape[1]]=i; j=cv2.imencode('.jpg',a)[1].tobytes(); open(o+'/'+n+'.mjpeg','wb').write(j*30)
`, dir, out, root+'app/vendor/yunet.onnx'], { stdio: ['ignore', 'inherit', 'ignore'] });
const sub = process.argv[4] === 'sub', web = sub && await serve({ '/face-check/': root+'app/' }), BASE = sub ? `http://localhost:${web.address().port}/face-check/` : 'http://localhost:8791/';
const srv = !sub && spawn('python', [root+'/serve.py', '8791', '--no-open'], { stdio: 'ignore' }); const res = []; const t = (n, ok, x = '') => { res.push(ok); console.log(ok ? 'PASS' : 'FAIL', n, x); };
const file = async (b, f) => { const { root: r } = await b.cdp('DOM.getDocument'); const { nodeId } = await b.cdp('DOM.querySelector', { nodeId: r.nodeId, selector: '#file' }); await b.cdp('DOM.setFileInputFiles', { nodeId, files: [path.resolve(out, f)] }); };
const STATUS = `document.getElementById('status')`, start = async (b, q = '') => { await b.go(BASE+q); await b.until(`${STATUS}.textContent===''`, 40000); };
const SEE = `({hidden:result.hidden,say:${STATUS}.textContent,n:+num.textContent,off:document.querySelectorAll('.tile.off').length,na:document.querySelectorAll('.tile.na').length,est:[...document.querySelectorAll('.tile small')].filter(x=>/estimated/.test(x.textContent)).length,tiles:document.querySelectorAll('.tile').length,faces:document.querySelectorAll('#faces button').length,bars:[...document.querySelectorAll('.g b')].map(x=>+x.textContent),notes:notes.innerText})`;
// Gives the page a picture and returns what it shows.
async function see(b, f) {
  await b.js(`result.hidden=true;start.hidden=false;${STATUS}.classList.remove('bad');${STATUS}.textContent=''`); await file(b, f);
  await b.until(`!result.hidden||${STATUS}.classList.contains('bad')`, 30000); await b.sleep(120); return b.js(SEE);
}
async function photoFlow() {
  const b = await launch(); try {
    await b.size(1280, 860); await start(b, '?calm');
    t('buttons ready after loading', await b.js(`!cam.disabled&&!pick.disabled`)); await b.shot(out+'/start.png');
    for (const [f, re] of [['blank.png', /No face/], ['bad.png', /could not be opened/], ['child.png', /does not rate children/]]) { const r = await see(b, f); t(f, r.hidden && re.test(r.say), r.say || r.n); }
    const F = await see(b, 'front.png'); t('front photo', !F.hidden && F.n >= 1 && F.n <= 10 && F.na <= 8 && !F.est, JSON.stringify(F)); t('all 27 parts listed', F.tiles === 27); t('bars fit the total', F.bars.length === 6 && Math.abs(F.bars.reduce((a, c) => a+c)/6-F.n) < 1, F.bars.join()); await b.shot(out+'/result.png');
    const each = await b.js(`(()=>{const bad=[],seen=new Set(),h=()=>{const d=photo.getContext('2d').getImageData(0,0,photo.width,photo.height).data;let x=0;for(let i=0;i<d.length;i+=16)x=(x*31+d[i+1])|0;return x};for(const id of [...document.querySelectorAll('.tile')].map(x=>x.dataset.id)){const q=()=>document.querySelector('.tile[data-id="'+id+'"]');const name=q().firstChild.textContent;q().click();seen.add(h());if(detail.querySelector('h3').textContent!==name||q().getAttribute('aria-pressed')!=='true'||detail.textContent.length<60)bad.push(id)}return {bad,seen:seen.size}})()`);
    t('every part opens and draws', !each.bad.length && each.seen >= 22, JSON.stringify(each));
    await b.js('fMap.click()'); t('draw all works', await b.js(`fMap.getAttribute('aria-pressed')==='true'`)); await b.js(`explore.scrollIntoView()`); await b.sleep(300); await b.shot(out+'/map.png');
    await b.js('fOff.click()'); t('stands-out filter', await b.js(`document.querySelectorAll('.tile').length`) === F.off); await b.js('fGood.click()'); t('strong-points filter', await b.js(`[...document.querySelectorAll('.tile')].every(x=>x.classList.contains('good'))`));
    await b.js(`fAll.click();navNext.click()`); t('next button', await b.js(`document.querySelectorAll('.tile[aria-pressed=true]').length`) === 1); await b.sleep(200); await b.shot(out+'/explore.png');
    const sex = () => b.js(`[asM,asW].map(x=>x.getAttribute('aria-pressed')==='true')`), other = `(asM.getAttribute('aria-pressed')==='true'?asW:asM).click()`, flip = async () => { await b.js(other); await b.until(`num.textContent!=='…'`, 30000); await b.sleep(400); }, s0 = await sex(), p0 = await b.js(`document.querySelector('.tile[aria-pressed=true]').dataset.id`); await flip(); const s1 = await sex(), n1 = await b.js('+num.textContent'), p1 = await b.js(`document.querySelector('.tile[aria-pressed=true]').dataset.id`); await flip();
    t('man/woman switch recalculates and goes back', s0[0] !== s0[1] && s1[0] === s0[1] && s1[1] === s0[0] && n1 !== F.n && p0 === p1 && await b.js('+num.textContent') === F.n, `${F.n} then ${n1}`);
    t('same photo gives same score', (await see(b, 'front.png')).n === F.n);
    const P1 = await potential(b, 'front'); await b.js(`scrollTo(0,0);pot.click()`); await b.sleep(300); t('potential jumps to the list', P1.L.length > 0 && await b.js(`(()=>{const r=fixes.getBoundingClientRect();return r.top<innerHeight*.75&&r.bottom>0})()`)); await b.shot(out+'/fixes.png'); await b.js('scrollTo(0,0)');
    await flip(); await potential(b, 'rated as the other one'); await flip();
    const top = await b.js(`(()=>{const p=photo.getBoundingClientRect(),r=document.querySelector('.ring').getBoundingClientRect();return {side:r.left-p.right,high:p.top,level:r.top<p.bottom&&r.bottom>p.top}})()`); t('face on top, score right next to it', top.side > 0 && top.side < 260 && top.high < 120 && top.level, JSON.stringify(top));
    await exported(b, F.n, 'export');
    await b.size(375, 812, true); await b.sleep(300); t('no sideways scroll on phone (result)', await b.js('document.documentElement.scrollWidth<=375')); await b.shot(out+'/phone_result.png', true);
    const duo = await b.js(`(()=>{const p=face.getBoundingClientRect(),r=document.querySelector('.ring').getBoundingClientRect();return p.top+scrollY<60&&p.width>120&&r.left>=p.right&&r.top<p.bottom})()`); t('phone: face on top, score right next to it', duo); await exported(b, F.n, 'phone_export'); await potential(b, 'phone'); t('phone: potential right under face and score', await b.js(`(()=>{const p=pot.getBoundingClientRect(),f=face.getBoundingClientRect();return p.top>=f.bottom&&p.top<f.bottom+60&&p.width>innerWidth*.85&&document.documentElement.scrollWidth<=innerWidth})()`));
    await b.js('again.click()'); await b.sleep(200); t('no sideways scroll on phone (start)', await b.js('document.documentElement.scrollWidth<=375')); await b.shot(out+'/phone_start.png', true);
    t('uploads to other sites are blocked', await b.js(`fetch('https://example.com/',{mode:'no-cors'}).then(()=>false,()=>true)`)); b.reqs.splice(0, b.reqs.length, ...b.reqs.filter(u => u !== 'https://example.com/')); const k = b.logs.findIndex(l => /example\.com/.test(l)); if (k >= 0) b.logs.length = k;
    t('nothing leaves this PC', b.reqs.every(u => u.startsWith(BASE) || /^(blob:|data:|about:)/.test(u)), b.reqs.filter(u => !/localhost|^blob|^data|^about/.test(u)).join()); const L = b.logs.filter(l => !/INFO|createImageBitmap|InvalidStateError|decod/i.test(l)); t('no script errors', !L.length, L.join('\n')); t('the second network runs in its own thread', b.reqs.some(u => /second\.onnx$/.test(u)) && await b.js(`performance.getEntriesByType('resource').some(e=>/second\\.js$/.test(e.name))`));
    await b.go(BASE+'privacy.html'); t('privacy page works on phone', await b.js(`document.querySelectorAll('h2').length===4&&document.documentElement.scrollWidth<=375`)); await b.shot(out+'/privacy.png', true);
  } finally { await b.close(); }
}
// The potential has to be exactly the number plus the listed fixes, and every fix has to open its part. 'moment' (a normal picture) has none.
async function potential(b, name) {
  const P = await b.js(`({n:+num.textContent,p:+potNum.textContent,head:fixLead.textContent,hidden:fixes.hidden,off:pot.disabled,L:[...document.querySelectorAll('.fix')].map(x=>[x.dataset.fix,+x.querySelector('em').textContent,x.querySelector('span').textContent.length>10])})`), sum = Math.round((P.n+P.L.reduce((s, x) => s+x[1], 0))*10)/10;
  t(name+': potential is the number plus the fixes', P.p === sum && P.p >= P.n && P.p <= 10 && P.L.length <= 6 && P.L.every(x => x[1] >= .1 && x[2]) && P.hidden === !P.L.length && P.off === P.hidden && (P.hidden || P.head.endsWith(P.p.toFixed(1))), `${P.n} to ${P.p}: ${P.L.map(x => x[0]+' +'+x[1]).join(', ')}`);
  let ok = true; for (const [id, g] of P.L) if (id === 'moment') await b.js(`document.querySelector('[data-fix=moment]').click()`); else ok &&= await b.js(`(()=>{document.querySelector('[data-fix="${id}"]').click();const h=document.querySelector('#detail h4');return document.querySelector('.tile[aria-pressed=true]').dataset.id==='${id}'&&!!h&&h.textContent.includes('+${g.toFixed(1)}')&&document.querySelectorAll('#detail li').length>0&&!/Nothing to (change|fix)/.test(document.querySelector('#detail ul').textContent)})()`); t(name+': every fix opens its part with tips', ok);
  return P;
}
// Presses Export: a picture with the right name and content has to land in the downloads.
async function exported(b, n, name) {
  const dir = path.resolve(out, 'dl_'+name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); await b.cdp('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  await b.js(`document.getElementById('exp').click()`); await b.until(`document.getElementById('out').open&&card.complete&&card.naturalWidth>0`, 8000); let L = []; for (let i = 0; i < 40 && !L.some(f => f.endsWith('.png')); i++) { await b.sleep(100); L = fs.readdirSync(dir); }
  const see = await b.js(`(async()=>{const c=document.createElement('canvas'),g=c.getContext('2d');c.width=card.naturalWidth;c.height=card.naturalHeight;g.drawImage(card,0,0);const at=(x,y)=>[...g.getImageData(c.width*x|0,c.height*y|0,1,1).data].slice(0,3).reduce((a,b)=>a+b)/3,r=card.getBoundingClientRect();return {w:c.width,h:c.height,corner:at(.99,.99),face:at(.27,.3),fits:r.left>=0&&r.right<=innerWidth&&shut.getBoundingClientRect().bottom<=innerHeight,say:saved.textContent}})()`);
  t(name+' saves a picture', L.join() === `face-check-${n.toFixed(1)}.png` && see.w === 1620 && see.h === 2025 && see.corner < 25 && see.face > 40 && see.fits && /downloads/.test(see.say), L.join()+' '+JSON.stringify(see)); await b.shot(`${out}/${name}.png`);
  await b.js(`shut.click()`); t(name+' closes again', await b.js(`!document.getElementById('out').open`));
}
// Every angle, size and state of the same person: always a score, and for the same photo nearly the same one. In 'close' the hair is not in the picture, so the number may differ more, but the page has to say so.
async function angleFlow() {
  const b = await launch(); try {
    await b.size(1280, 860); await start(b, '?calm'); const F = await see(b, 'front.png');
    for (const [f, d] of [['rot90', .3], ['rot180', .3], ['rot270', .3], ['tilt', .7], ['tiny', .9], ['grey', .9], ['dark', 1], ['blur', 1.2], ['mirror', .5], ['close', 3.3], ['clear', .5], ['big.jpg', .3], ['web.webp', .3], ['exif.jpg', .4]]) { const r = await see(b, f.includes('.') ? f : f+'.png'); t(f+' photo scores like the original', !r.hidden && Math.abs(r.n-F.n) <= d && (f !== 'close' || /cut off/.test(r.notes)), `${r.hidden ? r.say : r.n} vs ${F.n}, not visible ${r.na}`); if (f === 'rot90') await b.shot(out+'/rot90.png'); }
    const O = await see(b, 'odd.png'); t('mouth wide open: a very low number, and the page says why', !O.hidden && O.n < 2.5 && F.n-O.n > 1 && /odd moment: your mouth was open/.test(O.notes) && !/odd moment/.test(F.notes), `${O.n} vs ${F.n}`); const OP = await potential(b, 'mouth open'); t('a normal picture is the first fix', OP.L[0]?.[0] === 'moment' && Math.abs(OP.n+OP.L[0][1]-F.n) < 2, JSON.stringify(OP.L)); await b.js('scrollTo(0,0)'); await b.shot(out+'/odd_result.png');
    const T = await see(b, 'turned.png'); t('turned head gets a score and most parts', !T.hidden && T.na <= 11 && T.est >= 5, `${T.n}, not visible ${T.na}, estimated ${T.est}`); await potential(b, 'turned'); await b.shot(out+'/turned.png', true);
    const S = await see(b, 'side.png'); t('full side view gets a score and many parts', !S.hidden && /any angle/.test(S.notes) && S.na <= 16 && S.est >= 8, `${S.n}, not visible ${S.na}, estimated ${S.est}`); await potential(b, 'side'); await b.shot(out+'/side.png', true);
    await b.js('fMap.click()'); await b.sleep(200); await b.shot(out+'/side_map.png'); await b.js(`document.querySelector('.tile[data-id=symmetry]').click()`); t('parts that are not visible say why', await b.js(`/needs a photo from the front/.test(detail.innerText)`)); await b.js(`document.querySelector('.tile[data-id=noseWidth]').click()`); t('estimates are marked', await b.js(`/this is an estimate/.test(detail.innerText)`)); await b.sleep(150); await b.shot(out+'/side_nose.png');
    const G = await see(b, 'two.png'); t('two people: both offered', !G.hidden && G.faces === 2, JSON.stringify(G.faces)); await b.shot(out+'/two.png');
    await b.js(`document.querySelectorAll('#faces button')[1].click()`); await b.until(`document.querySelectorAll('#faces button')[1].getAttribute('aria-pressed')==='true'`); await b.sleep(150); const G2 = await b.js(SEE); t('switching to the other person works', G2.n !== G.n || G2.na !== G.na, `${G.n} then ${G2.n}`);
    const X = await see(b, 'mix.png'); t('child next to a grown-up: only the grown-up is rated', !X.hidden && X.faces === 2 && Math.abs(X.n-F.n) <= 1, `${X.hidden ? X.say : X.n} vs ${F.n}, faces ${X.faces}`);
    await b.js(`document.querySelector('#faces button[aria-pressed=false]').click()`); let kid = false; try { kid = await b.until(`/does not rate children/.test(faces.innerText)`, 8000); } catch {} t('picking the child is refused, the result stays', kid && await b.js(`!result.hidden&&document.querySelector('#faces button[aria-pressed=false]').disabled&&+num.textContent===${X.n}`)); await b.js(`faces.scrollIntoView({block:'center'})`); await b.sleep(200); await b.shot(out+'/mix_result.png');
    const L = b.logs.filter(l => !/INFO/.test(l)); t('no script errors with odd photos', !L.length, L.join('\n'));
  } finally { await b.close(); }
}
async function camFlow(kind, name) {
  const b = await launch(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture='+path.resolve(out, kind+'.mjpeg')]); try {
    await b.size(1280, 860); await start(b); await b.js('cam.click()'); await b.sleep(1300); await b.shot(`${out}/${kind}era.png`); console.log(name, 'hint:', await b.js('hint.textContent'), await b.js('prog.style.width'));
    let done = false; try { done = await b.until('!result.hidden', 25000); } catch {} t(name+' scan finishes', done, await b.js('num.textContent+" hint:"+hint.textContent')); t(name+' released', await b.js('video.srcObject===null')); const L = b.logs.filter(l => !/INFO/.test(l)); t(name+' without errors', !L.length, L.join('\n'));
  } finally { await b.close(); }
}
async function motionFlow() {
  const b = await launch(); try {
    await b.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await b.size(1280, 860); await start(b);
    const pic = `mesh.toDataURL().length+mesh.toDataURL().slice(-3000)`; await b.sleep(2600); const a = await b.js(pic); await b.shot(out+'/m_start.png'); await b.sleep(400); t('face moves', a !== await b.js(pic));
    console.log('frames per second, no graphics card:', await b.js(`new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;performance.now()-t<1500?requestAnimationFrame(f):r(Math.round(n/1.5))};f()})`));
    const types = []; for (const x of ['window', 'document', 'document.body', 'document.querySelector("main")', 'mesh', 'cam']) { const { result } = await b.cdp('Runtime.evaluate', { expression: x }); types.push(...(await b.cdp('DOMDebugger.getEventListeners', { objectId: result.objectId })).listeners.map(l => l.type)); }
    t('nothing follows the mouse or pops on a click', !types.some(x => /pointer|mouse|touch/.test(x)), [...new Set(types)].join());
    await file(b, 'front.png'); await b.until('!skip.hidden'); t('the page behind the analysis is locked', await b.js(`document.querySelector('main').inert&&!lab.hidden`)); await b.sleep(1100); await b.shot(out+'/m_scan.png'); await b.sleep(1100); await b.shot(out+'/m_head.png'); await b.sleep(1700); await b.shot(out+'/m_parts.png'); await b.until('!result.hidden'); await b.sleep(700); await b.shot(out+'/m_mid.png'); await b.sleep(3500);
    t('count ends on the real score', await b.js(`Math.abs(parseFloat(arc.getAttribute('stroke-dasharray'))/10-num.textContent)<.06`), await b.js('num.textContent'));
    for (let i = 0; i < 8; i++) await b.js(`navNext.click()`); await b.sleep(1200); t('fast clicking settles', await b.js(`detail.querySelector('h3').textContent===document.querySelector('.tile[aria-pressed=true]').firstChild.textContent`)); await b.js('scrollTo(0,500)'); await b.sleep(500); await b.shot(out+'/m_explore.png');
    t('analysis screen is gone afterwards', await b.js(`lab.hidden&&!document.querySelector('main').inert`));
    await b.js('again.click()'); await file(b, 'side.png'); await b.until('!skip.hidden'); await b.sleep(900); await b.shot(out+'/m_side.png'); await b.js('skip.click()'); await b.sleep(150); const jump = await b.js(`!result.hidden||hint.textContent==='Rating'`); let there = true; try { await b.until('!result.hidden', 9000); } catch { there = false; } t('skip jumps to the end and shows the number as soon as it is ready', jump && there); await b.until('lab.hidden', 4000);
    t('no animation button', await b.js(`!document.getElementById('motion')`)); t('still running although the system says reduce', await b.js(`matchMedia('(prefers-reduced-motion:reduce)').matches&&document.getAnimations().some(a=>a.playState==='running')`)); await b.js('again.click()'); await b.size(375, 812, true); await b.sleep(2500); t('no sideways scroll on phone (moving)', await b.js('document.documentElement.scrollWidth<=375')); await b.shot(out+'/m_phone.png');
    const L = b.logs.filter(l => !/INFO/.test(l)); t('no script errors with motion', !L.length, L.join());
  } finally { await b.close(); }
}
await new Promise(r => setTimeout(r, 800));
try { await Promise.all([photoFlow(), angleFlow(), camFlow('cam', 'camera'), camFlow('cams', 'camera from the side'), motionFlow()].map(p => p.catch(e => t('flow crashed', false, e.message)))); } finally { sub ? web.close() : srv.kill(); } console.log(res.filter(Boolean).length+'/'+res.length); process.exitCode = res.every(Boolean) ? 0 : 1;
