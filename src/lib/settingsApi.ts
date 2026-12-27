/**
 * Company settings space — Profil / Paiement & abonnements / Options / WhatsApp.
 * Mirrors backend `CompanySettingsApiController` (api/v1/settings/*).
 */
import { api } from './apiClient';

export type BillingPeriod = 'monthly' | 'quarterly' | 'semiannually' | 'annually';
export type PaymentStatus = 'pending' | 'confirmed' | 'refused' | 'fake';

export interface CompanySettings {
  company: {
    name: string;
    short_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    country: string | null;
    logo: string | null;
  };
  owner: { external_delivery: boolean; is_active_no_answer: boolean };
}

export interface CompanyInput {
  name: string;
  short_name: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  is_active_no_answer: boolean;
  logo?: File | null;
}

export interface BillingPlan {
  id: number;
  code: string;
  title: string;
  prices: Record<BillingPeriod, number>;
  users_limit: number;
  stores_limit: number;
  orders_limit: number;
  is_current: boolean;
  features: Array<{ id: number; title: string; included: boolean }>;
}

export interface BillingPayment {
  id: number;
  payment_date: string | null;
  mode: string | null;
  period: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  pack_title: string | null;
}

export interface BillingSettings {
  current: {
    title: string | null;
    code: string | null;
    is_free: boolean;
    monthly_price: number;
    period: BillingPeriod;
    start_date: string | null;
    end_date: string | null;
    days_left: number | null;
    elapsed_ratio: number | null;
    needs_attention: boolean;
    users_used: number;
    users_limit: number | null;
    stores_used: number;
    stores_limit: number | null;
    orders_limit: number | null;
    currency: string;
  };
  discounts: Record<'quarterly' | 'semiannually' | 'annually', number>;
  plans: BillingPlan[];
  payments: BillingPayment[];
}

export interface OptionsSettings {
  coins: {
    enabled: boolean;
    confirmed_price: number | null;
    delivered_price: number | null;
    upsell_price: number | null;
    period: 'month' | 'week' | 'day';
  };
  delivery: { confirmation_time: number; delivery_option: boolean };
  delivering_status: boolean;
}

export interface WhatsappSettings {
  balance: number;
  currency: string;
  min_amount: number;
  promos: Record<string, number>;
  bank: { label: string; bank_name: string; account_name: string; rib: string; iban: string; swift: string };
  payments: Array<{ id: number; payment_date: string | null; mode: string | null; amount: number; currency: string; status: PaymentStatus }>;
}

function companyForm(input: CompanyInput): FormData {
  const form = new FormData();
  form.set('name', input.name.trim());
  form.set('short_name', input.short_name.trim());
  form.set('email', input.email.trim());
  form.set('phone', input.phone.trim());
  form.set('address', input.address.trim());
  form.set('country', input.country.trim());
  form.set('is_active_no_answer', input.is_active_no_answer ? '1' : '0');
  if (input.logo) form.set('logo', input.logo);
  return form;
}

export const settingsApi = {
  company: () => api.get<CompanySettings>('/api/v1/settings/company'),
  saveCompany: (input: CompanyInput) => api.post<CompanySettings>('/api/v1/settings/company', companyForm(input)),
  deleteLogo: () => api.delete<CompanySettings>('/api/v1/settings/company/logo'),

  billing: () => api.get<BillingSettings>('/api/v1/settings/billing'),
  /** Opens a checkout for a plan; the caller then loads `/api/v1/checkout/{code}` for the embedded URL. */
  checkout: (plan: string, period: BillingPeriod) => api.post<{ code: string }>('/api/v1/subscription/checkout', { plan, period }),

  options: () => api.get<OptionsSettings>('/api/v1/settings/options'),
  saveCoins: (input: OptionsSettings['coins']) => api.put<OptionsSettings>('/api/v1/settings/options/coins', input),
  saveDelivery: (input: OptionsSettings['delivery']) => api.put<OptionsSettings>('/api/v1/settings/options/delivery', input),
  saveDeliveringStatus: (enabled: boolean) => api.put<OptionsSettings>('/api/v1/settings/options/delivering-status', { enabled }),

  whatsapp: () => api.get<WhatsappSettings>('/api/v1/settings/whatsapp'),
  topUpWhatsapp: (amount: number, file: File) => {
    const form = new FormData();
    form.set('amount', String(amount));
    form.set('file', file);
    return api.post<WhatsappSettings>('/api/v1/settings/whatsapp/payments', form);
  },
};
