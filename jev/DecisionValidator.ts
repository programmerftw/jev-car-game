import { JEV, PHYSICS, ROAD } from '@/config/simulation';
import { brakingDistance } from '@/engine/world/RoadNetwork';
import { ACTIONS, type DrivingState, type JevDecision } from '@/types/simulation';
export function validateDecision(decision: JevDecision, original: DrivingState, current: DrivingState, ageMs: number, lastLaneChange: number): string | null {
  if (!ACTIONS.includes(decision.action)) return 'Unknown action';
  if (original.session !== current.session) return 'Previous simulation session';
  if (ageMs > JEV.staleMs || current.simTime - original.simTime > 2.5) return 'Stale traffic state';
  if (Math.abs(current.ego.speed - original.ego.speed) > 6 || current.ego.lane !== original.ego.lane) return 'Vehicle state changed while awaiting Jev';
  if (decision.confidence < JEV.minConfidence && decision.action !== 'BRAKE') return 'Insufficient Jev confidence';
  if (Math.abs(current.environment.roadOffset) > ROAD.lanes * ROAD.laneWidth / 2 - PHYSICS.width / 2) return 'Road boundary safety stop';
  if (decision.action === 'CHANGE_LANE_LEFT' || decision.action === 'CHANGE_LANE_RIGHT') {
    if (current.ego.changingLane) return 'Lane change already in progress';
    if (current.simTime - lastLaneChange < PHYSICS.laneChangeCooldown) return 'Lane-change cooldown';
    if (current.ego.speed < 3) return 'Insufficient speed for lane change';
    const lane = decision.action === 'CHANGE_LANE_LEFT' ? current.left : current.right;
    if (!lane.available) return 'Target lane does not exist';
    if (!lane.safe) return 'Unsafe front or rear clearance';
    if (current.front.ttc !== null && current.front.ttc < 1.4) return 'Brake before attempting evasive steering';
  }
  if (decision.action === 'ACCELERATE') {
    if (current.front.id !== original.front.id && (current.front.distance ?? Infinity) < 8 + current.ego.speed * 1.2) return 'New vehicle entered safety zone';
    if (current.front.ttc !== null && current.front.ttc < 2) return 'Critical front collision risk';
    const stopDistance = brakingDistance(current.ego.speed);
    if (current.environment.signal === 'red' && current.environment.signalDistance <= stopDistance + 0.5) return 'Red signal within stopping distance';
    if (current.environment.obstacleDistance !== null && current.environment.obstacleDistance < stopDistance + 5) return 'Road obstacle within stopping distance';
  }
  return null;
}
