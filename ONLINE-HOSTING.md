# Oxford Game — online multiplayer

The online mode uses a Cloudflare Worker and Durable Object for room membership, lobby state, readiness, reconnect grace and host election. The first connected human is the game host and runs the authoritative game engine in their browser. Other human clients relay actions to that host and receive synchronised snapshots. This is not server-side game-rule authority.

## 1. Deploy the room service

1. From this folder, run `npx wrangler login` (or the device login flow in Codespaces).
2. Run `npx wrangler deploy`.
3. Check `https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/health` returns `Oxford multiplayer room service is running.`
4. Check `multiplayer-config.js` contains the matching `wss://` Worker hostname.
5. Publish all PWA files in this archive to the existing HTTPS static host. Worker and Pages deployments are separate.

The included `wrangler.toml` declares the `OXFORD_ROOMS` Durable Object binding and SQLite-class migration.

## 2. Create and join a room

1. Open the PWA and choose **Play Online · 4 Players**.
2. The first player leaves the room-code field blank and chooses **Create / Join Room**. Share the displayed room code.
3. Other players enter that code and connect. There can be up to four humans and six total players including bots.
4. Each guest presses **Matriculate**. The button then becomes disabled as **Waiting**.
5. The host can add Easy, Medium or Hard bots, remove bots, and set the shared game name. The host cannot remove a remote human.
6. The host starts the match once at least two players are present and all connected guests are ready.

The existing local game setup remains available separately and is unchanged when online mode is not opened.

## 3. Disconnect and host behaviour

- A human leaving during the lobby is removed immediately and the seat is released.
- During a game, a disconnected human has 15 seconds to reconnect in the same browser profile. Reconnection uses a token stored in that browser's local storage.
- After the grace period, a disconnected player becomes inactive. Their game player record remains in the roster/history; their map counter is hidden, their station no longer blocks blocker placement, and turn selection skips them. Existing blockers are not removed.
- If the host disconnects, online actions pause. The host can reconnect within 15 seconds and resume. Otherwise, the Worker promotes a connected human and sends the latest accepted state snapshot to the new host.

## 4. Validation

Run the local checks from this folder:

```sh
node --check multiplayer.js
node --check worker.js
node tests-multiplayer-worker.mjs
```

`tests-multiplayer-worker.mjs` covers lobby readiness, host-only bot management, start validation, snapshots, inactive timeout, pregame seat release and host migration. Existing browser tests are available at `tests.html` and `tests-auto.html`.

## 5. Known limitations

- The host browser remains authoritative for game rules. The Worker enforces lobby permissions and membership, but does not semantically validate every game action or snapshot.
- Host migration transfers the latest accepted snapshot (normally sent every 350 ms); actions after that snapshot may be lost.
- Reconnect identity is browser-local, not account authentication. Clearing browser storage or switching browser profiles loses the reconnect token.
- The online lobby is currently an overlay launched from the welcome screen, not a complete replacement of the existing local player-card editor.
- Complex mid-resolution hazard, blocker and contextual-player-choice sequences have not been exhaustively exercised in multi-device browser tests.
- A live two-, three- and four-device session against the deployed Cloudflare Worker is still required before production use.
