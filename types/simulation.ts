import type { Density } from '@/config/simulation';
export const ACTIONS = ['ACCELERATE', 'MAINTAIN', 'BRAKE', 'CHANGE_LANE_LEFT', 'CHANGE_LANE_RIGHT'] as const;
export type Action = typeof ACTIONS[number];
export type VehicleKind = 'hatchback' | 'sedan' | 'suv' | 'bus' | 'truck';
export interface Pose { x: number; y: number; s: number; heading: number }
export interface EgoState extends Pose {
  speed: number; lateralSpeed: number; acceleration: number; steer: number; yawRate: number;
  lane: number; targetLane: number; wheelSpin: number; brake: number; distance: number;
}
export interface TrafficVehicle extends Pose {
  id: number; kind: VehicleKind; lane: number; targetLane: number; speed: number;
  acceleration: number; desiredSpeed: number; length: number; width: number;
  color: string; changeStarted: number; changeFromX: number; lastChange: number; wheelSpin: number;
}
export interface LaneObservation {
  available: boolean; safe: boolean; frontGap: number | null; rearGap: number | null;
  frontSpeed: number | null; rearSpeed: number | null;
}
export interface DrivingState {
  session: number; sequence: number; simTime: number;
  ego: { lane: number; targetLane: number; speed: number; acceleration: number; heading: number; steering: number; targetSpeed: number; changingLane: boolean };
  front: { id: number | null; distance: number | null; speed: number | null; relativeSpeed: number; ttc: number | null; braking: boolean };
  left: LaneObservation; right: LaneObservation;
  environment: { density: Density; curvature: number; laneCount: number; laneWidth: number; speedLimit: number; signalDistance: number; signal: 'red' | 'green'; obstacleDistance: number | null; roadOffset: number };
}
export interface JevDecision { action: Action; confidence: number; probabilities: Record<Action, number>; model: string; latencyMs: number }
export interface DecisionRecord extends JevDecision { id: number; time: number; accepted: boolean; reason: string; stateSummary: string }
export type Connection = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'retrying';
export interface SafetyEvent { time: number; reason: string }
export interface Snapshot {
  ready: boolean; running: boolean; time: number; speed: number; acceleration: number; lane: number;
  targetLane: number; distance: number; collisions: number; trafficCount: number; density: Density;
  connection: Connection; error: string | null; retryIn: number; action: Action | null; latencyMs: number | null;
  confidence: number | null; decisionCount: number; rejectedCount: number; decisions: DecisionRecord[];
  safety: string | null; interventions: SafetyEvent[]; frontGap: number | null; signal: 'red' | 'green';
  signalDistance: number; fps: number; simSpeed: number; seed: number;
}
