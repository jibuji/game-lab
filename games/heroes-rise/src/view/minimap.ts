// Minimap mG (bundle 66940-67293), hand-adapted for slice 6a2: drawing code
// is verbatim; the HUD chrome (Zn/z/hG CSS, portraits JH) is reduced to a
// plain absolutely-positioned canvas pair with the fallback circle markers
// (portrait sprites land with the HUD slice). Host interface matches the
// original: command / setCameraPeek / screenToGround / inputBlocked.
import { heroes, monsters } from "../data";

export interface MinimapHost {
  state: MinimapStateLike;
  team: number;
  now: number;
  inputBlocked(): boolean;
  command(cmd: { type: string; pos?: { x: number; y: number } }): void;
  setCameraPeek(pos: { x: number; y: number } | null): void;
  screenToGround(clientX: number, clientY: number): { x: number; y: number } | null;
  /** Hero portrait dataURL provider (hud slice 6b); null keeps the fallback marker. */
  portrait?(heroId: string): string | null;
}

export interface MinimapStateLike {
  map: {
    bound: number;
    lanes: Record<string, { x: number; y: number }[]>;
    laneWidth: number;
    river: { x: number; y: number }[];
    riverWidth: number;
    walls: { x: number; y: number }[][];
    bushes: { x: number; y: number }[][];
    bases: {
      team: number;
      fountain: { x: number; y: number };
      fountainRadius: number;
      area: { x: number; y: number }[];
    }[];
    camps: {
      id: number;
      monsterType: string;
      pos: { x: number; y: number };
      firstSpawn: number;
      respawn: number;
    }[];
  };
  units: MinimapUnitLike[];
  camps: { campId: number; alive: boolean; respawnIn: number }[];
  playerId: number;
}

export interface MinimapUnitLike {
  id: number;
  kind: string;
  team: number;
  alive: boolean;
  pos: { x: number; y: number };
  visible: [boolean, boolean];
  heroId?: string;
  facing?: number;
}

const Qe = {
  blue: "#4da3ff",
  red: "#ff5d5d",
  gold200: "#ffe7ad",
  me: "#b7f36b",
};
const W2 = [Qe.blue, Qe.red];
const Y4: Record<string, string> = {
  mossback: "#e2cf7a",
  glimwing: "#e2cf7a",
  frost_golem: "#4da3ff",
  ember_golem: "#ff5d5d",
  abyss_drake: "#c09bff",
  star_colossus: "#ffd76a",
};
const uG: Record<string, "dot" | "triangle" | "diamond"> = {
  mossback: "diamond",
  glimwing: "diamond",
  frost_golem: "dot",
  ember_golem: "dot",
  abyss_drake: "triangle",
  star_colossus: "diamond",
};
const j2 = "255, 214, 130";
const pG: Record<string, number> = { kill: 1.8, alert: 2.4, tower: 2.6, epic: 2.6 };
const D2 = (n: number, t: number, e: number): number => (n < t ? t : n > e ? e : n);

export function mG(n: MinimapHost): {
  el: HTMLDivElement;
  setGuide(target: { x: number; y: number } | null): void;
  update(now: number): void;
  handleEvent(ev: { type: string } & Record<string, unknown>, ctx: MinimapHost): void;
  dispose(): void;
} {
  const { host: t } = { host: n };
  const e = n.state.map;
  const s = e.bound + 3;
  const i = document.createElement("canvas");
  const a = document.createElement("div");
  a.className = "sf-hud__mini";
  a.setAttribute("data-hud-hit", "");
  a.setAttribute("role", "img");
  a.setAttribute("aria-label", "小地图：按住拖动可观察战场");
  a.appendChild(i);
  const o = i.getContext("2d") as CanvasRenderingContext2D;
  const r = document.createElement("canvas");
  const j1img = new Map<string, HTMLImageElement>();
  const l = (heroId: string): HTMLImageElement | null => {
    const src = n.portrait?.(heroId);
    if (!src) return null;
    let img = j1img.get(src);
    if (img === undefined) {
      img = new Image();
      img.decoding = "async";
      img.src = src;
      j1img.set(src, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  };
  let c = 0;
  let f = 1;
  let d = 1;
  let h = true;
  let u = -1;
  let m = -1;
  let x = 0;
  const p = new Map<string, HTMLCanvasElement>();
  const g = new Map<string, HTMLCanvasElement>();
  const y: { x: number; y: number; t0: number; kind: string; color: string }[] = [];
  const v = { on: false, x: 0, y: 0, t0: 0 };
  const _ = new Map<number, number>();
  const k = new Set<number>();
  for (const N of n.state.units)
    if ((N.kind === "tower" || N.kind === "core") && N.team === n.team) k.add(N.id);
  const M: MinimapUnitLike[] = [];
  const S: MinimapUnitLike[] = [];
  const b = (N: number): number => (N + s) * f;
  const w = (N: number): number => (N + s) * f;

  function T(N: CanvasRenderingContext2D, J: { x: number; y: number }[]): void {
    N.beginPath();
    for (let Z = 0; Z < J.length; Z++)
      Z === 0 ? N.moveTo(b(J[Z].x), w(J[Z].y)) : N.lineTo(b(J[Z].x), w(J[Z].y));
    N.closePath();
  }

  function E(N: CanvasRenderingContext2D, J: { x: number; y: number }[]): void {
    N.beginPath();
    for (let Z = 0; Z < J.length; Z++)
      Z === 0 ? N.moveTo(b(J[Z].x), w(J[Z].y)) : N.lineTo(b(J[Z].x), w(J[Z].y));
  }

  // A(): static background (radial ground, river, lanes, bases, bushes, walls, vignette).
  function A(): void {
    r.width = r.height = c;
    const N = r.getContext("2d") as CanvasRenderingContext2D;
    const J = e.bound;
    N.fillStyle = "#070d1a";
    N.fillRect(0, 0, c, c);
    const Z = b(-J);
    const ot = w(-J);
    const j = 2 * J * f;
    const at = 4 * f;
    N.save();
    N.beginPath();
    N.moveTo(Z + at, ot);
    N.arcTo(Z + j, ot, Z + j, ot + j, at);
    N.arcTo(Z + j, ot + j, Z, ot + j, at);
    N.arcTo(Z, ot + j, Z, ot, at);
    N.arcTo(Z, ot, Z + j, ot, at);
    N.closePath();
    N.clip();
    const Rt = N.createRadialGradient(c / 2, c / 2, c * 0.05, c / 2, c / 2, c * 0.72);
    Rt.addColorStop(0, "#2c6a50");
    Rt.addColorStop(1, "#1b4238");
    N.fillStyle = Rt;
    N.fillRect(0, 0, c, c);
    N.lineCap = "round";
    N.lineJoin = "round";
    E(N, e.river);
    N.strokeStyle = "#236f95";
    N.lineWidth = e.riverWidth * f;
    N.stroke();
    E(N, e.river);
    N.strokeStyle = "rgba(110, 205, 235, 0.55)";
    N.lineWidth = e.riverWidth * f * 0.5;
    N.stroke();
    for (const V of [e.lanes.top, e.lanes.bot, e.lanes.mid]) {
      E(N, V);
      N.strokeStyle = "#8f7d55";
      N.lineWidth = e.laneWidth * f * 0.78;
      N.stroke();
      E(N, V);
      N.strokeStyle = "#b9a577";
      N.lineWidth = e.laneWidth * f * 0.5;
      N.stroke();
    }
    for (const V of e.bases) {
      const U = V.team === 0 ? "77, 163, 255" : "255, 93, 93";
      T(N, V.area);
      N.fillStyle = `rgba(${U}, 0.32)`;
      N.fill();
      N.strokeStyle = `rgba(${U}, 0.75)`;
      N.lineWidth = Math.max(1, 1.2 * d);
      N.stroke();
      N.beginPath();
      N.arc(b(V.fountain.x), w(V.fountain.y), V.fountainRadius * f, 0, Math.PI * 2);
      N.fillStyle = `rgba(${U}, 0.55)`;
      N.fill();
    }
    N.fillStyle = "rgba(132, 178, 74, 0.9)";
    for (const V of e.bushes) {
      T(N, V);
      N.fill();
    }
    for (const V of e.walls) {
      T(N, V);
      N.fillStyle = "#131d30";
      N.fill();
      N.strokeStyle = "#42557a";
      N.lineWidth = Math.max(1, 1.1 * d);
      N.stroke();
    }
    N.restore();
    const kt = N.createRadialGradient(c / 2, c / 2, c * 0.42, c / 2, c / 2, c * 0.74);
    kt.addColorStop(0, "rgba(4, 8, 22, 0)");
    kt.addColorStop(1, "rgba(4, 8, 22, 0.55)");
    N.fillStyle = kt;
    N.fillRect(0, 0, c, c);
  }

  function C(): void {
    const N = x > 0 ? x : i.clientWidth;
    if (N <= 0) return;
    const J = Math.min(2, window.devicePixelRatio || 1);
    const Z = Math.max(64, Math.round(N * J));
    h = false;
    if (Z !== c) {
      c = Z;
      i.width = i.height = Z;
      f = c / (2 * s);
      d = c / 172;
      p.clear();
      g.clear();
      A();
      m = -1;
    }
  }

  // R(): countdown text sprite cache.
  function R(N: string): HTMLCanvasElement | null {
    let J = g.get(N);
    if (J) return J;
    if (g.size > 6) g.clear();
    const Z = Math.round(8.5 * d);
    const ot = Math.ceil(2.4 * d) + 1;
    J = document.createElement("canvas");
    J.width = Math.ceil(Z * 0.62 * N.length) + ot * 2;
    J.height = Z + ot * 2;
    const j = J.getContext("2d");
    if (!j) return null;
    j.font = `700 ${Z}px "DIN Alternate", "Roboto Condensed", sans-serif`;
    j.textAlign = "center";
    j.textBaseline = "middle";
    j.lineWidth = Math.max(2, 2.4 * d);
    j.strokeStyle = "rgba(6, 10, 22, 0.9)";
    j.strokeText(N, J.width / 2, J.height / 2);
    j.fillStyle = "#f4ecff";
    j.fillText(N, J.width / 2, J.height / 2);
    g.set(N, J);
    return J;
  }

  // I(): hero marker sprite (circle ring; portrait slot).
  function I(N: MinimapUnitLike, J: boolean): HTMLCanvasElement | null {
    const Z = `${N.heroId}|${J ? "me" : N.team}`;
    let ot = p.get(Z);
    if (ot) return ot;
    const j = l(String(N.heroId));
    if (!j) return null;
    const at = (J ? 7.4 : 6.2) * d;
    const Rt = at + 1.4 * d;
    const kt = Math.ceil(Rt * 2) + 2;
    const V = kt / 2;
    ot = document.createElement("canvas");
    ot.width = ot.height = kt;
    const U = ot.getContext("2d");
    if (!U) return null;
    U.beginPath();
    U.arc(V, V, Rt, 0, Math.PI * 2);
    U.fillStyle = "rgba(6, 10, 22, 0.92)";
    U.fill();
    U.save();
    U.beginPath();
    U.arc(V, V, at, 0, Math.PI * 2);
    U.clip();
    U.drawImage(j, V - at, V - at, at * 2, at * 2);
    U.restore();
    U.beginPath();
    U.arc(V, V, at, 0, Math.PI * 2);
    U.strokeStyle = J ? Qe.me : W2[N.team === 1 ? 1 : 0];
    U.lineWidth = Math.max(1.2, 1.7 * d);
    U.stroke();
    p.set(Z, ot);
    return ot;
  }

  function P(N: CanvasRenderingContext2D, J: number, Z: number, ot: number): void {
    N.beginPath();
    N.moveTo(J, Z - ot);
    N.lineTo(J + ot, Z);
    N.lineTo(J, Z + ot);
    N.lineTo(J - ot, Z);
    N.closePath();
  }

  function F(N: CanvasRenderingContext2D, J: number, Z: number, ot: number): void {
    N.beginPath();
    N.moveTo(J, Z - ot * 1.1);
    N.lineTo(J + ot, Z + ot * 0.8);
    N.lineTo(J - ot, Z + ot * 0.8);
    N.closePath();
  }

  function L(
    N: CanvasRenderingContext2D,
    J: string,
    Z: number,
    ot: number,
    j: number,
  ): void {
    if (J === "dot") N.beginPath(), N.arc(Z, ot, j, 0, Math.PI * 2);
    else if (J === "triangle") F(N, Z, ot, j);
    else P(N, Z, ot, j);
  }

  // B(): camps with respawn arcs + epic countdowns.
  function B(N: CanvasRenderingContext2D): void {
    const J = n.state.camps;
    for (const Z of e.camps) {
      const ot = J[Z.id] && J[Z.id].campId === Z.id ? J[Z.id] : J.find((Y) => Y.campId === Z.id);
      const j = monsters[Z.monsterType].epic;
      const at = uG[Z.monsterType];
      const Rt = at === "dot";
      const kt = (j ? 5.2 : Rt ? 2.9 : 2.6) * d;
      const V = b(Z.pos.x);
      const U = w(Z.pos.y);
      const ht = Y4[Z.monsterType];
      if (!ot || ot.alive) {
        L(N, at, V, U, kt);
        N.fillStyle = ht;
        N.fill();
        N.lineWidth = Math.max(1, 1.2 * d);
        N.strokeStyle = "rgba(6, 10, 22, 0.9)";
        N.stroke();
        if (!Rt) {
          if (j) {
            L(N, at, V, U, kt + 2.4 * d);
            N.strokeStyle = ht;
            N.lineWidth = Math.max(1, d);
            N.stroke();
            if (Z.monsterType === "star_colossus") {
              L(N, at, V, U, kt + 4.6 * d);
              N.globalAlpha = 0.7;
              N.stroke();
              N.globalAlpha = 1;
            }
          }
        } else {
          N.beginPath();
          N.arc(V, U, kt + 2 * d, 0, Math.PI * 2);
          N.strokeStyle = ht;
          N.lineWidth = Math.max(1, d);
          N.stroke();
        }
        continue;
      }
      L(N, at, V, U, kt);
      N.fillStyle = "rgba(6, 10, 22, 0.6)";
      N.fill();
      N.strokeStyle = ht;
      N.globalAlpha = 0.55;
      N.lineWidth = Math.max(1, d);
      N.stroke();
      N.globalAlpha = 1;
      const lt = Math.max(Z.respawn, Z.firstSpawn, 1);
      const O = D2(1 - ot.respawnIn / lt, 0, 1);
      N.beginPath();
      N.arc(V, U, kt + (Rt ? 2 : 1.8) * d, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * O);
      N.strokeStyle = ht;
      N.lineWidth = Math.max(1, 1.3 * d);
      N.stroke();
      if (j) {
        const Y = Math.ceil(ot.respawnIn);
        const gt = Y >= 60 ? `${Math.floor(Y / 60)}:${String(Y % 60).padStart(2, "0")}` : String(Y);
        const ft = R(gt);
        ft && N.drawImage(ft, Math.round(V - ft.width / 2), Math.round(U + kt + 8 * d - ft.height / 2));
      }
    }
  }

  // G(): cores (diamonds) + towers (squares).
  function G(N: CanvasRenderingContext2D): void {
    for (const J of S) {
      const Z = b(J.pos.x);
      const ot = w(J.pos.y);
      const j = W2[J.team === 1 ? 1 : 0];
      if (J.kind === "core") {
        const at = 6.4 * d;
        P(N, Z, ot, at + 2 * d);
        N.fillStyle = "rgba(6, 10, 22, 0.85)";
        N.fill();
        P(N, Z, ot, at);
        N.fillStyle = j;
        N.fill();
        P(N, Z, ot, at * 0.45);
        N.fillStyle = "#ffffff";
        N.fill();
      } else {
        const at = 3.3 * d;
        N.fillStyle = "rgba(6, 10, 22, 0.9)";
        N.fillRect(Z - at - d, ot - at - d, (at + d) * 2, (at + d) * 2);
        N.fillStyle = j;
        N.fillRect(Z - at, ot - at, at * 2, at * 2);
        N.fillStyle = "rgba(255, 255, 255, 0.85)";
        N.fillRect(Z - at * 0.38, ot - at * 0.38, at * 0.76, at * 0.76);
      }
    }
  }

  // q(): hero marker (portrait slot falls back to palette circle + ring).
  function q(N: CanvasRenderingContext2D, J: MinimapUnitLike, Z: number): void {
    const ot = b(J.pos.x);
    const j = w(J.pos.y);
    const at = J.id === n.state.playerId;
    const Rt = (at ? 7.4 : 6.2) * d;
    const kt = at ? Qe.me : W2[J.team === 1 ? 1 : 0];
    if (at) {
      const U = 0.5 + 0.5 * Math.sin(Z * 4);
      N.beginPath();
      N.arc(ot, j, Rt + (3 + U * 2.5) * d, 0, Math.PI * 2);
      N.strokeStyle = `rgba(183, 243, 107, ${0.55 - U * 0.3})`;
      N.lineWidth = Math.max(1, 1.4 * d);
      N.stroke();
      const ht = Math.cos(J.facing ?? 0);
      const lt = Math.sin(J.facing ?? 0);
      const O = Rt + 5.5 * d;
      const Y = Rt + 1.2 * d;
      const gt = 3.2 * d;
      N.beginPath();
      N.moveTo(ot + ht * O, j + lt * O);
      N.lineTo(ot + ht * Y - lt * gt, j + lt * Y + ht * gt);
      N.lineTo(ot + ht * Y + lt * gt, j + lt * Y - ht * gt);
      N.closePath();
      N.fillStyle = Qe.me;
      N.fill();
    }
    const V = I(J, at);
    if (V) {
      N.drawImage(V, Math.round(ot - V.width / 2), Math.round(j - V.height / 2));
      return;
    }
    N.beginPath();
    N.arc(ot, j, Rt + 1.4 * d, 0, Math.PI * 2);
    N.fillStyle = "rgba(6, 10, 22, 0.92)";
    N.fill();
    N.beginPath();
    N.arc(ot, j, Rt, 0, Math.PI * 2);
    N.fillStyle = heroes[String(J.heroId) as keyof typeof heroes].palette.primary;
    N.fill();
    N.strokeStyle = kt;
    N.lineWidth = Math.max(1.2, 1.7 * d);
    N.stroke();
  }

  // et(): camera frustum quad from screen corners.
  function et(N: CanvasRenderingContext2D): void {
    const J = window.innerWidth;
    const Z = window.innerHeight;
    const ot = t.screenToGround(0, 0);
    const j = t.screenToGround(J, 0);
    const at = t.screenToGround(J, Z);
    const Rt = t.screenToGround(0, Z);
    if (!ot || !j || !at || !Rt) return;
    N.beginPath();
    N.moveTo(b(ot.x), w(ot.y));
    N.lineTo(b(j.x), w(j.y));
    N.lineTo(b(at.x), w(at.y));
    N.lineTo(b(Rt.x), w(Rt.y));
    N.closePath();
    N.fillStyle = "rgba(255, 255, 255, 0.07)";
    N.fill();
    N.strokeStyle = "rgba(255, 255, 255, 0.85)";
    N.lineWidth = Math.max(1, 1.1 * d);
    N.stroke();
  }

  // ct(): expanding pings (kill X / alert !).
  function ct(N: CanvasRenderingContext2D, J: number): void {
    for (let Z = y.length - 1; Z >= 0; Z--) {
      const ot = y[Z];
      const j = pG[ot.kind];
      const at = (J - ot.t0) / j;
      if (at >= 1) {
        y.splice(Z, 1);
        continue;
      }
      const Rt = b(ot.x);
      const kt = w(ot.y);
      const V = ot.kind === "kill" ? 2 : 3;
      for (let U = 0; U < V; U++) {
        const ht = at * V - U;
        if (ht <= 0 || ht >= 1) continue;
        N.beginPath();
        N.arc(Rt, kt, (3 + ht * (ot.kind === "kill" ? 13 : 18)) * d, 0, Math.PI * 2);
        N.strokeStyle = ot.color;
        N.globalAlpha = (1 - ht) * 0.95;
        N.lineWidth = Math.max(1.2, (2.4 - ht * 1.4) * d);
        N.stroke();
      }
      N.globalAlpha = Math.min(1, (1 - at) * 2.5);
      if (ot.kind === "kill") {
        const U = 3.6 * d;
        N.beginPath();
        N.moveTo(Rt - U, kt - U);
        N.lineTo(Rt + U, kt + U);
        N.moveTo(Rt + U, kt - U);
        N.lineTo(Rt - U, kt + U);
        N.lineWidth = Math.max(2.4, 3.4 * d);
        N.strokeStyle = "rgba(6, 10, 22, 0.9)";
        N.stroke();
        N.lineWidth = Math.max(1.4, 1.9 * d);
        N.strokeStyle = ot.color;
        N.stroke();
      } else if (ot.kind === "alert" && Math.floor((J - ot.t0) * 6) % 2 === 0) {
        N.fillStyle = "#fff1f1";
        N.fillRect(Rt - d, kt - 11 * d, 2 * d, 6 * d);
        N.fillRect(Rt - d, kt - 4 * d, 2 * d, 2 * d);
      }
      N.globalAlpha = 1;
    }
  }

  // rt(): peek ping line (dash-animated toward the peeked point).
  function rt(N: CanvasRenderingContext2D, J: number, Z: MinimapUnitLike | null): void {
    const ot = b(v.x);
    const j = w(v.y);
    if (Z) {
      const Rt = b(Z.pos.x);
      const kt = w(Z.pos.y);
      if (Math.hypot(ot - Rt, j - kt) > 12 * d) {
        N.save();
        N.setLineDash([4 * d, 3.5 * d]);
        N.lineDashOffset = -((J - v.t0) * 14 * d);
        N.beginPath();
        N.moveTo(Rt, kt);
        N.lineTo(ot, j);
        N.lineWidth = Math.max(2.6, 3.2 * d);
        N.strokeStyle = "rgba(6, 10, 22, 0.75)";
        N.stroke();
        N.lineWidth = Math.max(1.4, 1.7 * d);
        N.strokeStyle = `rgba(${j2}, 0.95)`;
        N.stroke();
        N.restore();
      }
    }
    const at = 1.2;
    for (let Rt = 0; Rt < 2; Rt++) {
      const kt = ((((J - v.t0) / at + Rt * 0.5) % 1) + 1) % 1;
      N.beginPath();
      N.arc(ot, j, (4 + kt * 11) * d, 0, Math.PI * 2);
      N.strokeStyle = `rgba(${j2}, ${(1 - kt) * 0.95})`;
      N.lineWidth = Math.max(1.4, (2.6 - kt * 1.4) * d);
      N.stroke();
    }
    N.beginPath();
    N.arc(ot, j, 5.6 * d, 0, Math.PI * 2);
    N.lineWidth = Math.max(2.4, 2.8 * d);
    N.strokeStyle = "rgba(6, 10, 22, 0.8)";
    N.stroke();
    N.lineWidth = Math.max(1.2, 1.5 * d);
    N.strokeStyle = `rgb(${j2})`;
    N.stroke();
  }

  // mt(): per-frame compose.
  // miniDebug (URL param, capture-rig bisect only): 1 static bg, 2 +camps,
  // 3 +structures, 4 +minion dots, 5 +heroes/frustum, 6 +pings (full).
  const miniDebug = Number(new URLSearchParams(location.search).get("miniDebug") ?? 6);
  function mt(N: number): void {
    if (!o || c === 0) return;
    const J = n.state;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.drawImage(r, 0, 0);
    if (miniDebug < 1) return;
    B(o);
    if (miniDebug < 2) return;
    M.length = 0;
    S.length = 0;
    const Z = n.team;
    const ot = Math.max(1.6, 2 * d);
    for (const at of J.units) {
      if (at.alive) {
        if (at.kind === "tower" || at.kind === "core") {
          S.push(at);
          continue;
        }
        if (at.kind === "monster") continue;
        if (at.team !== Z && !at.visible[Z]) continue;
        if (at.kind === "hero") M.push(at);
        else {
          o.fillStyle = at.team === 0 ? "#7fc0ff" : "#ff8a8a";
          o.fillRect(b(at.pos.x) - ot / 2, w(at.pos.y) - ot / 2, ot, ot);
        }
      }
    }
    G(o);
    if (miniDebug < 3) return;
    et(o);
    if (miniDebug < 4) return;
    let j: MinimapUnitLike | null = null;
    for (const at of M) if (at.team !== Z) q(o, at, N);
    for (const at of M)
      if (at.team === Z) {
        if (at.id === J.playerId) j = at;
        else q(o, at, N);
      }
    if (miniDebug < 5) return;
    if (v.on) rt(o, N, j);
    if (miniDebug < 6) return;
    if (j) q(o, j, N);
    ct(o, N);
  }

  function nt(N: { x: number; y: number }, J: string, Z: string): void {
    if (y.length > 12) y.shift();
    y.push({ x: N.x, y: N.y, t0: n.now, kind: J, color: Z });
  }

  let H: number | null = null;
  const st = (N: { clientX: number; clientY: number }): { x: number; y: number } => {
    const J = i.getBoundingClientRect();
    const Z = e.bound;
    return {
      x: D2(((N.clientX - J.left) / Math.max(1, J.width)) * 2 * s - s, -Z, Z),
      y: D2(((N.clientY - J.top) / Math.max(1, J.height)) * 2 * s - s, -Z, Z),
    };
  };
  const tt = (): void => {
    if (H !== null) {
      H = null;
      a.classList.remove("is-peek");
      t.setCameraPeek(null);
    }
  };
  const it = (N: PointerEvent): void => {
    N.preventDefault();
    if (N.pointerType === "mouse" && N.button === 2) {
      if (!n.inputBlocked()) t.command({ type: "moveTo", pos: st(N) });
      return;
    }
    if (!(N.pointerType === "mouse" && N.button !== 0) && H === null) {
      H = N.pointerId;
      try {
        a.setPointerCapture(N.pointerId);
      } catch {}
      a.classList.add("is-peek");
      t.setCameraPeek(st(N));
    }
  };
  const D = (N: PointerEvent): void => {
    if (N.pointerId === H) t.setCameraPeek(st(N));
  };
  const Q = (N: PointerEvent): void => {
    if (N.pointerId === H) tt();
  };
  a.addEventListener("pointerdown", it);
  a.addEventListener("pointermove", D);
  a.addEventListener("pointerup", Q);
  a.addEventListener("pointercancel", Q);
  a.addEventListener("lostpointercapture", (N) => {
    if (N.target === a) Q(N as PointerEvent);
  });
  const $ = (): void => {
    h = true;
  };
  window.addEventListener("resize", $);
  const ut =
    typeof ResizeObserver === "function"
      ? new ResizeObserver((N) => {
          const J = N.length > 0 ? N[N.length - 1].contentRect.width : 0;
          if (J > 0 && J !== x) {
            x = J;
            h = true;
          }
        })
      : null;
  ut?.observe(i);
  return {
    el: a,
    // Coach guide ping (original 67248): null clears; a new target restarts
    // the ring animation (t0) and forces an immediate compose so the ping
    // does not wait for the next 1/12 s cadence.
    setGuide(N: { x: number; y: number } | null): void {
      if (N === null) {
        if (v.on) m = -1;
        v.on = false;
        return;
      }
      const J = !v.on;
      if (J) v.t0 = n.now;
      v.on = true;
      v.x = N.x;
      v.y = N.y;
      if (J && c > 0) {
        m = n.now;
        mt(n.now);
      }
    },
    update(N: number): void {
      const J = N;
      if (h || (!ut && J - u > 1)) {
        u = J;
        C();
      }
      const Z = y.length > 0 || H !== null || v.on ? 1 / 30 : 1 / 12;
      if (J - m >= Z) {
        m = J;
        mt(J);
      }
    },
    handleEvent(N: { type: string } & Record<string, unknown>, J: MinimapHost): void {
      switch (N.type) {
        case "heroKill": {
          const Z = J.state.units.find((u2) => u2.id === N.victimId);
          if (Z) nt(Z.pos, "kill", Z.team === J.team ? Qe.red : Qe.gold200);
          break;
        }
        case "damage": {
          if (!k.has(Number(N.targetId))) break;
          const Z = _.get(Number(N.targetId)) ?? -99;
          if (J.now - Z < 5) break;
          const ot = J.state.units.find((u3) => u3.id === N.sourceId);
          if (!ot || ot.kind !== "hero") break;
          _.set(Number(N.targetId), J.now);
          nt(N.pos as { x: number; y: number }, "alert", Qe.red);
          break;
        }
        case "towerDestroyed":
          k.delete(Number(N.unitId));
          nt(N.pos as { x: number; y: number }, "tower", N.team === J.team ? Qe.red : Qe.gold200);
          break;
        case "monsterSpawn":
          if (monsters[String(N.monsterType)].epic)
            nt(N.pos as { x: number; y: number }, "epic", Y4[String(N.monsterType)]);
          break;
        case "epicSlain":
          nt(N.pos as { x: number; y: number }, "epic", N.team === J.team ? Qe.gold200 : Qe.red);
          break;
      }
    },
    dispose(): void {
      tt();
      ut?.disconnect();
      window.removeEventListener("resize", $);
      p.clear();
      g.clear();
    },
  };
}
