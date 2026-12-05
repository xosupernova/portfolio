import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import { createMemoryKv, resetMockEnv } from '../mocks/cloudflare-workers';

function makePost(body: unknown, ip = '203.0.113.10', raw = false): APIContext {
  const request = new Request('https://n0va.dev/api/contact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'cf-connecting-ip': ip,
    },
    body: raw ? String(body) : JSON.stringify(body),
  });
  return { request } as unknown as APIContext;
}

const VALID_PAYLOAD = {
  name: 'Nova Tester',
  email: 'tester@example.com',
  subject: 'Hello from Vitest',
  message: 'This is a valid contact message with more than ten characters.',
  turnstileToken: 'valid-token',
};

describe('POST /api/contact', () => {
  beforeEach(() => {
    vi.resetModules();
    resetMockEnv({
      RATE_LIMIT_KV: createMemoryKv(),
      DISCORD_WEBHOOK: 'https://discord.com/api/webhooks/test/secret',
      TURNSTILE_SECRET: 'test-turnstile-secret',
    });
  });

  it('rejects malformed JSON with 400', async () => {
    const { POST } = await import('@/pages/api/contact');
    const res = await POST(makePost('{bad-json', '203.0.113.1', true));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Invalid JSON' });
  });

  it('validates required fields and minimum message length', async () => {
    const { POST } = await import('@/pages/api/contact');
    const res = await POST(
      makePost({
        name: '',
        email: 'not-an-email',
        subject: 'Hi',
        message: 'short',
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; details: string[] };
    expect(body.details).toContain('Name required');
    expect(body.details).toContain('Invalid email');
    expect(body.details).toContain('Min 10 chars');
  });

  it('rejects missing Turnstile token when TURNSTILE_SECRET is configured', async () => {
    const { POST } = await import('@/pages/api/contact');
    const res = await POST(
      makePost({
        name: VALID_PAYLOAD.name,
        email: VALID_PAYLOAD.email,
        subject: VALID_PAYLOAD.subject,
        message: VALID_PAYLOAD.message,
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: 'Turnstile token missing',
    });
  });

  it('verifies Turnstile, forwards to Discord, and enforces KV rate limits', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );

    const { POST } = await import('@/pages/api/contact');

    const first = await POST(makePost(VALID_PAYLOAD, '203.0.113.42'));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      'challenges.cloudflare.com/turnstile/v0/siteverify',
    );
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      'discord.com/api/webhooks/test/secret',
    );

    const second = await POST(makePost(VALID_PAYLOAD, '203.0.113.42'));
    expect(second.status).toBe(429);
    const body = (await second.json()) as { error: string; retryAfter: number };
    expect(body.error).toBe('Rate limited');
    expect(body.retryAfter).toBeGreaterThan(0);
  });

  it('returns 503 when DISCORD_WEBHOOK is not configured', async () => {
    resetMockEnv({
      RATE_LIMIT_KV: createMemoryKv(),
      DISCORD_WEBHOOK: undefined,
      TURNSTILE_SECRET: undefined,
    });
    const { POST } = await import('@/pages/api/contact');
    const res = await POST(makePost(VALID_PAYLOAD, '203.0.113.99'));
    expect(res.status).toBe(503);
  });
});
