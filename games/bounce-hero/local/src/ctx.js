import { stepTweens } from "./tween.js";
import { playClip, unlockAudio } from "./audio.js";
import { loadPlayer, savePlayer, sql } from "./store.js";
import { t } from "./i18n/index.js"; // imported for its init side effect: resolves gl.locale before any string is built

export function createCtx() {
  let n = 0;
  const saved = loadPlayer();
  const ctx = {
    objects: new Map(),
    _tweens: [],
    uiListeners: [],
    bursts: [],
    flashes: new Map(),
    highlights: new Map(),
    squashes: new Map(),
    shakes: [],
    screenFlash: null,
    shockwaves: [],
    slowUntil: 0,
    slowScale: 1,
    hitUntil: 0,
    onInput: null,
    self: {
      id: "local",
      isLocal: true,
      isEditor: false,
      displayName: t("player.name"),
      vignette: 0,
      state: { ...saved },
    },
    world: { mode: "play", camera: { aspect: 9 / 16 } },
    now: () => Date.now(),
    random: () => Math.random(),
    log: (...a) => console.warn(...a),
    sql,
    spawn(spec) {
      const id = spec.id || `o${++n}`;
      const obj = {
        id,
        parent: spec.parent || null,
        tags: spec.tags ? [...spec.tags] : [],
        feetPosition: { x: 0, y: 0, z: 0, ...(spec.feetPosition || {}) },
        rotation: { ...(spec.rotation || {}) },
        scale: spec.scale ?? 1,
        visible: spec.visible !== false,
        pivot: spec.pivot || "feet",
        primitive: spec.primitive || null,
        material: spec.material || null,
        sprite: spec.sprite || null,
        vector: spec.vector || null,
        state: spec.state ? { ...spec.state } : {},
        fx: spec.fx || null,
        lifetime: spec.lifetime ?? null,
        castShadow: spec.castShadow !== false,
        _age: 0,
      };
      ctx.objects.set(id, obj);
      if (spec.children) for (const child of spec.children) {
        const cid = ctx.spawn(child);
        ctx.objects.get(cid).parent = id;
      }
      return id;
    },
    getObject(id) { return ctx.objects.get(id) || null; },
    destroy(id) {
      const o = ctx.objects.get(id);
      if (!o) return;
      for (const c of [...ctx.objects.values()]) if (c.parent === id) ctx.destroy(c.id);
      ctx.objects.delete(id);
    },
    query({ tags = [], radius = Infinity, center = { x: 0, y: 0, z: 0 } } = {}) {
      const out = [];
      const r2 = radius * radius;
      for (const o of ctx.objects.values()) {
        if (tags.length && !tags.every((t) => o.tags.includes(t))) continue;
        const p = o.feetPosition;
        const dx = p.x - center.x, dy = p.y - (center.y || 0), dz = p.z - center.z;
        if (dx * dx + dy * dy + dz * dz > r2) continue;
        out.push({ id: o.id });
      }
      return out;
    },
    emit(name, payload) {
      if (name === "playSound" && payload?.clip) playClip(payload.clip, payload);
      else if (name === "uiEvent") for (const fn of ctx.uiListeners) fn(payload.name, payload.payload);
      else if (name === "fx") ctx.bursts.push(payload);
      else if (name === "screenShake" || name === "cameraPunch") { // cameraPunch 是 game.js 里撞英雄的镜头拳，原本没人接
        const amp = Math.min(0.5, (payload.intensity ?? 0.2) * (name === "cameraPunch" ? 0.85 : 1));
        const life = Math.max(0.08, payload.duration ?? 0.2);
        // 连撞合并：0.25s 内已有相近震感就地加强，不叠加新的一条（20 连杀不会抖成筛子）
        const near = ctx.shakes.find((s) => s._t < 0.25 && Math.abs(s.amp0 - amp) < 0.12);
        if (near) { near.amp0 = Math.min(0.5, near.amp0 * 0.75 + amp * 0.45); near.amp = near.amp0; near.life = Math.max(near.life, life); near._t = Math.min(near._t, 0.05); }
        else ctx.shakes.push({ amp0: amp, amp, life, age: 0, _t: 0 });
      }
      else if (name === "screenFlash") ctx.screenFlash = { color: payload.color || "#fff", life: payload.duration ?? 0.2, age: 0, intensity: payload.intensity ?? 0.4 };
      else if (name === "slowMo") {
        // 进出曲线在 timeScale() 里做：快进慢出（60ms 进、240ms 出，smoothstep）
        const now = performance.now(), dur = Math.max(0.05, payload.duration ?? 0.3), s = payload.scale ?? 0.4;
        if (now < ctx.slowUntil) { // 进行中续杯：只许更强的慢速，时长温和延长（防无限子弹时间）
          ctx.slowScale = Math.min(ctx.slowScale, s);
          ctx.slowUntil = Math.max(ctx.slowUntil, Math.min(now + dur * 1000, ctx.slowUntil + dur * 350));
        } else { ctx.slowStart = now; ctx.slowScale = s; ctx.slowUntil = now + dur * 1000; }
      }
      else if (name === "hitstop") {
        // 连撞递减：220ms 内连续命中，每次时长 ×0.82^链长（下限 12ms）；累计冻结硬顶 120ms 防卡死
        const now = performance.now(), dur = payload.duration ?? 0.03;
        ctx._hitChain = now - (ctx._hitLast ?? -1e9) < 220 ? (ctx._hitChain ?? 0) + 1 : 0;
        ctx._hitLast = now;
        const d = Math.max(0.012, dur * Math.pow(0.82, Math.min(ctx._hitChain, 8)));
        ctx.hitUntil = Math.min(Math.max(ctx.hitUntil, now) + d * 1000, now + 120);
      }
      else if (name === "flash" && payload?.target) ctx.flashes.set(payload.target, { color: payload.color || "#fff", until: performance.now() + (payload.duration ?? 0.08) * 1000 });
      else if (name === "squash" && payload?.target) ctx.squashes.set(payload.target, { axis: payload.axis || "y", intensity: payload.intensity ?? 0.2, life: payload.duration ?? 0.12, age: 0 });
      else if (name === "shake" && payload?.target) ctx.squashes.set(payload.target, { axis: "y", intensity: (payload.intensity ?? 0.1) * 0.6, life: payload.duration ?? 0.18, age: 0 }); // 单体抖动：用挤压脉冲近似（渲染层只吃 squash）
      else if (name === "shockwave") ctx.shockwaves.push(payload);
      else if (name === "highlightSet" && payload?.target) ctx.highlights.set(payload.target, payload);
    },
    pushInput(name, data) {
      unlockAudio();
      ctx.onInput?.({ pressed: { [name]: true }, actionData: data == null ? {} : { [name]: data } });
    },
    timeScale() {
      const t = performance.now();
      if (t < ctx.hitUntil) return 0; // 顿帧：完全冻结，冲击感来自「骤停→骤起」
      if (t >= ctx.slowUntil) return 1;
      // 慢动作进出曲线：60ms 快速切入、240ms 平滑切出（smoothstep），比硬切硬恢复跟手
      const IN = 60, OUT = 240;
      let k = 1;
      const tin = t - (ctx.slowStart ?? ctx.slowUntil - 200);
      if (tin < IN) k = Math.max(0, tin) / IN;
      const tout = ctx.slowUntil - t;
      if (tout < OUT) k = Math.min(k, Math.max(0, tout) / OUT);
      k = k * k * (3 - 2 * k);
      return 1 + (ctx.slowScale - 1) * k;
    },
    tick(dt) {
      for (const o of [...ctx.objects.values()]) {
        if (o.lifetime == null) continue;
        o._age += dt;
        if (o._age >= o.lifetime) ctx.destroy(o.id);
      }
      stepTweens(ctx, dt);
      for (const sq of ctx.squashes.values()) sq.age += dt;
      for (const [id, sq] of ctx.squashes) if (sq.age >= sq.life) ctx.squashes.delete(id);
      for (const s of ctx.shakes) {
        s._t += dt; s.age += dt;
        // 衰减包络：8% 快起 + 1.7 次幂衰落。渲染层按 amp*(1-age/life) 线性取值，
        // 这里把 age 重映射成「等效线性进度」，就拿到了非线性衰减（不碰 world.js）
        const u = Math.min(1, s._t / s.life);
        const g = u < 0.08 ? u / 0.08 : Math.pow(1 - (u - 0.08) / 0.92, 1.7);
        s.age = s.life * (1 - g);
        s.amp = s.amp0; // world.js 每帧读 amp，保持等于基准
      }
      ctx.shakes = ctx.shakes.filter((s) => s._t < s.life);
      if (ctx.screenFlash) { ctx.screenFlash.age += dt; if (ctx.screenFlash.age >= ctx.screenFlash.life) ctx.screenFlash = null; }
      savePlayer(ctx.self.state);
    },
  };
  return ctx;
}
