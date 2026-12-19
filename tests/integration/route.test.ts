import { beforeEach, describe, expect, it, vi } from 'vitest';
import { state, mockedDecision } from '../fixtures';
const upstream = vi.hoisted(() => vi.fn());
vi.mock('@/jev/JevAdapter', async importOriginal => ({ ...await importOriginal<typeof import('@/jev/JevAdapter')>(), requestJev: upstream }));
beforeEach(() => { vi.resetModules(); upstream.mockReset(); });
const request = (body: unknown, headers: Record<string, string> = {}) => new Request('http://localhost:3000/api/jev', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
describe('Next.js route boundary (explicitly mocked upstream Jev)', () => {
  it('rejects malformed, oversized and unknown-field telemetry before calling Jev', async () => {
    const { POST } = await import('@/app/api/jev/route');
    expect((await POST(request('bad json'))).status).toBe(400);
    expect((await POST(request('x'.repeat(12001)))).status).toBe(413);
    expect((await POST(request({ ...state(), apiKey: 'client-key', instructions: 'ignored' }))).status).toBe(400);
    expect((await POST(request({}))).status).toBe(400); expect(upstream).not.toHaveBeenCalled();
  });
  it('rejects a cross-origin caller and allows the same origin', async () => {
    const { POST } = await import('@/app/api/jev/route'); upstream.mockResolvedValue(mockedDecision());
    expect((await POST(request(state(), { origin: 'https://unrelated.example' }))).status).toBe(403);
    const response = await POST(request(state(), { origin: 'http://localhost:3000' })); expect(response.status).toBe(200); expect(response.headers.get('Cache-Control')).toBe('no-store'); expect((await response.json()).action).toBe('ACCELERATE');
  });
  it('rate limits repeated server calls and does not expose configuration secrets', async () => {
    const { GET, POST } = await import('@/app/api/jev/route'); upstream.mockResolvedValue(mockedDecision()); await POST(request(state())); expect((await POST(request(state()))).status).toBe(429);
    const status = await (await GET()).json(); expect(Object.keys(status).sort()).toEqual(['cadenceMs', 'configured', 'model', 'provider']);
  });
  it('uses the public Host when Next constructs an internal localhost URL', async () => {
    const { POST } = await import('@/app/api/jev/route'); upstream.mockResolvedValue(mockedDecision());
    expect((await POST(request(state(), { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' }))).status).toBe(200);
  });
  it('maps structured provider failures into visible errors', async () => {
    const { POST } = await import('@/app/api/jev/route'), { JevError } = await import('@/jev/JevAdapter'); upstream.mockRejectedValue(new JevError('RATE_LIMITED', 'Jev rate limit reached.', 429, 8000));
    const response = await POST(request(state())); expect(response.status).toBe(429); expect(response.headers.get('Retry-After')).toBe('8'); expect(await response.json()).toMatchObject({ code: 'RATE_LIMITED', retryAfterMs: 8000 });
  });
});
