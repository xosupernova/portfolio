import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';

export const prerender = false;

interface SpotifyImage {
  url: string;
  width?: number;
  height?: number;
}

interface SpotifyArtist {
  name: string;
}

interface SpotifyTrack {
  name: string;
  duration_ms?: number;
  artists: SpotifyArtist[];
  album?: {
    name?: string;
    album_type?: string;
    images?: SpotifyImage[];
  };
  external_urls?: {
    spotify?: string;
  };
}

interface SpotifyCurrentlyPlayingResponse {
  is_playing?: boolean;
  progress_ms?: number;
  currently_playing_type?: string;
  item?: SpotifyTrack | null;
}

interface SpotifyRecentlyPlayedResponse {
  items?: {
    track?: SpotifyTrack;
  }[];
}

interface NormalizedTrack {
  name: string;
  artist: string;
  album: string;
  image: string;
  url: string;
  nowPlaying: boolean;
  progressMs?: number;
  durationMs?: number;
  remainingMs?: number;
  fetchedAt: number;
}

interface CachedPayload {
  track: NormalizedTrack | null;
  expiresAt: number;
}

const PLAYING_CACHE_MS = 3_000;
const IDLE_CACHE_MS = 15_000;
const KV_LAST_TRACK_KEY = 'spotify:last-track';

let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let cachedPayload: CachedPayload | null = null;
let lastKnownTrack: NormalizedTrack | null = null;
let lastSavedKey = '';
let rateLimitedUntil = 0;
let inFlightFetch: Promise<NormalizedTrack | null> | null = null;
const albumArtCache = new Map<string, string>();
const MAX_ART_CACHE = 50;

function toIdleFallback(track: NormalizedTrack): NormalizedTrack {
  return {
    name: track.name,
    artist: track.artist,
    album: track.album,
    image: track.image,
    url: track.url,
    nowPlaying: false,
    ...(typeof track.durationMs === 'number'
      ? { durationMs: track.durationMs }
      : {}),
    fetchedAt: track.fetchedAt,
  };
}

async function readLastTrackFromKv(): Promise<NormalizedTrack | null> {
  if (lastKnownTrack) return toIdleFallback(lastKnownTrack);
  const kv = env.COMMIT_KV ?? env.RATE_LIMIT_KV;
  if (!kv) return null;
  try {
    const raw = await kv.get(KV_LAST_TRACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NormalizedTrack> | null;
    if (!parsed?.name || !parsed.artist) return null;
    const restored: NormalizedTrack = {
      name: parsed.name,
      artist: parsed.artist,
      album: parsed.album ?? '',
      image: parsed.image ?? '',
      url: parsed.url ?? 'https://open.spotify.com',
      nowPlaying: false,
      ...(typeof parsed.durationMs === 'number'
        ? { durationMs: parsed.durationMs }
        : {}),
      fetchedAt: parsed.fetchedAt ?? Date.now(),
    };
    lastKnownTrack = restored;
    lastSavedKey = `${restored.name}\0${restored.artist}\0${restored.url}\0${restored.image}`;
    return restored;
  } catch {
    return null;
  }
}

async function persistLastTrackToKv(track: NormalizedTrack): Promise<void> {
  const idleCopy = toIdleFallback(track);
  lastKnownTrack = idleCopy;
  const key = `${idleCopy.name}\0${idleCopy.artist}\0${idleCopy.url}\0${idleCopy.image}`;
  if (key === lastSavedKey) return;
  lastSavedKey = key;

  const kv = env.COMMIT_KV ?? env.RATE_LIMIT_KV;
  if (!kv) return;
  try {
    await kv.put(KV_LAST_TRACK_KEY, JSON.stringify(idleCopy));
  } catch {
    // Ignore KV write errors
  }
}

function encodeBasicAuth(clientId: string, clientSecret: string): string {
  return btoa(`${clientId}:${clientSecret}`);
}

async function getAccessToken(forceRefresh = false): Promise<string | null> {
  const clientId = env.SPOTIFY_CLIENT_ID;
  const clientSecret = env.SPOTIFY_CLIENT_SECRET;
  const refreshToken = env.SPOTIFY_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    return null;
  }

  const now = Date.now();
  if (
    !forceRefresh &&
    cachedAccessToken &&
    now < cachedTokenExpiresAt - 60_000
  ) {
    return cachedAccessToken;
  }

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${encodeBasicAuth(clientId, clientSecret)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  if (!res.ok) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    return null;
  }

  const data = (await res.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
  } | null;

  if (!data?.access_token) {
    return null;
  }

  cachedAccessToken = data.access_token;
  cachedTokenExpiresAt = now + (data.expires_in ?? 3600) * 1000;
  return cachedAccessToken;
}

function isVideoArtUrl(url: string): boolean {
  return url.includes('/ab6742d3');
}

function isSquareAlbumImage(img: SpotifyImage): boolean {
  if (isVideoArtUrl(img.url)) return false;
  if (img.width && img.height && img.width !== img.height) return false;
  return true;
}

function pickBestImage(images?: SpotifyImage[]): string {
  if (!images || images.length === 0) return '';
  const square = images.filter(isSquareAlbumImage);
  const pool = square.length > 0 ? square : images;
  const sorted = [...pool].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  const medium = sorted.find((img) => (img.width ?? 0) >= 200);
  return (medium ?? sorted.at(-1))?.url ?? '';
}

function needsAlbumArtLookup(image: string, images?: SpotifyImage[]): boolean {
  if (!image) return false;
  if (isVideoArtUrl(image)) return true;
  const matched = images?.find((img) => img.url === image);
  return Boolean(
    matched?.width && matched?.height && matched.width !== matched.height,
  );
}

async function resolveAlbumArt(
  track: SpotifyTrack,
  token: string,
): Promise<string> {
  const initial = pickBestImage(track.album?.images);
  if (!needsAlbumArtLookup(initial, track.album?.images)) {
    return initial;
  }

  const primaryArtist = track.artists[0]?.name ?? '';
  const albumName = track.album?.name ?? '';
  const cacheKey = `${track.name.toLowerCase()}\0${primaryArtist.toLowerCase()}\0${albumName.toLowerCase()}`;

  const cached = albumArtCache.get(cacheKey);
  if (cached) return cached;

  if (
    lastKnownTrack &&
    lastKnownTrack.name.toLowerCase() === track.name.toLowerCase() &&
    lastKnownTrack.artist.toLowerCase().includes(primaryArtist.toLowerCase()) &&
    lastKnownTrack.image &&
    !isVideoArtUrl(lastKnownTrack.image)
  ) {
    albumArtCache.set(cacheKey, lastKnownTrack.image);
    return lastKnownTrack.image;
  }

  try {
    const query = [
      `track:${track.name}`,
      primaryArtist ? `artist:${primaryArtist}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const searchUrl = `https://api.spotify.com/v1/search?type=track&limit=10&q=${encodeURIComponent(query)}`;
    const res = await spotifyFetch(searchUrl, token);
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        tracks?: { items?: SpotifyTrack[] };
      } | null;
      const candidates = (data?.tracks?.items ?? []).filter((item) =>
        item.album?.images?.some(isSquareAlbumImage),
      );
      const studioAlbums = candidates.filter(
        (item) => item.album?.album_type === 'album',
      );
      const exactStudioAlbum = albumName
        ? studioAlbums.find(
            (item) =>
              item.album?.name?.toLowerCase() === albumName.toLowerCase(),
          )
        : undefined;
      const exactAnyAlbum = albumName
        ? candidates.find(
            (item) =>
              item.album?.name?.toLowerCase() === albumName.toLowerCase(),
          )
        : undefined;
      const chosen =
        exactStudioAlbum ?? studioAlbums[0] ?? exactAnyAlbum ?? candidates[0];
      const cover = chosen ? pickBestImage(chosen.album?.images) : '';
      if (cover && !isVideoArtUrl(cover)) {
        if (albumArtCache.size >= MAX_ART_CACHE) {
          const oldestKey = albumArtCache.keys().next().value;
          if (oldestKey) albumArtCache.delete(oldestKey);
        }
        albumArtCache.set(cacheKey, cover);
        return cover;
      }
    }
  } catch {
    // Fall back to the original video thumbnail on search error
  }

  return initial;
}

function normalizeTrack(
  track: SpotifyTrack,
  nowPlaying: boolean,
  progressMs?: number,
  imageOverride?: string,
): NormalizedTrack {
  const durationMs = track.duration_ms;
  const remainingMs =
    nowPlaying &&
    typeof durationMs === 'number' &&
    typeof progressMs === 'number'
      ? Math.max(0, durationMs - progressMs)
      : undefined;

  return {
    name: track.name,
    artist: track.artists.map((a) => a.name).join(', '),
    album: track.album?.name ?? '',
    image: imageOverride ?? pickBestImage(track.album?.images),
    url: track.external_urls?.spotify ?? 'https://open.spotify.com',
    nowPlaying,
    ...(typeof progressMs === 'number' ? { progressMs } : {}),
    ...(typeof durationMs === 'number' ? { durationMs } : {}),
    ...(remainingMs !== undefined ? { remainingMs } : {}),
    fetchedAt: Date.now(),
  };
}

async function spotifyFetch(url: string, token: string): Promise<Response> {
  return fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
}

function handleRateLimit(res: Response): boolean {
  if (res.status !== 429) return false;
  const retryAfterSec = Number(res.headers.get('Retry-After') ?? '10');
  const waitMs =
    Number.isFinite(retryAfterSec) && retryAfterSec > 0
      ? retryAfterSec * 1000
      : 10_000;
  rateLimitedUntil = Date.now() + waitMs;
  return true;
}

async function fetchTrackFromSpotify(): Promise<NormalizedTrack | null> {
  let token = await getAccessToken();
  if (!token) return null;

  let currentRes = await spotifyFetch(
    'https://api.spotify.com/v1/me/player/currently-playing?additional_types=track',
    token,
  );

  if (currentRes.status === 401) {
    token = await getAccessToken(true);
    if (!token) return null;
    currentRes = await spotifyFetch(
      'https://api.spotify.com/v1/me/player/currently-playing?additional_types=track',
      token,
    );
  }

  if (handleRateLimit(currentRes)) {
    return cachedPayload?.track ?? null;
  }

  if (currentRes.status === 200) {
    const data = (await currentRes
      .json()
      .catch(() => null)) as SpotifyCurrentlyPlayingResponse | null;
    if (data?.currently_playing_type === 'track' && data.item?.name) {
      const image = await resolveAlbumArt(data.item, token);
      return normalizeTrack(
        data.item,
        Boolean(data.is_playing),
        data.progress_ms,
        image,
      );
    }
  }

  const recentRes = await spotifyFetch(
    'https://api.spotify.com/v1/me/player/recently-played?limit=1',
    token,
  );

  if (handleRateLimit(recentRes)) {
    return cachedPayload?.track ?? null;
  }

  if (recentRes.ok) {
    const recentData = (await recentRes
      .json()
      .catch(() => null)) as SpotifyRecentlyPlayedResponse | null;
    const latest = recentData?.items?.[0]?.track;
    if (latest?.name) {
      const image = await resolveAlbumArt(latest, token);
      return normalizeTrack(latest, false, undefined, image);
    }
  }

  return null;
}

async function getNowPlayingTrack(): Promise<NormalizedTrack | null> {
  const now = Date.now();

  if (now < rateLimitedUntil) {
    return cachedPayload?.track ?? (await readLastTrackFromKv());
  }

  if (cachedPayload && now < cachedPayload.expiresAt) {
    return cachedPayload.track;
  }

  if (!inFlightFetch) {
    inFlightFetch = fetchTrackFromSpotify()
      .then(async (freshTrack) => {
        if (freshTrack) {
          await persistLastTrackToKv(freshTrack);
          const ttl = freshTrack.nowPlaying
            ? Math.min(
                PLAYING_CACHE_MS,
                Math.max(
                  1_000,
                  (freshTrack.remainingMs ?? PLAYING_CACHE_MS) + 300,
                ),
              )
            : IDLE_CACHE_MS;
          cachedPayload = { track: freshTrack, expiresAt: Date.now() + ttl };
          return freshTrack;
        }

        const fallback = await readLastTrackFromKv();
        cachedPayload = {
          track: fallback,
          expiresAt: Date.now() + IDLE_CACHE_MS,
        };
        return fallback;
      })
      .finally(() => {
        inFlightFetch = null;
      });
  }

  return inFlightFetch;
}

export const GET: APIRoute = async () => {
  try {
    const track = await getNowPlayingTrack();
    return Response.json(
      { track },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    const fallback = cachedPayload?.track ?? (await readLastTrackFromKv());
    return Response.json(
      { track: fallback },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
};
