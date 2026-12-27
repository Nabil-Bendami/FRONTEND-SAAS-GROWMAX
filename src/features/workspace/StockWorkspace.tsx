import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, ArrowUpDown, Boxes, ChevronDown, ChevronUp, CircleCheck, CircleDollarSign, CircleHelp,
  Download, Eye, GitBranch, History, ImageOff, Layers, LoaderCircle, Package, PackageX, Pencil, Plus,
  Search, Settings2, Tag, Trash2, TrendingDown, TriangleAlert,
} from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, PageHeader, Toast } from '../../components/ui';
import { Metric } from '../../components/Metric';
import { WorkspaceLink } from '../../components/WorkspaceLink';
import { useWorkspace } from '../../lib/workspace';
import { date, number } from '../../lib/format';
import { PERIOD_PRESETS, presetRange, type PeriodPreset } from '../../lib/period';
import {
  downloadStock, money, plainText, stockApi, STOCK_PAGE_SIZES, STOCK_STATUSES,
  type StockDirection, type StockFilters, type StockProduct, type StockSort, type StockStatusFilter,
} from '../../lib/stockApi';
import '../../styles/stock.css';

/** Sortable columns, exactly the keys StockProductController::SORTS accepts. */
const SORTS: StockSort[] = ['name', 'code', 'quantity', 'buying_price', 'selling_price', 'active', 'created_at'];
const STATE_TONE: Record<StockProduct['stock_status'], string> = { in_stock: 'success', low_stock: 'warning', out_of_stock: 'danger' };
const STATE_FALLBACK: Record<StockProduct['stock_status'], string> = { in_stock: 'En stock', low_stock: 'Stock faible', out_of_stock: 'Rupture' };
const PERIOD_FALLBACK: Record<PeriodPreset, string> = {
  all: 'Toutes les périodes', today: 'Aujourd’hui', yesterday: 'Hier', last7: '7 derniers jours',
  last30: '30 derniers jours', this_month: 'Ce mois-ci', last_month: 'Le mois dernier',
  this_year: 'Cette année', custom: 'Période personnalisée',
};
const STATUS_FALLBACK: Record<StockStatusFilter, string> = {
  all: 'Tous les statuts', active: 'Actif', inactive: 'Inactif',
  in_stock: 'En stock', low_stock: 'Stock faible', out_of_stock: 'Rupture',
};

function SortHeader({ column, text, sort, direction, onSort, className = '' }: {
  column: StockSort; text: string; sort: StockSort; direction: StockDirection; onSort: (column: StockSort) => void; className?: string;
}) {
  const active = sort === column;
  const Icon = !active ? ArrowUpDown : direction === 'asc' ? ChevronUp : ChevronDown;
  return <th className={className} aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className="stock-sort" onClick={() => onSort(column)}>{text}<Icon size={14} /></button>
  </th>;
}

export function StockWorkspace() {
  const { t } = useTranslation();
  const label = useCallback((key: string, fallback: string) => t(`seller.stock.${key}`, { defaultValue: fallback }), [t]);
  const { storeId = '' } = useWorkspace();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Every filter lives in the URL, so a refresh or a shared link restores the exact view.
  const urlSearch = params.get('q') ?? '';
  const period = (PERIOD_PRESETS as string[]).includes(params.get('period') ?? '') ? params.get('period') as PeriodPreset : 'all';
  const status = (STOCK_STATUSES as string[]).includes(params.get('status') ?? '') ? params.get('status') as StockStatusFilter : 'all';
  const customFrom = params.get('from') ?? '';
  const customTo = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const perPage = STOCK_PAGE_SIZES.includes(Number(params.get('size'))) ? Number(params.get('size')) : STOCK_PAGE_SIZES[0];
  const sort = (SORTS as string[]).includes(params.get('sort') ?? '') ? params.get('sort') as StockSort : 'created_at';
  const direction: StockDirection = params.get('dir') === 'asc' ? 'asc' : 'desc';

  const update = useCallback((patch: Record<string, string>) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value); else next.delete(key);
      }
      // Any change but paging itself invalidates the current page number.
      if (!('page' in patch)) next.delete('page');
      return next;
    }, { replace: true });
  }, [setParams]);

  // The field is local so typing stays instant; the URL — and the API — follow once idle.
  const [term, setTerm] = useState(urlSearch);
  const [knownSearch, setKnownSearch] = useState(urlSearch);
  // Back/forward navigation changes the query string behind our back: adjust during
  // render rather than in an effect, which would render the stale term once first.
  if (knownSearch !== urlSearch) {
    setKnownSearch(urlSearch);
    setTerm(urlSearch);
  }
  useEffect(() => {
    if (term === urlSearch) return;
    const timer = window.setTimeout(() => update({ q: term }), 350);
    return () => window.clearTimeout(timer);
  }, [term, urlSearch, update]);

  const range = period === 'custom' ? { start: customFrom, end: customTo } : presetRange(period);
  const invalidRange = period === 'custom' && Boolean(customFrom && customTo) && customFrom > customTo;
  const filters: StockFilters = useMemo(() => ({
    search: urlSearch.trim() || undefined,
    status: status === 'all' ? undefined : status,
    date_from: invalidRange ? undefined : range.start || undefined,
    date_to: invalidRange ? undefined : range.end || undefined,
  }), [urlSearch, status, invalidRange, range.start, range.end]);
  const filterKey = JSON.stringify(filters);

  const kpis = useQuery({
    queryKey: ['stock-kpis', storeId, filterKey],
    queryFn: () => stockApi.kpis(storeId, filters),
    enabled: Boolean(storeId),
  });
  const catalog = useQuery({
    queryKey: ['stock-products', storeId, filterKey, page, perPage, sort, direction],
    queryFn: () => stockApi.list(storeId, { ...filters, page, per_page: perPage, sort, direction }),
    enabled: Boolean(storeId),
    placeholderData: keepPreviousData,
  });

  const [selected, setSelected] = useState<number[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<'delete' | 'export' | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  // The creation wizard hands its success message over through the router state.
  const notice = (location.state as { notice?: string } | null)?.notice ?? '';
  const [noticeShown, setNoticeShown] = useState('');
  if (notice && noticeShown !== notice) {
    setNoticeShown(notice);
    setToast({ text: notice, tone: 'success' });
  }
  // Consume it, so a refresh or a back navigation does not replay the message.
  useEffect(() => {
    if (notice) navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [notice, navigate, location.pathname, location.search]);
  // A row kept selected after paging or filtering would be invisible and deleted blind.
  const viewKey = `${filterKey}|${page}|${perPage}|${sort}|${direction}`;
  const [knownView, setKnownView] = useState(viewKey);
  if (knownView !== viewKey) {
    setKnownView(viewKey);
    setSelected([]);
    setFailures([]);
  }

  const data = catalog.data;
  const rows = data?.data ?? [];
  const meta = data?.meta;
  const canManage = Boolean(data?.can_manage);
  const currency = data?.currency ?? kpis.data?.data.currency ?? 'MAD';
  const hasProducts = (data?.total ?? 0) > 0;
  const kpi = kpis.data?.data;
  const kpiLoading = kpis.isPending;
  const kpiFailed = Boolean(kpis.error);
  const filtered = Boolean(filters.search || filters.status || filters.date_from || filters.date_to);

  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['stock-products'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-kpis'] }),
    ]);
  }, [queryClient]);

  const toggleRow = (id: number) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const toggleAll = () => setSelected((current) => current.length === rows.length ? [] : rows.map((row) => row.id));

  const removeSelected = async () => {
    if (busy || selected.length === 0) return;
    setBusy('delete');
    setFailures([]);
    const errors: string[] = [];
    let removed = 0;
    for (const id of selected) {
      try {
        await stockApi.remove(storeId, id);
        removed += 1;
      } catch (caught) {
        const product = rows.find((row) => row.id === id);
        errors.push(`${product?.code ?? id} — ${caught instanceof Error ? caught.message : label('deleteFailed', 'Suppression impossible.')}`);
      }
    }
    setSelected([]);
    setConfirmDelete(false);
    setFailures(errors);
    setBusy(null);
    if (removed) setToast({ text: label('deleted', '{{count}} produit(s) supprimé(s).').replace('{{count}}', String(removed)), tone: 'success' });
    else if (errors.length) setToast({ text: label('deleteFailed', 'Suppression impossible.'), tone: 'error' });
    await refresh();
  };

  const exportStock = async () => {
    if (busy || !meta?.total) return;
    setBusy('export');
    try {
      await downloadStock(storeId, 'xlsx', filters);
      setToast({ text: label('exported', 'Export téléchargé.'), tone: 'success' });
    } catch (caught) {
      setToast({ text: caught instanceof Error ? caught.message : label('exportFailed', 'Export impossible. Réessayez.'), tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const sortBy = (column: StockSort) => update({
    sort: column,
    dir: sort === column && direction === 'desc' ? 'asc' : 'desc',
  });

  if (catalog.isPending && !data) {
    return <div className="stock-page"><div className="card accounting-loading" role="status"><LoaderCircle className="spin" /> {label('loading', 'Chargement du stock…')}</div></div>;
  }
  if (!data) {
    return <div className="stock-page"><div className="card"><EmptyState
      title={label('unavailable', 'Stock indisponible')}
      text={catalog.error instanceof Error ? catalog.error.message : label('activateFirst', 'Activez la gestion de stock pour cette boutique.')}
      action={<Button onClick={() => void catalog.refetch()}>{label('retry', 'Réessayer')}</Button>}
    /></div></div>;
  }

  return <div className="stock-page">
    <WorkspaceLink className="stock-back" to="/app/extensions"><ArrowLeft size={17} /> {label('backToExtensions', 'Toutes les extensions')}</WorkspaceLink>
    <div className="stock-head">
      <PageHeader
        eyebrow={label('eyebrow', 'PROJET ACTIF · EXTENSION STOCK')}
        title={label('title', 'Gestion de stock')}
        description={label('description', 'Consultez vos produits, leurs images, leurs prix et les quantités disponibles.')}
      />
      <div className="stock-head-actions">
        <Button variant="secondary" disabled={!meta?.total || busy !== null} onClick={() => void exportStock()}>
          {busy === 'export' ? <LoaderCircle size={17} className="spin" /> : <Download size={17} />}
          {busy === 'export' ? label('exporting', 'Export en cours…') : label('exportStock', 'Exporter le stock')}
        </Button>
        <WorkspaceLink className="button secondary" to="/app/extensions/stock_intern"><Settings2 size={17} /> {label('settings', 'Paramètres')}</WorkspaceLink>
        {canManage && <WorkspaceLink className="button primary" to="/app/stock/new"><Plus size={17} /> {label('createProduct', 'Créer un produit')}</WorkspaceLink>}
      </div>
    </div>

    <details className="card stock-help">
      <summary><CircleHelp size={18} /> {label('help.trigger', 'Comment activer la gestion de stock et ajouter des produits ?')}</summary>
      <ol>
        <li>
          <strong>{label('help.step1', 'Activez l’extension')}</strong>
          <p>{label('help.step1Text', 'Ouvrez Paramètres pour activer la gestion de stock sur cette boutique. Sans activation, aucun produit ne peut être créé.')}</p>
        </li>
        <li>
          <strong>{label('help.step2', 'Créez votre premier produit')}</strong>
          <p>{label('help.step2Text', 'Le formulaire de création vous guide en trois étapes : type de produit, informations et prix, puis déclinaisons avec leur SKU et leur quantité.')}</p>
        </li>
        <li>
          <strong>{label('help.step3', 'Suivez vos quantités')}</strong>
          <p>{label('help.step3Text', 'Les indicateurs et le tableau se mettent à jour à chaque commande. Un produit passe en stock faible au niveau du seuil configuré, puis en rupture à zéro.')}</p>
        </li>
      </ol>
    </details>

    <section className="card stock-filters" aria-label={label('filtersLabel', 'Filtres du stock')}>
      <label className="stock-search">
        <Search size={19} />
        <input
          aria-label={label('searchLabel', 'Rechercher par nom, référence ou SKU')}
          placeholder={label('searchPlaceholder', 'Rechercher par nom, référence ou SKU…')}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
      </label>
      <div className="stock-filter-fields">
        <label className="field">
          <span>{label('period', 'Période')}</span>
          <select value={period} onChange={(event) => update({ period: event.target.value === 'all' ? '' : event.target.value })}>
            {PERIOD_PRESETS.map((preset) => <option key={preset} value={preset}>{label(`periods.${preset}`, PERIOD_FALLBACK[preset])}</option>)}
          </select>
        </label>
        {period === 'custom' && <>
          <label className="field">
            <span>{label('from', 'Du')}</span>
            <input type="date" value={customFrom} max={customTo || undefined} onChange={(event) => update({ from: event.target.value })} />
          </label>
          <label className="field">
            <span>{label('to', 'Au')}</span>
            <input type="date" value={customTo} min={customFrom || undefined} onChange={(event) => update({ to: event.target.value })} />
          </label>
        </>}
        <label className="field">
          <span>{label('status', 'Statut')}</span>
          <select value={status} onChange={(event) => update({ status: event.target.value === 'all' ? '' : event.target.value })}>
            {STOCK_STATUSES.map((value) => <option key={value} value={value}>{label(`statuses.${value}`, STATUS_FALLBACK[value])}</option>)}
          </select>
        </label>
        {filtered && <Button variant="secondary" onClick={() => { setTerm(''); setParams(new URLSearchParams(), { replace: true }); }}>{label('reset', 'Réinitialiser')}</Button>}
      </div>
      {invalidRange && <p className="stock-alert" role="alert">{label('invalidRange', 'La date de fin doit suivre la date de début.')}</p>}
    </section>

    <section className="metric-grid stock-kpis" aria-label={label('kpisLabel', 'Indicateurs du stock')}>
      <Metric icon={Package} accent loading={kpiLoading} label={label('kpi.products', 'PRODUITS')} value={kpiFailed ? '—' : number(kpi?.total_products ?? 0)} />
      <Metric icon={Layers} loading={kpiLoading} label={label('kpi.quantity', 'QUANTITÉ DISPONIBLE')} value={kpiFailed ? '—' : number(kpi?.total_quantity ?? 0)} />
      <Metric icon={Boxes} loading={kpiLoading} label={label('kpi.outgoingProducts', 'PRODUITS SORTANTS')} value={kpiFailed ? '—' : number(kpi?.outgoing_products ?? 0)} />
      <Metric icon={TrendingDown} accent loading={kpiLoading} label={label('kpi.outgoingQuantity', 'QUANTITÉ SORTANTE')} value={kpiFailed ? '—' : number(kpi?.outgoing_quantity ?? 0)} />
      <Metric icon={TriangleAlert} loading={kpiLoading} label={label('kpi.lowStock', 'STOCK FAIBLE')} value={kpiFailed ? '—' : number(kpi?.low_stock ?? 0)}
        hint={label('kpi.lowStockHint', '{{count}} unité(s) ou moins').replace('{{count}}', String(kpi?.low_stock_threshold ?? data.low_stock_threshold))} />
      <Metric icon={PackageX} loading={kpiLoading} label={label('kpi.outOfStock', 'RUPTURES')} value={kpiFailed ? '—' : number(kpi?.out_of_stock ?? 0)} />
      <Metric icon={GitBranch} loading={kpiLoading} label={label('kpi.outgoingVariants', 'DÉCLINAISONS SORTANTES')} value={kpiFailed ? '—' : number(kpi?.outgoing_variants ?? 0)} />
      <Metric icon={CircleDollarSign} loading={kpiLoading} label={label('kpi.stockValue', 'VALEUR DU STOCK')} value={kpiFailed ? '—' : money(kpi?.stock_value ?? 0, currency, 0)}
        hint={label('kpi.stockValueHint', 'Au prix d’achat')} />
    </section>
    {kpiFailed && <p className="stock-alert" role="alert">
      {kpis.error instanceof Error ? kpis.error.message : label('kpiFailed', 'Indicateurs indisponibles.')}
      <button type="button" className="button secondary" onClick={() => void kpis.refetch()}>{label('retry', 'Réessayer')}</button>
    </p>}

    {!hasProducts ? <div className="card"><EmptyState
      title={label('emptyTitle', 'Aucun produit pour le moment')}
      text={label('emptyText', 'Créez votre premier produit pour alimenter le stock de cette boutique.')}
      action={canManage ? <WorkspaceLink className="button primary" to="/app/stock/new"><Plus size={17} /> {label('createFirst', 'Créer votre premier produit')}</WorkspaceLink> : <span />}
    /></div> : <>
      {selected.length > 0 && <div className="card stock-selection" role="status">
        <strong>{label('selected', '{{count}} produit(s) sélectionné(s)').replace('{{count}}', String(selected.length))}</strong>
        <Button variant="danger" disabled={!canManage || busy !== null} onClick={() => setConfirmDelete(true)}>
          <Trash2 size={16} /> {label('deleteSelected', 'Supprimer la sélection')}
        </Button>
      </div>}
      {failures.length > 0 && <div className="card stock-alert" role="alert">
        <strong>{label('deletePartial', 'Certains produits n’ont pas pu être supprimés :')}</strong>
        <ul>{failures.map((message) => <li key={message}>{message}</li>)}</ul>
      </div>}

      <div className="card table-card">
        <div className="table-scroll">
          <table className="data-table stock-table">
            <caption>{label('tableCaption', 'Produits du stock')}</caption>
            <thead>
              <tr>
                <th className="stock-select-cell">
                  <input
                    type="checkbox"
                    aria-label={label('selectAll', 'Tout sélectionner')}
                    checked={rows.length > 0 && selected.length === rows.length}
                    onChange={toggleAll}
                    disabled={rows.length === 0}
                  />
                </th>
                <th className="stock-col-media">{label('image', 'Image')}</th>
                <SortHeader column="name" text={label('columns.name', 'Produit')} sort={sort} direction={direction} onSort={sortBy} />
                <SortHeader column="code" text={label('columns.code', 'Référence')} sort={sort} direction={direction} onSort={sortBy} />
                <SortHeader column="quantity" text={label('columns.quantity', 'Quantité')} sort={sort} direction={direction} onSort={sortBy} />
                <th>{label('columns.stockState', 'État du stock')}</th>
                <SortHeader column="buying_price" text={label('columns.buyingPrice', 'Prix d’achat')} sort={sort} direction={direction} onSort={sortBy} className="stock-col-price" />
                <SortHeader column="selling_price" text={label('columns.sellingPrice', 'Prix de vente')} sort={sort} direction={direction} onSort={sortBy} />
                <SortHeader column="active" text={label('columns.state', 'Statut')} sort={sort} direction={direction} onSort={sortBy} />
                <SortHeader column="created_at" text={label('columns.createdAt', 'Créé le')} sort={sort} direction={direction} onSort={sortBy} className="stock-col-date" />
                <th className="stock-actions-cell">{label('columns.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {catalog.isFetching && rows.length === 0 && <tr><td colSpan={11} className="subtle">{label('loading', 'Chargement du stock…')}</td></tr>}
              {catalog.error && <tr><td colSpan={11} role="alert">
                {catalog.error instanceof Error ? catalog.error.message : label('listFailed', 'Chargement impossible.')}{' '}
                <button type="button" className="button secondary" onClick={() => void catalog.refetch()}>{label('retry', 'Réessayer')}</button>
              </td></tr>}
              {!catalog.error && !catalog.isFetching && rows.length === 0 && <tr><td colSpan={11} className="subtle">
                {label('noResults', 'Aucun produit ne correspond à ces filtres.')}
              </td></tr>}
              {rows.map((product) => <tr key={product.id} className={selected.includes(product.id) ? 'stock-row-selected' : ''}>
                <td className="stock-select-cell">
                  <input
                    type="checkbox"
                    aria-label={label('selectOne', 'Sélectionner {{name}}').replace('{{name}}', product.name)}
                    checked={selected.includes(product.id)}
                    onChange={() => toggleRow(product.id)}
                  />
                </td>
                <td className="stock-col-media">
                  <span className="stock-thumb">{product.image ? <img src={product.image} alt="" loading="lazy" /> : <ImageOff size={18} />}</span>
                </td>
                <td>
                  <WorkspaceLink className="customer" to={`/app/stock/${product.id}`}>{product.name}</WorkspaceLink>
                  <span className="stock-kind">
                    {product.is_variant ? <Boxes size={14} /> : <CircleCheck size={14} />}
                    {product.is_variant
                      ? label('variantCount', '{{count}} déclinaisons').replace('{{count}}', String(product.variants_count))
                      : label('simpleProduct', 'Produit simple')}
                  </span>
                </td>
                <td><span className="stock-ref"><Tag size={14} />{product.code}</span></td>
                <td><strong>{number(product.quantity)}</strong></td>
                <td><span className={`badge ${STATE_TONE[product.stock_status]}`}>{label(`statuses.${product.stock_status}`, STATE_FALLBACK[product.stock_status])}</span></td>
                <td className="stock-col-price">{money(product.buying_price, currency)}</td>
                <td>{money(product.selling_price, currency)}</td>
                <td><span className={`badge ${product.active ? 'success' : 'warning'}`}>{product.active ? label('active', 'Actif') : label('inactive', 'Inactif')}</span></td>
                <td className="stock-col-date">{product.created_at ? date(product.created_at) : '—'}</td>
                <td className="stock-actions-cell">
                  <WorkspaceLink className="icon-btn" to={`/app/stock/${product.id}`} aria-label={label('view', 'Consulter')} title={label('view', 'Consulter')}><Eye size={16} /></WorkspaceLink>
                  {canManage && <WorkspaceLink className="icon-btn" to={`/app/stock/${product.id}/edit`} aria-label={label('edit', 'Modifier')} title={label('edit', 'Modifier')}><Pencil size={16} /></WorkspaceLink>}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>
            {label('results', '{{count}} résultat(s)').replace('{{count}}', number(meta?.total ?? 0))}
            {' · '}
            {label('pageOf', 'Page {{page}} sur {{pages}}').replace('{{page}}', String(meta?.current_page ?? 1)).replace('{{pages}}', String(meta?.last_page ?? 1))}
          </span>
          <div className="row stock-pager">
            <label className="stock-page-size">
              <span>{label('perPage', 'Par page')}</span>
              <select value={perPage} onChange={(event) => update({ size: event.target.value, page: '1' })}>
                {STOCK_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <button type="button" disabled={catalog.isFetching || page <= 1} onClick={() => update({ page: String(page - 1) })}>{label('previous', 'Précédent')}</button>
            <button type="button" disabled={catalog.isFetching || page >= (meta?.last_page ?? 1)} onClick={() => update({ page: String(page + 1) })}>{label('next', 'Suivant')}</button>
          </div>
        </div>
      </div>
    </>}

    <ConfirmDialog
      open={confirmDelete}
      danger
      busy={busy === 'delete'}
      title={label('deleteTitle', 'Supprimer les produits sélectionnés ?')}
      text={<p>{label('deleteText', '{{count}} produit(s) et leurs déclinaisons seront supprimés définitivement. Un produit déjà utilisé dans une commande est conservé.').replace('{{count}}', String(selected.length))}</p>}
      confirmLabel={busy === 'delete' ? label('deleting', 'Suppression…') : label('delete', 'Supprimer')}
      cancelLabel={label('cancel', 'Annuler')}
      onConfirm={() => void removeSelected()}
      onCancel={() => setConfirmDelete(false)}
    />
    {toast && <Toast message={toast.text} tone={toast.tone} onClose={() => setToast(null)} />}
  </div>;
}

export function StockProductPage() {
  const { t, i18n } = useTranslation();
  const label = (key: string, fallback: string) => t(`seller.stock.${key}`, { defaultValue: fallback });
  const { storeId = '' } = useWorkspace();
  const { productId = '' } = useParams();
  const query = useQuery({ queryKey: ['stock-product', storeId, productId], queryFn: () => stockApi.get(storeId, productId), enabled: Boolean(storeId && productId) });
  if (query.isPending) return <div className="card accounting-loading" role="status"><LoaderCircle className="spin" /> {label('loadingProduct', 'Chargement du produit…')}</div>;
  if (!query.data) return <div className="card"><EmptyState
    title={label('productMissing', 'Produit introuvable')}
    text={query.error instanceof Error ? query.error.message : label('productForeign', 'Ce produit n’appartient pas à cette boutique.')}
    action={<WorkspaceLink className="button primary" to="/app/stock">{label('backToStock', 'Retour au stock')}</WorkspaceLink>}
  /></div>;
  const product = query.data.data;
  return <div className="stock-page">
    <WorkspaceLink className="connector-back" to="/app/stock"><ArrowLeft size={18} /> {label('backToStock', 'Retour au stock')}</WorkspaceLink>
    <div className="stock-head">
      <PageHeader eyebrow={label('catalogue', 'CATALOGUE')} title={product.name} description={plainText(product.description) || label('noDescription', 'Ce produit n’a pas encore de description.')} />
      <div className="header-actions">
        <span className={`badge ${product.active ? 'success' : 'warning'}`}>{product.active ? label('active', 'Actif') : label('inactive', 'Inactif')}</span>
        <WorkspaceLink className="button primary" to={`/app/stock/${product.id}/edit`}><Pencil size={17} /> {label('edit', 'Modifier')}</WorkspaceLink>
      </div>
    </div>
    <div className="stock-detail">
      <section className="card stock-wizard-main">
        <div className="stock-detail-media">{product.image ? <img src={product.image} alt={product.name} /> : <ImageOff size={44} />}</div>
        <h2>{label('variants', 'Déclinaisons')}</h2>
        <p>{product.is_variant
          ? label('variantsHint', 'Chaque déclinaison garde sa référence, son stock et son prix.')
          : label('simpleHint', 'Ce produit simple possède une seule déclinaison.')}</p>
        <div className="stock-matrix stock-matrix-scroll">
          <table>
            <thead><tr>
              <th>{label('columns.variant', 'Déclinaison')}</th><th>SKU</th>
              <th>{label('columns.quantity', 'Quantité')}</th><th>{label('columns.price', 'Prix')}</th>
            </tr></thead>
            <tbody>{(product.variants || []).map((variant) => <tr key={variant.id}>
              <td>{variant.name}</td><td>{variant.reference}</td><td>{number(variant.quantity)}</td>
              <td>{variant.price === null ? money(product.selling_price) : money(variant.price)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
      <aside className="card stock-summary">
        <h2>{label('summary', 'Résumé')}</h2>
        <dl>
          <dt>{label('columns.code', 'Référence')}</dt><dd>{product.code}</dd>
          <dt>{label('type', 'Type')}</dt><dd>{product.is_variant ? label('withVariants', 'Avec variantes') : label('simple', 'Simple')}</dd>
          <dt>{label('variants', 'Déclinaisons')}</dt><dd>{number(product.variants_count)}</dd>
          <dt>{label('totalStock', 'Stock total')}</dt><dd>{number(product.quantity)}</dd>
          <dt>{label('columns.buyingPrice', 'Prix d’achat')}</dt><dd>{money(product.buying_price)}</dd>
          <dt>{label('columns.sellingPrice', 'Prix de vente')}</dt><dd>{money(product.selling_price)}</dd>
        </dl>
      </aside>
    </div>
    <section className="card stock-history" aria-labelledby="stock-history-title">
      <div className="stock-history-head">
        <div><span className="stock-history-icon"><History size={20} /></span><div>
          <h2 id="stock-history-title">{label('historyTitle', 'Historique du produit')}</h2>
          <p>{label('historySubtitle', 'Les mouvements de stock et modifications des déclinaisons, du plus récent au plus ancien.')}</p>
        </div></div>
        <span className="badge">{t('seller.stock.historyCount', { defaultValue: '{{count}} événement(s)', count: product.history?.length ?? 0 })}</span>
      </div>
      {product.history?.length ? <ol className="stock-history-list">
        {product.history.map((entry) => <li key={entry.id}>
          <span className="stock-history-dot" aria-hidden="true" />
          <div className="stock-history-content">
            <div className="stock-history-title-row">
              <strong>{entry.comment === 'add_new_product'
                ? label(entry.variant_id ? 'historyVariantCreated' : 'historyProductCreated', entry.variant_id ? 'Déclinaison ajoutée au stock' : 'Produit ajouté au stock')
                : entry.comment || label('historyUpdated', 'Stock mis à jour')}</strong>
              {entry.created_at && <time dateTime={entry.created_at}>{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.created_at))}</time>}
            </div>
            <div className="stock-history-meta">
              {entry.code && <span>SKU&nbsp;: <bdi>{entry.code}</bdi></span>}
              <span>{label('historyQuantity', 'Stock enregistré')}&nbsp;: {number(entry.quantity)}</span>
            </div>
          </div>
        </li>)}
      </ol> : <p className="stock-history-empty">{label('historyEmpty', 'Aucun mouvement enregistré pour ce produit.')}</p>}
    </section>
  </div>;
}
