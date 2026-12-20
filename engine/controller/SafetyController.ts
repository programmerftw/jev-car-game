import { PHYSICS as P, ROAD } from '@/config/simulation';
import { clamp } from '@/engine/math';
import { idmAcceleration } from '@/engine/traffic/IDMController';
import { bottleneckPosition, type TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { brakingDistance, roadCenter, signalAt, stopMargin } from '@/engine/world/RoadNetwork';
import type { EgoState } from '@/types/simulation';
export function safetyControl(ego: EgoState, traffic: TrafficSimulation, time: number, desiredAcceleration: number, hasLease: boolean, collided = false) {
  let acceleration = desiredAcceleration, reason: string | null = null;
  const restrict = (a: number, label: string) => { if (a < acceleration) { acceleration = a; reason = label; } };
  if (!hasLease) restrict(-P.comfortBrake, 'Jev unavailable · controlled stop');
  if (collided) restrict(-P.emergencyBrake, 'Collision detected · restart required');
  if (Math.abs(ego.x - roadCenter(ego.s)) > ROAD.lanes * ROAD.laneWidth / 2 - P.width / 2 + 0.1) restrict(-P.emergencyBrake, 'Road boundary protection');
  let gap: number | null = null, leadSpeed = 0, label = 'Safe following distance';
  for (const v of traffic.vehicles) {
    if (v.s < ego.s) continue;
    const separation = Math.abs((v.x - roadCenter(v.s)) - (ego.x - roadCenter(ego.s)));
    if (separation > (v.width + P.width) / 2 + 0.3 && v.lane !== ego.targetLane && v.targetLane !== ego.targetLane) continue;
    const g = v.s - ego.s - (v.length + P.length) / 2;
    if (gap === null || g < gap) { gap = g; leadSpeed = v.speed; }
  }
  const obstacle = (g: number, name: string) => { if (g >= -1 && (gap === null || g < gap)) { gap = Math.max(0, g); leadSpeed = 0; label = name; } };
  // A stop line is a fixed target. An IDM leader would add speed-dependent
  // headway and a second standstill gap, braking even for a distant red.
  const signal = signalAt(ego.s, time);
  if (signal.state === 'red' && signal.distance <= brakingDistance(ego.speed)) {
    restrict(stopAcceleration(ego.speed, signal.distance), 'Stopping for red signal');
  }
  if (traffic.density === 'bottleneck' && (ego.lane === 2 || ego.targetLane === 2)) obstacle(bottleneckPosition(ego.s) - ego.s - P.length / 2 - 2, 'Lane closure ahead');
  if (gap !== null) {
    const follow = idmAcceleration(ego.speed, P.maxSpeed, gap, leadSpeed, { acceleration: P.maxAcceleration, brake: P.comfortBrake, minGap: P.minGap, headway: P.headway, maxBrake: P.emergencyBrake });
    restrict(follow, label);
    const critical = 2 + ego.speed * 0.35 + Math.max(0, ego.speed ** 2 - leadSpeed ** 2) / (2 * P.emergencyBrake);
    if (gap < critical || (ego.speed - leadSpeed > 1 && gap / (ego.speed - leadSpeed) < 1.25)) {
      acceleration = -P.emergencyBrake;
      reason = 'Emergency braking · collision risk';
    }
  }
  if (collided) { acceleration = -P.emergencyBrake; reason = 'Collision detected · restart required'; }
  return { acceleration: clamp(acceleration, -P.emergencyBrake, P.maxAcceleration), reason };
}

export function stopAcceleration(speed: number, distance: number) {
  const remaining = distance - stopMargin;
  if (remaining <= 0.08) return -P.emergencyBrake;
  return -(speed ** 2) / (2 * remaining);
}
