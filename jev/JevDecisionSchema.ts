import { z } from 'zod';
import { ACTIONS } from '@/types/simulation';
import { DENSITIES } from '@/config/simulation';
const finite = z.number().finite();
const distance = finite.min(-100).max(10000).nullable();
const speed = finite.min(0).max(100).nullable();
const lane = z.number().int().min(0).max(2);
const observation = z.object({ available: z.boolean(), safe: z.boolean(), frontGap: distance, rearGap: distance, frontSpeed: speed, rearSpeed: speed }).strict();
export const drivingStateSchema = z.object({
  session: z.number().int().nonnegative(), sequence: z.number().int().nonnegative(), simTime: finite.min(0).max(1e8),
  ego: z.object({ lane, targetLane: lane, speed: finite.min(0).max(100), acceleration: finite.min(-1000).max(1000), heading: finite.min(-Math.PI).max(Math.PI), steering: finite.min(-1).max(1), targetSpeed: finite.min(0).max(30), changingLane: z.boolean() }).strict(),
  front: z.object({ id: z.number().int().nullable(), distance, speed, relativeSpeed: finite.min(-100).max(100), ttc: finite.min(0).max(1e7).nullable(), braking: z.boolean() }).strict(),
  left: observation, right: observation,
  environment: z.object({ density: z.enum(DENSITIES), curvature: finite.min(-1).max(1), laneCount: z.literal(3), laneWidth: finite.min(3).max(5), speedLimit: finite.min(1).max(30), signalDistance: finite.min(-10).max(1000), signal: z.enum(['red', 'green']), obstacleDistance: distance, roadOffset: finite.min(-100).max(100) }).strict(),
}).strict();
const probability = z.number().finite().min(0).max(1);
export const probabilitiesSchema = z.record(z.enum(ACTIONS), probability);
export const upstreamResponseSchema = z.object({
  model: z.string().regex(/^jev-/),
  answers: z.object({ driving_action: z.object({ type: z.literal('choice'), choice: z.enum(ACTIONS), confidence: probability, probabilities: probabilitiesSchema }) }),
}).refine(r => { const sum = Object.values(r.answers.driving_action.probabilities).reduce((a, b) => a + b, 0); return sum >= 0.95 && sum <= 1.05; }, 'Probabilities must sum to approximately one')
  .refine(r => { const a = r.answers.driving_action; return a.probabilities[a.choice] + 0.005 >= Math.max(...Object.values(a.probabilities)); }, 'Selected action must have the highest probability');
export const decisionSchema = z.object({ action: z.enum(ACTIONS), confidence: probability, probabilities: probabilitiesSchema, model: z.string().regex(/^jev-/), latencyMs: finite.nonnegative() });
