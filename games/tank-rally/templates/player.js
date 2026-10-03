// The player body: a character-controller avatar that stands in the world before it takes a tank.
export const player = {
  behavior: ["scripts/humanoid-locomotion.js", "scripts/player.js"],
  feetPosition: { x: 0, y: 2, z: 0 },
  physics: { body: "character" },
  tags: ["player"],
};
