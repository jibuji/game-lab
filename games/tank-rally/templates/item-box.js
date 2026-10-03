// A floating ? box (scripts/item-rows.js lays the rows from track.yml itemRows; scripts/item-box.js spins it).
// params.v bumps when the ? glyph geometry changes, so every standing box rebuilds.
export const itemBox = {
  tags: ["item-box"],
  primitive: { kind: "scripted", script: "scripts/item-geo.js", params: { part: "box", size: 1.5, v: 2 } },
  material: { pbr: true },
  castShadow: false,
  behavior: "scripts/item-box.js",
  fx: { script: "fx\npop halo n=1 local at=point().c(.75) size=2.3 sz=$size*flick(.6,.1) col=hdr(.9,1.3,2.6) a=.38 r=sprite(soft-disc,add)" },
};
