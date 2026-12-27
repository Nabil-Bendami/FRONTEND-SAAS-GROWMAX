import { api } from './apiClient';

export interface Subscription {
  current: {
    title: string | null; code: string | null;
    users_used: number; users_limit: number | null;
    stores_used: number; stores_limit: number | null; can_add_member: boolean;
  };
  plans: Array<{ code: string; title: string; users_limit: number; stores_limit: number; monthly_price: number; is_free: boolean }>;
}

export const subscriptionApi = {
  get: () => api.get<Subscription>('/api/v1/subscription'),
  checkout: (plan: string) => api.post<{ code: string }>('/api/v1/subscription/checkout', { plan }),
};
