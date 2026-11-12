/**
 * card-harness.ts — dev page that puts the hand in front of the camera.
 *
 * `Hand.setHand` still has no call site in main.ts (that wiring belongs to the
 * main agent — see the hand-off list in card.ts), so a `ui-card` capture shows
 * an empty hand and no card-face change can be verified. This page boots the
 * REAL game — same Stage, same post chain, same battlefield, same HUD — and
 * installs a deterministic six-card hand after the scene is set up, so
 * tools/capture.mjs can screenshot the real frame with cards in it:
 *
 *   node tools/capture.mjs --url "http://127.0.0.1:5174/src/ui/card-harness.html?hand=hover" \
 *     --scene battle,ui-card --out /tmp/spire/after --w 1600 --h 900
 *
 * `?hand=` off (default) | rest | hover | drag | sheet.
 *
 * It is a dev harness: nothing in the game imports it, and deleting it changes
 * no behaviour.
 */
import '../main';
import { BAR, C, L } from '../design/tokens';
import { startingDeck } from '../game/cards';
import { cachedTexture } from '../render/sprites';
import { currentHand, ensureHand, paintCard } from './card';
import type { CardInstance } from '../game/types';

interface Harness {
  ready: boolean;
  scenes: string[];
  capture: (name: string) => Promise<void>;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Six cards in the StS starter shape, one of them deliberately unaffordable at
    three energy so the scrim is on screen in every capture. */
function buildHand(): CardInstance[] {
  const deck = startingDeck() as CardInstance[];
  const hand = [deck[0]!, deck[4]!, deck[8]!, deck[1]!, deck[5]!, deck[9]!];
  hand[1]!.cost = 4;
  return hand;
}

function canvas(): HTMLElement {
  return document.getElementById('stage')!;
}

/** Drive the app's own pointer handler, so hover is reached the way a player
    reaches it rather than by writing `hovered` behind main.ts's back. */
function pointerTo(x: number, y: number): void {
  const el = canvas();
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent('pointermove', {
    clientX: r.width / 2 + x,
    clientY: r.height / 2 - y,
    bubbles: true,
  }));
}

async function face(mode: string): Promise<void> {
  const h = currentHand();
  if (!h) return;
  const v = h.views[2]!;
  if (mode === 'hover') {
    pointerTo(v.mesh.position.x, v.mesh.position.y);
  }
  if (mode === 'drag') {
    pointerTo(v.mesh.position.x, v.mesh.position.y);
    h.beginDrag(v.mesh.position.x, v.mesh.position.y);
    h.setLegalTarget(v, true);
    pointerTo(0, 90);
  }
  await sleep(700);
  if (new URLSearchParams(location.search).has('overlay')) overlay(mode);
}

/**
 * Print what the hand actually computed into the frame, so a capture carries
 * its own geometry instead of a claim about it (band height, fan step, visible
 * fraction, rotation, per-card state).
 */
function overlay(mode: string): void {
  const h = currentHand();
  if (!h) return;
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:10px;top:10px;margin:0;z-index:98;color:#eae2d0;'
    + 'background:rgba(26,26,36,.82);border:1px solid #2a3542;padding:8px 10px;'
    + 'font:12px/1.45 "Source Code Pro",monospace';
  const band = h.cardHeightPx;
  const rows = h.views.map((v) => `  ${v.card.spec.name.padEnd(8)} restX=${Math.round(v.restX).toString().padStart(4)}`
    + ` restY=${Math.round(v.restY).toString().padStart(4)}`
    + ` rot=${(v.restRot * 180 / Math.PI).toFixed(2).padStart(6)}deg`
    + ` scale=${v.scale.toFixed(3)} lift=${Math.round(v.lift).toString().padStart(3)}`
    + ` veil=${v.veil ? 'Y' : 'n'} legal=${v.legalTarget ? 'Y' : 'n'} hovered=${v.hovered ? 'Y' : 'n'}`);
  el.textContent = [
    `mode=${mode} frame=${innerWidth}x${innerHeight} cards=${h.views.length}`,
    `cardBodyH=${band.toFixed(1)}px = ${(band / innerHeight * 100).toFixed(1)}% of frame height`,
    `fanStep=${h.views.length > 1 ? (h.views[1]!.restX - h.views[0]!.restX).toFixed(1) : '0'}px`
      + `  bodyW=${(L.cardW * band / L.cardH).toFixed(1)}px`,
    ...rows,
  ].join('\n');
  document.body.appendChild(el);
}

/** Every card face at once, head-on, for reading the design rather than the
    hand: chamfer, neon contour, gem, type plaque, keyword colours. */
async function drawSheet(): Promise<void> {
  for (let i = 0; i < 60 && !cachedTexture('card-strike'); i++) await sleep(100);
  const deck = startingDeck() as CardInstance[];
  const cv = document.createElement('canvas');
  cv.width = 1600;
  cv.height = 900;
  cv.style.cssText = 'position:fixed;left:0;top:0;width:1600px;height:900px;z-index:99';
  document.body.appendChild(cv);
  const g = cv.getContext('2d')!;
  g.fillStyle = C.void;
  g.fillRect(0, 0, 1600, 900);
  const cols = 6;
  const cellW = 1600 / cols;
  const cellH = 450;
  const painted = deck.map((c) => paintCard(c));
  painted.forEach((face, i) => {
    const scale = Math.min((cellW - 12) / face.width, (cellH - 60) / face.height);
    const w = face.width * scale;
    const h = face.height * scale;
    const x = (i % cols) * cellW + (cellW - w) / 2;
    const y = Math.floor(i / cols) * cellH + 30;
    g.drawImage(face, x, y, w, h);
    g.fillStyle = BAR.textBody;
    g.font = '600 12px "Source Code Pro", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    const c = deck[i]!;
    g.fillText(`${c.spec.id}  ${c.spec.type}/${c.spec.rarity}  cost ${c.cost}`, x + w / 2, y - 6);
  });
}

/**
 * Live geometry dump for the tooling.
 *
 * A screenshot proves the hand exists; it cannot prove the fan is round, that
 * the overlap is the measured 0.23, or that the hovered card really did lift.
 * This returns the numbers the frame was drawn from, so a capture carries its
 * own evidence instead of a claim about it.
 */
(window as unknown as { __tdProbe?: () => unknown }).__tdProbe = (): unknown => {
  const h = currentHand();
  if (!h) return { error: 'no hand' };
  return {
    frame: { w: innerWidth, h: innerHeight },
    cards: h.views.length,
    cardBodyH: +h.cardHeightPx.toFixed(2),
    cardBodyPctOfH: +((h.cardHeightPx / innerHeight) * 100).toFixed(2),
    fanStep: h.views.length > 1 ? +(h.views[1]!.restX - h.views[0]!.restX).toFixed(2) : 0,
    fanWidth: h.views.length > 1
      ? +(h.views[h.views.length - 1]!.restX - h.views[0]!.restX).toFixed(2) : 0,
    bodyW: +((300 * h.cardHeightPx) / 422).toFixed(2),
    rows: h.views.map((v) => ({
      id: v.card.spec.id,
      name: v.card.spec.name,
      cost: v.card.cost,
      slot: v.slot,
      restX: +v.restX.toFixed(1),
      restY: +v.restY.toFixed(1),
      restRotDeg: +((v.restRot * 180) / Math.PI).toFixed(2),
      px: +v.mesh.position.x.toFixed(1),
      py: +v.mesh.position.y.toFixed(1),
      scale: +v.scale.toFixed(3),
      lift: +v.lift.toFixed(1),
      hoverT: +v.hoverT.toFixed(3),
      veil: v.veil,
      legal: v.legalTarget,
      hovered: v.hovered,
      dragging: v.dragging,
      playT: +v.playT.toFixed(3),
      order: v.mesh.renderOrder,
      opacity: +((v.mesh.material as { opacity: number }).opacity).toFixed(3),
    })),
  };
};


const td = (window as unknown as { __td?: Harness }).__td;
if (td) {
  const mode = new URLSearchParams(location.search).get('hand') ?? 'off';
  const real = td.capture.bind(td);
  td.capture = async (name: string): Promise<void> => {
    if (name === 'ui-card' && mode === 'sheet') {
      await drawSheet();
      await sleep(200);
      return;
    }
    await real(name);
    if (name !== 'ui-card') return;
    if (mode !== 'off') {
      const hand = buildHand();
      ensureHand(hand, 3, () => true, performance.now() / 1000);
      await sleep(1500);
      await face(mode);
    } else {
      // Same dwell as the hand modes. Page.captureScreenshot can come back
      // holding the page background instead of the freshly drawn canvas, and
      // the shorter the gap before it runs, the likelier that is — an unpaired
      // dwell would make the "before" frame blank and every comparison a lie.
      await sleep(2200);
    }
  };
}