import { describe, expect, it } from 'vitest';
import { safetyControl } from '@/engine/controller/SafetyController';
import { TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { validateDecision } from '@/jev/DecisionValidator';
import { encodeState } from '@/jev/StateEncoder';
import { car, ego, mockedDecision, state } from '../fixtures';
describe('local safety controller', () => {
  it('brakes whenever the Jev control lease is absent', () => { const result = safetyControl(ego(), new TrafficSimulation('light', 1), 0, 2, false); expect(result.acceleration).toBeLessThan(0); expect(result.reason).toMatch(/Jev unavailable/); });
  it('overrides acceleration for imminent front impact', () => { const traffic = new TrafficSimulation('light', 1); traffic.vehicles = [car({ s: 12, speed: 0 })]; const r = safetyControl(ego({ speed: 15 }), traffic, 0, 2, true); expect(r.acceleration).toBe(-8.5); expect(r.reason).toMatch(/Emergency/); });
  it('brakes for red lights and lane closures', () => { const traffic = new TrafficSimulation('bottleneck', 1); expect(safetyControl(ego({ s: 140, lane: 2, targetLane: 2, x: 7.8 }), traffic, 0, 2, true).acceleration).toBeLessThan(0); expect(safetyControl(ego({ s: 190 }), traffic, 30, 2, true).acceleration).toBeLessThan(0); });
  it('does not accelerate under a safety intervention or after collision', () => { expect(safetyControl(ego({ speed: 0 }), new TrafficSimulation('light', 1), 0, 0, false).acceleration).toBeLessThan(0); expect(safetyControl(ego(), new TrafficSimulation('light', 1), 0, 2, true, true).acceleration).toBe(-8.5); });
  it('stops at road boundaries', () => { expect(safetyControl(ego({ x: 7 }), new TrafficSimulation('light', 1), 0, 2, true).reason).toMatch(/boundary/); });
  it('marks an adjacent lane closure as unsafe before accepting a lane change', () => {
    const e = ego({ s: 135 }), traffic = new TrafficSimulation('bottleneck', 1);
    const s = encodeState(e, traffic, 0, 1, 1, false, 16.67);
    expect(s.right.available).toBe(true); expect(s.right.safe).toBe(false); expect(s.right.frontSpeed).toBe(0);
    expect(validateDecision(mockedDecision('CHANGE_LANE_RIGHT'), s, s, 100, -100)).toMatch(/clearance/);
  });
});
describe('decision validation (mocked Jev decisions)', () => {
  it.each(['CHANGE_LANE_LEFT', 'CHANGE_LANE_RIGHT'] as const)('checks front/rear safety for %s', action => { const current = state(); current.left.safe = current.right.safe = false; expect(validateDecision(mockedDecision(action), state(), current, 100, -100)).toMatch(/clearance/); });
  it('rejects stale sessions, stale replies, and changed lanes', () => { const current = state(); current.session++; expect(validateDecision(mockedDecision(), state(), current, 100, -100)).toMatch(/session/); expect(validateDecision(mockedDecision(), state(), state(), 4000, -100)).toMatch(/Stale/); current.session = 1; current.ego.lane = 0; expect(validateDecision(mockedDecision(), state(), current, 100, -100)).toMatch(/changed/); });
  it('enforces lane cooldown, minimum speed, and in-progress maneuver', () => { const s = state(), d = mockedDecision('CHANGE_LANE_LEFT'); expect(validateDecision(d, s, s, 100, 9)).toMatch(/cooldown/); s.ego.changingLane = true; expect(validateDecision(d, s, s, 100, -100)).toMatch(/progress/); s.ego.changingLane = false; s.ego.speed = 1; expect(validateDecision(d, s, s, 100, -100)).toMatch(/speed/); });
  it('allows low-confidence braking but rejects low-confidence acceleration', () => { const d = mockedDecision(); d.confidence = 0.05; expect(validateDecision(d, state(), state(), 100, -100)).toMatch(/confidence/); d.action = 'BRAKE'; expect(validateDecision(d, state(), state(), 100, -100)).toBeNull(); });
  it('rejects a new cut-in and red light after request submission', () => { const original = state(), current = state(); current.front = { id: 55, distance: 8, speed: 5, relativeSpeed: 5, ttc: 1.6, braking: true }; expect(validateDecision(mockedDecision(), original, current, 100, -100)).toMatch(/safety zone/); const red = state(); red.environment.signal = 'red'; red.environment.signalDistance = 12; expect(validateDecision(mockedDecision(), original, red, 100, -100)).toMatch(/Red signal/); });
});
