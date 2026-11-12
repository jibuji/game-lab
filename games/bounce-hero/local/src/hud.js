import render, { aimDown, aimMove, aimLost, aimCancel, aimUp, declineRevive, onMount } from "../../scripts/ui.js";
import { project } from "../../scripts/lib/board.js";
import { getLocale, onLocaleChange, setLocale } from "./i18n/index.js";
import { resetSave } from "./store.js";

function clocks(s, now) {
  const bit = (t, ms) => (t && now - t < ms ? "1" : "0");
  return [
    s.phase, s.paused, s.menu, s.round, s.level, s.hp, s.maxHp, Math.round(s.coins ?? 0), s.combo,
    s.balls, s.ballsLeft, s.speed, s.lang, s.cards && s.cards.join(","), s.rerolls, s.boss && `${s.boss.hp}/${s.boss.max}`,
    s.result && s.result.at, s.board && s.board.at, s.showProgress, s.devOpen, JSON.stringify(s.skills || {}),
    bit(s.bossAt, 2500), bit(s.hurtAt, 420), bit(s.healAt, 640), bit(s.pickedAt, 2700),
    bit(s.startedAt, 9200), s.record && bit(s.record.at, 2500),
  ].join("|");
}

export function mountHud(ctx) {
  window.sendAction = (name, data) => ctx.pushInput(name, data);
  // the board panel's start-fresh confirm calls this; the save layer owns the keys, ui.js stays storage-free
  window.bhStartFresh = () => { resetSave(); location.reload(); };
  // language switch: ui.js's 中/EN chip calls window.setGLLocale; the i18n module owns the choice
  // (gl.locale) and broadcasts; here we mirror it into the game state, whose re-render signature
  // already keys on s.lang — so the whole HUD redraws in the new language on the next tick.
  window.setGLLocale = (code) => setLocale(code);
  onLocaleChange((code) => { try { window.sendAction("lang", { pick: code }); } catch {} });
  try { window.sendAction("lang", { pick: getLocale() }); } catch {} // boot: resolve once so state.lang matches from frame one
  addEventListener("keydown", (e) => { // the local build's dev switch: key 0 toggles devOpen (every level open)
    if (e.key === "0") { e.preventDefault(); ctx.pushInput("devOpen"); }
  });
  window.aimDown = aimDown;
  window.aimMove = aimMove;
  window.aimLost = aimLost;
  window.aimCancel = aimCancel;
  window.aimUp = aimUp;
  window.declineRevive = declineRevive;
  window.spawn = {
    on(_type, fn) {
      ctx.uiListeners.push(fn);
      return () => { const i = ctx.uiListeners.indexOf(fn); if (i >= 0) ctx.uiListeners.splice(i, 1); };
    },
  };
  const host = document.getElementById("hud-host");
  const view = document.createElement("div");
  view.style.cssText = "position:absolute;inset:0;pointer-events:none";
  host.appendChild(view);
  onMount(host, () => ctx.self.state);
  let sig = "";
  let aiming = false;
  const orig = ctx.pushInput.bind(ctx);
  ctx.pushInput = (name, data) => {
    if (name === "aim") aiming = data?.p === "down" || (aiming && data?.p === "move");
    if (name === "aim" && data?.p === "up") aiming = false;
    orig(name, data);
  };
  return {
    sync() {
      const s = ctx.self.state;
      const next = clocks(s, ctx.now());
      if (!aiming && next !== sig) {
        sig = next;
        view.innerHTML = render(ctx, ctx.self);
      }
      const aspect = innerWidth / Math.max(1, innerHeight);
      for (const el of view.querySelectorAll("[data-world-anchor]")) {
        const obj = ctx.getObject(el.dataset.worldAnchor);
        if (!obj) continue;
        const off = (el.dataset.anchorOffset || "0 0 0").split(/\s+/).map(Number);
        const p = project({
          x: obj.feetPosition.x + (off[0] || 0),
          y: obj.feetPosition.y + (off[1] || 0),
          z: obj.feetPosition.z + (off[2] || 0),
        }, aspect);
        el.style.position = "absolute";
        el.style.left = `${p.u * innerWidth}px`;
        el.style.top = `${p.v * innerHeight}px`;
        el.style.pointerEvents = "none";
      }
    },
  };
}
