import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';

export const prerender = false;

const COMMIT_CACHE_TTL_MS = 60_000;
let memoryCommit: { commit: string; full: string; url: string | null } | null =
  null;
let memoryCommitAt = 0;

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

  if (kv) {
    try {
      const raw = await kv.get(cacheKey);
      if (raw) {
        try {
          const cached = JSON.parse(raw) as {
            commit?: string | null;
            url?: string | null;
            full?: string | null;
          };
          return Response.json(
            {
              commit: cached.commit ?? null,
              url: cached.url ?? null,
              full: cached.full ?? null,
            },
            { headers: { 'Cache-Control': 'public, max-age=30' } },
          );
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
    Date.now() - memoryCommitAt < COMMIT_CACHE_TTL_MS
  ) {
    return Response.json(memoryCommit, {
      headers: { 'Cache-Control': 'public, max-age=15' },
    });
  }

  const baseHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'portfolio-worker/2.0 (+https://n0va.dev)',
  };
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/commits?per_page=1`;

  try {
    let gh = await fetch(apiUrl, {
      headers: env.GITHUB_TOKEN
        ? { ...baseHeaders, Authorization: `Bearer ${env.GITHUB_TOKEN}` }
        : baseHeaders,
    });

    if (
      !gh.ok &&
      env.GITHUB_TOKEN &&
      (gh.status === 401 || gh.status === 403)
    ) {
      gh = await fetch(apiUrl, { headers: baseHeaders });
    }

    if (!gh.ok) {
      return Response.json(
        { commit: null, full: null, url: null },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const commits = (await gh.json()) as { sha?: string; html_url?: string }[];
    const full = commits[0]?.sha ?? '';
    const short = full ? full.slice(0, 7) : null;
    const url =
      commits[0]?.html_url ||
      (full ? `https://github.com/${owner}/${repo}/commit/${full}` : null);

    if (short && full) {
      const payload = { commit: short, full, url };
      if (kv) {
        try {
          await kv.put(cacheKey, JSON.stringify(payload), {
            expirationTtl: 60,
          });
        } catch {
          // Ignore KV write error
        }
      } else {
        memoryCommit = payload;
        memoryCommitAt = Date.now();
      }
    }

    return Response.json(
      { commit: short, full: full || null, url },
      {
        headers: {
          'Cache-Control': short ? 'public, max-age=30' : 'no-store',
        },
      },
    );
  } catch {
    return Response.json(
      { commit: null, full: null, url: null },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
};
