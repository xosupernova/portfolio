import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import {
  createMemoryKv,
  type MemoryKv,
  resetMockEnv,
} from '../mocks/cloudflare-workers';

const ctx = {
  request: new Request('https://n0va.dev/api/now-playing'),
} as unknown as APIContext;

function tokenResponse() {
  return new Response(
    JSON.stringify({ access_token: 'mock-access-token', expires_in: 3600 }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('GET /api/now-playing', () => {
  let kv: MemoryKv;

  beforeEach(() => {
    vi.resetModules();
    kv = createMemoryKv();
    resetMockEnv({
      COMMIT_KV: kv,
      SPOTIFY_CLIENT_ID: 'client-id',
      SPOTIFY_CLIENT_SECRET: 'client-secret',
      SPOTIFY_REFRESH_TOKEN: 'refresh-token',
    });
  });

  it('returns currently playing audio track and persists idle fallback to KV', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            is_playing: true,
            progress_ms: 45_000,
            currently_playing_type: 'track',
            item: {
              name: 'Typhoons',
              duration_ms: 236_000,
              artists: [{ name: 'Royal Blood' }],
              album: {
                name: 'Typhoons',
                album_type: 'album',
                images: [
                  {
                    url: 'https://i.scdn.co/image/ab67616d00001e02squarecover',
                    width: 300,
                    height: 300,
                  },
                ],
              },
              external_urls: {
                spotify: 'https://open.spotify.com/track/typhoons',
              },
            },
          }),
          { status: 200 },
        ),
      );

    const { GET } = await import('@/pages/api/now-playing');
    const res = await GET(ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');

    const body = (await res.json()) as {
      track: {
        name: string;
        artist: string;
        nowPlaying: boolean;
        progressMs: number;
        remainingMs: number;
        image: string;
      };
    };
    expect(body.track.name).toBe('Typhoons');
    expect(body.track.artist).toBe('Royal Blood');
    expect(body.track.nowPlaying).toBe(true);
    expect(body.track.progressMs).toBe(45_000);
    expect(body.track.remainingMs).toBe(191_000);
    expect(body.track.image).toBe(
      'https://i.scdn.co/image/ab67616d00001e02squarecover',
    );

    const saved = await kv.get('spotify:last-track');
    expect(saved).not.toBeNull();
    expect(JSON.parse(saved as string)).toMatchObject({
      name: 'Typhoons',
      nowPlaying: false,
    });
  });

  it('replaces Spotify music video thumbnails with studio album square cover', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            is_playing: true,
            progress_ms: 12_000,
            currently_playing_type: 'track',
            item: {
              name: 'Gut Genug',
              duration_ms: 189_000,
              artists: [{ name: 'KITSCHKRIEG' }],
              album: {
                name: 'Gut Genug',
                album_type: 'single',
                images: [
                  {
                    url: 'https://i.scdn.co/image/ab6742d3000052b7videothumb',
                    width: 640,
                    height: 360,
                  },
                ],
              },
              external_urls: {
                spotify: 'https://open.spotify.com/track/video123',
              },
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            tracks: {
              items: [
                {
                  name: 'Gut Genug',
                  artists: [{ name: 'KITSCHKRIEG' }],
                  album: {
                    name: 'Gut Genug',
                    album_type: 'single',
                    images: [
                      {
                        url: 'https://i.scdn.co/image/ab67616d00001e02singlecover',
                        width: 300,
                        height: 300,
                      },
                    ],
                  },
                },
                {
                  name: 'Gut Genug',
                  artists: [{ name: 'KITSCHKRIEG' }],
                  album: {
                    name: 'ZWEI',
                    album_type: 'album',
                    images: [
                      {
                        url: 'https://i.scdn.co/image/ab67616d00001e02zweialbum',
                        width: 300,
                        height: 300,
                      },
                    ],
                  },
                },
              ],
            },
          }),
          { status: 200 },
        ),
      );

    const { GET } = await import('@/pages/api/now-playing');
    const res = await GET(ctx);
    const body = (await res.json()) as { track: { image: string } };
    expect(body.track.image).toBe(
      'https://i.scdn.co/image/ab67616d00001e02zweialbum',
    );
  });

  it('ignores podcasts/episodes and falls back to KV last played track when Spotify returns empty', async () => {
    await kv.put(
      'spotify:last-track',
      JSON.stringify({
        name: 'Saved Track',
        artist: 'Saved Artist',
        album: 'Saved Album',
        image: 'https://i.scdn.co/image/ab67616d00001e02saved',
        url: 'https://open.spotify.com/track/saved',
        nowPlaying: false,
        fetchedAt: Date.now() - 60_000,
      }),
    );

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            is_playing: true,
            currently_playing_type: 'episode',
            item: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), { status: 200 }),
      );

    const { GET } = await import('@/pages/api/now-playing');
    const res = await GET(ctx);
    const body = (await res.json()) as {
      track: { name: string; nowPlaying: boolean };
    };
    expect(body.track.name).toBe('Saved Track');
    expect(body.track.nowPlaying).toBe(false);
  });
});
