import { PHYSICS, TRAFFIC } from '@/config/simulation';
import { validLane } from '@/engine/world/RoadNetwork';
import type { EgoState, LaneObservation, TrafficVehicle } from '@/types/simulation';
export interface Participant { id: number; s: number; x: number; speed: number; lane: number; targetLane: number; length: number; width: number }
export const egoParticipant = (ego: EgoState): Participant => ({ ...ego, id: -1, length: PHYSICS.length, width: PHYSICS.width });
export function occupiesLane(v: Participant, lane: number) { return v.lane === lane || v.targetLane === lane; }
export function neighbours(subject: Participant, lane: number, vehicles: Participant[]) {
  let front: Participant | undefined, rear: Participant | undefined;
  for (const v of vehicles) {
    if (v.id === subject.id || !occupiesLane(v, lane)) continue;
    if (v.s >= subject.s && (!front || v.s < front.s)) front = v;
    if (v.s < subject.s && (!rear || v.s > rear.s)) rear = v;
  }
  return { front, rear, frontGap: front ? front.s - subject.s - (front.length + subject.length) / 2 : null, rearGap: rear ? subject.s - rear.s - (rear.length + subject.length) / 2 : null };
}
export function observeLane(subject: Participant, lane: number, vehicles: Participant[]): LaneObservation {
  if (!validLane(lane)) return { available: false, safe: false, frontGap: null, rearGap: null, frontSpeed: null, rearSpeed: null };
  const n = neighbours(subject, lane, vehicles);
  const frontNeed = 5 + subject.speed * 1.2 + Math.max(0, subject.speed - (n.front?.speed ?? subject.speed)) ** 2 / 6;
  const rearSpeed = n.rear?.speed ?? 0;
  const rearNeed = 5 + rearSpeed * 1.3 + Math.max(0, rearSpeed - subject.speed) ** 2 / (2 * TRAFFIC.maxRearBrake);
  const safe = (n.frontGap === null || n.frontGap >= frontNeed) && (n.rearGap === null || n.rearGap >= rearNeed);
  return { available: true, safe, frontGap: n.frontGap, rearGap: n.rearGap, frontSpeed: n.front?.speed ?? null, rearSpeed: n.rear?.speed ?? null };
}
export function trafficParticipants(vehicles: TrafficVehicle[], ego: EgoState): Participant[] { return [...vehicles, egoParticipant(ego)]; }
