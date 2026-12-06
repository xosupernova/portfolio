import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { z } from 'astro/zod';
import { sendSmtpEmail } from '@/lib/smtp';

export const prerender = false;

const RATE_LIMIT_WINDOW_MS = 60_000;
const memoryRateLimit = new Map<string, number>();

const TURNSTILE_EXPECTED_ACTION = 'contact';
const TURNSTILE_MAX_TOKEN_LENGTH = 2048;

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Name required').max(120),
  email: z.email('Invalid email').max(200),
  subject: z.string().trim().min(1, 'Subject required').max(200),
  message: z.string().trim().min(10, 'Min 10 chars').max(4000),
  turnstileToken: z.string().optional(),
  'cf-turnstile-response': z.string().optional(),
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function buildContactEmailBodies(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
  ip: string;
  submittedAt: string;
}): { text: string; html: string } {
  const { name, email, subject, message, ip, submittedAt } = params;

  const text = [
    'New contact form submission from n0va.dev',
    '=========================================',
    `Name:    ${name}`,
    `Email:   ${email}`,
    `Subject: ${subject}`,
    `IP:      ${ip}`,
    `Sent:    ${submittedAt}`,
    '',
    'Message:',
    message,
  ].join('\n');

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeSubject = escapeHtml(subject);
  const safeIp = escapeHtml(ip);
  const safeSent = escapeHtml(submittedAt);
  const safeMessage = escapeHtml(message).replace(/\r?\n/g, '<br />');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#09090b;color:#f4f4f5;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
    <div style="max-width:600px;margin:0 auto;border:1px solid #27272a;border-radius:14px;background:#111115;overflow:hidden;">
      <div style="padding:14px 20px;border-bottom:1px solid #27272a;background:#18181d;font-size:12px;color:#a1a1aa;">
        n0va.dev &mdash; Contact Form Submission
      </div>
      <div style="padding:20px;font-size:14px;line-height:1.6;">
        <h2 style="margin:0 0 16px;font-size:18px;color:#ffffff;">${safeSubject}</h2>
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:13px;">
          <tr>
            <td style="padding:4px 12px 4px 0;color:#818cf8;font-weight:600;width:80px;">From</td>
            <td style="padding:4px 0;color:#e4e4e7;">${safeName} &lt;<a href="mailto:${safeEmail}" style="color:#818cf8;">${safeEmail}</a>&gt;</td>
          </tr>
          <tr>
            <td style="padding:4px 12px 4px 0;color:#818cf8;font-weight:600;">IP</td>
            <td style="padding:4px 0;color:#a1a1aa;">${safeIp}</td>
          </tr>
          <tr>
            <td style="padding:4px 12px 4px 0;color:#818cf8;font-weight:600;">Sent</td>
            <td style="padding:4px 0;color:#a1a1aa;">${safeSent}</td>
          </tr>
        </table>
        <div style="padding:16px;border-radius:10px;border:1px solid #27272a;background:#09090b;color:#e4e4e7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.65;">
          ${safeMessage}
        </div>
      </div>
    </div>
  </body>
</html>`;

  return { text, html };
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

  const { name, email, subject, message } = parsed.data;
  const turnstileToken =
    parsed.data['cf-turnstile-response'] ?? parsed.data.turnstileToken;

  if (env.TURNSTILE_SECRET) {
    const expectedHostnames = new Set(
      (env.TURNSTILE_HOSTNAMES ?? '')
        .split(',')
        .map((hostname) => hostname.trim().toLowerCase())
        .filter(Boolean),
    );

    if (
      typeof turnstileToken !== 'string' ||
      turnstileToken.length === 0 ||
      turnstileToken.length > TURNSTILE_MAX_TOKEN_LENGTH ||
      expectedHostnames.size === 0
    ) {
      return Response.json(
        { error: 'Turnstile verification failed' },
        { status: 403 },
      );
    }

    let verifyData: {
      success?: boolean;
      action?: string;
      hostname?: string;
      'error-codes'?: string[];
    } | null;

    try {
      const verifyRes = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          signal: AbortSignal.timeout(10_000),
          body: new URLSearchParams({
            secret: env.TURNSTILE_SECRET,
            response: turnstileToken,
            remoteip: ip,
          }),
        },
      );

      if (!verifyRes.ok) {
        return Response.json(
          { error: 'Turnstile verification failed' },
          { status: 403 },
        );
      }

      verifyData = (await verifyRes.json().catch(() => null)) as {
        success?: boolean;
        action?: string;
        hostname?: string;
        'error-codes'?: string[];
      } | null;
    } catch {
      return Response.json(
        { error: 'Turnstile verification failed' },
        { status: 403 },
      );
    }

    const verifiedHostname = verifyData?.hostname?.toLowerCase() ?? '';
    if (
      verifyData?.success !== true ||
      verifyData.action !== TURNSTILE_EXPECTED_ACTION ||
      !expectedHostnames.has(verifiedHostname)
    ) {
      return Response.json(
        {
          error: 'Turnstile verification failed',
          codes: verifyData?.['error-codes'],
        },
        { status: 403 },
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

  const discordWebhook = env.DISCORD_WEBHOOK;
  const fluxerWebhook = env.FLUXER_WEBHOOK;
  const smtpHost = env.SMTP_HOST;
  const smtpUser = env.SMTP_USER;
  const smtpPass = env.SMTP_PASS;
  const smtpEnabled = Boolean(smtpHost && smtpUser && smtpPass);

  if (!discordWebhook && !fluxerWebhook && !smtpEnabled) {
    return Response.json(
      { error: 'Contact delivery is not configured yet.' },
      { status: 503 },
    );
  }

  const submittedAt = new Date().toISOString();
  const tasks: {
    channel: 'discord' | 'fluxer' | 'email';
    run: Promise<void>;
  }[] = [];

  if (discordWebhook || fluxerWebhook) {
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
      timestamp: submittedAt,
    };

    if (discordWebhook) {
      tasks.push({
        channel: 'discord',
        run: (async () => {
          const res = await fetch(discordWebhook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              content: '',
              embeds: [embed],
              allowed_mentions: { parse: [] },
            }),
          });
          if (!res.ok) {
            throw new Error(`Discord webhook HTTP ${res.status}`);
          }
        })(),
      });
    }

    if (fluxerWebhook) {
      tasks.push({
        channel: 'fluxer',
        run: (async () => {
          const res = await fetch(fluxerWebhook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: 'n0va.dev Contact',
              embeds: [embed],
            }),
          });
          if (!res.ok) {
            throw new Error(`Fluxer webhook HTTP ${res.status}`);
          }
        })(),
      });
    }
  }

  if (smtpEnabled && smtpHost && smtpUser && smtpPass) {
    const parsedPort = Number(env.SMTP_PORT || '465');
    const port =
      Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 465;
    const to = env.CONTACT_TO_EMAIL || 'im@n0va.dev';
    const from = env.CONTACT_FROM_EMAIL || smtpUser;
    const { text, html } = buildContactEmailBodies({
      name,
      email,
      subject,
      message,
      ip,
      submittedAt,
    });

    tasks.push({
      channel: 'email',
      run: sendSmtpEmail(
        {
          host: smtpHost,
          port,
          user: smtpUser,
          pass: smtpPass,
          ehloDomain: 'n0va.dev',
        },
        {
          from,
          fromName: 'n0va.dev Contact Form',
          to,
          replyTo: email,
          replyToName: name,
          subject: `[n0va.dev] ${subject}`,
          text,
          html,
        },
      ),
    });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run));
  let succeeded = 0;

  settled.forEach((result, idx) => {
    if (result.status === 'fulfilled') {
      succeeded += 1;
    } else {
      console.error(
        `[contact] ${tasks[idx]?.channel ?? 'unknown'} delivery failed:`,
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason),
      );
    }
  });

  if (succeeded === 0) {
    return Response.json(
      { error: 'Failed to deliver contact message' },
      { status: 502 },
    );
  }

  return Response.json({ ok: true });
};
