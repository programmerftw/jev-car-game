# Vehicle and traffic simulation

All physical units are SI. Configuration is centralized in `config/simulation.ts`; vehicle-class IDM parameters live in `engine/traffic/IDMController.ts`.

## Coordinates and road

Forward road distance `s` maps to world `z = -s`; positive x points toward the right lane. The road center is `14(1 − cos(s / 180))` meters. Its gentle slope remains below 0.078. `s` is longitudinal world distance rather than exact arc length; the difference is below 0.31%. Three lanes are 3.8 m wide. Every subsystem calls the same lane transform. Road headings and curvature use its derivatives. Rendering, sensors, physical barriers and traffic therefore agree on geometry.

Stop lines repeat every 320 m starting at 210 m, with a 46-second cycle and an 18-second red phase. Each is 14 m before the junction center. Distance is measured from the front bumper. The ego vehicle targets 1.5 m of clearance, using a speed-dependent braking window instead of treating the line as another car. Surrounding traffic uses virtual stopped leaders. Roadside rails have Rapier colliders. Cross streets, waterfront buildings, sidewalks, crosswalks, lights and vegetation stream around the ego vehicle.

## Ego vehicle

The 1,450 kg chassis is a dynamic Rapier body with a cuboid collider and continuous collision detection. Roll/pitch are constrained to approximate a road vehicle. Heave remains dynamic, supported by a 65 kN/m spring and 15 kN·s/m damper, gravity compensation and bounded normal force. Visual pitch and body roll reflect acceleration and yaw.

Longitudinal force combines throttle (`m × 2.8 m/s²` maximum), braking (up to `m × 8.5 m/s²`), rolling resistance (`0.013 mg`) and aerodynamic drag (`½ρ CdA v²`, with CdA = 0.66 m²). Braking impulses are bounded to avoid reversing a stopped vehicle.

The bicycle tire model uses front/rear slip angles from longitudinal velocity, lateral velocity, axle distances and yaw rate. Cornering stiffness maps slip to lateral forces with smooth saturation at the available tire grip. A friction circle reduces lateral grip under hard acceleration or braking. Axle forces apply a physical yaw torque. A low-speed relaxation model blends in below 4 m/s to prevent the bicycle model's zero-speed singularity. Steering has a ±0.48 rad limit and a 0.65 rad/s actuator limit.

Jev's accepted lane change establishes a quintic lateral path over at least 30 m (normally speed × 4 s). Pure pursuit samples that path at a speed-dependent lookahead and requests a steering angle. Physical tire forces produce the displacement. Completion requires the path endpoint, small lateral error, and aligned heading. It cannot teleport. A five-second cooldown prevents lane oscillation. Braking can slow or stop progress along a lane-change path; steering maintains continuity without inventing a new maneuver.

Safety uses a closing-speed-aware IDM envelope, stopping distance, time to collision, target-lane reservations, red signals, lane obstacles and road boundaries. It only reduces requested acceleration. Loss of Jev authority requests a 3.2 m/s² controlled stop; imminent impact uses emergency braking. Collision contact starts are counted and latch a stop. Kinematic traffic bodies prevent the ego body from passing through traffic.

## Deterministic traffic

Each hatchback, sedan, SUV, bus and truck has class-specific dimensions, acceleration, braking, desired speed and headway. IDM uses

`a = a_max [1 − (v/v_desired)^4 − (s_desired/gap)^2]`

where `s_desired = s0 + max(0, vT + v(v − v_lead)/(2√(a_max b)))`. Acceleration is bounded, speed is nonnegative, and a ballistic position update includes a final bumper-clearance bound. Red lights and lane blockages are stopped virtual leaders. Queues form because following drivers react to actual shrinking gaps and closing speeds.

Lane changes compare predicted acceleration gains with a rear-driver braking penalty (MOBIL-inspired politeness 0.3). Candidates must pass front/rear clearance, closing-speed and rear-braking checks. Decisions are processed sequentially with both lanes reserved for each accepted maneuver, preventing simultaneous conflicting merges. A 4.5-second quintic lateral transition and eight-second cooldown produce continuous motion. Traffic is deterministic algorithmic simulation, not Jev or any other AI model.

Traffic uses a seeded generator, collision-free spawn positions, a bounded rendering pool of 64 slots, a 100 m rear culling range, and a roughly 360 m forward window. Frames use instanced vehicle parts. Despawned Rapier bodies are removed. The same seed and timestep reproduce the same traffic evolution.

## Performance and limits

The engine runs at fixed 60 Hz and renders interpolated ego poses. Frame catch-up is capped to avoid a spiral after stalls. UI publishes at 10 Hz. High graphics uses a bounded 2048 px directional shadow map, instanced city details and at most 1.5 device pixel ratio. Performance mode uses 1× pixel ratio and disables sunlight shadows. The target is approximately 60 FPS on desktop hardware; actual results depend on GPU, resolution and browser.

This is a moderate-complexity urban boulevard simulation, not a general road network or real-world autonomy system. Traffic vehicles follow lane trajectories kinematically while the ego vehicle is fully force-driven. Sensors are exact simulation state, with no perception noise. The tire and suspension models are approximations, not deformable tires or independently raycast wheel suspension. Hard cut-ins or externally imposed overlaps can still cause contact; physical colliders and a collision stop provide an explicit observable outcome.
