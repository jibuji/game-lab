// Tank Rally's look: the washed after-storm grade.
// 2026-09-30 buji: 3-4 px blocks were too coarse, the road went unreadable on the phone -> phones lost the pixelate pass.
// 2026-09-30 buji: desktop blurry too. The engine's quality ladder had her desktop at render scale 0.55 x canvas 0.6,
// and a 2 px pixelate on top of that doubled the blockiness. No pixelate pass on any device now: the grade alone.
import { grade } from 'builtin/postfx';
export function look(ctx) {
  // ctx.camera is the chase camera this frame: a post chain needs it, because a renderer has none of
  // its own and a render pass built without one throws inside the first draw.
  return grade(ctx.scene, { exposure: 1.04, saturation: 1.14, contrast: 1.06, temperature: -0.04 }, ctx.camera);
}
