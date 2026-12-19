import { expect, it } from 'vitest';
import nextEnv from '@next/env';
import { requestJev } from '@/jev/JevAdapter';
import { ACTIONS } from '@/types/simulation';
import { state } from '../fixtures';
// Real network integration. Never mocked and never enabled by the standard offline test suite.
it.skipIf(process.env.JEV_LIVE_TEST !== '1')('receives an actual structured driving action from TypeSafe Jev', async () => {
  nextEnv.loadEnvConfig(process.cwd());
  expect(process.env.JEV_API_KEY, 'Set JEV_API_KEY in .env before running npm run test:live').toBeTruthy();
  const result = await requestJev(state(), { apiKey: process.env.JEV_API_KEY, baseUrl: process.env.JEV_BASE_URL, model: process.env.JEV_MODEL, timeoutMs: 10000 });
  expect(ACTIONS).toContain(result.action); expect(result.model).toMatch(/^jev-/); expect(result.confidence).toBeGreaterThanOrEqual(0); expect(result.confidence).toBeLessThanOrEqual(1);
  console.info(JSON.stringify({ realJevIntegration: true, action: result.action, model: result.model, latencyMs: result.latencyMs, confidence: result.confidence }));
}, 15000);
