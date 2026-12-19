import { describe, expect, it } from 'vitest';
import { TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { DENSITIES, PHYSICS, TRAFFIC } from '@/config/simulation';
import { ego, car } from '../fixtures';
describe('deterministic urban traffic simulation', () => {
  it('reproduces trajectories from a seed', () => { const a = new TrafficSimulation('heavy', 42), b = new TrafficSimulation('heavy', 42), e = ego({ speed: 0 }); a.initialize(e); b.initialize(e); for (let i = 0; i < 600; i++) { a.update(PHYSICS.dt, i * PHYSICS.dt, e); b.update(PHYSICS.dt, i * PHYSICS.dt, e); } expect(a.vehicles).toEqual(b.vehicles); const c = new TrafficSimulation('heavy', 43); c.initialize(e); expect(c.vehicles).not.toEqual(a.vehicles); });
  it.each(DENSITIES)('spawns %s traffic without overlap and keeps bounded population', density => { const t = new TrafficSimulation(density, 2026), e = ego({ speed: 0 }); t.initialize(e); expect(t.vehicles.length).toBeGreaterThan(8); expect(t.vehicles.length).toBeLessThanOrEqual(TRAFFIC.maxVehicles); for (const a of t.vehicles) for (const b of t.vehicles) if (a.id < b.id && a.lane === b.lane) expect(Math.abs(a.s - b.s)).toBeGreaterThan((a.length + b.length) / 2); });
  it('creates stopped queues and releases them, rather than constant-speed flow', () => {
    const t = new TrafficSimulation('stop-go', 20), e = ego({ speed: 0 }); t.initialize(e);
    let stopped = 0, movingAfter = 0; const stoppedIds = new Set<number>();
    for (let i = 0; i < 50 * 60; i++) {
      const time = i / 60; t.update(PHYSICS.dt, time, e);
      if (time > 8 && time < 12) for (const v of t.vehicles) if (v.speed < 0.8) stoppedIds.add(v.id);
      if (time > 15 && time < 26) movingAfter = Math.max(movingAfter, t.vehicles.filter(v => stoppedIds.has(v.id) && v.speed > 3).length);
      stopped = Math.max(stopped, t.vehicles.filter(v => v.speed < 0.8).length);
      expect(t.vehicles.every(v => v.speed >= 0 && Number.isFinite(v.x))).toBe(true);
    }
    expect(stopped).toBeGreaterThan(5); expect(movingAfter).toBeGreaterThan(0);
  });
  it('keeps following vehicles separated through a long braking queue', () => {
    const t = new TrafficSimulation('heavy', 77), e = ego({ speed: 0 }); t.initialize(e);
    for (let i = 0; i < 60 * 60; i++) {
      t.update(PHYSICS.dt, i / 60, e);
      for (let lane = 0; lane < 3; lane++) {
        const vs = t.vehicles.filter(v => v.lane === lane && v.targetLane === lane).sort((a, b) => a.s - b.s);
        for (let j = 1; j < vs.length; j++) expect(vs[j].s - vs[j - 1].s - (vs[j].length + vs[j - 1].length) / 2).toBeGreaterThanOrEqual(0.1);
      }
    }
  });
  it('recycles distant traffic and respects the streaming window', () => { const t = new TrafficSimulation('light', 9), e = ego({ speed: 0 }); t.initialize(e); const oldIds = t.vehicles.map(v => v.id); e.s = 1000; e.x = 0; for (let i = 0; i < 60; i++) t.update(PHYSICS.dt, i / 60, e); expect(t.vehicles.every(v => !oldIds.includes(v.id))).toBe(true); expect(t.vehicles.every(v => v.s > e.s - TRAFFIC.behind)).toBe(true); expect(t.vehicles.length).toBeLessThanOrEqual(TRAFFIC.maxVehicles); });
  it('uses MOBIL incentive to leave a slow lane with smooth lateral motion', () => { const t = new TrafficSimulation('light', 2), e = ego({ s: -100, speed: 0 }); t.vehicles = [car({ id: 1, s: 0, speed: 10, desiredSpeed: 16 }), car({ id: 2, s: 28, speed: 3, desiredSpeed: 3 })]; let changed = false, largest = 0; for (let i = 0; i < 360; i++) { const v = t.vehicles.find(v => v.id === 1)!; const x = v.x; t.update(PHYSICS.dt, i / 60, e); largest = Math.max(largest, Math.abs(v.x - x)); if (v.targetLane !== 1) changed = true; } expect(changed).toBe(true); expect(largest).toBeLessThan(0.1); });
  it.each([8, 2026, 97])('avoids conflicting merge overlaps across traffic seed %i', seed => {
    const t = new TrafficSimulation('bottleneck', seed), e = ego({ speed: 0 }); t.initialize(e);
    for (let i = 0; i < 60 * 60; i++) {
      t.update(PHYSICS.dt, i / 60, e);
      if (i % 12 !== 0) continue;
      for (let a = 0; a < t.vehicles.length; a++) for (let b = a + 1; b < t.vehicles.length; b++) {
        const one = t.vehicles[a], two = t.vehicles[b];
        if (Math.abs(one.x - two.x) < (one.width + two.width) / 2 - 0.1) expect(Math.abs(one.s - two.s) - (one.length + two.length) / 2).toBeGreaterThan(-0.1);
      }
    }
  });
});
