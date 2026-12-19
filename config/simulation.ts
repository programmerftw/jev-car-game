export const PHYSICS = {
  dt: 1 / 60, maxFrameDelta: 0.12, maxSteps: 16,
  mass: 1450, wheelbase: 2.72, frontAxle: 1.18, rearAxle: 1.54,
  length: 4.5, width: 1.82, wheelRadius: 0.33,
  maxSpeed: 16.67, maxAcceleration: 2.8, comfortBrake: 3.2, emergencyBrake: 8.5,
  maxSteer: 0.48, steerRate: 0.65, grip: 0.95,
  cornerStiffnessFront: 65000, cornerStiffnessRear: 70000,
  dragArea: 0.66, airDensity: 1.225, rollingResistance: 0.013,
  suspensionHeight: 0.76, suspensionStiffness: 65000, suspensionDamping: 15000,
  laneChangeDuration: 4, laneChangeCooldown: 5, headway: 1.65, minGap: 3,
} as const;
export const ROAD = { lanes: 3, laneWidth: 3.8, shoulder: 1.1, speedLimit: 16.67, signalSpacing: 320, firstSignal: 210, signalPeriod: 46, redDuration: 18 } as const;
export const JEV = { intervalMs: 1000, minIntervalMs: 750, timeoutMs: 6000, staleMs: 3500, leaseMs: 4500, maxBackoffMs: 30000, minConfidence: 0.15 } as const;
export const TRAFFIC = { maxVehicles: 64, behind: 100, ahead: 360, laneChangeDuration: 4.5, laneChangeCooldown: 8, mobilThreshold: 0.35, politeness: 0.3, maxRearBrake: 3.5 } as const;
export const DENSITIES = ['light', 'medium', 'heavy', 'stop-go', 'bottleneck'] as const;
export type Density = typeof DENSITIES[number];
export const DENSITY_CONFIG: Record<Density, { count: number; spacing: number; label: string }> = {
  light: { count: 18, spacing: 46, label: 'Light flow' },
  medium: { count: 30, spacing: 30, label: 'City flow' },
  heavy: { count: 48, spacing: 19, label: 'Rush hour' },
  'stop-go': { count: 54, spacing: 16, label: 'Stop & go' },
  bottleneck: { count: 42, spacing: 22, label: 'Lane closure' },
};
