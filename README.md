# Jev Drive — Autonomous City

[![Verify simulator](https://github.com/programmerftw/jev-car-game/actions/workflows/verify.yml/badge.svg)](https://github.com/programmerftw/jev-car-game/actions/workflows/verify.yml)

A browser-based 3D urban driving demonstration. TypeSafe Jev chooses the ego vehicle's actions. Rapier and a dedicated tire-force controller move it. Seeded IDM/MOBIL traffic produces queues and congestion.

![Jev Drive city and monitoring dashboard](docs/images/jev-drive.png)

*Lane closure at 2×, captured in the deterministic browser test. The preview uses test decisions; normal driving requires live Jev responses.*

## Run locally

Requires Node.js 22.12+ and a desktop browser with WebGL 2 and WebAssembly. Hardware acceleration is recommended.

```sh
npm ci
cp .env.example .env
# Set JEV_API_KEY in .env; existing .env files should be preserved.
npm run dev
```

Open http://localhost:3000 and select **Start simulation**. The ego vehicle stays stopped until a real Jev decision arrives. API calls use your TypeSafe account and its limits. Start, pause, resume, restart, five traffic scenarios, simulation speed, three cameras and graphics quality are available. Space toggles pause while focus is outside controls. Switching browser tabs pauses the demo and cancels pending decisions.

The supplied `.env` is loaded by Next.js and is ignored by Git. No credential is included in the browser bundle. Missing credentials, authentication errors, timeouts and rate limits appear in the monitoring panel. There are no simulated AI decisions or fallback models in the application. Traffic continues while the ego vehicle stops safely.

## Demonstrate traffic

- **City flow:** mixed vehicles on Marina Boulevard, a curved three-lane waterfront route with timed signals. Signal distances run from the front bumper to the painted line.
- **Rush hour:** dense traffic queues behind red signals and slower vehicles.
- **Stop & go:** an intermittent obstruction creates braking waves that propagate through the queue and then release.
- **Lane closure:** cones obstruct the right lane and create a merge bottleneck.
- **Brake wave:** temporarily slows a cluster of traffic ahead, making following-distance responses observable.

Changing the scenario restarts the seeded world without changing playback speed. The default seed is 2026. Decision requests normally start one second apart at 0.5×/1× and 750 ms apart at 2× or when hazards change. Requests never overlap in a session. Switching scenarios cancels the old request and preserves minimum spacing and provider retry deadlines. Slow replies are checked against both wall time and simulated travel time.

## Validate

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
# Explicitly opt in to real, potentially billable API calls:
npm run test:live
npm run test:driving-live
JEV_BROWSER_LIVE=1 npm run test:browser
```

`npm test` includes numerical Rapier tests and long traffic simulations. Deterministic network tests are labeled **mocked** and confined to tests. `test:live` uses the actual key and provider. Browser failure tests deliberately intercept the API; the opt-in real browser test does not. A custom Chromium executable can be selected with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. Set `PLAYWRIGHT_BASE_URL` to test an already running server.

## Production

```sh
npm run build
npm start
```

Deploy the Next.js application to a Node-capable host (for example Vercel or a Node container), with the three environment variables configured on the server. This is not a static export. `/api/jev` uses the Node runtime and allows up to 30 seconds of request duration; the upstream timeout is 6 seconds. No database is required. Use Node 22.12 or later. Set `JEV_API_KEY`, `JEV_BASE_URL` and `JEV_MODEL` as server environment variables. Do not prefix the key with `NEXT_PUBLIC_`.

For shared/public hosting, put the demonstration behind authentication and an external request quota. The process-local rate/concurrency guard is designed for one demonstrator; it is not a distributed rate limiter across serverless instances. The browser never chooses the upstream hostname, model, or API key.

## Project map

| Directory | Responsibility |
| --- | --- |
| `app/api/jev` | Server-side validation, credentials, upstream calls |
| `jev` | Documented API adapter, compact state, scheduling, decision validation |
| `engine/physics` | Rapier collisions, tire forces, suspension and steering |
| `engine/traffic` | IDM, MOBIL-inspired lane changes and seeded spawning |
| `engine/controller` | Action execution and deterministic safety braking |
| `engine/world` | Shared road geometry and signals |
| `engine/simulation` | Lifecycle, fixed timestep, metrics and subscriptions |
| `components/game` | Instanced city/traffic, vehicle model, chase camera |
| `tests` | Unit, physical simulation, integration and browser verification |

See [SPEC.md](SPEC.md), [ARCHITECTURE.md](ARCHITECTURE.md), [API_INTEGRATION.md](API_INTEGRATION.md), [SIMULATION.md](SIMULATION.md) and [TESTING.md](TESTING.md). The fastback and traffic are built locally in [VehicleGeometry.ts](components/game/VehicleGeometry.ts) and [TrafficGeometry.ts](components/game/TrafficGeometry.ts).

This is an educational driving simulation with an idealized sensor state and a single boulevard. Cross streets are visual junctions with functioning signals; the ego vehicle follows the boulevard rather than planning turns onto side roads. The physics is a road-constrained bicycle model with spring suspension, not a full multibody tire/deformation simulator. Tests cover specified boundaries and failures; they do not certify real-world autonomous driving safety or guarantee every possible edge case.
