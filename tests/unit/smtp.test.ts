import { afterEach, describe, expect, it } from 'vitest';
import { buildMimeMessage, sanitizeHeader, sendSmtpEmail } from '@/lib/smtp';
import {
  createMockSmtpSocket,
  setMockSocketConnect,
} from '../mocks/cloudflare-sockets';

describe('SMTP Workers client (Spacemail SMTPS)', () => {
  afterEach(() => {
    setMockSocketConnect(null);
  });

  it('completes an implicit TLS (465) AUTH PLAIN handshake and sends MIME data', async () => {
    const writes: string[] = [];
    let connectedHost = '';
    let connectedPort = 0;
    let connectedTransport = '';

    setMockSocketConnect((addr, opts) => {
      connectedHost = addr.hostname;
      connectedPort = addr.port;
      connectedTransport = opts?.secureTransport ?? '';
      return createMockSmtpSocket(
        [
          '220 SpaceMail.com Mail Node\r\n',
          '250-mail.spacemail.com\r\n250-8BITMIME\r\n250 AUTH PLAIN LOGIN\r\n',
          '235 2.7.0 Authentication successful\r\n',
          '250 2.1.0 Ok\r\n',
          '250 2.1.5 Ok\r\n',
          '354 End data with <CR><LF>.<CR><LF>\r\n',
          '250 2.0.0 Ok: queued\r\n',
          '221 2.0.0 Bye\r\n',
        ],
        writes,
      );
    });

    await sendSmtpEmail(
      {
        host: 'mail.spacemail.com',
        port: 465,
        user: 'im@n0va.dev',
        pass: 'super-secret',
        ehloDomain: 'n0va.dev',
      },
      {
        from: 'im@n0va.dev',
        fromName: 'n0va.dev Contact Form',
        to: 'im@n0va.dev',
        replyTo: 'visitor@example.com',
        replyToName: 'Alice',
        subject: '[n0va.dev] Hello!',
        text: 'Plain text hello',
        html: '<p>HTML hello</p>',
      },
    );

    expect(connectedHost).toBe('mail.spacemail.com');
    expect(connectedPort).toBe(465);
    expect(connectedTransport).toBe('on');
    expect(writes[0]).toBe('EHLO n0va.dev\r\n');
    expect(writes[1]).toBe(
      `AUTH PLAIN ${btoa('\0im@n0va.dev\0super-secret')}\r\n`,
    );
    expect(writes[2]).toBe('MAIL FROM:<im@n0va.dev>\r\n');
    expect(writes[3]).toBe('RCPT TO:<im@n0va.dev>\r\n');
    expect(writes[4]).toBe('DATA\r\n');
    expect(writes[5]).toContain('Reply-To: "Alice" <visitor@example.com>\r\n');
    expect(writes[5]).toContain('Subject: [n0va.dev] Hello!\r\n');
    expect(writes[5]).toContain('multipart/alternative');
    expect(writes[5].endsWith('\r\n.\r\n')).toBe(true);
    expect(writes[6]).toBe('QUIT\r\n');
  });

  it('strips CR/LF from headers to prevent SMTP header injection', () => {
    expect(sanitizeHeader('Hello\r\nBcc: evil@example.com')).toBe(
      'Hello Bcc: evil@example.com',
    );
    const mime = buildMimeMessage(
      {
        from: 'im@n0va.dev',
        to: 'im@n0va.dev',
        replyTo: 'user@example.com\r\nBcc: evil@example.com',
        subject: 'Hi\r\nInjected: yes',
        text: 'Body',
        html: '<p>Body</p>',
      },
      'n0va.dev',
    );
    expect(mime).not.toContain('\r\nBcc:');
    expect(mime).not.toContain('\r\nInjected:');
  });

  it('throws cleanly when SMTP authentication fails', async () => {
    setMockSocketConnect(() =>
      createMockSmtpSocket(
        [
          '220 SpaceMail.com Mail Node\r\n',
          '250-mail.spacemail.com\r\n250 AUTH PLAIN LOGIN\r\n',
          '535 5.7.8 Authentication credentials invalid\r\n',
        ],
        [],
      ),
    );

    await expect(
      sendSmtpEmail(
        {
          host: 'mail.spacemail.com',
          port: 465,
          user: 'im@n0va.dev',
          pass: 'wrong-pass',
        },
        {
          from: 'im@n0va.dev',
          to: 'im@n0va.dev',
          subject: 'Test',
          text: 'Test',
          html: '<p>Test</p>',
        },
      ),
    ).rejects.toThrow(/AUTH PLAIN failed \(535\)/);
  });
});
