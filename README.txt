THE OXFORD GAME — TESTING PHASE 11.1

CONTENTS
- index.html: Engine Audit 13 game build with developer-only diagnostics enabled only by ?test=1.
- tests.html: regression test runner plus a separate asynchronous AI diagnostics process.
- README.txt: these instructions.

GAME BUILD METADATA
The game build metadata is explicitly set to:
Engine Audit 13 — Phase 11.1 Fully Crossed Benchmark (Progress + Distance Cache)
The test report and downloaded AI diagnostics JSON both read this version from the game itself.

PHASE 11 SCOPE — DIAGNOSTICS ONLY
The supplied Phase 8 regression report recorded 62 tests passed and 0 failed. The Phase 9 runner retains the regression suite separately from the diagnostics process; rerun it after deployment to confirm the paired files still pass in your browser.

Phase 11 retains the Phase 10 diagnostic coverage and adds a fully crossed seat-and-Souvenir full-game benchmark:
- Target stability: records the active objective at consecutive Hard decisions, target changes during a move, and target changes between decisions.
- Zero-step decisions: records whether Hard stayed at an interchange, how many legal candidates were available, whether any positive-step alternatives existed, the best positive-step alternative, and the score gap between that alternative and the selected stay. It also records whether the chosen line differs from the line at the start of the decision.
- Hazard recovery: records Hard's station and line before a hazard, any hazard displacement, distance changes to the active objective and Sheldonian, and carries displacement context forward to Hard's next decision.
- Endgame and rollout diagnostics: adds controlled all-six-Souvenirs-collected positions at central Oxford, Jericho (with blockers), and Boathouse Island. Existing five-step MCTS rollout diagnostics now report the average starting objective distance and average remaining distance using the same unblocked graph-distance measure, plus their difference.

The full-game benchmark runs 360 races: ten seeded batches, each containing all six permutations of Easy, Medium and Hard across seats 1–3 crossed with all six permutations of the three six-station Souvenir sets across those seats. The same three Souvenir sets are generated once per seed and reused across its 36 games. Each bot occupies every seat 12 times per seed, receives each Souvenir set 12 times per seed, and each bot/seat/set combination occurs four times per seed. Results are aggregated by bot, seat, Souvenir set and their cross-tabulation, with individual game records and Hard decision traces retained.

IMPORTANT: NO AI STRATEGY CHANGES
No AI scoring weights, rollout counts, rollout rules, objective rules, or movement strategy have been changed. Phase 11 changes only the diagnostic benchmark arrangement and reporting. Phase 9 added diagnostic fields to the existing test-only trace and records additional values during the same rollout iterations already used to score a move. It does not add rollout iterations or random draws. Normal live gameplay does not request these diagnostic values.

RUNNING THE TESTS
1. Keep index.html, tests.html and README.txt together in the same folder on your hosted site.
2. Replace the previous Phase 8 files with these versions.
3. Open tests.html in Chrome and tap “Run tests + start diagnostics”. Regression tests run immediately; diagnostics start independently in a second hidden game instance.
4. The diagnostics status stays Pending while controlled decision comparisons and 360 full-game races run. This benchmark can take substantially longer than earlier phases. It changes to Ready when the report is complete, or Failed with an error if they cannot finish.
5. The diagnostics panel now shows a live progress bar (completed games / 360), percentage, seed, bot arrangement, Souvenir-set arrangement, latest game outcome, and last update time. It updates after every completed game; the browser yields between games so the page can repaint and remain responsive.
6. Use “Copy test report” for regression results. Use “Download full diagnostics report” once Ready for the combined JSON report.
7. You can also start diagnostics separately without rerunning the regression tests.

For local file testing, browser iframe restrictions may prevent the runner from accessing index.html. Hosting both files on the same origin (for example, GitHub Pages) is recommended.

INTERPRETING THE RESULTS
- Target changes between decisions are not automatically errors: hazards, newly collected Souvenirs, and changes in route accessibility can alter the best objective. Use the preceding hazard context and distance values to distinguish these cases.
- A zero-step choice with positive-step alternatives is a prompt for review, not proof of a bad decision. Check the candidate score gap, line change, interchange status and blocker/hazard context.
- Hazard displacement is separated from the AI's own movement. The next Hard decision includes the displacement event(s) that occurred since its previous decision.
- Rollout distance progress is comparable within each five-step rollout because both endpoints use unblocked graph distance. It is not directly interchangeable with the live blocker-aware distance, and it does not forecast a complete Sheldonian return journey.
- The three controlled endgame positions provide more than one starting context, but they remain snapshots rather than full-game outcomes.
- Ten full-game races remain a small diagnostic sample and do not establish a general win rate.
- Controlled snapshots and full-game simulations are diagnostic observations, not pass/fail judgements of strategic quality.

PHASE 11 FULLY CROSSED BENCHMARK
- For each of ten seeds, generate three fixed six-station Souvenir sets.
- Run all six bot arrangements: E/M/H, E/H/M, M/E/H, M/H/E, H/E/M, H/M/E.
- Cross each bot arrangement with all six set arrangements: 36 games per seed, 360 games total.
- The report validates all 36 combinations per seed and reports bot results by seat, Souvenir set, and seat/set cross-tabulation.
- This is a diagnostic-only change; bot behaviour is unchanged.

PHASE 11.1 PERFORMANCE AND PROGRESS UPDATE
- Added a bounded memoization cache for blocker-aware route distances. Cache keys include origin, destination, current line and the complete sorted blocker layout, so blocker changes cannot reuse stale distances. This is a pure calculation cache: it does not change AI scores or random-number consumption.
- The benchmark reports progress after every completed game and yields to the browser between games. This makes progress visible and allows the page to repaint; the yield itself is not a computation speed-up.
- The cache is intended to reduce repeated route-search work during AI scoring. Actual speed-up depends on how often the same position/blocker layout recurs on the device; no timing claim is made without a browser benchmark.
- The benchmark still runs all 360 games with the same turn limit, AI profiles, rollout counts and diagnostic trace coverage. No AI strategy or game rules have been changed.


THE OXFORD GAME — TESTING PHASE 12

BUILD METADATA
The game reports this build as:
Engine Audit 13 — Phase 12 MCTS Decision Audit (Diagnostics Only)

PHASE 12 SCOPE — DIAGNOSTICS ONLY
Phase 12 investigates why the Hard MCTS bot performs poorly without changing its strategy. It retains the Phase 11.1 fully crossed benchmark: 10 seeds × 6 bot-seat permutations × 6 Souvenir-set permutations = 360 races. The regression tests and asynchronous diagnostics remain separate, and the progress bar continues to update after each completed race.

New Hard decision diagnostics:
- MCTS score decomposition: records the selected candidate's raw rollout mean, immediate-progress contribution, blocker-detour contribution, hazard-search bonus, reopened-blocker bonus, repeat/reversal penalty, stay penalty, pre-scale total and final candidate score. The top four ranked candidates are retained for comparison.
- Selected-versus-alternative ranking: records the selected candidate's rank, the leading candidates, their movement and objective-distance context, and the score gap to the best-ranked option.
- Rollout-versus-observed outcomes: compares each selected rollout's predicted five-step souvenir collection and unblocked-distance progress with what happened across up to the next five Hard decisions in the actual game. This is an indicative comparison, not a controlled replay: opponents, hazards and target changes intervene.
- Non-obstructed zero-step audit: retains every Hard zero-step decision made when the blocker-path analysis did not report an obstruction, including the full candidate list and score breakdowns. This is intended to isolate stay choices that cannot readily be attributed to the current blocker-path obstruction signal.
- Interchange and hazard opportunities: records how many legal candidate landings were interchanges, whether Hard selected an interchange, and whether that move actually triggered the existing line-switch/hazard sequence, including the hazard effect.

The diagnostics instrument the existing production selector and existing rollout iterations. They do not add rollout iterations, change random-number consumption, alter candidate ordering, or change any score term. The score decomposition is assembled from the same values used by the existing score formula. No AI behaviour, game rules, benchmark assignments, seed count, turn limit, or game count has been changed.

RUNNING PHASE 12
1. Upload index.html, tests.html and README.txt together, replacing the Phase 11.1 files.
2. Open tests.html in Chrome and run the regression tests and diagnostics. Diagnostics remain asynchronous and the progress bar reports completed games out of 360.
3. Download the AI diagnostics JSON when the status changes to Ready. The JSON includes the Phase 12 score, rollout, zero-step and interchange audit summaries plus detailed Hard decision traces.
4. The regression suite is unchanged in scope from Phase 11.1; the generated test report reads the build metadata from index.html.

INTERPRETATION NOTES
- A score term's magnitude is not automatically evidence that it is wrongly weighted. Consider its sign, scale and how it changes across the ranked candidates.
- Predicted rollout outcomes and actual next-five-decision outcomes are not perfectly comparable. The latter includes opponent turns, hazards, and changing objectives.
- An interchange landing is only a proxy for hazard opportunity. A hazard is drawn only when the existing line-switch sequence actually runs.
- Zero-step decisions without a reported blocker obstruction are review cases, not automatically mistakes. Check the complete candidate ranking, line, recent-move penalties and rollout estimate.
- The benchmark is diagnostic evidence, not a forecast of human win rates.

PHASE 11.1 CONTENT RETAINED
- Bounded memoization cache for blocker-aware route distances, keyed by origin, destination, line and complete sorted blocker layout.
- Live progress count, percentage, seed, bot permutation, Souvenir-set permutation, latest game outcome and update time.
- Browser yield between games so progress can repaint. The yield itself is not a computation speed-up.
