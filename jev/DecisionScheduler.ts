import { JEV } from '@/config/simulation';
import type { Connection, DrivingState, JevDecision } from '@/types/simulation';
import { decisionSchema } from './JevDecisionSchema';
export class TransportError extends Error {
  constructor(message: string, public retryAfterMs = 0) { super(message); }
}
export async function fetchDecision(state: DrivingState, signal: AbortSignal): Promise<JevDecision> {
  const timeout = AbortSignal.timeout(JEV.timeoutMs + 1500);
  const response = await fetch('/api/jev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state), signal: AbortSignal.any([signal, timeout]) });
  const data = await response.json();
  if (!response.ok) throw new TransportError(typeof data.error === 'string' ? data.error : 'Jev is disconnected.', Number(data.retryAfterMs) || 0);
  const parsed = decisionSchema.safeParse(data);
  if (!parsed.success) throw new TransportError('Jev returned an invalid decision.');
  return parsed.data;
}
export class DecisionScheduler {
  connection: Connection = 'idle';
  error: string | null = null;
  inFlight = false;
  nextAt = 0;
  failures = 0;
  private generation = 0;
  private controller?: AbortController;
  private lastStart = -Infinity;
  constructor(private transport = fetchDecision, private now = () => performance.now()) {}
  trigger() { this.nextAt = Math.min(this.nextAt, this.lastStart + JEV.minIntervalMs); }
  cancel() { this.generation++; this.controller?.abort(); this.controller = undefined; this.inFlight = false; this.connection = 'idle'; this.nextAt = 0; this.lastStart = -Infinity; this.error = null; this.failures = 0; }
  async tick(state: DrivingState, apply: (decision: JevDecision, original: DrivingState, ageMs: number) => void) {
    const now = this.now();
    if (this.inFlight || now < this.nextAt) return;
    this.inFlight = true; this.lastStart = now;
    const token = this.generation;
    const controller = new AbortController(); this.controller = controller;
    if (this.connection !== 'connected') this.connection = this.failures ? 'retrying' : 'connecting';
    try {
      const decision = await this.transport(state, controller.signal);
      if (token !== this.generation || controller.signal.aborted) return;
      const age = this.now() - now;
      if (age > JEV.staleMs) throw new TransportError('Jev reply arrived too late. Vehicle held safely.');
      this.connection = 'connected'; this.error = null; this.failures = 0;
      this.nextAt = Math.max(now + JEV.intervalMs, this.now() + 100);
      apply(decision, state, age);
    } catch (e) {
      if (token !== this.generation || controller.signal.aborted) return;
      this.failures++; this.connection = 'disconnected';
      this.error = e instanceof Error ? e.message : 'Jev is disconnected.';
      const backoff = Math.min(JEV.maxBackoffMs, 1000 * 2 ** Math.min(this.failures, 5));
      this.nextAt = this.now() + Math.max(backoff, e instanceof TransportError ? e.retryAfterMs : 0);
    } finally { if (token === this.generation) { this.inFlight = false; this.controller = undefined; } }
  }
}
