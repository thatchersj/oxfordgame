THE OXFORD GAME — TEST BUNDLE

Files
- index.html: playable game, with a guarded developer test interface.
- tests.html: separate automated test runner.

How to use
1. Keep index.html and tests.html in the same folder.
2. Open tests.html in a modern browser.
3. Press “Run all tests”.
4. Review PASS/FAIL results and any failure details.
5. Open index.html normally to play; the test interface is not enabled in normal play.

Notes
- The test runner currently checks board data, route references, hazard-deck totals, blocker restrictions, zero-step movement, blocked movement, six-based blocker reopening and line distance.
- These are the first deterministic regression tests, not a complete verification of all game behaviour. Turn sequencing, hazards, teleport flows, victory and full browser interaction remain to be covered in later packs.
- Keep the filename index.html unless you also update the iframe src in tests.html.
- The game’s internal build label has been left unchanged; the uploaded source was accepted as the intended latest build despite that label.
