# Jev Autonomous Driver — implementation specification

The source brief is [specs/specs.md](specs/specs.md). This document splits it into independently verifiable subsystems.

1. **Road and world:** shared three-lane coordinate system, gently curved waterfront boulevard, signalized cross streets, streamed deterministic city blocks, local procedural assets and an original fastback.
2. **Physics:** SI units, fixed 60 Hz Rapier rigid bodies, force-based bicycle tire model, steering actuator, yaw inertia, traction circle, drag, rolling resistance, spring/damper suspension, physical collision shapes and road barriers. Rendering interpolates the last two physical poses.
3. **Traffic:** seeded IDM car following, MOBIL-inspired incentive and rear-safety checks, smooth lane trajectories with reservations, distinct vehicle classes, bounded streaming pool. Signals, lane bottlenecks and braking waves create congestion.
4. **Intelligence:** server-only POST /v1/systemone with one documented Choice question and the five requested actions. Compact validated telemetry. Jev is the only high-level ego decision source. One in-flight request, speed-aware cadence, event triggers, cancellation, backoff, lease expiry and session fencing.
5. **Control:** action validation against fresh state, physically steered lane changes, speed servo, safety following envelope, emergency braking. Lost or expired Jev control means a controlled stop. Local interventions have separate labels and logs.
6. **Presentation:** immersive chase camera, city detail, animated wheels/lights, telemetry, Jev probabilities and decision history, traffic presets, speed/camera controls, pause/resume/restart.
7. **Verification:** unit and numerical simulation tests, explicitly mocked failure tests, opt-in real Jev integration, Playwright lifecycle/failure tests, TypeScript, ESLint and production build.

Acceptance requires tests for unsafe front/rear gaps, overlapping lane changes, invalid or stale actions, dropped connections, 429/529 responses, cancellation, late replies after reset, physically bounded steering/braking, deterministic traffic queues and lifecycle state. No test suite is claimed to exhaust every physically possible situation; this remains an educational simulator rather than a road-certified autonomy system.
