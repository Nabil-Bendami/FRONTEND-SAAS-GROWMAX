import type { Role } from '../types/domain';

export type Capability = 'dashboard' | 'orders' | 'stores' | 'confirmation' | 'tracking' | 'finance' | 'users' | 'settings';
const grants: Record<Role, Capability[]> = {
  owner: ['dashboard', 'orders', 'stores', 'confirmation', 'tracking', 'finance', 'users', 'settings'],
  admin: ['dashboard', 'orders', 'stores', 'confirmation', 'tracking', 'users', 'settings'],
  confirmation: ['dashboard', 'orders', 'confirmation'], tracking: ['dashboard', 'orders', 'tracking'],
  finance: ['dashboard', 'orders', 'finance'], driver: ['dashboard', 'orders', 'tracking'],
};
export const can = (role: Role, capability: Capability) => grants[role].includes(capability);
