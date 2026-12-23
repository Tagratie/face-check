// node ui.mjs <portrait folder> <scratch out folder>
import fs from 'node:fs'; import path from 'node:path'; import {spawn,execFileSync} from 'node:child_process'; import {fileURLToPath} from 'node:url'; import {serve,launch} from './browser.mjs';
const [dir,out]=process.argv.slice(2), root=fileURLToPath(new URL('..',import.meta.url)); fs.mkdirSync(out,{recursive:true});
execFileSync('python',['-c',`
import cv2,glob,sys,numpy as np
d,o=sys.argv[1:]; fs=sorted(glob.glob(d+'/*.jpg'))[:40]; n=open(d+'/../neutral.txt').read().strip()
a=cv2.resize(cv2.imread(fs[0]),(450,550),interpolation=cv2.INTER_CUBIC); b=cv2.resize(cv2.imread(fs[1]),(450,550))
cv2.imwrite(o+'/one.png',a); cv2.imwrite(o+'/two.png',np.hstack([a,b])); cv2.imwrite(o+'/blank.png',np.full((400,400,3),200,np.uint8)); cv2.imwrite(o+'/half.png',a[:, :210]); cv2.imwrite(o+'/neutral.png',cv2.resize(cv2.imread(d+'/'+n),(450,550),interpolation=cv2.INTER_CUBIC)); open(o+'/bad.png','w').write('nope')
`,dir,out]);
const sub=process.argv[4]==='sub', web=sub&&await serve({'/face-check/':root+'app/'}), BASE=sub?`http://localhost:${web.address().port}/face-check/`:'http://localhost:8791/';
const srv=!sub&&spawn('python',[root+'/serve.py','8791','--no-open'],{stdio:'ignore'}); const res=[]; const t=(n,ok,x='')=>{res.push(ok);console.log(ok?'PASS':'FAIL',n,x)};
const file=async(b,f)=>{const {root:r}=await b.cdp('DOM.getDocument');const {nodeId}=await b.cdp('DOM.querySelector',{nodeId:r.nodeId,selector:'#file'});await b.cdp('DOM.setFileInputFiles',{nodeId,files:[path.resolve(out,f)]})};
const txt=s=>`document.querySelector('${s}').textContent`;
async function photoFlow(){const b=await launch();try{
  await b.size(1280,860); await b.go(BASE); await b.until(`${txt('#status')}===''`);
  t('buttons locked until agreed',await b.js(`cam.disabled&&pick.disabled`)); await b.shot(out+'/start.png');
  await b.js('agree.click()'); t('unlocked after agreeing',await b.js('!cam.disabled&&!pick.disabled'));
  for(const [f,re] of [['blank.png',/No face/],['two.png',/More than one/],['half.png',/whole face|straight|No face/],['bad.png',/could not be opened/]]){await b.js(`status.textContent=''`);await file(b,f);await b.until(`document.getElementById('status').classList.contains('bad')&&!/^Measuring|^$/.test(document.getElementById('status').textContent)`);await b.sleep(400);const s=await b.js(`document.getElementById('status').textContent`);t(f,re.test(s),s)}
  await file(b,'one.png'); await b.until('!result.hidden');
  const r=await b.js(`({n:num.textContent,g:[...groups.children].map(x=>x.innerText.replace(/\\n/g,' ')),out:[...stand.querySelectorAll('summary')].map(x=>x.innerText.replace(/\\n/g,' | ')),fine:fine.children.length,sk:skipped.children.length,notes:notes.innerText,vis:document.querySelector('.promise').getBoundingClientRect().top===0})`);
  t('score in range',+r.n>=1&&+r.n<=10,r.n); t('every feature accounted for',r.out.length+r.fine+r.sk===24,`${r.out.length}+${r.fine}+${r.sk}`); t('disclaimer visible above score',r.vis); console.log(r);
  await b.shot(out+'/result.png'); await b.js(`stand.querySelector('details')&&(stand.querySelector('details').open=true)`); await b.sleep(200); await b.shot(out+'/result_full.png',true);
  t('opened item shows its own picture',await b.js(`stand.querySelector('details[open] canvas').width===900`)); await b.js('again.click()'); await file(b,'one.png'); await b.until('!result.hidden'); t('same photo gives same score',await b.js('num.textContent')===r.n); t('puffiness compared with last scan',/last scan/.test(await b.js('notes.innerText'))||r.sk>0);
  await b.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]}); await b.size(375,812,true); await b.sleep(300); t('no sideways scroll on phone (result)',await b.js('document.documentElement.scrollWidth<=375')); await b.shot(out+'/phone_result.png',true);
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
 const b=await launch(['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+path.resolve(out,'cam.mjpeg')]);try{
  await b.size(1280,860);await b.go(BASE);await b.until(`${txt('#status')}===''`);await b.js('agree.click();cam.click()');await b.sleep(1500);
  await b.shot(out+'/camera.png');console.log('camera hint:',await b.js('hint.textContent'),await b.js('prog.style.width'));
  let done=false;try{done=await b.until('!result.hidden',20000)}catch{} t('camera scan finishes',done,await b.js('num.textContent+" hint:"+hint.textContent')); t('camera released',await b.js('video.srcObject===null'));
 }finally{await b.close()}}
await new Promise(r=>setTimeout(r,800));
try{await Promise.all([photoFlow(),camFlow()].map(p=>p.catch(e=>t('flow crashed',false,e.message))))}finally{sub?web.close():srv.kill()} console.log(res.filter(Boolean).length+'/'+res.length);process.exitCode=res.every(Boolean)?0:1;
