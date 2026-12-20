import { JEV } from '@/config/simulation';
import { brakingDistance } from '@/engine/world/RoadNetwork';
import type { DrivingState, JevDecision } from '@/types/simulation';
import { upstreamResponseSchema } from './JevDecisionSchema';

export const ACTION_CRITERIA = {
  ACCELERATE: 'Increase speed toward the limit with room ahead, including when the light is distant. Start from rest when the gap opens and the stop line is not due.',
  MAINTAIN: 'Hold appropriate cruising or following speed. Do not stay stopped when clear to move.',
  BRAKE: 'Slow for an unsafe closing gap, imminent obstacle, or stopForSignal=true. Do not brake just because a distant light is red or another lane is closed.',
  CHANGE_LANE_LEFT: 'Move one lane left (lane index minus one) to improve progress only when left.available and left.safe are true, ego is moving and not already changing lanes.',
  CHANGE_LANE_RIGHT: 'Move one lane right (lane index plus one) to improve progress only when right.available and right.safe are true, ego is moving and not already changing lanes.',
};
export function buildRequest(state: DrivingState, model = 'jev-latest') {
  const { environment, ego } = state;
  const approach = brakingDistance(ego.speed) + Math.max(0.5, ego.speed * 0.6);
  const context = {
    ...state,
    environment: {
      ...environment,
      stopForSignal: environment.signal === 'red' && environment.signalDistance <= approach,
      brakingDistance: Math.round(brakingDistance(ego.speed) * 10) / 10,
    },
  };
  return { model, state: context, questions: { driving_action: { type: 'choice', instructions: 'Choose one safe action. Units: m, m/s, m/s². Lane 0 is leftmost. A null gap is clear. Prevent collisions, obey stopForSignal (bumper to stop line), then make progress. If obstacleDistance is null, no barrier blocks your path. Merge left early from a closing right lane when safe. Otherwise prefer staying in lane. Finish a lane change before another. Only you can initiate acceleration; local safety can only restrict motion.', criteria: ACTION_CRITERIA } } };
}
export class JevError extends Error {
  constructor(public code: string, message: string, public status = 503, public retryAfterMs = 0) { super(message); this.name = 'JevError'; }
}
export function retryDelay(header: string | null, now = Date.now()) {
  if (!header) return 0;
  const seconds = Number(header);
  return Math.min(300000, Math.max(0, Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now || 0));
}
export interface JevConfig { apiKey?: string; baseUrl?: string; model?: string; timeoutMs?: number }
export async function requestJev(state: DrivingState, config: JevConfig, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<JevDecision> {
  if (!config.apiKey) throw new JevError('NOT_CONFIGURED', 'Jev API key is missing. The vehicle is held safely.');
  const base = config.baseUrl ?? 'https://api.typesafe.ai/v1';
  const url = new URL(base);
  if (url.protocol !== 'https:' || !['api.typesafe.ai', 'api.us.typesafe.ai'].includes(url.hostname) || url.username || url.password || url.port || url.pathname.replace(/\/$/, '') !== '/v1') throw new JevError('CONFIGURATION', 'JEV_BASE_URL must be an official TypeSafe HTTPS /v1 endpoint.');
  const model = config.model ?? 'jev-latest';
  if (!/^jev-[a-zA-Z0-9.-]+$/.test(model)) throw new JevError('CONFIGURATION', 'Only a Jev model can control this vehicle.');
  const timeout = AbortSignal.timeout(config.timeoutMs ?? JEV.timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const start = performance.now();
  try {
    const response = await fetcher(`${base.replace(/\/$/, '')}/systemone`, { method: 'POST', headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(buildRequest(state, model)), signal: combined, cache: 'no-store', redirect: 'error' });
    if (!response.ok) {
      const code = response.status === 401 || response.status === 403 ? 'AUTHENTICATION' : response.status === 429 ? 'RATE_LIMITED' : response.status === 529 ? 'OVERLOADED' : 'UPSTREAM_ERROR';
      const message = code === 'AUTHENTICATION' ? 'Jev rejected the API credentials.' : code === 'RATE_LIMITED' ? 'Jev rate limit reached. Retrying after backoff.' : `Jev is unavailable (HTTP ${response.status}).`;
      throw new JevError(code, message, response.status === 429 ? 429 : 503, retryDelay(response.headers.get('retry-after')));
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch (error) {
      if (combined.aborted) throw error;
      throw new JevError('INVALID_RESPONSE', 'Jev returned malformed JSON.', 502);
    }
    const parsed = upstreamResponseSchema.safeParse(payload);
    if (!parsed.success) throw new JevError('INVALID_RESPONSE', 'Jev returned an invalid structured decision.', 502);
    const answer = parsed.data.answers.driving_action;
    return { action: answer.choice, confidence: answer.confidence, probabilities: answer.probabilities, model: parsed.data.model, latencyMs: Math.round(performance.now() - start) };
  } catch (e) {
    if (e instanceof JevError) throw e;
    if (signal?.aborted) throw new JevError('CANCELLED', 'Jev request cancelled.', 499);
    if (timeout.aborted) throw new JevError('TIMEOUT', 'Jev request timed out. The vehicle is stopping safely.', 504);
    throw new JevError('CONNECTION', 'Unable to reach Jev. The vehicle is stopping safely.');
  }
}
