import { afterEach, describe, expect, it } from 'vitest';
import i18n, { setLanguage } from './i18n';

describe('locale direction', () => {
  afterEach(() => setLanguage('fr'));
  it('switches the document to RTL for Arabic', () => {
    setLanguage('ar');
    expect(i18n.language).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });
});
