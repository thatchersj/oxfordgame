# Multiplayer playtest fixes

## Issues addressed

1. **Initial blockers were automatically placed.** Online matches now start in the existing manual `PLACE_BLOCKERS` phase. Each player places their own initial blockers in turn. Local-game setup is unchanged.
2. **Players could see another player's souvenir hand.** During online play the souvenir strip follows the connected local human, not the player whose turn is currently active. Opening another player's inspector is blocked. A player can still inspect their own hand when it is not their turn.
3. **Guest dice roll did not reach the host engine.** Guest clients send a semantic `roll` action. The Worker relays that field and the host invokes the engine's `rollDie()` API after checking the active seat. Turn controls are only enabled for the local player who owns the turn.

## Tests

Run from this folder with Node.js:

```bash
node --test tests-multiplayer-worker.mjs tests-multiplayer-client.mjs
```

The tests cover Worker lobby/action relay and static client integration contracts. They do not replace a live multi-device Cloudflare playtest.
