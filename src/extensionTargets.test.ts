import { describe, expect, it } from 'vitest';
import { extensionGuides } from './lib/extensionGuides';
import { extensionTargets } from './lib/extensionTargets';

describe('extension pages', () => {
  it('gives every catalog extension a CTA on its detail page', () => {
    expect(Object.keys(extensionTargets).sort()).toEqual(Object.keys(extensionGuides).sort());
    for (const [key, target] of Object.entries(extensionTargets)) {
      expect(target.page || target.anchor, `${key} is missing its CTA destination`).toBeTruthy();
    }
  });
});
