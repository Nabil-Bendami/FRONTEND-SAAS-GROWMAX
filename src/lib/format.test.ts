import { describe, expect, it } from 'vitest';
import { computeTotal, money } from './format';

describe('order calculations', () => {
  it('computes totals for repeatable item rows', () => {
    expect(computeTotal([{ quantity: 2, unitPrice: 249 }, { quantity: 1, unitPrice: 99 }])).toBe(597);
  });
  it('formats MAD through Intl', () => {
    expect(money(597)).toMatch(/597/);
  });
});
