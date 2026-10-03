import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
const PORT = 9444;
const profile = `${process.env.TEMP}/td-probe-${Date.now()}`;
const args = (process.argv[2] === 'gl')
  ? ['--use-angle=gl','--use-gl=angle','--enable-gpu','--ignore-gpu-blocklist']
  : ['--enable-gpu','--ignore-gpu-blocklist'];
const c = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', ...args, `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, 'about:blank'],
  {stdio:['ignore','pipe','pipe']});
let err=''; c.stderr.on('data',d=>err+=d);
const dl = Date.now()+20000;
let ver;
while (Date.now()<dl) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) { ver = await r.json(); break; } } catch {} await sleep(250); }
if (!ver) { console.log('NO ENDPOINT', err.slice(-500)); process.exit(1); }
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?file:///C:/code/projects/spirehold/tools/gpuprobe.html`, {method:'PUT'})).json();
await sleep(2500);
const r = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const pg = r.find(x=>x.url.includes('gpuprobe'));
const ws = new WebSocket(pg.webSocketDebuggerUrl);
await new Promise(res=>ws.addEventListener('open',res,{once:true}));
const result = await new Promise(res=>{
  ws.addEventListener('message', e=>{ const m=JSON.parse(e.data); if(m.id===1) res(m.result?.result?.value); });
  ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:'window.__result',returnByValue:true}}));
});
console.log(process.argv[2] === 'gl' ? '--- ANGLE=gl ---' : '--- default ---');
console.log(result);
c.kill("SIGKILL"); process.exit(0);
