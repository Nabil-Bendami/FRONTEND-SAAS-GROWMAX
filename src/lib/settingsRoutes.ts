import { Bot, Building2, CreditCard, LayoutGrid } from 'lucide-react';

/** Sections of the dedicated Settings space (components/SettingsLayout). */
export const SETTINGS_SECTIONS = [
  { key: 'company', to: '/app/settings/company', icon: Building2, fr: 'Profil de l’entreprise', hint: 'Identité, logo, coordonnées' },
  { key: 'billing', to: '/app/settings/billing', icon: CreditCard, fr: 'Paiement et abonnements', hint: 'Pack, factures, renouvellement' },
  { key: 'options', to: '/app/settings/options', icon: LayoutGrid, fr: 'Options', hint: 'Coins, livraison, statuts' },
  { key: 'whatsapp', to: '/app/settings/whatsapp', icon: Bot, fr: 'WhatsApp', hint: 'Solde et recharges' },
] as const;

/** Where "Back to application" leads: the last app page visited, else the workspaces home. */
export const APP_RETURN_KEY = 'growmax-settings-return';
