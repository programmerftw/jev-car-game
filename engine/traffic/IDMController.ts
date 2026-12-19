import { clamp } from '@/engine/math';
import type { VehicleKind } from '@/types/simulation';
export interface IDMParams { acceleration: number; brake: number; headway: number; minGap: number; maxBrake: number }
export const VEHICLE_TYPES: Record<VehicleKind, IDMParams & { length: number; width: number; maxSpeed: number }> = {
  hatchback: { length: 3.9, width: 1.75, maxSpeed: 17, acceleration: 2.3, brake: 2.7, headway: 1.35, minGap: 2.5, maxBrake: 8 },
  sedan: { length: 4.5, width: 1.82, maxSpeed: 16.7, acceleration: 2, brake: 2.6, headway: 1.5, minGap: 2.7, maxBrake: 8 },
  suv: { length: 4.9, width: 1.95, maxSpeed: 16, acceleration: 1.8, brake: 2.5, headway: 1.6, minGap: 3, maxBrake: 7.5 },
  bus: { length: 10, width: 2.5, maxSpeed: 12.5, acceleration: 1.1, brake: 2, headway: 2, minGap: 3.5, maxBrake: 6 },
  truck: { length: 8.1, width: 2.4, maxSpeed: 13.2, acceleration: 1.2, brake: 2, headway: 1.9, minGap: 3.5, maxBrake: 6 },
};
export function idmAcceleration(speed: number, desiredSpeed: number, gap: number | null, leadSpeed: number, p: IDMParams): number {
  const v = Math.max(0, speed), wanted = Math.max(0.1, desiredSpeed);
  const free = 1 - (v / wanted) ** 4;
  if (gap === null) return clamp(p.acceleration * free, -p.maxBrake, p.acceleration);
  const desiredGap = p.minGap + Math.max(0, v * p.headway + v * (v - leadSpeed) / (2 * Math.sqrt(p.acceleration * p.brake)));
  return clamp(p.acceleration * (free - (desiredGap / Math.max(0.1, gap)) ** 2), -p.maxBrake, p.acceleration);
}
