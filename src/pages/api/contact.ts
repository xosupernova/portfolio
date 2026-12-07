import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { z } from 'astro/zod';
import { PGP_ARMORED_KEY } from '@/data/pgp';
import { sendSmtpEmail } from '@/lib/smtp';
import {
  loadPublicKey,
  loadSigningKey,
  lookupOpenPgpKey,
  prepareOpenPgpMime,
  type OpenPgpKeySource,
} from '@/lib/openpgp';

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

function buildConfirmationEmailBodies(params: {
  name: string;
  submittedAt: string;
  fromEmail: string;
  replyEmail: string;
  openpgpNote?: string;
}): { text: string; html: string } {
  const { name, submittedAt, fromEmail, replyEmail, openpgpNote } = params;

  const textLines = [
    `Hi ${name},`,
    '',
    'Thanks for reaching out via n0va.dev! Your message has been received and I will get back to you as soon as I can.',
    '',
    `Received: ${submittedAt}`,
    `Reply-To: ${replyEmail}`,
    'OpenPGP Keys: https://n0va.dev/keys',
    '',
    `This is an automated confirmation from ${fromEmail}.`,
    ...(openpgpNote ? [openpgpNote] : []),
    '',
    '— Nova Bowley',
    'https://n0va.dev',
  ];

  const safeName = escapeHtml(name);
  const safeSent = escapeHtml(submittedAt);
  const safeFrom = escapeHtml(fromEmail);
  const safeReply = escapeHtml(replyEmail);
  const safeNote = openpgpNote ? escapeHtml(openpgpNote) : '';

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#09090b;color:#f4f4f5;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
    <div style="max-width:600px;margin:0 auto;border:1px solid #27272a;border-radius:14px;background:#111115;overflow:hidden;">
      <div style="padding:14px 20px;border-bottom:1px solid #27272a;background:#18181d;font-size:12px;color:#a1a1aa;">
        n0va.dev &mdash; Message Received
      </div>
      <div style="padding:22px 20px;font-size:14px;line-height:1.65;">
        <p style="margin:0 0 14px;color:#ffffff;font-size:15px;">Hi ${safeName},</p>
        <p style="margin:0 0 16px;color:#e4e4e7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
          Thanks for reaching out via <a href="https://n0va.dev" style="color:#818cf8;text-decoration:none;">n0va.dev</a>! Your message has been received and I&rsquo;ll get back to you as soon as I can.
        </p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:12px;">
          <tr>
            <td style="padding:4px 12px 4px 0;color:#818cf8;font-weight:600;width:88px;">Received</td>
            <td style="padding:4px 0;color:#a1a1aa;">${safeSent}</td>
          </tr>
          <tr>
            <td style="padding:4px 12px 4px 0;color:#818cf8;font-weight:600;">Reply To</td>
            <td style="padding:4px 0;color:#e4e4e7;"><a href="mailto:${safeReply}" style="color:#818cf8;">${safeReply}</a></td>
          </tr>
          <tr>
            <td style="padding:4px 12px 4px 0;color:#818cf8;font-weight:600;">PGP Keys</td>
            <td style="padding:4px 0;color:#e4e4e7;"><a href="https://n0va.dev/keys" style="color:#818cf8;">https://n0va.dev/keys</a></td>
          </tr>
        </table>
        <div style="padding-top:14px;border-top:1px solid #27272a;font-size:11px;color:#71717a;line-height:1.6;">
          <div>Automated confirmation from ${safeFrom}. Please reply to ${safeReply} if you need to add anything.</div>
          ${safeNote ? `<div style="margin-top:6px;color:#34d399;">${safeNote}</div>` : ''}
        </div>
      </div>
    </div>
  </body>
</html>`;

  return { text: textLines.join('\n'), html };
}

function formatOpenPgpNote(
  fromEmail: string,
  hasSigningKey: boolean,
  recipientSource: OpenPgpKeySource | null,
): string | undefined {
  if (hasSigningKey && recipientSource) {
    return `Signed with OpenPGP (${fromEmail}) and end-to-end encrypted with your public key via ${recipientSource}.`;
  }
  if (recipientSource) {
    return `End-to-end encrypted with your OpenPGP public key via ${recipientSource}.`;
  }
  if (hasSigningKey) {
    return `Cryptographically signed with OpenPGP (${fromEmail}).`;
  }
  return undefined;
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

  const turnstileSecret = env.TURNSTILE_SECRET?.trim();
  if (turnstileSecret) {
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
            secret: turnstileSecret,
            response: turnstileToken,
            remoteip: ip,
          }),
        },
      );

      if (!verifyRes.ok) {
        console.warn(
          '[contact] Turnstile siteverify HTTP error:',
          verifyRes.status,
        );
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
    } catch (err) {
      console.warn(
        '[contact] Turnstile siteverify exception:',
        err instanceof Error ? err.message : String(err),
      );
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
      console.warn('[contact] Turnstile rejected:', {
        success: verifyData?.success ?? false,
        action: verifyData?.action ?? null,
        hostname: verifiedHostname || null,
        codes: verifyData?.['error-codes'] ?? [],
      });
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
    const embed = {
      title: 'New Contact Message',
      description: 'New contact submission — check encrypted email',
      color: 0x6366f1,
      footer: { text: 'Portfolio Contact Form · End-to-End Encrypted' },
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

  const privateKeyArmored = env.NO_REPLY_PGP_PRIVATE_KEY?.trim();
  const passphrase = env.NO_REPLY_PGP_PASSPHRASE?.trim();
  const signingKeyPromise =
    smtpEnabled && privateKeyArmored
      ? loadSigningKey(privateKeyArmored, passphrase).catch((err) => {
          console.warn(
            '[contact] Failed to load NO_REPLY_PGP_PRIVATE_KEY:',
            err instanceof Error ? err.message : String(err),
          );
          return null;
        })
      : Promise.resolve(null);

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
      run: (async () => {
        const [ownerPublicKey, signingKey] = await Promise.all([
          loadPublicKey(PGP_ARMORED_KEY),
          signingKeyPromise,
        ]);
        const mime = await prepareOpenPgpMime({
          text,
          html,
          recipientKey: ownerPublicKey,
          signingKey,
        });

        await sendSmtpEmail(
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
            subject: '[n0va.dev] New encrypted contact submission',
            text,
            html,
            rawMime: {
              contentType: mime.contentType,
              body: mime.body,
            },
          },
        );
      })(),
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

  // Best-effort visitor confirmation email from the no-reply alias with
  // OpenPGP signing and opportunistic WKD/keyserver encryption.
  if (smtpEnabled && smtpHost && smtpUser && smtpPass) {
    const parsedPort = Number(env.SMTP_PORT || '465');
    const port =
      Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 465;
    const replyEmail = env.CONTACT_TO_EMAIL || 'im@n0va.dev';
    const fromEmail = env.CONTACT_FROM_EMAIL || smtpUser;

    if (email.toLowerCase() !== fromEmail.toLowerCase()) {
      try {
        const [signingKey, recipientLookup] = await Promise.all([
          signingKeyPromise,
          lookupOpenPgpKey(email),
        ]);

        const openpgpNote = formatOpenPgpNote(
          fromEmail,
          Boolean(signingKey),
          recipientLookup?.source ?? null,
        );
        const { text, html } = buildConfirmationEmailBodies({
          name,
          submittedAt,
          fromEmail,
          replyEmail,
          openpgpNote,
        });

        const mime = await prepareOpenPgpMime({
          text,
          html,
          recipientKey: recipientLookup?.key ?? null,
          signingKey,
        });

        await sendSmtpEmail(
          {
            host: smtpHost,
            port,
            user: smtpUser,
            pass: smtpPass,
            ehloDomain: 'n0va.dev',
          },
          {
            from: fromEmail,
            fromName: 'Nova Bowley',
            to: email,
            replyTo: replyEmail,
            replyToName: 'Nova Bowley',
            subject: 'Thanks for reaching out — n0va.dev',
            text,
            html,
            extraHeaders: {
              'Auto-Submitted': 'auto-replied',
              'X-Auto-Response-Suppress': 'All',
              Precedence: 'bulk',
            },
            rawMime: {
              contentType: mime.contentType,
              body: mime.body,
            },
          },
        );
      } catch (err) {
        console.warn(
          '[contact] Confirmation email failed:',
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  }

  return Response.json({ ok: true });
};
