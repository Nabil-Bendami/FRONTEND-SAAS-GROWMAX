import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { subscriptionApi } from '../lib/subscriptionApi';
import { settingsApi } from '../lib/settingsApi';
import { useSignOut } from '../lib/useSignOut';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Phone,
  Store,
  ShoppingCart,
  ChartNoAxesCombined,
  Users,
  MessagesSquare,
  Headset,
  BookOpen,
  Settings,
  Headphones,
  LifeBuoy,
  FileText,
  Truck,
  PlugZap,
  Blocks,
  LayoutGrid,
  Check,
  ChevronLeft,
  Menu,
  Bell,
  X,
} from 'lucide-react';
import { useStores, useWorkspace } from '../lib/workspace';
import { setLanguage } from '../i18n';
import { useAppStore } from '../lib/store';
import { can, type Capability } from '../lib/permissions';
import { workspaceApi } from '../lib/workspaceApi';
import { ExtensionLauncher } from './ExtensionLauncher';

const nav = [
  ['dashboard', '/app/dashboard', Home, 'dashboard'],
  ['confirmation', '/app/confirmation', Phone, 'confirmation'],
  ['stores', '/app/stores', Store, 'stores'],
  ['orders', '/app/orders', ShoppingCart, 'orders'],
  ['users', '/app/members', Headset, 'users'],
  ['settings', '/app/settings/company', Settings, 'settings'],
  ['support', '/app/support', Headphones, 'dashboard'],
] as const;

export function AppShell() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { store, storeId, base } = useWorkspace();
  const stores = useStores();
  const isHome = location.pathname.startsWith('/app/workspaces');
  const isGeneral = location.pathname.startsWith('/app/general');
  const isAllOrders = /^\/app\/orders(\/|$)/.test(location.pathname);
  const isCommunity = location.pathname.startsWith('/app/community');
  const isConfirmation = location.pathname.startsWith('/app/confirmation');
  const isMembers = location.pathname.startsWith('/app/members');
  const isSupport = location.pathname.startsWith('/app/support');
  const { role, sidebarCollapsed, toggleSidebar, authenticated, setBackendStores } = useAppStore();
  const signOut = useSignOut();
  const [notice, setNotice] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);
  const [storeMenu, setStoreMenu] = useState(false);
  const subscription = useQuery({ queryKey: ['subscription'], queryFn: subscriptionApi.get, enabled: authenticated });
  // Company identity (name/logo) shared with the settings page through the
  // same query key, so a save there updates the header immediately.
  const company = useQuery({ queryKey: ['settings', 'company'], queryFn: settingsApi.company, enabled: authenticated && can(role, 'settings'), staleTime: 60_000 });
  const companyName = company.data?.company.name;
  const companyLogo = company.data?.company.logo ?? null;
  const navigation = storeId
    ? ([
        ['statistics', `${base}/statistics`, Home, 'dashboard'],
        ...nav
          .filter(([key]) => key === 'orders')
          .map(([key, path, icon, cap]) => [key, path.replace('/app', base), icon, cap] as const),
        ['deliveryCompanies', `${base}/delivery-companies`, Truck, 'settings'],
        ['applications', `${base}/applications`, PlugZap, 'settings'],
        ['extensions', `${base}/extensions`, Blocks, 'settings'],
        ['storeSettings', `${base}/settings/company`, Settings, 'settings'],
      ] as const)
    : isAllOrders
      ? ([['allOrders', '/app/orders', ShoppingCart, 'orders']] as const)
    : isGeneral
      ? ([
          ['statistics', '/app/general/statistics', Home, 'dashboard'],
          ['analysis', '/app/general/analysis', ChartNoAxesCombined, 'dashboard'],
          ['accounting', '/app/general/accounting', BookOpen, 'finance'],
        ] as const)
      : isCommunity
        ? ([
            ['chats', '/app/community/chats', MessagesSquare, 'dashboard'],
            ['community', '/app/community/feed', Users, 'dashboard'],
            ['training', '/app/community/formations', BookOpen, 'dashboard'],
          ] as const)
      : isConfirmation
        ? ([['confirmation', '/app/confirmation', Phone, 'confirmation']] as const)
      : isMembers
        ? ([
            ['users', '/app/members', Users, 'users'],
            ['operatorPerformance', '/app/members/statistics', ChartNoAxesCombined, 'users'],
          ] as const)
        : isSupport
          ? ([
              ['support', '/app/support', LifeBuoy, 'dashboard'],
              ['supportRequest', '/app/support/request', FileText, 'dashboard'],
            ] as const)
          : nav;
  const visible = navigation.filter(([key, , , capability]) =>
    (key !== 'settings' || isHome) && can(role, capability as Capability));
  const label = (key: string) =>
    ({
      statistics: t('seller.shell.statistics', { defaultValue: 'Statistiques' }),
      analysis: t('seller.shell.analysis', { defaultValue: 'Analyse' }),
      accounting: t('seller.shell.accounting', { defaultValue: 'Plan comptable' }),
      allOrders: t('seller.ui.allOrders', { defaultValue: 'Toutes les commandes' }),
      users: t('seller.ui.membersTitle', { defaultValue: 'Membres & Opérateurs' }),
      operatorPerformance: t('seller.operatorPerformance.title', { defaultValue: 'Performance & historique' }),
      support: t('seller.ui.help', { defaultValue: 'Centre d’aide' }),
      supportRequest: t('seller.shell.supportRequest', { defaultValue: 'Préparer une demande' }),
      deliveryCompanies: t('seller.ui.deliveryCompanies', { defaultValue: 'Sociétés de livraison' }),
      storeSettings: t('seller.shell.storeSettings', { defaultValue: 'Paramètres de la boutique' }),
      applications: t('nav.integrations'),
      extensions: t('nav.plugins'),
    })[key] || t(`nav.${key}`);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenu(false);
        setProfileMenu(false);
        setStoreMenu(false);
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  useEffect(() => {
    if (!authenticated) {
      setBackendStores(null);
      return;
    }
    let active = true;
    void workspaceApi.projects()
      .then((response) => { if (active) setBackendStores(response.data); })
      .catch(() => { if (active) setBackendStores([]); });
    return () => { active = false; };
  }, [authenticated, setBackendStores]);
  return (
    <div className={`app ${isHome ? 'workspace-landing-shell' : ''}`}>
      <div className={`shell ${sidebarCollapsed ? 'collapsed' : ''}`}>
        {mobileMenu && (
          <button
            className="nav-backdrop"
            aria-label={t('seller.shell.closeMenu', { defaultValue: 'Fermer le menu' })}
            onClick={() => setMobileMenu(false)}
          />
        )}
        <aside id="main-navigation" className={`sidebar ${mobileMenu ? 'mobile-open' : ''}`}>
          <div
            className="brand-switcher"
            onMouseEnter={() => setStoreMenu(true)}
            onMouseLeave={() => setStoreMenu(false)}
          >
            <Link
              className="brand workspace-brand"
              to="/app/workspaces"
              aria-label={t('seller.ui.storesTitle', { defaultValue: 'Espaces & Boutiques' })}
              aria-expanded={storeMenu}
              aria-haspopup="menu"
              onClick={() => {
                setMobileMenu(false);
                setStoreMenu(false);
              }}
              onFocus={() => setStoreMenu(true)}
            >
              <span className="brand-mark">G</span>
              <span className="brand-lockup">
                <span className="brand-name">GROWMAX</span>
                <span className="brand-tagline">TAKE YOUR BUSINESS TO THE NEXT LEVEL</span>
              </span>
            </Link>
            {storeMenu && (
              <div className="brand-menu" role="menu" aria-label={t('seller.shell.switchStore', { defaultValue: 'Changer de boutique' })}>
                <div className="brand-menu-head">
                  <span className="eyebrow">{t('seller.shell.switchStore', { defaultValue: 'CHANGER DE BOUTIQUE' })}</span>
                  <strong>{store?.name || t('common.allStores')}</strong>
                </div>
                <div className="brand-menu-list">
                  <button
                    type="button"
                    role="menuitem"
                    className={`brand-menu-item ${storeId ? '' : 'current'}`}
                    onClick={() => {
                      setStoreMenu(false);
                      setMobileMenu(false);
                      navigate('/app/workspaces');
                    }}
                  >
                    <span className="brand-menu-mark">
                      <LayoutGrid size={16} />
                    </span>
                    <span className="brand-menu-text">
                      <strong>{t('common.allStores')}</strong>
                      <small>{t('seller.shell.consolidated', { defaultValue: 'Vue consolidée' })}</small>
                    </span>
                  </button>
                  {stores.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className={`brand-menu-item ${item.id === storeId ? 'current' : ''}`}
                      onClick={() => {
                        setStoreMenu(false);
                        setMobileMenu(false);
                        navigate(`/app/store/${item.id}`);
                      }}
                    >
                      <span className="brand-menu-mark">
                        {item.logo ? (
                          <img src={item.logo} alt="" />
                        ) : (
                          item.name.slice(0, 1).toUpperCase()
                        )}
                      </span>
                      <span className="brand-menu-text">
                        <strong>{item.name}</strong>
                        <small>{item.active ? t('seller.ui.active', { defaultValue: 'Actif' }) : t('seller.ui.inactive', { defaultValue: 'Inactif' })}</small>
                      </span>
                      {item.id === storeId && <Check size={16} />}
                    </button>
                  ))}
                </div>
                <Link
                  className="brand-menu-foot"
                  to="/app/workspaces"
                  onClick={() => {
                    setStoreMenu(false);
                    setMobileMenu(false);
                  }}
                >
                  {t('seller.shell.manageStores', { defaultValue: 'Gérer les espaces & boutiques' })}
                </Link>
              </div>
            )}
          </div>
          <nav className="nav" aria-label={t('seller.shell.mainNavigation', { defaultValue: 'Navigation principale' })}>
            {visible.map(([key, path, Icon]) => (
              <NavLink
                key={key}
                to={path}
                aria-label={label(key)}
                end={path === base || path === '/app/support' || path === '/app/members'}
                // Extension workspaces (stock, sources) belong to the Extensions entry.
                className={({ isActive }) => isActive || (key === 'extensions' && /\/app\/store\/[^/]+\/(stock|sources|channels)(\/|$)/.test(location.pathname)) ? 'active' : ''}
                onClick={() => setMobileMenu(false)}
              >
                <Icon size={19} />
                <span className="nav-label">{label(key)}</span>
                <span className="nav-tip" role="tooltip">
                  {label(key)}
                </span>
              </NavLink>
            ))}
          </nav>
          <div className="plan-card">
            <small className="plan-copy">{t('seller.shell.currentPlan', { defaultValue: 'Plan actuel' })}</small>
            <strong className="plan-copy">{subscription.data?.current?.title || '—'}</strong>
            {can(role, 'settings') && <Link className="button secondary" to="/app/subscription">{t('common.upgrade')}</Link>}
          </div>
        </aside>
        <main className="main">
          <header className="topbar">
            <button
              className="icon-btn collapse-control"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? t('seller.shell.expandMenu', { defaultValue: 'Développer le menu' }) : t('seller.shell.collapseMenu', { defaultValue: 'Réduire le menu' })}
              aria-expanded={!sidebarCollapsed}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              className="icon-btn mobile-only"
              aria-label={t('seller.shell.menu', { defaultValue: 'Menu' })}
              aria-expanded={mobileMenu}
              aria-controls="main-navigation"
              onClick={() => setMobileMenu(!mobileMenu)}
            >
              {mobileMenu ? <X size={20} /> : <Menu size={20} />}
            </button>
            <NavLink
              to="/app/workspaces"
              className="brand workspace-brand header-brand"
              aria-label={t('seller.ui.storesTitle', { defaultValue: 'Espaces & Boutiques' })}
              onClick={() => setMobileMenu(false)}
            >
              <span className="brand-mark">G</span>
              <span className="brand-lockup">
                <span className="brand-name">GROWMAX</span>
                <span className="brand-tagline">TAKE YOUR BUSINESS TO THE NEXT LEVEL</span>
              </span>
            </NavLink>
            {!isHome && (
              <div className="topbar-workspace">
                <strong>
                  {store?.name ||
                    (isCommunity
                      ? 'Espace communauté'
                      : isMembers
                      ? 'Espace opérateurs'
                      : isAllOrders
                        ? t('seller.ui.allOrders', { defaultValue: 'Toutes les commandes' })
                      : isGeneral
                        ? 'Espace général'
                        : isSupport
                          ? 'Espace support'
                          : companyName || 'Growmax')}
                </strong>
                {storeId && <span className="badge">Espace boutique</span>}
              </div>
            )}
            <div className="spacer" />
            {isHome && (
              <Link className="button secondary landing-feedback" to="/app/support">
                Support
              </Link>
            )}
            {isHome && can(role, 'settings') && (
              <NavLink
                to="/app/settings/company"
                className={({ isActive }) => `icon-btn topbar-settings ${isActive || location.pathname.startsWith('/app/settings') ? 'active' : ''}`}
                aria-label={t('nav.settings', { defaultValue: 'Paramètres' })}
                title={t('nav.settings', { defaultValue: 'Paramètres' })}
                onClick={() => setMobileMenu(false)}
              >
                <Settings size={19} />
              </NavLink>
            )}
            <div className="topbar-context">
              <select
                className="select"
                aria-label={t('seller.shell.language', { defaultValue: 'Langue' })}
                value={i18n.language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option value="fr">FR</option>
                <option value="en">EN</option>
                <option value="ar">AR</option>
              </select>
            </div>
            <button
              className="icon-btn"
              aria-label={t('seller.shell.notifications', { defaultValue: 'Notifications' })}
              onClick={() => setNotice(!notice)}
            >
              <Bell size={19} />
            </button>
            <div className="workspace-profile-control">
              <button
                className="avatar workspace-profile"
                onClick={() => setProfileMenu(!profileMenu)}
                aria-label={t('seller.shell.myAccount', { defaultValue: 'Mon compte' })}
                aria-expanded={profileMenu}
                aria-controls="profile-actions"
              >
                <span>{companyLogo ? <img src={companyLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : (companyName || 'G').slice(0, 1).toUpperCase()}</span>
                <span className="landing-profile-label">{companyName || t('seller.shell.myAccount', { defaultValue: 'Mon compte' })}</span>
              </button>
              {profileMenu && (
                <div id="profile-actions" className="workspace-profile-menu">
                  <Link to="/app/settings/profile" onClick={() => setProfileMenu(false)}>
                    {t('seller.ui.profile', { defaultValue: 'Mon profil' })}
                  </Link>
                  <button
                    disabled={signOut.pending}
                    onClick={() => void signOut.signOut()}
                  >
                    {t('seller.shell.logout', { defaultValue: 'Se déconnecter' })}
                  </button>
                  {signOut.error && <p role="alert">{signOut.error}</p>}
                </div>
              )}
            </div>
          </header>
          <div className="content">
            <Outlet />
          </div>
          {storeId && store && !location.pathname.includes('/extensions') && <ExtensionLauncher key={`${storeId}:${authenticated}`} storeId={storeId} storeName={store.name} />}
        </main>
      </div>
      <nav className="mobile-nav">
        {visible.slice(0, 4).map(([key, path, Icon]) => (
          <NavLink key={key} to={path} end={path === base}>
            <Icon size={20} />
            <span>{label(key)}</span>
          </NavLink>
        ))}
        <button
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-expanded={mobileMenu}
          aria-controls="main-navigation"
        >
          <Menu size={20} />
          <span>Plus</span>
        </button>
      </nav>
      {notice && (
        <div className="toast" onClick={() => setNotice(false)}>
          {t('seller.shell.notificationsUnavailable', { defaultValue: 'Les notifications ne sont pas encore disponibles dans cette interface.' })}
        </div>
      )}
    </div>
  );
}
