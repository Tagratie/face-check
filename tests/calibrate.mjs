// node calibrate.mjs <folder of portraits>  -> aggregate reference values only, nothing per person.
import fs from 'node:fs'; import {fileURLToPath} from 'node:url'; import {serve,launch} from './browser.mjs';
const app=fileURLToPath(new URL('../app/',import.meta.url)), dir=process.argv[2], files=fs.readdirSync(dir).filter(f=>f.endsWith('.jpg'));
const s=await serve({'/img/':dir,'/':app}), b=await launch(); 
try{ await b.go(`http://localhost:${s.address().port}/pairs.js`);
const rows=await b.js(`(async()=>{const V=await import('/vendor/vision_bundle.js'),E=await import('/engine.js'),S=await import('/skin.js'),C=await import('/score.js');
 const L=await V.FaceLandmarker.createFromOptions(await V.FilesetResolver.forVisionTasks('/vendor/wasm'),{baseOptions:{modelAssetPath:'/vendor/face_landmarker.task',delegate:'CPU'},runningMode:'IMAGE',outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true});
 const out=[];for(const f of ${JSON.stringify(files)}){const i=new Image();i.src='/img/'+f;await i.decode();const r=L.detect(i);if(!r.faceLandmarks.length)continue;
 const m=r.facialTransformationMatrixes[0].data,q=E.pose(m),bs=Object.fromEntries(r.faceBlendshapes[0].categories.map(c=>[c.categoryName,c.score]));
 const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const M=E.measure(E.align(r.faceLandmarks[0],c.width,c.height,m));Object.assign(M,S.skin(x,r.faceLandmarks[0],c.width,c.height));M.puffiness=C.puffiness(M);
 out.push({f,jaw:bs.jawOpen,gap:M.lightGap,yaw:q.yaw,pitch:q.pitch,smile:(bs.mouthSmileLeft+bs.mouthSmileRight)/2,m:M})}return out})()`);
const ok=rows.filter(r=>Math.abs(r.yaw)<15&&Math.abs(r.pitch)<15), calm=ok.filter(r=>r.smile<.35);
console.log(files.length,'images',rows.length,'faces',ok.length,'frontal',calm.length,'neutral');
const pick=calm.filter(r=>Math.abs(r.yaw)<4&&Math.abs(r.pitch-4)<8&&r.jaw<.1&&r.gap<20&&r.smile<.25)[0]; if(process.argv[3])fs.writeFileSync(process.argv[3],pick?.f||'');
const stat=(R,k)=>{const a=R.map(r=>r.m[k]).sort((x,y)=>x-y),q=t=>a[Math.floor(t*(a.length-1))];return [q(.5),(q(.84)-q(.16))/2,q(.05),q(.95)].map(v=>v?.toFixed(3)).join('  ')};
for(const k of Object.keys(ok[0].m))console.log(k.padEnd(12),'all',stat(ok,k),' | neutral',calm.length?stat(calm,k):'-');
// Does leftover head turn leak into a measure? correlation with |yaw| and pitch
const cor=(x,y)=>{const n=x.length,mx=x.reduce((a,b)=>a+b)/n,my=y.reduce((a,b)=>a+b)/n;let a=0,c=0,d=0;x.forEach((v,i)=>{a+=(v-mx)*(y[i]-my);c+=(v-mx)**2;d+=(y[i]-my)**2});return (a/Math.sqrt(c*d)).toFixed(2)};
console.log('pose/smile leak:',Object.keys(ok[0].m).map(k=>k+' y'+cor(ok.map(r=>Math.abs(r.yaw)),ok.map(r=>r.m[k]))+' p'+cor(ok.map(r=>r.pitch),ok.map(r=>r.m[k]))+' s'+cor(ok.map(r=>r.smile),ok.map(r=>r.m[k]))).join('; '));
const {evaluate}=await import('../app/score.js');
const near=ok.filter(r=>Math.abs(r.yaw)<5);console.log('yaw<5:',near.length,['symmetry','noseCentre','chinCentre'].map(k=>k+' '+stat(near,k)).join(' | '));
console.log('median yaw/pitch',[...ok.map(r=>r.yaw)].sort((a,b)=>a-b)[ok.length>>1].toFixed(1),[...ok.map(r=>r.pitch)].sort((a,b)=>a-b)[ok.length>>1].toFixed(1));
const mouth={mouthWidth:'s',lipFull:'s',lipRatio:'s',noseWidth:'s'},D=(R,f)=>{const a=R.map(f).sort((x,y)=>x-y);return [0,.05,.25,.5,.75,.95,1].map(t=>a[Math.floor(t*(a.length-1))].toFixed(2)).join(' ')};
const sk=r=>r.smile>.35?mouth:{};
console.log('raw    min..max',D(near,r=>evaluate(r.m,sk(r)).raw));console.log('overall',D(near,r=>evaluate(r.m,sk(r)).overall),' neutral',D(calm,r=>evaluate(r.m).overall));
console.log('flagged per face',D(near,r=>evaluate(r.m,sk(r)).items.filter(i=>i.level&&i.level!=='typical').length));
}finally{await b.close();s.close()}
if(b.logs.length)console.log(b.logs.slice(0,5));
