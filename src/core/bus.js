/** Tiny synchronous event bus. Modules talk through this instead of holding refs. */
export class Bus {
  constructor() {
    this.handlers = new Map();
  }

  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event).add(fn);
    return () => this.off(event, fn);
  }

  once(event, fn) {
    const off = this.on(event, (payload) => {
      off();
      fn(payload);
    });
    return off;
  }

  off(event, fn) {
    this.handlers.get(event)?.delete(fn);
  }

  emit(event, payload) {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[bus] handler for "${event}" threw`, err);
      }
    }
  }

  clear() {
    this.handlers.clear();
  }
}

/** Canonical event names, so typos fail loudly at import time. */
export const EV = {
  GAME_START: "game:start",
  GAME_OVER: "game:over",
  GAME_WIN: "game:win",
  GAME_RESTART: "game:restart",

  SUN_CHANGED: "sun:changed",
  SUN_SPAWNED: "sun:spawned",
  SUN_COLLECTED: "sun:collected",

  PLANT_PLANTED: "plant:planted",
  PLANT_REMOVED: "plant:removed",
  PLANT_DAMAGED: "plant:damaged",
  PLANT_DESTROYED: "plant:destroyed",

  ZOMBIE_SPAWNED: "zombie:spawned",
  ZOMBIE_DAMAGED: "zombie:damaged",
  ZOMBIE_ARMOR_BROKEN: "zombie:armorBroken",
  ZOMBIE_EATING: "zombie:eating",
  ZOMBIE_DIED: "zombie:died",
  ZOMBIE_ESCAPED: "zombie:escaped",

  PROJECTILE_FIRED: "projectile:fired",
  PROJECTILE_HIT: "projectile:hit",

  WAVE_START: "wave:start",
  WAVE_CLEARED: "wave:cleared",
  WAVE_HUGE: "wave:huge",
  WAVE_PROGRESS: "wave:progress",

  MOWER_TRIGGERED: "mower:triggered",

  SEED_SELECTED: "ui:seedSelected",
  SEED_DESELECTED: "ui:seedDeselected",
  SHOVEL_TOGGLED: "ui:shovelToggled",
  MESSAGE: "ui:message",

  SFX: "sfx:play",
  SHAKE: "fx:shake",
};

export const bus = new Bus();
