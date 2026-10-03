// 临时 CDP 直连工具（scout 用，任务结束删除）
// 用法:
//   node cdp.mjs targets
//   node cdp.mjs batch <jsonArray>   一次连接顺序执行多个命令
// 命令对象: {a:'bring'|'eval'|'mouse'|'click'|'shot'|'wait'|'key'|'attach', ...}
//   {a:'bring', t:targetId}
//   {a:'eval', t:targetId, js:'...'}                      在 target 内 eval（可为 iframe target）
//   {a:'mouse', t:targetId, k:'down'|'move'|'up', x, y}   浏览器级鼠标事件（CSS px）
//   {a:'click', t:targetId, x, y}
//   {a:'shot', t:targetId, f:'file.png'}
//   {a:'wait', ms:500}
//   {a:'key', t:targetId, k:'down'|'up', key:'a', text:'a'}
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ap = fs.readFileSync(path.join(os.homedir(), 'AppData/Local/Google/Chrome/User Data/DevToolsActivePort'), 'utf8').trim().split(/\r?\n/);
const browserWs = `ws://127.0.0.1:${ap[0]}${ap[1]}`;

function connectOnce(url) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    ws.onopen = () => res({
      send(method, params = {}, sessionId = undefined) {
        return new Promise((r, j) => {
          const mid = ++id;
          const timer = setTimeout(() => { pending.delete(mid); j(new Error('cmd timeout: ' + method)); }, 15000);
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

const sessions = new Map(); // targetId -> sessionId
async function sess(c, t) {
  if (sessions.has(t)) return sessions.get(t);
  const { sessionId } = await c.send('Target.attachToTarget', { targetId: t, flatten: true });
  await c.send('Page.enable', {}, sessionId);
  sessions.set(t, sessionId);
  return sessionId;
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
      return r.result?.value ?? r.result;
    }
    case 'mouse': {
      const s = await sess(c, cmd.t);
      const type = { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[cmd.k];
      return await c.send('Input.dispatchMouseEvent', { type, x: +cmd.x, y: +cmd.y, button: cmd.k === 'up' ? 'left' : 'left', buttons: cmd.k === 'up' ? 0 : 1, clickCount: cmd.k === 'move' ? 0 : 1, pointerType: 'mouse' }, s);
    }
    case 'click': {
      const s = await sess(c, cmd.t);
      await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: +cmd.x, y: +cmd.y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' }, s);
      await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: +cmd.x, y: +cmd.y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' }, s);
      return 'clicked';
    }
    case 'shot': {
      const s = await sess(c, cmd.t);
      const r = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, s);
      fs.writeFileSync(cmd.f, Buffer.from(r.data, 'base64'));
      return 'saved ' + cmd.f;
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
  const c = await connect(browserWs);
  if (action === 'targets') {
    const { targetInfos } = await c.send('Target.getTargets');
    console.log(JSON.stringify(targetInfos.map(t => ({ type: t.type, id: t.targetId, url: (t.url || '').slice(0, 90) })), null, 1));
  } else if (action === 'batch') {
    const cmds = JSON.parse(arg);
    const out = [];
    for (const cmd of cmds) {
      try { out.push(await runCmd(c, cmd)); }
      catch (e) { out.push('ERR ' + cmd.a + ': ' + e.message); }
    }
    console.log(JSON.stringify(out));
  } else {
    console.log('usage: targets | batch <json>');
  }
  c.close();
  await new Promise(r => setTimeout(r, 150));
  process.exit(0);
};
main().catch(e => { console.error(String(e)); process.exit(1); });
