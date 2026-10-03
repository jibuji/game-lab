import { GRID, PLANTS, SUN, WAVE, ZOMBIES, ZOMBIE_DPS } from "../config.js";
import { plantParams, t, tZombie } from "../i18n/index.js";
import { MINI_SUN, plantArt } from "./plant-art.js";

/**
 * THE HELP PAGE — the almanac, the controls, and the three rules that actually
 * decide a level.
 *
 * WHY A GENERATOR AND NOT A STATIC SCREEN
 *   Every number on this page is read out of config.js at render time: costs,
 *   recharges, sun value, the wave count, the grid, the bite damage. That is the
 *   whole point of generating rather than writing it out. Hand-written help goes
 *   stale the moment someone retunes Cherry Bomb, and stale help is worse than
 *   none — it teaches a rule the game no longer plays by. A retune now updates
 *   the page for free.
 *
 *   The only numbers NOT derived are the ones in prose (the {mine}/{wall}/{three}
 *   in help.opening), and those are fed in as parameters from the same config.
 *
 * WHY THE PLANT ART IS REUSED, NOT REDRAWN
 *   The cards use `plantArt()` — literally the same SVG the seed packet shows.
 *   A help page with different-looking plants than the ones you plant is worse
 *   than no art at all: it teaches you to recognise drawings you will never see
 *   in the game.
 *
 * GROUPING IS DATA, NOT A RULE DERIVED FROM STATS
 *   One could infer "this is a defence" from hp=4000, but inferring meaning from
 *   numbers is exactly the kind of cleverness that goes wrong the moment the
 *   numbers are retuned. The grouping is stated here, reviewable, and its LABELS
 *   are localised.
 */

/** Teaching order. This is also roughly the order a player meets the roster. */
const PLANT_GROUPS = [
  { key: "economy", ids: ["sunflower"] },
  { key: "offence", ids: ["peashooter", "repeater", "snowpea", "threepeater", "chomper"] },
  { key: "defence", ids: ["wallnut", "tallnut"] },
  { key: "burst", ids: ["potatomine", "squash", "cherrybomb", "jalapeno"] },
  { key: "amplify", ids: ["torchwood"] },
];

/** Threat order, cheapest first — a player should meet them in this sequence. */
const ZOMBIE_ORDER = ["basic", "conehead", "buckethead", "newspaper", "screendoor", "football", "flag"];

/**
 * Speed as a MULTIPLE of a baseline zombie, e.g. "2.4" for the football zombie.
 *
 * The raw config number (0.2135 tiles/second) means nothing to a player; "2.4×"
 * is a thing you can act on. Computed, never typed, so retuning the speed moves
 * this line with it.
 *
 * `enragedSpeed` wins when present. For the newspaper zombie that is not a
 * detail: its BASE speed is identical to a plain zombie, so the interesting
 * number — the one its help line is actually about, the speed it gains once you
 * hurt it — only exists if you look at the enraged value.
 *
 * It ALWAYS returns a value, never null. Returning null produced "runs at
 * x speed" with nothing in the slot: a sentence that reads as a typo and that
 * no assertion was watching, because the string still "translated" fine. The
 * locale formats the unit ("{speed}x" in English, "{speed} 倍" in Chinese), so
 * the bare number is the only portable form.
 */
function speedFactor(id) {
  const base = ZOMBIES.basic?.speed;
  const def = ZOMBIES[id];
  const s = def?.armor?.enragedSpeed ?? def?.speed;
  if (!s || !base) return "1";
  return (s / base).toFixed(1);
}

/** One plant card: the packet's own art, plus the two numbers that gate it. */
function plantCard(id) {
  const def = PLANTS[id];
  if (!def) return "";
  return `
    <div class="help-card">
      <span class="hc-art">${plantArt(id)}</span>
      <div class="hc-body">
        <div class="hc-name">${t(`plant.${id}.name`)}</div>
        <div class="hc-stats">
          <span class="hc-cost">${MINI_SUN}${def.cost}</span>
          <span class="hc-cd">${def.recharge}s</span>
        </div>
        <div class="hc-blurb">${t(`plant.${id}.blurb`, plantParams(id))}</div>
      </div>
    </div>`;
}

function zombieRow(id) {
  const def = ZOMBIES[id];
  if (!def) return "";
  const params = { speed: speedFactor(id) };
  const armour = def.armor ? t(`armor.${armorKey(def.armor.name)}`) : null;
  return `
    <div class="hz-row">
      <div class="hz-name">${tZombie(id)}${armour ? `<span class="hz-gear">${armour}</span>` : ""}</div>
      <div class="hz-blurb">${t(`help.zombie.${id}`, params)}</div>
    </div>`;
}

/** "traffic cone" → "cone", the ARMOR_KEY table's vocabulary. */
function armorKey(phrase) {
  const table = {
    "traffic cone": "cone",
    bucket: "bucket",
    helmet: "helmet",
    newspaper: "newspaper",
    "screen door": "screendoor",
  };
  return table[String(phrase ?? "").toLowerCase()] ?? "";
}

const section = (headingKey, body, extra = "") => `
  <section class="help-section">
    <h3>${t(headingKey)}</h3>
    <p>${body}</p>
    ${extra}
  </section>`;

/**
 * Build the whole page. Returns the INNER html of the panel; the Hud wraps it,
 * owns the buttons and the language picker, so this module has no idea how a
 * screen is mounted.
 */
export function renderHelp({ seedSlots }) {
  const waves = Array.isArray(WAVE.counts) ? WAVE.counts.length : 0;
  const params = {
    waves,
    cols: GRID.COLS,
    rows: GRID.ROWS,
    dps: ZOMBIE_DPS,
    slots: seedSlots,
    sunValue: SUN.VALUE,
  };

  const plantGroups = PLANT_GROUPS.map((g) => {
    const cards = g.ids.map(plantCard).join("");
    if (!cards) return "";
    return `
      <div class="help-group">
        <div class="hg-label">${t(`help.group.${g.key}`)}</div>
        <div class="help-cards">${cards}</div>
      </div>`;
  }).join("");

  const zombieRows = ZOMBIE_ORDER.map(zombieRow).join("");

  const controls = [
    ["help.controls.collect", ""],
    ["help.controls.place", ""],
    ["help.controls.drag", ""],
    ["help.controls.shovel", ""],
    ["help.controls.menu", ""],
    ["help.controls.cancel", ""],
  ]
    .map(([k]) => `<li>${t(k)}</li>`)
    .join("");

  return `
    <h1>${t("help.title")}</h1>
    <div class="help-sub">${t("help.sub")}</div>

    <div class="help-scroll">
      <div class="help-top">
        ${section("help.goal.h", t("help.goal.b", params))}
        ${section("help.sun.h", t("help.sun.b", params))}
        ${section("help.controls.h", `<ul class="help-keys">${controls}</ul>`)}
      </div>

      <section class="help-section">
        <h3>${t("help.plants.h")}</h3>
        <p>${t("help.plants.note")}</p>
        ${plantGroups}
      </section>

      <section class="help-section">
        <h3>${t("help.zombies.h")}</h3>
        <p>${t("help.zombies.note", params)}</p>
        <div class="help-zombies">${zombieRows}</div>
      </section>

      ${section("help.mowers.h", t("help.mowers.b", params))}

      ${section(
        "help.opening.h",
        [
          t("help.opening.b1", { ...params, mine: PLANTS.potatomine.cost, wall: PLANTS.wallnut.cost, three: PLANTS.threepeater.cost }),
          t("help.opening.b2", params),
          t("help.opening.b3", params),
        ].map((s) => `<span class="help-step">${s}</span>`).join(""),
      )}
    </div>
  `;
}
