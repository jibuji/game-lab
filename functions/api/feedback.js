/**
 * Feedback → GitHub issues: POST /api/feedback.
 *
 * The games' feedback widget (site/src/feedback/feedback.js) posts JSON
 * here; this function validates it, rate-limits it, and opens an issue in
 * the repo via the GitHub API using a Pages secret.
 *
 * Secret setup (see site/DEPLOY.md § Feedback):
 *   GITHUB_TOKEN — a fine-grained PAT scoped to jibuji/game-lab with
 *                  Issues: Read and write. Production AND preview.
 *   GH_REPO      — optional override, default "jibuji/game-lab".
 *
 * Abuse posture (a public endpoint that creates issues, so): same-origin
 * check on Origin, a honeypot field, a staleness window on the widget's
 * open-time timestamp, hard length caps, and a best-effort per-IP
 * limiter. The limiter lives in isolate memory, so it resets on deploy and
 * is approximate across colos — it is a brake, not a wall.
 */

const DEFAULT_REPO = "jibuji/game-lab";
const GAMES = new Set([
  "spirehold", "zombie-attack", "tank-rally",
  "bounce-hero", "pelican-bike", "cargo-deck", "drift-circuit",
]);
const TYPES = new Set(["bug", "idea"]);
const MSG_MIN = 2;
const MSG_MAX = 2000;
/* ts is a reference, not a gate: the client clock can skew, so only absurd
 * values are refused (older than 1 h, or more than 5 min in the future). */
const TS_MAX_AGE_MS = 60 * 60 * 1000;
const TS_MAX_SKEW_MS = 5 * 60 * 1000;
const RATE_LIMIT = 6;
const RATE_WINDOW_MS = 60 * 60 * 1000;

/** Best-effort per-IP limiter, per isolate. */
const hits = new Map();
let lastSweep = 0;

function rateLimited(ip, now) {
  if (now - lastSweep > RATE_WINDOW_MS) {
    lastSweep = now;
    for (const [k, list] of hits) {
      const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length) hits.set(k, fresh); else hits.delete(k);
    }
  }
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_LIMIT) return true;
  list.push(now);
  hits.set(ip, list);
  return false;
}

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function originAllowed(origin, env) {
  if (!origin) return false;
  let host;
  try { host = new URL(origin).hostname; } catch { return false; }
  if (host === "tot.hk" || host === "www.tot.hk" || host === "game.youme.xin") return true;
  if (host.endsWith(".pages.dev")) return true;
  const extra = String(env.FEEDBACK_ALLOWED_ORIGINS || "").split(",");
  return extra.map((s) => s.trim()).filter(Boolean).includes(host);
}

/* The WAF rate limiting rule lives on the tot.hk zone and cannot cover the
 * pages.dev fallback domain — so the API refuses every host outside the
 * production domains (plus localhost for wrangler dev). On a pages.dev-served
 * page the widget gets 404 and shows its GitHub fallback; scripts lose the
 * zone-bypass. */
function hostAllowed(url) {
  let host;
  try { host = new URL(url).hostname; } catch { return false; }
  return host === "tot.hk" || host === "www.tot.hk" ||
    host === "game.youme.xin" ||
    host === "127.0.0.1" || host === "localhost";
}

const clean = (v, max) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

export async function onRequestPost({ request, env }) {
  if (!env.GITHUB_TOKEN) return json({ ok: false, error: "server" }, 500);
  if (!hostAllowed(request.url)) {
    return json({ ok: false, error: "not_found" }, 404);
  }
  if (!originAllowed(request.headers.get("origin"), env)) {
    return json({ ok: false, error: "forbidden" }, 403);
  }

  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const now = Date.now();
  if (rateLimited(ip, now)) return json({ ok: false, error: "rate_limited" }, 429);

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "bad_request" }, 400); }

  const { game, type, message, ctx, hp, ts } = body || {};
  if (hp) return json({ ok: false, error: "bad_request" }, 400); // honeypot
  if (!GAMES.has(game) || !TYPES.has(type)) return json({ ok: false, error: "bad_request" }, 400);
  const msg = clean(message, MSG_MAX);
  if (msg.length < MSG_MIN) return json({ ok: false, error: "bad_request" }, 400);
  if (typeof ts !== "number" ||
      now - ts > TS_MAX_AGE_MS || ts - now > TS_MAX_SKEW_MS) {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  const context = {
    locale: clean(ctx && ctx.locale, 32),
    url: clean(ctx && ctx.url, 300),
    screen: clean(ctx && ctx.screen, 60),
    ua: clean(ctx && ctx.ua, 300),
  };

  const repo = env.GH_REPO || DEFAULT_REPO;
  const firstLine = msg.split("\n")[0].trim().slice(0, 80) || msg.slice(0, 80);
  const typeLabel = type === "bug" ? "报问题" : "提建议";
  const issue = {
    title: `[${game}] ${typeLabel}：${firstLine}`,
    body: `${msg}\n\n---\n\`\`\`\n` +
      `game:   ${game}\n` +
      `locale: ${context.locale}\n` +
      `url:    ${context.url}\n` +
      `screen: ${context.screen}\n` +
      `ua:     ${context.ua}\n` +
      `time:   ${new Date(now).toISOString()}\n` +
      `\`\`\``,
    labels: ["feedback", `game/${game}`, type === "bug" ? "bug" : "enhancement"],
  };

  const gh = await createIssue(repo, env.GITHUB_TOKEN, issue);
  if (gh.status === 422) {
    // Labels must exist in the repo; retry once without them.
    const { labels, ...bare } = issue;
    const retry = await createIssue(repo, env.GITHUB_TOKEN, bare);
    if (retry.ok) return retry.data;
  }
  if (!gh.ok) return json({ ok: false, error: "server" }, 500);
  return gh.data;
}

async function createIssue(repo, token, issue) {
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "authorization": `Bearer ${token}`,
        "accept": "application/vnd.github+json",
        "content-type": "application/json",
        "user-agent": "game-lab-feedback",
      },
      body: JSON.stringify(issue),
    });
  } catch {
    return { ok: false };
  }
  if (!res.ok) return { ok: false, status: res.status };
  const data = await res.json().catch(() => null);
  if (!data || !data.number || !data.html_url) return { ok: false, status: res.status };
  return {
    ok: true,
    data: json({ ok: true, number: data.number, url: data.html_url }, 200),
  };
}

export async function onRequestGet() {
  return json({ ok: false, error: "method" }, 405);
}
