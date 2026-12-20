# Architecture

```mermaid
flowchart LR
  T[Seeded IDM / MOBIL traffic] --> S[Compact state encoder]
  P[Rapier physical ego state] --> S
  S --> Q[One-in-flight scheduler]
  Q --> N[Next.js server route]
  N --> J[TypeSafe Jev System One]
  J --> V[Fresh-state action validator]
  V --> C[Action and trajectory controller]
  C --> G[60 Hz safety braking]
  T --> G
  G --> D[Tire forces / yaw / suspension]
  D --> P
  P --> R[R3F rendering and pose interpolation]
  T --> R
  V --> U[Decision log and 10 Hz dashboard]
  G --> U
```

`SimulationManager` owns the simulation world, deterministic traffic, decision controller, scheduler and subscriptions. It is created only after Rapier initializes. React receives immutable UI snapshots at approximately 10 Hz. R3F reads simulation state directly without pushing every physical step into React.

`SimulationClock.advance` clamps real frame deltas, accumulates time and runs 1/60-second updates with a bounded catch-up budget. Pausing clears the fractional accumulator and invalidates the decision lease. Restart disposes Rapier resources, cancels network work, increments the session generation and resets metrics, vehicle poses, traffic RNG, logs and controller state. Graphics-only settings do not reset simulation state.

The `DrivingState` contract contains SI-unit ego telemetry, nearest front vehicle, both adjacent lane observations, a traffic signal and road obstacle information. No images or full scene data leave the browser. `JevDecision` contains the selected action, all five probabilities, confidence, resolved model and measured latency. A `DecisionRecord` adds state summary, simulation timestamp, acceptance and rejection reason.

`DecisionScheduler` owns a generation token and `AbortController`. A cancelled or old-session request cannot call the controller, even if its transport resolves after cancellation. Only an accepted, fresh response renews the control lease. Latency and backoff use wall time; physical movement uses simulation time. Responses are revalidated for elapsed simulation time as well as wall-clock age, so accelerated playback cannot turn a stale observation into a valid maneuver.

The safety controller can reduce acceleration, reject maneuvers or brake. It cannot invent a new high-level route or issue lane changes. A disconnected Jev connection invalidates progress authority immediately; an expired lease also produces a controlled stop. Completing an already accepted lateral trajectory remains a stabilizing steering operation. Collisions latch a stop until restart.

The scene uses instanced buildings, facade windows, foliage, road details and traffic, with fixed traffic capacity and streamed waterfront chunks. The fastback and traffic meshes are generated once on mount. Camera and car interpolate the same physical pose. Three geometries, textures and Rapier worlds are disposed on replacement/unmount. All assets are local or generated; no asset CDN or external font is required.
