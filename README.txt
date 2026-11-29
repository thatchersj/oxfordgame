THE OXFORD GAME — TESTING PHASE 8

CONTENTS
- index.html: Engine Audit 13 game build with developer-only diagnostics enabled only by ?test=1.
- tests.html: regression test runner (63 tests) plus a separate asynchronous AI diagnostics process.
- README.txt: these instructions.

GAME BUILD METADATA
The game build metadata is explicitly set to:
Engine Audit 13 — Phase 8 Diagnostic Harness
The test report and downloaded AI diagnostics JSON both read this version from the game itself.

WHAT PHASE 8 ADDS
- Keeps the 63 regression tests independent from the AI diagnostics process.
- Keeps the existing controlled Medium/Hard comparisons and ten seeded full-game races.
- Rotates Easy, Medium and Hard through the three turn-order seats across the ten races. Each tier's Souvenir target set stays attached to that tier.
- Records every Hard decision in the full-game races: active target before and after the move, distance to that target, remaining Souvenirs, chosen station/line/steps, target changes, and immediate outcome.
- Marks the exact turn and station where Hard collects its sixth Souvenir, including collection via hazard-driven teleports, confirms that Sheldonian becomes the active objective, and records each subsequent Hard decision until the race ends.
- Captures the selected Hard candidate's existing MCTS five-step rollout summary: average predicted objectives completed, number of rollouts completing all current objectives, average remaining objective distance, and average raw rollout score.
- Compares those predictions with the actual immediate move outcome. The report explicitly notes that MCTS uses unblocked graph distance for its rollout metric, whereas the live objective-distance trace uses blocker-aware distance; these are not interchangeable measures. Also, the existing five-step rollout begins with the current objective list and does not dynamically replace the last collected Souvenir with Sheldonian mid-rollout. The actual next-turn selector does use Sheldonian once all six Souvenirs are visited; the report therefore treats rollout values as limited estimates, not a forecast of the full return journey.
- Adds seat distribution and aggregate Hard endgame/trace counts to the report.
- Corrects the game build metadata from the Phase 6 label to the Phase 8 Diagnostic Harness label.

IMPORTANT: NO AI STRATEGY CHANGES
No AI scoring weights, rollout counts, rollout rules, objective rules, or movement strategy have been changed. The MCTS rollout function only writes additional summary values when the diagnostics-only argument is supplied. Those values are accumulated during the same rollout iterations already used to score a move; no additional rollout iterations or random draws are introduced. Normal live gameplay does not request these diagnostic values.

RUNNING THE TESTS
1. Keep index.html, tests.html and README.txt together in the same folder on your hosted site.
2. Replace the previous Phase 7.1 files with these versions.
3. Open tests.html in Chrome and tap “Run tests + start diagnostics”. Regression tests run immediately; diagnostics start independently in a second hidden game instance.
4. The diagnostics status stays Pending while controlled decision comparisons and ten full-game races run. It changes to Ready when the report is complete, or Failed with an error if they cannot finish.
5. Use “Copy test report” for the regression results. Use “Download full diagnostics report” once Ready for the combined JSON report.
6. You can also start diagnostics separately without rerunning the regression tests.

For local file testing, browser iframe restrictions may prevent the runner from accessing index.html. Hosting both files on the same origin (for example, GitHub Pages) is recommended.

INTERPRETING THE RESULTS
- Hard's active target is the nearest remaining objective under the blocker-aware distance calculation at that decision point. The report records when that target changes.
- The sixth-Souvenir event is distinct from the later return journey. Inspect the first subsequent Hard decision and its active Sheldonian target to see whether the endgame objective is pursued.
- MCTS prediction fields summarize the existing five-step rollout samples for the selected candidate. They are estimates, not guarantees. The report includes actual immediate results; later trace rows show what happened on subsequent turns.
- MCTS rollout distances are unblocked graph distances. The active-target trace uses blocker-aware distances. Compare them as different diagnostic lenses, not as directly equal values.
- Seat rotation helps identify whether turn order materially affects the earlier results, but ten races remain a small sample and do not establish a general win rate.
- Controlled snapshots and full-game simulations are diagnostic observations, not pass/fail judgements of strategic quality.
