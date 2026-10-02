/**
 * INPUT FEEL scenario — the pointer path, driven with real synthetic mouse and
 * keyboard input only. No ZOO shortcut does the acting; ZOO is only read (for
 * state) and used to set the level up (pause the wave director, give sun, drop
 * a sun to click).
 *
 *   node tools\harness.mjs run tools\scenarios\input-feel.mjs --w 1280 --h 720
 *
 * Asserted:
 *   A  hovering a cell shows the highlight (and the lane band) on THAT cell
 *   B  selecting a seed shows a translucent ghost of that plant in the cell
 *   C  click packet -> click cell plants it, and charges the sun
 *   D  right click cancels, plants nothing, charges nothing
 *   E  an occupied cell refuses: no plant, no sun spent, a reason is emitted
 *   F  an unaffordable placement refuses
 *   G  clicking a sun collects it and plants nothing
 *   H  "1" selects the first DOM seed packet, Escape clears it
 *   I  arrows + Enter place at the keyboard cursor
 *   J  drag from a packet across the lawn plants on release
 *   K  the number-key bindings follow the HUD's real .seed-packet[data-id] list
 *   L  input.hovered agrees with Grid.worldToCell
 *   M  no page errors anywhere in the run
 */
/**
 * Does this fill actually read RED?
 *
 * Deliberately not an exact-hex match. The illegal-placement fill was changed
 * from #ff3a2f at 0.5 opacity to a brighter red at 0.82, because a 50%-opacity
 * red composites over green grass to about #A46C34 — which reads as MUD, the
 * one thing the player must never misread. The requirement is that the mark
 * reads red, not which red it is, so assert the hue rather than a literal.
 */
function readsRed(hex) {
  if (typeof hex !== "string" || !hex.startsWith("#") || hex.length < 7) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return r > 150 && r > g * 1.6 && r > b * 1.6;
}

export default async function inputFeel(ctx) {
  let lastError = null;

  for (let attempt = 1; attempt <= 8; attempt++) {
    results.length = 0;
    try {
      await runAll(ctx);
      break;
    } catch (err) {
      // Other agents are editing this repo; Vite reloads the page mid-run.
      lastError = err;
      console.log(`  .. attempt ${attempt} interrupted (${err.message}) — reloading and retrying`);
      await new Promise((r) => setTimeout(r, 900));
    }
  }

  if (!results.length) throw lastError ?? new Error("input-feel never ran");

  console.log("\n=== INPUT FEEL ===");
  console.log("ASSERTION".padEnd(11) + "| RESULT | DETAIL");
  console.log("-".repeat(96));
  for (const r of results) {
    console.log(`${r.id.padEnd(11)}| ${r.pass ? "PASS" : "FAIL"}   | ${r.detail}`);
  }
  const failed = results.filter((r) => !r.pass);
  console.log("-".repeat(96));
  console.log(`${results.length - failed.length}/${results.length} assertions PASS`);
  if (failed.length) console.log(`FAILED: ${failed.map((r) => r.id).join(", ")}`);
  return { results };
}

const results = [];
function record(id, pass, detail) {
  results.push({ id, pass: !!pass, detail: detail ?? "" });
  console.log(`  ${pass ? "PASS" : "FAIL"}  ${id.padEnd(11)} ${detail ?? ""}`);
  return !!pass;
}

/* ------------------------------------------------------------------ */
/* page helpers                                                        */
/* ------------------------------------------------------------------ */

const ready = (page) => page.waitForFunction("!!(window.ZOO && window.ZOO.state)", { timeoutMs: 30000 });

/** A quiet level: no waves, plenty of sun, a MESSAGE tap, a clean slate. */
async function boot(page) {
  await ready(page);
  await page.evaluate(`
    const Z = window.ZOO, g = Z.game;
    Z.restart();
    Z.pause();
    g.director.enabled = false;
    g.addSun(10000);
    window.__msg = [];
    if (window.__msgOff) { try { window.__msgOff(); } catch (e) {} }
    window.__msgOff = g.bus.on('ui:message', (p) => window.__msg.push(p && p.text));
    if (g.input) { g.input.clearSelection(); g.input.clearDrag(); }
    return true;
  `);
  await closeScreen(page);
  await settle(page);
}

/** Is a full-screen HUD panel (title / chooser / pause) covering the lawn? */
const screenOpen = (page) =>
  page.evaluate(`
    const el = document.getElementById('screenLayer');
    return !!(el && el.classList.contains('visible'));
  `);

/**
 * Dismiss a full-screen HUD panel. Escape legitimately opens the pause menu in
 * this build, and that panel covers the whole viewport with pointer-events:auto
 * — so any test that presses Escape has to close it again before it can aim.
 */
async function closeScreen(page) {
  const was = await screenOpen(page);
  if (!was) return false;
  await page.evaluate(`
    const el = document.getElementById('screenLayer');
    const b = el.querySelector('#resumeBtn') || el.querySelector('#titleStart') || el.querySelector('button');
    if (b) b.click(); else { el.classList.remove('visible'); el.innerHTML = ''; }
    return true;
  `);
  await settle(page, 2);
  return true;
}

/** Let a few real animation frames go by so input.update() has caught up. */
async function settle(page, frames = 3) {
  await page.evaluate(
    `return new Promise(r => { let n = ${frames};
       const step = () => (--n <= 0 ? setTimeout(r, 40) : requestAnimationFrame(step));
       requestAnimationFrame(step); });`,
  );
}

/** Advance real game time (cooldowns, sun cadence) without moving the mouse. */
const advance = (page, s) =>
  page.evaluate(`
    window.ZOO.pause();
    window.ZOO.advance(${s});
    window.ZOO.collectAllSun();
    return true;
  `);

/**
 * Everything the assertions read, in one serialisable object. `c`/`r` are the
 * cell the test is asking about, so the page can answer "what is over there".
 */
const snap = (page, c = null, r = null) =>
  page.evaluate(`
    const Z = window.ZOO, g = Z.game, I = g.input, L = g.lawn, grid = g.grid;
    const hex = (m) => '#' + m.color.getHexString();
    const c = ${JSON.stringify(c)}, r = ${JSON.stringify(r)};
    const there = (c === null) ? null : g.plants.plantAt(c, r);
    const gc = grid.worldToCell(I.pointerWorld.x, I.pointerWorld.z);
    return {
      phase: g.phase,
      sun: g.sun,
      selected: I.selected,
      shovelActive: I.shovelActive,
      hovered: I.hovered ? { col: I.hovered.col, row: I.hovered.row } : null,
      hoverOk: I.hoverOk,
      plants: [...g.plants.plants.values()].map(p => p.type + '@' + p.col + ',' + p.row),
      plantThere: there ? there.type : null,
      centre: c === null ? null : { x: +grid.cellCenterX(c).toFixed(3), z: +grid.cellCenterZ(r).toFixed(3) },
      hoverMatchesGrid: (!gc && !I.hovered) ? true : (!!gc && !!I.hovered && gc.col === I.hovered.col && gc.row === I.hovered.row),
      highlight: {
        visible: L.highlight.visible,
        x: +L.highlight.position.x.toFixed(3),
        z: +L.highlight.position.z.toFixed(3),
        fill: hex(L.highlight.material),
        border: hex(L.highlightBorder.material),
      },
      band: { visible: L.rowHighlight.visible, z: +L.rowHighlight.position.z.toFixed(3), color: hex(L.rowHighlight.material) },
      ghost: {
        visible: I.ghostRoot.visible,
        id: I.ghostId,
        ok: I.ghostOk,
        x: +I.ghostRoot.position.x.toFixed(3),
        z: +I.ghostRoot.position.z.toFixed(3),
        scale: +I.ghostRoot.scale.x.toFixed(3),
        attached: I.ghostRoot.children.length,
        meshes: (() => { let n = 0; if (I.ghostView) I.ghostView.traverse(o => { if (o.isMesh) n++; }); return n; })(),
        alphas: I._ghostMats.map(m => +m.opacity.toFixed(2)),
        tint: I._ghostMats.length ? I._ghostMats[0].color.getHexString() : null,
      },
      packets: [...document.querySelectorAll('.seed-packet[data-id]')].map(e => e.dataset.id),
      slots: I.seedSlots ? I.seedSlots().slice() : null,
      keyCursor: { col: I.keyCursor.col, row: I.keyCursor.row },
      drag: { active: I.drag.active, seedId: I.drag.seedId, handoff: I.drag.handoff, fromPacket: I.drag.fromPacket },
      ptr: { x: I.pointerClientX, y: I.pointerClientY },
      under: (() => {
        const e = document.elementFromPoint(I.pointerClientX, I.pointerClientY);
        return e ? (e.id || e.className || e.tagName) : null;
      })(),
      msgs: window.__msg.slice(-3),
    };
  `);

const cellPt = async (page, c, r) => page.evaluate(`return window.ZOO.cellToScreen(${c}, ${r});`);

const packetPt = (page, id) =>
  page.evaluate(`
    const el = document.querySelector('.seed-packet[data-id="${id}"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  `);

/** Hover a cell: move, then wait for input.update() to catch up. */
async function hover(page, c, r) {
  const p = await cellPt(page, c, r);
  await page.mouseMove(p.x, p.y);
  await settle(page);
  return p;
}

/** A real press-release click. */
async function clickAt(page, x, y, button = "left") {
  await page.mouseMove(x, y);
  await page.mouseDown(x, y, button);
  await page.mouseUp(x, y, button);
  await settle(page);
}

async function clickCell(page, c, r, button = "left") {
  const p = await cellPt(page, c, r);
  await clickAt(page, p.x, p.y, button);
}

async function clickPacket(page, id) {
  const p = await packetPt(page, id);
  if (!p) throw new Error(`no seed packet for ${id}`);
  await clickAt(page, p.x, p.y);
  return p;
}

/** Keys carry a virtual key code so Chrome produces a real keydown. */
const KEYS = {
  Escape: { code: "Escape", keyCode: 27 },
  Enter: { code: "Enter", keyCode: 13 },
  ArrowLeft: { code: "ArrowLeft", keyCode: 37 },
  ArrowUp: { code: "ArrowUp", keyCode: 38 },
  ArrowRight: { code: "ArrowRight", keyCode: 39 },
  ArrowDown: { code: "ArrowDown", keyCode: 40 },
};
async function key(page, k) {
  const digit = /^[0-9]$/.test(k);
  const spec = KEYS[k] ?? { code: digit ? `Digit${k}` : k, keyCode: digit ? 48 + Number(k) : 0 };
  await page.key(k, spec);
  await settle(page, 2);
}

/** Screenshot, waiting for real frames first so the capture is not stale. */
async function shot(ctx, page, name) {
  await settle(page, 3);
  await new Promise((r) => setTimeout(r, 150));
  return ctx.shot(name);
}

/* ================================================================== */
/* the run                                                             */
/* ================================================================== */

async function runAll(ctx) {
  const { page } = ctx;
  await boot(page);
  // Other agents' files reload the page mid-run; anything already in the error
  // log is theirs, not this run's.
  const errorsAtStart = ctx.errors().length;
  await advance(page, 0.2);

  /* ---- A: hover drives the highlight + the lane band -------------- */
  {
    // Arm a packet first. The cell mark is gated on actually holding something,
    // because PvZ shows no placement mark when your hands are empty — and a
    // stuck mark reads as a pending placement that does not exist.
    await clickPacket(page, "sunflower");
    const c = 3, r = 2;
    await hover(page, c, r);
    const s = await snap(page, c, r);
    const on =
      s.highlight.visible &&
      Math.abs(s.highlight.x - s.centre.x) < 0.02 &&
      Math.abs(s.highlight.z - s.centre.z) < 0.02 &&
      s.hovered?.col === c &&
      s.hovered?.row === r;
    record(
      "A-hover",
      on,
      `highlight at (${s.highlight.x},${s.highlight.z}) for cell ${c},${r} (centre ${s.centre.x},${s.centre.z})`,
    );
    record(
      "A-band",
      s.band.visible && Math.abs(s.band.z - s.centre.z) < 0.02,
      `lane-wide band on row ${r} (z=${s.band.z}, colour ${s.band.color})`,
    );
    record("A-grid", s.hoverMatchesGrid, "input.hovered agrees with Grid.worldToCell(pointerWorld)");
  }

  /* ---- B: selecting a seed raises a ghost preview ----------------- */
  {
    await hover(page, 1, 1);
    const s = await snap(page, 1, 1);
    const ghost =
      s.selected === "sunflower" &&
      s.ghost.visible &&
      s.ghost.id === "sunflower" &&
      s.ghost.attached === 1 &&
      s.ghost.meshes > 0 &&
      Math.abs(s.ghost.x - s.centre.x) < 0.02 &&
      Math.abs(s.ghost.z - s.centre.z) < 0.02;
    record(
      "B-ghost",
      ghost,
      `ghost ${s.ghost.id} stands at (${s.ghost.x},${s.ghost.z}) over cell 1,1 — ${s.ghost.meshes} meshes, outer scale ${s.ghost.scale}`,
    );
    const translucent = s.ghost.alphas.length > 0 && s.ghost.alphas.every((a) => a > 0 && a < 1);
    record("B-alpha", translucent && s.ghost.alphas.every((a) => a < 0.8), `a legal preview is a soft translucent wash (opacities ${s.ghost.alphas.join(", ")})`);
    record("B-ok", s.ghost.ok === true && s.hoverOk === true, "a legal cell: neither the ghost nor the mark is red");
  }

  /* ---- C: click packet, click cell -> planted --------------------- */
  {
    const before = await snap(page);
    await clickCell(page, 1, 1);
    const s = await snap(page, 1, 1);
    record("C-plant", s.plantThere === "sunflower", "sunflower@1,1 — click-to-arm, click-to-place");
    record("C-cost", before.sun - s.sun === 50, `charged ${before.sun - s.sun} sun (PvZ: 50)`);
    // PvZ puts the packet BACK in the seed bank the moment the plant lands.
    // This used to assert the opposite ("the packet stays in hand, like PvZ"),
    // which was the belief that produced report #2: with the seed still armed,
    // every later click on the lawn planted something the player never chose,
    // and a click aimed at a sun became an unwanted plant.
    record("C-consume", s.selected === null, `the packet goes back in the bank after planting (selected=${s.selected})`);
  }

  /* ---- E: an occupied cell refuses (before D clears the selection) */
  await clickPacket(page, "wallnut");
  {
    await hover(page, 1, 1);
    const s = await snap(page, 1, 1);
    record("E-red", readsRed(s.highlight.fill), `occupied cell turns the mark RED (fill ${s.highlight.fill})`);
    record("E-border", s.highlight.border === "#ffd0c4", `border follows (${s.highlight.border})`);
    record("E-band-red", s.band.color === "#ff8a7a", `the lane band goes red too (${s.band.color})`);
    record("E-ghost-red", s.ghost.ok === false && s.ghost.tint === "ff3b22", `the ghost is tinted ${s.ghost.tint} and held near-opaque (${s.ghost.alphas[0]}) while illegal`);
    const before = await snap(page);
    await clickCell(page, 1, 1);
    const after = await snap(page, 1, 1);
    record("E-no-plant", after.plants.length === before.plants.length && after.plantThere === "sunflower", "clicking the occupied cell planted nothing");
    record("E-no-spend", after.sun === before.sun, `the refused placement spent no sun (${before.sun} -> ${after.sun})`);
    record("E-reason", after.msgs.includes("cell occupied"), `EV.MESSAGE carried a reason: ${JSON.stringify(after.msgs)}`);
  }

  /* ---- D: right click cancels ------------------------------------- */
  {
    const before = await snap(page);
    await clickCell(page, 5, 3, "right");
    const s = await snap(page);
    record(
      "D-cancel",
      s.selected === null && s.shovelActive === false && s.ghost.visible === false && s.ghost.id === null,
      `right click: selected=${s.selected} shovel=${s.shovelActive} ghost visible=${s.ghost.visible}`,
    );
    record("D-no-plant", s.plants.length === before.plants.length, "right click planted nothing");
    record("D-no-spend", s.sun === before.sun, `right click spent no sun (${before.sun} -> ${s.sun})`);
  }

  /* ---- F: an unaffordable placement refuses ----------------------- */
  {
    // Select while it is still affordable, THEN drain the purse: the HUD
    // (src/ui/hud.js) refuses to arm a packet you cannot pay for, so the
    // refusal being tested here is input.js's, on the placement.
    await clickPacket(page, "potatomine");
    const armed = await snap(page);
    record("F-arm", armed.selected === "potatomine", "the packet arms while the sun still covers it");
    await page.evaluate(`const g = window.ZOO.game; g.spendSun(g.sun); return true;`);
    await hover(page, 0, 0);
    const before = await snap(page, 0, 0);
    await page.evaluate(`window.__msg.length = 0; return true;`);
    await clickCell(page, 0, 0);
    const s = await snap(page, 0, 0);
    record("F-poor", s.sun === 0 && s.plantThere === null, `on 0 sun a 25-sun plant placed nothing (sun=${s.sun})`);
    record("F-reason", s.msgs.includes("not enough sun"), `EV.MESSAGE carried a reason from the placement: ${JSON.stringify(s.msgs)}`);
    record("F-red", readsRed(before.highlight.fill), `the mark is already red before the click (${before.highlight.fill})`);
    await page.evaluate(`window.ZOO.game.addSun(10000); return true;`);
  }

  /* ---- G: a sun click collects and never also plants -------------- */
  {
    await clickPacket(page, "peashooter");
    await page.evaluate(`
      const g = window.ZOO.game, grid = g.grid;
      g.sunField.spawnAt(grid.cellCenterX(6), grid.cellCenterZ(2), { fromSky: false });
      return true;
    `);
    const before = await snap(page);
    await clickCell(page, 6, 2);
    const s = await snap(page, 6, 2);
    record("G-sun", s.sun - before.sun === 25, `clicking the sun paid ${s.sun - before.sun} sun`);
    record("G-no-plant", s.plantThere === null, "the same click planted nothing underneath the sun");
    record("G-keep", s.selected === "peashooter", "the seed survived the sun click (sun wins, the packet does not)");
  }

  /* ---- H: number keys follow the DOM seed bank -------------------- */
  {
    await key(page, "Escape");
    await closeScreen(page); // Escape also opens the pause menu in this build
    const cleared = await snap(page);
    record("H-esc", cleared.selected === null && cleared.ghost.visible === false, "Escape cleared the selection and the preview");

    await key(page, "1");
    const s = await snap(page);
    record("H-one", s.selected === s.packets[0], `"1" selected ${s.selected}; the first DOM packet is ${s.packets[0]}`);

    await key(page, "Escape");
    await closeScreen(page);
    const s2 = await snap(page);
    record("H-esc2", s2.selected === null && s2.ghost.id === null, "Escape cleared it again, preview torn down");
    record("H-screen", !(await screenOpen(page)), "no HUD panel is covering the lawn any more");
  }

  /* ---- K: the bindings are read from the DOM, not hardcoded ------- */
  {
    const s = await snap(page);
    record(
      "K-slots",
      Array.isArray(s.slots) && s.slots.join(",") === s.packets.join(","),
      `seedSlots() = [${s.slots}] matches .seed-packet[data-id] = [${s.packets}]`,
    );
    record("K-count", s.packets.length >= 8, `${s.packets.length} packets bound to 1-${s.packets.length}`);
  }

  /* ---- I: arrows + Enter place at the keyboard cursor ------------- */
  {
    await key(page, "3");
    const picked = await snap(page);
    await key(page, "ArrowRight");
    await key(page, "ArrowRight");
    await key(page, "ArrowDown");
    const aimed = await snap(page);
    const kc = aimed.keyCursor;
    record(
      "I-cursor",
      aimed.hovered?.col === kc.col && aimed.hovered?.row === kc.row,
      `"3" selected ${picked.selected}; the arrows moved the cursor to ${kc.col},${kc.row} and the hover followed`,
    );
    await key(page, "Enter");
    const s = await snap(page, kc.col, kc.row);
    record("I-enter", s.plantThere === picked.selected, `Enter planted ${s.plantThere}@${kc.col},${kc.row}`);
  }

  /* ---- J: drag planting ------------------------------------------ */
  {
    record("J-screen", !(await screenOpen(page)), "nothing is covering the seed bank before the drag");
    const src = await packetPt(page, "peashooter");
    const dst = await cellPt(page, 7, 3);
    await page.mouseMove(src.x, src.y);
    await page.mouseDown(src.x, src.y);
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      await page.s("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: src.x + (dst.x - src.x) * t,
        y: src.y + (dst.y - src.y) * t,
        button: "left",
        buttons: 1,
      });
      await new Promise((r) => setTimeout(r, 35));
    }
    await settle(page);
    const mid = await snap(page, 7, 3);
    record("J-preview", mid.ghost.visible && mid.selected === "peashooter", `dragging across the lawn shows the held preview (ghost=${mid.ghost.visible}, selected=${mid.selected})`);
    await page.mouseUp(dst.x, dst.y);
    await settle(page);
    const s = await snap(page, 7, 3);
    record("J-plant", s.plantThere === "peashooter", `released over 7,3 -> peashooter@7,3  (lawn now: ${s.plants.join(" ")})`);
    record("J-consumed", s.selected === null, "the dragged packet is consumed — the selection ends with the drag");
  }

  /* ---- screenshots: ghost preview, then an illegal red mark ------- */
  await closeScreen(page);
  await advance(page, 9); // let the peashooter recharge so slot 2 is legal again
  await key(page, "2");
  await hover(page, 4, 2);
  await shot(ctx, page, "input-ghost-preview.png");

  // Illegal on an EMPTY cell (a drained purse), so the red ghost is not hidden
  // behind a plant that is already standing there.
  await key(page, "4"); // snow pea
  await page.evaluate(`const g = window.ZOO.game; g.spendSun(g.sun); return true;`);
  await hover(page, 6, 3);
  const red = await snap(page, 6, 3);
  record(
    "S-red-shot",
    readsRed(red.highlight.fill) && red.hoverOk === false && red.ghost.ok === false,
    `illegal mark on empty cell 6,3 captured (fill ${red.highlight.fill}, ghost tinted ${red.ghost.tint})`,
  );
  await shot(ctx, page, "input-illegal-red.png");
  await page.evaluate(`window.ZOO.game.addSun(10000); return true;`);

  /* ---- M: nothing threw ------------------------------------------ */
  {
    const errs = ctx.errors().slice(errorsAtStart);
    record(
      "M-clean",
      errs.length === 0,
      errs.length
        ? `${errs.length} page errors during the run: ${errs.slice(0, 3).join(" | ")}`
        : "no page errors produced by this run",
    );
    const s = await snap(page);
    record("M-phase", s.phase === "playing", `phase=${s.phase} at the end of the run`);
  }
}
