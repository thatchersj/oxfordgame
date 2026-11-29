THE OXFORD GAME — TESTING PHASE 3.1

Files:
- index.html: playable game with a guarded test interface (?test=1)
- tests.html: separate automated test runner

Keep both files in the same folder. Open tests.html in a modern browser.
For best clipboard support, serve both files from the same origin (e.g. GitHub
Pages or a local web server). The runner uses a hidden iframe to load index.html.

Click "Run all tests" to run the cumulative 30-test suite.
Click "Copy test report" to copy the latest complete results, build version,
browser details and failure messages. Paste that report into your ChatGPT
conversation when reporting results.

Phase 4 corrects the Extra Turn assertion to match the game flow: the hazard sets the flag, finishTurn immediately consumes it to grant the same player another roll, and finishing that extra turn advances to the next player. Phase 3 adds deterministic checks for Hazard effects. Some interactive human
choices are tested up to the point where the game presents the choice; the
full choice sequences remain candidates for later browser interaction tests.

The suite is a development aid, not proof that every gameplay combination is
bug-free. Please report any failed test and any unexpected gameplay behaviour.


PHASE 4 ADDITIONS
Seven additional tests exercise blocker and teleport combinations: teleporting onto a blocked station, relocating to a vacated origin, destination reservation, moving one blocker, moving all blockers, and rejection of occupied/already-blocked/Sheldonian destinations. The test-only API includes a guarded teleport helper; it is available only when index.html is opened with ?test=1.
