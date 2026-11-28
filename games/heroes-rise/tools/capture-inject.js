// Injected into every page by tools/capture-view.mjs (headless test env
// ONLY). It must never reach real users.
//  - Drops ALL canvas context attributes: on some headless software-GL builds
//    (measured: the full Chrome 131 that puppeteer keeps) WebGL2 context
//    creation fails when the renderer passes tuning attributes.
//  - Counts WebGL draw calls per canvas class into window.__sfCapture so the
//    gate suite can prove the preview/battle canvases really drew.
(() => {
  const origGet = HTMLCanvasElement.prototype.getContext;
  window.__sfCapture = { total: 0, byClass: {} };
  HTMLCanvasElement.prototype.getContext = function (type) {
    const ctx = origGet.call(this, type, undefined);
    const isGl = type === "webgl2" || type === "webgl";
    if (ctx && isGl && !ctx.__sfCaptureTag) {
      ctx.__sfCaptureTag = true;
      const cls = String(this.className || "canvas");
      const bump = () => {
        window.__sfCapture.total++;
        window.__sfCapture.byClass[cls] = (window.__sfCapture.byClass[cls] || 0) + 1;
      };
      const proto = Object.getPrototypeOf(ctx);
      const names = Object.getOwnPropertyNames(proto).filter((k) => k.indexOf("draw") === 0 && typeof ctx[k] === "function");
      for (const name of names) {
        const bound = ctx[name].bind(ctx);
        ctx[name] = (...args) => {
          bump();
          return bound(...args);
        };
      }
    }
    return ctx;
  };
  window.__consoleTail = () => "capture ok";
})();
