THE OXFORD GAME — TESTING PHASE 10

CONTENTS
- index.html: Engine Audit 13 game build with developer-only diagnostics enabled only by ?test=1.
- tests.html: regression test runner plus a separate asynchronous AI diagnostics process.
- README.txt: these instructions.

GAME BUILD METADATA
The game build metadata is explicitly set to:
Engine Audit 13 — Phase 10 Matched Six-Permutation Benchmark
The test report and downloaded AI diagnostics JSON both read this version from the game itself.

PHASE 9 SCOPE — DIAGNOSTICS ONLY
The supplied Phase 8 regression report recorded 62 tests passed and 0 failed. The Phase 9 runner retains the regression suite separately from the diagnostics process; rerun it after deployment to confirm the paired files still pass in your browser.

Phase 10 retains the Phase 9 diagnostic coverage and adds a matched six-permutation full-game benchmark:
- Target stability: records the active objective at consecutive Hard decisions, target changes during a move, and target changes between decisions.
- Zero-step decisions: records whether Hard stayed at an interchange, how many legal candidates were available, whether any positive-step alternatives existed, the best positive-step alternative, and the score gap between that alternative and the selected stay. It also records whether the chosen line differs from the line at the start of the decision.
- Hazard recovery: records Hard's station and line before a hazard, any hazard displacement, distance changes to the active objective and Sheldonian, and carries displacement context forward to Hard's next decision.
- Endgame and rollout diagnostics: adds controlled all-six-Souvenirs-collected positions at central Oxford, Jericho (with blockers), and Boathouse Island. Existing five-step MCTS rollout diagnostics now report the average starting objective distance and average remaining distance using the same unblocked graph-distance measure, plus their difference.

The full-game benchmark now runs 60 races: ten seeded batches, each containing all six permutations of Easy, Medium and Hard across seats 1–3. The three six-station Souvenir sets are assigned to seats and remain fixed across the six permutations for each seed. Thus every bot occupies every seat twice and receives each seat Souvenir set twice over the ten-seed benchmark. Results are aggregated by bot, seat and Souvenir set, with individual game records and Hard decision traces retained.

IMPORTANT: NO AI STRATEGY CHANGES
No AI scoring weights, rollout counts, rollout rules, objective rules, or movement strategy have been changed. Phase 10 changes only the diagnostic benchmark arrangement and reporting. Phase 9 adds diagnostic fields to the existing test-only trace and records additional values during the same rollout iterations already used to score a move. It does not add rollout iterations or random draws. Normal live gameplay does not request these diagnostic values.

RUNNING THE TESTS
1. Keep index.html, tests.html and README.txt together in the same folder on your hosted site.
2. Replace the previous Phase 8 files with these versions.
3. Open tests.html in Chrome and tap “Run tests + start diagnostics”. Regression tests run immediately; diagnostics start independently in a second hidden game instance.
4. The diagnostics status stays Pending while controlled decision comparisons and 60 full-game races run. This benchmark can take substantially longer than earlier phases. It changes to Ready when the report is complete, or Failed with an error if they cannot finish.
5. Use “Copy test report” for regression results. Use “Download full diagnostics report” once Ready for the combined JSON report.
6. You can also start diagnostics separately without rerunning the regression tests.

For local file testing, browser iframe restrictions may prevent the runner from accessing index.html. Hosting both files on the same origin (for example, GitHub Pages) is recommended.

INTERPRETING THE RESULTS
- Target changes between decisions are not automatically errors: hazards, newly collected Souvenirs, and changes in route accessibility can alter the best objective. Use the preceding hazard context and distance values to distinguish these cases.
- A zero-step choice with positive-step alternatives is a prompt for review, not proof of a bad decision. Check the candidate score gap, line change, interchange status and blocker/hazard context.
- Hazard displacement is separated from the AI's own movement. The next Hard decision includes the displacement event(s) that occurred since its previous decision.
- Rollout distance progress is comparable within each five-step rollout because both endpoints use unblocked graph distance. It is not directly interchangeable with the live blocker-aware distance, and it does not forecast a complete Sheldonian return journey.
- The three controlled endgame positions provide more than one starting context, but they remain snapshots rather than full-game outcomes.
- Ten full-game races remain a small diagnostic sample and do not establish a general win rate.
- Controlled snapshots and full-game simulations are diagnostic observations, not pass/fail judgements of strategic quality.

PHASE 10 MATCHED BENCHMARK
- For each of ten seeds, the same three six-station Souvenir sets are assigned to seats 1, 2 and 3.
- Run all six bot arrangements: E/M/H, E/H/M, M/E/H, M/H/E, H/E/M, H/M/E.
- The report validates all six arrangements for each seed and reports bot results by seat and Souvenir set.
- This is a diagnostic-only change; bot behaviour is unchanged.
