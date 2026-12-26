import { describe, expect, it } from 'vitest';
import { isLoginEmailAllowed } from '../../src/lib/university-email.js';

describe('email login policy', () => {
  const verified = new Date();
  const base = {
    type: 'UNIVERSITY' as const,
    verifiedAt: verified,
    loginEnabled: true,
    isAlumni: false,
  };

  it('allows verified university emails for students', () => {
    expect(isLoginEmailAllowed(base)).toBe(true);
  });

  it('blocks unverified emails', () => {
    expect(isLoginEmailAllowed({ ...base, verifiedAt: null })).toBe(false);
  });

  it('blocks personal emails for current students', () => {
    expect(
      isLoginEmailAllowed({
        type: 'PERSONAL',
        verifiedAt: verified,
        loginEnabled: true,
        isAlumni: false,
      }),
    ).toBe(false);
  });

  it('allows verified personal emails for alumni', () => {
    expect(
      isLoginEmailAllowed({
        type: 'PERSONAL',
        verifiedAt: verified,
        loginEnabled: true,
        isAlumni: true,
      }),
    ).toBe(true);
  });

  it('respects the loginEnabled switch', () => {
    expect(
      isLoginEmailAllowed({
        type: 'PERSONAL',
        verifiedAt: verified,
        loginEnabled: false,
        isAlumni: true,
      }),
    ).toBe(false);
  });
});
