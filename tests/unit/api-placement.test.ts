import { describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import { GET } from '@/pages/api/placement';

function makeContext(
  headers: Record<string, string> = {},
  cf?: { colo?: string; country?: string; city?: string },
): APIContext {
  const request = new Request('https://n0va.dev/api/placement', { headers });
  if (cf) {
    Object.assign(request, { cf });
  }
  return { request } as unknown as APIContext;
}

describe('GET /api/placement', () => {
  it('returns placement metadata with Cache-Control: no-store', async () => {
    const res = await GET(
      makeContext(
        { 'cf-placement': 'remote-LHR', 'cf-ray': 'abc123-MAN' },
        { colo: 'MAN', country: 'GB', city: 'Manchester' },
      ),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.colo).toBe('MAN');
    expect(body.country).toBe('GB');
    expect(body.city).toBe('Manchester');
    expect(body.ray).toBe('abc123-MAN');
    expect(body.httpHeader).toBe('remote-LHR');
  });

  it('handles missing Cloudflare headers gracefully', async () => {
    const res = await GET(makeContext());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.placement).toBe('dev');
    expect(body.colo).toBeNull();
    expect(body.ray).toBeNull();
  });
});
