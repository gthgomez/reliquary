# Rowan walking comparison

Use a local Node 24 checkout with the Elderhall candidate packs. Run npm ci, then in a POSIX shell:

    RELIQUARY_ELDERHALL_CANDIDATE=1 npm run build:web:test
    python -m http.server 8091 --bind 127.0.0.1 --directory .vercel/output/static

Open http://127.0.0.1:8091/?rowan=compare in a fresh browser profile. Walk normally with motion enabled. Select J · Load V16 and choose k14/game/v16.png from the extracted Study 14 archive. The button shows the active walk first. Switch on the same route through Elderhall and the Grove. Keep the original PNG local. No upload or save mutation is needed to switch. Use localhost via USB port forwarding for a phone. Web Crypto requires a secure context.

This comparison uses the live game's four cardinal directions, 24 displacement slots and 27 × 40 pixel cells. The 18 poses are resampled to J's footprint. Running, reaching, reduced motion and idle remain unchanged. The comparison retains the source bitmap plus touched crops, so do not use it to claim memory savings. Reload to discard it. Never publish this test build.
