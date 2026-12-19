import { PHYSICS, ROAD } from '@/config/simulation';
import { egoParticipant, neighbours, observeLane, trafficParticipants } from '@/engine/traffic/LaneChangeController';
import { bottleneckPosition, type TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { laneX, roadCenter, roadCurvature, signalAt } from '@/engine/world/RoadNetwork';
import type { DrivingState, EgoState } from '@/types/simulation';
const round = (n: number) => Math.round(n * 100) / 100;
export function encodeState(ego: EgoState, traffic: TrafficSimulation, time: number, session: number, sequence: number, changingLane: boolean, targetSpeed: number): DrivingState {
  const subject = egoParticipant(ego), actors = trafficParticipants(traffic.vehicles, ego);
  if (traffic.density === 'bottleneck') {
    const s = bottleneckPosition(ego.s);
    actors.push({ id: -2, lane: 2, targetLane: 2, s, x: laneX(2, s), speed: 0, length: 0.48, width: 3.3 });
  }
  const n = neighbours(subject, ego.lane, actors);
  const relative = n.front ? ego.speed - n.front.speed : 0;
  const signal = signalAt(ego.s, time);
  return {
    session, sequence, simTime: round(time),
    ego: { lane: ego.lane, targetLane: ego.targetLane, speed: round(ego.speed), acceleration: round(ego.acceleration), heading: round(ego.heading), steering: round(ego.steer), targetSpeed: round(targetSpeed), changingLane },
    front: { id: n.front?.id ?? null, distance: n.frontGap === null ? null : round(n.frontGap), speed: n.front ? round(n.front.speed) : null, relativeSpeed: round(relative), ttc: n.frontGap !== null && relative > 0.1 ? round(Math.max(0, n.frontGap) / relative) : null, braking: !!n.front && (traffic.vehicles.find(v => v.id === n.front!.id)?.acceleration ?? 0) < -0.5 },
    left: observeLane(subject, ego.lane - 1, actors), right: observeLane(subject, ego.lane + 1, actors),
    environment: { density: traffic.density, curvature: roadCurvature(ego.s), laneCount: ROAD.lanes, laneWidth: ROAD.laneWidth, speedLimit: PHYSICS.maxSpeed, signalDistance: round(signal.distance), signal: signal.state,
      obstacleDistance: traffic.density === 'bottleneck' && (ego.lane === 2 || ego.targetLane === 2) ? round(bottleneckPosition(ego.s) - ego.s - PHYSICS.length / 2) : null,
      roadOffset: round(ego.x - roadCenter(ego.s)) },
  };
}
