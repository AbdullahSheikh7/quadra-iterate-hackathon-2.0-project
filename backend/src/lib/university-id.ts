import { badRequest } from './errors.js';

export type UniversityIdFormatKey = 'ROLL_YEAR_LETTER' | 'PROGRAM_YEAR_CODE';

export interface ParsedUniversityId {
  raw: string;
  format: UniversityIdFormatKey;
  batchYear?: number;
  campusCode?: string;
  departmentCode?: string;
  rollNumber: string;
  program?: string;
}

const PATTERNS: Array<{
  key: UniversityIdFormatKey;
  regex: RegExp;
  map: (match: RegExpMatchArray) => ParsedUniversityId;
}> = [
  {
    key: 'ROLL_YEAR_LETTER',
    regex: /^(\d{2})([A-Z])-(\d{4})$/,
    map: (match) => ({
      raw: match[0],
      format: 'ROLL_YEAR_LETTER',
      batchYear: 2000 + Number(match[1]),
      campusCode: match[2],
      rollNumber: match[3],
    }),
  },
  {
    key: 'PROGRAM_YEAR_CODE',
    regex: /^([A-Z]{2})(\d{2})-([A-Z]{2,4})-(\d{3})$/,
    map: (match) => ({
      raw: match[0],
      format: 'PROGRAM_YEAR_CODE',
      program: match[1],
      batchYear: 2000 + Number(match[2]),
      departmentCode: match[3],
      rollNumber: match[4],
    }),
  },
];

export function normalizeUniversityId(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

export function parseUniversityId(input: string): ParsedUniversityId {
  const normalized = normalizeUniversityId(input);
  for (const pattern of PATTERNS) {
    const match = normalized.match(pattern.regex);
    if (match) return pattern.map(match);
  }
  throw badRequest('Invalid university ID format. Examples: 22K-4189 or FA26-BCS-019');
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function emailDomain(email: string): string {
  const normalized = normalizeEmail(email);
  const at = normalized.lastIndexOf('@');
  if (at <= 0 || at === normalized.length - 1) throw badRequest('Invalid email address');
  return normalized.slice(at + 1);
}

export function assertEduPkDomain(domain: string, suffix: string): void {
  if (domain === suffix.replace(/^\./, '') || !domain.endsWith(suffix)) {
    throw badRequest(`Only university-provided ${suffix} email addresses are allowed`);
  }
}
