import assert from "node:assert/strict";
import test from "node:test";
import { onRequest } from "../../functions/_middleware.js";

const call = (url, status = 200) =>
  onRequest({
    request: new Request(url),
    next: async () => new Response("ok", { status, headers: { "content-type": "text/html" } }),
  });

test("secondary and legacy hosts 301-redirect to https://tot.hk in one hop", async () => {
  for (const [src, dst] of [
    ["https://www.tot.hk/", "https://tot.hk/"],
    ["https://www.tot.hk/guides/zombie-attack/?from=x", "https://tot.hk/guides/zombie-attack/?from=x"],
    ["https://game.youme.xin/games/tank-rally/", "https://tot.hk/games/tank-rally/"],
    ["https://game-lab-4cg.pages.dev/about", "https://tot.hk/about"],
    ["https://game.youme.xin/games/qq-speed", "https://tot.hk/games/drift-circuit/"],
    ["https://www.tot.hk/privacy.html?a=1", "https://tot.hk/privacy?a=1"],
    ["https://tot.hk/en/about.html", "https://tot.hk/en/about"],
    ["https://tot.hk/en", "https://tot.hk/en/"],
    ["https://tot.hk/games/xingyun-moba/index.html", "https://tot.hk/games/heroes-rise/index.html"],
  ]) {
    const res = await call(src);
    assert.equal(res.status, 301, src);
    assert.equal(res.headers.get("location"), dst, src);
  }
});

test("canonical tot.hk pages pass through untouched", async () => {
  for (const url of [
    "https://tot.hk/",
    "https://tot.hk/en/",
    "https://tot.hk/guides/spirehold/",
    "https://tot.hk/en/guides/spirehold/",
    "https://tot.hk/privacy",
  ]) {
    const res = await call(url);
    assert.equal(res.status, 200, url);
    assert.equal(res.headers.get("x-robots-tag"), null, url);
  }
});

test("preview *.pages.dev deployments stay reachable with X-Robots-Tag: noindex", async () => {
  const res = await call("https://abc12345.game-lab-4cg.pages.dev/guides/");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-robots-tag"), "noindex");
});

test("direct requests to /404 and /404.html return HTTP 404 with noindex", async () => {
  for (const path of ["/404", "/404.html"]) {
    const res = await call(`https://tot.hk${path}`);
    assert.equal(res.status, 404, path);
    assert.equal(res.headers.get("x-robots-tag"), "noindex", path);
  }
  const redirected = await onRequest({
    request: new Request("https://tot.hk/404.html"),
    next: async () => new Response(null, { status: 308, headers: { location: "/404" } }),
    env: { ASSETS: { fetch: async () => new Response("<html>404</html>", { status: 200, headers: { "content-type": "text/html" } }) } },
  });
  assert.equal(redirected.status, 404);
  assert.equal(redirected.headers.get("location"), null);
  assert.equal(redirected.headers.get("x-robots-tag"), "noindex");
  assert.equal(await redirected.text(), "<html>404</html>");

  let forwardedIfNoneMatch = "unset";
  const conditional = await onRequest({
    request: new Request("https://tot.hk/404", { headers: { "if-none-match": '"etag-1"' } }),
    next: async () => new Response(null, { status: 304 }),
    env: {
      ASSETS: {
        fetch: async (req) => {
          forwardedIfNoneMatch = req.headers.get("if-none-match");
          return new Response("<html>404 body</html>", { status: 200, headers: { "content-type": "text/html" } });
        },
      },
    },
  });
  assert.equal(forwardedIfNoneMatch, null, "conditional headers must be stripped so ASSETS returns a full body");
  assert.equal(conditional.status, 404);
  assert.equal(conditional.headers.get("x-robots-tag"), "noindex");
  assert.equal(await conditional.text(), "<html>404 body</html>");
});

test("/api/feedback is never redirected by host middleware", async () => {
  const res = await onRequest({
    request: new Request("https://game-lab-4cg.pages.dev/api/feedback", { method: "POST" }),
    next: async () => new Response('{"ok":false}', { status: 404 }),
  });
  assert.equal(res.status, 404);
});
