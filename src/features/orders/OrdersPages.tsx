import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { changeOrderStatus, createOrder, fetchOrder, fetchOrderHistory, fetchProducts, importOrders, ORDER_IMPORT_TEMPLATE_PATH, updateOrder, updateOrderItems, STATUS_TO_BACKEND, type OrderDetail } from '../../lib/sellerApi';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  useWorkspaceNavigate as useNavigate,
  useWorkspace,
  useStores,
} from '../../lib/workspace';
import { useOrders, useOrdersMetadata } from '../../lib/useOrders';
import { WorkspaceLink as Link } from '../../components/WorkspaceLink';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Check, Download, Eye, FileSpreadsheet, ImageOff, Minus, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { OrderActions } from './OrderActions';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { Button, ConfirmDialog, EmptyState, PageHeader, StatusBadge } from '../../components/ui';
import { computeTotal, date, money } from '../../lib/format';
import { useOwnerMembers } from '../../lib/members';
import { useAppStore } from '../../lib/store';
import { workspaceApi } from '../../lib/workspaceApi';
import { API_BASE, getToken } from '../../lib/apiClient';
import { deliveryApi } from '../../lib/deliveryApi';
import type { Order } from '../../types/domain';
import '../../styles/order-create.css';

type DeliveryCity = { id: string | number; name: string };

function normalizeCity(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim();
}

export function CitySearchSelect({
  cities,
  value,
  loading,
  onChange,
}: {
  cities: DeliveryCity[];
  value: string;
  loading: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const filtered = useMemo(() => {
    const needle = normalizeCity(query.length > 4 && query === value ? value : query.slice(0, 4));
    if (!needle) return cities.slice(0, 50);
    return cities.filter((city) => normalizeCity(city.name).includes(needle)).slice(0, 50);
  }, [cities, query, value]);
  const select = (city: DeliveryCity) => {
    setQuery(city.name);
    onChange(city.name);
    setOpen(false);
  };

  return <div className="city-search-select">
    <div className="city-search-control">
      <Search size={17} />
      <input
        id="order-city"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls="order-city-options"
        aria-activedescendant={open && filtered[activeIndex] ? `order-city-option-${filtered[activeIndex].id}` : undefined}
        maxLength={query === value && value.length > 4 ? value.length : 4}
        value={query}
        placeholder={loading ? t('seller.citySearch.loading', { defaultValue: 'Chargement des villes…' }) : t('seller.citySearch.placeholder', { defaultValue: 'Tapez 1 à 4 lettres…' })}
        onFocus={(event) => { event.currentTarget.select(); setOpen(true); }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onChange={(event) => {
          const next = event.target.value.slice(0, 4);
          setQuery(next);
          onChange('');
          setActiveIndex(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            if (filtered.length) setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === 'Enter' && open && filtered[activeIndex]) {
            event.preventDefault();
            select(filtered[activeIndex]);
          } else if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
    </div>
    {open && <div id="order-city-options" className="city-search-options" role="listbox">
      {filtered.length ? filtered.map((city, index) => <button
        id={`order-city-option-${city.id}`}
        type="button"
        role="option"
        aria-selected={city.name === value}
        className={index === activeIndex ? 'active' : ''}
        key={`${city.id}-${city.name}`}
        onMouseDown={(event) => { event.preventDefault(); select(city); }}
        onMouseEnter={() => setActiveIndex(index)}
      >{city.name}</button>) : <p>{t('seller.citySearch.empty', { defaultValue: 'Aucune ville trouvée' })}</p>}
    </div>}
    <small className="city-search-hint">{t('seller.citySearch.hint', { defaultValue: 'La recherche démarre dès le premier caractère.' })}</small>
  </div>;
}

const helper = createColumnHelper<Order>();
function StoreName({ id }: { id: string }) {
  const stores = useStores();
  return <>{stores.find((store) => store.id === id)?.name || 'Boutique introuvable'}</>;
}
const columns = [
  helper.display({
    id: 'select',
    header: ({ table }) => (
      <input
        aria-label="Tout sélectionner"
        type="checkbox"
        checked={table.getIsAllPageRowsSelected()}
        onChange={table.getToggleAllPageRowsSelectedHandler()}
      />
    ),
    cell: ({ row }) => (
      <input
        aria-label={`Sélectionner ${row.original.number}`}
        type="checkbox"
        checked={row.getIsSelected()}
        onChange={row.getToggleSelectedHandler()}
      />
    ),
  }),
  helper.accessor('number', {
    header: 'Commande',
    cell: (info) => (
      <div>
        <Link to={`/app/orders/${info.row.original.id}`} className="customer">
          #{info.getValue()}
        </Link>
        <div className="subtle">{date(info.row.original.date)}</div>
      </div>
    ),
  }),
  helper.accessor('customer', {
    header: 'Client',
    cell: (info) => (
      <div>
        <span className="customer">{info.getValue()}</span>
        <div className="subtle">{info.row.original.phone}</div>
      </div>
    ),
  }),
  helper.accessor('city', { header: 'Ville' }),
  helper.accessor('storeId', {
    header: 'Boutique',
    cell: (info) => <StoreName id={info.getValue()} />,
  }),
  helper.accessor('items', {
    header: 'Articles',
    cell: (info) => (
      <div>
        {info.getValue()[0]?.name || '—'}
        <div className="subtle">
          {info.getValue().reduce((n, i) => n + i.quantity, 0)} article(s)
        </div>
      </div>
    ),
  }),
  helper.accessor('total', {
    header: 'Total',
    cell: (info) => <strong>{money(info.getValue())}</strong>,
  }),
  helper.accessor('status', {
    header: 'Confirmation',
    cell: (info) => <StatusBadge value={info.getValue()} />,
  }),
  helper.accessor('delivery', {
    header: 'Livraison',
    cell: (info) => <StatusBadge value={info.getValue()} />,
  }),
];

/** UI status → backend confirmation status name (order_status.type = 0). */
const STATUS_FILTER_NAMES: Record<string, string> = {
  new: 'NEW ORDER', confirmed: 'CONFIRMED', no_answer: 'NO ANSWER', busy: 'BUSY', call_later: 'CALL LATER', cancelled: 'CANCELLED',
};

export function OrdersPage({
  view = 'all',
}: {
  view?: 'all' | 'confirmed' | 'delivered' | 'returned';
}) {
  const ordersBase = '/app/orders';
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const urlTerm = params.get('q') ?? '';
  useEffect(() => { if (urlTerm) setSearch(urlTerm); }, [urlTerm]);
  const [status, setStatus] = useState('all');
  const [day, setDay] = useState('');
  const [rowSelection, setRowSelection] = useState({});
  const [bulk, setBulk] = useState<{ busy: boolean; message: string; error: string }>({ busy: false, message: '', error: '' });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { metadata } = useOrdersMetadata();
  // Every filter is resolved server-side: the list is paginated, so filtering
  // the current page in the browser would silently hide matching orders.
  const statusId = (name: string) => metadata?.allOrderStatus.find((item) => item.type === 0 && item.name.toUpperCase() === name)?.id;
  const filters = useMemo(() => {
    const viewStatus = view === 'confirmed' ? statusId('CONFIRMED') : undefined;
    const filterStatus = status !== 'all' ? statusId(STATUS_FILTER_NAMES[status]) : undefined;
    return {
      tearm: search.trim() || undefined,
      status_confirm: filterStatus ?? viewStatus,
      status_company: view === 'delivered' ? 'LIVRED' : view === 'returned' ? 'RETURNED' : undefined,
      date: day || undefined,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, view, day, metadata]);
  const { orders, loading, error, page, lastPage, total, setPage, refresh, deleteOrder } = useOrders(filters);
  useEffect(() => setPage(1), [search, status, view, day, setPage]);
  useEffect(() => setRowSelection({}), [page, view]);
  const tableColumns = useMemo(() => [...columns, helper.display({
    id: 'actions', header: '',
    cell: ({ row }) => <OrderActions order={row.original} onChanged={() => { setRowSelection({}); refresh(); }} />,
  })], [refresh]);
  const table = useReactTable({
    data: orders,
    columns: tableColumns,
    state: { rowSelection },
    onRowSelectionChange: setRowSelection,
    enableRowSelection: true,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });
  const selectedIds = Object.keys(rowSelection);
  const removeSelected = async () => {
    setBulk({ busy: true, message: '', error: '' });
    let removed = 0;
    let failure = '';
    for (const id of selectedIds) {
      try { await deleteOrder(id); removed += 1; } catch (caught) { failure = caught instanceof Error ? caught.message : 'Suppression impossible.'; }
    }
    setRowSelection({});
    setConfirmDelete(false);
    setBulk({ busy: false, message: removed ? `${removed} commande${removed > 1 ? 's' : ''} supprimée${removed > 1 ? 's' : ''}.` : '', error: failure });
    refresh();
  };
  return (
    <>
      <PageHeader
        title={
          view === 'all'
            ? 'Toutes les commandes'
            : `Commandes ${view === 'confirmed' ? 'confirmées' : view === 'delivered' ? 'livrées' : 'retournées'}`
        }
        description="Filtrez et traitez vos commandes multiboutiques."
        action={
          <Link className="button primary" to="/app/orders/new">
            <Plus size={18} /> Nouvelle commande
          </Link>
        }
        secondary={
          <Link className="button secondary" to="/app/orders/import">
            <FileSpreadsheet size={18} /> Importer
          </Link>
        }
      />
      <div className="tabs">
        <Link className={view === 'all' ? 'active' : ''} to={ordersBase}>
          Toutes
        </Link>
        <Link className={view === 'confirmed' ? 'active' : ''} to={`${ordersBase}/confirmed`}>
          Confirmées
        </Link>
        <Link className={view === 'delivered' ? 'active' : ''} to={`${ordersBase}/delivered`}>
          Livrées
        </Link>
        <Link className={view === 'returned' ? 'active' : ''} to={`${ordersBase}/returned`}>
          Retournées
        </Link>
      </div>
      <div className="card filterbar">
        <div className="top-search" style={{ display: 'block' }}>
          <Search size={18} />
          <input
            className="input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="N° commande, client, téléphone, ville…"
            aria-label="Rechercher une commande"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Statut de confirmation" disabled={view === 'confirmed'}>
          <option value="all">Tous les statuts</option>
          <option value="new">Nouveau</option>
          <option value="no_answer">Sans réponse</option>
          <option value="busy">Occupé</option>
          <option value="call_later">À rappeler</option>
          <option value="confirmed">Confirmé</option>
          <option value="cancelled">Annulé</option>
        </select>
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Date de création" />
        {(search || status !== 'all' || day) && (
          <Button variant="secondary" onClick={() => { setSearch(''); setStatus('all'); setDay(''); }}>Réinitialiser</Button>
        )}
      </div>
      {selectedIds.length > 0 && (
        <div className="card row" style={{ marginBottom: 14 }}>
          <strong>{selectedIds.length} sélectionnée(s)</strong>
          <Button variant="danger" disabled={bulk.busy} onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} /> Supprimer
          </Button>
        </div>
      )}
      {bulk.message && <p role="status" className="subtle">{bulk.message}</p>}
      {bulk.error && <p role="alert" className="members-error">{bulk.error}</p>}
      <ConfirmDialog
        open={confirmDelete}
        title="Supprimer les commandes sélectionnées ?"
        text={<p>{selectedIds.length} commande(s) seront supprimées définitivement de votre compte.</p>}
        confirmLabel={bulk.busy ? 'Suppression…' : 'Supprimer'}
        danger
        busy={bulk.busy}
        onConfirm={() => void removeSelected()}
        onCancel={() => setConfirmDelete(false)}
      />
      <div className="card table-card">
        <div className="table-scroll">
          <table className="data-table">
            <caption>Liste des commandes</caption>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => (
                    <th key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={10} className="subtle">Chargement des commandes…</td></tr>
              )}
              {!loading && error && (
                <tr><td colSpan={10} role="alert">{error.message} <button type="button" className="button secondary" onClick={refresh}>Réessayer</button></td></tr>
              )}
              {!loading && !error && orders.length === 0 && (
                <tr><td colSpan={10} className="subtle">Aucune commande trouvée.</td></tr>
              )}
              {!loading && table.getRowModel().rows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>
            {total} résultats · Page {page} sur {lastPage}
          </span>
          <div className="row">
            <button onClick={() => setPage(Math.max(1, page - 1))} disabled={loading || page <= 1}>
              Précédent
            </button>
            <button onClick={() => setPage(Math.min(lastPage, page + 1))} disabled={loading || page >= lastPage}>
              Suivant
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

const itemSchema = z.object({
  productId: z.string().optional(),
  name: z.string().min(2, 'Produit requis'),
  variant: z.string().optional(),
  quantity: z.number().int().min(1),
  unitPrice: z.number().min(0.01),
});
const orderMoney = (value: number) => money(value);
const orderSchema = z.object({
  customer: z.string().min(2),
  phone: z.string().min(10),
  city: z.string().min(2),
  address: z.string().min(3),
  storeId: z.string().min(1, 'Choisissez une boutique.'),
  operatorId: z.string(),
  deliveryCompanyId: z.string().optional(),
  note: z.string().optional(),
  items: z.array(itemSchema).min(1),
});
type OrderForm = z.infer<typeof orderSchema>;
export function OrderFormPage() {
  const { orderId } = useParams();
  const existingQuery = useQuery({ queryKey: ['order', orderId], queryFn: () => fetchOrder(orderId!), enabled: Boolean(orderId) });
  if (orderId && existingQuery.isPending) return <p className="subtle" role="status">Chargement de la commande…</p>;
  if (orderId && (existingQuery.error || !existingQuery.data))
    return (
      <EmptyState
        title="Commande introuvable"
        text={existingQuery.error?.message || 'Cette commande n’appartient pas à cet espace.'}
      />
    );
  return <OrderFormEditor key={orderId ?? 'new'} existing={existingQuery.data} />;
}

function OrderFormEditor({ existing }: { existing?: OrderDetail }) {
  const queryClient = useQueryClient();
  const users = useOwnerMembers();
  const { storeId } = useWorkspace();
  const stores = useStores().filter((store) => !storeId || store.id === storeId);
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [clientCompleted, setClientCompleted] = useState(Boolean(existing));
  const [productSearch, setProductSearch] = useState('');
  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<OrderForm>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      storeId: storeId || '',
      operatorId: '',
      deliveryCompanyId: '',
      customer: '',
      phone: '',
      city: '',
      address: '',
      note: '',
      items: [],
      ...existing,
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const items = watch('items');
  const selectedCity = watch('city');
  const selectedStoreId = watch('storeId');
  const selectedDeliveryCompanyId = watch('deliveryCompanyId');
  const deliveryCompanies = useQuery({
    queryKey: ['order-delivery-companies', selectedStoreId],
    enabled: Boolean(selectedStoreId),
    queryFn: () => workspaceApi.catalog(selectedStoreId, 'delivery-companies'),
  });
  const deliveryCities = useQuery({
    queryKey: ['order-delivery-cities', selectedStoreId, selectedDeliveryCompanyId],
    enabled: Boolean(selectedStoreId && selectedDeliveryCompanyId),
    queryFn: () => deliveryApi.cities(selectedStoreId, selectedDeliveryCompanyId || ''),
  });
  const catalog = useQuery({
    queryKey: ['order-catalog', selectedStoreId],
    enabled: Boolean(selectedStoreId),
    queryFn: async () => {
      const first = await fetchProducts({ projectId: selectedStoreId });
      const products = [...first.data];
      for (let page = 2; page <= first.last_page; page++) {
        products.push(...(await fetchProducts({ projectId: selectedStoreId, page })).data);
      }
      return products;
    },
  });
  const total = computeTotal(items || []);
  const visibleProducts = (catalog.data || []).filter((product) =>
    `${product.name} ${product.code || ''}`.toLocaleLowerCase('fr').includes(productSearch.trim().toLocaleLowerCase('fr')),
  );
  const addProduct = (product: NonNullable<typeof catalog.data>[number]) => {
    const index = items.findIndex((item) => item.productId === String(product.id) && !item.variant);
    if (index >= 0) {
      setValue(`items.${index}.quantity`, items[index].quantity + 1, { shouldValidate: true });
      return;
    }
    append({ productId: String(product.id), name: product.name, variant: '', quantity: 1, unitPrice: Number(product.selling_price || 0) });
  };
  const continueToProducts = async () => {
    const valid = await trigger(['customer', 'phone', 'city', 'address', 'storeId', 'operatorId', 'deliveryCompanyId']);
    if (!valid) return;
    setClientCompleted(true);
    setStep(2);
  };
  const submit = handleSubmit(async (data) => {
    if (
      data.operatorId &&
      !users.some(
        (member) =>
          member.id === data.operatorId &&
          member.status === 'active' &&
          member.storeIds.includes(data.storeId),
      )
    ) {
      setError('operatorId', { message: 'Choisissez un membre actif affecté à cette boutique.' });
      return;
    }
    if (storeId) data.storeId = storeId;
    try {
      if (existing) {
        // Customer fields go to updateOrder; line items (seller-created open
        // orders only) are rewritten through PUT /orders/{id}/items.
        await updateOrder(existing.id, { fields: {
          'Shipping Name': data.customer, Phone: data.phone, 'Shipping City': data.city, 'Shipping Address1': data.address, Note: data.note ?? '',
        } });
        if (existing.itemsEditable) {
          await updateOrderItems(existing.id, data.items.map((item) => ({ productId: item.productId || undefined, name: item.name, variant: item.variant || undefined, quantity: item.quantity, unitPrice: item.unitPrice })));
        }
        await queryClient.invalidateQueries({ queryKey: ['order', existing.id] });
        navigate(`/app/orders/${existing.id}`);
      } else {
        await createOrder(data);
        navigate('/app/orders');
      }
    } catch (error) {
      setError('root', { message: error instanceof Error ? error.message : 'Enregistrement impossible. Réessayez.' });
    }
  });
  return <div className="order-create-page">
    <PageHeader
      eyebrow="PROJET ACTIF"
      title={existing ? `Modifier ${existing.number}` : 'Nouvelle commande'}
      description={existing ? (existing.itemsEditable ? 'Mettez à jour la fiche client et les articles ; le total est recalculé par le serveur.' : 'Mettez à jour les coordonnées du client ; les modifications sont enregistrées sur la commande.') : 'Renseignez le client, puis sélectionnez un ou plusieurs produits. Le prix, la devise et le total seront validés par le serveur.'}
    />
    {(!existing || existing.itemsEditable) && <nav className="order-create-steps" aria-label="Étapes de création">
      <button type="button" className={step === 1 ? 'active' : clientCompleted ? 'done' : ''} onClick={() => setStep(1)}>{clientCompleted ? <Check size={19} /> : null}<span>1. Informations client</span></button>
      <button type="button" className={step === 2 ? 'active' : ''} disabled={!clientCompleted} onClick={() => setStep(2)}><span>2. {existing ? 'Articles de la commande' : 'Sélection des produits'}</span></button>
    </nav>}
    {existing && !existing.itemsEditable && <p className="subtle">{existing.source && existing.source !== 'manual' ? `Commande importée (${existing.source}) : ses articles sont gérés par la boutique d’origine et le stock ; seule la fiche client est modifiable ici.` : 'Commande confirmée ou clôturée : les articles ne sont plus modifiables, seule la fiche client l’est.'}</p>}
    <form onSubmit={submit}>
      {errors.root && <p className="order-create-error" role="alert">{errors.root.message}</p>}
      {step === 1 ? <section className="card order-client-card">
        <div className="form-grid">
          <div className="field full">
            <label htmlFor="order-operator">Opérateur (facultatif)</label>
            <select id="order-operator" {...register('operatorId')}>
              <option value="">Sélectionner un opérateur…</option>
              {users.filter((user) => user.status === 'active' && user.storeIds.includes(selectedStoreId)).map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}
            </select>
            {errors.operatorId && <small role="alert">{errors.operatorId.message}</small>}
          </div>
          {!storeId && <div className="field full">
            <label htmlFor="order-store">Boutique *</label>
            <select id="order-store" {...register('storeId', { onChange: () => {
              setValue('operatorId', '');
              setValue('deliveryCompanyId', '');
              setValue('items', []);
            } })}>
              <option value="">Choisir une boutique…</option>
              {stores.map((store) => <option value={store.id} key={store.id}>{store.name}</option>)}
            </select>
            {errors.storeId && <small role="alert">{errors.storeId.message}</small>}
          </div>}
          {storeId && <input type="hidden" aria-label="Boutique" {...register('storeId')} />}
          <div className="field"><label htmlFor="order-customer">Nom du client *</label><input id="order-customer" {...register('customer')} />{errors.customer && <small role="alert">Nom requis</small>}</div>
          <div className="field"><label htmlFor="order-phone">Téléphone *</label><input id="order-phone" type="tel" placeholder="+212…" {...register('phone')} />{errors.phone && <small role="alert">Téléphone valide requis</small>}</div>
          <div className="field"><label htmlFor="order-delivery-company">Société de livraison (facultatif)</label><select id="order-delivery-company" {...register('deliveryCompanyId', { onChange: () => setValue('city', '') })}><option value="">Sélectionner une société…</option>{deliveryCompanies.data?.data.filter((company) => company.connected).map((company) => <option value={company.id} key={company.id}>{company.name}</option>)}</select></div>
          <div className="field"><label htmlFor="order-city">Ville *</label>{selectedDeliveryCompanyId && deliveryCities.data?.cities.length ? <><input type="hidden" {...register('city')} /><CitySearchSelect key={selectedDeliveryCompanyId} cities={deliveryCities.data.cities} value={selectedCity} loading={deliveryCities.isFetching} onChange={(city) => setValue('city', city, { shouldValidate: true, shouldDirty: true })} /></> : <input id="order-city" maxLength={191} placeholder={selectedDeliveryCompanyId && deliveryCities.isFetching ? 'Chargement des villes…' : ''} {...register('city')} />}{errors.city && <small role="alert">Ville requise</small>}</div>
          <div className="field full"><label htmlFor="order-address">Adresse *</label><input id="order-address" maxLength={191} {...register('address')} />{errors.address && <small role="alert">Adresse requise (3 caractères minimum)</small>}</div>
          <div className="field full"><label htmlFor="order-note">Notes</label><textarea id="order-note" rows={4} maxLength={191} {...register('note')} /></div>
          <div className="order-client-actions full"><Button variant="secondary" onClick={() => navigate(-1)}>Annuler</Button>{existing && !existing.itemsEditable ? <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Enregistrement…' : 'Enregistrer les modifications'}</Button> : <Button onClick={() => void continueToProducts()}>Continuer vers les produits</Button>}</div>
        </div>
      </section> : <>
        <section className="card order-client-summary">
          <div><span>Client</span><strong>{watch('customer')}</strong><small>{watch('phone')} · {watch('city')}</small></div>
          <Button variant="secondary" onClick={() => setStep(1)}>Modifier le client</Button>
        </section>
        <div className="order-products-layout">
          <main>
            <label className="card order-product-search"><Search size={20} /><input aria-label="Rechercher par nom ou référence" placeholder="Rechercher par nom ou référence…" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} /></label>
            {catalog.isFetching && <div className="card order-catalog-message">Chargement des produits…</div>}
            {catalog.isError && <div className="card order-catalog-message" role="alert">Catalogue indisponible. <Button variant="secondary" onClick={() => void catalog.refetch()}>Réessayer</Button></div>}
            {!catalog.isFetching && !catalog.isError && visibleProducts.length === 0 && <div className="card order-catalog-message">{catalog.data?.length ? 'Aucun produit ne correspond à votre recherche.' : 'Aucun produit dans cette boutique.'}</div>}
            <section className="order-product-grid" aria-label="Catalogue des produits">
              {visibleProducts.map((product) => {
                const available = product.quantity === null || product.quantity === undefined || product.quantity > 0;
                return <article className={`card order-product-card ${available ? '' : 'unavailable'}`} key={product.id}>
                  <div className="order-product-media">{product.image ? <img src={product.image} alt={product.name} /> : <ImageOff size={40} />}<span className={`badge ${available ? 'success' : 'danger'}`}>{available ? 'Actif' : 'Inactif'}</span></div>
                  <div className="order-product-info"><span>{product.code || 'SANS RÉFÉRENCE'}</span><h2>{product.name}</h2><strong>{orderMoney(Number(product.selling_price || 0))}</strong><small>Disponible : {product.quantity ?? '—'}</small></div>
                  <Button variant="secondary" disabled={!available || Number(product.selling_price || 0) <= 0} onClick={() => addProduct(product)}>{available ? 'Ajouter au panier' : 'Produit non disponible'}</Button>
                </article>;
              })}
            </section>
          </main>
          <aside className="card order-cart">
            <h2><ShoppingCart size={21} /> Panier ({items.reduce((count, item) => count + (Number(item.quantity) || 0), 0)})</h2>
            {errors.items && <p className="order-cart-error" role="alert">Ajoutez au moins un produit valide.</p>}
            {fields.length === 0 ? <p className="order-cart-empty">Votre panier est vide. Sélectionnez des produits dans la liste.</p> : <div className="order-cart-lines">{fields.map((field, index) => {
              const item = items[index];
              const manual = !item?.productId;
              return <div className="order-cart-line" key={field.id}>
                <div className="order-cart-line-head"><strong>{item?.name || 'Article manuel'}</strong><button type="button" aria-label={`Supprimer ${item?.name || `article ${index + 1}`}`} onClick={() => remove(index)}><Trash2 size={16} /></button></div>
                {manual ? <><input aria-label={`Produit ${index + 1}`} placeholder="Nom du produit" {...register(`items.${index}.name`)} /><input aria-label={`Variante ${index + 1}`} placeholder="Variante (facultatif)" {...register(`items.${index}.variant`)} /><input type="number" min="0.01" step="0.01" aria-label={`Prix unitaire ${index + 1}`} placeholder="Prix unitaire" {...register(`items.${index}.unitPrice`, { valueAsNumber: true })} /></> : <><input type="hidden" {...register(`items.${index}.productId`)} /><input type="hidden" {...register(`items.${index}.name`)} /><input type="hidden" {...register(`items.${index}.variant`)} /><input type="hidden" {...register(`items.${index}.unitPrice`, { valueAsNumber: true })} /><small>{orderMoney(item.unitPrice)} / unité</small></>}
                <div className="order-cart-quantity"><button type="button" aria-label={`Diminuer ${item?.name || `article ${index + 1}`}`} disabled={(item?.quantity || 1) <= 1} onClick={() => setValue(`items.${index}.quantity`, Math.max(1, (item?.quantity || 1) - 1), { shouldValidate: true })}><Minus size={15} /></button><input type="number" min="1" aria-label={`Quantité ${index + 1}`} {...register(`items.${index}.quantity`, { valueAsNumber: true })} /><button type="button" aria-label={`Augmenter ${item?.name || `article ${index + 1}`}`} onClick={() => setValue(`items.${index}.quantity`, (item?.quantity || 0) + 1, { shouldValidate: true })}><Plus size={15} /></button></div>
              </div>;
            })}</div>}
            <Button variant="secondary" className="order-manual-button" onClick={() => append({ productId: '', name: '', variant: '', quantity: 1, unitPrice: 0 })}><Plus size={16} /> Article manuel</Button>
            <div className="order-cart-total"><span>Total calculé</span><strong>{orderMoney(total)}</strong></div>
            <Button type="submit" disabled={isSubmitting || fields.length === 0}>{isSubmitting ? 'Enregistrement…' : existing ? 'Enregistrer les modifications' : 'Enregistrer la commande'}</Button>
          </aside>
        </div>
      </>}
    </form>
  </div>;
}

export function OrderDetailPage() {
  const users = useOwnerMembers();
  const stores = useStores();
  const { orderId } = useParams();
  const client = useQueryClient();
  const orderQuery = useQuery({ queryKey: ['order', orderId], queryFn: () => fetchOrder(orderId!), enabled: Boolean(orderId) });
  const history = useQuery({ queryKey: ['order-history', orderId], queryFn: () => fetchOrderHistory(orderId!), enabled: Boolean(orderId) });
  const order = orderQuery.data;
  const carriers = useQuery({
    queryKey: ['order-delivery-companies', order?.storeId],
    enabled: Boolean(order?.storeId),
    queryFn: () => workspaceApi.catalog(order!.storeId, 'delivery-companies'),
  });
  const connected = (carriers.data?.data ?? []).filter((company) => company.connected);
  const [companyId, setCompanyId] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [pendingStatus, setPendingStatus] = useState<Order['status'] | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; tone: 'success' | 'error' }>({ message: '', tone: 'success' });
  const change = useMutation({
    mutationFn: (status: Order['status']) => changeOrderStatus(order!.id, STATUS_TO_BACKEND[status], {
      companyId: status === 'confirmed' ? Number(companyId || (connected.length === 1 ? connected[0].id : 0)) || null : null,
      statusNote: statusNote || undefined,
    }),
    onSuccess: (result) => {
      setFeedback({ message: result.order.redispatched ? `${result.message} La commande a été redistribuée à un autre opérateur.` : result.message, tone: 'success' });
      setPendingStatus(null);
      void client.invalidateQueries({ queryKey: ['order', orderId] });
      void client.invalidateQueries({ queryKey: ['order-history', orderId] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => setFeedback({ message: error instanceof Error ? error.message : 'Changement de statut impossible.', tone: 'error' }),
  });
  if (orderQuery.isPending) return <p className="subtle" role="status">Chargement de la commande…</p>;
  if (orderQuery.error || !order)
    return (
      <EmptyState
        title="Commande introuvable"
        text={orderQuery.error?.message || "Cette commande n'existe pas ou a été supprimée."}
        action={<Button variant="secondary" onClick={() => void orderQuery.refetch()}>Réessayer</Button>}
      />
    );
  const closed = ['confirmed', 'cancelled', 'fake'].includes(order.status);
  const needsCarrierChoice = connected.length > 1 && !companyId;
  const requestStatus = (status: Order['status']) => {
    setFeedback({ message: '', tone: 'success' });
    if (status === 'confirmed') {
      if (carriers.isPending) return;
      if (connected.length === 0) { setFeedback({ message: 'Connectez une société de livraison à cette boutique avant de confirmer la commande.', tone: 'error' }); return; }
      if (needsCarrierChoice) { setFeedback({ message: 'Choisissez la société de livraison qui prendra en charge la commande.', tone: 'error' }); return; }
    }
    if (['cancelled', 'fake'].includes(status)) { setPendingStatus(status); return; }
    change.mutate(status);
  };
  return (
    <>
      <PageHeader
        title={`Commande #${order.number}`}
        description={`Créée le ${order.date ? date(order.date) : '—'} · ${stores.find((s) => s.id === order.storeId)?.name ?? '—'}`}
        action={
          !closed ? (
            <Button disabled={change.isPending || carriers.isPending} onClick={() => requestStatus('confirmed')}>
              {change.isPending && change.variables === 'confirmed' ? 'Confirmation…' : 'Confirmer la commande'}
            </Button>
          ) : undefined
        }
        secondary={
          <Link className="button secondary" to={`/app/orders/${order.id}/edit`}>
            <Eye size={17} /> Modifier la fiche client
          </Link>
        }
      />
      {feedback.message && <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={feedback.tone === 'error' ? 'members-error' : 'subtle'}>{feedback.message}</p>}
      <ConfirmDialog
        open={pendingStatus !== null}
        title={pendingStatus === 'fake' ? 'Marquer comme commande frauduleuse ?' : 'Annuler cette commande ?'}
        text={<p>Cette décision est enregistrée dans l’historique de la commande #{order.number}.</p>}
        confirmLabel={change.isPending ? 'Enregistrement…' : 'Confirmer la décision'}
        danger
        busy={change.isPending}
        onConfirm={() => pendingStatus && change.mutate(pendingStatus)}
        onCancel={() => setPendingStatus(null)}
      />
      <div className="dashboard-grid">
        <div className="card">
          <div className="order-head">
            <div>
              <div className="subtle">Client</div>
              <div className="phone">{order.customer}</div>
              <div>{order.phone}</div>
            </div>
            <div className="row">
              <span className="badge info">{order.statusLabel || order.statusName}</span>
              {order.carrier && <StatusBadge value={order.delivery} />}
            </div>
          </div>
          <div className="info-grid">
            <div className="info-box">
              <span>Ville</span>
              <strong>{order.city || '—'}</strong>
            </div>
            <div className="info-box">
              <span>Adresse</span>
              <strong>{order.address || '—'}</strong>
            </div>
            <div className="info-box">
              <span>Opérateur</span>
              <strong>{users.find((u) => u.id === order.operatorId)?.name || 'Non affecté'}</strong>
            </div>
            <div className="info-box">
              <span>Société de livraison</span>
              <strong>{order.companyName || '—'}</strong>
            </div>
          </div>
          <h3>Articles</h3>
          {order.items.length === 0 && <p className="subtle">Aucun article enregistré sur cette commande.</p>}
          {order.items.map((item) => (
            <div
              className="row"
              style={{
                justifyContent: 'space-between',
                padding: '12px 0',
                borderBottom: '1px solid var(--border)',
              }}
              key={item.id}
            >
              <div>
                <strong>{item.name}</strong>
                <div className="subtle">{item.variant}</div>
              </div>
              <span>
                {item.quantity} × {money(item.unitPrice)}
              </span>
            </div>
          ))}
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 18 }}>
            <strong>Total</strong>
            <strong style={{ fontSize: 24 }}>{money(order.total)}</strong>
          </div>
          {order.note && <p className="subtle" style={{ marginTop: 12 }}><strong>Note :</strong> {order.note}</p>}
        </div>
        <aside className="card">
          <h2 className="section-title">Suivi & activité</h2>
          {history.isPending && <p className="subtle" role="status">Chargement de l’historique…</p>}
          {history.error && <p className="members-error" role="alert">{history.error.message}</p>}
          <div className="timeline">
            {history.data?.length === 0 && <p className="subtle">Aucun événement enregistré.</p>}
            {(history.data ?? []).map((entry) => (
              <div className="timeline-item" key={entry.id}>
                <strong>{entry.statu?.title || entry.statu?.name || 'Mise à jour'}</strong>
                <div className="subtle">
                  {entry.created_at ? new Date(entry.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                  {entry.user ? ` · ${[entry.user.first_name, entry.user.last_name].filter(Boolean).join(' ')}` : ''}
                  {entry.comment ? ` · ${entry.comment}` : ''}
                </div>
              </div>
            ))}
          </div>
          {!closed && (
            <>
              {connected.length > 1 && (
                <label className="field">
                  <span>Société de livraison pour la confirmation</span>
                  <select value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                    <option value="">Choisir…</option>
                    {connected.map((company) => <option key={company.id} value={String(company.id)}>{company.name}</option>)}
                  </select>
                </label>
              )}
              {carriers.data && connected.length === 0 && <p className="subtle">Aucune société de livraison connectée : la confirmation est impossible tant qu’un transporteur n’est pas connecté à la boutique.</p>}
              <label className="field">
                <span>Note de statut (facultatif)</span>
                <input value={statusNote} onChange={(e) => setStatusNote(e.target.value)} maxLength={2000} />
              </label>
              <label className="field">
                <span>Statut de confirmation</span>
                <select
                  value={order.status}
                  disabled={change.isPending}
                  onChange={(e) => requestStatus(e.target.value as Order['status'])}
                >
                  <option value="new">Nouveau</option>
                  <option value="no_answer">Sans réponse</option>
                  <option value="busy">Occupé</option>
                  <option value="call_later">Rappeler</option>
                  <option value="confirmed">Confirmé</option>
                  <option value="cancelled">Annulé</option>
                  <option value="fake">Frauduleuse</option>
                </select>
              </label>
              {order.noAnswerCount > 0 && <p className="subtle">Appels sans réponse enregistrés : {order.noAnswerCount}</p>}
            </>
          )}
        </aside>
      </div>
    </>
  );
}

export function ImportOrdersPage() {
  const stores = useStores();
  const { storeId: scopedStore } = useWorkspace();
  const role = useAppStore((s) => s.role);
  const canImport = role === 'owner' || role === 'admin';
  const [storeId, setStoreId] = useState(scopedStore ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const preview = useMutation({ mutationFn: ({ id, f }: { id: string; f: File }) => importOrders(id, f, true), onError: (e) => setError(e instanceof Error ? e.message : 'Analyse impossible.') });
  const run = useMutation({ mutationFn: ({ id, f }: { id: string; f: File }) => importOrders(id, f, false), onError: (e) => setError(e instanceof Error ? e.message : 'Import impossible.') });
  const selected = storeId || (stores.length === 1 ? stores[0].id : '');
  const downloadTemplate = async () => {
    // Authenticated download: fetch through the API client then hand the blob to the browser.
    setError('');
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE}${ORDER_IMPORT_TEMPLATE_PATH}`, { headers: { Authorization: `Bearer ${token}`, 'X-Authorization': `Bearer ${token}` } });
      if (!response.ok) throw new Error('Téléchargement du modèle impossible.');
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'ExcelCommandes.xlsx'; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Téléchargement impossible.'); }
  };
  const result = run.data;
  return (
    <>
      <PageHeader
        title="Importer des commandes"
        description="Fichier Excel/CSV au format du modèle (8 colonnes). Les lignes valides sont créées et réparties entre les opérateurs de confirmation de la boutique."
      />
      {result ? (
        <div className="card" role="status">
          <h2>{result.message}</h2>
          <p className="subtle">{result.imported} importée(s) · {result.skipped} ignorée(s){result.errors.length ? ' :' : ''}</p>
          {result.errors.length > 0 && <ul>{result.errors.map((item) => <li key={item.line}>Ligne {item.line} : {item.message}</li>)}</ul>}
          <div className="row wrap">
            <Link className="button primary" to="/app/orders">Voir les commandes</Link>
            <Button variant="secondary" onClick={() => { run.reset(); preview.reset(); setFile(null); }}>Nouvel import</Button>
          </div>
        </div>
      ) : (
        <form className="card form-card" onSubmit={(e) => { e.preventDefault(); if (!file || !selected || run.isPending) return; setError(''); run.mutate({ id: selected, f: file }); }}>
          <div className="form-grid">
            <label className="field">
              <span>Boutique *</span>
              <select value={selected} onChange={(e) => { setStoreId(e.target.value); preview.reset(); }} disabled={Boolean(scopedStore)} required>
                <option value="">Choisir…</option>
                {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
              </select>
            </label>
            <div className="field">
              <span>Modèle</span>
              <Button variant="secondary" onClick={() => void downloadTemplate()}><Download size={17} /> Télécharger le modèle</Button>
            </div>
            <label className="field full">
              <span>Fichier XLSX, XLS ou CSV (5 Mo max.) *</span>
              <input type="file" accept=".csv,.xlsx,.xls" required disabled={!canImport} onChange={(e) => { setFile(e.target.files?.[0] ?? null); preview.reset(); setError(''); }} />
            </label>
            {preview.data && (
              <div className="card full" style={{ boxShadow: 'none' }} role="status">
                <strong>{preview.data.importable} ligne(s) importable(s) · {preview.data.skipped} ignorée(s)</strong>
                {preview.data.errors.length > 0 && <ul>{preview.data.errors.map((item) => <li key={item.line} className="subtle">Ligne {item.line} : {item.message}</li>)}</ul>}
              </div>
            )}
            <div className="full row wrap">
              <Button variant="secondary" disabled={!file || !selected || preview.isPending || !canImport} onClick={() => { if (file && selected) { setError(''); preview.mutate({ id: selected, f: file }); } }}>{preview.isPending ? 'Analyse…' : 'Vérifier le fichier'}</Button>
              <Button type="submit" disabled={!file || !selected || run.isPending || !canImport || !preview.data}>{run.isPending ? 'Import…' : 'Importer les commandes'}</Button>
              {!canImport && <span className="subtle">Réservé à l’administrateur.</span>}
              {file && !preview.data && <span className="subtle">Vérifiez d’abord le fichier.</span>}
            </div>
          </div>
          {error && <p className="members-error" role="alert">{error}</p>}
        </form>
      )}
    </>
  );
}
