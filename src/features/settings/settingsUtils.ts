import { useTranslation } from 'react-i18next';
import { ApiError } from '../../lib/apiClient';
import type { BillingPeriod } from '../../lib/settingsApi';

/** Non-component helpers shared by the Settings pages. */
export type TabProps = { canEdit: boolean; notify: (message: string, tone?: 'success' | 'error') => void };

export const PERIODS: Array<{ key: BillingPeriod; fr: string; months: number }> = [
  { key: 'monthly', fr: 'Mensuel', months: 1 },
  { key: 'quarterly', fr: '3 mois', months: 3 },
  { key: 'semiannually', fr: '6 mois', months: 6 },
  { key: 'annually', fr: 'Annuel', months: 12 },
];

export const dateTime = (value: string | null | undefined, locale: string) =>
  value ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
export const dateOnly = (value: string | null | undefined, locale: string) =>
  value ? new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(value)) : '—';

/** WhatsApp balances are in US dollars; keep the plain "$" the sellers know rather than "$US". */
export const usd = (value: number, locale: string) => `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} $`;

export function useLocale() {
  const { i18n } = useTranslation();
  return i18n.language.startsWith('ar') ? 'ar-MA' : i18n.language.startsWith('en') ? 'en-GB' : 'fr-FR';
}

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0] ?? '']));
}
