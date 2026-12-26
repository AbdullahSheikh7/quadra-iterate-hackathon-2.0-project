import { describe, expect, it } from 'vitest';
import {
  normalizeUniversityId,
  parseUniversityId,
  normalizeEmail,
  emailDomain,
  assertEduPkDomain,
} from '../../src/lib/university-id.js';

describe('university ID parsing', () => {
  it('normalizes whitespace and case', () => {
    expect(normalizeUniversityId(' 22k-4189 ')).toBe('22K-4189');
  });

  it('parses the roll-year-letter format', () => {
    const parsed = parseUniversityId('22K-4189');
    expect(parsed.format).toBe('ROLL_YEAR_LETTER');
    expect(parsed.batchYear).toBe(2022);
    expect(parsed.campusCode).toBe('K');
    expect(parsed.rollNumber).toBe('4189');
  });

  it('parses the program-year-code format', () => {
    const parsed = parseUniversityId('FA26-BCS-019');
    expect(parsed.format).toBe('PROGRAM_YEAR_CODE');
    expect(parsed.batchYear).toBe(2026);
    expect(parsed.departmentCode).toBe('BCS');
    expect(parsed.program).toBe('FA');
  });

  it('rejects unknown formats', () => {
    expect(() => parseUniversityId('not-a-real-id')).toThrow(/Invalid university ID format/);
  });
});

describe('university email rules', () => {
  it('normalizes emails', () => {
    expect(normalizeEmail('  Ayesha@QUADRA.edu.pk ')).toBe('ayesha@quadra.edu.pk');
  });

  it('extracts the domain', () => {
    expect(emailDomain('ayesha@quadra.edu.pk')).toBe('quadra.edu.pk');
  });

  it('rejects non-edu.pk domains', () => {
    expect(() => assertEduPkDomain('gmail.com', '.edu.pk')).toThrow(/Only university-provided/);
  });

  it('accepts .edu.pk domains', () => {
    expect(() => assertEduPkDomain('quadra.edu.pk', '.edu.pk')).not.toThrow();
    expect(() => assertEduPkDomain('cs.quadra.edu.pk', '.edu.pk')).not.toThrow();
  });

  it('rejects the bare suffix as a domain', () => {
    expect(() => assertEduPkDomain('edu.pk', '.edu.pk')).toThrow();
  });
});
