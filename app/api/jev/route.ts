import { NextResponse } from 'next/server';
import { drivingStateSchema } from '@/jev/JevDecisionSchema';
import { JevError, requestJev } from '@/jev/JevAdapter';
export const runtime = 'nodejs';
export const maxDuration = 15;
export const dynamic = 'force-dynamic';
// Process-local guard complements the browser scheduler. Deployment should add authenticated access.
let active = 0;
let nextAllowedAt = 0;
const noStore = { 'Cache-Control': 'no-store' };
export async function GET() { return NextResponse.json({ configured: Boolean(process.env.JEV_API_KEY), model: process.env.JEV_MODEL ?? 'jev-latest', provider: 'TypeSafe Jev', cadenceMs: 1000 }, { headers: noStore }); }
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  // Next's internal URL may use localhost even when the browser connects to 127.0.0.1.
  // The incoming Host header retains the public authority and cannot be changed by browser JS.
  const publicUrl = new URL(request.url);
  publicUrl.host = request.headers.get('host') ?? publicUrl.host;
  const protocol = request.headers.get('x-forwarded-proto');
  if (protocol === 'http' || protocol === 'https') publicUrl.protocol = `${protocol}:`;
  if (origin && origin !== publicUrl.origin) return NextResponse.json({ error: 'Origin is not allowed.', code: 'ORIGIN' }, { status: 403, headers: noStore });
  if (Number(request.headers.get('content-length') ?? 0) > 12000) return NextResponse.json({ error: 'State payload too large.', code: 'VALIDATION' }, { status: 413, headers: noStore });
  let raw: unknown;
  try { const text = await request.text(); if (text.length > 12000) return NextResponse.json({ error: 'State payload too large.', code: 'VALIDATION' }, { status: 413, headers: noStore }); raw = JSON.parse(text); }
  catch { return NextResponse.json({ error: 'Expected valid JSON.', code: 'VALIDATION' }, { status: 400, headers: noStore }); }
  const state = drivingStateSchema.safeParse(raw);
  if (!state.success) return NextResponse.json({ error: 'Invalid driving state.', code: 'VALIDATION' }, { status: 400, headers: noStore });
  if (active >= 2 || Date.now() < nextAllowedAt) return NextResponse.json({ error: 'Jev request already pending or rate limited.', code: 'RATE_LIMITED', retryAfterMs: 1000 }, { status: 429, headers: { ...noStore, 'Retry-After': '1' } });
  active++; nextAllowedAt = Date.now() + 350;
  try {
    const decision = await requestJev(state.data, { apiKey: process.env.JEV_API_KEY, baseUrl: process.env.JEV_BASE_URL, model: process.env.JEV_MODEL }, request.signal);
    console.info(JSON.stringify({ event: 'jev_decision', session: state.data.session, sequence: state.data.sequence, action: decision.action, model: decision.model, latencyMs: decision.latencyMs }));
    return NextResponse.json(decision, { headers: noStore });
  } catch (error) {
    const e = error instanceof JevError ? error : new JevError('INTERNAL', 'Jev request failed.');
    console.warn(JSON.stringify({ event: 'jev_error', code: e.code, status: e.status, sequence: state.data.sequence }));
    return NextResponse.json({ error: e.message, code: e.code, retryAfterMs: e.retryAfterMs }, { status: e.status, headers: { ...noStore, ...(e.retryAfterMs ? { 'Retry-After': String(Math.ceil(e.retryAfterMs / 1000)) } : {}) } });
  } finally { active--; }
}
