THE OXFORD GAME — AUTOMATED TESTING BUNDLE (PHASE 2 REPAIR)

Files
- index.html: playable game with a guarded developer test interface (?test=1)
- tests.html: separate automated test runner

Run
1. Keep index.html and tests.html in the same folder.
2. Serve the folder from the same web origin (for example, your GitHub Pages site),
   or open tests.html in a browser that permits local iframe access.
3. Press “Run all tests”. The runner includes 22 checks.

What was fixed in this revision
The previous test setup removed every body-level fixed overlay when configuring
scenarios. That also deleted permanent game modal elements which the turn-flow
logic needs, causing null classList errors. The game now marks only dynamically
created temporary overlays and clears only those. Permanent modals remain in the
DOM and are hidden/reused normally. Reset uses the same safe cleanup approach.

The test interface is only exposed when the game URL includes ?test=1.
It is not exposed during ordinary play.
