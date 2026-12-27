import { api } from './apiClient';

export type DeliveryField = { key: string; label: string; secret: boolean; required: boolean; type: 'text' | 'url' | 'select' };
export type DeliveryOption = { value: string; label: string };
export type DeliveryConnection = { id: number | null; name: string; values: Record<string, string>; configured: Record<string, boolean>; companyStock: boolean; auto_return: boolean };
export type DeliveryConfiguration = {
  company: { id: number; name: string; code: string; logo_url: string | null };
  supported: boolean; can_manage: boolean; connected: boolean;
  fields: DeliveryField[]; options: Record<string, DeliveryOption[]>;
  capabilities: { stock?: boolean; auto_return?: boolean; webhook?: boolean; signature?: boolean; multi?: boolean };
  connection: DeliveryConnection | null; auto_return_blocked: boolean;
  webhook: { url: string | null; configured: boolean; signature_configured: boolean };
  multi_enabled: boolean; accounts: DeliveryConnection[];
};
const path = (store: string, company: string) => `/api/v1/workspace/projects/${store}/delivery-companies/${company}`;
export const deliveryApi = {
  get: (store: string, company: string) => api.get<DeliveryConfiguration>(path(store, company)),
  save: (store: string, company: string, body: Record<string, unknown>) => api.put<DeliveryConfiguration>(path(store, company), body),
  disconnect: (store: string, company: string) => api.delete<DeliveryConfiguration>(path(store, company)),
  webhook: (store: string, company: string, body: Record<string, unknown>) => api.put<DeliveryConfiguration>(`${path(store, company)}/webhook`, body),
  options: (store: string, company: string, token: string, accountId?: number) => api.post<{ options: Record<string, DeliveryOption[]> }>(`${path(store, company)}/options`, { token, account_id: accountId }),
  cities: (store: string, company: string) => api.get<{ cities: { id: string; name: string }[] }>(`${path(store, company)}/cities`),
  multi: (store: string, company: string, enabled: boolean) => api.put<DeliveryConfiguration>(`${path(store, company)}/multi`, { enabled }),
  saveAccount: (store: string, company: string, body: Record<string, unknown>, account?: number) => account
    ? api.put<DeliveryConfiguration>(`${path(store, company)}/accounts/${account}`, body)
    : api.post<DeliveryConfiguration>(`${path(store, company)}/accounts`, body),
  deleteAccount: (store: string, company: string, account: number) => api.delete<DeliveryConfiguration>(`${path(store, company)}/accounts/${account}`),
};
