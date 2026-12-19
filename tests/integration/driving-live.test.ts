import { expect, it } from 'vitest';
import nextEnv from '@next/env';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { initializeRapier, PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { TrafficSimulation } from '@/engine/traffic/TrafficSimulation';
import { EgoVehicleController } from '@/engine/controller/EgoVehicleController';
import { requestJev } from '@/jev/JevAdapter';
import { encodeState } from '@/jev/StateEncoder';
import { validateDecision } from '@/jev/DecisionValidator';
import { decisionSchema } from '@/jev/JevDecisionSchema';
import type { DrivingState } from '@/types/simulation';

// Optional file relay lets a restricted runner consume actual /api/jev HTTP responses.
// It never supplies defaults or generated answers; absent responses time out and fail.
async function realDecision(state: DrivingState) {
  const relay = process.env.JEV_LIVE_RELAY_DIR;
  if (!relay) return requestJev(state, { apiKey: process.env.JEV_API_KEY, baseUrl: process.env.JEV_BASE_URL, model: process.env.JEV_MODEL, timeoutMs: 10000 });
  await mkdir(relay, { recursive: true });
  await writeFile(join(relay, `request-${state.sequence}.json`), JSON.stringify(state));
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try { return decisionSchema.parse(JSON.parse(await readFile(join(relay, `response-${state.sequence}.json`), 'utf8'))); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error('Actual Jev HTTP response did not arrive before the live-test deadline');
}
it.skipIf(process.env.JEV_DRIVING_LIVE !== '1')('drives the physical vehicle through traffic using twenty actual Jev decisions', async () => {
  nextEnv.loadEnvConfig(process.cwd()); await initializeRapier();
  const physics = new PhysicsWorld(), traffic = new TrafficSimulation('medium', 2026), controller = new EgoVehicleController();
  traffic.initialize(physics.state);
  const records = [];
  let time = 0, accepted = 0;
  try {
    for (let sequence = 1; sequence <= 20; sequence++) {
      const original = encodeState(physics.state, traffic, time, 1, sequence, !!controller.maneuver, controller.targetSpeed);
      const decision = await realDecision(original);
      let rejection = validateDecision(decision, original, original, decision.latencyMs, controller.lastLaneChange);
      if (!rejection) rejection = controller.accept(decision.action, physics.state, time);
      if (!rejection) accepted++;
      for (let step = 0; step < 60; step++) {
        traffic.update(1 / 60, time, physics.state); physics.syncTraffic(traffic.vehicles);
        physics.step(1 / 60, controller.update(physics.state, traffic, time, !rejection, physics.collisions > 0)); time += 1 / 60;
      }
      records.push({ sequence, action: decision.action, model: decision.model, confidence: decision.confidence, latencyMs: decision.latencyMs, rejection, speed: +physics.state.speed.toFixed(2), distance: +physics.state.distance.toFixed(2), lane: physics.state.lane, collisions: physics.collisions });
    }
    console.info(JSON.stringify({ realJevDriving: true, simulatedSeconds: 20, accepted, distance: physics.state.distance, collisions: physics.collisions, records }));
    if (process.env.JEV_LIVE_RELAY_DIR) await writeFile(join(process.env.JEV_LIVE_RELAY_DIR, 'result.json'), JSON.stringify(records, null, 2));
    expect(accepted).toBeGreaterThan(10); expect(physics.state.distance).toBeGreaterThan(30); expect(physics.collisions).toBe(0);
  } finally { physics.dispose(); }
}, 180000);
