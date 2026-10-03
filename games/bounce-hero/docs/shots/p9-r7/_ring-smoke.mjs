#!/usr/bin/env node
// P9-r7 quick smoke for the adaptive ring, before the full evidence run:
//   1. is the WebGL drawing buffer readable from inside the page at all?
//   2. did the sampler actually flip the bottom pair's ring?
//   3. what are the band L* and the two candidates' max-min dE?
// It is a five-second answer to "does the mechanism work", not a measurement: the numbers that get
// accepted come from _vp-capture.mjs, which measures the composited frame.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = process.env.P9_CDP_PORT || "9457";
const URL_ = process.env.P9_URL || "http://localhost:5173/";
const CHROME = process.env.P9_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => { const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 30000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
}
const evalJs = async (sid, code) => {
  const r = await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) throw new Error("eval: " + (r.result.exceptionDetails.text || ""));
  return r.result?.result?.value;
};
const evalJson = async (sid, e) => { const v = await evalJs(sid, `JSON.stringify(${e})`); return v == null ? null : JSON.parse(v); };
const main = async () => {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1200) }); }
  catch {
    const child = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(), "p9r7-smoke-" + PORT)}`,
      "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--window-size=800,500", "--force-device-scale-factor=1", "about:blank"],
      { detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
    for (let i = 0; i < 40; i++) { await sleep(250);
      try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) break; } catch {} }
  }
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data);
    if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } });
  const t = await send("Target.createTarget", { url: URL_ });
  const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: 2208, height: 968, deviceScaleFactor: 1, mobile: false }, sid);
  for (let i = 0; i < 40; i++) { await sleep(500);
    if (await evalJs(sid, "!!(window.__bh&&window.__bh.ready)").catch(() => false)) break; }
  await evalJson(sid, "__bh.startLevel(1)").catch(() => {});
  await sleep(3000);
  const out = await evalJson(sid, `(() => {
    const cv = document.querySelector("#app canvas");
    const gl = cv && (cv.getContext("webgl2") || cv.getContext("webgl"));
    const px = new Uint8Array(4);
    let read = null, ctxOk = !!gl;
    if (gl) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); read = [...px]; }
    const ringOf = (sel) => { const e = document.querySelector(sel); if (!e) return null;
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return { sel, border: cs.borderTopColor, ring: cs.getPropertyValue("--ring").trim(), box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }; };
    return { ctxOk, canvas: cv ? [cv.width, cv.height] : null, readPixel: read,
      dpr: devicePixelRatio, iw: innerWidth, ih: innerHeight,
      rings: [ringOf("#hud .rbtn"), ringOf("#hud .langchip"), ringOf("#coinplate"), ringOf("#hud .ballchip"), ringOf("#hud .hpchip")],
      plate: ringOf("#hud .waveplate") };
  })()`);
  console.log(JSON.stringify(out, null, 2));
  // now read the band the way the page's own sampler does, from a fresh read inside a rAF
  const band = await evalJs(sid, `new Promise((res) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const cv = document.querySelector("#app canvas");
      const gl = cv.getContext("webgl2") || cv.getContext("webgl");
      const lin = new Float64Array(256);
      for (let i=0;i<256;i++){const v=i/255;lin[i]=v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);}
      const f=(t)=>t>0.008856?Math.cbrt(t):7.787*t+16/116;
      const lab=(r,g,b)=>{const y=f(0.2126729*lin[r]+0.7151522*lin[g]+0.0721750*lin[b]);
        return [116*y-16,500*(f((0.4124564*lin[r]+0.3575761*lin[g]+0.1804375*lin[b])/0.95047)-y),200*(y-f((0.0193339*lin[r]+0.1191920*lin[g]+0.9503041*lin[b])/1.08883))];};
      const de=(A,B)=>Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2]);
      const sx=cv.width/innerWidth, sy=cv.height/innerHeight;
      const sels={topbar:["#hud .rbtn:not(.spd)","#hud .rbtn.spd","#hud .waveplate","#hud .lvchip","#hud .langchip","#coinplate"],
                  footer:["#hud .ballchip","#hud .hpchip"]};
      const read=(el)=>{const r=el.getBoundingClientRect();
        const out=[];const x0=Math.max(0,Math.floor((r.left-14)*sx)),y0=Math.max(0,Math.floor((r.top-14)*sy));
        const w=Math.min(cv.width,Math.ceil((r.right+14)*sx))-x0,h=Math.min(cv.height,Math.ceil((r.bottom+14)*sy))-y0;
        if(w<2||h<2)return out;
        const buf=new Uint8Array(w*h*4);gl.readPixels(x0,cv.height-y0-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);
        const hx=r.width/2*sx,hy=r.height/2*sx,rr=Math.min(r.width,r.height)/2*sx,cx=(r.left+r.width/2)*sx,cy=(r.top+r.height/2)*sy;
        for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=x0+i+0.5,y=y0+j+0.5;
          const qx=Math.abs(x-cx)-hx+rr,qy=Math.abs(y-cy)-hy+rr;
          const sd=Math.min(Math.max(qx,qy),0)+Math.hypot(Math.max(qx,0),Math.max(qy,0))-rr;
          const d=sd/sx; if(d<3.5||d>14)continue;
          const k=(j*w+i)*4;out.push(lab(buf[k],buf[k+1],buf[k+2]));}
        return out;};
      const pct=(a,q)=>+a[Math.min(a.length-1,Math.floor(a.length*q))].toFixed(2);
      const stat=(labs)=>{if(!labs.length)return null;
        let s=0,mn=1e9,mx=-1e9;for(const L of labs){s+=L[0];if(L[0]<mn)mn=L[0];if(L[0]>mx)mx=L[0];}
        const cands=[[215,216,221],[11,16,48]].map(c=>{const cl=lab(c[0],c[1],c[2]);
          const ds=labs.map(L=>de(cl,L)).sort((x,y)=>x-y);
          return {min:+ds[0].toFixed(2),p05:pct(ds,0.05),p25:pct(ds,0.25),p50:pct(ds,0.5)};});
        return {n:labs.length,meanL:+(s/labs.length).toFixed(1),minL:+mn.toFixed(1),maxL:+mx.toFixed(1),light:cands[0],dark:cands[1]};};
      const out={};
      for(const [gname,list] of Object.entries(sels)){
        const els=list.map(s=>document.querySelector(s)).filter(Boolean);
        const per=els.map(e=>({sel:e.className||e.id, ...stat(read(e))}));
        const all=[];for(const e of els)all.push(...read(e));
        out[gname]={per, pooled:stat(all)};
      }
      res(out);
    }));
  })`);
  console.log(JSON.stringify(band, null, 2));
  await send("Target.closeTarget", { targetId: t.result.targetId }).catch(() => {});
  process.exit(0);
};
main().catch((e) => { console.error("[ring-smoke] fatal:", e); process.exit(1); });
