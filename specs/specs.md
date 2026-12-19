# PROJECT: JEV AUTONOMOUS DRIVER
## Complete One-Shot Architecture, Specification and Implementation

You are GPT-6 Astra operating as a principal software architect, senior 3D game developer, vehicle dynamics engineer, traffic simulation engineer, graphics programmer, and AI systems integration engineer.

Your assignment is to design, specify, implement, test, and deliver a complete browser-based 3D autonomous urban driving simulator.

This is not a request for a prototype plan, a collection of disconnected code snippets, or a visual mockup.

You must deliver a working, integrated application.

The application must use TypeSafe's Jev System One as its ONLY AI decision-making model.

The central objective is to create a visually appealing, physics-based urban driving simulator in which a single autonomous vehicle is controlled by Jev and all surrounding traffic is controlled by deterministic simulation algorithms.

The browser is the viewing and interaction interface.

The autonomous vehicle must independently navigate through realistic traffic conditions.

---

# PART 1 — PRODUCT DEFINITION

## 1.1 Product vision

Project name: Jev Autonomous Driver.

Build a realistic 3D urban driving simulator that runs directly in a modern desktop browser.

The user opens the application and sees a modern city road with multiple vehicles travelling through it.

One vehicle is designated as the autonomous ego vehicle.

Jev receives structured information about the surrounding driving environment and decides how the ego vehicle should behave.

The vehicle should:
- Accelerate.
- Brake.
- Maintain its current lane.
- Change lanes left.
- Change lanes right.
- Avoid collisions.
- Follow vehicles safely.
- Navigate congestion.
- Respond to changing traffic conditions.

The user should be able to observe all of this through a third-person camera.

This is an autonomous driving simulation, not a conventional racing game.

## 1.2 Non-negotiable architecture decisions

1. Only the ego vehicle is controlled by Jev.
2. All other traffic vehicles use deterministic traffic algorithms.
3. Jev is the only AI model in the application.
4. Do not introduce another LLM or decision model.
5. Do not use AI-generated mock responses in production mode.
6. Do not use a local model as a fallback.
7. Physics, rendering, traffic simulation and AI decision-making must be separate subsystems.
8. The game must continue rendering while Jev API requests are pending.
9. Local deterministic safety enforcement is permitted and mandatory.
10. The application must be usable without a database or additional cloud infrastructure.

---

# PART 2 — TECHNOLOGY STACK

Use the following stack unless an implementation-critical incompatibility is discovered.

### Application
- Next.js with App Router.
- React.
- TypeScript.
- Modern browser APIs.

### 3D
- Three.js.
- React Three Fiber.
- Drei.

### Physics
- Rapier.
- A dedicated road vehicle dynamics controller built on top of the physics engine.

### AI
- Official TypeSafe Jev System One API.
- Official structured decision/classification capabilities.
- No other AI model.

### Styling
- Tailwind CSS.
- A lightweight component system where useful.

### Testing
- Vitest for unit tests.
- Playwright for browser integration tests.

Use compatible stable dependency versions.

Do not invent dependencies or assume incompatible package versions.

Generate the package manifest and lockfile using the available package manager.

Prefer a simple, maintainable architecture.

---

# PART 3 — COMPLETE 3D WORLD

## 3.1 Environment

Create a modern urban city environment with enough visual detail to look like an actual driving simulator.

The world should contain:

- Multi-lane asphalt roads.
- Road intersections.
- Sidewalks.
- Commercial buildings.
- Residential buildings.
- Office buildings.
- Glass office towers.
- Building windows.
- Building facades.
- Streetlights.
- Traffic signs.
- Road signs.
- Traffic signals.
- Lane markings.
- Crosswalks.
- Road dividers.
- Trees.
- Small vegetation.
- Billboards.
- Shops and storefronts.
- Roadside barriers.
- Parked vehicles.
- Curbs and pavements.

Avoid repetitive placeholder geometry.

Buildings must have variations in architecture, height, width, material and facade details.

Implement procedural city generation where practical.

The environment must feel like a coherent city rather than a collection of unrelated objects.

## 3.2 Road geometry

Create a reusable road system.

Initial environment:
- Three or four lanes in the same direction.
- Clearly visible lane boundaries.
- Consistent lane widths.
- Defined road centreline.
- Road shoulder and boundaries.
- Optional median divider.
- Intersections and junctions.
- Some curved road segments.

Road geometry must be consistent with vehicle physics and traffic positioning.

Define lane IDs and world-coordinate transformations.

Do not hardcode lane positions independently in different modules.

## 3.3 Environmental rendering

Implement:
- Daytime sky.
- Directional sunlight.
- Ambient lighting.
- Shadows.
- Appropriate PBR materials.
- Road surface texture.
- Building facade materials.
- Window details.
- Distance fog where useful.
- Ambient occlusion where performance permits.

Use a coherent visual style.

The target should be a polished realistic-looking city environment with moderate graphical complexity.

Avoid expensive effects that unnecessarily reduce performance.

## 3.4 Asset management

Use legitimate 3D assets where appropriate.

Preferred formats:
- GLB.
- GLTF.

Use local project assets rather than relying on unverified external asset URLs.

If external asset acquisition is necessary:
- Check availability.
- Check licensing.
- Document attribution.
- Include a procedural fallback.

The application must still launch if an optional model or texture is missing.

Never leave broken asset references in the final application.

---

# PART 4 — VEHICLE SYSTEM

## 4.1 Ego vehicle

Create one visually identifiable passenger car.

It must have:
- Four wheels.
- Vehicle body.
- Windows.
- Front lights.
- Rear lights.
- Brake lights.
- Visible wheels.
- Wheel rotation.
- Steering animation.
- Appropriate vehicle dimensions.

The ego vehicle should look visually different from other traffic vehicles.

Use a suitable GLB/GLTF vehicle asset.

Include a procedural fallback.

## 4.2 Vehicle dynamics

Do not implement vehicle movement as simple coordinate interpolation.

Build an actual road vehicle dynamics controller.

Use Rapier for rigid-body physics and collision handling, with an appropriate vehicle dynamics implementation.

Implement:

- Vehicle mass.
- Longitudinal velocity.
- Lateral velocity.
- Acceleration.
- Braking.
- Steering.
- Yaw.
- Vehicle inertia.
- Rolling resistance.
- Aerodynamic drag.
- Tire grip approximation.
- Suspension approximation.
- Wheel rotation.
- Steering angle.
- Traction limitations.
- Braking force.

Use appropriate equations and physically meaningful units.

Define reasonable vehicle parameters.

The vehicle should have smooth and believable driving behaviour.

## 4.3 Steering and lane changes

Lane changes must be physically believable.

When Jev requests a lane change:
1. Validate the target lane.
2. Determine whether sufficient clearance exists.
3. Calculate the desired lateral trajectory.
4. Apply steering input.
5. Apply lateral dynamics.
6. Maintain appropriate longitudinal speed.
7. Complete the lane change.
8. Return to lane-centering control.

Never teleport the vehicle between lanes.

Prevent abrupt lateral movement.

Ensure the vehicle does not cross lane boundaries unintentionally.

## 4.4 Longitudinal control

Implement realistic acceleration and braking.

The ego vehicle should:
- Accelerate progressively.
- Reduce speed when approaching slower vehicles.
- Maintain a safe following distance.
- Brake based on closing speed.
- Avoid unnecessary hard braking.
- Resume acceleration when conditions permit.

Use a deterministic controller to translate Jev's high-level action into actual throttle and brake inputs.

## 4.5 Collision detection

Detect:
- Front collisions.
- Rear collisions.
- Side collisions.
- Lane-change collisions.
- Static-object collisions.

Use appropriate collision shapes and vehicle dimensions.

Implement emergency braking and safe manoeuvre rejection.

Track collision events.

Do not let the ego vehicle pass through surrounding vehicles.

---

# PART 5 — TRAFFIC SIMULATION

This section is critical.

Surrounding vehicles must behave like independent traffic participants.

They must not be controlled by Jev.

## 5.1 Traffic vehicle types

Include:
- Hatchbacks.
- Sedans.
- SUVs.
- Buses.
- Trucks.

Different types should have different:
- Dimensions.
- Maximum speeds.
- Acceleration.
- Braking characteristics.
- Following distances.

Reuse vehicle models and geometry efficiently.

## 5.2 Car-following behaviour

Implement the Intelligent Driver Model (IDM) or a suitable deterministic equivalent.

Traffic vehicles must:
- Maintain safe following distance.
- Accelerate when road space becomes available.
- Decelerate behind slower vehicles.
- Stop when necessary.
- Resume when traffic moves.
- Avoid collisions.

## 5.3 Lane-changing behaviour

Implement a MOBIL-inspired deterministic lane-changing system.

Traffic vehicles should consider:
- Current lane congestion.
- Target lane space.
- Relative vehicle speeds.
- Rear vehicle safety.
- Available front clearance.

Avoid unrealistic simultaneous lane changes.

Use configurable safety thresholds.

## 5.4 Congestion generation

The simulator must visibly demonstrate traffic jams.

Support:
- Light traffic.
- Medium traffic.
- Heavy traffic.
- Stop-and-go traffic.
- Lane-specific congestion.
- Traffic bottlenecks.
- Sudden slowdowns.

Traffic should move naturally rather than all vehicles moving at identical speeds.

## 5.5 Traffic spawning

Implement a traffic manager.

Responsibilities:
- Spawn vehicles ahead of the ego vehicle.
- Maintain suitable traffic density.
- Prevent spawn collisions.
- Despawn distant vehicles.
- Reuse vehicle instances where possible.
- Maintain stable performance.

Use configurable vehicle limits.

Traffic generation must remain deterministic when a random seed is supplied.

---

# PART 6 — JEV SYSTEM ONE

This is the central intelligence component.

Jev must make every high-level autonomous driving decision for the ego vehicle.

## 6.1 API verification

Before implementation, inspect official TypeSafe Jev documentation.

Verify:
- API endpoint.
- Authentication.
- Request format.
- Response format.
- Supported structured decision types.
- Choice/classification capabilities.
- Probability/confidence fields, if supported.
- Request limits.
- Concurrency constraints.
- Error responses.
- SDK availability.

Do not fabricate API methods or request fields.

Use the official supported integration mechanism.

If a capability cannot be verified, document the uncertainty and implement a clean adapter boundary.

Never silently substitute another model.

## 6.2 Server-side integration

All Jev API requests must go through a Next.js server-side endpoint.

Store credentials in environment variables.

Example:

JEV_API_KEY=

Never expose API credentials to client-side JavaScript.

Implement:
- Authentication handling.
- Request validation.
- Typed responses.
- Timeouts.
- Error handling.
- Rate-limit handling.
- Structured logging.
- Request cancellation where appropriate.

## 6.3 Action classification

Define these high-level actions:

ACCELERATE
MAINTAIN
BRAKE
CHANGE_LANE_LEFT
CHANGE_LANE_RIGHT

Use Jev's actual supported structured decision schema.

Define unambiguous semantics for each action.

If the official API supports parallel classification questions, evaluate whether combining them into a single coherent action is preferable.

Avoid unnecessary independent questions that could return contradictory commands.

## 6.4 Input state

Create a compact state encoder.

It should provide:

### Ego vehicle
- Current lane.
- Speed.
- Acceleration.
- Heading.
- Current steering angle.
- Target speed.

### Front vehicle
- Distance.
- Relative speed.
- Time to collision.
- Braking status.

### Left lane
- Availability.
- Front clearance.
- Rear clearance.
- Relative speeds.
- Safety information.

### Right lane
- Availability.
- Front clearance.
- Rear clearance.
- Relative speeds.
- Safety information.

### Environment
- Traffic density.
- Road curvature.
- Road boundaries.
- Speed limit.
- Upcoming junctions.
- Obstacles.

Do not send screenshots or complete 3D scene data.

Send only information required for decision-making.

## 6.5 Decision frequency

Initial target: one decision every 500–1000 milliseconds, adjusted according to measured API latency and traffic conditions.

Support event-triggered decisions.

Examples:
- A vehicle ahead slows down.
- A lane becomes available.
- A vehicle enters the safety zone.
- The current lane becomes congested.
- A lane change completes.

Use asynchronous requests.

The game must never wait for Jev before rendering another frame.

Implement a decision scheduler that prevents uncontrolled overlapping requests.

Handle stale responses.

Never execute a decision if the relevant traffic state has changed enough to make it invalid.

## 6.6 Decision logging

Store recent decision records in memory.

Each record should include:
- Timestamp.
- Decision.
- Relevant state summary.
- API latency.
- Confidence/probability when supported.
- Execution result.
- Rejection reason, if applicable.

Display recent decisions in the browser.

---

# PART 7 — AUTONOMOUS VEHICLE CONTROL

Implement a dedicated decision controller.

The architecture must be:

Traffic state
→ State encoder
→ Jev API
→ Decision validation
→ Safety controller
→ Vehicle dynamics controller
→ Physics engine.

Jev must never directly manipulate physics objects.

## 7.1 Safety validation

Before executing any Jev decision:

- Check lane availability.
- Check front clearance.
- Check rear clearance.
- Check collision risk.
- Check road boundaries.
- Check whether a lane change is already in progress.
- Check whether the decision is stale.
- Check whether the vehicle can physically execute the action.

Reject unsafe actions.

## 7.2 Emergency behaviour

If collision risk becomes critical, apply deterministic emergency braking.

This is a safety mechanism, not a second AI model.

When Jev is unavailable:
- Maintain safe vehicle behaviour.
- Avoid unnecessary lane changes.
- Brake if required.
- Retry requests using controlled backoff.
- Display the API connection problem.

Never label local safety actions as Jev decisions.

## 7.3 Decision continuity

Prevent the vehicle from switching direction repeatedly due to inconsistent decisions.

Implement:
- Lane-change cooldown.
- Decision hysteresis where appropriate.
- Minimum action duration.
- State validation.
- Smooth transition between actions.

Avoid making these restrictions so aggressive that the car becomes unresponsive.

---

# PART 8 — CAMERA AND PRESENTATION

## 8.1 Main camera

Implement a third-person chase camera.

Requirements:
- Follows the ego vehicle.
- Smooth interpolation.
- Appropriate distance.
- Slight look-ahead.
- Stable during lane changes.
- Avoids obvious clipping.
- Keeps nearby traffic visible.

## 8.2 Additional camera modes

Optional:
- Elevated chase.
- First-person cockpit.
- Fixed roadside camera.

Third-person chase must be the default.

## 8.3 Driving atmosphere

Add:
- Subtle camera movement.
- Wheel rotation.
- Brake-light changes.
- Steering animation.
- Vehicle shadows.
- Environmental depth.
- Smooth motion.

The result should feel like watching an autonomous vehicle drive through a real city.

---

# PART 9 — USER INTERFACE

The application must have a clean and immersive interface.

The 3D simulation should occupy most of the screen.

Use a restrained dark UI with modern typography.

## 9.1 Main dashboard

Display:
- Vehicle speed.
- Current lane.
- Distance travelled.
- Simulation time.
- Traffic density.
- Collision count.
- Jev connection status.
- Current Jev action.

## 9.2 Jev monitoring panel

Include:
- Latest action.
- API latency.
- Confidence when supported.
- Decision count.
- Rejected decisions.
- Recent decision history.
- API availability.

Clearly distinguish:
- Jev decisions.
- Locally executed safety interventions.

## 9.3 Simulation controls

Provide:
- Start.
- Pause.
- Resume.
- Restart.
- Change traffic density.
- Change simulation speed.
- Camera mode selection.
- Dashboard visibility.

Do not make manual driving the primary interaction.

The default experience must be autonomous.

---

# PART 10 — SIMULATION ENGINE

Create a clear simulation lifecycle.

Use a fixed physics timestep with an accumulator.

Separate:
- Physics updates.
- Traffic updates.
- Decision scheduling.
- Rendering.
- UI updates.

Do not make physics dependent on display refresh rate.

Use appropriate interpolation for rendering.

Avoid updating React state every physics frame.

Use efficient refs or dedicated state stores for frequently changing simulation values.

Implement pause and resume correctly.

Restarting should reset the complete simulation state, including:
- Vehicle position.
- Physics state.
- Traffic state.
- Decision state.
- Simulation metrics.
- Pending request identifiers.

Ensure late API responses from previous simulation sessions cannot affect the restarted session.

---

# PART 11 — PERFORMANCE

Target approximately 60 FPS on reasonably capable desktop hardware.

Implement:
- Instanced rendering.
- Object pooling.
- Geometry reuse.
- Material reuse.
- Frustum culling.
- Efficient shadows.
- Controlled traffic counts.
- Resource cleanup.
- Appropriate level of detail.

Provide graphics quality settings if useful.

Test with multiple traffic densities.

Avoid unnecessary network requests.

Avoid unnecessary React rendering.

The game must remain responsive during Jev API calls.

---

# PART 12 — PROJECT STRUCTURE

Design a clean, maintainable folder structure.

Suggested structure:

jev-autonomous-driver/
  app/
    api/
      jev/
        route.ts
    page.tsx
    layout.tsx
    globals.css

  components/
    game/
      GameCanvas.tsx
      GameScene.tsx
      CityEnvironment.tsx
      RoadNetwork.tsx
      TrafficManager.tsx
      TrafficVehicle.tsx
      EgoVehicle.tsx
      FollowCamera.tsx

    dashboard/
      SimulationHUD.tsx
      JevMonitor.tsx
      DecisionHistory.tsx
      SimulationControls.tsx

  engine/
    physics/
      PhysicsWorld.ts
      VehicleDynamics.ts
      CollisionSystem.ts

    traffic/
      TrafficSimulation.ts
      IDMController.ts
      LaneChangeController.ts
      TrafficSpawner.ts

    world/
      RoadNetwork.ts
      LaneSystem.ts
      CityGenerator.ts

    controller/
      EgoVehicleController.ts
      SafetyController.ts
      ActionExecutor.ts

    simulation/
      SimulationManager.ts
      SimulationClock.ts
      SimulationState.ts

  jev/
    JevClient.ts
    JevAdapter.ts
    JevDecisionSchema.ts
    StateEncoder.ts
    DecisionScheduler.ts
    DecisionValidator.ts
    DecisionLogger.ts

  types/
    vehicle.ts
    traffic.ts
    simulation.ts
    decisions.ts

  config/
    physics.ts
    traffic.ts
    graphics.ts

  public/
    models/
    textures/
    environment/

  tests/
    unit/
    integration/
    simulation/

  SPEC.md
  README.md
  .env.example
  package.json
  tsconfig.json

Adjust the structure when necessary, but preserve clear separation of concerns.

---

# PART 13 — TESTING

Implement tests for:

### Physics
- Acceleration.
- Braking.
- Steering.
- Lane changes.
- Collision detection.
- Vehicle boundaries.

### Traffic
- Car following.
- Congestion.
- Lane changes.
- Traffic spawning.
- Traffic despawning.

### Jev
- Request formation.
- Response parsing.
- Invalid decisions.
- API timeouts.
- Rate limiting.
- Stale responses.
- Request cancellation.
- Session restart.

### Safety
- Blocked target lane.
- Unsafe rear clearance.
- Critical front collision risk.
- Invalid action.
- Emergency braking.

### Browser
- Initial load.
- Simulation start.
- Pause.
- Resume.
- Restart.
- Dashboard rendering.
- API failure display.

Do not rely exclusively on mocked Jev responses for integration testing.

Use mocks only for deterministic automated tests, and explicitly label those tests as mocked.

Provide a real API integration test that can be run using an authorized API key.

---

# PART 14 — CONFIGURATION

Create centralized configuration for:

- Vehicle mass.
- Maximum speed.
- Acceleration.
- Braking.
- Steering.
- Lane width.
- Traffic density.
- Vehicle count.
- IDM parameters.
- Lane-changing parameters.
- Physics timestep.
- Jev decision interval.
- API timeout.
- Retry policy.
- Rendering quality.

Avoid scattering unexplained magic numbers throughout the codebase.

Document important configuration values.

---

# PART 15 — DEPLOYMENT

Provide:

- Local installation instructions.
- Environment variable setup.
- Development command.
- Production build command.
- Production startup command.
- Jev API configuration.
- Browser requirements.
- Deployment instructions.

Use a deployment architecture compatible with the chosen hosting provider.

Ensure the server-side Jev API endpoint works in production.

Document that deployment platforms must support the required API request duration and runtime characteristics.

The simulation should run in the browser, while Jev requests are processed server-side.

No database is required for the initial version.

---

# PART 16 — DOCUMENTATION

Generate:

1. SPEC.md — complete technical specification.
2. README.md — project setup and usage.
3. ARCHITECTURE.md — system architecture and data flow.
4. API_INTEGRATION.md — Jev integration details.
5. SIMULATION.md — physics and traffic algorithms.
6. .env.example — required environment variables.

Include Mermaid architecture diagrams.

Document all major interfaces.

Document the official Jev API assumptions and verified request/response structures.

---

# PART 17 — EXECUTION INSTRUCTIONS

You must actually implement the application, not stop after producing the specification.

Follow this order:

1. Inspect the existing repository and environment.
2. Verify official Jev API documentation.
3. Establish the project architecture.
4. Generate SPEC.md.
5. Implement the Next.js application.
6. Implement the 3D environment.
7. Implement vehicle physics.
8. Implement traffic simulation.
9. Implement Jev integration.
10. Implement autonomous control.
11. Implement the monitoring dashboard.
12. Implement tests.
13. Run TypeScript checks.
14. Run linting.
15. Run automated tests.
16. Run a production build.
17. Fix errors rather than merely documenting them.
18. Verify the browser experience where browser tooling is available.
19. Update documentation to reflect the actual implementation.

Do not stop after each phase to ask for permission.

Do not provide pseudocode where working code is required.

Do not leave core features as TODOs.

Do not create empty placeholder components for essential functionality.

If an external dependency, API credential, or asset is unavailable, implement the best complete fallback permitted by the architecture, document the exact limitation, and continue with all independent work.

Do not fabricate successful API integration.

Do not claim tests or builds passed unless they were actually executed.

If a particular task cannot be completed because of an external limitation, explicitly identify it and provide the exact next step needed.

## Final quality requirements

The completed project must:

- Launch successfully.
- Render a visually appealing 3D city.
- Contain moving traffic.
- Demonstrate realistic traffic congestion.
- Have a functioning ego vehicle with meaningful physics.
- Connect to Jev using the verified official API.
- Allow Jev to make autonomous driving decisions.
- Execute decisions through the local physics controller.
- Maintain safe behaviour.
- Show decision information in the browser.
- Continue rendering during API requests.
- Support pause, resume and restart.
- Include documentation and tests.

The primary goal is a visually impressive, technically credible autonomous urban driving simulation.

Do not overengineer the project, but do not compromise the fundamental quality of the driving simulation.

Build the complete application as one cohesive product.