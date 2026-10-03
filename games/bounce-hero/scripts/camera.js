// fixed three-quarter top-down eye over the portrait board; widens on a tall phone so the walls always fit
import { cameraPose } from "./lib/board.js";
export function update(ctx, dt) {
  const aspect = ctx.world.camera?.aspect ?? 0.5625;
  const p = cameraPose(aspect);
  if (ctx.self.fov !== p.fov) ctx.self.fov = p.fov;
  ctx.self.feetPosition = p.eye;
  ctx.self.rotation = { lookAt: p.target, include: ["yaw", "pitch"] };
  ctx.self.hideLocalPlayer = true;
}
