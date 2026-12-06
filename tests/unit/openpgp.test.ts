import * as openpgp from 'openpgp';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  computeWkdHash,
  loadSigningKey,
  lookupOpenPgpKey,
  prepareOpenPgpMime,
} from '@/lib/openpgp';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let senderPrivArmored: string;
let senderPubKey: openpgp.PublicKey;
let recipientPrivKey: openpgp.PrivateKey;
let recipientPubArmored: string;
let recipientPubBinary: Uint8Array;

beforeAll(async () => {
  const sender = await openpgp.generateKey({
    type: 'ecc',
    curve: 'ed25519Legacy',
    userIDs: [{ name: 'n0va.dev No-Reply', email: 'no-reply@n0va.dev' }],
    format: 'armored',
  });
  senderPrivArmored = sender.privateKey;
  senderPubKey = await openpgp.readKey({ armoredKey: sender.publicKey });

  const recipient = await openpgp.generateKey({
    type: 'ecc',
    curve: 'curve25519Legacy',
    userIDs: [{ name: 'Alice', email: 'alice@proton.me' }],
    format: 'armored',
  });
  recipientPrivKey = await openpgp.readPrivateKey({
    armoredKey: recipient.privateKey,
  });
  recipientPubArmored = recipient.publicKey;
  recipientPubBinary = (
    await openpgp.readKey({ armoredKey: recipient.publicKey })
  ).write();
});

describe('OpenPGP WKD & PGP/MIME helpers', () => {
  it('computes RFC-compliant case-insensitive z-base-32 WKD hashes', async () => {
    expect(await computeWkdHash('im')).toBe('ekopgbwp93hwmwrror97c5is17nornyi');
    expect(await computeWkdHash('IM')).toBe('ekopgbwp93hwmwrror97c5is17nornyi');
    expect(await computeWkdHash('no-reply')).toHaveLength(32);
  });

  it('skips SSRF-sensitive and RFC 2606 test domains without calling fetch', async () => {
    const fetchMock = vi.fn();
    expect(
      await lookupOpenPgpKey('user@localhost', { fetchFn: fetchMock }),
    ).toBeNull();
    expect(
      await lookupOpenPgpKey('user@127.0.0.1', { fetchFn: fetchMock }),
    ).toBeNull();
    expect(
      await lookupOpenPgpKey('user@example.com', { fetchFn: fetchMock }),
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('discovers binary keys via WKD direct and falls back to keys.openpgp.org', async () => {
    const wkdDirectFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://proton.me/.well-known/openpgpkey/hu/')) {
        return new Response(new Uint8Array(recipientPubBinary), {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream' },
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    const directHit = await lookupOpenPgpKey('alice@proton.me', {
      fetchFn: wkdDirectFetch,
    });
    expect(directHit?.source).toBe('wkd-direct');
    expect(directHit?.key.getFingerprint()).toBe(
      recipientPrivKey.toPublic().getFingerprint(),
    );

    const vksFallbackFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://keys.openpgp.org/vks/v1/by-email/')) {
        return new Response(recipientPubArmored, {
          status: 200,
          headers: { 'Content-Type': 'application/pgp-keys' },
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    const vksHit = await lookupOpenPgpKey('alice@proton.me', {
      fetchFn: vksFallbackFetch,
    });
    expect(vksHit?.source).toBe('keys.openpgp.org');
  });

  it('rejects keys whose UID email does not match the recipient', async () => {
    const mismatchedFetch = vi.fn(
      async () => new Response(recipientPubArmored, { status: 200 }),
    );
    const result = await lookupOpenPgpKey('bob@proton.me', {
      fetchFn: mismatchedFetch,
    });
    expect(result).toBeNull();
  });

  it('creates verifiable RFC 3156 multipart/signed PGP/MIME messages', async () => {
    const signingKey = await loadSigningKey(senderPrivArmored);
    const mime = await prepareOpenPgpMime({
      text: 'Hello plain text',
      html: '<p>Hello HTML</p>',
      signingKey,
    });

    expect(mime.mode).toBe('signed');
    expect(mime.contentType).toContain('multipart/signed');
    expect(mime.contentType).toContain('micalg="pgp-sha256"');
    expect(mime.contentType).toContain('protocol="application/pgp-signature"');

    const boundaryMatch = mime.contentType.match(/boundary="([^"]+)"/);
    expect(boundaryMatch?.[1]).toBeTruthy();
    const boundary = boundaryMatch![1]!;

    const parts = mime.body.split(`\r\n--${boundary}`);
    const signedEntity = parts[0]!.replace(`--${boundary}\r\n`, '');
    const sigPart = parts[1]!;
    const armoredSig = sigPart.slice(
      sigPart.indexOf('-----BEGIN PGP SIGNATURE-----'),
    );

    const verification = await openpgp.verify({
      message: await openpgp.createMessage({
        binary: encoder.encode(signedEntity),
      }),
      signature: await openpgp.readSignature({ armoredSignature: armoredSig }),
      verificationKeys: senderPubKey,
    });

    await expect(verification.signatures[0]!.verified).resolves.toBe(true);
  });

  it('creates RFC 3156 multipart/encrypted signed+encrypted PGP/MIME messages', async () => {
    const signingKey = await loadSigningKey(senderPrivArmored);
    const recipientPubKey = recipientPrivKey.toPublic();
    const mime = await prepareOpenPgpMime({
      text: 'Secret confirmation text',
      html: '<p>Secret confirmation HTML</p>',
      signingKey,
      recipientKey: recipientPubKey,
    });

    expect(mime.mode).toBe('signed-and-encrypted');
    expect(mime.contentType).toContain('multipart/encrypted');
    expect(mime.contentType).toContain('protocol="application/pgp-encrypted"');
    expect(mime.body).toContain('Version: 1');

    const pgpStart = mime.body.indexOf('-----BEGIN PGP MESSAGE-----');
    const pgpEnd =
      mime.body.indexOf('-----END PGP MESSAGE-----') +
      '-----END PGP MESSAGE-----'.length;
    const armoredMessage = mime.body.slice(pgpStart, pgpEnd);

    const decrypted = await openpgp.decrypt({
      message: await openpgp.readMessage({ armoredMessage }),
      decryptionKeys: recipientPrivKey,
      verificationKeys: senderPubKey,
      format: 'binary',
    });

    await expect(decrypted.signatures[0]!.verified).resolves.toBe(true);
    const innerEntity = decoder.decode(decrypted.data);
    expect(innerEntity).toContain('Content-Type: multipart/alternative');
  });
});
