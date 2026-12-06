import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';

export const prerender = false;

export interface MemeItem {
  title: string;
  url: string;
  permalink: string;
}

interface MemeApiEntry {
  title?: string;
  url?: string;
  postLink?: string;
  nsfw?: boolean;
  spoiler?: boolean;
  preview?: string[];
}

interface MemeApiResponse {
  memes?: MemeApiEntry[];
}

const SUBREDDIT = 'GreatBritishMemes';
const MEME_API_URL = `https://meme-api.com/gimme/${SUBREDDIT}/20`;
const KV_CACHE_KEY = `meme:${SUBREDDIT}`;
const KV_TTL_SECONDS = 900;
const MEMORY_TTL_MS = 300_000;
const ALLOWED_IMAGE_HOSTS = new Set([
  'i.redd.it',
  'preview.redd.it',
  'i.imgur.com',
]);

let memoryMemes: MemeItem[] | null = null;
let memoryMemesAt = 0;

function isAllowedImageUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function isSafePermalink(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resetMemeMemoryCache(): void {
  memoryMemes = null;
  memoryMemesAt = 0;
}

export const GET: APIRoute = async () => {
  const kv = env.COMMIT_KV ?? env.RATE_LIMIT_KV;

  if (kv) {
    try {
      const raw = await kv.get(KV_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MemeItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return Response.json(
            { memes: parsed },
            { headers: { 'Cache-Control': 'public, max-age=300' } },
          );
        }
      }
    } catch {
      // Ignore KV cache read errors
    }
  } else if (memoryMemes && Date.now() - memoryMemesAt < MEMORY_TTL_MS) {
    return Response.json(
      { memes: memoryMemes },
      { headers: { 'Cache-Control': 'public, max-age=120' } },
    );
  }

  try {
    const upstream = await fetch(MEME_API_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'portfolio-worker/2.0 (+https://n0va.dev)',
      },
    });

    if (!upstream.ok) {
      return Response.json(
        { memes: [] },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const data = (await upstream.json()) as MemeApiResponse;
    const seen = new Set<string>();
    const memes: MemeItem[] = [];

    for (const entry of data.memes ?? []) {
      if (!entry || entry.nsfw || entry.spoiler) continue;

      const candidateUrls = [
        entry.url ?? '',
        ...(entry.preview ?? []).slice().reverse(),
      ];
      const imageUrl = candidateUrls.find(
        (u) => /\.(png|jpe?g|gif|webp)(\?|$)/i.test(u) && isAllowedImageUrl(u),
      );
      if (!imageUrl || seen.has(imageUrl)) continue;

      const permalink =
        entry.postLink && isSafePermalink(entry.postLink)
          ? entry.postLink
          : `https://www.reddit.com/r/${SUBREDDIT}/`;

      seen.add(imageUrl);
      memes.push({
        title: (entry.title ?? 'British Meme').trim() || 'British Meme',
        url: imageUrl,
        permalink,
      });
    }

    if (memes.length > 0) {
      if (kv) {
        try {
          await kv.put(KV_CACHE_KEY, JSON.stringify(memes), {
            expirationTtl: KV_TTL_SECONDS,
          });
        } catch {
          // Ignore KV write errors
        }
      } else {
        memoryMemes = memes;
        memoryMemesAt = Date.now();
      }
    }

    return Response.json(
      { memes },
      {
        headers: {
          'Cache-Control':
            memes.length > 0 ? 'public, max-age=300' : 'no-store',
        },
      },
    );
  } catch {
    return Response.json(
      { memes: [] },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
};
