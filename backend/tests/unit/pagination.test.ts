import { describe, expect, it } from 'vitest';
import { pageResult } from '../../src/lib/pagination.js';

describe('cursor pagination', () => {
  it('returns the last id as the next cursor when the page is full', () => {
    const result = pageResult([{ id: 'a' }, { id: 'b' }], 2);
    expect(result.nextCursor).toBe('b');
    expect(result.hasMore).toBe(true);
  });

  it('returns no cursor when the page is not full', () => {
    const result = pageResult([{ id: 'a' }], 2);
    expect(result.nextCursor).toBeUndefined();
    expect(result.hasMore).toBe(false);
  });

  it('handles empty pages', () => {
    const result = pageResult([], 20);
    expect(result.hasMore).toBe(false);
  });
});
