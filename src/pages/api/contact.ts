import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { z } from 'astro/zod';

export const prerender = false;

const RATE_LIMIT_WINDOW_MS = 60_000;
const memoryRateLimit = new Map<string, number>();

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Name required').max(120),
  email: z.email('Invalid email').max(200),
  subject: z.string().trim().min(1, 'Subject required').max(200),
  message: z.string().trim().min(10, 'Min 10 chars').max(4000),
  turnstileToken: z.string().optional(),
});

function getClientIp(request: Request): string {
  const h = request.headers;
  return (
    h.get('cf-connecting-ip') ||
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    h.get('x-real-ip') ||
    'unknown'
  );
}

async function checkRateLimit(
  ip: string,
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const kv = env.RATE_LIMIT_KV;
  const key = `rl:${ip}`;
  const now = Date.now();

  if (kv) {
    const lastStr = await kv.get(key);
    if (lastStr) {
      const diff = now - Number(lastStr);
      if (diff < RATE_LIMIT_WINDOW_MS) {
        return {
          allowed: false,
          retryAfter: Math.ceil((RATE_LIMIT_WINDOW_MS - diff) / 1000),
        };
      }
    }
    await kv.put(key, String(now), { expirationTtl: 60 });
    return { allowed: true };
  }

  const last = memoryRateLimit.get(ip) ?? 0;
  const diff = now - last;
  if (diff < RATE_LIMIT_WINDOW_MS) {
    return {
      allowed: false,
      retryAfter: Math.ceil((RATE_LIMIT_WINDOW_MS - diff) / 1000),
    };
  }
  memoryRateLimit.set(ip, now);
  return { allowed: true };
}

export const POST: APIRoute = async ({ request }) => {
  const ip = getClientIp(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Validation failed',
        details: parsed.error.issues.map((i) => i.message),
      },
      { status: 400 },
    );
  }

  const { name, email, subject, message, turnstileToken } = parsed.data;

  if (env.TURNSTILE_SECRET) {
    if (!turnstileToken) {
      return Response.json(
        { error: 'Turnstile token missing' },
        { status: 400 },
      );
    }

    try {
      const verifyRes = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: env.TURNSTILE_SECRET,
            response: turnstileToken,
            remoteip: ip,
          }),
        },
      );

      const verifyData = (await verifyRes.json().catch(() => null)) as {
        success?: boolean;
        'error-codes'?: string[];
      } | null;

      if (!verifyData?.success) {
        return Response.json(
          {
            error: 'Turnstile validation failed',
            codes: verifyData?.['error-codes'],
          },
          { status: 400 },
        );
      }
    } catch {
      return Response.json(
        { error: 'Turnstile validation error' },
        { status: 400 },
      );
    }
  }

  const { allowed, retryAfter } = await checkRateLimit(ip);
  if (!allowed) {
    return Response.json(
      { error: 'Rate limited', retryAfter },
      { status: 429 },
    );
  }

  const webhook = env.DISCORD_WEBHOOK;
  if (!webhook) {
    return Response.json(
      { error: 'Contact webhook is not configured yet.' },
      { status: 503 },
    );
  }

  const trim = (str: string, max: number) =>
    str.length > max ? `${str.slice(0, max - 3)}...` : str;
  const safe = (str: string) => str.replace(/```/g, '\u200b```');

  const embed = {
    title: 'New Contact Message',
    description: trim(safe(subject || 'No subject'), 200),
    color: 0x6366f1,
    fields: [
      { name: 'Name', value: trim(safe(name) || '—', 256), inline: true },
      { name: 'Email', value: trim(safe(email) || '—', 256), inline: true },
      { name: 'IP', value: ip, inline: true },
      { name: '\u200b', value: '\u200b', inline: true },
      { name: 'Message', value: trim(safe(message), 1900) || '—' },
    ],
    footer: { text: 'Portfolio Contact Form' },
    timestamp: new Date().toISOString(),
  };

  try {
    const res = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: '',
        embeds: [embed],
        allowed_mentions: { parse: [] },
      }),
    });
    if (!res.ok) {
      return Response.json(
        { error: 'Webhook failure', status: res.status },
        { status: 502 },
      );
    }
  } catch {
    return Response.json({ error: 'Webhook error' }, { status: 502 });
  }

  return Response.json({ ok: true });
};
