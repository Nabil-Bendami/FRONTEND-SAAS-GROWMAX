import { api, API_BASE, getToken } from './apiClient';
import i18n from '../i18n';

export type AccountingTemplate = {
  country_code: string;
  country: string;
  country_ar: string;
  available: boolean;
  key?: string;
  name?: string;
  framework?: string;
  version?: string;
  official?: boolean;
  scope?: string;
  description: string;
  sources?: AccountingSource[];
};

export type AccountingSource = { label: string; url: string };

export type AccountingAccount = {
  id: number;
  parent_id: number | null;
  code: string;
  name: string;
  name_ar: string | null;
  category: string;
  is_group: boolean;
  active: boolean;
};

/** Company identity read live from Settings — never stored on the chart itself. */
export type AccountingCompany = {
  name: string | null;
  commercial_name: string | null;
  logo: string | null;
  country: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  ice: string | null;
  currency: string;
  missing: ('name' | 'logo')[];
  settings_url: string;
};

type Localized = { key: string; label: string; label_en: string; label_ar: string };
export type AccountingLegalForm = Localized & { tax_regimes: string[]; requires_verification: boolean; sources: AccountingSource[] };
export type AccountingTaxRegime = Localized & { note: string | null; requires_verification: boolean; sources: AccountingSource[] };
export type AccountingActivity = Localized;
export type AccountingProfiles = {
  country_code: string;
  legal_forms: AccountingLegalForm[];
  tax_regimes: AccountingTaxRegime[];
  activities: AccountingActivity[];
};

/** Resolved model for one (legal form, tax regime, activity) triple. */
export type AccountingProfile = {
  country_code: string;
  legal_form: string; legal_form_label: string;
  tax_regime: string; tax_regime_label: string;
  business_activity: string; business_activity_label: string;
  framework_key: string;
  name: string; name_en: string; name_ar: string;
  framework: string;
  version: string;
  effective_date: string | null;
  scope: string;
  official: boolean;
  requires_verification: boolean;
  sources: AccountingSource[];
  accounts_count: number;
};

export type AccountingSetting = {
  country_code: string;
  template_key: string;
  template_version: string;
  template_metadata: {
    name: string; framework: string; official: boolean; scope: string;
    legal_form?: string; legal_form_label?: string;
    tax_regime?: string; tax_regime_label?: string;
    business_activity?: string; business_activity_label?: string;
    effective_date?: string | null;
    requires_verification?: boolean;
    sources?: AccountingSource[];
  };
};

export type AccountingState = {
  configured: boolean;
  has_accounts: boolean;
  setting: null | AccountingSetting;
  accounts: AccountingAccount[];
};

export type AccountingPayload = {
  data: AccountingState;
  templates: AccountingTemplate[];
  business_country_code: string | null;
  company: AccountingCompany;
  profiles: AccountingProfiles | null;
};

/** The wizard selection sent alongside the country when creating a chart. */
export type AccountingSelection = { legal_form: string; tax_regime: string; business_activity: string };

const withSelection = (countryCode: string, selection?: AccountingSelection | null) => ({
  country_code: countryCode,
  ...(selection ?? {}),
});

export const accountingApi = {
  templates: () =>
    api.get<{ templates: AccountingTemplate[] }>('/api/v1/accounting/templates', { auth: false }),
  show: () => api.get<AccountingPayload>('/api/v1/accounting/chart'),
  profiles: (countryCode: string) =>
    api.get<{ profiles: AccountingProfiles }>(`/api/v1/accounting/profiles/${encodeURIComponent(countryCode)}`),
  preview: (countryCode: string, selection: AccountingSelection) =>
    api.post<{ profile: AccountingProfile }>('/api/v1/accounting/profile/preview', withSelection(countryCode, selection)),
  create: (countryCode: string, selection?: AccountingSelection | null) =>
    api.post<{ data: AccountingState; message: string }>('/api/v1/accounting/chart', withSelection(countryCode, selection)),
  configureExisting: (countryCode: string, selection?: AccountingSelection | null) =>
    api.put<{ data: AccountingState; message: string }>('/api/v1/accounting/chart/configuration', withSelection(countryCode, selection)),
  addAccount: (account: { code: string; name: string; category: string }) =>
    api.post<{ data: AccountingState; message: string }>('/api/v1/accounting/accounts', account),
};

/**
 * Downloads the chart as a PDF or a CSV.
 *
 * The endpoint answers a binary body, so it is fetched with the session bearer
 * rather than through `api`, which parses every response as JSON. The filename
 * comes from the server's Content-Disposition, already sanitised there.
 */
export async function downloadAccountingChart(format: 'pdf' | 'csv', filters?: { search?: string }) {
  const token = getToken();
  const url = new URL(`${API_BASE}/api/v1/accounting/chart/export/${format}`);
  if (filters?.search) {
    url.searchParams.set('search', filters.search);
    url.searchParams.set('filtered', '1');
  }
  const response = await fetch(url, {
    headers: {
      Accept: 'application/octet-stream',
      Authorization: `Bearer ${token}`,
      'X-Authorization': `Bearer ${token}`,
      'Accept-Language': i18n.language,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || i18n.t('seller.accounting.exportFailed', { defaultValue: 'Export impossible. Réessayez.' }));
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const blob = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = blob;
  link.download = match?.[1] || `plan-comptable.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blob), 1000);
}

export { login as backendLogin } from './sellerApi';
