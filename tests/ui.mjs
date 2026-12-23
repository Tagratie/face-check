// node ui.mjs <portrait folder> <scratch out folder>
import fs from 'node:fs'; import path from 'node:path'; import {spawn,execFileSync} from 'node:child_process'; import {fileURLToPath} from 'node:url'; import {serve,launch} from './browser.mjs';
const [dir,out]=process.argv.slice(2), root=fileURLToPath(new URL('..',import.meta.url)); fs.mkdirSync(out,{recursive:true});
execFileSync('python',['-c',`
import cv2,glob,sys,numpy as np
d,o=sys.argv[1:]; fs=sorted(glob.glob(d+'/*.jpg'))[:40]; n=open(d+'/../neutral.txt').read().strip()
a=cv2.resize(cv2.imread(fs[0]),(450,550),interpolation=cv2.INTER_CUBIC); b=cv2.resize(cv2.imread(fs[1]),(450,550))
cv2.imwrite(o+'/one.png',a); cv2.imwrite(o+'/two.png',np.hstack([a,b])); cv2.imwrite(o+'/blank.png',np.full((400,400,3),200,np.uint8)); cv2.imwrite(o+'/half.png',a[:, :210]); cv2.imwrite(o+'/neutral.png',cv2.resize(cv2.imread(d+'/'+n),(450,550),interpolation=cv2.INTER_CUBIC)); p=o+'/../synthetic.png'; import os; os.path.exists(p) and cv2.imwrite(o+'/one.png',cv2.imread(p)); open(o+'/bad.png','w').write('nope')
`,dir,out]);
const sub=process.argv[4]==='sub', web=sub&&await serve({'/face-check/':root+'app/'}), BASE=sub?`http://localhost:${web.address().port}/face-check/`:'http://localhost:8791/';
const srv=!sub&&spawn('python',[root+'/serve.py','8791','--no-open'],{stdio:'ignore'}); const res=[]; const t=(n,ok,x='')=>{res.push(ok);console.log(ok?'PASS':'FAIL',n,x)};
const file=async(b,f)=>{const {root:r}=await b.cdp('DOM.getDocument');const {nodeId}=await b.cdp('DOM.querySelector',{nodeId:r.nodeId,selector:'#file'});await b.cdp('DOM.setFileInputFiles',{nodeId,files:[path.resolve(out,f)]})};
const txt=s=>`document.querySelector('${s}').textContent`;
async function photoFlow(){const b=await launch();try{await b.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await b.size(1280,860); await b.go(BASE); await b.until(`${txt('#status')}===''`);
  t('buttons locked until agreed',await b.js(`cam.disabled&&pick.disabled`)); await b.shot(out+'/start.png');
  await b.js('agree.click()'); t('unlocked after agreeing',await b.js('!cam.disabled&&!pick.disabled'));
  for(const [f,re] of [['blank.png',/No face/],['two.png',/More than one/],['half.png',/whole face|straight|No face/],['bad.png',/could not be opened/]]){await b.js(`status.textContent=''`);await file(b,f);await b.until(`document.getElementById('status').classList.contains('bad')&&!/^Measuring|^$/.test(document.getElementById('status').textContent)`);await b.sleep(400);const s=await b.js(`document.getElementById('status').textContent`);t(f,re.test(s),s)}
  await file(b,'one.png'); await b.until('!result.hidden');
  const r=await b.js(`({n:num.textContent,off:document.querySelectorAll('.tile.off').length,tiles:document.querySelectorAll('.tile').length})`);
  t('score in range',+r.n>=1&&+r.n<=10,r.n); t('all 24 features listed',r.tiles===24,JSON.stringify(r)); await b.shot(out+'/result.png');
  const fat=`(()=>{const e=[...document.querySelectorAll('.just')].find(x=>x.offsetParent),c=getComputedStyle(e),q=e.getBoundingClientRect();return q.top>=0&&q.bottom<=innerHeight&&parseFloat(c.fontSize)>=24&&+c.fontWeight>=800})()`;
  t('disclaimer fat and on first screen',await b.js(fat));
  const each=await b.js(`(()=>{const bad=[],seen=new Set(),h=()=>{const d=photo.getContext('2d').getImageData(0,0,photo.width,photo.height).data;let x=0;for(let i=0;i<d.length;i+=16)x=(x*31+d[i+1])|0;return x};for(const id of [...document.querySelectorAll('.tile')].map(x=>x.dataset.id)){const q=()=>document.querySelector('.tile[data-id="'+id+'"]');const name=q().firstChild.textContent;q().click();seen.add(h());if(detail.querySelector('h3').textContent!==name||q().getAttribute('aria-pressed')!=='true'||detail.textContent.length<60)bad.push(id)}return {bad,seen:seen.size}})()`);
  t('every feature opens and draws',!each.bad.length&&each.seen>=20,JSON.stringify(each));
  await b.js('fMap.click()'); t('draw all works',await b.js(`fMap.getAttribute('aria-pressed')==='true'`)); await b.js(`explore.scrollIntoView()`); await b.sleep(300); await b.shot(out+'/map.png');
  await b.js('fOff.click()'); t('stands-out filter',await b.js(`document.querySelectorAll('.tile').length`)===r.off); await b.js(`fAll.click();navNext.click()`); t('next button',await b.js(`document.querySelectorAll('.tile[aria-pressed=true]').length`)===1); await b.sleep(200); await b.shot(out+'/explore.png');
  await b.js('again.click()'); await file(b,'one.png'); await b.until('!result.hidden'); t('same photo gives same score',await b.js('num.textContent')===r.n); t('puffiness compared with last scan',/last scan/.test(await b.js('notes.innerText'))||await b.js(`/n\\/a/.test(document.querySelector('[data-id=puffiness]').textContent)`));
  await b.size(375,812,true); await b.sleep(300); t('no sideways scroll on phone (result)',await b.js('document.documentElement.scrollWidth<=375')); await b.shot(out+'/phone_result.png',true);
  await b.js('again.click()'); await b.sleep(200); t('no sideways scroll on phone (start)',await b.js('document.documentElement.scrollWidth<=375')); await b.shot(out+'/phone_start.png',true);
  t('uploads to other sites are blocked',await b.js(`fetch('https://example.com/',{mode:'no-cors'}).then(()=>false,()=>true)`)); b.reqs.splice(0,b.reqs.length,...b.reqs.filter(u=>u!=='https://example.com/')); b.logs.length=b.logs.findIndex(l=>/example\.com/.test(l))<0?b.logs.length:b.logs.findIndex(l=>/example\.com/.test(l));
  t('nothing leaves this PC',b.reqs.every(u=>u.startsWith(BASE)||/^(blob:|data:|about:)/.test(u)),b.reqs.filter(u=>!/localhost|^blob|^data|^about/.test(u)).join()); const L=b.logs.filter(l=>!/INFO|createImageBitmap|InvalidStateError|decoded/.test(l)); t('no script errors',!L.length,L.join('\n'));
await b.go(BASE+'privacy.html'); t('privacy page works on phone',await b.js(`document.querySelectorAll('h2').length===4&&document.documentElement.scrollWidth<=375`)); await b.shot(out+'/privacy.png',true);
}finally{await b.close()}}
async function camFlow(){ execFileSync('python',['-c',`
import cv2,sys,numpy as np
o=sys.argv[1]; a=cv2.imread(o+'/neutral.png'); c=np.full((480,640,3),150,np.uint8); a=cv2.resize(a,(392,480)); c[:,124:516]=a
j=cv2.imencode('.jpg',c)[1].tobytes(); open(o+'/cam.mjpeg','wb').write(j*30)
`,out]);
 const b=await launch(['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+path.resolve(out,'cam.mjpeg')]);try{await b.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await b.size(1280,860);await b.go(BASE);await b.until(`${txt('#status')}===''`);await b.js('agree.click();cam.click()');await b.sleep(1500);
  await b.shot(out+'/camera.png');console.log('camera hint:',await b.js('hint.textContent'),await b.js('prog.style.width'));
  let done=false;try{done=await b.until('!result.hidden',20000)}catch{} t('camera scan finishes',done,await b.js('num.textContent+" hint:"+hint.textContent')); t('camera released',await b.js('video.srcObject===null'));
 }finally{await b.close()}}
async function motionFlow(){const b=await launch();try{await b.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await b.size(1280,860);await b.go(BASE);await b.until(`${txt('#status')}===''`);
 const pic=`mesh.toDataURL().length+mesh.toDataURL().slice(-3000)`; await b.sleep(2600); const a=await b.js(pic); await b.shot(out+'/m_start.png'); await b.sleep(400); t('face moves',a!==await b.js(pic));
 console.log('frames per second, no graphics card:',await b.js(`new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;performance.now()-t<1500?requestAnimationFrame(f):r(Math.round(n/1.5))};f()})`));
 await b.js('agree.click()'); await file(b,'one.png'); await b.until('!scan.hidden'); await b.sleep(700); await b.shot(out+'/m_scan.png'); await b.until('!result.hidden'); await b.sleep(700); await b.shot(out+'/m_mid.png'); await b.sleep(3500);
 t('count ends on the real score',await b.js(`Math.abs(parseFloat(arc.getAttribute('stroke-dasharray'))/10-num.textContent)<.06`),await b.js('num.textContent'));
 for(let i=0;i<8;i++)await b.js(`navNext.click()`); await b.sleep(1200); t('fast clicking settles',await b.js(`detail.querySelector('h3').textContent===document.querySelector('.tile[aria-pressed=true]').firstChild.textContent`)); await b.js('scrollTo(0,500)'); await b.sleep(500); await b.shot(out+'/m_explore.png');
 await b.js('motion.click()'); await b.sleep(200); t('off switch stops everything',await b.js(`document.getAnimations().filter(a=>a.playState==='running').length===0&&document.documentElement.classList.contains('calm')`));
 await b.js('motion.click()'); await b.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]}); await b.go(BASE); await b.until(`${txt('#status')}===''`); t('animation choice remembered, beats system setting',await b.js(`!document.documentElement.classList.contains('calm')`)); await b.size(375,812,true); await b.sleep(2500); t('no sideways scroll on phone (moving)',await b.js('document.documentElement.scrollWidth<=375')); await b.shot(out+'/m_phone.png');
 const L=b.logs.filter(l=>!/INFO/.test(l)); t('no script errors with motion',!L.length,L.join());
}finally{await b.close()}}
await new Promise(r=>setTimeout(r,800));
try{await Promise.all([photoFlow(),camFlow(),motionFlow()].map(p=>p.catch(e=>t('flow crashed',false,e.message))))}finally{sub?web.close():srv.kill()} console.log(res.filter(Boolean).length+'/'+res.length);process.exitCode=res.every(Boolean)?0:1;
