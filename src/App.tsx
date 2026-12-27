import { lazy, Suspense, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { setUnauthorizedHandler } from './lib/apiClient';
import { AppShell } from './components/AppShell';
import { SettingsLayout } from './components/SettingsLayout';
import { APP_RETURN_KEY } from './lib/settingsRoutes';
import { can, type Capability } from './lib/permissions';
import { useAppStore } from './lib/store';

// Dynamic named exports keep feature bundles lazy while preserving their route props.
const lazyNamed = <T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  name: K,
) =>
  lazy(async () => ({
    default: (await loader())[name] as React.ComponentType<Record<string, unknown>>,
  }));

const Auth = {
  Login: lazyNamed(() => import('./features/auth/AuthPages'), 'LoginPage'),
  Register: lazyNamed(() => import('./features/auth/AuthPages'), 'RegisterPage'),
};
const Payment = lazyNamed(() => import('./features/auth/PaymentPage'), 'PaymentPage');
const Dashboard = lazyNamed(() => import('./features/dashboard/DashboardPage'), 'DashboardPage');
const Workspace = {
  Home: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'WorkspaceHomePage'),
  New: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'NewStorePage'),
  General: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'GeneralLayout'),
  Store: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'StoreWorkspace'),
  Statistics: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'StatisticsPage'),
  Analysis: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'AnalysisPage'),
  Accounting: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'AccountingPage'),
  Settings: lazyNamed(() => import('./features/workspace/WorkspacePages'), 'StoreSettingsPage'),
  Community: lazyNamed(() => import('./features/workspace/GeneralResourcesPage'), 'CommunityFeedPage'),
  Chats: lazyNamed(() => import('./features/workspace/GeneralResourcesPage'), 'CommunityChatsPage'),
  Formations: lazyNamed(() => import('./features/workspace/GeneralResourcesPage'), 'CommunityFormationsPage'),
};
const Orders = {
  List: lazyNamed(() => import('./features/orders/OrdersPages'), 'OrdersPage'),
  Form: lazyNamed(() => import('./features/orders/OrdersPages'), 'OrderFormPage'),
  Detail: lazyNamed(() => import('./features/orders/OrdersPages'), 'OrderDetailPage'),
  Import: lazyNamed(() => import('./features/orders/OrdersPages'), 'ImportOrdersPage'),
};
const Ops = {
  Stores: lazyNamed(() => import('./features/operations/OperationsPages'), 'StoresPage'),
  StoreForm: lazyNamed(() => import('./features/operations/OperationsPages'), 'StoreFormPage'),
  StoreDetail: lazyNamed(() => import('./features/operations/OperationsPages'), 'StoreDetailPage'),
  Confirmation: lazyNamed(
    () => import('./features/operations/OperationsPages'),
    'ConfirmationPage',
  ),
};
const Members = {
  List: lazyNamed(() => import('./features/members/MembersPages'), 'MembersPage'),
  Form: lazyNamed(() => import('./features/members/MembersPages'), 'MemberFormPage'),
  Performance: lazyNamed(() => import('./features/members/OperatorPerformancePage'), 'OperatorPerformancePage'),
  Legacy: lazyNamed(() => import('./features/members/MembersPages'), 'LegacyMembersRedirect'),
};
const Settings = {
  Subscription: lazyNamed(() => import('./features/settings/SubscriptionPage'), 'SubscriptionPage'),
  Company: lazyNamed(() => import('./features/settings/CompanyProfilePage'), 'CompanyProfilePage'),
  Billing: lazyNamed(() => import('./features/settings/BillingPage'), 'BillingPage'),
  Options: lazyNamed(() => import('./features/settings/OptionsPage'), 'OptionsPage'),
  Whatsapp: lazyNamed(() => import('./features/settings/WhatsappPage'), 'WhatsappPage'),
  Profile: lazyNamed(() => import('./features/settings/SettingsPages'), 'ProfilePage'),
};
const Common = {
  Forbidden: lazyNamed(() => import('./features/common/CommonPages'), 'ForbiddenPage'),
  Upgrade: lazyNamed(() => import('./features/common/CommonPages'), 'UpgradePage'),
  Error: lazyNamed(() => import('./features/common/CommonPages'), 'ErrorPage'),
  NotFound: lazyNamed(() => import('./features/common/CommonPages'), 'NotFoundPage'),
};
const Support = {
  Home: lazyNamed(() => import('./features/support/SupportPages'), 'SupportPage'),
  Request: lazyNamed(() => import('./features/support/SupportPages'), 'SupportRequestPage'),
};

const StoreCatalog = {
  ExtensionDetail: lazyNamed(() => import('./features/workspace/ExtensionsWorkspace'), 'ExtensionDetailPage'),
  Sources: lazyNamed(() => import('./features/workspace/SourcesPage'), 'SourcesPage'),
  DeliveryCompany: lazyNamed(() => import('./features/workspace/DeliveryCompanyPage'), 'DeliveryCompanyPage'),
  DeliveryCompanies: lazyNamed(() => import('./features/workspace/StoreCatalogPages'), 'DeliveryCompaniesPage'),
  Applications: lazyNamed(() => import('./features/workspace/StoreCatalogPages'), 'ApplicationsPage'),
  Application: lazyNamed(() => import('./features/workspace/ApplicationPage'), 'ApplicationPage'),
  Channels: lazyNamed(() => import('./features/workspace/ChannelsPage'), 'ChannelsPage'),
  Channel: lazyNamed(() => import('./features/workspace/ChannelsPage'), 'ChannelPage'),
  Inbox: lazyNamed(() => import('./features/workspace/ChannelsPage'), 'InboxPage'),
  WhatsAppTemplates: lazyNamed(() => import('./features/workspace/ChannelsPage'), 'WhatsAppTemplatesPage'),
  Stock: lazyNamed(() => import('./features/workspace/StockWorkspace'), 'StockWorkspace'),
  StockProduct: lazyNamed(() => import('./features/workspace/StockWorkspace'), 'StockProductPage'),
  StockWizard: lazyNamed(() => import('./features/workspace/StockProductWizard'), 'StockProductWizard'),
  StockEdit: lazyNamed(() => import('./features/workspace/StockProductEdit'), 'StockProductEdit'),
  Extensions: lazyNamed(() => import('./features/workspace/StoreCatalogPages'), 'ExtensionsPage'),
};

/**
 * Session guard for the two authenticated layouts. The application shell and
 * the settings space are siblings in the route tree: neither renders inside
 * the other.
 */
function RequireAuth({ layout }: { layout: React.ReactElement }) {
  const authenticated = useAppStore((s) => s.authenticated);
  const location = useLocation();
  useEffect(() => {
    // Remembered so the settings space can bring the user back where they were.
    if (authenticated && location.pathname.startsWith('/app/') && !location.pathname.startsWith('/app/settings')) {
      try { window.sessionStorage.setItem(APP_RETURN_KEY, location.pathname + location.search); } catch { /* optional */ }
    }
  }, [authenticated, location.pathname, location.search]);
  return layout;
}

function Guard({ capability, children }: { capability: Capability; children: React.ReactNode }) {
  const role = useAppStore((s) => s.role);
  return can(role, capability) ? children : <Navigate to="/forbidden" replace />;
}
const G = ({ cap, children }: { cap: Capability; children: React.ReactNode }) => (
  <Guard capability={cap}>{children}</Guard>
);

export default function App() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const logout = useAppStore((state) => state.logout);

  // One place decides what a rejected token means: drop the session and send
  // the user to the login screen, wherever the 401 came from.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
      void client.cancelQueries();
      client.clear();
      navigate('/login', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [client, logout, navigate]);

  return (
    <Suspense
      fallback={
        <div className="auth-panel" style={{ minHeight: '100vh' }}>
          <div className="card">Chargement de GrowMax…</div>
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<Navigate to="/app/workspaces" replace />} />
        <Route path="/payment/:code" element={<Payment />} />
        <Route path="/login" element={<Auth.Login />} />
        <Route path="/register/:planId" element={<Auth.Register />} />
        <Route path="/app" element={<RequireAuth layout={<AppShell />} />}>
          <Route index element={<Navigate to="workspaces" replace />} />
          <Route path="workspaces" element={<Workspace.Home />} />
          <Route
            path="workspaces/new"
            element={
              <G cap="stores">
                <Workspace.New />
              </G>
            }
          />
          <Route path="general" element={<Workspace.General />}>
            <Route index element={<Navigate to="statistics" replace />} />
            <Route
              path="statistics"
              element={
                <G cap="dashboard">
                  <Workspace.Statistics />
                </G>
              }
            />
            <Route
              path="analysis"
              element={
                <G cap="dashboard">
                  <Workspace.Analysis />
                </G>
              }
            />
            <Route
              path="orders"
              element={
                <G cap="orders">
                  <Navigate to="/app/orders" replace />
                </G>
              }
            />
            <Route
              path="orders/confirmed"
              element={
                <G cap="orders">
                  <Navigate to="/app/orders/confirmed" replace />
                </G>
              }
            />
            <Route
              path="orders/delivered"
              element={
                <G cap="orders">
                  <Navigate to="/app/orders/delivered" replace />
                </G>
              }
            />
            <Route
              path="orders/returned"
              element={
                <G cap="orders">
                  <Navigate to="/app/orders/returned" replace />
                </G>
              }
            />
            <Route
              path="accounting"
              element={
                <G cap="finance">
                  <Workspace.Accounting />
                </G>
              }
            />
            <Route
              path="resources"
              element={
                <G cap="dashboard">
                  <Navigate to="/app/community/feed" replace />
                </G>
              }
            />
          </Route>
          <Route path="store/:activeStoreId" element={<Workspace.Store />}>
            <Route index element={<Navigate to="statistics" replace />} />
            <Route
              path="statistics"
              element={
                <G cap="dashboard">
                  <Workspace.Statistics />
                </G>
              }
            />
            <Route
              path="orders"
              element={
                <G cap="orders">
                  <Orders.List />
                </G>
              }
            />
            <Route
              path="orders/confirmed"
              element={
                <G cap="orders">
                  <Orders.List view="confirmed" />
                </G>
              }
            />
            <Route
              path="orders/delivered"
              element={
                <G cap="orders">
                  <Orders.List view="delivered" />
                </G>
              }
            />
            <Route
              path="orders/returned"
              element={
                <G cap="orders">
                  <Orders.List view="returned" />
                </G>
              }
            />
            <Route
              path="orders/new"
              element={
                <G cap="orders">
                  <Orders.Form />
                </G>
              }
            />
            <Route
              path="orders/import"
              element={
                <G cap="orders">
                  <Orders.Import />
                </G>
              }
            />
            <Route
              path="orders/:orderId"
              element={
                <G cap="orders">
                  <Orders.Detail />
                </G>
              }
            />
            <Route
              path="orders/:orderId/edit"
              element={
                <G cap="orders">
                  <Orders.Form />
                </G>
              }
            />
            {/* Store products live in the stock extension, which is where they are created. */}
            <Route path="products" element={<Navigate to="../extensions/stock_intern" replace />} />
            <Route path="delivery-companies" element={<G cap="settings"><StoreCatalog.DeliveryCompanies /></G>} />
            <Route path="delivery-companies/:companyId" element={<G cap="settings"><StoreCatalog.DeliveryCompany /></G>} />
            <Route path="applications" element={<G cap="settings"><StoreCatalog.Applications /></G>} />
            <Route path="applications/:applicationKey" element={<G cap="settings"><StoreCatalog.Application /></G>} />
            <Route path="stock" element={<G cap="dashboard"><StoreCatalog.Stock /></G>} />
            <Route path="stock/new" element={<G cap="settings"><StoreCatalog.StockWizard /></G>} />
            <Route path="stock/:productId" element={<G cap="dashboard"><StoreCatalog.StockProduct /></G>} />
            <Route path="stock/:productId/edit" element={<G cap="settings"><StoreCatalog.StockEdit /></G>} />
            <Route path="sources" element={<G cap="settings"><StoreCatalog.Sources /></G>} />
            <Route path="channels" element={<G cap="settings"><StoreCatalog.Channels /></G>} />
            <Route path="channels/inbox" element={<G cap="settings"><StoreCatalog.Inbox /></G>} />
            <Route path="channels/templates" element={<G cap="settings"><StoreCatalog.WhatsAppTemplates /></G>} />
            <Route path="channels/:channel" element={<G cap="settings"><StoreCatalog.Channel /></G>} />
            <Route path="extensions/:extensionKey" element={<G cap="settings"><StoreCatalog.ExtensionDetail /></G>} />
            <Route path="extensions" element={<G cap="settings"><StoreCatalog.Extensions /></G>} />
            <Route
              path="settings/company"
              element={
                <G cap="settings">
                  <Workspace.Settings />
                </G>
              }
            />
          </Route>

          <Route
            path="dashboard"
            element={
              <G cap="dashboard">
                <Dashboard />
              </G>
            }
          />
          <Route
            path="confirmation"
            element={
              <G cap="confirmation">
                <Ops.Confirmation />
              </G>
            }
          />

          <Route
            path="stores"
            element={
              <G cap="stores">
                <Ops.Stores />
              </G>
            }
          />
          <Route
            path="stores/new"
            element={
              <G cap="stores">
                <Ops.StoreForm />
              </G>
            }
          />
          <Route
            path="stores/:storeId"
            element={
              <G cap="stores">
                <Ops.StoreDetail />
              </G>
            }
          />
          <Route
            path="stores/:storeId/edit"
            element={
              <G cap="stores">
                <Ops.StoreForm />
              </G>
            }
          />

          <Route
            path="orders"
            element={
              <G cap="orders">
                <Orders.List />
              </G>
            }
          />
          <Route
            path="orders/confirmed"
            element={
              <G cap="orders">
                <Orders.List view="confirmed" />
              </G>
            }
          />
          <Route
            path="orders/delivered"
            element={
              <G cap="orders">
                <Orders.List view="delivered" />
              </G>
            }
          />
          <Route
            path="orders/returned"
            element={
              <G cap="orders">
                <Orders.List view="returned" />
              </G>
            }
          />
          <Route
            path="orders/import"
            element={
              <G cap="orders">
                <Orders.Import />
              </G>
            }
          />
          <Route
            path="orders/new"
            element={
              <G cap="orders">
                <Orders.Form />
              </G>
            }
          />
          <Route
            path="orders/:orderId"
            element={
              <G cap="orders">
                <Orders.Detail />
              </G>
            }
          />
          <Route
            path="orders/:orderId/edit"
            element={
              <G cap="orders">
                <Orders.Form />
              </G>
            }
          />

          <Route path="community">
            <Route index element={<Navigate to="feed" replace />} />
            <Route path="feed" element={<G cap="dashboard"><Workspace.Community /></G>} />
            <Route path="chats" element={<G cap="dashboard"><Workspace.Chats /></G>} />
            <Route path="formations" element={<G cap="dashboard"><Workspace.Formations /></G>} />
          </Route>
          <Route path="chats" element={<Navigate to="/app/community/chats" replace />} />

          <Route path="users/*" element={<Members.Legacy />} />
          <Route
            path="members"
            element={
              <G cap="users">
                <Members.List />
              </G>
            }
          />
          <Route
            path="members/new"
            element={
              <G cap="users">
                <Members.Form />
              </G>
            }
          />
          <Route
            path="members/:memberId/edit"
            element={
              <G cap="users">
                <Members.Form />
              </G>
            }
          />
          <Route
            path="members/statistics"
            element={
              <G cap="users">
                <Members.Performance />
              </G>
            }
          />

          <Route path="training" element={<Navigate to="/app/community/formations" replace />} />
          <Route path="training/:courseId" element={<Navigate to="/app/community/formations" replace />} />

          <Route path="subscription" element={<G cap="settings"><Settings.Subscription /></G>} />

          <Route path="support" element={<Support.Home />} />
          <Route path="support/request" element={<Support.Request />} />
        </Route>

        {/* Settings space: its own layout and route hierarchy, outside the application shell. */}
        <Route path="/app/settings" element={<RequireAuth layout={<SettingsLayout />} />}>
          <Route index element={<Navigate to="company" replace />} />
          <Route path="company" element={<G cap="settings"><Settings.Company /></G>} />
          <Route path="billing" element={<G cap="settings"><Settings.Billing /></G>} />
          <Route path="options" element={<G cap="settings"><Settings.Options /></G>} />
          <Route path="whatsapp" element={<G cap="settings"><Settings.Whatsapp /></G>} />
          <Route path="profile" element={<Settings.Profile />} />
          <Route path="*" element={<Navigate to="/app/settings/company" replace />} />
        </Route>

        <Route path="/forbidden" element={<Common.Forbidden />} />
        <Route path="/subscription-required" element={<Common.Upgrade />} />
        <Route path="/error" element={<Common.Error />} />
        <Route path="*" element={<Common.NotFound />} />
      </Routes>
    </Suspense>
  );
}
