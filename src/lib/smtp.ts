import { connect } from 'cloudflare:sockets';

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  ehloDomain?: string;
  timeoutMs?: number;
}

export interface EmailMessage {
  from: string;
  fromName?: string;
  to: string;
  replyTo?: string;
  replyToName?: string;
  subject: string;
  text: string;
  html: string;
  extraHeaders?: Record<string, string>;
  rawMime?: {
    contentType: string;
    body: string;
  };
}

interface SmtpResponse {
  code: number;
  lines: string[];
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').trim();
}

function toBase64Utf8(input: string): string {
  const bytes = encoder.encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function wrapBase64(b64: string, width = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\r\n');
}

function encodeHeaderWord(value: string): string {
  const clean = sanitizeHeader(value);
  if (/^[\x20-\x7e]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${toBase64Utf8(clean)}?=`;
}

function formatMailbox(email: string, name?: string): string {
  const cleanEmail = sanitizeHeader(email).replace(/[<>]/g, '');
  if (!name) return `<${cleanEmail}>`;
  const cleanName = sanitizeHeader(name).replace(/["\\]/g, '');
  if (!cleanName) return `<${cleanEmail}>`;
  const encodedName = /^[\x20-\x7e]*$/.test(cleanName)
    ? `"${cleanName}"`
    : encodeHeaderWord(cleanName);
  return `${encodedName} <${cleanEmail}>`;
}

export function buildAlternativeMimeEntity(
  text: string,
  html: string,
): { contentType: string; body: string; entity: string } {
  const boundary = `----=_Part_${crypto.randomUUID().replace(/-/g, '')}`;
  const contentType = `multipart/alternative; boundary="${boundary}"`;
  const textBody = wrapBase64(toBase64Utf8(text));
  const htmlBody = wrapBase64(toBase64Utf8(html));

  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    textBody,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    htmlBody,
    '',
    `--${boundary}--`,
  ].join('\r\n');

  return {
    contentType,
    body,
    entity: `Content-Type: ${contentType}\r\n\r\n${body}`,
  };
}

export function buildMimeMessage(msg: EmailMessage, domain: string): string {
  const messageId = `<${crypto.randomUUID()}@${sanitizeHeader(domain)}>`;
  const mime = msg.rawMime ?? buildAlternativeMimeEntity(msg.text, msg.html);

  const extraHeaderLines = Object.entries(msg.extraHeaders ?? {})
    .map(([name, value]) => {
      const cleanName = sanitizeHeader(name).replace(/[^A-Za-z0-9-]/g, '');
      const cleanValue = sanitizeHeader(value);
      return cleanName && cleanValue ? `${cleanName}: ${cleanValue}` : '';
    })
    .filter(Boolean);

  const headers = [
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    `From: ${formatMailbox(msg.from, msg.fromName)}`,
    `To: ${formatMailbox(msg.to)}`,
    ...(msg.replyTo
      ? [`Reply-To: ${formatMailbox(msg.replyTo, msg.replyToName)}`]
      : []),
    `Subject: ${encodeHeaderWord(msg.subject)}`,
    'MIME-Version: 1.0',
    ...extraHeaderLines,
    `Content-Type: ${mime.contentType}`,
  ];

  const raw = `${headers.join('\r\n')}\r\n\r\n${mime.body}`;
  // Defensively dot-stuff per RFC 5321 Section 4.5.2
  return raw.replace(/(^|\r\n)\./g, '$1..');
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`SMTP timeout during ${label}`)),
      ms,
    );
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

class SmtpLineReader {
  private reader: ReadableStreamDefaultReader<Uint8Array>;
  private buffer = '';

  constructor(readable: ReadableStream<Uint8Array>) {
    this.reader = readable.getReader();
  }

  async readResponse(timeoutMs: number): Promise<SmtpResponse> {
    const lines: string[] = [];

    while (true) {
      const nlIdx = this.buffer.indexOf('\n');
      if (nlIdx === -1) {
        const chunk = await withTimeout(this.reader.read(), timeoutMs, 'read');
        if (chunk.done) {
          throw new Error('SMTP connection closed unexpectedly');
        }
        this.buffer += decoder.decode(chunk.value, { stream: true });
        continue;
      }

      const line = this.buffer.slice(0, nlIdx).replace(/\r$/, '');
      this.buffer = this.buffer.slice(nlIdx + 1);
      lines.push(line);

      const match = line.match(/^(\d{3})([ -])/);
      if (match && match[2] === ' ') {
        return { code: Number(match[1]), lines };
      }
    }
  }

  release(): void {
    try {
      this.reader.releaseLock();
    } catch {
      // Ignore already-released reader
    }
  }
}

export async function sendSmtpEmail(
  config: SmtpConfig,
  message: EmailMessage,
): Promise<void> {
  const timeoutMs = config.timeoutMs ?? 10_000;
  const ehloDomain = sanitizeHeader(config.ehloDomain || 'n0va.dev');
  const useImplicitTls = config.port === 465;

  let socket = connect(
    { hostname: config.host, port: config.port },
    {
      secureTransport: useImplicitTls ? 'on' : 'starttls',
      allowHalfOpen: false,
    },
  );

  let lineReader = new SmtpLineReader(socket.readable);
  let writer = socket.writable.getWriter();

  const sendCmd = async (
    cmd: string,
    expectedCodes: number[],
    label: string,
  ): Promise<SmtpResponse> => {
    await withTimeout(
      writer.write(encoder.encode(`${cmd}\r\n`)),
      timeoutMs,
      label,
    );
    const res = await lineReader.readResponse(timeoutMs);
    if (!expectedCodes.includes(res.code)) {
      throw new Error(
        `SMTP ${label} failed (${res.code}): ${res.lines.join(' | ')}`,
      );
    }
    return res;
  };

  try {
    const greeting = await lineReader.readResponse(timeoutMs);
    if (greeting.code !== 220) {
      throw new Error(
        `SMTP greeting failed (${greeting.code}): ${greeting.lines.join(' | ')}`,
      );
    }

    let ehlo = await sendCmd(`EHLO ${ehloDomain}`, [250], 'EHLO');

    if (!useImplicitTls) {
      await sendCmd('STARTTLS', [220], 'STARTTLS');
      lineReader.release();
      writer.releaseLock();
      socket = socket.startTls();
      lineReader = new SmtpLineReader(socket.readable);
      writer = socket.writable.getWriter();
      ehlo = await sendCmd(`EHLO ${ehloDomain}`, [250], 'EHLO (TLS)');
    }

    const ehloText = ehlo.lines.join('\n').toUpperCase();
    if (ehloText.includes('PLAIN') || !ehloText.includes('LOGIN')) {
      const authToken = toBase64Utf8(`\0${config.user}\0${config.pass}`);
      await sendCmd(`AUTH PLAIN ${authToken}`, [235], 'AUTH PLAIN');
    } else {
      await sendCmd('AUTH LOGIN', [334], 'AUTH LOGIN');
      await sendCmd(toBase64Utf8(config.user), [334], 'AUTH USER');
      await sendCmd(toBase64Utf8(config.pass), [235], 'AUTH PASS');
    }

    const cleanFrom = sanitizeHeader(message.from).replace(/[<>]/g, '');
    const cleanTo = sanitizeHeader(message.to).replace(/[<>]/g, '');

    await sendCmd(`MAIL FROM:<${cleanFrom}>`, [250], 'MAIL FROM');
    await sendCmd(`RCPT TO:<${cleanTo}>`, [250, 251], 'RCPT TO');
    await sendCmd('DATA', [354], 'DATA');

    const mime = buildMimeMessage(message, ehloDomain);
    await withTimeout(
      writer.write(encoder.encode(`${mime}\r\n.\r\n`)),
      timeoutMs,
      'DATA body',
    );
    const dataRes = await lineReader.readResponse(timeoutMs);
    if (dataRes.code !== 250) {
      throw new Error(
        `SMTP DATA rejected (${dataRes.code}): ${dataRes.lines.join(' | ')}`,
      );
    }

    try {
      await sendCmd('QUIT', [221], 'QUIT');
    } catch {
      // Ignore QUIT disconnect errors after 250 OK
    }
  } finally {
    lineReader.release();
    try {
      writer.releaseLock();
    } catch {
      // Ignore already-released writer
    }
    try {
      await socket.close();
    } catch {
      // Ignore socket close errors
    }
  }
}
