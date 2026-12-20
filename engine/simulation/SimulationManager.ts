import { JEV, type Density } from '@/config/simulation';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { EgoVehicleController } from '@/engine/controller/EgoVehicleController';
import { DecisionScheduler } from '@/jev/DecisionScheduler';
import { validateDecision } from '@/jev/DecisionValidator';
import { encodeState } from '@/jev/StateEncoder';
import { SimulationClock } from './SimulationClock';
import type { DecisionRecord, DrivingState, JevDecision, SafetyEvent, Snapshot } from '@/types/simulation';
export class SimulationManager {
  physics = new PhysicsWorld();
  traffic: TrafficSimulation;
  controller = new EgoVehicleController();
  scheduler = new DecisionScheduler();
  clock = new SimulationClock();
  running = false;
  simSpeed = 1;
  session = 1;
  sequence = 0;
  lastAcceptedAt = -Infinity;
  decisions: DecisionRecord[] = [];
  interventions: SafetyEvent[] = [];
  decisionCount = 0;
  rejectedCount = 0;
  fps = 60;
  alpha = 0;
  private lastPublish = 0;
  private previousHazard = '';
  private lastSafety: string | null = null;
  private disposed = false;
  private listeners = new Set<() => void>();
  private snapshot!: Snapshot;
  constructor(public density: Density = 'medium', public seed = 2026) { this.traffic = new TrafficSimulation(density, seed); this.traffic.initialize(this.physics.state); this.physics.syncTraffic(this.traffic.vehicles); this.publish(); }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.snapshot;
  state(): DrivingState { return encodeState(this.physics.state, this.traffic, this.clock.time, this.session, this.sequence, !!this.controller.maneuver, this.controller.targetSpeed); }
  start() { if (this.disposed) return; this.running = true; this.publish(); }
  pause() { this.running = false; this.scheduler.cancel(); this.lastAcceptedAt = -Infinity; this.clock.accumulator = 0; this.publish(); }
  restart(density: Density = this.density) {
    this.scheduler.cancel(); this.session++; this.physics.dispose(); this.physics = new PhysicsWorld(); this.density = density;
    this.traffic = new TrafficSimulation(density, this.seed); this.traffic.initialize(this.physics.state); this.physics.syncTraffic(this.traffic.vehicles);
    this.controller = new EgoVehicleController(); this.clock.reset(); this.decisions = []; this.interventions = []; this.decisionCount = 0; this.rejectedCount = 0;
    this.sequence = 0; this.lastAcceptedAt = -Infinity; this.alpha = 0; this.lastSafety = null; this.previousHazard = ''; this.running = false; this.publish();
  }
  setDensity(density: Density) { const running = this.running; this.restart(density); if (running) this.start(); }
  setSpeed(speed: number) { if ([0.5, 1, 2].includes(speed)) { this.simSpeed = speed; this.scheduler.setSpeed(speed); this.publish(); } }
  brakeWave() { this.traffic.slowdownUntil = this.clock.time + 10; this.scheduler.trigger(); }
  retry() { this.scheduler.cancel(); this.publish(); }
  applyDecision(decision: JevDecision, original: DrivingState, age: number, now = performance.now()) {
    const current = this.state();
    let reason = this.physics.collisions > 0 ? 'Collision safety latch' : validateDecision(decision, original, current, age, this.controller.lastLaneChange);
    if (!reason) reason = this.controller.accept(decision.action, this.physics.state, this.clock.time, this.simSpeed);
    if (!reason) this.lastAcceptedAt = now;
    else this.scheduler.trigger();
    this.decisionCount++; if (reason) this.rejectedCount++;
    this.decisions.unshift({ ...decision, id: this.decisionCount, time: this.clock.time, accepted: !reason, reason: reason ?? 'Executed through vehicle controller', stateSummary: `Lane ${original.ego.lane + 1} · ${(original.ego.speed * 3.6).toFixed(0)} km/h · gap ${original.front.distance?.toFixed(0) ?? 'clear'} m` });
    this.decisions.length = Math.min(this.decisions.length, 60); this.publish();
  }
  advance(delta: number, now = performance.now()) {
    if (this.disposed) return;
    if (delta > 0) this.fps += (Math.min(120, 1 / delta) - this.fps) * 0.03;
    if (this.running) {
      this.alpha = this.clock.advance(delta, this.simSpeed, dt => {
        const ego = this.physics.state;
        this.traffic.update(dt, this.clock.time, ego); this.physics.syncTraffic(this.traffic.vehicles); this.physics.syncObstacle(this.density === 'bottleneck');
        const lease = this.scheduler.connection === 'connected' && now - this.lastAcceptedAt < JEV.leaseMs / Math.max(1, this.simSpeed);
        const input = this.controller.update(ego, this.traffic, this.clock.time, lease, this.physics.collisions > 0);
        this.physics.step(dt, input);
        if (this.controller.safety && this.controller.safety !== this.lastSafety) {
          this.interventions.unshift({ time: this.clock.time, reason: this.controller.safety }); this.interventions.length = Math.min(30, this.interventions.length);
        }
        this.lastSafety = this.controller.safety;
      });
      if (!this.scheduler.inFlight && now >= this.scheduler.nextAt) {
        this.sequence++;
        void this.scheduler.tick(this.state(), (decision, original, age) => { if (this.running && !this.disposed) this.applyDecision(decision, original, age); });
      }
    }
    if (this.running && now - this.lastPublish >= 100) {
      const state = this.state();
      const hazard = `${state.environment.signal}:${state.front.id}:${state.front.braking}:${state.front.ttc !== null && state.front.ttc < 3}:${state.ego.changingLane}:${state.left.safe}:${state.right.safe}`;
      if (hazard !== this.previousHazard && this.scheduler.connection === 'connected') this.scheduler.trigger();
      this.previousHazard = hazard; this.lastPublish = now; this.publish();
    }
  }
  publish() {
    const ego = this.physics.state, state = this.state(), latest = this.decisions[0];
    this.snapshot = { ready: true, running: this.running, time: this.clock.time, speed: ego.speed, acceleration: ego.acceleration, lane: ego.lane, targetLane: ego.targetLane,
      distance: ego.distance, collisions: this.physics.collisions, trafficCount: this.traffic.vehicles.length, density: this.density, connection: this.scheduler.connection,
      error: this.scheduler.error, retryIn: Math.max(0, Math.ceil((this.scheduler.nextAt - performance.now()) / 1000)), action: this.controller.action, latencyMs: latest?.latencyMs ?? null, confidence: latest?.confidence ?? null, decisionCount: this.decisionCount,
      rejectedCount: this.rejectedCount, decisions: [...this.decisions], safety: this.controller.safety, interventions: [...this.interventions], frontGap: state.front.distance,
      signal: state.environment.signal, signalDistance: state.environment.signalDistance, fps: this.fps, simSpeed: this.simSpeed, seed: this.seed };
    for (const listener of this.listeners) listener();
  }
  dispose() { if (this.disposed) return; this.disposed = true; this.scheduler.cancel(); this.physics.dispose(); this.listeners.clear(); }
}
