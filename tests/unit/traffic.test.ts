import { describe, expect, it } from 'vitest';
import { idmAcceleration, VEHICLE_TYPES } from '@/engine/traffic/IDMController';
import { egoParticipant, neighbours, observeLane } from '@/engine/traffic/LaneChangeController';
import { laneX, nearestLane, signalAt, validLane } from '@/engine/world/RoadNetwork';
import { car, ego } from '../fixtures';
const p = VEHICLE_TYPES.sedan;
describe('IDM car following', () => {
  it('accelerates on an open road and brakes above desired speed', () => { expect(idmAcceleration(0, 15, null, 0, p)).toBeGreaterThan(0); expect(idmAcceleration(20, 15, null, 0, p)).toBeLessThan(0); });
  it('responds more strongly to closing speed at the same gap', () => { expect(idmAcceleration(12, 15, 25, 2, p)).toBeLessThan(idmAcceleration(12, 15, 25, 12, p)); });
  it('has finite bounded output at zero/negative gap or desired speed', () => { for (const gap of [0, -1, 0.001]) { const a = idmAcceleration(15, 0, gap, 0, p); expect(Number.isFinite(a)).toBe(true); expect(a).toBeGreaterThanOrEqual(-p.maxBrake); expect(a).toBeLessThan(0); } });
  it('stops and then restarts when its leader moves', () => { expect(idmAcceleration(0, 15, 2, 0, p)).toBeLessThan(0); expect(idmAcceleration(0, 15, 15, 5, p)).toBeGreaterThan(0); });
  it('uses distinct passenger and heavy vehicle dynamics', () => { expect(VEHICLE_TYPES.bus.acceleration).toBeLessThan(p.acceleration); expect(VEHICLE_TYPES.truck.headway).toBeGreaterThan(p.headway); });
});
describe('lane safety and road transforms', () => {
  const subject = egoParticipant(ego());
  it('rejects invalid and fractional lanes', () => { for (const lane of [-1, 3, 1.5, NaN]) { expect(validLane(lane)).toBe(false); expect(observeLane(subject, lane, []).safe).toBe(false); } });
  it('blocks a fast approaching rear car even with an apparently large gap', () => { const rear = car({ s: -35, lane: 0, targetLane: 0, speed: 28 }); expect(observeLane(subject, 0, [rear]).safe).toBe(false); });
  it('blocks overlap and front clearance; accepts a clear lane', () => { expect(observeLane(subject, 0, [car({ s: 1, lane: 0, targetLane: 0 })]).safe).toBe(false); expect(observeLane(subject, 0, []).safe).toBe(true); });
  it('reserves both source and destination while changing lanes', () => { const changing = car({ s: 12, lane: 2, targetLane: 1 }); expect(neighbours(subject, 1, [changing]).front?.id).toBe(changing.id); expect(neighbours(subject, 2, [changing]).front?.id).toBe(changing.id); });
  it('round-trips lanes over curved segments', () => { for (const s of [-100, 0, 90, 500, 1700]) for (const lane of [0, 1, 2]) expect(nearestLane(laneX(lane, s), s)).toBe(lane); });
  it('cycles signals and selects the next junction after crossing', () => { expect(signalAt(0, 0).state).toBe('green'); expect(signalAt(0, 30).state).toBe('red'); expect(signalAt(215, 0).position).toBe(530); });
});
