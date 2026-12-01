const CANONICAL_HOST = "tot.hk";
const REDIRECT_HOSTS = new Set([
  "www.tot.hk",
  "game.youme.xin",
  "game-lab-4cg.pages.dev",
]);

const LEGACY_GAMES = [
  ["/games/qq-speed", "/games/drift-circuit"],
  ["/games/cf-transport-ship", "/games/cargo-deck"],
  ["/games/xingyun-moba", "/games/heroes-rise"],
];

const CLEAN_HTML_RE = /^\/(?:(en\/)?(about|contact|terms|privacy))\.html$/;
const SLASH_DIRS = new Set(["/en", "/guides", "/en/guides"]);

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  const isApi = url.pathname.startsWith("/api/");

  if (!isApi) {
    let targetPath = url.pathname;

    for (const [oldPrefix, newPrefix] of LEGACY_GAMES) {
      if (targetPath === oldPrefix) {
        targetPath = `${newPrefix}/`;
        break;
      }
      if (targetPath.startsWith(`${oldPrefix}/`)) {
        targetPath = newPrefix + targetPath.slice(oldPrefix.length);
        break;
      }
    }

    const cleanMatch = CLEAN_HTML_RE.exec(targetPath);
    if (cleanMatch) {
      targetPath = `/${cleanMatch[1] ?? ""}${cleanMatch[2]}`;
    } else if (SLASH_DIRS.has(targetPath)) {
      targetPath = `${targetPath}/`;
    }

    const needHostRedirect = REDIRECT_HOSTS.has(host);
    if (needHostRedirect || targetPath !== url.pathname) {
      if (needHostRedirect) {
        url.protocol = "https:";
        url.hostname = CANONICAL_HOST;
        url.port = "";
      }
      url.pathname = targetPath;
      return Response.redirect(url.toString(), 301);
    }
  }

  const res = await context.next();
  const isExplicit404 = url.pathname === "/404" || url.pathname === "/404.html";
  const isPreviewHost = host.endsWith(".pages.dev");

  if (!isExplicit404 && !isPreviewHost) return res;

  const headers = new Headers(res.headers);
  headers.set("X-Robots-Tag", "noindex");
  return new Response(res.body, {
    status: isExplicit404 && res.status === 200 ? 404 : res.status,
    statusText: res.statusText,
    headers,
  });
}
