import i18n from '../i18n';

const locale = () => i18n.language.startsWith('ar') ? 'ar-MA' : i18n.language.startsWith('en') ? 'en-MA' : 'fr-MA';
export const money = (value: number, currency = 'MAD', fractionDigits = 2) => new Intl.NumberFormat(locale(), { style: 'currency', currency, minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(value);
/** Locale-aware integer, used by counters and quantities. */
export const number = (value: number) => new Intl.NumberFormat(locale()).format(value);
export const date = (value: string) => new Intl.DateTimeFormat(locale(), { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
export const computeTotal = (items: { quantity: number; unitPrice: number }[]) => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
