import { api } from './apiClient';

export type ApplicationField = { key: string; label: string; secret: boolean; required: boolean; type: 'text' | 'url' };
export type ApplicationWebhook = { label: string; url: string };
export type SheetConfiguration = {
  service_account_email: string;
  fields: { key: string; label: string }[];
  sheets: { id: number; name: string; url: string; fields: string[]; last_row: number }[];
};
export type ApplicationConfiguration = {
  application: { key: string; name: string; description: string; logo_url: string | null };
  active: boolean; supported: boolean; can_manage: boolean; connected: boolean;
  fields: ApplicationField[];
  connection: { values: Record<string, string>; configured: Record<string, boolean> };
  verification: 'oauth' | 'storeino' | 'facebook_app' | 'facebook_page' | null;
  redirect_url: string | null;
  webhooks: ApplicationWebhook[];
  api_key: { label: string; value: string; configured: boolean } | null;
  manage_url: string;
  authorization_url?: string | null;
  sheet_configuration: SheetConfiguration | null;
};
const path = (store: string, application: string) => `/api/v1/workspace/projects/${store}/applications/${application}`;
export const applicationApi = {
  get: (store: string, application: string) => api.get<ApplicationConfiguration>(path(store, application)),
  save: (store: string, application: string, body: Record<string, unknown>) => api.put<ApplicationConfiguration>(path(store, application), body),
  activate: (store: string, application: string, active: boolean) => api.put<ApplicationConfiguration>(`${path(store, application)}/activation`, { active }),
  disconnect: (store: string, application: string) => api.delete<ApplicationConfiguration>(path(store, application)),
  generateKey: (store: string, application: string) => api.post<ApplicationConfiguration>(`${path(store, application)}/api-key`, {}),
  addSheet: (store: string, body: { name: string; url: string; fields: string[] }) => api.post<ApplicationConfiguration>(`${path(store, 'sheet')}/sheets`, body),
  updateSheet: (store: string, sheet: number, body: { name: string; url: string; fields: string[] }) => api.put<ApplicationConfiguration>(`${path(store, 'sheet')}/sheets/${sheet}`, body),
  deleteSheet: (store: string, sheet: number) => api.delete<ApplicationConfiguration>(`${path(store, 'sheet')}/sheets/${sheet}`),
};
