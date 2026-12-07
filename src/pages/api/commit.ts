import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';

export const prerender = false;

declare const __BUILD_COMMIT_SHA__: string | undefined;

const COMMIT_FRESH_TTL_MS = 5 * 60_000;
const COMMIT_KV_TTL_SECONDS = 24 * 60 * 60;

interface CommitPayload {
  commit: string;
  full: string;
  url: string;
  fetchedAt?: number;
}

let memoryCommit: CommitPayload | null = null;

function buildFallbackCommit(
  owner: string,
  repo: string,
): CommitPayload | null {
  const sha =
    typeof __BUILD_COMMIT_SHA__ === 'string' ? __BUILD_COMMIT_SHA__.trim() : '';
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) {
    return null;
  }
  return {
    commit: sha.slice(0, 7),
    full: sha,
    url: `https://github.com/${owner}/${repo}/commit/${sha}`,
  };
}

function toJsonResponse(
  payload: CommitPayload | null,
  maxAge: number,
): Response {
  return Response.json(
    payload
      ? {
          commit: payload.commit,
          full: payload.full,
          url: payload.url,
        }
      : { commit: null, full: null, url: null },
    {
      headers: {
        'Cache-Control':
          payload && maxAge > 0 ? `public, max-age=${maxAge}` : 'no-store',
      },
    },
  );
}

export const GET: APIRoute = async () => {
  const repoUrl = env.REPO_URL || 'https://github.com/xosupernova/portfolio';

  let owner = '';
  let repo = '';
  try {
    const parsed = new URL(repoUrl);
    const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length >= 2) {
      [owner, repo] = [parts[0], parts[1]];
    }
  } catch {
    // Handled below
  }

  if (!owner || !repo) {
    return Response.json({ error: 'Invalid REPO_URL' }, { status: 400 });
  }

  const kv = env.COMMIT_KV ?? env.RATE_LIMIT_KV;
  const cacheKey = `commit:latest:${owner}/${repo}`;
  const now = Date.now();
  let staleCached: CommitPayload | null = null;

  if (kv) {
    try {
      const raw = await kv.get(cacheKey);
      if (raw) {
        try {
          const cached = JSON.parse(raw) as Partial<CommitPayload>;
          if (cached.commit && cached.full) {
            const normalized: CommitPayload = {
              commit: cached.commit,
              full: cached.full,
              url:
                cached.url ||
                `https://github.com/${owner}/${repo}/commit/${cached.full}`,
              fetchedAt: cached.fetchedAt,
            };
            const age =
              typeof cached.fetchedAt === 'number' ? now - cached.fetchedAt : 0;
            if (age < COMMIT_FRESH_TTL_MS) {
              return toJsonResponse(normalized, 30);
            }
            staleCached = normalized;
          }
        } catch {
          return Response.json(
            {
              commit: raw,
              url: `https://github.com/${owner}/${repo}/commit/${raw}`,
              full: null,
            },
            { headers: { 'Cache-Control': 'public, max-age=30' } },
          );
        }
      }
    } catch {
      // Ignore KV cache read error
    }
  } else if (
    memoryCommit &&
    typeof memoryCommit.fetchedAt === 'number' &&
    now - memoryCommit.fetchedAt < COMMIT_FRESH_TTL_MS
  ) {
    return toJsonResponse(memoryCommit, 15);
  } else if (memoryCommit) {
    staleCached = memoryCommit;
  }

  const baseHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'portfolio-worker/2.0 (+https://n0va.dev)',
  };
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/commits?per_page=1`;
  const githubToken = env.GITHUB_TOKEN?.trim();

  try {
    let gh = await fetch(apiUrl, {
      headers: githubToken
        ? { ...baseHeaders, Authorization: `Bearer ${githubToken}` }
        : baseHeaders,
      signal: AbortSignal.timeout(5_000),
    });

    if (!gh.ok && githubToken && (gh.status === 401 || gh.status === 403)) {
      gh = await fetch(apiUrl, {
        headers: baseHeaders,
        signal: AbortSignal.timeout(5_000),
      });
    }

    if (gh.ok) {
      const commits = (await gh.json()) as {
        sha?: string;
        html_url?: string;
      }[];
      const full = commits[0]?.sha ?? '';
      const short = full ? full.slice(0, 7) : '';

      if (short && full) {
        const payload: CommitPayload = {
          commit: short,
          full,
          url:
            commits[0]?.html_url ||
            `https://github.com/${owner}/${repo}/commit/${full}`,
          fetchedAt: now,
        };
        if (kv) {
          try {
            await kv.put(cacheKey, JSON.stringify(payload), {
              expirationTtl: COMMIT_KV_TTL_SECONDS,
            });
          } catch {
            // Ignore KV write error
          }
        } else {
          memoryCommit = payload;
        }
        return toJsonResponse(payload, 30);
      }
    }
  } catch {
    // Fall through to stale KV cache or build-time SHA
  }

  const fallback = staleCached ?? buildFallbackCommit(owner, repo);
  return toJsonResponse(fallback, fallback ? 30 : 0);
};
