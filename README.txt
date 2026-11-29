THE OXFORD GAME — TESTING PHASE 6.2

CONTENTS
- index.html: Engine Audit 13 game build with developer-only diagnostics enabled only by ?test=1.
- tests.html: separate cumulative regression runner (63 tests).
- README.txt: these instructions.

WHAT PHASE 6.2 CHANGES
- Retains the 62 existing passing regression/AI diagnostic checks, including the corrected AI missed-turn acknowledgement test.
- Replaces the six-round opening-only benchmark with 10 seeded, complete-match head-to-head races, with one Easy, one Medium and one Hard bot in each race (10 complete games per difficulty).
- Each race has three bots of the same difficulty, each with six unique Souvenir destinations. The game is capped at 360 player-turns as a safety limit.
- Records per-game seeds, winner, turns, unfinished reason, player Souvenirs, position, skipped turns, hazards, movement and revisit counts, plus aggregate tier summaries.
- Adds a separate “Download simulation data” button for the detailed JSON results. The ordinary clipboard report includes the aggregate simulation diagnostics.

SIMULATION SCOPE AND LIMITATIONS
The simulation uses the production AI move selector, production reachable-move generator, blocker-aware path-distance calculations, hazard deck definitions/draw order, and AI blocker-selection helpers. It runs complete race loops with seeded dice, blockers, Souvenir collection, missed/extra turns, teleport-style hazard effects and endgame checks.

To run without interactive UI, the simulator resolves hazards and teleport/blocker sequences in a deterministic headless harness. These automatic resolutions model the bot's intended choices; they do not invoke every live UI callback or every live DOM-driven turn transition. Therefore the results are useful comparative diagnostics, but are not yet a byte-for-byte replay of a live browser match and should not be treated as definitive human win rates. In particular, same-tier three-bot races measure consistency within each difficulty, not direct cross-tier head-to-head strength.

No production AI scoring weights, rollout counts or strategic decision rules have been changed. The simulation harness and test runner are test-only additions.

RUNNING THE TESTS
1. Keep index.html, tests.html and README.txt together in the same folder on your hosted site.
2. Replace the prior Phase 6.1 files with these versions.
3. Open tests.html in Chrome and tap “Run all tests”. The suite should report 63 tests. The full-game benchmark runs 30 matches and may take noticeably longer than earlier tests.
4. Use “Copy test report” to copy all test outcomes and aggregate benchmark diagnostics.
5. Use “Download simulation data” to save the per-game JSON report, then share that file if we need to investigate particular matches.

For local file testing, browser iframe restrictions may prevent the runner from accessing index.html. Hosting both files on the same origin (for example, GitHub Pages) is recommended.

A PASS means the diagnostic ran and its invariants held. It does not mean Hard must win every race or that every individual decision is optimal. Read the benchmark details and individual match records when interpreting strategic quality.
