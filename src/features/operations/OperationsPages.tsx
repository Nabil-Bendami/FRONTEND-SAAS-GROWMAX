import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Headphones,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Package,
  Phone,
  PhoneOff,
  Plus,
  RefreshCw,
  Search,
  Store,
  Timer,
  Users,
  UserRound,
  XCircle,
} from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, StatusBadge } from '../../components/ui';
import { useAppStore } from '../../lib/store';
import { useOwnerMembers } from '../../lib/members';
import { useProjects, useStores } from '../../lib/workspace';
import { useOrders } from '../../lib/useOrders';
import { useDashboard } from '../../lib/useDashboard';
import { monthRange, periodFromDates } from '../../lib/period';
import { changeOrderStatus, fetchOrderHistory, STATUS_TO_BACKEND } from '../../lib/sellerApi';
import { workspaceApi } from '../../lib/workspaceApi';
import { date, money } from '../../lib/format';
import type { OrderStatus, Store as StoreType } from '../../types/domain';

type StoreStatusFilter = 'all' | 'active' | 'inactive';

export function StoresPage() {
  // Real projects from GET /api/v1/workspace/projects.
  const { stores: items, loading, error, retry } = useProjects();
  const role = useAppStore((s) => s.role);
  const setBackendStores = useAppStore((s) => s.setBackendStores);
  const backendStores = useAppStore((s) => s.backendStores);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StoreStatusFilter>('all');
  const [toggling, setToggling] = useState('');
  const [toggleError, setToggleError] = useState('');
  const canManage = role === 'owner' || role === 'admin';
  // PUT /api/v1/workspace/projects/{id}/activation applies the pack quota and
  // "at least one operator" rules server-side; the list is updated from its answer.
  const toggleActive = async (store: StoreType) => {
    setToggling(store.id); setToggleError('');
    try {
      const { data } = await workspaceApi.setProjectActive(store.id, !store.active);
      setBackendStores((backendStores ?? []).map((item) => item.id === data.id ? { ...item, active: data.active } : item));
    } catch (caught) {
      setToggleError(caught instanceof Error ? caught.message : 'Changement impossible.');
    } finally {
      setToggling('');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((store) => {
      const matchesQuery = !q || store.name.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' ? true : statusFilter === 'active' ? store.active : !store.active;
      return matchesQuery && matchesStatus;
    });
  }, [items, query, statusFilter]);

  return (
    <div className="stores-page">
      <div className="stores-page-glow" aria-hidden="true" />
      <header className="glass-header">
        <div className="glass-header-top">
          <div>
            <div className="glass-breadcrumb">Catalogue &amp; boutiques / Boutiques</div>
            <h1 className="glass-title">Mes boutiques</h1>
            <p className="glass-description">
              Gérez vos boutiques, vos équipes et leurs activités.
            </p>
          </div>
          <Link to="/app/workspaces/new" className="button primary glass-cta">
            <Plus size={17} /> Ajouter une boutique
          </Link>
        </div>
        <div className="glass-header-meta">
          <Store size={15} />
          <span>
            {items.length} boutique{items.length > 1 ? 's' : ''}
          </span>
        </div>
      </header>

      <div className="glass-toolbar">
        <label className="glass-search">
          <Search size={17} />
          <input
            type="search"
            placeholder="Rechercher une boutique…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Rechercher une boutique"
          />
        </label>
        <div className="glass-filter-pills" role="group" aria-label="Filtrer par statut">
          {(
            [
              { value: 'all', label: 'Toutes' },
              { value: 'active', label: 'Actives' },
              { value: 'inactive', label: 'Inactives' },
            ] as { value: StoreStatusFilter; label: string }[]
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              className={option.value === statusFilter ? 'active' : ''}
              onClick={() => setStatusFilter(option.value)}
              aria-pressed={option.value === statusFilter}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel glass-empty">
          <div className="glass-empty-icon">
            <Store size={26} />
          </div>
          <h2>
            {items.length === 0 ? 'Créez votre première boutique' : 'Aucune boutique trouvée'}
          </h2>
          <p className="subtle">
            {items.length === 0
              ? 'Ajoutez votre première boutique pour commencer à gérer vos commandes et vos équipes.'
              : 'Essayez un autre nom ou réinitialisez les filtres.'}
          </p>
          {items.length === 0 ? (
            <Link to="/app/workspaces/new" className="button primary glass-cta">
              <Plus size={17} /> Ajouter une boutique
            </Link>
          ) : (
            <Button
              variant="secondary"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
              }}
            >
              Réinitialiser les filtres
            </Button>
          )}
        </div>
      ) : (
        <div className="store-grid glass-store-grid">
          {loading && <p className="subtle" role="status">Chargement des boutiques…</p>}
          {error && (
            <div className="card" role="alert">
              <p className="members-error">{error.message}</p>
              <button className="button secondary" type="button" onClick={retry}>Réessayer</button>
            </div>
          )}
          {toggleError && <p className="members-error" role="alert">{toggleError}</p>}
          {filtered.map((store) => (
            <StoreGlassCard
              key={store.id}
              store={store}
              toggling={toggling === store.id}
              onToggleActive={canManage ? () => void toggleActive(store) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StoreGlassCard({
  store,
  onToggleActive,
  toggling = false,
}: {
  store: StoreType;
  onToggleActive?: () => void;
  toggling?: boolean;
}) {
  const initials = store.name
    .split(' ')
    .map((n) => n[0])
    .join('');
  return (
    <article className="glass-store-card">
      <div
        className="glass-store-cover"
        style={{
          background: `linear-gradient(135deg, ${store.color} 0%, rgba(41, 42, 66, 0.85) 130%)`,
        }}
      >
        <StatusBadge value={store.active ? 'active' : 'disconnected'} />
        <Link className="glass-icon-btn" aria-label={`Paramètres de ${store.name}`} to={`/app/store/${store.id}/settings/company`}>
          <MoreHorizontal size={18} />
        </Link>
      </div>
      <div className="glass-store-logo" style={{ background: store.color }}>
        {store.logo ? <img src={store.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : initials}
      </div>
      <div className="glass-store-body">
        <h2 className="store-title">{store.name}</h2>
        <div className="subtle">{store.created_at ? `Créée le ${date(store.created_at)}` : 'Date de création inconnue'}</div>
        <div className="glass-store-stats">
          <div className="glass-store-stat">
            <Package size={15} />
            <div>
              <strong>{store.orders.toLocaleString('fr-MA')}</strong>
              <span className="subtle">commandes</span>
            </div>
          </div>
          <div className="glass-store-stat">
            <Users size={15} />
            <div>
              <strong>{store.members}</strong>
              <span className="subtle">membres</span>
            </div>
          </div>
        </div>
        <div className="glass-store-footer">
          <label className="glass-toggle">
            <input type="checkbox" checked={store.active} disabled={!onToggleActive || toggling} onChange={() => onToggleActive?.()} aria-label={`${store.active ? 'Mettre en pause' : 'Activer'} ${store.name}`} />
            <span className="glass-toggle-track">
              <span className="glass-toggle-thumb" />
            </span>
            <span className="subtle">Active</span>
          </label>
          <Link to={`/app/stores/${store.id}`} className="button primary">
            Ouvrir
          </Link>
        </div>
      </div>
    </article>
  );
}
/**
 * Store creation lives in the workspace wizard (POST /api/v1/workspace/projects)
 * and edition in the store settings page; this route only redirects so old
 * links keep working.
 */
export function StoreFormPage() {
  const { storeId } = useParams();
  return <Navigate to={storeId ? `/app/store/${storeId}/settings/company` : '/app/workspaces/new'} replace />;
}
export function StoreDetailPage() {
  const { storeId } = useParams();
  const stores = useStores();
  const store = stores.find((s) => s.id === storeId);
  const month = useMemo(() => monthRange(periodFromDates([])), []);
  const stats = useDashboard({ projectId: storeId, from: month.start, to: month.end }, Boolean(store));
  const carriers = useQuery({ queryKey: ['store-carriers', storeId], enabled: Boolean(store), queryFn: () => workspaceApi.catalog(storeId!, 'delivery-companies') });
  const applications = useQuery({ queryKey: ['store-applications', storeId], enabled: Boolean(store), queryFn: () => workspaceApi.catalog(storeId!, 'applications') });
  if (!store) {
    return (
      <EmptyState
        title="Boutique introuvable"
        text="Cette boutique n'existe pas ou ne fait pas partie de votre compte."
      />
    );
  }
  const payload = stats.data;
  const currency = payload?.revenue.currency || store.currency || 'MAD';
  const connectedCarriers = (carriers.data?.data ?? []).filter((item) => item.connected);
  const connectedApps = (applications.data?.data ?? []).filter((item) => item.connected || item.active);
  const tabs: Array<[string, string]> = [
    ['Commandes', `/app/store/${store.id}/orders`],
    ['Statistiques', `/app/store/${store.id}/statistics`],
    ['Sociétés de livraison', `/app/store/${store.id}/delivery-companies`],
    ['Applications', `/app/store/${store.id}/applications`],
    ['Extensions', `/app/store/${store.id}/extensions`],
    ['Paramètres', `/app/store/${store.id}/settings/company`],
  ];
  return (
    <div className="stores-page">
      <div className="stores-page-glow" aria-hidden="true" />
      <header className="glass-header">
        <div className="glass-header-top">
          <div>
            <div className="glass-breadcrumb">
              Catalogue &amp; boutiques / Boutiques / {store.name}
            </div>
            <h1 className="glass-title">{store.name}</h1>
            <p className="glass-description">
              {store.orders.toLocaleString('fr-MA')} commandes · {store.members} membre{store.members > 1 ? 's' : ''}
              {store.created_at ? ` · créée le ${date(store.created_at)}` : ''}
            </p>
          </div>
          <Link className="button primary glass-cta" to={`/app/store/${store.id}/settings/company`}>
            Modifier
          </Link>
        </div>
      </header>
      <div className="glass-tabs-wrap">
        <div className="tabs" role="tablist">
          {tabs.map(([label, to]) => <Link key={to} to={to} role="tab">{label}</Link>)}
        </div>
      </div>
      <div className="dashboard-grid">
        <div className="glass-panel">
          <h2 className="section-title">Ce mois-ci</h2>
          {stats.isPending && <p className="subtle" role="status">Chargement des indicateurs…</p>}
          {stats.error && <p className="members-error" role="alert">{stats.error.message}</p>}
          <div className="info-grid">
            <div className="glass-info-box">
              <span>Commandes ce mois</span>
              <strong>{payload ? payload.totals.orders.toLocaleString('fr-MA') : '—'}</strong>
            </div>
            <div className="glass-info-box">
              <span>CA livré</span>
              <strong>{payload ? money(payload.revenue.delivered, currency) : '—'}</strong>
            </div>
            <div className="glass-info-box">
              <span>Taux de livraison</span>
              <strong>{payload?.rates.delivery === null || payload?.rates.delivery === undefined ? '—' : `${payload.rates.delivery}%`}</strong>
            </div>
          </div>
        </div>
        <div className="glass-panel">
          <h2 className="section-title">Connexions</h2>
          {(carriers.isPending || applications.isPending) && <p className="subtle" role="status">Chargement…</p>}
          {(carriers.error || applications.error) && <p className="members-error" role="alert">{(carriers.error ?? applications.error)?.message}</p>}
          {connectedCarriers.map((item) => <p className="row" key={`c-${item.id}`}><Check color="var(--success)" /> {item.name} connecté</p>)}
          {connectedApps.map((item) => <p className="row" key={`a-${item.key ?? item.id}`}><Check color="var(--success)" /> {item.name} connecté</p>)}
          {carriers.data && applications.data && connectedCarriers.length + connectedApps.length === 0 && (
            <p className="subtle">Aucune société de livraison ni application connectée. <Link to={`/app/store/${store.id}/delivery-companies`}>Connecter un transporteur</Link></p>
          )}
        </div>
      </div>
    </div>
  );
}

const queueStatuses = [
  { value: 'no_answer', label: 'Sans réponse', icon: PhoneOff, tone: 'warning' },
  { value: 'busy', label: 'Occupé', icon: Headphones, tone: 'info' },
  { value: 'call_later', label: 'Rappeler', icon: Clock3, tone: 'warning' },
  { value: 'confirmed', label: 'Confirmé', icon: CheckCircle2, tone: 'success' },
  { value: 'cancelled', label: 'Annulé', icon: XCircle, tone: 'danger' },
  { value: 'fake', label: 'Faux', icon: AlertTriangle, tone: 'danger' },
] satisfies { value: OrderStatus; label: string; icon: typeof Phone; tone: string }[];

function ConfirmationEmptyState({ loading, error, onRetry }: { loading: boolean; error: string; onRetry: () => void }) {
  return (
    <section className="confirmation-empty" aria-labelledby="confirmation-empty-title">
      <div className="closed-folder" aria-hidden="true">
        <span />
      </div>
      <div>
        <div className="desk-breadcrumb">Opérations / Confirmation</div>
        <h1 id="confirmation-empty-title">{loading ? 'Chargement des commandes…' : error ? 'Commandes indisponibles' : 'Aucune commande à traiter'}</h1>
        <p>{error || 'Dès qu’une commande sera à confirmer, son dossier apparaîtra sur ce poste.'}</p>
        <Button variant="secondary" onClick={onRetry} disabled={loading}>
          <RefreshCw size={17} /> Actualiser
        </Button>
      </div>
    </section>
  );
}

const copyPhone = (phone: string) => {
  void navigator.clipboard?.writeText(phone);
};
const phoneDigits = (phone: string) => phone.replace(/[^\d]/g, '');

const formatOrderPosition = (index: number, length: number) =>
  `Commande ${Math.min(index + 1, length)} sur ${length}`;
export function ConfirmationPage() {
  const members = useOwnerMembers();
  const stores = useStores();
  const { orders, loading, error, page, lastPage, setPage, refresh } = useOrders();
  const role = useAppStore((s) => s.role);
  const client = useQueryClient();
  const [index, setIndex] = useState(0);
  const [note, setNote] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; tone: 'success' | 'error' }>({ message: '', tone: 'success' });
  // The desk works through the current page of open orders; closed ones
  // (confirmed / cancelled / fraud) are left out because there is nothing to decide.
  const queue = useMemo(
    () => orders.filter((o) => !['confirmed', 'cancelled', 'fake'].includes(o.status)),
    [orders],
  );
  const order = queue[index % Math.max(queue.length, 1)];
  const history = useQuery({ queryKey: ['order-history', order?.id], queryFn: () => fetchOrderHistory(order!.id), enabled: Boolean(order) });
  const carriers = useQuery({ queryKey: ['order-delivery-companies', order?.storeId], queryFn: () => workspaceApi.catalog(order!.storeId, 'delivery-companies'), enabled: Boolean(order?.storeId) });
  const connected = (carriers.data?.data ?? []).filter((company) => company.connected);
  const change = useMutation({
    mutationFn: (status: OrderStatus) => changeOrderStatus(order!.id, STATUS_TO_BACKEND[status], {
      notes: note || undefined,
      companyId: status === 'confirmed' ? Number(companyId || (connected.length === 1 ? connected[0].id : 0)) || null : null,
    }),
    onSuccess: (result) => {
      setFeedback({ message: result.order.redispatched ? `${result.message} Commande redistribuée à un autre opérateur.` : result.message, tone: 'success' });
      setPendingStatus(null);
      setNote('');
      void client.invalidateQueries({ queryKey: ['order-history'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
      refresh();
    },
    onError: (caught) => setFeedback({ message: caught instanceof Error ? caught.message : 'Changement de statut impossible.', tone: 'error' }),
  });
  if (!order || role === 'driver') {
    return <ConfirmationEmptyState loading={loading} error={error?.message ?? ''} onRetry={refresh} />;
  }
  const decide = (status: OrderStatus) => {
    setFeedback({ message: '', tone: 'success' });
    if (status === 'confirmed') {
      if (carriers.isPending) return;
      if (connected.length === 0) { setFeedback({ message: 'Connectez une société de livraison à cette boutique avant de confirmer.', tone: 'error' }); return; }
      if (connected.length > 1 && !companyId) { setFeedback({ message: 'Choisissez la société de livraison qui prendra en charge la commande.', tone: 'error' }); return; }
    }
    if (['cancelled', 'fake'].includes(status)) { setPendingStatus(status); return; }
    change.mutate(status);
  };
  const store = stores.find((item) => item.id === order.storeId);
  const operator = members.find((member) => member.id === order.operatorId);
  const currentPosition = (index % queue.length) + 1;
  const goPrevious = () => setIndex((current) => (current - 1 + queue.length) % queue.length);
  const goNext = () => setIndex((current) => (current + 1) % queue.length);
  const busy = change.isPending;
  return (
    <div className="confirmation-desk">
      <header className="confirmation-deskplate">
        <div>
          <div className="desk-breadcrumb">Opérations / Confirmation</div>
          <h1>Poste de confirmation</h1>
        </div>
        <div className="operator-plate">
          <div className="avatar">{operator?.name.slice(0, 2).toUpperCase() || '—'}</div>
          <div>
            <strong>{operator?.name || 'Non affecté'}</strong>
            <span>Opérateur affecté</span>
          </div>
        </div>
        <div className="desk-readout">
          <Store size={16} />
          <span>{store?.name ?? '—'}</span>
        </div>
        <div className="desk-readout">
          <Package size={16} />
          <strong>{queue.length}</strong>
          <span>à traiter sur cette page</span>
        </div>
        <div className="desk-readout progress-readout">
          <span>{formatOrderPosition(currentPosition - 1, queue.length)}</span>
          <strong>{Math.round((currentPosition / queue.length) * 100)}%</strong>
        </div>
        <div className="desk-timer">
          <Timer size={17} />
          <span>Page {page} / {lastPage}</span>
        </div>
      </header>

      <ConfirmDialog
        open={pendingStatus !== null}
        title={pendingStatus === 'fake' ? 'Marquer comme commande frauduleuse ?' : 'Annuler cette commande ?'}
        text={<p>La décision est enregistrée dans l’historique de la commande #{order.number}.</p>}
        confirmLabel={busy ? 'Enregistrement…' : 'Confirmer la décision'}
        danger
        busy={busy}
        onConfirm={() => pendingStatus && change.mutate(pendingStatus)}
        onCancel={() => setPendingStatus(null)}
      />

      <div className="confirmation-workstation" key={order.id}>
        <aside className="confirmation-left">
          <section className="queue-tray" aria-label="File d'attente">
            <div className="tray-title">
              <span>FILE ACTIVE</span>
              <strong>{queue.length}</strong>
            </div>
            <div className="queue-preview">
              {queue.slice(index + 1, index + 4).map((next, offset) => (
                <div key={next.id}>
                  <span>{offset + 1}</span>
                  <div>
                    <strong>{next.customer}</strong>
                    <small>
                      #{next.number} · {next.city}
                    </small>
                  </div>
                </div>
              ))}
            </div>
            <div className="tray-controls">
              <button onClick={goPrevious} aria-label="Commande précédente">
                <ChevronLeft />
              </button>
              <span>
                {currentPosition} / {queue.length}
              </span>
              <button onClick={goNext} aria-label="Commande suivante">
                <ChevronRight />
              </button>
            </div>
            {lastPage > 1 && (
              <div className="tray-controls">
                <button type="button" disabled={loading || page <= 1} onClick={() => { setIndex(0); setPage(page - 1); }}>Page précédente</button>
                <button type="button" disabled={loading || page >= lastPage} onClick={() => { setIndex(0); setPage(page + 1); }}>Page suivante</button>
              </div>
            )}
          </section>
          <section className="customer-file">
            <div className="paper-clip" aria-hidden="true" />
            <div className="file-label">
              <UserRound size={16} /> FICHE CLIENT
            </div>
            <h2>{order.customer}</h2>
            <button className="selectable-phone" onClick={() => copyPhone(order.phone)}>
              <Phone size={17} />
              <span>{order.phone}</span>
              <Copy size={14} />
            </button>
            <dl>
              <div>
                <dt>
                  <MapPin size={14} /> Ville
                </dt>
                <dd>{order.city || '—'}</dd>
              </div>
              <div>
                <dt>Adresse complète</dt>
                <dd>{order.address || '—'}</dd>
              </div>
            </dl>
          </section>
        </aside>

        <main className="order-dossier">
          <div className={`status-paper-tab status-${order.status}`}>
            {order.status.replace('_', ' ')}
          </div>
          <div className="folder-clip" aria-hidden="true">
            <span />
            <span />
          </div>
          <header>
            <div>
              <div className="paper-kicker">DOSSIER DE COMMANDE</div>
              <h2>#{order.number}</h2>
            </div>
            <div className="dossier-meta">
              <span>Créée le</span>
              <strong>{order.date ? date(order.date) : '—'}</strong>
              <span>Boutique</span>
              <strong>{store?.name ?? '—'}</strong>
            </div>
          </header>
          <div className="dossier-address">
            <MapPin size={18} />
            <div>
              <span>Adresse de livraison</span>
              <strong>
                {[order.address, order.city].filter(Boolean).join(', ') || '—'}
              </strong>
            </div>
          </div>
          <div className="dossier-lines">
            <div className="dossier-line-head">
              <span>Produit</span>
              <span>Variante</span>
              <span>Qté</span>
              <span>Prix unitaire</span>
              <span>Total</span>
            </div>
            {order.items.length === 0 && <p className="subtle">Aucun article enregistré.</p>}
            {order.items.map((item) => (
              <div className="dossier-line" key={item.id}>
                <div className="product-token">
                  <Package size={18} />
                  <strong>{item.name}</strong>
                </div>
                <span>{item.variant || '—'}</span>
                <strong>{item.quantity}</strong>
                <span>{money(item.unitPrice)}</span>
                <strong>{money(item.quantity * item.unitPrice)}</strong>
              </div>
            ))}
          </div>
          <div className="dossier-total">
            <span>TOTAL À ENCAISSER</span>
            <strong>{money(order.total)}</strong>
          </div>
          {order.note && (
            <div className="existing-note">
              <strong>Note existante</strong>
              <p>{order.note}</p>
            </div>
          )}
          <section className="operator-notepad">
            <label htmlFor="confirmation-note">NOTE DE L'OPÉRATEUR</label>
            <textarea
              id="confirmation-note"
              placeholder="Ajouter une note utile pour le prochain appel… (enregistrée avec la décision)"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={2000}
            />
          </section>
          <section className="paper-history">
            <h3>Journal du dossier</h3>
            <div className="paper-trail">
              {history.isPending && <p className="subtle">Chargement de l’historique…</p>}
              {history.error && <p className="members-error" role="alert">{history.error.message}</p>}
              {history.data?.length === 0 && <p className="subtle">Aucun événement enregistré pour cette commande.</p>}
              {(history.data ?? []).slice(0, 6).map((entry) => (
                <div key={entry.id}>
                  <time>{entry.created_at ? new Date(entry.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}</time>
                  <span className="ink-stamp neutral">{(entry.statu?.title || entry.statu?.name || 'MISE À JOUR').toUpperCase()}</span>
                  <p>{[entry.comment, entry.user ? [entry.user.first_name, entry.user.last_name].filter(Boolean).join(' ') : ''].filter(Boolean).join(' · ') || '—'}</p>
                </div>
              ))}
            </div>
          </section>
        </main>

        <aside className="decision-console">
          <div className="console-screws" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="console-label">CONSOLE D'APPEL</div>
          <div className="phone-display">
            <span>NUMÉRO PRINCIPAL</span>
            <strong>{order.phone || '—'}</strong>
            <small>{order.phone ? 'Prêt à appeler' : 'Aucun numéro'}</small>
          </div>
          <a className="call-button" href={order.phone ? `tel:${order.phone}` : undefined} aria-label={`Appeler ${order.customer}`} aria-disabled={!order.phone}>
            <Phone size={25} />
            <span>APPELER</span>
          </a>
          <div className="call-utilities">
            <button onClick={() => copyPhone(order.phone)}>
              <Copy size={16} /> Copier
            </button>
            <a href={order.phone ? `https://wa.me/${phoneDigits(order.phone)}` : undefined} target="_blank" rel="noreferrer">
              <MessageCircle size={16} /> WhatsApp
            </a>
          </div>
          <div className="console-divider" />
          <div className="console-label">DÉCISION</div>
          <p className="console-help">
            Sélectionnez le résultat de l'appel. Le statut est enregistré sur le serveur avant de passer à la suivante.
          </p>
          {connected.length > 1 && (
            <label className="field">
              <span>Société de livraison (pour confirmer)</span>
              <select value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">Choisir…</option>
                {connected.map((company) => <option key={company.id} value={String(company.id)}>{company.name}</option>)}
              </select>
            </label>
          )}
          {carriers.data && connected.length === 0 && <p className="console-help">Aucune société de livraison connectée à cette boutique : la confirmation restera refusée par le serveur.</p>}
          {feedback.message && <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={`console-help ${feedback.tone === 'error' ? 'members-error' : ''}`}>{feedback.message}</p>}
          <div className="decision-buttons">
            {queueStatuses.map(({ value, label, icon: Icon, tone }) => (
              <button
                key={value}
                className={`decision-button ${tone}`}
                aria-pressed={order.status === value}
                disabled={busy}
                onClick={() => decide(value)}
              >
                <i aria-hidden="true" />
                <Icon size={18} />
                <span>{busy && change.variables === value ? '…' : label}</span>
              </button>
            ))}
          </div>
          <div className="console-footer">
            <span>Statut actuel</span>
            <strong>{order.status.replace('_', ' ')}</strong>
            <span className="ready-lamp">
              <i /> {busy ? 'Enregistrement…' : 'Poste prêt'}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
