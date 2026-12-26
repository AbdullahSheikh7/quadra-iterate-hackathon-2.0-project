import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  createCsrfToken,
  createVoteReceipt,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  hashToken,
  verifyCsrfToken,
} from '../../src/lib/crypto.js';

describe('token hashing', () => {
  it('is deterministic and does not contain the input', () => {
    const token = 'super-secret-token';
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
  });
});

describe('CSRF tokens', () => {
  it('round-trips a signed token', () => {
    const token = createCsrfToken();
    expect(verifyCsrfToken(token)).toBe(true);
  });

  it('rejects tampering', () => {
    const token = createCsrfToken();
    expect(verifyCsrfToken(`${token}x`)).toBe(false);
    expect(verifyCsrfToken('not-a-token')).toBe(false);
  });

  it('compares in constant time without crashing on length mismatch', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('MFA secret encryption', () => {
  it('encrypts and decrypts a TOTP secret', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const payload = encryptSecret(secret);
    expect(payload).not.toContain(secret);
    expect(decryptSecret(payload)).toBe(secret);
  });

  it('rejects malformed payloads', () => {
    expect(() => decryptSecret('not-a-payload')).toThrow();
  });
});

describe('vote receipts', () => {
  it('creates a receipt that is verifiable and unique per nonce', () => {
    const first = createVoteReceipt('election-1', 'user-1', 'nonce-1');
    const second = createVoteReceipt('election-1', 'user-1', 'nonce-2');
    expect(first).not.toBe(second);
    expect(first).toBe(createVoteReceipt('election-1', 'user-1', 'nonce-1'));
  });
});

describe('recovery codes', () => {
  it('generates unique, human-safe codes', () => {
    const codes = generateRecoveryCodes(10);
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[A-Z0-9]{10}$/);
  });
});
