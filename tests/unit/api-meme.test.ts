import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, resetMemeMemoryCache } from '@/pages/api/meme';
import { createMemoryKv, resetMockEnv } from '../mocks/cloudflare-workers';

const invokeGet = () =>
  GET({
    request: new Request('https://n0va.dev/api/meme'),
  } as Parameters<typeof GET>[0]);

describe('GET /api/meme', () => {
  beforeEach(() => {
    resetMockEnv();
    resetMemeMemoryCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('filters NSFW/disallowed hosts, caches in KV, and serves cached memes', async () => {
    const kv = createMemoryKv();
    resetMockEnv({ COMMIT_KV: kv });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          memes: [
            {
              title: 'Greggs queue',
              url: 'https://i.redd.it/greggs.png',
              postLink: 'https://redd.it/abc123',
              nsfw: false,
              spoiler: false,
            },
            {
              title: 'Blocked NSFW',
              url: 'https://i.redd.it/nsfw.png',
              postLink: 'https://redd.it/nsfw',
              nsfw: true,
            },
            {
              title: 'Disallowed Host',
              url: 'https://evil.example/meme.png',
              postLink: 'https://redd.it/evil',
              nsfw: false,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const firstRes = await invokeGet();
    expect(firstRes.status).toBe(200);
    const firstBody = (await firstRes.json()) as {
      memes: { title: string; url: string; permalink: string }[];
    };
    expect(firstBody.memes).toEqual([
      {
        title: 'Greggs queue',
        url: 'https://i.redd.it/greggs.png',
        permalink: 'https://redd.it/abc123',
      },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second request hits KV without calling upstream fetch again
    const secondRes = await invokeGet();
    const secondBody = (await secondRes.json()) as {
      memes: { title: string }[];
    };
    expect(secondBody.memes).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns an empty list gracefully when upstream fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('Blocked', { status: 503 })),
    );

    const res = await invokeGet();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ memes: [] });
  });
});
