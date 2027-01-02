# Oxford Game multiplayer fixes — 2 January 2027

## Fixes

- Exposed `createAdvancingRoutePolicy(mode, options)` through the `OxfordGameTest.aiPolicies` facade. This restores the API used by the three Milestone 3.5.5 route-commitment tests.
- Hardened the multiplayer start handler. It validates the roster and falls back to the latest authoritative lobby roster when an older Worker omits the `roster` field.
- Ensured host identity is updated from the start message before local initialisation, so host and guests take the same game-start path.
- Worker start broadcasts now include `roster`, `hostId`, and `gameName`.
- Extended the Worker test to assert that the start broadcast contains the complete roster and host identity.

## Validation performed

- `node --check` passed for `ai-policies.js`, `multiplayer.js`, `worker.js`, and `tests-multiplayer-worker.mjs`.
- `node tests-multiplayer-worker.mjs` passed both Worker test groups: lobby/readiness/bot/start/snapshot/inactive timeout, and pregame seat release/host migration.
- Direct module check confirmed `createAdvancingRoutePolicy` is exported and constructs both `advance-only` and `advance-threshold` policies.
- Full browser regression suite was not run in a real browser in this environment. The three reported browser failures are addressed at their API boundary, but must still be confirmed by rerunning `tests-auto.html` on the target browser.
- Live multi-device Cloudflare play was not available for this validation pass.

## Deployment note

The client changes must be deployed to Cloudflare Pages and the Worker change must be deployed to Cloudflare Workers. A stale deployed Worker can continue sending the old start message without a roster; the client fallback is included for compatibility, but deploying both updated components is recommended.
