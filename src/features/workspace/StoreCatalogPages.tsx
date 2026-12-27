import { WorkspaceLink } from '../../components/WorkspaceLink';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Blocks, LoaderCircle, PlugZap, Search, Truck } from 'lucide-react';
import { EmptyState, PageHeader } from '../../components/ui';
import { useAppStore } from '../../lib/store';
import { useWorkspace } from '../../lib/workspace';
import { workspaceApi, type WorkspaceCatalogItem } from '../../lib/workspaceApi';
import { ExtensionsCatalog } from './ExtensionsWorkspace';

type CatalogType = 'delivery-companies' | 'applications' | 'extensions';

const pageCopy = {
  'delivery-companies': {
    eyebrow: 'LIVRAISON', title: 'Sociétés de livraison',
    description: 'Connectez vos transporteurs et gérez leurs paramètres pour cette boutique.',
    icon: Truck, search: 'Rechercher une société…', empty: 'Aucune société de livraison trouvée.',
  },
  applications: {
    eyebrow: 'CONNEXIONS', title: 'Applications',
    description: 'Les applications disponibles dans le projet et leur état réel d’activation.',
    icon: PlugZap, search: 'Rechercher une application…', empty: 'Aucune application trouvée.',
  },
  extensions: {
    eyebrow: 'FONCTIONNALITÉS', title: 'Extensions',
    description: 'Le catalogue des extensions de votre boutique, à activer selon vos besoins.',
    icon: Blocks, search: 'Rechercher une extension…', empty: 'Aucune extension trouvée.',
  },
} satisfies Record<CatalogType, { eyebrow: string; title: string; description: string; icon: typeof Truck; search: string; empty: string }>;

function StoreCatalogPage({ type }: { type: CatalogType }) {
  const { store, storeId } = useWorkspace();
  const authenticated = useAppStore((state) => state.authenticated);
  const [items, setItems] = useState<WorkspaceCatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const copy = pageCopy[type];

  useEffect(() => {
    if (type === 'extensions') return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      if (!authenticated || !storeId || !/^\d+$/.test(storeId)) {
        setItems([]);
        setError('Connectez-vous au backend et sélectionnez une boutique synchronisée pour afficher ces données.');
        setLoading(false);
        return;
      }
      try {
        const response = await workspaceApi.catalog(storeId, type);
        if (!active) return;
        setItems(response.data);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Chargement impossible.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [storeId, authenticated, type]);

  const catalogItems = items;
  const visible = useMemo(() => catalogItems.filter((item) => {
    const enabled = Boolean(item.connected ?? item.active);
    const matchesStatus = status === 'all' || (status === 'active' ? enabled : !enabled);
    return matchesStatus && `${item.name} ${item.description || ''} ${item.code || ''} ${item.category || ''}`
      .toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr'));
  }), [catalogItems, search, status]);

  const Icon = copy.icon;
  return (
    <div className="store-catalog-page">
      <PageHeader eyebrow={`${copy.eyebrow} · ${store?.name || ''}`} title={copy.title} description={copy.description} />
      <section className="card store-catalog-toolbar">
        <label className="workspace-search"><Search size={19} /><input aria-label={copy.search} placeholder={copy.search} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <div className="workspace-view-toggle catalog-status-filter" role="group" aria-label="Filtrer par statut">
          {([['all', 'Toutes'], ['active', 'Actives'], ['inactive', 'Inactives']] as const).map(([value, label]) => <button key={value} type="button" className={status === value ? 'active' : ''} aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</button>)}
        </div>
      </section>

      {loading ? <div className="card accounting-loading"><LoaderCircle className="spin" /><span>Chargement…</span></div>
        : error ? <div className="card"><EmptyState title="Données indisponibles" text={error} /></div>
          : visible.length === 0 ? <div className="card"><EmptyState title={copy.empty} text="Modifiez la recherche ou le filtre sélectionné." /></div>
            : <section className="store-catalog-grid" aria-label={copy.title}>{visible.map((item) => {
              const enabled = Boolean(item.connected ?? item.active);
              return <article id={item.key} className="card store-catalog-card" key={item.key || item.id}>
                <div className="store-catalog-image">{item.logo_url ? <img src={item.logo_url} alt={`Logo ${item.name}`} /> : <Icon size={34} />}</div>
                <div className="store-catalog-card-head"><div><span className="eyebrow">{item.category || item.code || copy.eyebrow}</span><h2>{item.name}</h2></div><span className={`badge ${enabled ? 'success' : 'warning'}`}><i />{enabled ? (type === 'delivery-companies' ? 'Connectée' : 'Active') : (type === 'delivery-companies' ? 'Disponible' : 'Inactive')}</span></div>
                <p>{item.description || 'Configurez cette connexion depuis votre espace GrowMax.'}</p>
                <WorkspaceLink className="store-catalog-action" to={type === 'delivery-companies' ? `/app/delivery-companies/${item.id}` : `/app/applications/${item.key}`}>{enabled ? 'Voir la configuration' : 'Configurer'}<ArrowRight size={16} /></WorkspaceLink>
              </article>;
            })}</section>}
    </div>
  );
}

export function DeliveryCompaniesPage() { return <StoreCatalogPage type="delivery-companies" />; }
export function ApplicationsPage() { return <StoreCatalogPage type="applications" />; }
export function ExtensionsPage() { return <ExtensionsCatalog />; }