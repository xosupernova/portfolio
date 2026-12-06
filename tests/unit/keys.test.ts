import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as openpgp from 'openpgp';
import { describe, expect, it } from 'vitest';
import { PGP_ARMORED_KEY } from '@/data/pgp';
import { NO_REPLY_PGP_KEY, PGP_KEY, SSH_KEYS } from '@/data/site';

const rootDir = resolve(process.cwd());

describe('Public keys & well-known assets', () => {
  it('keeps src/data/pgp.ts in sync with public/pgp.asc', () => {
    const fileContent = readFileSync(
      resolve(rootDir, 'public/pgp.asc'),
      'utf8',
    ).trim();
    expect(fileContent).toBe(PGP_ARMORED_KEY.trim());
    expect(fileContent).toContain(PGP_KEY.formattedFingerprint.slice(0, 19));
  });

  it('keeps SSH_KEYS in sync with public/ssh.keys and public/allowed_signers', () => {
    const authFileLines = readFileSync(
      resolve(rootDir, 'public/ssh.keys'),
      'utf8',
    )
      .trim()
      .split(/\r?\n/);
    expect(authFileLines).toEqual(
      SSH_KEYS.filter((k) => k.usage === 'Authentication').map(
        (k) => k.publicKey,
      ),
    );

    const allowedSigners = readFileSync(
      resolve(rootDir, 'public/allowed_signers'),
      'utf8',
    );
    const signingKeys = SSH_KEYS.filter((k) => k.usage === 'Git Signing');
    expect(signingKeys.length).toBeGreaterThan(0);
    for (const key of signingKeys) {
      expect(allowedSigners).toContain(key.publicKey);
    }
  });

  it('publishes OpenPGP WKD binary key and RFC 9116 security.txt', () => {
    const wkdBytes = readFileSync(
      resolve(rootDir, 'public', PGP_KEY.wkdPath.replace(/^\//, '')),
    );
    expect(wkdBytes.byteLength).toBeGreaterThan(1000);

    const secTxt = readFileSync(
      resolve(rootDir, 'public/.well-known/security.txt'),
      'utf8',
    );
    expect(secTxt).toContain(`Contact: mailto:${PGP_KEY.email}`);
    expect(secTxt).toContain('Encryption: https://n0va.dev/pgp.asc');
    expect(secTxt).toContain(
      'Canonical: https://n0va.dev/.well-known/security.txt',
    );
  });

  it('publishes an ECC Ed25519 OpenPGP public key and WKD binary for no-reply@n0va.dev', async () => {
    const armored = readFileSync(
      resolve(rootDir, 'public', NO_REPLY_PGP_KEY.ascPath.replace(/^\//, '')),
      'utf8',
    ).trim();
    const key = await openpgp.readKey({ armoredKey: armored });
    expect(key.getFingerprint().toUpperCase()).toBe(
      NO_REPLY_PGP_KEY.fingerprint,
    );
    expect(key.getAlgorithmInfo().curve).toBe('ed25519Legacy');
    expect(key.getUserIDs()).toContain(NO_REPLY_PGP_KEY.uid);

    const wkdBytes = readFileSync(
      resolve(rootDir, 'public', NO_REPLY_PGP_KEY.wkdPath.replace(/^\//, '')),
    );
    expect(new Uint8Array(wkdBytes)).toEqual(key.write());
  });
});
