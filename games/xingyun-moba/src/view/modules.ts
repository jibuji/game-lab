// Module pipeline: staged builder PI (29094) with event-loop yielding Jc
// (29046), plus the sync variant II (29088).
import { qM, type ViewContext, type ViewModule } from "./context";
import type { TerrainStateLike } from "./types";
import type { QualityName } from "./quality";

export function Jc(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof document !== "undefined" && document.hidden && typeof MessageChannel !== "undefined") {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(0);
      return;
    }
    let done = false;
    const finish = (): void => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    requestAnimationFrame(finish);
    window.setTimeout(finish, 50);
  });
}

export type ModuleFactory = ((ctx: ViewContext) => ViewModule) & {
  staged?: (ctx: ViewContext) => Generator<number, ViewModule, void>;
};

// II (29088): synchronous build.
export function II(
  container: HTMLElement,
  state: TerrainStateLike,
  opts: { quality: QualityName; headless?: boolean },
  factories: ModuleFactory[],
): ViewContext {
  const { ctx } = qM(container, state, opts);
  for (const factory of factories) ctx.modules.push(factory(ctx));
  return ctx;
}

// PI (29094): staged async build with progress callbacks.
export async function PI(
  container: HTMLElement,
  state: TerrainStateLike,
  opts: { quality: QualityName; headless?: boolean },
  factories: ModuleFactory[],
  onProgress?: (p: number) => void,
): Promise<ViewContext> {
  const { ctx } = qM(container, state, opts);
  const total = Math.max(1, factories.length);
  let weights = 0;
  const weightList = factories.map((f) => {
    const w = f.staged ? 6 : 1;
    weights += w;
    return w;
  });
  let done = 0;
  onProgress?.(0);
  await Jc();
  for (let i = 0; i < total && i < factories.length && !ctx.isDisposed(); i++) {
    const factory = factories[i];
    const share = weightList[i] / weights;
    if (factory.staged) {
      const gen = factory.staged(ctx);
      for (;;) {
        const r = gen.next();
        if (r.done) {
          ctx.modules.push(r.value);
          break;
        }
        onProgress?.(done + share * Math.min(1, Math.max(0, r.value)));
        await Jc();
        if (ctx.isDisposed()) {
          gen.return(undefined as never);
          break;
        }
      }
    } else {
      ctx.modules.push(factory(ctx));
    }
    done += share;
    onProgress?.(Math.min(1, done));
    await Jc();
  }
  return ctx;
}
