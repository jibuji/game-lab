#!/usr/bin/env node
/**
 * Generator for tools/fixtures/battle-s42.json — the scripted deterministic
 * battle choreography for the cast-framework parity gate (seed 42, no bots).
 *
 * Hero id map (playerHero chijin, team 0 = ids 1-5, team 1 = ids 6-10):
 *   1/6 chijin, 2/7 panyue, 3/8 xingli, 4/9 fengling, 5/10 yeque.
 *
 * Probe-driven timing: mid minion waves clash ~37-45s / 68-80s / 98-110s /
 * 128-140s / 158-170s / 188-200s (wave 6 = siege, +160 xp); bot waves clash
 * near (49,51) from ~30s every 30s. Parks sit ~10+ off-lane so marching
 * minions ignore them; engagements approach the lane between clashes.
 * Levels come from wave soaks + the kill feed; ult attempts repeat every few
 * seconds so each hero's first on-level, on-cooldown attempt lands (the cast
 * traces of both runners prove which attempt fired: mana drop + cd set).
 *
 * Usage: node tools/fixtures/battle-gen.mjs > tools/fixtures/battle-s42.json
 */
const rows = [];
const T = (s) => Math.round(s * 30);
const at = (sec, id, cmd) => rows.push({ tick: T(sec), id, cmd });
const move = (sec, id, x, y) => at(sec, id, { type: "moveTo", pos: { x, y } });
const stop = (sec, id) => at(sec, id, { type: "stop" });
const attack = (sec, id, targetId) => at(sec, id, { type: "attack", targetId });
const cast = (sec, id, slot, extra) => at(sec, id, { type: "cast", slot, ...(extra ?? {}) });
const dirFromTo = (from, to) => {
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
  return { dir: { x: dx / len, y: dy / len } };
};
const posToward = (from, to, range) => {
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
  return { pos: { x: from.x + (dx / len) * range, y: from.y + (dy / len) * range } };
};

const MID_A = { x: 9, y: 9 };
const MID_B = { x: -9, y: -9 };
const ENG_A = { x: 3, y: 3 };
const ENG_B = { x: -3, y: -3 };
const XIN_A = { x: 9, y: 6 };
const XIN_B = { x: -9, y: -6 };
const XEN_A = { x: 2, y: 1.5 };
const XEN_B = { x: -3, y: -2.2 };
const FEN_A = { x: 50, y: 40 };
const FEN_B = { x: 48, y: 42 };
const FEN_A2 = { x: 40, y: 36 };
const FEN_B2 = { x: 38, y: 34 };
const PAN_A = { x: 40, y: 16 };
const PAN_A2 = { x: 44, y: 19 };
const PAN_B = { x: 50, y: 22 };
const PAN_SOAK = { x: 46, y: 42 };
const PAN_DUMMY = { x: 30, y: 30 };
const SOAK2 = { x: 44, y: 44 };
const CAMP_FROST = { x: -36.5, y: 12.5 };
const CAMP_GLIM0 = { x: -35, y: -13 };
const CAMP_MOSS0 = { x: -20.5, y: 0 };
const CAMP_MOSS0B = { x: 0, y: 20.5 };
const CAMP_EMBER0 = { x: -12.5, y: 36.5 };
const CAMP_EMBER1 = { x: 36.5, y: -12.5 };
const CAMP_GLIM1 = { x: 35, y: 13 };
const CAMP_MOSS1 = { x: 20.5, y: 0 };
const CAMP_MOSS1B = { x: 0, y: -20.5 };
const CAMP_FROST1 = { x: 12.5, y: -36.5 };
const DRAKE = { x: -24, y: -24 };
const SOAK_A = { x: -6, y: -6 };
const SOAK_B = { x: 6, y: 6 };

// --- Phase 0 (0-6s): departures; chijin 1 opens with a recall ----------------
cast(0.5, 1, "recall");
move(1, 2, PAN_A.x, PAN_A.y);
move(1, 3, XIN_A.x, XIN_A.y);
move(1, 4, FEN_A.x, FEN_A.y);
move(1, 5, CAMP_FROST.x, CAMP_FROST.y);
move(1, 6, MID_B.x, MID_B.y);
move(1, 7, PAN_B.x, PAN_B.y);
move(1, 8, XIN_B.x, XIN_B.y);
move(1, 9, FEN_B.x, FEN_B.y);
move(1, 10, CAMP_EMBER1.x, CAMP_EMBER1.y);
move(6, 1, MID_A.x, MID_A.y);

// --- Phase 1 (25-30s): camps spawned; yeques open up on arrival --------------
attack(30, 5, -1);
attack(30, 10, -1);

// --- Phase 2 (44-60s): engagement A (between wave clashes) -------------------
move(44, 1, ENG_A.x, ENG_A.y);
move(44, 6, ENG_B.x, ENG_B.y);
attack(47, 1, 6);
attack(47, 6, 1);
// level-0 reject demo: chijin 1 has no s2 ranks yet -> disabled.
cast(48, 1, "s2", dirFromTo(ENG_A, ENG_B));
// cooldown reject demo: second cast 0.4s later bounces off cd.
cast(49, 1, "s1", dirFromTo(ENG_A, ENG_B));
cast(49.4, 1, "s1", dirFromTo(ENG_A, ENG_B));
cast(50, 6, "s1", dirFromTo(ENG_B, ENG_A));
cast(52, 1, "s1", dirFromTo(ENG_A, ENG_B));
move(44, 3, XEN_A.x, XEN_A.y);
move(44, 8, XEN_B.x, XEN_B.y);
cast(48, 3, "s1", dirFromTo(XEN_A, XEN_B));
cast(49, 8, "s1", dirFromTo(XEN_B, XEN_A));
cast(52, 3, "s1", dirFromTo(XEN_A, XEN_B));
cast(53, 8, "s1", dirFromTo(XEN_B, XEN_A));
attack(49, 3, 8);
attack(49, 8, 3);
move(58, 3, XIN_A.x, XIN_A.y);
move(58, 8, XIN_B.x, XIN_B.y);
move(58, 1, MID_A.x, MID_A.y);
move(58, 6, MID_B.x, MID_B.y);
cast(46, 4, "s1", dirFromTo(FEN_A, FEN_B));
cast(48, 9, "s1", dirFromTo(FEN_B, FEN_A));
cast(52, 4, "s1", dirFromTo(FEN_A, FEN_B));
cast(53, 9, "s1", dirFromTo(FEN_B, FEN_A));
cast(55, 4, "s2", dirFromTo(FEN_A, FEN_B));
attack(56.5, 4, 9);
attack(56.5, 9, 4);
move(44, 2, PAN_A2.x, PAN_A2.y);
attack(45, 2, 7);
attack(45, 7, 2);
cast(47, 2, "s1", dirFromTo(PAN_A2, PAN_B));
cast(49, 7, "s1", dirFromTo(PAN_B, PAN_A2));
// airborne reject: panyue 7's dash knocks panyue 2 up (~49.6s for 0.75s);
// panyue 2 casts mid-knockup -> disabled, cd/mana untouched (state effect).
cast(50.1, 2, "s1", dirFromTo(PAN_A2, PAN_B));
move(54, 2, PAN_A.x, PAN_A.y);

// --- Phase 3 (55-75s): recall-interrupt demo; chijin heal --------------------
move(56, 1, 10, 10);
cast(60, 1, "recall");
attack(61.5, 6, 1);
cast(63, 1, "heal");
move(68, 1, MID_A.x, MID_A.y);
attack(70, 1, 6);
attack(70, 6, 1);

// --- Phase 4 (62-90s): jungle rotation ---------------------------------------
move(62, 5, CAMP_GLIM0.x, CAMP_GLIM0.y);
attack(66, 5, -1);
move(80, 5, CAMP_MOSS0.x, CAMP_MOSS0.y);
attack(90, 5, -1);
move(62, 10, CAMP_GLIM1.x, CAMP_GLIM1.y);
attack(66, 10, -1);
move(80, 10, CAMP_MOSS1.x, CAMP_MOSS1.y);
attack(90, 10, -1);

// --- Phase 5 (80-100s): engagement B -----------------------------------------
move(80, 1, ENG_A.x, ENG_A.y);
move(80, 6, ENG_B.x, ENG_B.y);
attack(83, 1, 6);
attack(83, 6, 1);
cast(84, 1, "s2", dirFromTo(ENG_A, ENG_B));
cast(86, 6, "s2", dirFromTo(ENG_B, ENG_A));
cast(90, 1, "s1", dirFromTo(ENG_A, ENG_B));
cast(91, 6, "s1", dirFromTo(ENG_B, ENG_A));
move(94, 1, MID_A.x, MID_A.y);
move(94, 6, MID_B.x, MID_B.y);
move(84, 3, XEN_A.x, XEN_A.y);
move(84, 8, XEN_B.x, XEN_B.y);
cast(88, 3, "s2", posToward(XEN_A, XEN_B, 9));
cast(89, 8, "s2", posToward(XEN_B, XEN_A, 9));
attack(90, 3, 8);
attack(90, 8, 3);
cast(94, 3, "s1", dirFromTo(XEN_A, XEN_B));
cast(95, 8, "s1", dirFromTo(XEN_B, XEN_A));
move(100, 3, XIN_A.x, XIN_A.y);
move(100, 8, XIN_B.x, XIN_B.y);
move(78, 2, PAN_A2.x, PAN_A2.y);
attack(79, 2, 7);
cast(82, 2, "s2", dirFromTo(PAN_A2, PAN_B));
cast(84, 2, "s1", dirFromTo(PAN_A2, PAN_B));
move(88, 2, PAN_SOAK.x, PAN_SOAK.y);
cast(84, 4, "s1", dirFromTo(FEN_A, FEN_B));
cast(85, 9, "s1", dirFromTo(FEN_B, FEN_A));
attack(88, 4, 9);
attack(88, 9, 4);

// --- Phase 6 (105-175s): soak rotation + mana drains + ult attempts ----------
move(105, 4, FEN_A2.x, FEN_A2.y);
move(105, 9, FEN_B2.x, FEN_B2.y);
attack(110, 4, 9);
attack(110, 9, 4);
cast(120, 4, "ult", posToward(FEN_A2, FEN_B2, 11));
cast(130, 4, "ult", posToward(FEN_A2, FEN_B2, 11));
cast(150, 4, "ult", posToward(FEN_A2, FEN_B2, 11));
cast(125, 9, "ult", posToward(FEN_B2, FEN_A2, 11));
cast(140, 9, "ult", posToward(FEN_B2, FEN_A2, 11));
cast(160, 9, "ult", posToward(FEN_B2, FEN_A2, 11));
cast(115, 4, "s1", dirFromTo(FEN_A2, FEN_B2));
cast(117, 9, "s1", dirFromTo(FEN_B2, FEN_A2));
cast(135, 4, "s2", dirFromTo(FEN_A2, FEN_B2));
attack(137, 4, 9);
cast(145, 9, "s1", dirFromTo(FEN_B2, FEN_A2));
cast(155, 4, "s1", dirFromTo(FEN_A2, FEN_B2));
move(106, 1, MID_A.x, MID_A.y);
move(106, 6, MID_B.x, MID_B.y);
move(106, 3, XIN_A.x, XIN_A.y);
move(106, 8, XIN_B.x, XIN_B.y);
// chijin mana drains: s1/s2 rotation; cooldown rejects first, mana rejects
// once the level-5/6 pools stop refilling.
for (let i = 0; i < 95; i++) {
  const sec = 108 + i * 1.6;
  cast(sec, 1, i % 2 === 0 ? "s1" : "s2", dirFromTo(MID_A, MID_B));
  cast(sec + 0.8, 6, i % 2 === 0 ? "s1" : "s2", dirFromTo(MID_B, MID_A));
}
// panyue 7 drain: parked xp-free at (30,30) from 60s; level 2 pool 540 vs
// ~9/s net spend bottoms him at ~147 -> mana-reject state effects 147-161.
for (let i = 0; i < 84; i++) {
  cast(58 + i * 1.2, 7, i % 2 === 0 ? "s1" : "s2", dirFromTo(PAN_DUMMY, PAN_A));
}
move(56, 2, PAN_SOAK.x, PAN_SOAK.y);
move(70, 2, PAN_SOAK.x, PAN_SOAK.y);
move(56, 7, SOAK2.x, SOAK2.y);
attack(172, 2, 7);
move(173, 2, PAN_A2.x, PAN_A2.y);
cast(178, 2, "ult", posToward(PAN_A2, PAN_B, 9));
cast(182, 2, "ult", posToward(PAN_A2, PAN_B, 9));
cast(186, 2, "ult", posToward(PAN_A2, PAN_B, 9));
cast(180, 2, "s1", dirFromTo(PAN_A2, PAN_B));
cast(184, 2, "s2", dirFromTo(PAN_A2, PAN_B));
move(188, 2, 5, 1);
attack(173, 7, 2);
cast(177, 7, "s1", dirFromTo(PAN_B, PAN_A2));
cast(178, 7, "ult", posToward(PAN_B, PAN_A2, 9));
cast(184, 7, "ult", posToward(PAN_B, PAN_A2, 9));
cast(190, 7, "ult", posToward(PAN_B, PAN_A2, 9));
move(112, 5, CAMP_MOSS0B.x, CAMP_MOSS0B.y);
attack(124, 5, -1);
move(142, 5, CAMP_EMBER0.x, CAMP_EMBER0.y);
attack(152, 5, -1);
move(112, 10, CAMP_MOSS1B.x, CAMP_MOSS1B.y);
attack(124, 10, -1);
move(142, 10, CAMP_FROST1.x, CAMP_FROST1.y);
attack(152, 10, -1);
move(196, 5, SOAK_A.x, SOAK_A.y);
cast(170, 5, "heal");
move(196, 10, SOAK_B.x, SOAK_B.y);

// --- order sweep: re-issue move/attack orders every 12s so respawned heroes
// rejoin their posts (commands applied while dead are dropped) ---------------
const SWEEPS = [100, 112, 124, 136, 148, 160, 172, 184, 208, 244, 262, 274, 286, 298, 310, 322];
const POST = (sec) => {
  if (sec < 48) return { 1: MID_A, 2: PAN_A2, 3: XIN_A, 4: FEN_A, 5: CAMP_FROST, 6: MID_B, 7: PAN_B, 8: XIN_B, 9: FEN_B, 10: CAMP_EMBER1 };
  if (sec < 60) return { 1: MID_A, 2: PAN_A, 3: XIN_A, 4: FEN_A, 5: CAMP_GLIM0, 6: MID_B, 7: PAN_B, 8: XIN_B, 9: FEN_B, 10: CAMP_GLIM1 };
  if (sec < 150) return { 1: MID_A, 2: PAN_SOAK, 3: XIN_A, 4: sec < 105 ? FEN_A : FEN_A2, 5: sec < 112 ? CAMP_MOSS0 : CAMP_MOSS0B, 6: MID_B, 7: sec < 60 ? PAN_B : PAN_DUMMY, 8: XIN_B, 9: sec < 105 ? FEN_B : FEN_B2, 10: sec < 112 ? CAMP_MOSS1 : CAMP_MOSS1B };
  if (sec < 190) return { 1: MID_A, 2: sec < 173 ? PAN_SOAK : PAN_A2, 3: XIN_A, 4: FEN_A2, 5: sec < 190 ? CAMP_EMBER0 : SOAK_A, 6: MID_B, 7: sec < 196 ? SOAK2 : CAMP_MOSS1B, 8: XIN_B, 9: FEN_B2, 10: CAMP_FROST1 };
  if (sec < 240) return { 1: ENG_A, 2: { x: 5, y: 1 }, 3: XEN_A, 4: { x: 6, y: 2 }, 5: SOAK_A, 6: ENG_B, 7: CAMP_MOSS1B, 8: XEN_B, 9: { x: -6, y: -2 }, 10: SOAK_B };
  return { 1: { x: DRAKE.x + 2, y: DRAKE.y + 2 }, 2: { x: 5, y: 1 }, 3: XEN_A, 4: { x: 6, y: 2 }, 5: sec < 250 ? SOAK_A : DRAKE, 6: ENG_B, 7: { x: -5, y: -1 }, 8: XEN_B, 9: { x: -6, y: -2 }, 10: SOAK_B };
};
const TARGETS = (sec) => {
  if (sec < 186) return { 1: 6, 3: 8, 4: 9, 6: 1, 8: 3, 9: 4 };
  if (sec < 240) return { 2: 7, 3: 8, 4: 9, 6: 1, 7: 2, 8: 3, 9: 4, 10: 1 };
  return { 3: 8, 4: 9, 6: 1, 8: 3, 9: 4, 10: 1 };
};
for (const sec of SWEEPS) {
  const post = POST(sec);
  const targets = TARGETS(sec);
  for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const p = post[id];
    move(sec, id, p.x, p.y);
    if (targets[id] !== undefined) attack(sec + 0.2, id, targets[id]);
  }
}

// --- brute-force ult attempts -------------------------------------------------
for (let sec = 206; sec <= 250; sec += 2) cast(sec, 1, "ult");
for (let sec = 210; sec <= 280; sec += 4) cast(sec, 3, "ult", { targetId: 8 });
for (let sec = 194; sec <= 254; sec += 6) cast(sec, 2, "ult", posToward({ x: 5, y: 1 }, { x: -5, y: -1 }, 9));
for (let sec = 196; sec <= 289; sec += 4) cast(sec, 7, "ult", posToward({ x: -5, y: -1 }, { x: 5, y: 1 }, 9));
for (let sec = 204; sec <= 260; sec += 6) cast(sec, 8, "ult", { targetId: 3 });
for (let sec = 216; sec <= 280; sec += 6) cast(sec, 9, "ult", posToward(FEN_B2, FEN_A2, 11));
for (let sec = 240; sec <= 266; sec += 2) cast(sec, 5, "ult", { targetId: 6 });
for (let sec = 241; sec <= 261; sec += 2) cast(sec, 5, "ult", { targetId: 9 });
for (let sec = 220; sec <= 289; sec += 6) cast(sec, 10, "ult", { targetId: 3 });

// --- Phase 7 (188-240s): team fight at mid, all 10 present --------------------
move(188, 1, ENG_A.x, ENG_A.y);
move(188, 6, ENG_B.x, ENG_B.y);
move(188, 2, 5, 1);
move(188, 3, XEN_A.x, XEN_A.y);
move(188, 8, XEN_B.x, XEN_B.y);
move(188, 4, 6, 2);
move(188, 9, -6, -2);
attack(192, 1, 6);
attack(192, 6, 1);
attack(192, 2, 7);
attack(192, 7, 2);
attack(192, 3, 8);
attack(192, 8, 3);
attack(192, 4, 9);
attack(192, 9, 4);
cast(198, 6, "ult");
cast(204, 8, "ult", { targetId: 3 });
cast(206, 1, "ult");
cast(210, 3, "ult", { targetId: 8 });
cast(212, 4, "ult", posToward(ENG_A, ENG_B, 11));
cast(214, 9, "ult", posToward(FEN_B2, FEN_A2, 11));
cast(216, 5, "ult", { targetId: 8 });
cast(220, 10, "ult", { targetId: 3 });
cast(222, 2, "ult", posToward(ENG_A, ENG_B, 9));
cast(226, 7, "ult", posToward(ENG_B, ENG_A, 9));
cast(216, 1, "s2", dirFromTo(ENG_A, ENG_B));
cast(218, 6, "s2", dirFromTo(ENG_B, ENG_A));
cast(220, 2, "s1", dirFromTo(ENG_A, ENG_B));
cast(222, 3, "s2", posToward(XEN_A, XEN_B, 9));
cast(224, 8, "s2", posToward(XEN_B, XEN_A, 9));
cast(226, 4, "s1", dirFromTo(FEN_A2, FEN_B2));
attack(206, 5, 6);
attack(210, 10, 1);
cast(218, 5, "s1", dirFromTo(SOAK_A, ENG_B));
cast(222, 10, "s1", dirFromTo(SOAK_B, ENG_A));
cast(226, 5, "s2", dirFromTo(SOAK_A, ENG_B));
cast(228, 10, "s2", dirFromTo(SOAK_B, ENG_A));
cast(214, 1, "heal");
cast(224, 6, "heal");
cast(232, 1, "flash", { dir: { x: 0.7071, y: 0.7071 } });
cast(234, 6, "flash", { dir: { x: -0.7071, y: -0.7071 } });
attack(220, 1, 6);
attack(220, 6, 1);
attack(222, 3, 8);
attack(222, 8, 3);

// --- Phase 8 (240-285s): chijin 1 + yeque 5 take the abyss drake -------------
move(240, 1, DRAKE.x + 2, DRAKE.y + 2);
move(240, 5, DRAKE.x, DRAKE.y);
attack(248, 5, -1);
attack(248, 1, -1);
attack(262, 5, -1);
attack(262, 1, -1);
attack(272, 5, -1);
attack(272, 1, -1);
attack(279, 5, -1);
attack(279, 1, -1);
attack(287, 5, -1);
attack(287, 1, -1);
attack(295, 5, -1);
attack(295, 1, -1);
cast(286, 1, "heal");
cast(285, 5, "heal");
attack(303, 5, -1);
attack(303, 1, -1);
attack(311, 5, -1);
attack(311, 1, -1);
attack(319, 5, -1);
attack(319, 1, -1);
cast(252, 5, "s1", { dir: { x: -0.7071, y: -0.7071 } });
cast(256, 1, "ult");
cast(258, 1, "s1", { dir: { x: -0.7071, y: -0.7071 } });
cast(266, 5, "s1", { dir: { x: -0.7071, y: -0.7071 } });
cast(270, 1, "s1", { dir: { x: -0.7071, y: -0.7071 } });

console.log(JSON.stringify(rows, null, 1));
