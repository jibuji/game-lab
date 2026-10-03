// P9-r8 · repair: four of the C-patch's repLine replacements were only a PREFIX of the line, so the
// skill-card block lost the card's name column, both reroll buttons' onclick, their flex sizing and the
// reroll glyph's <svg>. A truncated template literal is still valid JavaScript, so `node --check` passed
// and the keyboard probe is what caught it: the clicks reached the button and no action came out.
// Repaired here in one block so the line set is replaced whole.
const { rep, x, done } = require("./_patchlib.cjs");

const BROKEN = [
  '      ${s.cards.map((id, i) => { const c = { name: cardName(id), desc: cardDesc(id) }, lvl = s.skills?.[id] ?? 0; return `<button class="card" id="card-${i}-${id}-${s.cardsAt}" ${mbtn(`card-${i}`, `${L("选择技能卡", "Choose skill card")}: ${c.name ?? id}`, `Choose skill card: ${c.name ?? id}`)} style="animation:pop .3s ${i * 0.07}s ease-out both" onclick="sendAction(\'pick\',{i:${i}})">',
  '        ${icon(id, 52)}',
  '        <div style="font-size:12px;color:#5a6484;font-weight:400;line-height:1.3">${c.desc ?? ""}</div></div></button>`; }).join("")}',
  '      <div class="flex justify-center" style="margin-top:4px;gap:12px">',
  '        <button class="btn ${free ? "" : "off"}" ${mbtn("reroll-free", `${L("免费重置技能卡", "Free reroll")} x${s.rerolls ?? 0}`, `Free reroll x${s.rerolls ?? 0}`)} style="background:linear-gradient(#5be38a,#27b556);height:44px;',
  '          <span class="stroke-s" style="font-size:12px">×${s.rerolls ?? 0}</span></button>',
  '        <button class="btn ${rich ? "" : "off"}" ${mbtn("reroll-paid", `${L("花金币重置技能卡", "Reroll with coins")} ${REROLL_COST}`, `Reroll with coins ${REROLL_COST}`)} style="background:linear-gradient(#ffd966,#f5a300);height:44px;',
  '          <span class="coin" style="width:18px;height:18px"></span><span class="stroke-s" style="font-size:13px">${REROLL_COST}</span><span class="stroke-s">${L("重置", "Reroll")}</span></button>',
].join("\n");

const FIXED = [
  '      ${s.cards.map((id, i) => { const c = { name: cardName(id), desc: cardDesc(id) }, lvl = s.skills?.[id] ?? 0; return `<button class="card" id="card-${i}-${id}-${s.cardsAt}" ${mbtn(`card-${i}`, `${L("选择技能卡", "Choose skill card")}: ${c.name ?? id}`, `Choose skill card: ${c.name ?? id}`)} style="animation:pop .3s ${i * 0.07}s ease-out both" onclick="sendAction(\'pick\',{i:${i}})">',
  '        ${icon(id, 52)}',
  '        <div style="color:var(--ink);flex:1;min-width:0"><div style="font-size:18px;color:#2a5bd7">${c.name ?? id}${lvl ? ` <span style="font-size:11px;color:#fff;background:#f5a300;border-radius:6px;padding:1px 5px;vertical-align:2px">Lv${lvl}→${lvl + 1}</span>` : ` <span style="font-size:11px;color:#fff;background:#2fc265;border-radius:6px;padding:1px 5px;vertical-align:2px">${L("新", "NEW")}</span>`}</div><div style="font-size:12px;color:#5a6484;font-weight:400;line-height:1.3">${c.desc ?? ""}</div></div></button>`; }).join("")}',
  '      <div class="flex justify-center" style="margin-top:4px;gap:12px">',
  '        <button class="btn ${free ? "" : "off"}" ${mbtn("reroll-free", `${L("免费重置技能卡", "Free reroll")} x${s.rerolls ?? 0}`, `Free reroll x${s.rerolls ?? 0}`)} style="background:linear-gradient(#5be38a,#27b556);height:44px;flex:1;max-width:140px;font-size:17px" onclick="sendAction(\'reroll\',{paid:false})">',
  '          <svg width="20" height="20" viewBox="0 0 20 20"><path d="M16 7a7 7 0 1 0 1 5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M17 2v6h-6z" fill="#fff"/></svg><span class="stroke-s">${L("重置", "Reroll")}</span><span class="stroke-s" style="font-size:12px">×${s.rerolls ?? 0}</span></button>',
  '        <button class="btn ${rich ? "" : "off"}" ${mbtn("reroll-paid", `${L("花金币重置技能卡", "Reroll with coins")} ${REROLL_COST}`, `Reroll with coins ${REROLL_COST}`)} style="background:linear-gradient(#ffd966,#f5a300);height:44px;flex:1;max-width:140px;font-size:17px" onclick="sendAction(\'reroll\',{paid:true})">',
  '          <span class="coin" style="width:18px;height:18px"></span><span class="stroke-s" style="font-size:13px">${REROLL_COST}</span><span class="stroke-s">${L("重置", "Reroll")}</span></button>',
].join("\n");

rep(x(BROKEN), x(FIXED), "G1 restore the skill-card block");

done();
