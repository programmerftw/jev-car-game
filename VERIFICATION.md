# Verification record

Last updated: 2026-12-20.

## Marina Boulevard update

- TypeScript, ESLint, production build and 78 offline Vitest tests passed. The red-signal tests step Rapier at 0.5×, 1× and 2×, check bumper clearance at rest and require movement after green.
- In paired live `/api/jev` checks with the same clear road and speed of 10 m/s, `jev-1.14.0` chose `ACCELERATE` for a red light 180 m away (363 ms) and `BRAKE` at 20 m (312 ms). These are individual observations, not guarantees about future responses.
- All five production browser tests passed, including a live switch from City flow to Lane closure at 2×. The server cancelled the old session's pending request and logged eight fresh decisions in the new session (281–521 ms). A moving screenshot also exposed a camera/vehicle update-order issue; the simulation now advances before vehicle meshes sample the pose.

## Original implementation

- TypeScript: passed.
- ESLint: passed.
- Vitest: 72 tests passed; the two opt-in live tests are skipped by the offline suite.
- Production Next.js build: passed.
- Clean install with npm 10.9.9: passed. The lockfile includes Sharp's optional WASM dependencies required by npm 10 on Linux; the initial npm 12-generated lockfile omitted them, which was caught by GitHub CI.
- Browser static-asset scan: the configured API key is absent from emitted client assets.
- Actual running Next.js `/api/jev` endpoint: verified against TypeSafe using the supplied server-side key. A clear-road state returned `ACCELERATE` from `jev-1.14.0` in 926 ms. A critical blocked-lane state returned `BRAKE` from the same model in 383 ms. These were real upstream calls, not mocked responses.
- Actual model-to-physics driving test: passed. Twenty real `jev-1.14.0` responses, delivered from the running `/api/jev` endpoint through the explicitly configured test-only file relay, drove the physical car 197.26 m in 20 simulated seconds with zero collisions. All 20 decisions were accepted; mean reported API latency was 371 ms. This run used the medium-traffic scenario and seed 2026.
- Cross-origin rejection: verified against the running server.
- Playwright: all four browser tests passed: lifecycle and outage display, narrow-screen controls, safe stopping after a connected vehicle loses Jev, and actual Jev-controlled browser driving. The live browser run recorded seven actual decisions, 60 m of travel and zero collisions before pausing. Desktop and mobile screenshots were inspected.
- Visual review caught a mobile panel height limit that clipped the monitor. The limit was removed and a regression assertion added.
- Development origin handling: `localhost` and `127.0.0.1` are explicitly allowed by Next.js. A real WebSocket upgrade from `127.0.0.1` returned HTTP 101 after CI exposed the default origin guard blocking initialization at that address.

The sandbox used during implementation blocks Chromium subprocess Mach ports, browser sockets, direct test-runner networking, and writes to the workspace's `.git` path. Browser verification was completed within these restrictions: single-process Chromium with SwiftShader WebGL rendered the unmodified production HTML/chunks loaded from disk; an explicitly configured test-only HTTP relay delivered actual responses from the running Next.js API. The live browser test did not mock Jev. These environment-specific test options do not affect the production application. The normal CI configuration uses ordinary browser networking.

`npm run test:live` could not directly access the network from this restricted runner. The actual server call, headless real-decision driving test, and real browser integration independently verified the provider path instead. The initial verified implementation was published to `programmerftw/jev-car-game` as commit `4e9135c` using an authorized GitHub device login and the standard Git HTTP transport. A local Git bundle preserves the history where the workspace's `.git` directory cannot be written. Current CI results are available in the repository's Actions tab.
