import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const PORT=9555, url=process.argv[2];
const p=`${process.env.TEMP}/td-p2-${Date.now()}`;
const c=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
 ['--headless=new','--enable-gpu','--ignore-gpu-blocklist',`--user-data-dir=${p}`,
  `--remote-debugging-port=${PORT}`,'--window-size=800,450','about:blank'],{stdio:'ignore'});
let ver; for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`);if(r.ok){ver=await r.json();break}}catch{}await sleep(250)}
if(!ver){console.log('no chrome');process.exit(1)}
await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`,{method:'PUT'})).json();
await sleep(3500);
const list=await(await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const pg=list.find(x=>x.type==='page'&&x.url.includes('127.0.0.1'));
const ws=new WebSocket(pg.webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let id=0; const pend=new Map();
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id)}});
const ev=expr=>new Promise(res=>{const i=++id;pend.set(i,m=>res(m.result?.result?.value));ws.send(JSON.stringify({id:i,method:'Runtime.evaluate',params:{expression:expr,returnByValue:true,awaitPromise:true}}))});
await ev('(async()=>{while(!window.__td?.ready)await new Promise(r=>setTimeout(r,100))})()');
await ev('window.__td.capture("battle")');
await sleep(600);
console.log('whole frame :', JSON.stringify(await ev('window.__td.probe(0,0,1,1)')));
console.log('upper third :', JSON.stringify(await ev('window.__td.probe(0.2,0.7,0.6,0.25)')));
console.log('centre     :', JSON.stringify(await ev('window.__td.probe(0.3,0.3,0.4,0.3)')));
console.log('lower left :', JSON.stringify(await ev('window.__td.probe(0.05,0.05,0.2,0.15)')));
c.kill('SIGKILL'); process.exit(0);
