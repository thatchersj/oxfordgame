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


## Remote move confirmation fix — 2 January 2027

- A guest selecting a reachable station now opens the move-confirmation dialog on the guest device.
- The same station selection is sent to the host to stage the authoritative pending move.
- The host-side dialog is hidden while retaining the pending move, so the host is not left with an unclickable popup.
- Guest route selection is sent to the host and applied to the authoritative pending move.
- Guest Confirm/Cancel actions are relayed to the host, which remains responsible for executing the game-state change.
- Added client regression assertions for this interaction path.

Validation: `node --check` passed for `multiplayer.js`, `worker.js`, and the inline game script. Both multiplayer client and Worker test suites passed. Live two-device confirmation still needs playtesting.
