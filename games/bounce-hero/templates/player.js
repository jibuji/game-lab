// every player's body stands out of sight below the crossing and runs their own board (scripts/game.js)
export const player = {
  behavior: ["scripts/game.js"],
  feetPosition: { x: 0, y: 0, z: 16 },
  physics: { body: "character" },
  visible: false,
  tags: ["player"],
};
