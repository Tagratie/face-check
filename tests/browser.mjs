// Tiny headless-Edge driver (off-screen, never takes focus). Uses Node's built-in WebSocket.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const MIME={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'};
export function serve(roots){ return new Promise(r=>{const s=http.createServer((q,a)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  for(const [pre,dir] of Object.entries(roots)) if(u.startsWith(pre)){const f=path.join(dir,u.slice(pre.length)||'index.html'); if(fs.existsSync(f)&&fs.statSync(f).isFile()){a.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});return fs.createReadStream(f).pipe(a)}}
  a.writeHead(404);a.end()}).listen(0,'127.0.0.1',()=>r(s))})}
export async function launch(extra=[]){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fc-'));
  const p=spawn(EDGE,['--headless=new','--disable-gpu','--remote-debugging-port=0','--no-first-run','--mute-audio','--user-data-dir='+dir,...extra,'about:blank'],{stdio:['ignore','ignore','pipe']});
  const url=await new Promise((r,j)=>{let b='';p.stderr.on('data',d=>{b+=d;const m=b.match(/ws:\/\/\S+/);if(m)r(m[0])});setTimeout(()=>j(Error('no edge '+b)),15000)});
  const ws=new WebSocket(url); await new Promise(r=>ws.onopen=r); let id=0; const wait=new Map(), logs=[], reqs=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id){const w=wait.get(m.id);wait.delete(m.id);m.error?w[1](Error(m.error.message)):w[0](m.result)}
    else if(m.method==='Runtime.exceptionThrown')logs.push('EXC '+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text));
    else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')logs.push('ERR '+m.params.args.map(a=>a.value||a.description).join(' '));
    else if(m.method==='Network.requestWillBeSent')reqs.push(m.params.request.url)};
  const raw=(method,params={},sessionId)=>new Promise((a,b)=>{wait.set(++id,[a,b]);ws.send(JSON.stringify({id,method,params,sessionId}))});
  const {targetId}=await raw('Target.createTarget',{url:'about:blank'}); const {sessionId}=await raw('Target.attachToTarget',{targetId,flatten:true});
  const cdp=(m,q)=>raw(m,q,sessionId); await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  return {cdp,logs,reqs, sleep:ms=>new Promise(r=>setTimeout(r,ms)),
    size:(w,h,mobile=false)=>cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile}),
    async go(u){await cdp('Page.navigate',{url:u});await new Promise(r=>setTimeout(r,700))},
    async js(x){const r=await cdp('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value},
    async until(x,ms=20000){const t=Date.now();while(Date.now()-t<ms){if(await this.js(x))return true;await this.sleep(150)}throw Error('timeout: '+x+' | page says: '+await this.js(`document.getElementById('status')?.textContent`)+' | '+logs.slice(-3).join(' ; '))},
    async shot(f,full=false){const r=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:full});fs.writeFileSync(f,Buffer.from(r.data,'base64'))},
    async close(){try{await raw('Browser.close')}catch{};ws.close();setTimeout(()=>{try{fs.rmSync(dir,{recursive:true,force:true})}catch{}},800)}};
}
