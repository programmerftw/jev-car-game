# Verification guide

The suite tests behavioral invariants, not only implementation details. It does not claim exhaustive coverage of every real-world traffic situation.

| Area | Verified behavior |
| --- | --- |
| Dynamics | Progressive acceleration, drag, finite tire/yaw response, steering slew, bounded stopping distance, no reverse braking, suspension ride height |
| Lane changes | Continuous physical lateral displacement, completion and centering, cooldown, low-speed rejection, target lane bounds |
| Collisions | Front, rear, side, road rail and lane-closure contacts; chassis does not pass through a stopped vehicle |
| IDM traffic | Closing-speed response, zero/negative gap stability, stop/restart, distinct vehicle classes |
| Traffic scenarios | All density spawn clearances, finite/nonnegative velocities, queue growth/release, long queue bumper clearance |
| MOBIL | Incentive to leave slow lanes, rear approach safety, lane reservations, multi-seed merge overlap checks |
| Streaming | Distant despawn, bounded traffic count and deterministic seed replay |
| Decision safety | Unsafe lanes, new cut-ins, red signals, blocked adjacent lanes, low confidence, session/age mismatch |
| Jev transport | Official request and auth format, strict parsing, inconsistent probabilities, 401/403/429/500/529, malformed JSON, timeout, cancellation, Retry-After |
| Scheduler | One in-flight request, event cadence, backoff, stale replies, pause/restart cancellation |
| Server route | Invalid JSON, oversized/extra fields, origin validation, public Host handling, rate limits, secret-free configuration status |
| Lifecycle | Full reset, pause freezes physics, outage preserves traffic while stopping ego, previous-session reply rejection |
| Browser | City load, canvas, outage state, start/pause/resume/restart, controls, narrow layout; opt-in actual Jev driving |

`npm test` runs offline unit/integration/numerical tests and skips the separately authorized real API test. Mocked providers occur only in tests and are labeled. The route and browser outage tests never claim a synthetic response is a real Jev result.

Run `npm run test:live` to exercise the actual TypeSafe adapter with `.env`. Run `JEV_BROWSER_LIVE=1 npm run test:browser` to exercise the complete browser → Next.js → Jev → controller path. These make billable network requests. The regular CI workflow runs the offline tests and browser outage tests without an API key.

`npm run test:driving-live` runs twenty actual decisions through the physical vehicle and traffic. It checks progress and collision count while recording each real model output. This headless test advances one second of physical simulation after each response; the browser test covers asynchronous rendering and the production scheduler. A restricted runner may explicitly set `JEV_LIVE_RELAY_DIR` and deliver actual server responses as numbered files. This test-only relay has no fallback and fails if responses are absent or invalid; it is never part of the app.

For an already running server:

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 npm run test:browser
```

The browser executable can be overridden with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`; otherwise Playwright uses its installed Chromium. Screenshots/traces and the HTML report go into Git-ignored directories. Runtime performance should be checked on the target demonstration machine with high and low graphics and rush-hour traffic.

Restricted environments can explicitly select `PLAYWRIGHT_SINGLE_PROCESS=1`, `PLAYWRIGHT_FILE_RELAY=/path/to/relay`, and `PLAYWRIGHT_PRODUCTION_ARTIFACTS=1`. Single-process tests use separate projects to give each test a fresh browser. Production-artifact mode reads the generated HTML, scripts, styles and model from disk without modifying them. Other HTTP requests await real responses delivered by an authorized external HTTP client. The relay does not synthesize responses, and browser outage tests remain explicitly mocked at the test level. These options are absent from normal CI and production.
