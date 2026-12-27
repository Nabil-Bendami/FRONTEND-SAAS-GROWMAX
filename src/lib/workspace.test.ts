import { describe, expect, it } from 'vitest';
import { scopeTo } from './workspace';

describe('workspace navigation', () => {
  it('keeps store operations and integration links inside the active store', () => {
    expect(scopeTo('/app/orders/o2/edit?tab=items', '/app/store/s2')).toBe(
      '/app/store/s2/orders/o2/edit?tab=items',
    );
    expect(
      scopeTo({ pathname: '/app/applications', search: '?status=active' }, '/app/store/s1'),
    ).toEqual({ pathname: '/app/store/s1/applications', search: '?status=active' });
  });
  it('does not rewrite home, general, external or already-scoped destinations', () => {
    for (const path of [
      '/app/workspaces',
      '/app/general/statistics',
      '/app/users/u2/edit',
      '/app/chats',
      '/app/store/s1/orders',
      '/login',
      'https://example.com',
      '../orders',
    ]) {
      expect(scopeTo(path, '/app/store/s2')).toBe(path);
    }
  });
});
