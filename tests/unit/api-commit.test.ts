import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import { createMemoryKv, resetMockEnv } from '../mocks/cloudflare-workers';

function makeGet(): APIContext {
  return {
    request: new Request('https://n0va.dev/api/commit'),
  } as unknown as APIContext;
}

describe('GET /api/commit', () => {
  beforeEach(() => {
    vi.resetModules();
    resetMockEnv({
      COMMIT_KV: createMemoryKv(),
      REPO_URL: 'https://github.com/xosupernova/portfolio',
      GITHUB_TOKEN: undefined,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('fetches latest commit from GitHub and caches it in KV', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            sha: '462331399e2e8d148a8e052e2b2c49e03347fd6c',
            html_url:
              'https://github.com/xosupernova/portfolio/commit/462331399e2e8d148a8e052e2b2c49e03347fd6c',
          },
        ]),
        { status: 200 },
      ),
    );

    const { GET } = await import('@/pages/api/commit');
    const first = await GET(makeGet());
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      commit: '4623313',
      full: '462331399e2e8d148a8e052e2b2c49e03347fd6c',
      url: 'https://github.com/xosupernova/portfolio/commit/462331399e2e8d148a8e052e2b2c49e03347fd6c',
    });

    const second = await GET(makeGet());
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to stale KV cache or build-time SHA when GitHub returns 401/403', async () => {
    vi.stubGlobal(
      '__BUILD_COMMIT_SHA__',
      'abcdef1234567890abcdef1234567890abcdef12',
    );
    resetMockEnv({
      COMMIT_KV: createMemoryKv(),
      REPO_URL: 'https://github.com/xosupernova/portfolio',
      GITHUB_TOKEN: 'expired-token',
    });

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      .mockResolvedValueOnce(new Response('Rate limited', { status: 403 }));

    const { GET } = await import('@/pages/api/commit');
    const res = await GET(makeGet());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      commit: 'abcdef1',
      full: 'abcdef1234567890abcdef1234567890abcdef12',
      url: 'https://github.com/xosupernova/portfolio/commit/abcdef1234567890abcdef1234567890abcdef12',
    });
  });
});
