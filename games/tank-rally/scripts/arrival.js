// The world's doorway (world.config.yaml engine.behaviors). Tank Rally's referee (places/main/sim.js)
// hands every player a tank on the grid within a tick of their body being in the place: it keys the
// roster on player.id, so a refresh or rejoin gets its own tank back. Here we only stamp the arrival.
export function onArrive(ctx, player) {
  player.state.arrivedAt = ctx.now();
}

export function onLeave(ctx, player) {
  // the referee keeps the tank RACE.leaveGraceMs for a reconnect, then removes it
}
