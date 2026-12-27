import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { API_BASE, getToken } from './lib/apiClient';

const fr = {
  translation: {
    nav: {
      dashboard: 'Tableau de bord',
      confirmation: 'Confirmation',
      stores: 'Mes boutiques',
      orders: 'Commandes',
      community: 'Communauté',
      chats: 'Chats',
      users: 'Mes utilisateurs',
      training: 'Formations',
      settings: 'Mes Paramètres',
      support: 'Support',
    },
    common: {
      search: 'Rechercher',
      allStores: 'Toutes les boutiques',
      add: 'Ajouter',
      save: 'Enregistrer',
      cancel: 'Annuler',
      open: 'Ouvrir',
      edit: 'Modifier',
      actions: 'Actions',
      export: 'Exporter',
      filters: 'Filtres',
      loading: 'Chargement…',
      noResults: 'Aucun résultat',
      upgrade: 'Passer au plan Pro',
    },
    status: {
      new: 'Nouveau',
      no_answer: 'Sans réponse',
      busy: 'Occupé',
      call_later: 'Rappeler',
      confirmed: 'Confirmé',
      cancelled: 'Annulé',
      fake: 'Faux',
      pending: 'En attente',
      scheduled: 'Programmé',
      delivered: 'Livré',
      refused: 'Refusé',
      returned: 'Retourné',
    },
  },
};
// Small bootstrap catalogs keep navigation usable while Laravel is offline.
// The complete resource bundle is replaced from resources/lang at runtime.
const en = { translation: {
  nav: { dashboard: 'Dashboard', confirmation: 'Confirmation', tracking: 'Tracking', templates: 'WhatsApp templates', stores: 'Stores', orders: 'Orders', integrations: 'Applications', finance: 'Finance and returns', plugins: 'Extensions', community: 'Community', tickets: 'Tickets and chats', users: 'Users', training: 'Training', settings: 'Settings', support: 'Support' },
  common: { search: 'Search', allStores: 'All stores', add: 'Add', save: 'Save', cancel: 'Cancel', open: 'Open', edit: 'Edit', actions: 'Actions', export: 'Export', filters: 'Filters', loading: 'Loading…', noResults: 'No results', upgrade: 'Upgrade to Pro' },
  status: { new: 'New', no_answer: 'No answer', busy: 'Busy', call_later: 'Call later', confirmed: 'Confirmed', cancelled: 'Cancelled', fake: 'Fake', pending: 'Pending', scheduled: 'Scheduled', delivered: 'Delivered', refused: 'Refused', returned: 'Returned' },
} };
const ar = { translation: {
  nav: { dashboard: 'لوحة القيادة', confirmation: 'التأكيد', tracking: 'التتبع', templates: 'قوالب واتساب', stores: 'المتاجر', orders: 'الطلبات', integrations: 'التطبيقات', finance: 'المالية والمرتجعات', plugins: 'الإضافات', community: 'المجتمع', tickets: 'التذاكر والمحادثات', users: 'المستخدمون', training: 'التدريب', settings: 'الإعدادات', support: 'الدعم' },
  common: { search: 'بحث', allStores: 'كل المتاجر', add: 'إضافة', save: 'حفظ', cancel: 'إلغاء', open: 'فتح', edit: 'تعديل', actions: 'الإجراءات', export: 'تصدير', filters: 'الفلاتر', loading: 'جارٍ التحميل…', noResults: 'لا توجد نتائج', upgrade: 'الترقية إلى خطة Pro' },
  status: { new: 'جديد', no_answer: 'لا توجد إجابة', busy: 'مشغول', call_later: 'الاتصال لاحقاً', confirmed: 'مؤكد', cancelled: 'ملغى', fake: 'وهمي', pending: 'قيد الانتظار', scheduled: 'مبرمج', delivered: 'تم التسليم', refused: 'مرفوض', returned: 'مرتجع' },
} };
const storedLanguage = () => {
  try {
    return window.localStorage?.getItem('growmax-language');
  } catch {
    return null;
  }
};
void i18n
  .use(initReactI18next)
  .init({
    resources: { fr, en, ar },
    lng: storedLanguage() || 'fr',
    fallbackLng: 'fr',
    interpolation: { escapeValue: false },
  });
const supported = ['fr', 'en', 'ar'] as const;
type SupportedLanguage = typeof supported[number];
const normalize = (language: string): SupportedLanguage => supported.includes(language as SupportedLanguage) ? language as SupportedLanguage : 'fr';
const literals: Partial<Record<SupportedLanguage, Record<string, string>>> = {};
const normalizedLiterals: Partial<Record<SupportedLanguage, Record<string, string>>> = {};
const normalizeLiteral = (value: string) => value.toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

export const translateLiteral = (value: string, language = i18n.language): string => {
  const locale = normalize(language);
  return literals[locale]?.[value] || normalizedLiterals[locale]?.[normalizeLiteral(value)] || value;
};

export async function loadLanguage(language: string): Promise<void> {
  const locale = normalize(language);
  try {
    const response = await fetch(`${API_BASE}/api/v1/translations/${locale}`, { headers: { Accept: 'application/json', 'Accept-Language': locale } });
    if (!response.ok) return;
    const body = await response.json() as { messages?: Record<string, unknown>; literals?: Record<string, string>; normalized_literals?: Record<string, string> };
    if (body.messages) i18n.addResourceBundle(locale, 'translation', body.messages, true, true);
    if (body.literals) literals[locale] = body.literals;
    if (body.normalized_literals) normalizedLiterals[locale] = body.normalized_literals;
    if (i18n.language === locale) await i18n.changeLanguage(locale);
    window.dispatchEvent(new CustomEvent('growmax:translations-loaded', { detail: { locale } }));
  } catch { /* The bundled French fallback keeps the interface readable offline. */ }
}

export const setLanguage = (language: string, persistRemote = true) => {
  const locale = normalize(language);
  void i18n.changeLanguage(locale);
  void loadLanguage(locale);
  try {
    window.localStorage?.setItem('growmax-language', locale);
  } catch {
    /* storage is optional in SSR/tests */
  }
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  if (persistRemote && getToken()) {
    void fetch(`${API_BASE}/api/v1/locale`, {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}`, 'X-Authorization': `Bearer ${getToken()}`, 'Accept-Language': locale },
      body: JSON.stringify({ lang: locale }),
    });
  }
};
setLanguage(i18n.language, false);
export default i18n;
