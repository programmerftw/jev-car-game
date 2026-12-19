import { PHYSICS } from '@/config/simulation';
export class SimulationClock {
  accumulator = 0;
  time = 0;
  advance(delta: number, speed: number, step: (dt: number) => void) {
    if (!Number.isFinite(delta) || delta <= 0) return 0;
    this.accumulator += Math.min(delta, PHYSICS.maxFrameDelta) * speed;
    let steps = 0;
    while (this.accumulator >= PHYSICS.dt && steps < PHYSICS.maxSteps) {
      step(PHYSICS.dt); this.time += PHYSICS.dt; this.accumulator -= PHYSICS.dt; steps++;
    }
    if (steps === PHYSICS.maxSteps) this.accumulator %= PHYSICS.dt;
    return this.accumulator / PHYSICS.dt;
  }
  reset() { this.time = 0; this.accumulator = 0; }
}
