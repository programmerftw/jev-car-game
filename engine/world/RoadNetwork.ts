import { ROAD } from '@/config/simulation';
import { clamp } from '@/engine/math';
export const roadCenter = (s: number) => 14 * (1 - Math.cos(s / 180));
export const roadSlope = (s: number) => 14 / 180 * Math.sin(s / 180);
export const roadHeading = (s: number) => Math.atan(roadSlope(s));
export const roadCurvature = (s: number) => (14 / 32400 * Math.cos(s / 180)) / Math.pow(1 + roadSlope(s) ** 2, 1.5);
export const laneOffset = (lane: number) => (lane - (ROAD.lanes - 1) / 2) * ROAD.laneWidth;
export const laneX = (lane: number, s: number) => roadCenter(s) + laneOffset(lane);
export const validLane = (lane: number) => Number.isInteger(lane) && lane >= 0 && lane < ROAD.lanes;
export const nearestLane = (x: number, s: number) => clamp(Math.round((x - roadCenter(s)) / ROAD.laneWidth + 1), 0, ROAD.lanes - 1);
export function signalAt(s: number, time: number) {
  const index = Math.max(0, Math.ceil((s - ROAD.firstSignal + 3) / ROAD.signalSpacing));
  const position = ROAD.firstSignal + index * ROAD.signalSpacing;
  const phase = ((time + index * 8) % ROAD.signalPeriod + ROAD.signalPeriod) % ROAD.signalPeriod;
  return { position, distance: position - s, state: (phase >= ROAD.signalPeriod - ROAD.redDuration ? 'red' : 'green') as 'red' | 'green' };
}
