import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
const ROOT = resolve(process.cwd());
const PORT = 9341;
function cp(){for(const c of [process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].filter(Boolean))if(existsSync(c))return c;throw new Error('no chrome');}
const profile = join(ROOT,'tools/.d2-profile'); try{rmSync(profile,{recursive:true,force:true});}catch{}
const ch=spawn(cp(),['--headless=new',`--remote-debugging-port=${PORT}`,`--user-data-dir=${profile}`,'--enable-gpu','--ignore-gpu-blocklist','--no-first-run','--window-size=1200,900','about:blank'],{stdio:'ignore'});
for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok)break;}catch{}await sleep(250);}
const tab=await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);let id=0;const pend=new Map();
await new Promise(r=>{ws.onopen=r;});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){const{res,rej}=pend.get(m.id);pend.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result);}};
const send=(m,p={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p}));});
await send('Page.enable');await send('Runtime.enable');
await send('Page.navigate',{url:'http://127.0.0.1:5173/'});
await sleep(1800);
for(let i=0;i<40;i++){const r=await send('Runtime.evaluate',{expression:'!!(window.__td&&window.__td.ready)',returnByValue:true});if(r.result?.value)break;await sleep(400);}
const r=await send('Runtime.evaluate',{returnByValue:true,expression:`
  (()=>{
    const out=[];
    // Recreate the sandbox manually to inspect it mid-run.
    const S=window.__td.soak;
    const t=S.trace ? S.trace() : null;
    if(t) return t;
    // Fall back: use runDefended with a long duration and watch phase
    out.push('no trace hook; probing via run');
    out.push(JSON.stringify(S.runDefended(31,120,'pyromancer')));
    return out;
  })()
`});
console.log(JSON.stringify(r.result?.value,null,1));
ws.close();ch.kill('SIGKILL');try{rmSync(profile,{recursive:true,force:true});}catch{}process.exit(0);
