import { describe, expect, it } from 'vitest';
import { can } from './permissions';

describe('ability policy', () => {
  it('gives the owner full operational access', () => {
    expect(can('owner', 'finance')).toBe(true);
    expect(can('owner', 'users')).toBe(true);
  });
  it('keeps operator roles scoped', () => {
    expect(can('confirmation', 'confirmation')).toBe(true);
    expect(can('confirmation', 'finance')).toBe(false);
    expect(can('driver', 'stores')).toBe(false);
  });
});
