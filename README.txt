THE OXFORD GAME — TESTING PHASE 6

CONTENTS
- index.html: game build with a developer-only diagnostic interface enabled only by ?test=1.
- tests.html: separate cumulative test runner (63 tests).
- README.txt: these instructions.

WHAT PHASE 6 ADDS
Phase 6 adds 18 AI strategy diagnostics to the previous 45 regression tests. It exercises the same production AI move-selection function used by the live bot turn, then reports what the AI chose and how its objective distance changed.

The diagnostics cover:
- Pursuit of unvisited Souvenirs and exclusion of collected destinations.
- Multiple targets, movement length, reversals, repeat visits and interchange line choices.
- Blocker-aware routing, six-based blocker reopening, legal AI blocker placement, missed-turn handling and AI-directed teleports.
- The final Souvenir, return to the Sheldonian, winning opportunities, and an opponent-near-winning scenario.
- Reproducibility with a fixed random seed and a small three-game Easy/Medium/Hard opening benchmark.

IMPORTANT
This is a diagnostic phase only. The production move-selection logic has been factored into a shared function so the test harness can call the exact same selector used during normal bot turns. The scoring weights, rollout count, and live AI decision rules have not been changed. The batch benchmark is deliberately short and hazard-free; it measures early-game decisions, not complete match win rates.

RUNNING THE TESTS
1. Keep index.html, tests.html and README.txt together in the same folder on your hosted site.
2. Replace the prior Phase 5 index.html and tests.html with these versions.
3. Open tests.html in Chrome.
4. Tap “Run all tests”. The suite should report 63 tests.
5. Tap “Copy test report” and paste the full report into the project conversation.

For local file testing, browser iframe restrictions may prevent the runner from accessing index.html. Hosting both files on the same origin (for example, GitHub Pages) is recommended.

The Phase 6 diagnostics intentionally report strategy measurements rather than enforcing a fixed best move in every scenario. Dice, multiple viable routes and situational trade-offs mean that a single exact station is often not the only sensible choice. A PASS means the diagnostic scenario ran and the selected action was valid; read the accompanying DIAGNOSTIC text to judge strategic quality.
