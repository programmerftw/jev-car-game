import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { initializeRapier, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { EgoVehicleController } from '@/engine/controller/EgoVehicleController';
import { TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { SimulationClock } from '@/engine/simulation/SimulationClock';
import { PHYSICS } from '@/config/simulation';
import { laneX } from '@/engine/world/RoadNetwork';
import { car } from '../fixtures';
let worlds: PhysicsWorld[] = [];
const world = () => { const w = new PhysicsWorld(); worlds.push(w); return w; };
beforeAll(() => initializeRapier());
afterEach(() => { worlds.forEach(w => w.dispose()); worlds = []; });
describe('Rapier force-based vehicle dynamics', () => {
  it('accelerates progressively with resistance, and brakes without reversing', () => {
    const w = world();
    for (let i = 0; i < 300; i++) w.step(PHYSICS.dt, { throttle: 1, brake: 0, steering: 0 });
    expect(w.state.speed).toBeGreaterThan(10); expect(w.state.speed).toBeLessThan(14.1); expect(w.state.distance).toBeGreaterThan(24);
    const start = w.state.distance;
    for (let i = 0; i < 240; i++) w.step(PHYSICS.dt, { throttle: 0, brake: 1, steering: 0 });
    expect(w.state.speed).toBeLessThan(0.05); expect(w.state.distance - start).toBeLessThan(16); expect(w.body.linvel().z).toBeLessThan(0.01);
    expect(w.state.y).toBeCloseTo(PHYSICS.suspensionHeight, 1);
  });
  it('steers through tire forces with finite yaw and rate-limited actuator', () => {
    const w = world(); w.body.setLinvel({ x: 0, y: 0, z: -9 }, true);
    w.step(PHYSICS.dt, { throttle: 0, brake: 0, steering: 0.3 }); expect(w.state.steer).toBeLessThanOrEqual(PHYSICS.steerRate * PHYSICS.dt + 1e-6);
    for (let i = 0; i < 80; i++) w.step(PHYSICS.dt, { throttle: 0.1, brake: 0, steering: 0.12 });
    expect(w.state.x).toBeGreaterThan(0.3); expect(w.state.heading).toBeGreaterThan(0.1); expect(Math.abs(w.state.yawRate)).toBeLessThan(1); expect(Number.isFinite(w.state.lateralSpeed)).toBe(true);
  });
  it('physically completes a lane change without teleporting or leaving the road', () => {
    const w = world(), control = new EgoVehicleController(), traffic = new TrafficSimulation('light', 1);
    w.body.setLinvel({ x: 0, y: 0, z: -10 }, true); w.step(PHYSICS.dt, { throttle: 0, brake: 0, steering: 0 });
    control.accept('CHANGE_LANE_RIGHT', w.state, 0);
    let maximumStep = 0;
    for (let i = 0; i < 600; i++) {
      const x = w.state.x; w.step(PHYSICS.dt, control.update(w.state, traffic, i * PHYSICS.dt, true, false)); maximumStep = Math.max(maximumStep, Math.abs(w.state.x - x));
      expect(Math.abs(w.state.x - laneX(1, w.state.s))).toBeLessThan(5.6);
    }
    expect(maximumStep).toBeLessThan(0.13); expect(w.state.lane).toBe(2); expect(Math.abs(w.state.x - laneX(2, w.state.s))).toBeLessThan(0.35); expect(control.maneuver).toBeNull(); expect(w.collisions).toBe(0);
  });
  it('blocks physical front collision and records a contact event', () => {
    const w = world(), stopped = car({ s: 12, speed: 0 }); w.syncTraffic([stopped]); w.body.setLinvel({ x: 0, y: 0, z: -12 }, true);
    for (let i = 0; i < 150; i++) { w.syncTraffic([stopped]); w.step(PHYSICS.dt, { throttle: 1, brake: 0, steering: 0 }); }
    expect(w.collisions).toBeGreaterThan(0); expect(w.state.s).toBeLessThan(9);
  });
  it('brakes to a safe standstill after loss of Jev control', () => {
    const w = world(), control = new EgoVehicleController(), traffic = new TrafficSimulation('light', 1);
    w.body.setLinvel({ x: 0, y: 0, z: -12 }, true); w.step(PHYSICS.dt, { throttle: 0, brake: 0, steering: 0 }); control.accept('ACCELERATE', w.state, 0);
    for (let i = 0; i < 300; i++) w.step(PHYSICS.dt, control.update(w.state, traffic, i * PHYSICS.dt, false, false));
    expect(w.state.speed).toBeLessThan(0.1); expect(w.state.distance).toBeLessThan(27); expect(w.collisions).toBe(0);
  });
  it('detects static boundary, rear and side contacts', () => {
    for (const placement of [{ x: 6.8, s: 0 }, { x: 0, s: 0, otherX: 0, otherS: -3 }, { x: 0, s: 0, otherX: 1.3, otherS: 0 }]) {
      const w = world(); w.body.setTranslation({ x: placement.x, y: 0.76, z: -placement.s }, true);
      if ('otherX' in placement) w.syncTraffic([car({ x: placement.otherX, s: placement.otherS, speed: 0 })]);
      w.step(PHYSICS.dt, { throttle: 0, brake: 1, steering: 0 }); expect(w.collisions).toBeGreaterThan(0);
    }
  });
  it('gives the lane-closure cones a physical collision barrier', () => {
    const w = world(); w.state.s = 145; w.body.setTranslation({ x: laneX(2, 155), y: 0.76, z: -150 }, true); w.syncObstacle(true); w.body.setLinvel({ x: 0, y: 0, z: -8 }, true);
    for (let i = 0; i < 120; i++) w.step(PHYSICS.dt, { throttle: 0.4, brake: 0, steering: 0 });
    expect(w.collisions).toBeGreaterThan(0); expect(w.state.s).toBeLessThan(154);
  });
});
describe('fixed-step clock', () => {
  it('produces equal simulation time at 30, 60 and 120 Hz', () => { const counts = [30, 60, 120].map(hz => { const c = new SimulationClock(); let n = 0; for (let i = 0; i < hz * 10; i++) c.advance(1 / hz, 1, () => n++); expect(c.time).toBeCloseTo(10, 5); return n; }); expect(new Set(counts).size).toBe(1); });
  it('bounds a tab-resume spike and rejects invalid time', () => { const c = new SimulationClock(); let steps = 0; c.advance(20, 2, () => steps++); expect(steps).toBeLessThanOrEqual(PHYSICS.maxSteps); c.advance(NaN, 1, () => steps++); expect(Number.isFinite(c.time)).toBe(true); c.reset(); expect(c.time).toBe(0); });
});
