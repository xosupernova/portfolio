import * as openpgp from 'openpgp';
import { buildAlternativeMimeEntity } from '@/lib/smtp';

const ZBASE32_ALPHABET = 'ybndrfg8ejkmcpqxot1uwisza345h769';
const MAX_KEY_RESPONSE_BYTES = 256 * 1024;
const DEFAULT_LOOKUP_TIMEOUT_MS = 2_500;
const DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const BLOCKED_DOMAINS = new Set([
  'localhost',
  'example.com',
  'example.org',
  'example.net',
]);
const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.arpa',
  '.example',
  '.test',
  '.invalid',
];

const encoder = new TextEncoder();
const signingKeyCache = new Map<string, Promise<openpgp.PrivateKey>>();
const publicKeyCache = new Map<string, Promise<openpgp.PublicKey>>();

export type OpenPgpKeySource =
  'wkd-advanced' | 'wkd-direct' | 'keys.openpgp.org';

export type OpenPgpMimeMode =
  'plain' | 'signed' | 'encrypted' | 'signed-and-encrypted';

function encodeZBase32(bytes: Uint8Array): string {
  let result = '';
  let buffer = 0;
  let bitsLeft = 0;

  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bitsLeft += 8;
    while (bitsLeft >= 5) {
      bitsLeft -= 5;
      result += ZBASE32_ALPHABET[(buffer >> bitsLeft) & 0x1f];
    }
  }

  if (bitsLeft > 0) {
    result += ZBASE32_ALPHABET[(buffer << (5 - bitsLeft)) & 0x1f];
  }

  return result;
}

export async function computeWkdHash(localPart: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-1',
    encoder.encode(localPart.toLowerCase()),
  );
  return encodeZBase32(new Uint8Array(digest));
}

function parsePublicEmail(
  email: string,
): { local: string; domain: string; normalized: string } | null {
  const trimmed = email.trim();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0 || atIdx === trimmed.length - 1) return null;

  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1).toLowerCase();

  if (
    !DOMAIN_RE.test(domain) ||
    BLOCKED_DOMAINS.has(domain) ||
    BLOCKED_SUFFIXES.some((suffix) => domain.endsWith(suffix)) ||
    /^\d+(?:\.\d+)+$/.test(domain)
  ) {
    return null;
  }

  return { local, domain, normalized: `${local.toLowerCase()}@${domain}` };
}

function keyMatchesEmail(
  key: openpgp.PublicKey,
  normalizedEmail: string,
): boolean {
  const needle = normalizedEmail.toLowerCase();
  for (const user of key.users) {
    const uidEmail = user.userID?.email?.trim().toLowerCase();
    if (uidEmail && uidEmail === needle) {
      return true;
    }
    const rawUid = user.userID?.userID?.toLowerCase() ?? '';
    if (rawUid === needle || rawUid.includes(`<${needle}>`)) {
      return true;
    }
  }
  return false;
}

async function readCandidateKeys(
  bytes: Uint8Array,
): Promise<openpgp.PublicKey[]> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_KEY_RESPONSE_BYTES) {
    return [];
  }

  const head = new TextDecoder().decode(bytes.subarray(0, 64));
  if (head.includes('-----BEGIN PGP PUBLIC KEY BLOCK-----')) {
    const armoredKeys = new TextDecoder().decode(bytes);
    return openpgp.readKeys({ armoredKeys });
  }
  return openpgp.readKeys({ binaryKeys: bytes });
}

async function fetchValidEncryptionKey(
  url: string,
  normalizedEmail: string,
  timeoutMs: number,
  fetchFn: typeof fetch,
): Promise<openpgp.PublicKey | null> {
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: {
        Accept: 'application/pgp-keys, application/octet-stream;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) return null;

    const contentLength = Number(res.headers.get('content-length') ?? '0');
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_KEY_RESPONSE_BYTES
    ) {
      return null;
    }

    const bytes = new Uint8Array(await res.arrayBuffer());
    const keys = await readCandidateKeys(bytes);

    for (const key of keys) {
      if (!keyMatchesEmail(key, normalizedEmail)) continue;
      try {
        await key.getEncryptionKey();
        return key;
      } catch {
        // Key expired, revoked, or sign-only; try next candidate
      }
    }
  } catch {
    // Network/timeout/parse failure — fail open to fallback lookup or unsigned-only
  }
  return null;
}

export async function lookupOpenPgpKey(
  email: string,
  options?: {
    timeoutMs?: number;
    fetchFn?: typeof fetch;
  },
): Promise<{ key: openpgp.PublicKey; source: OpenPgpKeySource } | null> {
  const parsed = parsePublicEmail(email);
  if (!parsed) return null;

  const timeoutMs = options?.timeoutMs ?? DEFAULT_LOOKUP_TIMEOUT_MS;
  const fetchFn = options?.fetchFn ?? fetch;
  const hash = await computeWkdHash(parsed.local);
  const encodedLocal = encodeURIComponent(parsed.local);

  const advancedUrl = `https://openpgpkey.${parsed.domain}/.well-known/openpgpkey/${parsed.domain}/hu/${hash}?l=${encodedLocal}`;
  const directUrl = `https://${parsed.domain}/.well-known/openpgpkey/hu/${hash}?l=${encodedLocal}`;

  const [advancedKey, directKey] = await Promise.all([
    fetchValidEncryptionKey(advancedUrl, parsed.normalized, timeoutMs, fetchFn),
    fetchValidEncryptionKey(directUrl, parsed.normalized, timeoutMs, fetchFn),
  ]);

  if (advancedKey) {
    return { key: advancedKey, source: 'wkd-advanced' };
  }
  if (directKey) {
    return { key: directKey, source: 'wkd-direct' };
  }

  const vksUrl = `https://keys.openpgp.org/vks/v1/by-email/${encodeURIComponent(parsed.normalized)}`;
  const vksKey = await fetchValidEncryptionKey(
    vksUrl,
    parsed.normalized,
    timeoutMs,
    fetchFn,
  );
  if (vksKey) {
    return { key: vksKey, source: 'keys.openpgp.org' };
  }

  return null;
}

export async function loadPublicKey(
  armoredPublicKey: string,
): Promise<openpgp.PublicKey> {
  const normalized = armoredPublicKey.trim();
  const cached = publicKeyCache.get(normalized);
  if (cached) return cached;

  const promise = openpgp.readKey({ armoredKey: normalized });
  if (publicKeyCache.size >= 4) {
    publicKeyCache.clear();
  }
  publicKeyCache.set(normalized, promise);

  try {
    return await promise;
  } catch (err) {
    publicKeyCache.delete(normalized);
    throw err;
  }
}

export async function loadSigningKey(
  armoredPrivateKey: string,
  passphrase?: string,
): Promise<openpgp.PrivateKey> {
  const trimmed = armoredPrivateKey.trim();
  const normalizedArmored =
    !trimmed.includes('\n') && trimmed.includes('\\n')
      ? trimmed.replace(/\\n/g, '\n')
      : trimmed;
  const cacheKey = `${normalizedArmored}\0${passphrase ?? ''}`;

  const cached = signingKeyCache.get(cacheKey);
  if (cached) return cached;

  const promise = (async () => {
    const privateKey = await openpgp.readPrivateKey({
      armoredKey: normalizedArmored,
    });
    if (privateKey.isDecrypted()) {
      return privateKey;
    }
    if (!passphrase) {
      throw new Error(
        'OpenPGP private key is encrypted but no passphrase was provided',
      );
    }
    return openpgp.decryptKey({ privateKey, passphrase });
  })();

  if (signingKeyCache.size >= 2) {
    signingKeyCache.clear();
  }
  signingKeyCache.set(cacheKey, promise);

  try {
    return await promise;
  } catch (err) {
    signingKeyCache.delete(cacheKey);
    throw err;
  }
}

function normalizeArmorCrlf(armored: string): string {
  return armored.trim().replace(/\r?\n/g, '\r\n');
}

export async function prepareOpenPgpMime(params: {
  text: string;
  html: string;
  recipientKey?: openpgp.PublicKey | null;
  signingKey?: openpgp.PrivateKey | null;
}): Promise<{
  contentType: string;
  body: string;
  mode: OpenPgpMimeMode;
}> {
  const alt = buildAlternativeMimeEntity(params.text, params.html);
  const { recipientKey, signingKey } = params;

  if (recipientKey) {
    const message = await openpgp.createMessage({
      binary: encoder.encode(alt.entity),
    });
    const encrypted = await openpgp.encrypt({
      message,
      encryptionKeys: recipientKey,
      ...(signingKey ? { signingKeys: signingKey } : {}),
      format: 'armored',
      config: {
        preferredHashAlgorithm: openpgp.enums.hash.sha256,
      },
    });

    const boundary = `----=_PgpEnc_${crypto.randomUUID().replace(/-/g, '')}`;
    const body = [
      `--${boundary}`,
      'Content-Type: application/pgp-encrypted',
      'Content-Description: PGP/MIME version identification',
      '',
      'Version: 1',
      '',
      `--${boundary}`,
      'Content-Type: application/octet-stream; name="encrypted.asc"',
      'Content-Description: OpenPGP encrypted message',
      'Content-Disposition: inline; filename="encrypted.asc"',
      '',
      normalizeArmorCrlf(encrypted),
      '',
      `--${boundary}--`,
    ].join('\r\n');

    return {
      contentType: `multipart/encrypted; protocol="application/pgp-encrypted"; boundary="${boundary}"`,
      body,
      mode: signingKey ? 'signed-and-encrypted' : 'encrypted',
    };
  }

  if (signingKey) {
    const message = await openpgp.createMessage({
      binary: encoder.encode(alt.entity),
    });
    const signature = await openpgp.sign({
      message,
      signingKeys: signingKey,
      detached: true,
      format: 'armored',
      config: {
        preferredHashAlgorithm: openpgp.enums.hash.sha256,
      },
    });

    const boundary = `----=_PgpSig_${crypto.randomUUID().replace(/-/g, '')}`;
    const body = [
      `--${boundary}`,
      alt.entity,
      `--${boundary}`,
      'Content-Type: application/pgp-signature; name="signature.asc"',
      'Content-Description: OpenPGP digital signature',
      'Content-Disposition: attachment; filename="signature.asc"',
      '',
      normalizeArmorCrlf(signature),
      `--${boundary}--`,
    ].join('\r\n');

    return {
      contentType: `multipart/signed; micalg="pgp-sha256"; protocol="application/pgp-signature"; boundary="${boundary}"`,
      body,
      mode: 'signed',
    };
  }

  return {
    contentType: alt.contentType,
    body: alt.body,
    mode: 'plain',
  };
}
