import { PHYSICS as P } from '@/config/simulation';
import { clamp, lerp, smooth5, wrapAngle } from '@/engine/math';
import { laneOffset, laneX, roadCenter, roadHeading, signalAt } from '@/engine/world/RoadNetwork';
import type { Action, EgoState } from '@/types/simulation';
import type { TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { safetyControl, stopAcceleration } from './SafetyController';
export class EgoVehicleController {
  action: Action | null = null;
  targetSpeed = 0;
  lastLaneChange = -100;
  lastActionTime = -100;
  maneuver: { fromOffset: number; targetLane: number; startS: number; length: number } | null = null;
  safety: string | null = 'Awaiting first Jev decision';
  accept(action: Action, ego: EgoState, time: number, simSpeed = 1) {
    if (action !== 'BRAKE' && time - this.lastActionTime < 0.5 * Math.min(1, simSpeed) && action !== this.action) return 'Minimum action duration';
    this.action = action; this.lastActionTime = time;
    if (action === 'ACCELERATE') this.targetSpeed = P.maxSpeed;
    if (action === 'MAINTAIN') this.targetSpeed = ego.speed;
    if (action === 'BRAKE') this.targetSpeed = Math.max(0, ego.speed - 5);
    if (action === 'CHANGE_LANE_LEFT' || action === 'CHANGE_LANE_RIGHT') {
      ego.targetLane = ego.lane + (action === 'CHANGE_LANE_LEFT' ? -1 : 1);
      this.maneuver = { fromOffset: ego.x - roadCenter(ego.s), targetLane: ego.targetLane, startS: ego.s, length: Math.max(30, ego.speed * P.laneChangeDuration) };
      this.targetSpeed = Math.max(ego.speed, 5);
    }
    return null;
  }
  update(ego: EgoState, traffic: TrafficSimulation, time: number, hasLease: boolean, collided: boolean) {
    const lookAhead = Math.max(6, ego.speed * 1.05);
    let targetX = laneX(ego.targetLane, ego.s + lookAhead);
    if (this.maneuver) {
      const m = this.maneuver;
      targetX = roadCenter(ego.s + lookAhead) + lerp(m.fromOffset, laneOffset(m.targetLane), smooth5((ego.s + lookAhead - m.startS) / m.length));
      if (ego.s - m.startS >= m.length && Math.abs(ego.x - laneX(m.targetLane, ego.s)) < 0.25 && Math.abs(ego.heading - roadHeading(ego.s)) < 0.04) { this.maneuver = null; this.lastLaneChange = time; ego.targetLane = m.targetLane; }
    }
    const targetAngle = Math.atan2(targetX - ego.x, lookAhead);
    const steering = Math.atan2(2 * P.wheelbase * Math.sin(wrapAngle(targetAngle - ego.heading)), Math.hypot(targetX - ego.x, lookAhead));
    let desired = clamp((this.targetSpeed - ego.speed) * 0.9, -P.comfortBrake, P.maxAcceleration);
    if (this.action === 'BRAKE') {
      const signal = signalAt(ego.s, time);
      if (signal.state === 'red' && !traffic.vehicles.some(v => v.s > ego.s && v.s < signal.position && (v.lane === ego.lane || v.targetLane === ego.targetLane))) {
        // Track the line continuously instead of subtracting another 5 m/s per reply.
        desired = stopAcceleration(ego.speed, signal.distance);
      }
    }
    const safety = safetyControl(ego, traffic, time, desired, hasLease, collided);
    this.safety = safety.reason;
    const resistanceCompensation = ego.speed > 0.05 ? 0.16 : 0;
    return { throttle: safety.acceleration >= 0 ? clamp((safety.acceleration + resistanceCompensation) / P.maxAcceleration, 0, 1) : 0,
      brake: safety.acceleration < 0 ? clamp(-safety.acceleration / P.emergencyBrake, 0, 1) : 0,
      steering: clamp(steering, -P.maxSteer, P.maxSteer) };
  }
}
