import { describe, expect, it } from 'vitest';
import { hashPassword, validatePassword, verifyPassword } from '../../src/lib/password.js';

describe('password policy', () => {
  it('accepts a strong password', () => {
    expect(validatePassword('QuadraDev!2026').valid).toBe(true);
  });

  it('rejects short passwords', () => {
    const result = validatePassword('Ab1!');
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/at least 12/);
  });

  it('requires mixed case, a number, and a symbol', () => {
    const result = validatePassword('alllowercase123');
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects common passwords', () => {
    expect(validatePassword('Password123!').valid).toBe(false);
  });
});

describe('argon2id hashing', () => {
  it('hashes and verifies a password', async () => {
    const hash = await hashPassword('QuadraDev!2026');
    expect(hash).not.toContain('QuadraDev');
    expect(await verifyPassword(hash, 'QuadraDev!2026')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword!2026')).toBe(false);
  });

  it('produces a different hash each time', async () => {
    const first = await hashPassword('QuadraDev!2026');
    const second = await hashPassword('QuadraDev!2026');
    expect(first).not.toBe(second);
  });
});
