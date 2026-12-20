import { beforeAll, expect, it, vi } from 'vitest';
import { PHYSICS, ROAD } from '@/config/simulation';
import { initializeRapier, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { EgoVehicleController } from '@/engine/controller/EgoVehicleController';
import { SimulationClock } from '@/engine/simulation/SimulationClock';
import { TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { laneX, roadHeading, signalAt } from '@/engine/world/RoadNetwork';
import { DecisionScheduler, TransportError } from '@/jev/DecisionScheduler';
import { buildRequest } from '@/jev/JevAdapter';
import { drivingStateSchema } from '@/jev/JevDecisionSchema';
import { encodeState } from '@/jev/StateEncoder';
import { ego, mockedDecision, state } from '../fixtures';

beforeAll(() => initializeRapier());

it.each([0.5, 1, 2])('stops at the line and releases on green at %sx', rate => {
  const world = new PhysicsWorld(), clock = new SimulationClock();
  const control = new EgoVehicleController(), traffic = new TrafficSimulation('light', 1);
  const s = ROAD.firstSignal - 100, h = roadHeading(s);
  try {
    world.body.setTranslation({ x: laneX(1, s), y: PHYSICS.suspensionHeight, z: -s }, true);
    world.body.setRotation({ x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true);
    world.body.setLinvel({ x: 15 * Math.sin(h), y: 0, z: -15 * Math.cos(h) }, true);
    world.step(PHYSICS.dt, { throttle: 0, steering: 0, brake: 0 });
    let next = 0;
    const frame = () => clock.advance(1 / 60, rate, dt => {
      const time = 28 + clock.time;
      const sample = encodeState(world.state, traffic, time, 1, 1, false, control.targetSpeed);
      const { stopForSignal } = buildRequest(sample).state.environment;
      if (clock.time >= next) {
        control.accept(stopForSignal ? 'BRAKE' : 'ACCELERATE', world.state, time, rate);
        next += Math.max(0.5, rate * 0.75);
      }
      if (sample.environment.signalDistance > 65 && time < 46) expect(world.state.speed).toBeGreaterThan(14);
      world.step(dt, control.update(world.state, traffic, time, true, false));
    });
    while (clock.time < 17) frame();
    const line = signalAt(world.state.s, 45);
    expect(line.position).toBe(ROAD.firstSignal);
    expect(line.distance).toBeGreaterThan(0.9);
    expect(line.distance).toBeLessThan(2.5);
    expect(world.state.speed).toBeLessThan(0.05);
    while (clock.time < 21) frame();
    expect(world.state.speed).toBeGreaterThan(2);
    expect(world.collisions).toBe(0);
  } finally { world.dispose(); }
});

it('keeps lane closure telemetry valid across repeated barriers and avoids a dead-end merge', () => {
  const traffic = new TrafficSimulation('bottleneck', 1);
  for (let s = 0; s < 1200; s += 5) {
    const car = ego({ s, lane: 2, targetLane: 2, x: laneX(2, s) });
    const sample = encodeState(car, traffic, 0, 1, 1, false, 12);
    expect(drivingStateSchema.safeParse(sample).success).toBe(true);
    expect(sample.environment.obstacleDistance ?? 0).toBeGreaterThanOrEqual(0);
    if (s === 300) expect(sample.environment.obstacleDistance).toBeGreaterThan(300);
  }
  const approach = ego({ s: 90, speed: 11, x: laneX(1, 90) });
  expect(encodeState(approach, traffic, 0, 1, 1, false, 12).right.safe).toBe(false);
});

it('preserves spacing across scenario changes and respects backoff even on urgent events', async () => {
  let now = 0;
  const transport = vi.fn().mockResolvedValueOnce(mockedDecision()).mockRejectedValueOnce(new TransportError('Limited', 9000)).mockResolvedValue(mockedDecision());
  const scheduler = new DecisionScheduler(transport, () => now);
  const apply = vi.fn();
  await scheduler.tick(state(), apply);
  scheduler.cancel();
  now = 300;
  await scheduler.tick(state(), apply);
  expect(transport).toHaveBeenCalledTimes(1);
  now = 750;
  await scheduler.tick(state(), apply);
  scheduler.cancel();
  scheduler.trigger();
  scheduler.setSpeed(2);
  now = 9749;
  await scheduler.tick(state(), apply);
  expect(transport).toHaveBeenCalledTimes(2);
  now++;
  await scheduler.tick(state(), apply);
  expect(scheduler.nextAt).toBe(now + 750);
  expect(apply).toHaveBeenCalledTimes(2);
});

it('expedites the next observation if the arriving choice is no longer safe', async () => {
  const scheduler = new DecisionScheduler(async () => mockedDecision(), () => 100);
  await scheduler.tick(state(), () => scheduler.trigger());
  expect(scheduler.nextAt).toBe(850);
});
