import { describe, expect, it } from 'vitest';
import { toMember } from './members';
import type { SellerUser } from './sellerApi';

const row: SellerUser = {
  id: 42, first_name: 'Salma', last_name: 'Idrissi', email: 'salma@example.test', email_verified: true,
  status: 'enabled', is_admin: 'Operator', username: 'salma', phone: '+212600000000', is_manager: false,
  access_roles: ['confirmation', 'tracking'], store_ids: [3, '7'], visible_statuses: ['NEW ORDER'], handled_statuses: ['CONFIRMED'],
  created_at: '2026-09-01T10:00:00Z', updated_at: '2026-09-02T10:00:00Z',
};

describe('members mapping from the Seller API', () => {
  it('maps a backend user row onto the member shape without inventing fields', () => {
    expect(toMember(row)).toMatchObject({
      id: '42', name: 'Salma Idrissi', email: 'salma@example.test', phone: '+212600000000', role: 'tracking',
      roles: ['confirmation', 'tracking'], isAdmin: false, storeIds: ['3', '7'], status: 'active', createdAt: '2026-09-01T10:00:00Z',
    });
  });
  it('derives admin/suspended state and falls back to the email as display name', () => {
    const admin = toMember({ ...row, first_name: '', last_name: '', is_admin: 'Administrator', status: 'disabled', access_roles: [], store_ids: undefined });
    expect(admin).toMatchObject({ name: 'salma@example.test', role: 'admin', isAdmin: true, roles: ['confirmation'], storeIds: [], status: 'suspended' });
  });
});
