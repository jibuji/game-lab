// GENERATED FILE — mechanical port of controls help: settings flag reads Xc/E3 + howto CSS CH + keyboard LH + touch IH + win-fig DH + dialog zH (bundle 62507-62694; u8 map summary is hand-glued from src/data/map.json).
// Source: recon/original/bundle.pretty.js lines 62507-62694
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { economy as va, jungleConfig as yn, monsters as rn } from "../../data";
import { u8 } from "../howtoMap";
import { G8, Jn, W8, X8, Zn, z } from "./uiKit";
import { Vt, rk } from "./icons";

export { Xc };
export { E3 };
export { CH };
export { Yn };
export { Pa };
export { LH };
export { IH };
export { PH };
export { _1 };
export { w1 };
export { ls };
export { Rd };
export { C4 };
export { L4 };
export { ol };
export { rl };
export { DH };
export { zH };

function Xc(n, t) {
    const e = n[t];
    return typeof e == "boolean" ? e : !0
}

function E3(n, t, e) {
    const s = {
        [t]: e
    };
    n.updateSettings(s)
}
const CH = Jn(`
.sf-howto { display: flex; flex-direction: column; gap: 14u; }
.sf-howto__pane { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 22u; align-items: center; animation: sf-fade-in 0.25s linear both; }
.sf-howto__fig { display: flex; align-items: center; justify-content: center; gap: 18u; padding: 16u; min-width: 0; }
.sf-howto__list { display: flex; flex-direction: column; gap: 9u; margin: 0; padding: 0; list-style: none; min-width: 0; }
.sf-howto__list li { display: grid; grid-template-columns: auto 1fr; gap: 3u 10u; align-items: baseline; font-size: var(--sf-fs-sm); line-height: 1.55; color: var(--sf-c-text-2); }
.sf-howto__list b { font-weight: 700; font-size: var(--sf-fs-md); color: var(--sf-c-text); letter-spacing: 0.08em; white-space: nowrap; }
.sf-howto__list em { font-style: normal; color: var(--sf-c-gold-200); }
.sf-howto__dot { display: inline-grid; place-items: center; width: max(18px, 20u); height: max(18px, 20u); border-radius: 50%; transform: translateY(0.2em); font-family: var(--sf-font-num); font-weight: 700; font-size: var(--sf-fs-xs); color: #08101f; background: var(--tone); box-shadow: 0 0 8u var(--tone); }
.sf-howto [data-tone='move'] { --tone: #5cd6f7; }
.sf-howto [data-tone='atk'] { --tone: #ff8a7a; }
.sf-howto [data-tone='skill'] { --tone: #f3cf85; }
.sf-howto [data-tone='sum'] { --tone: #6fe3a1; }
.sf-howto [data-tone='ui'] { --tone: #b9a2ff; }

/* 键盘示意 */
.sf-keys { display: grid; grid-template-columns: repeat(13, max(13px, 15u)); grid-auto-rows: max(26px, 30u); gap: max(3px, 4u); }
.sf-key {
  display: grid; place-items: center; border-radius: 5u; font-family: var(--sf-font-num); font-weight: 700; font-size: var(--sf-fs-xs); line-height: 1; color: var(--sf-c-text-4);
  background: rgba(20, 34, 72, 0.6); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.16), 0 2u 0 rgba(4, 8, 22, 0.8);
}
.sf-key[data-tone] { color: #08101f; background: linear-gradient(180deg, color-mix(in srgb, var(--tone) 70%, #fff), var(--tone)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 2u 0 rgba(4, 8, 22, 0.8), 0 0 10u color-mix(in srgb, var(--tone) 55%, transparent); }
.sf-mouse { width: max(58px, 76u); flex: none; }
.sf-mouse svg { display: block; width: 100%; height: auto; overflow: visible; }
.sf-mouse text, .sf-touchfig text { font-family: var(--sf-font-num); font-weight: 700; }

/* 触控示意 */
.sf-touchfig { width: 100%; max-width: max(300px, 430u); }
.sf-touchfig svg { display: block; width: 100%; height: auto; }

/* 「怎么赢」：示意地图 + 带图例记号的说明 */
.sf-winfig { display: flex; flex-direction: column; align-items: center; gap: 4u; width: 100%; }
.sf-winfig svg { display: block; width: 100%; max-width: max(210px, 300u); height: auto; }
.sf-winfig text { font-family: var(--sf-font); font-weight: 700; }
.sf-winfig p { margin: 0; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); text-align: center; }
.sf-howto__glyph { display: inline-block; width: max(18px, 20u); height: max(18px, 20u); transform: translateY(0.25em); }
.sf-howto__glyph svg { display: block; width: 100%; height: 100%; overflow: visible; }
.sf-howto__pane--win { align-items: start; }
.sf-howto__pane--win .sf-howto__list { gap: 7u; }

@media (orientation: portrait), (max-width: 620px) {
  .sf-howto__pane { grid-template-columns: 1fr; gap: 14u; }
  .sf-winfig svg { max-width: min(62vw, 250px); }
}
@media (max-height: 480px) and (orientation: landscape) {
  .sf-howto { gap: 8u; }
  .sf-howto__fig { padding: 8u; }
  .sf-howto__list { gap: 5u; }
  .sf-howto__pane--win { grid-template-columns: minmax(0, 0.6fr) minmax(0, 1fr); gap: 12u; }
  .sf-howto__pane--win .sf-howto__list { gap: 3u; }
  .sf-howto__pane--win .sf-howto__list li { line-height: 1.4; }
  .sf-winfig svg { max-width: 164px; }
  .sf-winfig p { display: none; }
}
`);

function Yn(n, t, e) {
    const s = z("span", "sf-key", n);
    return s.style.gridColumn = `span ${t}`, e && (s.dataset.tone = e), s
}

function Pa(n, t, e, s) {
    const i = z("span", "sf-howto__dot", t);
    i.dataset.tone = n;
    const a = z("span");
    return a.innerHTML = s, z("li", null, i, z("span", null, z("b", null, e), " ", a))
}

function LH() {
    const n = z("div", "sf-keys", Yn("Esc", 3, "ui"), Yn("", 2), Yn("", 2), Yn("", 2), Yn("", 2), Yn("", 2), Yn("Tab", 3, "ui"), Yn("Q", 2, "skill"), Yn("W", 2, "move"), Yn("E", 2, "skill"), Yn("R", 2, "skill"), Yn("P", 2, "ui"), Yn("", 3), Yn("A", 2, "move"), Yn("S", 2, "move"), Yn("D", 2, "move"), Yn("F", 2, "sum"), Yn("G", 2, "sum"), Yn("", 3), Yn("", 2), Yn("", 2), Yn("", 2), Yn("B", 2, "sum"), Yn("J", 2, "atk"), Yn("", 3), Yn("空格", 8, "atk"), Yn("", 2)),
        t = z("div", "sf-mouse");
    t.innerHTML = '<svg viewBox="0 0 80 124" aria-hidden="true"><rect x="6" y="6" width="68" height="112" rx="34" fill="rgba(20,34,72,.7)" stroke="rgba(150,178,235,.4)" stroke-width="2"/><path d="M40 6C21.200 6 6 21.200 6 40V52H38V6Z" fill="#ff8a7a"/><path d="M40 6C58.800 6 74 21.200 74 40V52H42V6Z" fill="#5cd6f7"/><rect x="35" y="20" width="10" height="22" rx="5" fill="#0a1128" stroke="rgba(255,255,255,.5)" stroke-width="1.500"/><text x="21" y="38" text-anchor="middle" font-size="13" fill="#08101f">左</text><text x="59" y="38" text-anchor="middle" font-size="13" fill="#08101f">右</text></svg>';
    const e = z("ul", "sf-howto__list", Pa("move", "移", "移动", "<em>W A S D</em> 或方向键；<em>鼠标右键</em>点地面寻路移动"), Pa("atk", "攻", "普攻", "<em>空格 / J</em> 自动选择目标；<em>左键或右键</em>点敌人指定攻击"), Pa("skill", "技", "技能", "<em>Q</em> 一技能 · <em>E</em> 二技能 · <em>R</em> 大招：按下显示指示器，松开朝鼠标位置施放；<em>Esc / 右键</em>取消"), Pa("sum", "通", "通用技能", "<em>F</em> 闪现(朝鼠标) · <em>G</em> 疗伤 · <em>B</em> 回城"), Pa("ui", "界", "界面", "<em>Tab</em> 按住看战况 · <em>P</em> 商店 · <em>Esc</em> 设置 / 暂停"));
    return z("div", "sf-howto__pane", z("div", "sf-howto__fig sf-inset", n, t), e)
}

function IH() {
    const n = z("div", "sf-touchfig"),
        t = (i, a, o, r) => `<circle cx="${i}" cy="${a}" r="10.5" fill="${r}" stroke="#08101f" stroke-width="1.5"/><text x="${i}" y="${a+5}" text-anchor="middle" font-size="14" fill="#08101f">${o}</text>`,
        e = (i, a, o, r) => `<circle cx="${i}" cy="${a}" r="${o}" fill="${r}" fill-opacity=".22" stroke="${r}" stroke-width="1.600"/>`;
    n.innerHTML = '<svg viewBox="0 0 400 200" aria-hidden="true"><rect x="3" y="3" width="394" height="194" rx="22" fill="rgba(10,17,40,.75)" stroke="rgba(232,199,122,.55)" stroke-width="2"/><rect x="12" y="12" width="376" height="176" rx="14" fill="rgba(28,47,96,.35)"/><rect x="22" y="22" width="54" height="54" rx="5" fill="#b9a2ff" fill-opacity=".2" stroke="#b9a2ff" stroke-width="1.600"/><path d="M30 68L68 30" stroke="#b9a2ff" stroke-width="1.400" opacity=".7"/><rect x="150" y="18" width="100" height="16" rx="8" fill="rgba(150,178,235,.16)" stroke="rgba(150,178,235,.35)"/><rect x="330" y="18" width="20" height="16" rx="4" fill="#b9a2ff" fill-opacity=".2" stroke="#b9a2ff" stroke-width="1.400"/><rect x="356" y="18" width="20" height="16" rx="4" fill="#b9a2ff" fill-opacity=".2" stroke="#b9a2ff" stroke-width="1.400"/><circle cx="196" cy="74" r="19" fill="#ff8a7a" fill-opacity=".14" stroke="#ff8a7a" stroke-width="1.400" stroke-dasharray="4 3"/><text x="196" y="78.500" text-anchor="middle" font-size="12" fill="#ff8a7a">取消</text><circle cx="74" cy="140" r="34" fill="#5cd6f7" fill-opacity=".1" stroke="#5cd6f7" stroke-width="1.600"/><circle cx="86" cy="130" r="14" fill="#5cd6f7" fill-opacity=".7"/>' + e(340, 150, 30, "#ff8a7a") + e(278, 162, 18, "#f3cf85") + e(292, 112, 18, "#f3cf85") + e(340, 86, 18, "#f3cf85") + e(232, 174, 11, "#6fe3a1") + e(246, 140, 11, "#6fe3a1") + e(264, 80, 11, "#6fe3a1") + '<rect x="22" y="88" width="34" height="18" rx="6" fill="#b9a2ff" fill-opacity=".2" stroke="#b9a2ff" stroke-width="1.400"/><path d="M340 86L306 52" stroke="#f3cf85" stroke-width="1.800" stroke-dasharray="3.500 3"/><path d="M301 47l2.500 10 7.500-7.500z" fill="#f3cf85"/>' + t(74, 140, "1", "#5cd6f7") + t(340, 150, "2", "#ff8a7a") + t(340, 86, "3", "#f3cf85") + t(246, 140, "4", "#6fe3a1") + t(49, 49, "5", "#b9a2ff") + t(39, 97, "6", "#b9a2ff") + t(353, 40, "7", "#b9a2ff") + "</svg>";
    const s = z("ul", "sf-howto__list", Pa("move", "1", "摇杆", "左下区域按住拖动，控制英雄移动"), Pa("atk", "2", "普攻", "按住连续攻击，自动选择最合适的目标"), Pa("skill", "3", "技能", "<em>轻点</em> = 智能施法；<em>按住拖动</em> = 手动瞄准，松手施放；拖到<em>「取消」</em>区松手则取消；<em>原地长按</em>查看技能说明"), Pa("sum", "4", "通用技能", "闪现(可拖动选方向) · 疗伤 · 回城"), Pa("ui", "5", "小地图", "点按并拖动可观察战场，松手回到英雄"), Pa("ui", "6", "商店", "金币够了会自动买推荐装备；想自己挑就点开商店(关掉自动出装后，钱够时这里会弹出一键购买)"), Pa("ui", "7", "战况 / 暂停", "右上角两个按钮：看双方战况、暂停与设置"));
    return z("div", "sf-howto__pane", z("div", "sf-howto__fig sf-inset", n), s)
}
const PH = {
        mossback: "#e2cf7a",
        glimwing: "#e2cf7a",
        frost_golem: "#4da3ff",
        ember_golem: "#ff5d5d",
        abyss_drake: "#c09bff",
        star_colossus: "#ffd76a"
    },
    _1 = ["#4da3ff", "#ff5d5d"],
    w1 = "#060a16",
    ls = n => Math.round(n * 10) / 10;

function Rd(n, t, e, s) {
    const i = PH[n],
        a = (l, c) => `<circle cx="${t}" cy="${e}" r="${ls(s*l)}" fill="none" stroke="${i}" stroke-width="${c}" opacity=".8"/>`;
    if (n === "frost_golem" || n === "ember_golem") return `${a(1.7,1)}<circle cx="${t}" cy="${e}" r="${s}" fill="${i}" stroke="${w1}" stroke-width="1"/>`;
    if (n === "abyss_drake") return `${a(1.9,1.2)}<path d="M${t} ${ls(e-s*1.25)}L${ls(t+s*1.1)} ${ls(e+s*.85)}H${ls(t-s*1.1)}Z" fill="${i}" stroke="${w1}" stroke-width="1" stroke-linejoin="round"/>`;
    const o = n === "star_colossus" ? 1.25 : .8,
        r = `<path d="M${t} ${ls(e-s*o)}L${ls(t+s*o)} ${e}L${t} ${ls(e+s*o)}L${ls(t-s*o)} ${e}Z" fill="${i}" stroke="${w1}" stroke-width="1" stroke-linejoin="round"/>`;
    return n === "star_colossus" ? `${a(1.75,1.1)}${a(2.4,.9)}${r}` : r
}
const C4 = (n, t, e, s) => `<rect x="${ls(n-e)}" y="${ls(t-e)}" width="${ls(e*2)}" height="${ls(e*2)}" rx="${ls(e*.3)}" fill="${_1[s]}" stroke="${w1}" stroke-width="1"/>`,
    L4 = (n, t, e, s) => `<circle cx="${n}" cy="${t}" r="${ls(e*1.55)}" fill="${_1[s]}" fill-opacity=".22" stroke="${_1[s]}" stroke-width="1.2"/><path d="M${n} ${ls(t-e*1.2)}L${ls(n+e*.8)} ${t}L${n} ${ls(t+e*1.2)}L${ls(n-e*.8)} ${t}Z" fill="#f2feff" stroke="${_1[s]}" stroke-width="1.4" stroke-linejoin="round"/>`;

function ol(n) {
    const t = z("span", "sf-howto__glyph");
    return t.innerHTML = n.startsWith("<svg") ? n : `<svg viewBox="0 0 20 20" aria-hidden="true">${n}</svg>`, t
}

function rl(n, t, e) {
    const s = z("span");
    return s.innerHTML = e, z("li", null, n, z("span", null, z("b", null, t), " ", s))
}

function DH() {
    const n = u8(),
        t = 88 / n.bound,
        e = u => `${ls(100+u.x*t)} ${ls(100+u.y*t)}`,
        s = u => ls(100 + u.x * t),
        i = u => ls(100 + u.y * t),
        a = u => u.map((m, x) => `${x===0?"M":"L"}${e(m)}`).join("");
    let o = `<svg viewBox="0 -15 200 230" role="img" aria-label="战场示意图：蓝方在左下，红方在右上，三条路，河道从左上到右下"><rect x="2" y="2" width="196" height="196" rx="12" fill="#0b1630" stroke="rgba(232,199,122,.55)" stroke-width="2"/><path d="${a(n.river)}" fill="none" stroke="#2f86b8" stroke-width="${ls(n.riverWidth*t)}" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>`;
    for (const u of ["top", "mid", "bot"]) o += `<path d="${a(n.lanes[u])}" fill="none" stroke="#b9a577" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>`;
    for (const u of n.camps) o += Rd(u.monsterType, s(u.pos), i(u.pos), rn[u.monsterType].epic ? 5 : u.monsterType === "frost_golem" || u.monsterType === "ember_golem" ? 3.6 : 3.2);
    for (const u of n.towers) o += C4(s(u.pos), i(u.pos), 3.4, u.team);
    for (const u of n.bases) o += L4(s(u.core), i(u.core), 6.5, u.team);
    o += '<text x="5" y="211.500" font-size="11.500" fill="#9ccfff">◣ 我方水晶</text><text x="195" y="-4" font-size="11.500" fill="#ff9c9c" text-anchor="end">敌方水晶 ◥</text></svg>';
    const r = z("div", "sf-winfig");
    r.innerHTML = `${o}<p>图上的记号和对局里的小地图是同一套</p>`;
    const l = u => {
            const m = n.camps.find(x => x.monsterType === u);
            return {
                first: rk(m ? m.firstSpawn : 0).replace(/^0/, ""),
                reward: rn[u].reward ?? ""
            }
        },
        c = l("abyss_drake"),
        f = l("star_colossus"),
        d = Math.round(va.proximityGoldRatio * 100),
        h = z("ul", "sf-howto__list", rl(ol(L4(10, 10, 5.4, 1)), "怎么赢", "摧毁<em>敌方水晶</em>就赢。你在左下角的蓝色方，敌方水晶在右上角。"), rl(ol(C4(10, 10, 5.5, 1)), "推塔", "上、中、下三条路，每条路按 <em>一塔 → 二塔 → 高地塔</em> 的顺序拆；拆掉任意一路的高地塔，才打得动水晶。塔先打小兵，跟着小兵进塔。"), rl(ol(Vt("gold")), "补兵", `给小兵<em>最后一击</em>拿全额金币，只站在旁边只有约 ${d}%。金币够了会<em>自动买</em>推荐装备。`), rl(ol(Rd("frost_golem", 10, 10, 4.6)), rn.frost_golem.name, `野区的大野怪。${rn.frost_golem.reward??""}。`), rl(ol(Rd("ember_golem", 10, 10, 4.6)), rn.ember_golem.name, `野区的大野怪。${rn.ember_golem.reward??""}。`), rl(ol(Rd("abyss_drake", 10, 11, 4.4)), rn.abyss_drake.name, `左上河道，<em>${c.first}</em> 刷新。${c.reward}。它会吐息：看到地上的扇形预警就走出去。`), rl(ol(Rd("star_colossus", 10, 10, 3.6)), rn.star_colossus.name, `右下河道，<em>${f.first}</em> 刷新。${f.reward}(${yn.blessingDuration} 秒一过就没了，趁这会儿推塔)。`));
    return z("div", "sf-howto__pane sf-howto__pane--win", z("div", "sf-howto__fig sf-inset", r), h)
}

function zH(n, t) {
    Zn("sf-menu-howto", CH);
    const e = typeof matchMedia == "function" && matchMedia("(pointer: coarse)").matches,
        s = z("div"),
        i = o => {
            s.textContent = "", s.appendChild(o === "keys" ? LH() : o === "touch" ? IH() : DH())
        },
        a = W8({
            tabs: [{
                id: "keys",
                label: "键盘鼠标",
                icon: Vt("keyboard")
            }, {
                id: "touch",
                label: "触控",
                icon: Vt("touch")
            }, {
                id: "win",
                label: "怎么赢",
                icon: Vt("crown")
            }],
            value: e ? "touch" : "keys",
            onChange: i
        });
    return i(a.get()), X8(n, {
        title: "操作说明",
        content: z("div", "sf-howto", a.el, s),
        width: G8(900)
    })
}
