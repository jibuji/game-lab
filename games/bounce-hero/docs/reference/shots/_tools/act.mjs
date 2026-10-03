// 动作时刻补采 — CDP 直连工具（连专用 Chrome 9222，独立 profile，连接静默放行）
// 用法:
//   node act.mjs targets
//   node act.mjs batch <jsonArray|@file.json>   一次连接顺序执行多个命令
// 命令对象:
//   {a:'bring', t:targetId}
//   {a:'eval', t:targetId, js:'...'}                      在 target 内 eval（可为 OOPIF target）
//   {a:'mouse', t:targetId, k:'down'|'move'|'up', x, y}   浏览器级鼠标事件（CSS px，路由进 OOPIF）
//   {a:'click', t:targetId, x, y}
//   {a:'shot', t:targetId, f:'file.png', n:1, gap:60}     连拍 n 帧，帧间隔 gap ms；n>1 时文件名插 -1/-2...
//   {a:'wait', ms:500}
//   {a:'key', t:targetId, k:'down'|'up', key:'a', text:'a'}
//   {a:'frames', t:targetId, n:3, gap:50}                 只做帧新鲜度探测：返回相邻帧字节是否相同
import fs from 'node:fs';

const PORT = Number(process.env.ACT_PORT || 9222);
async function browserWsUrl() {
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  return v.webSocketDebuggerUrl;
}

function connectOnce(url) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    ws.onopen = () => res({
      send(method, params = {}, sessionId = undefined) {
        return new Promise((r, j) => {
          const mid = ++id;
          const timer = setTimeout(() => { pending.delete(mid); j(new Error('cmd timeout: ' + method)); }, 45000);
          pending.set(mid, { r: (v) => { clearTimeout(timer); r(v); }, j: (e) => { clearTimeout(timer); j(e); } });
          ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
        });
      },
      close: () => { try { ws.close(); } catch {} },
    });
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) {
        const { r, j } = pending.get(m.id);
        pending.delete(m.id);
        m.error ? j(new Error(JSON.stringify(m.error))) : r(m.result);
      }
    };
    ws.onerror = () => rej(new Error('ws error'));
    setTimeout(() => rej(new Error('ws timeout')), 45000);
  });
}
async function connect(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await connectOnce(url); } catch (e) { last = e; await new Promise(r => setTimeout(r, 1000)); }
  }
  throw last;
}

const sessions = new Map(); // targetKey -> sessionId
async function resolveTarget(c, t) {
  if (!t.startsWith('url:') && !t.startsWith('ctx:')) return t;
  let ctxId = null, needle;
  if (t.startsWith('ctx:')) {
    const rest = t.slice(4);
    const i = rest.indexOf(':url:');
    ctxId = rest.slice(0, i);
    needle = rest.slice(i + 5);
  } else {
    needle = t.slice(4);
  }
  const { targetInfos } = await c.send('Target.getTargets');
  const hit = targetInfos.filter(x => (x.url || '').includes(needle) && (x.type === 'page' || x.type === 'iframe'))
    .filter(x => !ctxId || x.browserContextId === ctxId)
    .sort((a, b) => (a.type === 'page' ? -1 : 1))[0];
  if (!hit) throw new Error('no target for ' + t);
  return hit.targetId;
}
async function sess(c, t) {
  const key = t;
  if (sessions.has(key)) return sessions.get(key);
  const targetId = await resolveTarget(c, t);
  const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
  await c.send('Page.enable', {}, sessionId);
  sessions.set(key, sessionId);
  return sessionId;
}

function shotName(f, i, n) {
  if (n <= 1) return f;
  return f.replace(/\.png$/, `-${i + 1}.png`);
}

async function runCmd(c, cmd) {
  switch (cmd.a) {
    case 'bring': {
      const s = await sess(c, cmd.t);
      await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }, s);
      return await c.send('Page.bringToFront', {}, s);
    }
    case 'eval': {
      const s = await sess(c, cmd.t);
      const r = await c.send('Runtime.evaluate', { expression: cmd.js, awaitPromise: true, returnByValue: true }, s);
      if (r.exceptionDetails) return 'EXC ' + JSON.stringify(r.exceptionDetails).slice(0, 300);
      return r.result?.value ?? r.result;
    }
    case 'mouse': {
      const s = await sess(c, cmd.t);
      const type = { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[cmd.k];
      return await c.send('Input.dispatchMouseEvent', { type, x: +cmd.x, y: +cmd.y, button: 'left', buttons: cmd.k === 'up' ? 0 : 1, clickCount: cmd.k === 'move' ? 0 : 1, pointerType: 'mouse' }, s);
    }
    case 'click': {
      const s = await sess(c, cmd.t);
      await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: +cmd.x, y: +cmd.y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' }, s);
      await new Promise(r => setTimeout(r, 30));
      await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: +cmd.x, y: +cmd.y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' }, s);
      return 'clicked';
    }
    case 'shot': {
      const s = await sess(c, cmd.t);
      const n = +cmd.n || 1, gap = +cmd.gap || 60;
      const out = [];
      for (let i = 0; i < n; i++) {
        const r = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, s);
        const buf = Buffer.from(r.data, 'base64');
        const f = shotName(cmd.f, i, n);
        fs.writeFileSync(f, buf);
        out.push({ f, bytes: buf.length });
        if (i < n - 1) await new Promise(r2 => setTimeout(r2, gap));
      }
      return out;
    }
    case 'frames': {
      const s = await sess(c, cmd.t);
      const n = +cmd.n || 3, gap = +cmd.gap || 50;
      const hashes = [];
      for (let i = 0; i < n; i++) {
        const r = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, s);
        const buf = Buffer.from(r.data, 'base64');
        hashes.push({ bytes: buf.length, md5: (await import('node:crypto')).createHash('md5').update(buf).digest('hex').slice(0, 12) });
        if (i < n - 1) await new Promise(r2 => setTimeout(r2, gap));
      }
      return hashes;
    }
    case 'newctx': {
      const { browserContextId } = await c.send('Target.createBrowserContext', { disposeOnDetach: false });
      const { targetId } = await c.send('Target.createTarget', { url: cmd.url, browserContextId });
      return { browserContextId, targetId };
    }
    case 'metrics': {
      const s = await sess(c, cmd.t);
      return await c.send('Emulation.setDeviceMetricsOverride', { width: +cmd.w, height: +cmd.h, deviceScaleFactor: +cmd.dpr || 1.5, mobile: false }, s);
    }
    case 'cdp': {
      if (cmd.nosess) return await c.send(cmd.m, cmd.p || {});
      const s = await sess(c, cmd.t);
      return await c.send(cmd.m, cmd.p || {}, s);
    }
    case 'wait': {
      await new Promise(r => setTimeout(r, +cmd.ms || 200));
      return 'waited ' + cmd.ms;
    }
    case 'key': {
      const s = await sess(c, cmd.t);
      return await c.send('Input.dispatchKeyEvent', { type: cmd.k === 'down' ? 'keyDown' : 'keyUp', key: cmd.key, text: cmd.text }, s);
    }
    default:
      return 'unknown cmd ' + cmd.a;
  }
}

const [,, action, arg] = process.argv;
const main = async () => {
  const c = await connect(await browserWsUrl());
  if (action === 'targets') {
    const { targetInfos } = await c.send('Target.getTargets');
    console.log(JSON.stringify(targetInfos.map(t => ({ type: t.type, id: t.targetId, title: (t.title || '').slice(0, 40), url: (t.url || '').slice(0, 110) })), null, 1));
  } else if (action === 'batch') {
    const spec = arg.startsWith('@') ? fs.readFileSync(arg.slice(1), 'utf8') : arg;
    const cmds = JSON.parse(spec);
    const out = [];
    for (const cmd of cmds) {
      try { out.push(await runCmd(c, cmd)); }
      catch (e) { out.push('ERR ' + cmd.a + ': ' + e.message); }
    }
    console.log(JSON.stringify(out, null, 1));
  } else {
    console.log('usage: targets | batch <json|@file>');
  }
  c.close();
  await new Promise(r => setTimeout(r, 150));
  process.exit(0);
};
main().catch(e => { console.error(String(e)); process.exit(1); });
