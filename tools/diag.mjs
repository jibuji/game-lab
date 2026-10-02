import { withGame } from "./harness.mjs";
await withGame(async (ctx) => {
  const { run, say, page } = ctx;
  await run(`window.ZOO.startLevel(); window.ZOO.addSun(9000); return true;`);
  const st = await run(`const a=window.ZOO.audioState(); return {keys:Object.keys(a), hasExplode: !!(a.sounds&&a.sounds.explode), hasEnrage: !!(a.sounds&&a.sounds.enrage)};`);
  say("audioState: " + JSON.stringify(st).slice(0,300));
  const play = await run(`const r={}; try{ window.ZOO.audioPlay("explode"); r.explode="ok"; }catch(e){ r.explode=String(e).slice(0,80); } try{ window.ZOO.audioPlay("enrage"); r.enrage="ok"; }catch(e){ r.enrage=String(e).slice(0,80); } return r;`);
  say("play: " + JSON.stringify(play));
  const det = await run(`const g=window.ZOO.game; window.__n=0; const o=g.bus.on("plant:destroyed",()=>window.__n++); g.plants.cooldowns.delete("cherrybomb"); const p=g.plants.place("cherrybomb",4,2); window.ZOO.advanceDeterministic(2.5); o&&o(); return {planted:!!p, destroyed:window.__n, alive:g.plants.plants.size};`);
  say("cherry bomb: " + JSON.stringify(det));
  say("errs=" + page.pageErrors.length);
}, {});
process.exit(0);
