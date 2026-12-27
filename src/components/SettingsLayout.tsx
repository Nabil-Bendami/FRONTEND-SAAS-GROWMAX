import { Suspense, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, LogOut, Settings, UserRound, Wallet } from 'lucide-react';
import { setLanguage } from '../i18n';
import { useAppStore } from '../lib/store';
import { settingsApi } from '../lib/settingsApi';
import { useSignOut } from '../lib/useSignOut';
import { APP_RETURN_KEY, SETTINGS_SECTIONS } from '../lib/settingsRoutes';
import '../styles/settings.css';

/**
 * Full-page layout of the Settings space.
 *
 * Mounted by its own top-level route (`/app/settings`), so it never renders
 * inside AppShell: no dashboard sidebar, no store switcher, no duplicated
 * header. It keeps the session, company context, translations and RTL of the
 * rest of the application and offers a single way back to the app.
 */
export function SettingsLayout() {
  const { t, i18n } = useTranslation();
  const signOut = useSignOut();
  const location = useLocation();
  const { authenticated, role } = useAppStore();
  const [menu, setMenu] = useState(false);
  const canEdit = role === 'owner' || role === 'admin';
  const billing = useQuery({ queryKey: ['settings', 'billing'], queryFn: settingsApi.billing, enabled: authenticated, staleTime: 60_000 });
  const company = useQuery({ queryKey: ['settings', 'company'], queryFn: settingsApi.company, enabled: authenticated, staleTime: 60_000 });
  const section = SETTINGS_SECTIONS.find((item) => location.pathname.startsWith(item.to));
  const title = section
    ? t(`seller.settings.nav.${section.key}`, { defaultValue: section.fr })
    : location.pathname.endsWith('/profile')
      ? t('seller.ui.profile', { defaultValue: 'Mon profil' })
      : t('seller.settings.title', { defaultValue: 'Paramètres' });
  let returnTo = '/app/workspaces';
  try {
    const stored = window.sessionStorage.getItem(APP_RETURN_KEY);
    if (stored && stored.startsWith('/app/') && !stored.startsWith('/app/settings')) returnTo = stored;
  } catch { /* session storage unavailable */ }

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  useEffect(() => { document.title = `${title} · GrowMax`; }, [title]);

  return (
    <div className="settings-shell" data-testid="settings-layout" data-i18n-skip>
      <header className="settings-topbar">
        <Link className="settings-back" to={returnTo} aria-label={t('seller.settings.backToApp', { defaultValue: 'Retour à l’application' })}>
          <ArrowLeft size={18} />
          <span>{t('seller.settings.backToApp', { defaultValue: 'Retour à l’application' })}</span>
        </Link>
        <div className="settings-brand" aria-hidden="true">
          <span className="brand-mark">G</span>
          <span className="settings-brand-text">
            <strong>GROWMAX</strong>
            <small>{t('seller.settings.space', { defaultValue: 'Espace paramètres' })}</small>
          </span>
        </div>
        <div className="settings-topbar-actions">
          {billing.data?.current?.title && (
            <Link className="st-header-plan" to="/app/settings/billing">
              <Wallet size={16} />
              {t('seller.settings.youAreOn', { defaultValue: 'Vous êtes dans le pack' })} <strong>{billing.data.current.title}</strong>
            </Link>
          )}
          <select
            className="select settings-language"
            aria-label={t('seller.shell.language', { defaultValue: 'Langue' })}
            value={i18n.language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="fr">FR</option>
            <option value="en">EN</option>
            <option value="ar">AR</option>
          </select>
          <div className="settings-account">
            <button
              type="button"
              className="settings-avatar"
              aria-label={t('seller.shell.myAccount', { defaultValue: 'Mon compte' })}
              aria-expanded={menu}
              aria-controls="settings-account-menu"
              onClick={() => setMenu((open) => !open)}
            >
              {company.data?.company.logo
                ? <img src={company.data.company.logo} alt="" />
                : (company.data?.company.name || 'G').slice(0, 1).toUpperCase()}
            </button>
            {menu && (
              <div id="settings-account-menu" className="settings-account-menu">
                <Link to="/app/settings/profile" onClick={() => setMenu(false)}>
                  <UserRound size={16} /> {t('seller.ui.profile', { defaultValue: 'Mon profil' })}
                </Link>
                <button type="button" disabled={signOut.pending} onClick={() => void signOut.signOut()}>
                  <LogOut size={16} /> {t('seller.shell.logout', { defaultValue: 'Se déconnecter' })}
                </button>
                {signOut.error && <p role="alert">{signOut.error}</p>}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="settings-body">
        <aside className="settings-nav" aria-label={t('seller.settings.tabs', { defaultValue: 'Sections des paramètres' })}>
          <div className="settings-nav-head">
            <span className="st-header-icon"><Settings size={22} /></span>
            <div>
              <strong>{company.data?.company.name || t('seller.settings.title', { defaultValue: 'Paramètres' })}</strong>
              <small>{canEdit ? t('seller.settings.adminAccess', { defaultValue: 'Accès administrateur' }) : t('seller.settings.readOnlyShort', { defaultValue: 'Lecture seule' })}</small>
            </div>
          </div>
          <nav>
            {SETTINGS_SECTIONS.map(({ key, to, icon: Icon, fr, hint }) => (
              <NavLink key={key} to={to} className={({ isActive }) => `settings-nav-link ${isActive ? 'active' : ''}`}>
                <Icon size={19} />
                <span>
                  <strong>{t(`seller.settings.nav.${key}`, { defaultValue: fr })}</strong>
                  <small>{t(`seller.settings.navHint.${key}`, { defaultValue: hint })}</small>
                </span>
              </NavLink>
            ))}
            <NavLink to="/app/settings/profile" className={({ isActive }) => `settings-nav-link secondary ${isActive ? 'active' : ''}`}>
              <UserRound size={19} />
              <span><strong>{t('seller.ui.profile', { defaultValue: 'Mon profil' })}</strong><small>{t('seller.settings.navHint.profile', { defaultValue: 'Compte utilisateur' })}</small></span>
            </NavLink>
          </nav>
          <Link className="button secondary settings-nav-back" to={returnTo}>
            <ArrowLeft size={16} /> {t('seller.settings.backToApp', { defaultValue: 'Retour à l’application' })}
          </Link>
        </aside>

        <main className="settings-main" id="settings-content">
          <header className="st-header">
            <div className="st-header-title">
              <span className="st-header-icon"><Settings size={26} /></span>
              <div>
                <h1>{title}</h1>
                <p>{t('seller.settings.intro', { defaultValue: 'Identité de l’entreprise, abonnement, options de traitement et solde WhatsApp.' })}</p>
              </div>
            </div>
          </header>
          <div className="st-page">
            {/* Local fallback: the settings frame stays mounted while a section chunk loads. */}
            <Suspense fallback={<div className="st-loading" role="status">{t('common.loading')}</div>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
