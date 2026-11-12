const EASE = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  easeOutCubic: (t) => 1 - (1 - t) ** 3,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3),
  easeOutExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  easeOutBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
};

function getPath(obj, path) {
  let o = obj;
  for (const k of path.split(".")) o = o?.[k];
  return o;
}
function setPath(obj, path, value) {
  const parts = path.split(".");
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    o = o?.[parts[i]];
    if (o === null || typeof o !== "object") return; // 标量中间节点（如 scale 是数字时的 "scale.x"）静默跳过：曾每帧抛错拖死全部 tween
  }
  if (o && typeof o === "object") o[parts[parts.length - 1]] = value;
}
function sample(keys, e) {
  if (keys.length === 1) return keys[0];
  const x = e * (keys.length - 1);
  const i = Math.min(keys.length - 2, Math.floor(x));
  const t = x - i;
  return keys[i] + (keys[i + 1] - keys[i]) * t;
}

export function animate(ctx, target, props, opts = {}) {
  if (!target) return;
  const paths = new Set(Object.keys(props));
  // 同目标同属性只保留一条 tween：后调用替换先调用（数字塔爬升时不会被旧的上升 tween 拽回去；
  // 原来两条 tween 抢写同一路径，旧的后发制人会把值拉回旧目标）
  ctx._tweens = ctx._tweens.filter((tw) => !(tw.target === target && tw.tracks.some((tr) => paths.has(tr.path))));
  const tracks = Object.entries(props).map(([path, value]) => {
    const keys = Array.isArray(value) ? value : null;
    return { path, keys, from: keys ? keys[0] : getPath(target, path), to: keys ? null : value };
  });
  ctx._tweens.push({ target, tracks, t: -(opts.delay || 0), dur: Math.max(0.001, opts.duration ?? 0.3), easing: opts.easing || "linear" });
}

export function stepTweens(ctx, dt) {
  // tween 与游戏同钟：update() 每帧 R.t += dt*speed，at() 按此钟结算；墙钟 tween 会让 2x 时伤害先于飞行物落地
  const sp = ctx.self?.state?.speed || 1;
  ctx._tweens = ctx._tweens.filter((tw) => {
    if (!ctx.objects.has(tw.target.id)) return false;
    tw.t += dt * sp;
    if (tw.t < 0) return true;
    const u = Math.min(1, tw.t / tw.dur);
    const e = (EASE[tw.easing] || EASE.linear)(u);
    for (const tr of tw.tracks) {
      // 关键帧序列也吃 easing（pop 数字的弹出曲线靠它前置爆发）；防越界把 e 夹回 [0,1]
      const v = tr.keys ? sample(tr.keys, Math.max(0, Math.min(1, e))) : (typeof tr.from === "number" ? tr.from + (tr.to - tr.from) * e : tr.to);
      setPath(tw.target, tr.path, v);
    }
    return u < 1;
  });
}
