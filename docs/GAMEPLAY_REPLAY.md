# Gameplay qualification

Use Node 24 and the locked dependencies. From the repository root, run the
following in a disposable checkout. Local candidate packaging is for review.
It never changes the accepted Elderhall digest.

```sh
npm ci
node scripts/build-web.mjs --candidate
node scripts/assert-production-web-shell.mjs
npm run verify:web:runtime
npm run test:gameplay
```

Use Playwright Chromium or set RELIQUARY_QA_CHROMIUM to a compatible executable.
Set RELIQUARY_STATIC_ROOT to a canonical absolute path for an already packaged
build. Choose fresh RELIQUARY_REPLAY_OUTPUT and RELIQUARY_EXPLORATION_EVIDENCE
directories per run. The defaults are under qa-evidence. The two browser
runners use isolated contexts. Do not substitute a real player profile.

## E25 and E27

Two disposable v12 saves from E17 at c714983 provide a pre-pact position and
a Briar Road Emberkit with fixed IVs, skills and identity. The replay checks
decisions and saves in the real game. It does not require browser-test hooks.
The road segment uses encounter suppression until the approach and 0.01 draws
during combat. The four commands must yield the expected HP and status series.
Expected interruptions are specific to this fixture. Engine tests check the
event source. Do not use this sequence to infer natural odds or fairness.

The Grove segment checks reversible review, one pact, the visible closing
lesson and correct wayfinding after a map transition. Repeat with
RELIQUARY_SKIP_VILLAGE_SAVE=1 to isolate the notification path without saving
in town. Run node tests/browser/gameplay-replay.mjs alone to collect a
comparison with an earlier build. An old build with the four known issues
should fail. The report distinguishes a completed journey from a passed check.
The fixture and bundle identifiers, screenshots and outcome fields are more
useful than wall time and exact pixel equality. A changed save schema,
intentional rebalance or copy revision needs independent review of expectations.

## E26

Keep novel labeled pairs out of the repository and away from detector authors.
Freeze the UTF-8 JSON file and its SHA-256 before running the evaluator.
The file contains an array of objects with clean and faulty observations of
the same kind, using the fields in scripts/gameplay-communication.mjs.
Run npm run score:gameplay -- PATH SHA256. Invalid inputs, misses or false
alarms cause a nonzero exit. This tests the generic consistency detector.
The replay adds stricter route-specific positive requirements. Follow-up
checks of disclosed cases are regression results, not fresh blind scores.

## E28

Run node tests/browser/pact-exploration.mjs for discovery on either build.
The scripted and exploratory arms each get 20 touches after Continue. Only
visible reversible inspection actions and declining a pact are permitted.
The game must preserve the initial save throughout. Coverage counts distinct
source, action, destination triples. The npm gate adds --require-coverage
to check all nine candidate transitions. A longer list of visited edges
does not prove higher engagement or whole-game coverage.

## Hollowmere comparison

Use the probe-free PR 106 build at 80a352c as the paired visual reference.
Expect its lesson to fit at 390 × 844 already. Distinguish three remaining
issues from the original four. The history retains the applied duration,
while the decision footer reports remaining turns. Run both replay variants
and compare saved outcomes. Test Grove terrain independently with the natural
starter journeys. Never refresh a release digest from a review run.
