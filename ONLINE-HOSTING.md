# Oxford Game — Four-player online prototype

This release adds private four-seat rooms to the existing PWA. The first player to connect is the room host and runs the authoritative game engine in their browser. Other players connect using the same room code; their game view is synchronised from the host. Player actions are relayed to the host for execution.

## 1. Deploy the room service (Cloudflare)

1. Create a free Cloudflare account at https://dash.cloudflare.com/.
2. Install Node.js (LTS) and Wrangler: `npm install -g wrangler`.
3. From this folder run `wrangler login` and complete the browser login.
4. Deploy the Worker and Durable Object: `wrangler deploy`.
5. Copy the `workers.dev` URL printed by Wrangler.
6. Edit `multiplayer-config.js` and replace the placeholder with `wss://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev` (same hostname as the deployed Worker).
7. Publish the PWA files (including `multiplayer.js` and `multiplayer-config.js`) to your existing HTTPS static host.

The Worker exposes `/health` for a basic deployment check. The room service uses Durable Objects; the included `wrangler.toml` declares the required binding and initial SQLite-class migration.

## 2. Start a four-player game

1. Open the hosted PWA on the first device and choose **Play Online · 4 Players**.
2. Enter a name and choose **Create / Join Room**. Share the displayed six-character room code.
3. The other three players open the same PWA, choose **Play Online · 4 Players**, enter the room code and connect.
4. When all four seats are occupied, the host presses **Start Four-Player Game**.

The online prototype starts with initial blockers placed automatically, avoiding a multi-device setup phase. It uses four human seats and the existing game rules.

## 3. Important prototype limitations

- The room host's browser is the authoritative engine. Keep that browser open for the duration of the game.
- This is a prototype, not a hardened competitive service. There is no account system, identity verification, durable game recovery after host loss, matchmaking, moderation or anti-cheat protection against a malicious host.
- The room currently accepts up to four connections and does not reclaim a seat after a player disconnects. Create a new room if a seat is lost.
- Most normal map and button actions are relayed. Some highly contextual pop-up decisions and transient overlays may need additional integration/testing; this is not yet a claim of fully validated end-to-end multiplayer.
- Before public use, test a complete game with four separate devices, particularly hazard-card choices, blocker sequences, direct-player effects, victory and disconnect handling.

## 4. Local checks

Run `node --check multiplayer.js` and `node --check worker.js`. The game remains playable offline when the online service is not configured.

## 5. Free static hosting for the PWA

The Worker is only the room/signalling service; the PWA itself must also be served over HTTPS. One free option is Cloudflare Pages:

1. In Cloudflare Dashboard open **Workers & Pages → Create → Pages → Upload assets**.
2. Upload the contents of this project folder (not the enclosing ZIP).
3. Give the Pages project a name and deploy.
4. Use the generated `pages.dev` HTTPS URL to open the game on all four devices.

The multiplayer Worker and Pages site are separate deployments. The WebSocket URL belongs in `multiplayer-config.js` before uploading the PWA files.
