import { describe, expect, it } from 'vitest';
import { moderateText } from '../../src/lib/moderation.js';

describe('moderation', () => {
  it('approves ordinary campus posts', () => {
    const result = moderateText('Looking for a study group for operating systems on Wednesday.');
    expect(result.allowed).toBe(true);
    expect(result.status).toBe('APPROVED');
  });

  it('rejects scam language', () => {
    const result = moderateText('Send me money and I will double your crypto guaranteed profit');
    expect(result.allowed).toBe(false);
    expect(result.categories).toContain('SCAM');
  });

  it('rejects threats', () => {
    const result = moderateText('I will find you and hurt you');
    expect(result.allowed).toBe(false);
    expect(result.status).toBe('REJECTED');
  });

  it('rejects link spam', () => {
    const result = moderateText(
      'https://a.example https://b.example https://c.example https://d.example https://e.example https://f.example',
    );
    expect(result.allowed).toBe(false);
    expect(result.categories).toContain('SPAM');
  });
});
