import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS as P, ROAD } from '@/config/simulation';
import { clamp } from '@/engine/math';
import { laneX, nearestLane, roadCenter, roadHeading } from '@/engine/world/RoadNetwork';
import type { EgoState, TrafficVehicle } from '@/types/simulation';
import { vehicleForces } from './VehicleDynamics';
import { bottleneckPosition } from '@/engine/traffic/TrafficSimulation';
let initPromise: Promise<void> | undefined;
export const initializeRapier = () => initPromise ??= RAPIER.init();
export class PhysicsWorld {
  world: RAPIER.World;
  body: RAPIER.RigidBody;
  egoCollider: RAPIER.Collider;
  events: RAPIER.EventQueue;
  trafficBodies = new Map<number, RAPIER.RigidBody>();
  boundaryBodies: RAPIER.RigidBody[] = [];
  boundaryChunk = -999;
  collisions = 0;
  obstacleBody: RAPIER.RigidBody | null = null;
  obstacleS: number | null = null;
  state: EgoState;
  previous: EgoState;
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = P.dt; this.world.numSolverIterations = 8;
    this.events = new RAPIER.EventQueue(true);
    const ground = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.3, 0));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(10000, 0.3, 1000000).setFriction(0.05), ground);
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(laneX(1, 0), P.suspensionHeight, 0).enabledRotations(false, true, false).setCcdEnabled(true).setCanSleep(false));
    this.egoCollider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(P.width / 2, 0.36, P.length / 2).setMass(P.mass).setFriction(0.2).setRestitution(0).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), this.body);
    this.state = { x: laneX(1, 0), y: P.suspensionHeight, s: 0, heading: 0, speed: 0, lateralSpeed: 0, acceleration: 0, steer: 0, yawRate: 0, lane: 1, targetLane: 1, wheelSpin: 0, brake: 1, distance: 0 };
    this.previous = { ...this.state };
    this.updateBoundaries();
  }
  updateBoundaries() {
    const chunk = Math.floor(this.state.s / 100);
    if (chunk === this.boundaryChunk) return;
    this.boundaryChunk = chunk;
    for (const b of this.boundaryBodies) this.world.removeRigidBody(b);
    this.boundaryBodies = [];
    for (let s = chunk * 100 - 120; s < chunk * 100 + 430; s += 10) {
      for (const side of [-1, 1]) {
        const x = roadCenter(s) + side * (ROAD.lanes * ROAD.laneWidth / 2 + ROAD.shoulder);
        const h = roadHeading(s);
        const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0.6, -s).setRotation({ x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }));
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.16, 0.6, 5.1).setFriction(0.1), b);
        this.boundaryBodies.push(b);
      }
    }
  }
  syncTraffic(vehicles: TrafficVehicle[]) {
    const ids = new Set(vehicles.map(v => v.id));
    for (const [id, body] of this.trafficBodies) if (!ids.has(id)) { this.world.removeRigidBody(body); this.trafficBodies.delete(id); }
    for (const v of vehicles) {
      let body = this.trafficBodies.get(v.id);
      if (!body) {
        body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(v.x, 0.7, -v.s));
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(v.width / 2, 0.55, v.length / 2).setFriction(0.3).setRestitution(0), body);
        this.trafficBodies.set(v.id, body);
      }
      body.setNextKinematicTranslation({ x: v.x, y: 0.7, z: -v.s });
      body.setNextKinematicRotation({ x: 0, y: -Math.sin(v.heading / 2), z: 0, w: Math.cos(v.heading / 2) });
    }
  }
  syncObstacle(enabled: boolean) {
    const s = enabled ? bottleneckPosition(this.state.s) : null;
    if (s === this.obstacleS) return;
    if (this.obstacleBody) this.world.removeRigidBody(this.obstacleBody);
    this.obstacleBody = null; this.obstacleS = s;
    if (s !== null) {
      this.obstacleBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(laneX(2, s), 0.45, -s));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(1.65, 0.45, 0.24).setFriction(0.4), this.obstacleBody);
    }
  }
  step(dt: number, input: { throttle: number; brake: number; steering: number }) {
    this.previous = { ...this.state };
    const v = this.body.linvel(), pos = this.body.translation(), q = this.body.rotation();
    const heading = -Math.atan2(2 * q.w * q.y, 1 - 2 * q.y * q.y);
    const forward = { x: Math.sin(heading), z: -Math.cos(heading) };
    const right = { x: Math.cos(heading), z: Math.sin(heading) };
    const speed = v.x * forward.x + v.z * forward.z;
    const lateral = v.x * right.x + v.z * right.z;
    this.state.steer += clamp(clamp(input.steering, -P.maxSteer, P.maxSteer) - this.state.steer, -P.steerRate * dt, P.steerRate * dt);
    const forces = vehicleForces({ speed, lateral, yawRate: -this.body.angvel().y, steering: this.state.steer, throttle: input.throttle, brake: input.brake });
    // Never let a brake impulse reverse a stationary vehicle.
    const fx = Math.max(forces.longitudinal, -Math.max(0, speed) * P.mass / dt);
    const suspension = clamp(P.mass * 9.81 + P.suspensionStiffness * (P.suspensionHeight - pos.y) - P.suspensionDamping * v.y, 0, P.mass * 9.81 * 3);
    this.body.resetForces(true); this.body.resetTorques(true);
    this.body.addForce({ x: forward.x * fx + right.x * forces.lateral, y: suspension, z: forward.z * fx + right.z * forces.lateral }, true);
    this.body.addTorque({ x: 0, y: -forces.torque, z: 0 }, true);
    this.world.step(this.events);
    this.events.drainCollisionEvents((a, b, started) => { if (started && (a === this.egoCollider.handle || b === this.egoCollider.handle)) this.collisions++; });
    const p = this.body.translation(), vel = this.body.linvel(), rot = this.body.rotation();
    const h = -Math.atan2(2 * rot.w * rot.y, 1 - 2 * rot.y * rot.y);
    const newSpeed = Math.max(0, vel.x * Math.sin(h) - vel.z * Math.cos(h));
    this.state = { ...this.state, x: p.x, y: p.y, s: -p.z, heading: h, speed: newSpeed, lateralSpeed: vel.x * Math.cos(h) + vel.z * Math.sin(h), yawRate: -this.body.angvel().y,
      acceleration: (newSpeed - this.previous.speed) / dt, lane: nearestLane(p.x, -p.z), brake: input.brake,
      wheelSpin: this.state.wheelSpin + newSpeed * dt / P.wheelRadius, distance: this.state.distance + Math.hypot(p.x - this.previous.x, -p.z - this.previous.s) };
    this.updateBoundaries();
  }
  dispose() { this.events.free(); this.world.free(); }
}
