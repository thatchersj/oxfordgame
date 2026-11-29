THE OXFORD GAME — TESTING PHASE 5 BUNDLE

Contents
- index.html: playable game build with the developer test interface enabled only by ?test=1.
- tests.html: separate cumulative automated regression runner (45 tests).

How to run
1. Upload index.html and tests.html together to the same folder on your web host (for example, your GitHub Pages site).
2. Open tests.html in Chrome.
3. Tap “Run all tests”.
4. If any tests fail, tap “Copy test report” and paste the complete report into the Oxford Game project conversation.

Important
- Do not rename index.html unless you also update the iframe src in tests.html.
- Run the tests from the hosted site rather than opening tests.html as a local file; the hidden iframe needs same-origin access to index.html.
- The test runner is separate from the normal game screen. Test-only functions are exposed only when index.html is loaded with ?test=1.
- This phase adds cumulative multiplayer and chained-effect checks. It does not intentionally change game rules or normal gameplay.
