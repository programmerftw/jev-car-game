import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { initializeRapier } from '@/engine/physics/PhysicsWorld';
import { SimulationManager } from '@/engine/simulation/SimulationManager';
import { DecisionScheduler } from '@/jev/DecisionScheduler';
import { mockedDecision } from '../fixtures';
let engines: SimulationManager[] = [];
beforeAll(() => initializeRapier());
afterEach(() => { engines.forEach(e => e.dispose()); engines = []; });
const create = () => { const e = new SimulationManager(); engines.push(e); return e; };
describe('integrated simulation lifecycle (mocked Jev provider)', () => {
  it('pauses physics, invalidates control, and resets all metrics on restart', async () => {
    const e = create(); e.scheduler = new DecisionScheduler(async () => mockedDecision()); e.start(); e.advance(0.1); await new Promise(r => setTimeout(r, 0)); for (let i = 0; i < 120; i++) e.advance(1 / 60);
    expect(e.clock.time).toBeGreaterThan(1); expect(e.physics.state.speed).toBeGreaterThan(0); e.pause(); const s = e.physics.state.s, time = e.clock.time; e.advance(0.1); expect(e.clock.time).toBe(time); expect(e.physics.state.s).toBe(s);
    const session = e.session; e.restart(); expect(e.session).toBe(session + 1); expect(e.physics.state.speed).toBe(0); expect(e.clock.time).toBe(0); expect(e.decisionCount).toBe(0); expect(e.decisions).toEqual([]); expect(e.physics.collisions).toBe(0); expect(e.scheduler.inFlight).toBe(false);
  });
  it('cannot execute a reply from a previous simulation session', () => { const e = create(), prior = e.state(); e.restart(); e.applyDecision(mockedDecision(), prior, 100); expect(e.controller.action).toBeNull(); expect(e.decisions[0].accepted).toBe(false); expect(e.lastAcceptedAt).toBe(-Infinity); });
  it('keeps traffic and rendering clock running during Jev outage while ego remains safe', async () => { const e = create(); e.scheduler = new DecisionScheduler(async () => { throw new Error('Network disconnected'); }); e.start(); const s = e.traffic.vehicles[0].s; e.advance(0.1); await new Promise(r => setTimeout(r, 0)); for (let i = 0; i < 120; i++) e.advance(1 / 60); expect(e.traffic.vehicles[0].s).toBeGreaterThan(s); expect(e.physics.state.speed).toBeLessThan(0.05); expect(e.scheduler.connection).toBe('disconnected'); expect(e.controller.action).toBeNull(); });
});
