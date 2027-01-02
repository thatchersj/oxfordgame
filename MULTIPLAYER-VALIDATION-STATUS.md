# Oxford Game multiplayer — engineering validation report

## Implemented in this archive

- Replaced the prototype room relay with a Durable Object-managed lobby and room state.
- Four-human / six-total-player limits; host-managed Easy, Medium and Hard bots.
- Host-only bot management and game-name editing; guest readiness (Matriculate) is required before host start.
- Lobby disconnects remove players and compact seats; game disconnects receive a Durable Object 15-second grace period.
- Players who miss the reconnect window become inactive without being removed from the server roster. The game bridge marks their player inactive, removes their map counter, excludes them from occupancy checks, and skips their turn when encountered. Existing blockers remain untouched.
- Token-based reconnect for the same browser; host reconnect resumes a paused game.
- Host disconnect pauses online actions; after the grace period the Worker promotes a connected human, transfers the latest host snapshot and announces the authority change.
- Normal production game bridge starts/restores games without the developer-only test interface.
- Added a focused Node test for lobby readiness, host-only bot management, start validation, snapshot acceptance and the inactive timeout.

## Automated checks run

- `node --check` passed for all root `.js` and `.mjs` files.
- Inline JavaScript extracted from `index.html` passed `node --check`.
- `node tests-multiplayer-worker.mjs` passed.
- The existing `tests-auto.html` and `tests.html?run=1` suites were attempted in headless Chromium, but the browser process did not finish within the execution limits. These runs are inconclusive; neither suite is reported as a pass.

## Important limitations / not verified

- No live Cloudflare Durable Object or multi-device session was available in this local test run. Two-, three- and four-device play, mobile browser reconnect, and live host migration still require deployment and real-device testing.
- The integrated lobby is provided as an online overlay launched from the existing welcome screen, rather than replacing the existing local player-card setup. Local play remains on its existing path. This is a partial departure from the requested fully unified player-card UI.
- Reconnect identity is stored in browser localStorage and is intended for reconnecting in the same browser profile. It is not account authentication.
- Host migration transfers the latest accepted snapshot (normally sent every 350 ms); actions occurring after the last accepted snapshot may be lost. The host is not a server-side authoritative engine, so this remains best-effort migration rather than transactional failover.
- Inactive-player handling is integrated into the main map and turn-selection path. Complex mid-resolution disconnects during modal/hazard/blocker sequences have not been exhaustively exercised by the browser regression suite.
- The server validates membership, readiness and host-only lobby operations, but it does not validate every game-rule action or snapshot semantically. The game host remains trusted for game rules.

Do not treat this as production-hardened multiplayer until the live-device tests above pass.
