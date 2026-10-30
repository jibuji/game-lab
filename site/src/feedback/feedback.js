/**
 * game-lab feedback widget — site-level chrome inside the seven games.
 *
 * Injected by site/build.mjs as `/feedback/feedback.js` into every built
 * game page (the same pattern as the AdSense injection). Nothing in the
 * games' own toolchains changes; per-game dev servers simply never load
 * this file, which is the intended degradation.
 *
 * What it mounts:
 *   1. A 44px corner badge, subdued at rest, always available.
 *   2. One extra entry beside whatever "back to game-lab" surface the game
 *      already has: a text link in an intro link row, an icon in an icon
 *      row, or a sibling pill next to the fixed hub pill.
 *
 * The panel is a shadow root, so game CSS and this widget cannot touch
 * each other. It dyes itself with the active game's four role colors from
 * DESIGN.md (field / ink / btn / btn-ink, swapped together — the Whole Set
 * Rule) and reads the shared locale key `gl.locale` with the same
 * resolution order the games use.
 *
 * Submission posts to `/api/feedback` (functions/api/feedback.js), which
 * opens an issue in jibuji/game-lab. When that path fails, the panel falls
 * back to a prefilled github.com issue link.
 */

/* ------------------------------------------------------------------ */
/* Data: the seven games, their dyes, and where their extra entry goes */
/* ------------------------------------------------------------------ */

const GAMES = {
  spirehold: {
    zh: "尖塔要塞", en: "Spirehold", scheme: "dark",
    field: "#12100e", ink: "#f6ecd8", btn: "#e2a23a", btnInk: "#1a1208",
    entry: { pill: 'a[href="https://tot.hk/"]' },
  },
  "zombie-attack": {
    zh: "草坪防守", en: "Zombie Attack", scheme: "dark",
    field: "#143018", ink: "#e7f6d8", btn: "#f2c14e", btnInk: "#1a1408",
    entry: { intro: ".crawl-links" },
  },
  "tank-rally": {
    zh: "坦克拉力", en: "Tank Rally", scheme: "light",
    field: "#d7ecf8", ink: "#102033", btn: "#e4572a", btnInk: "#2a0906",
    entry: { pill: 'a[href="https://tot.hk/"]' },
  },
  "bounce-hero": {
    zh: "弹射小英雄", en: "Bounce Hero", scheme: "light",
    field: "#e7f3f8", ink: "#1b2a38", btn: "#0a5e57", btnInk: "#f4fffd",
    entry: { pill: 'a[href="https://tot.hk/"]' },
  },
  "pelican-bike": {
    zh: "鹈鹕骑单车", en: "Pelican on a Bike", scheme: "light",
    field: "#f6d7b0", ink: "#2a160f", btn: "#b81d32", btnInk: "#fff6f4",
    entry: { intro: ".intro-links", introStyle: "icon-link" },
  },
  "cargo-deck": {
    zh: "货舱甲板", en: "Cargo Deck", scheme: "dark",
    field: "#0c1016", ink: "#f3efe6", btn: "#f5b321", btnInk: "#1a1204",
    entry: { pill: 'a[href="https://tot.hk/"]' },
  },
  "drift-circuit": {
    zh: "漂移环道", en: "Drift Circuit", scheme: "dark",
    field: "#123a72", ink: "#f4f8ff", btn: "#ff5a1f", btnInk: "#1a0a04",
    entry: { intro: "#clinks", introStyle: "icon" },
  },
};

const REPO = "jibuji/game-lab";
const API = "/api/feedback";
const MAX_LEN = 2000;

/* One glyph everywhere: a speech bubble with three dots punched out by
 * fill-rule: evenodd, so the dots read on any ground with currentColor. */
const BUBBLE_PATH =
  "M12 3.2c-5.4 0-9.4 3.35-9.4 7.5 0 2.3 1.2 4.35 3.1 5.7-.08 1.1-.5 2.15-1.35 3.1-.32.36-.05.92.42.87 1.7-.15 3.2-.75 4.3-1.5.92.22 1.9.33 2.93.33 5.4 0 9.4-3.35 9.4-7.5S17.4 3.2 12 3.2z" +
  "M8.1 9.55a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z" +
  "M12 9.55a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z" +
  "M15.9 9.55a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z";

/* ------------------------------------------------------------------ */
/* Locale: same resolution order as the games' i18n modules —          */
/* gl.locale, navigator.languages, navigator.language, "en".           */
/* Any zh* tag is zh.                                                  */
/* ------------------------------------------------------------------ */

function currentLocale() {
  let saved = null;
  try { saved = localStorage.getItem("gl.locale"); } catch { /* private mode */ }
  if (saved === "zh" || saved === "en") return saved;
  const tags = [...(navigator.languages || []), navigator.language || ""];
  for (const tag of tags) {
    if (/^zh\b|^zh-/i.test(tag)) return "zh";
    if (/^en\b|^en-/i.test(tag)) return "en";
  }
  return "en";
}

const STRINGS = {
  zh: {
    badge: "反馈",
    bug: "报问题",
    idea: "提建议",
    phBug: "哪里不对？比如：点了什么、发生了什么、本该发生什么。",
    phIdea: "希望加什么或改什么？越具体越好。",
    ctx: "提交时自动附上：游戏、语言、网址、屏幕大小和浏览器信息。",
    send: "发送反馈",
    sending: "发送中…",
    done: "已收到，谢谢！",
    viewIssue: "查看 issue",
    again: "再写一条",
    back: "返回修改",
    close: "关闭",
    errRate: "提交太频繁了，请过一会儿再试。",
    errInput: "内容好像不完整，改一下再试。",
    errNet: "没发出去，可能是网络问题。",
    copy: "复制反馈内容",
    copied: "已复制",
    copyFail: "复制失败",
    openGithub: "去 GitHub 提交",
    gameLabel: "游戏",
  },
  en: {
    badge: "Feedback",
    bug: "Report a bug",
    idea: "Suggest an idea",
    phBug: "What went wrong? What did you click, what happened, what should have happened?",
    phIdea: "What should be added or changed? The more specific, the better.",
    ctx: "Attached automatically: game, language, page URL, screen size, browser.",
    send: "Send feedback",
    sending: "Sending…",
    done: "Got it — thank you!",
    viewIssue: "View issue",
    again: "Write another",
    back: "Back to edit",
    close: "Close",
    errRate: "Too many submissions — please try again later.",
    errInput: "The content looks incomplete — please adjust and retry.",
    errNet: "Not sent — this may be a network problem.",
    copy: "Copy feedback text",
    copied: "Copied",
    copyFail: "Copy failed",
    openGithub: "Open GitHub instead",
    gameLabel: "Game",
  },
};

/* ------------------------------------------------------------------ */
/* Styles — inside the shadow root, dyed by per-game custom properties */
/* ------------------------------------------------------------------ */

const CSS = `
:host { all: initial; }
* { box-sizing: border-box; margin: 0; padding: 0; }

.badge {
  position: fixed; right: 14px; bottom: 14px; z-index: 2147483000;
  width: 44px; height: 44px; border-radius: 12px;
  display: grid; place-items: center; cursor: pointer;
  background: var(--f); color: var(--i);
  border: 0;
  box-shadow: 0 4px 14px rgb(0 0 0 / 22%);
  opacity: 0.55; transition: opacity 180ms ease;
  font-family: Fredoka, "Noto Sans SC", sans-serif;
}
.badge:hover, .badge:focus-visible { opacity: 1; }
.badge svg { width: 22px; height: 22px; display: block; }
@media (hover: none) { .badge { opacity: 0.8; } }

.panel {
  position: fixed; right: 14px; bottom: 70px; z-index: 2147483000;
  width: min(348px, calc(100vw - 28px));
  background: var(--f); color: var(--i);
  border: 0;
  border-radius: 12px;
  box-shadow: 0 14px 36px rgb(0 0 0 / 32%), 0 3px 10px rgb(0 0 0 / 22%);
  padding: 14px 16px 14px;
  font-family: Fredoka, "Noto Sans SC", sans-serif;
  font-weight: 500; line-height: 1.45;
  transform-origin: 100% 100%;
  animation: fb-in 240ms cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes fb-in { from { opacity: 0; transform: translateY(8px) scale(0.96); } }
.panel.closing { opacity: 0; transform: translateY(6px) scale(0.98);
  transition: opacity 140ms ease, transform 140ms ease; }

::selection { background: var(--b); color: var(--bi); }

.head { display: flex; align-items: flex-start; gap: 8px;
  margin-bottom: 12px; }
.head .t { font-size: 16px; font-weight: 700; line-height: 1.2;
  letter-spacing: -0.01em; }
.head .t small { display: block; font-size: 12.5px; font-weight: 500;
  opacity: 0.68; margin-top: 1px; }
.head .x {
  margin-left: auto; width: 32px; height: 32px; flex: none;
  display: grid; place-items: center; cursor: pointer;
  background: transparent; color: var(--i); border: 0; border-radius: 8px;
  opacity: 0.7; transition: opacity 140ms ease, background 140ms ease;
}
.head .x svg { width: 14px; height: 14px; display: block; }
.head .x:hover, .head .x:focus-visible { opacity: 1;
  background: color-mix(in srgb, var(--i) 10%, transparent); }

.types { display: flex; gap: 4px; padding: 3px; border-radius: 10px;
  background: color-mix(in srgb, var(--i) 14%, var(--f));
  margin-bottom: 10px; }
.types button {
  flex: 1; height: 34px; border: 0; border-radius: 8px; cursor: pointer;
  background: transparent; color: var(--i);
  font: 700 13.5px/1 Fredoka, "Noto Sans SC", sans-serif;
  opacity: 0.72; transition: background 160ms ease, opacity 160ms ease;
}
.types button[aria-checked="true"] {
  background: var(--b); color: var(--bi); opacity: 1; }

textarea {
  width: 100%; min-height: 108px; resize: vertical; display: block;
  background: color-mix(in srgb, var(--i) 14%, var(--f));
  color: var(--i); caret-color: var(--b);
  border: 1px solid color-mix(in srgb, var(--i) 22%, transparent);
  border-radius: 10px; padding: 10px 12px;
  font: 500 14px/1.5 Fredoka, "Noto Sans SC", sans-serif;
  scrollbar-width: thin;
  scrollbar-color: var(--b) transparent;
}
textarea::placeholder { color: color-mix(in srgb, var(--i) 70%, var(--f)); }
textarea:focus { outline: 3px solid var(--b); outline-offset: 3px;
  border-color: transparent; }

.ctx { font-size: 12px; line-height: 1.45; opacity: 0.66;
  margin: 9px 2px 12px; }

.send {
  width: 100%; height: 44px; border: 0; border-radius: 12px; cursor: pointer;
  background: var(--b); color: var(--bi);
  font: 700 15px/1 Fredoka, "Noto Sans SC", sans-serif;
  transition: transform 160ms ease, opacity 160ms ease;
}
.send:hover:not(:disabled) { transform: translateY(-1px); }
.send:disabled { opacity: 0.55; cursor: default; }

/* Error and success replace the body under the ever-present head. */
.alt { display: grid; gap: 10px; }
.alt p { font-size: 13.5px; line-height: 1.5; }
.alt .row { display: flex; gap: 8px; flex-wrap: wrap; }
.alt button, .alt a {
  min-height: 40px; padding: 0 14px; border-radius: 10px; cursor: pointer;
  display: inline-flex; align-items: center; text-decoration: none;
  font: 700 13.5px/1 Fredoka, "Noto Sans SC", sans-serif;
}
.alt button { background: transparent; color: var(--i);
  border: 1px solid color-mix(in srgb, var(--i) 30%, transparent); }
.alt a { background: var(--b); color: var(--bi); border: 0; }
.alt .big { font-size: 15.5px; font-weight: 700; }
.alt .link a { background: transparent; color: var(--b);
  border: 0; padding: 0; min-height: 0; font-size: 13.5px; }

.ghost { background: transparent; border: 0; cursor: pointer;
  color: var(--i); font: 500 13px/1 Fredoka, "Noto Sans SC", sans-serif;
  opacity: 0.7; padding: 4px 2px; text-align: left; }
.ghost:hover { opacity: 1; }

:focus-visible { outline: 3px solid var(--b); outline-offset: 3px; }

@media (max-width: 480px) {
  .panel { right: 10px; left: 10px; bottom: 66px; width: auto; }
  .badge { right: 10px; bottom: 10px; }
}

@media (prefers-reduced-motion: reduce) {
  .panel { animation: none; }
  .panel.closing { opacity: 0; transition: none; }
  .badge, .types button, .head .x, .send { transition: none; }
  .send:hover:not(:disabled) { transform: none; }
}
`;

/* ------------------------------------------------------------------ */
/* Build                                                               */
/* ------------------------------------------------------------------ */

const slug = (location.pathname.match(/\/games\/([^/]+)\/?/) || [])[1];
const game = GAMES[slug];
if (game) mount(game);

function mount(game) {
  injectFonts();

  const host = document.createElement("div");
  host.dataset.glFeedback = "";
  host.style.colorScheme = game.scheme;
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style></style>`;
  const style = root.querySelector("style");

  const t = () => STRINGS[currentLocale()];
  const gameName = () => game[currentLocale()] || game.en;

  /* Dye: the four role colors as custom properties, swapped together. */
  style.textContent = CSS +
    `:host { --f:${game.field}; --i:${game.ink}; --b:${game.btn}; --bi:${game.btnInk}; }`;

  /* --- corner badge -------------------------------------------------- */
  const badge = document.createElement("button");
  badge.className = "badge";
  badge.type = "button";
  badge.setAttribute("aria-label", t().badge);
  badge.setAttribute("aria-haspopup", "dialog");
  badge.innerHTML = bubbleSvg(22);
  root.appendChild(badge);
  document.body.appendChild(host);

  /* --- extra entry beside the game's own back-to-hub surface --------- */
  addIntroEntry(game);

  /* --- panel state ---------------------------------------------------- */
  let panel = null;
  let body = null;
  let ta = null;
  let type = "bug";
  let openedAt = 0;
  let lastFocus = null;
  let outsideClose = null;

  badge.addEventListener("click", () => (panel ? close() : open(badge)));
  /* Debug and test hook. */
  window.glFeedback = { open: () => open(badge), close, game: slug };

  function addIntroEntry(g) {
    if (g.entry.pill) return addPillEntry(g);
    const row = document.querySelector(g.entry.intro);
    if (!row) return;
    const a = document.createElement("a");
    a.href = "#";
    a.addEventListener("click", (e) => { e.preventDefault(); open(a); });
    if (g.entry.introStyle === "icon") {
      a.setAttribute("aria-label", t().badge);
      a.setAttribute("title", t().badge);
      a.innerHTML = bubbleSvg(24);
    } else if (g.entry.introStyle === "icon-link") {
      a.innerHTML = bubbleSvg(16) + `<span>${t().badge}</span>`;
    } else {
      a.textContent = t().badge;
    }
    row.appendChild(a);
  }

  /* Sibling pill beside the fixed hub pill, painted with the pill's own
   * inline style so it belongs to that game at a glance. */
  function addPillEntry(g) {
    const hub = document.querySelector(g.entry.pill);
    if (!hub || !hub.style) return;
    const a = document.createElement("a");
    a.href = "#";
    a.textContent = t().badge;
    a.setAttribute("role", "button");
    a.style.cssText = hub.style.cssText;
    a.style.cursor = "pointer";
    hub.after(a);
    /* Fixed-position pills would stack on the same spot; step ours aside. */
    const r = hub.getBoundingClientRect();
    if (hub.style.left) a.style.left = `${r.right + 6}px`;
    if (hub.style.right) a.style.right = `${Math.max(8, innerWidth - r.left + 6)}px`;
    a.addEventListener("click", (e) => { e.preventDefault(); open(a); });
  }

  function open(invoker) {
    if (panel) return;
    openedAt = Date.now();
    lastFocus = invoker || document.activeElement;
    const s = t();

    panel = document.createElement("div");
    panel.className = "panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", `${s.gameLabel}: ${gameName()}`);
    panel.innerHTML = `
      <div class="head">
        <div class="t">${s.badge}<small>${s.gameLabel}: ${gameName()}</small></div>
        <button type="button" class="x" aria-label="${s.close}">${crossSvg()}</button>
      </div>`;
    body = document.createElement("div");
    panel.appendChild(body);

    panel.querySelector(".x").addEventListener("click", () => close());
    panel.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); return; }
      if (e.key === "Tab") trapFocus(e);
    });
    outsideClose = (e) => {
      if (!e.composedPath().includes(host)) close();
    };
    document.addEventListener("pointerdown", outsideClose, true);

    root.appendChild(panel);
    renderForm();
  }

  function close() {
    if (!panel) return;
    const p = panel;
    panel = null;
    if (outsideClose) document.removeEventListener("pointerdown", outsideClose, true);
    p.classList.add("closing");
    setTimeout(() => p.remove(), 150);
    if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  }

  function trapFocus(e) {
    const els = panel.querySelectorAll("button, textarea, a[href]");
    if (!els.length) return;
    const first = els[0];
    const last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  }

  /* --- views ----------------------------------------------------------- */

  function renderForm() {
    const s = t();
    body.innerHTML = `
      <div class="types" role="radiogroup" aria-label="${s.badge}">
        <button type="button" role="radio" aria-checked="${type === "bug"}" data-type="bug">${s.bug}</button>
        <button type="button" role="radio" aria-checked="${type === "idea"}" data-type="idea">${s.idea}</button>
      </div>
      <textarea maxlength="${MAX_LEN}" placeholder="${type === "bug" ? s.phBug : s.phIdea}"></textarea>
      <p class="ctx">${s.ctx}</p>
      <button type="button" class="send">${s.send}</button>
    `;
    ta = body.querySelector("textarea");
    const send = body.querySelector(".send");
    body.querySelectorAll(".types button").forEach((b) => {
      b.addEventListener("click", () => {
        type = b.dataset.type;
        body.querySelectorAll(".types button").forEach((x) =>
          x.setAttribute("aria-checked", String(x === b)));
        ta.placeholder = type === "bug" ? t().phBug : t().phIdea;
      });
    });
    ta.addEventListener("input", () => { send.disabled = !ta.value.trim(); });
    send.disabled = true;
    send.addEventListener("click", () => submit());
    requestAnimationFrame(() => ta.focus());
  }

  function showDone(data) {
    const s = t();
    body.innerHTML = `
      <div class="alt">
        <p class="big">${s.done}</p>
        <p class="link"><a href="${data.url}" target="_blank" rel="noopener noreferrer">${s.viewIssue} #${data.number}</a></p>
        <button type="button" class="ghost again">${s.again}</button>
      </div>`;
    body.querySelector(".again").addEventListener("click", () => {
      type = "bug";
      renderForm();
    });
  }

  function showError(key, ctx) {
    const s = t();
    const fallback = githubFallbackUrl(ctx);
    body.innerHTML = `
      <div class="alt">
        <p>${s[key]}</p>
        <div class="row">
          <button type="button" class="cp">${s.copy}</button>
          <a href="${fallback}" target="_blank" rel="noopener noreferrer">${s.openGithub}</a>
        </div>
        <button type="button" class="ghost back">${s.back}</button>
      </div>`;
    body.querySelector(".cp").addEventListener("click", async (e) => {
      try {
        await navigator.clipboard.writeText(feedbackText(ctx));
        e.target.textContent = s.copied;
      } catch {
        e.target.textContent = s.copyFail;
      }
    });
    body.querySelector(".back").addEventListener("click", () => renderForm());
  }

  /* --- submit ----------------------------------------------------------- */

  function context() {
    return {
      locale: currentLocale(),
      url: location.href,
      screen: `${innerWidth}x${innerHeight} @${devicePixelRatio}x`,
      ua: navigator.userAgent,
    };
  }

  function contextText(ctx) {
    return [
      `game: ${slug} (${game.zh} / ${game.en})`,
      `locale: ${ctx.locale}`,
      `url: ${ctx.url}`,
      `screen: ${ctx.screen}`,
      `ua: ${ctx.ua}`,
      `time: ${new Date().toISOString()}`,
    ].join("\n");
  }

  function feedbackText(ctx) {
    return `${ta.value.trim()}\n\n---\n${contextText(ctx)}`;
  }

  function githubFallbackUrl(ctx) {
    const message = ta.value.trim();
    const title = encodeURIComponent(`[${slug}] ${type === "bug" ? "bug" : "suggestion"}: ${firstLine(message)}`);
    const bodyEnc = encodeURIComponent(feedbackText(ctx));
    return `https://github.com/${REPO}/issues/new?title=${title}&body=${bodyEnc}&labels=feedback,game/${slug}`;
  }

  async function submit() {
    const s = t();
    const ctx = context();
    const send = body.querySelector(".send");
    send.disabled = true;
    send.textContent = s.sending;

    let res;
    try {
      res = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ game: slug, type, message: ta.value.trim(), ctx, hp: "", ts: openedAt }),
      });
    } catch {
      showError("errNet", ctx);
      return;
    }

    let data = null;
    try { data = await res.json(); } catch { /* non-JSON error body */ }

    if (res.ok && data && data.ok && data.url) {
      showDone(data);
      return;
    }
    const key = res.status === 429 ? "errRate"
      : res.status === 400 ? "errInput"
      : "errNet";
    showError(key, ctx);
  }

  function firstLine(text) {
    const line = text.split("\n")[0].trim();
    return line.length > 80 ? `${line.slice(0, 77)}…` : line || t().badge;
  }

  /* --- helpers ----------------------------------------------------------- */

  function bubbleSvg(size) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
      <path fill="currentColor" fill-rule="evenodd" d="${BUBBLE_PATH}"/></svg>`;
  }

  function crossSvg() {
    return `<svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 5 L15 15 M15 5 L5 15" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" fill="none"/></svg>`;
  }

  /* Self-hosted faces live at the site root and are shared with the hub.
   * @font-face cannot be declared inside a shadow root, so it goes on the
   * document head; if the files are missing (per-game dev), the system
   * stack renders instead. */
  function injectFonts() {
    if (document.querySelector("style[data-gl-feedback-fonts]")) return;
    const el = document.createElement("style");
    el.dataset.glFeedbackFonts = "";
    el.textContent = `
      @font-face { font-family: Fredoka; font-style: normal; font-weight: 500 700;
        font-display: swap; src: url("/fonts/fredoka-latin.woff2") format("woff2");
        unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
      @font-face { font-family: "Noto Sans SC"; font-style: normal; font-weight: 500;
        font-display: swap; src: url("/fonts/noto-sans-sc-500.woff2") format("woff2"); }
      @font-face { font-family: "Noto Sans SC"; font-style: normal; font-weight: 700;
        font-display: swap; src: url("/fonts/noto-sans-sc-700.woff2") format("woff2"); }
    `;
    document.head.appendChild(el);
  }
}
