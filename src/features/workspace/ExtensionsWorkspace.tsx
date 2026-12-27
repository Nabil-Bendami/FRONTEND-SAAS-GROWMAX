import { ExtensionFinance } from './ExtensionFinance';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowRight, Ban, Bell, Blocks, Bot, Boxes, Calculator, Check, CircleAlert, CircleCheck, CreditCard, FileClock, FilePenLine,
  FileText, Heart, ImagePlus, LoaderCircle, Megaphone, MessagesSquare, Percent, Search, Star, Store, Target, TrendingUp, Truck, Undo2, Wallet,
} from 'lucide-react';
import { ConfirmDialog, PageHeader, Toast } from '../../components/ui';
import { useWorkspace } from '../../lib/workspace';
import { useStoreExtensions } from '../../lib/extensions';
import { extensionGuides, extensionStateLabel } from '../../lib/extensionGuides';
import { extensionTargets } from '../../lib/extensionTargets';
import { workspaceApi, type WorkspaceCatalogItem, type ExtensionWorkspace } from '../../lib/workspaceApi';
import { API_BASE } from '../../lib/apiClient';
import '../../styles/extensions.css';

const extensionIcons: Record<string, typeof Blocks> = {
  stock_intern: Boxes, stock: Store, loyalty: Heart, credit: CreditCard, source_ads: Megaphone, is_invoice: FileText, black_list: Ban,
  upsell: TrendingUp, draft_shopify: FilePenLine, draft_orders_magikpage: FilePenLine, alert: Bell, drafts: FileClock, whats_agent: Bot,
  rating: Star, return_option: Undo2, expenses: Wallet, whatsapp_cloud: MessagesSquare, pos: Calculator, meta_ads: Target,
  dispatch_percent: Percent, supplier: Truck,
};
const stateOf = (item: WorkspaceCatalogItem): keyof typeof extensionStateLabel => item.state ?? (item.active ? 'installed' : 'disabled');

function ExtensionStatus({ item }: { item: WorkspaceCatalogItem }) {
  const state = stateOf(item);
  return <span className={`ext-status ${state}`}>{extensionStateLabel[state]}</span>;
}
function ExtensionIcon({ item, size = 24 }: { item: WorkspaceCatalogItem; size?: number }) {
  const Icon = extensionIcons[item.key ?? ''] || Blocks;
  return <span className={`ext-icon ${item.active ? 'active' : ''}`}><Icon size={size} /></span>;
}
const priceOf = (item: WorkspaceCatalogItem) => item.price ? `${item.price} ${item.currency} · abonnement` : 'Gratuite';

export function ExtensionsCatalog() {
  const { store, storeId } = useWorkspace();
  const extensions = useStoreExtensions(storeId);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'available'>('all');
  const [category, setCategory] = useState('all');
  const categories = [...new Set(extensions.items.map((item) => item.category))].filter(Boolean) as string[];
  const term = search.trim().toLocaleLowerCase('fr');
  const visible = extensions.items.filter((item) => `${item.name} ${item.description} ${item.category ?? ''}`.toLocaleLowerCase('fr').includes(term)
    && (filter === 'all' || (filter === 'active') === Boolean(item.active)) && (category === 'all' || item.category === category));
  const active = extensions.items.filter((item) => item.active).length;
  const setup = extensions.items.filter((item) => item.state === 'setup').length;
  return <div className="ext-page">
    <div className="ext-head">
      <PageHeader eyebrow={`GROWMAX · ${store?.name || 'Boutique'}`} title="Extensions" description="Étendez les capacités de votre boutique." />
      {extensions.available && <div className="ext-head-side"><div className="ext-stats">
        <span className="ext-stat"><strong>{active}</strong> activée{active > 1 ? 's' : ''}</span>
        <span className="ext-stat"><strong>{setup}</strong> à configurer</span>
      </div></div>}
    </div>
    {!extensions.available ? <div className="card ext-panel"><div className="ext-panel-head"><div><h2>Choisissez une boutique enregistrée</h2><p>Les extensions sont liées à votre boutique et conservées dans votre compte.</p></div></div><Link className="button primary" to="/app/workspaces/new">Créer une boutique <ArrowRight size={16} /></Link></div> : <>
      <section className="card ext-toolbar">
        <label className="ext-search"><Search size={19} /><input aria-label="Rechercher une extension" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher une extension…" /></label>
        <div className="ext-pills" role="group" aria-label="Filtrer les extensions">
          {([['all', 'Toutes'], ['active', 'Actives'], ['available', 'Disponibles']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
          {categories.length > 0 && <span className="sep" aria-hidden="true" />}
          {categories.map((value) => <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(category === value ? 'all' : value)}>{value}</button>)}
        </div>
      </section>
      {extensions.loading ? <div className="card accounting-loading" role="status"><LoaderCircle className="spin" /> Chargement des extensions…</div>
        : extensions.error ? <div className="card ext-panel" role="alert"><p className="hint">{extensions.error.message}</p><div className="ext-actions"><button className="button secondary" onClick={() => void extensions.retry()}>Réessayer</button></div></div>
          : visible.length === 0 ? <div className="card ext-empty"><p>Aucune extension ne correspond à votre recherche.</p></div>
            : <section className="ext-grid" aria-label="Catalogue des extensions">{visible.map((item) => {
              const detail = `/app/store/${storeId}/extensions/${item.key}`;
              return <article className="card ext-card" key={item.key} id={item.key}>
                <div className="ext-card-top"><ExtensionIcon item={item} /><ExtensionStatus item={item} /></div>
                <h2>{item.name}</h2>
                <p>{item.description}</p>
                <div className="ext-meta">{item.category && <span className="ext-chip">{item.category}</span>}<span className="ext-price">{priceOf(item)}</span></div>
                {item.blocked_reason && <p className="ext-condition">{item.blocked_reason}</p>}
                <div className="ext-card-foot">
                  {item.active
                    ? <Link className="button primary" to={detail}>Ouvrir l’extension <ArrowRight size={16} /></Link>
                    : <Link className="button primary" to={detail}>Découvrir et activer <ArrowRight size={16} /></Link>}
                </div>
              </article>;
            })}</section>}
    </>}
  </div>;
}

export function ExtensionDetailPage() {
  const { t } = useTranslation();
  const { extensionKey = '' } = useParams();
  const { storeId } = useWorkspace();
  const catalog = useStoreExtensions(storeId);
  const [searchParams, setSearchParams] = useSearchParams();
  const recordsPage = Math.max(1, Number(searchParams.get('records_page')) || 1);
  const query = useQuery({ queryKey: ['extension-workspace', catalog.scope, extensionKey, recordsPage], queryFn: () => workspaceApi.extension(storeId!, extensionKey, recordsPage), enabled: catalog.available && Boolean(extensionGuides[extensionKey]), refetchOnWindowFocus: 'always' });
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const guide = extensionGuides[extensionKey];
  const refresh = async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['store-extensions'] }), queryClient.invalidateQueries({ queryKey: ['extension-workspace'] }), queryClient.invalidateQueries({ queryKey: ['product-sources'] })]); };
  const toggle = async (active: boolean) => {
    if (!storeId || saving) return;
    setSaving(true); setError('');
    try { await workspaceApi.toggleExtension(storeId, extensionKey, active); setConfirmDeactivate(false); await refresh(); setToast(active ? 'Extension activée.' : 'Extension désactivée.'); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.'); }
    finally { setSaving(false); }
  };
  const item = query.data?.extension;
  const target = extensionTargets[extensionKey];
  const openPath = target?.page ? `/app/store/${storeId}/${target.page}` : null;
  // Step progression is derived from the server state: not active → first step, active but empty → second, installed → all done.
  const currentStep = !item?.active ? 0 : stateOf(item) === 'installed' ? guide?.steps.length ?? 0 : 1;
  return <div className="ext-page">
    <Link className="ext-back" to={`/app/store/${storeId}/extensions`}><ArrowLeft size={17} /> Toutes les extensions</Link>
    {!guide ? <div className="card ext-empty" role="alert"><p>Extension introuvable.</p></div>
      : !catalog.available ? <div className="card ext-empty"><p>Choisissez une boutique enregistrée pour configurer cette extension.</p></div>
        : query.isLoading ? <div className="card accounting-loading" role="status"><LoaderCircle className="spin" /> Chargement…</div>
          : query.error ? <div className="card ext-panel" role="alert"><p className="hint">{query.error.message}</p><div className="ext-actions"><button className="button secondary" onClick={() => void query.refetch()}>Réessayer</button></div></div>
            : item && query.data && <>
      <div className="ext-head ext-detail-head">
        <PageHeader eyebrow={`Extension · ${item.category || 'Boutique'}`} title={item.name} description={item.description} />
        <div className="ext-head-side"><ExtensionStatus item={item} /></div>
      </div>

      <ol className="ext-steps" aria-label="Parcours de l’extension">{guide.steps.map((step, index) => {
        const status = index < currentStep ? 'done' : index === currentStep ? 'current' : '';
        return <li key={step} className={`ext-step ${status}`} aria-current={status === 'current' ? 'step' : undefined}>
          <i>{status === 'done' ? <Check size={18} /> : index + 1}</i>
          <span><strong>{step}</strong><small>{status === 'done' ? 'Terminé' : status === 'current' ? 'Étape en cours' : 'À venir'}</small></span>
        </li>;
      })}</ol>

      <div className="ext-layout">
        <div className="ext-column" id="extension-workspace">
          {item.blocked_reason && <div className="ext-notice" role="status"><span>{item.blocked_reason}</span>{/abonnement|forfait/.test(item.blocked_reason) && <Link className="button secondary" to="/app/settings/billing">Voir mon abonnement <ArrowRight size={15} /></Link>}{extensionKey === 'rating' && <Link to={`/app/store/${storeId}/extensions/whats_agent`}>Configurer WhatsApp Agent</Link>}</div>}
          {error && <p className="ext-feedback error" role="alert"><CircleAlert size={18} />{error}</p>}

          {!item.active ? <section className="card ext-panel">
            <p className="ext-stage">Étape 1 sur {guide.steps.length}</p>
            <div className="ext-panel-head"><div><h2>Avant de commencer</h2><p>{guide.note || 'Activez l’extension pour cette boutique, puis suivez les étapes du parcours.'}</p></div></div>
            <ul className="ext-needs">{guide.needs.map((need) => <li key={need}><CircleCheck size={17} />{need}</li>)}</ul>
            <div className="ext-actions"><button className="button primary" disabled={saving || !item.can_manage || Boolean(item.blocked_reason)} onClick={() => void toggle(true)}>{saving ? <><LoaderCircle className="spin" size={17} /> Activation…</> : <>Activer cette extension <ArrowRight size={16} /></>}</button></div>
            {!item.can_manage && <p className="hint">Seul un administrateur peut activer cette extension.</p>}
          </section> : <>
            {!item.blocked_reason && <Configuration key={`${storeId}-${extensionKey}`} data={query.data} extensionKey={extensionKey} storeId={storeId!} refresh={refresh} onSaved={setToast} />}
            {query.data.records_pagination && query.data.records_pagination.last_page > 1 && <nav className="ext-actions" aria-label="Pagination">
              <button className="button secondary" disabled={recordsPage <= 1 || query.isFetching} onClick={() => setSearchParams((params) => { params.set('records_page', String(recordsPage - 1)); return params; })}>{t('seller.ui.previous', { defaultValue: 'Précédent' })}</button>
              <span>{query.data.records_pagination.current_page} / {query.data.records_pagination.last_page} · {query.data.records_pagination.total}</span>
              <button className="button secondary" disabled={recordsPage >= query.data.records_pagination.last_page || query.isFetching} onClick={() => setSearchParams((params) => { params.set('records_page', String(recordsPage + 1)); return params; })}>{t('seller.ui.next', { defaultValue: 'Suivant' })}</button>
            </nav>}
            {!item.blocked_reason && (extensionKey === 'credit' || extensionKey === 'is_invoice') && <section className="card ext-panel"><ExtensionFinance storeId={storeId!} kind={extensionKey} canManage={Boolean(item.can_manage)} maxTranches={Number(query.data.settings.tranch_number ?? 0)} /></section>}
          </>}
        </div>

        <aside className="ext-aside">
          <section className="card ext-aside-card" aria-label="État de l’extension">
            <ExtensionIcon item={item} size={28} />
            <strong className="ext-aside-title">{item.name}</strong>
            <ExtensionStatus item={item} />
            <p>{item.active ? 'Cette extension est active pour votre boutique.' : 'Cette extension n’est pas encore active pour cette boutique.'} Vos informations restent enregistrées si vous la désactivez.</p>
            <dl><dt>Tarif</dt><dd>{priceOf(item)}</dd><dt>Catégorie</dt><dd>{item.category || '—'}</dd></dl>
            {!item.can_manage && <p>Un administrateur peut modifier cette configuration.</p>}
            {item.active && <div className="ext-aside-actions">
              {openPath ? <Link className="button primary" to={openPath}>{guide.action} <ArrowRight size={16} /></Link> : <a className="button primary" href={`#${target?.anchor || 'extension-workspace'}`}>{guide.action} <ArrowRight size={16} /></a>}
              {item.can_manage && <button className="button secondary" disabled={saving} onClick={() => setConfirmDeactivate(true)}>Désactiver</button>}
            </div>}
          </section>
          {item.active && <section className="card ext-aside-card" aria-label="À préparer">
            <h2>À préparer</h2>
            <ul className="ext-needs">{guide.needs.map((need) => <li key={need}><CircleCheck size={17} />{need}</li>)}</ul>
            {guide.note && <p className="ext-note">{guide.note}</p>}
          </section>}
        </aside>
      </div>
      <ConfirmDialog open={confirmDeactivate} danger busy={saving} title={`Désactiver ${item.name} ?`} confirmLabel={saving ? 'Désactivation…' : 'Confirmer la désactivation'}
        text={<p>L’extension ne sera plus disponible pour cette boutique. Vos réglages et vos données restent enregistrés et seront restaurés à la prochaine activation.</p>}
        onConfirm={() => void toggle(false)} onCancel={() => setConfirmDeactivate(false)} />
    </>}
    <Toast message={toast} onClose={() => setToast('')} />
  </div>;
}

type Field = { name: string; label: string; type?: string; required?: boolean; min?: number; max?: number; choices?: [string, string][] };
const forms: Record<string, { mode: 'settings' | 'record'; title: string; hint: string; fields: Field[] }> = {
  credit: { mode: 'settings', title: 'Paramètres des traites', hint: 'Le nombre de tranches s’applique aux nouveaux échéanciers.', fields: [{ name: 'tranch_number', label: 'Nombre de tranches', type: 'number', min: 1, max: 120, required: true }] },
  is_invoice: { mode: 'settings', title: 'Paramètres de facturation', hint: 'La TVA est appliquée aux factures générées.', fields: [{ name: 'invoice_tva', label: 'TVA (%)', type: 'number', min: 0, max: 100, required: true }] },
  rating: { mode: 'settings', title: 'Page d’évaluation', hint: 'Langue de la page envoyée à vos clients.', fields: [{ name: 'rating_lang', label: 'Langue de la page client', choices: [['fr', 'Français'], ['ar', 'Arabe'], ['en', 'Anglais']], required: true }] },
  whats_agent: { mode: 'settings', title: 'Paramètres de l’agent', hint: 'Langue utilisée par l’agent dans ses messages.', fields: [{ name: 'agent_lang', label: 'Langue de l’agent', choices: [['fr', 'Français'], ['ar', 'Arabe'], ['en', 'Anglais']], required: true }] },
  draft_shopify: { mode: 'settings', title: 'Webhook des brouillons', hint: 'Le secret est fourni par Shopify lors de la création du webhook.', fields: [{ name: 'webhook_secret_draft', label: 'Nouveau secret webhook', type: 'password', required: true }] },
  source_ads: { mode: 'record', title: 'Ajouter une source', hint: 'Chaque source identifie l’origine publicitaire de vos commandes.', fields: [{ name: 'name', label: 'Nom de la source', required: true }, { name: 'color', label: 'Couleur', type: 'color', required: true }, { name: 'image', label: 'Image JPG ou PNG (facultatif, 2 Mo maximum)', type: 'file' }] },
  black_list: { mode: 'record', title: 'Ajouter un numéro', hint: 'Les commandes de ces numéros seront signalées.', fields: [{ name: 'phone', label: 'Numéro de téléphone', type: 'tel', required: true }] },
  alert: { mode: 'record', title: 'Nouvelle annonce', hint: 'Diffusée à vos opérateurs selon les destinataires choisis.', fields: [{ name: 'title', label: 'Titre', required: true }, { name: 'content', label: 'Message', type: 'textarea', required: true }, { name: 'type', label: 'Destinataires', required: true, choices: [['both', 'Confirmation et suivi'], ['confirmation', 'Confirmation'], ['suivi', 'Suivi']] }, { name: 'color', label: 'Présentation', required: true, choices: [['success', 'Information'], ['warning', 'Attention'], ['danger', 'Urgent'], ['info', 'Conseil']] }, { name: 'start_date', label: 'Date de début', type: 'date' }, { name: 'end_date', label: 'Date de fin', type: 'date' }] },
  upsell: { mode: 'record', title: 'Nouvelle stratégie', hint: 'Proposez une offre complémentaire au moment de la confirmation.', fields: [{ name: 'name', label: 'Nom de la stratégie', required: true }, { name: 'strategy', label: 'Type', required: true, choices: [['upsell', 'Upsell'], ['downsell', 'Downsell']] }, { name: 'quantity', label: 'Quantité', type: 'number', min: 1, required: true }, { name: 'offer', label: 'Remise', type: 'number', min: 0 }, { name: 'discount_type', label: 'Type de remise', choices: [['percentage', 'Pourcentage'], ['fixed', 'Montant fixe']] }, { name: 'state', label: 'État de l’offre', choices: [['1', 'Active'], ['0', 'Inactive']] }] },
};
const recordTitles: Record<string, string> = { stock_intern: 'Derniers produits', source_ads: 'Sources enregistrées', black_list: 'Numéros enregistrés', alert: 'Annonces', upsell: 'Stratégies' };

function Configuration({ data, extensionKey, storeId, refresh, onSaved }: { data: ExtensionWorkspace; extensionKey: string; storeId: string; refresh: () => Promise<void>; onSaved: (message: string) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [operators, setOperators] = useState(data.choices.operators ?? []);
  const [selectedExpenseCategories, setSelectedExpenseCategories] = useState<number[]>([]);
  const [files, setFiles] = useState<Record<string, string>>({});
  const definition = forms[extensionKey];
  const total = operators.reduce((sum, op) => sum + op.percent, 0);
  const save = async (event: FormEvent<HTMLFormElement>, add = false) => {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setSaving(true); setError('');
    try {
      let payload: unknown = Object.fromEntries(values);
      if (extensionKey === 'source_ads') {
        if (!(values.get('image') as File)?.size) values.delete('image');
        payload = values;
      }
      if (extensionKey === 'dispatch_percent') payload = { operators };
      if (extensionKey === 'expenses') payload = add ? { categories: values.getAll('categories').map(Number) } : { fees: data.records.map((row) => ({ id: row.id, fees: values.get(`fees-${row.id}`) })) };
      if (extensionKey === 'upsell') payload = { ...Object.fromEntries(values), second_products: values.getAll('second_products').map(Number) };
      if (add || definition?.mode === 'record') await workspaceApi.addExtensionRecord(storeId, extensionKey, payload);
      else await workspaceApi.saveExtension(storeId, extensionKey, payload);
      if (add || definition?.mode === 'record' || extensionKey === 'draft_shopify') { form.reset(); setFiles({}); }
      if (extensionKey === 'expenses' && add) setSelectedExpenseCategories([]);
      onSaved('Enregistrement effectué.');
      await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.'); }
    finally { setSaving(false); }
  };
  const disabled = saving || !data.extension.can_manage;
  const isProviderIntegration = ['meta_ads', 'whats_agent'].includes(extensionKey);
  const hasForm = Boolean(definition) || isProviderIntegration || ['black_list', 'dispatch_percent', 'expenses'].includes(extensionKey);
  const showRecords = data.records.length > 0 && extensionKey !== 'expenses';
  if (!hasForm && !showRecords) return null;
  const control = (field: Field) => field.choices
    ? <select name={field.name} defaultValue={String(data.settings[field.name] ?? field.choices[0][0])} required={field.required}>{field.choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    : field.type === 'textarea' ? <textarea name={field.name} required={field.required} rows={4} maxLength={10000} />
      : field.type === 'file' ? <span className="ext-drop"><ImagePlus size={22} /><span>{files[field.name] || 'Choisir une image'}</span><input hidden name={field.name} type="file" accept="image/jpeg,image/png" onChange={(e) => setFiles({ ...files, [field.name]: e.target.files?.[0]?.name || '' })} /></span>
        : <input name={field.name} type={field.type ?? 'text'} required={field.required} min={field.min} max={field.max} step={field.type === 'number' ? 'any' : undefined} maxLength={field.type === 'tel' ? 30 : 255} autoComplete={field.type === 'password' ? 'new-password' : undefined} defaultValue={String(data.settings[field.name] ?? (field.type === 'color' ? '#ff5e00' : ''))} />;
  return <>
    {hasForm && <section className="card ext-panel" id="extension-configuration">
      <p className="ext-stage">Configuration</p>
      <div className="ext-panel-head"><div><h2>{definition?.title || (extensionKey === 'meta_ads' ? 'Connexion Meta Ads' : extensionKey === 'black_list' ? 'Black liste' : extensionKey === 'dispatch_percent' ? 'Répartition des commandes' : 'Dépenses de la boutique')}</h2><p>{definition?.hint || (extensionKey === 'meta_ads' ? 'Connectez le compte publicitaire et la Page Meta utilisés par cette boutique.' : extensionKey === 'dispatch_percent' ? 'Répartissez les nouvelles commandes entre vos opérateurs : le total doit atteindre 100 %.' : extensionKey === 'expenses' ? 'Choisissez vos catégories de frais puis renseignez leurs montants.' : '')}</p></div></div>
      {data.settings.secret_configured === true && <p className="ext-feedback success"><Check size={17} />Un secret est enregistré. Renseignez un nouveau secret uniquement pour le remplacer.</p>}
      {isProviderIntegration && <ProviderConnection data={data} extensionKey={extensionKey} storeId={storeId} refresh={refresh} onSaved={onSaved} />}
      {definition && <form onSubmit={(event) => void save(event)}><fieldset disabled={disabled} className="ext-fields">
        {definition.fields.map((field) => <label key={field.name} className={field.type === 'textarea' || field.type === 'file' ? 'full' : ''}>{field.label}{field.required ? ' *' : ''}{control(field)}</label>)}
        {extensionKey === 'upsell' && <><label>Produit principal<select name="main_product"><option value="">Sans produit principal</option>{data.choices.products?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><fieldset className="ext-checks"><legend>Produits proposés</legend>{data.choices.products?.map((p) => <label key={p.id}><input type="checkbox" name="second_products" value={p.id} />{p.name}</label>)}</fieldset></>}
        <div className="ext-actions"><button className="button primary" disabled={disabled}>{saving ? <><LoaderCircle className="spin" size={17} /> Enregistrement…</> : definition.mode === 'record' ? 'Ajouter' : 'Enregistrer'}</button></div>
      </fieldset></form>}
      {extensionKey === 'black_list' && <form onSubmit={async (event) => {
        event.preventDefault(); if (saving) return; const form = event.currentTarget; const body = new FormData(form); setSaving(true); setError('');
        try { const result = await workspaceApi.importBlacklist(storeId, body); form.reset(); onSaved(`${result.added} numéros ajoutés, ${result.skipped} déjà présents.`); await refresh(); }
        catch (caught) { setError(caught instanceof Error ? caught.message : 'Import impossible.'); } finally { setSaving(false); }
      }}><fieldset disabled={disabled} className="ext-fields"><legend>Importer une liste</legend><label className="full">Fichier Excel ou CSV<input type="file" name="file" required accept=".xlsx,.xls,.csv" /></label><p>Placez les téléphones dans la première colonne, avec une ligne d’en-tête. Maximum 50 numéros et 5 Mo.</p><div className="ext-actions"><button className="button secondary">Importer</button></div></fieldset></form>}
      {extensionKey === 'dispatch_percent' && <form onSubmit={(event) => void save(event)}><fieldset disabled={disabled} className="ext-fields">
        {operators.length ? operators.map((operator) => <div key={operator.user_id} className="ext-operator"><label className="field">{operator.name}<input aria-label={`Pourcentage pour ${operator.name}`} type="number" min={0} max={100} step={1} value={operator.percent} onChange={(e) => setOperators((current) => current.map((op) => op.user_id === operator.user_id ? { ...op, percent: Number(e.target.value) } : op))} /></label><fieldset className="ext-checks"><legend>Statuts concernés</legend>{data.choices.statuses?.map((status) => <label key={status.id}><input type="checkbox" checked={operator.statuses.map(Number).includes(status.id)} onChange={(e) => setOperators((current) => current.map((op) => op.user_id === operator.user_id ? { ...op, statuses: e.target.checked ? [...op.statuses, status.id] : op.statuses.filter((id) => Number(id) !== status.id) } : op))} />{status.title}</label>)}</fieldset></div>) : <p>Affectez des opérateurs de confirmation actifs à cette boutique avant de définir la répartition.</p>}
        <p className="ext-total" role="status">Total : <strong>{total} %</strong> — le total doit être égal à 100 %.</p>
        <div className="ext-actions"><button className="button primary" disabled={disabled || !operators.length || total !== 100}>Enregistrer la répartition</button></div>
      </fieldset></form>}
      {extensionKey === 'expenses' && <><form onSubmit={(event) => void save(event, true)}><fieldset disabled={disabled} className="ext-fields"><fieldset className="ext-checks"><legend>Ajouter des catégories</legend>{data.choices.categories?.length ? data.choices.categories.map((c) => <label key={c.id}><input type="checkbox" name="categories" value={c.id} checked={selectedExpenseCategories.includes(c.id)} onChange={(event) => setSelectedExpenseCategories((current) => event.target.checked ? [...current, c.id] : current.filter((id) => id !== c.id))} />{c.name}</label>) : <p className="hint">Toutes les catégories disponibles sont déjà ajoutées.</p>}</fieldset><div className="ext-actions"><button className="button secondary" disabled={disabled || selectedExpenseCategories.length === 0}>Ajouter les catégories</button></div></fieldset></form>
        {data.records.length > 0 && <form onSubmit={(event) => void save(event)}><fieldset disabled={disabled} className="ext-fields"><legend>Frais</legend>{data.records.map((row) => <label key={`${row.id}-${row.fees}`}>{String(row.name)}<input name={`fees-${row.id}`} type="number" min={0} step="0.01" required defaultValue={String(row.fees ?? 0)} /></label>)}<div className="ext-actions"><button className="button primary">Enregistrer les frais</button></div></fieldset></form>}</>}
      {error && <p className="ext-feedback error" role="alert"><CircleAlert size={18} />{error}</p>}
    </section>}
    {showRecords && <section className="card ext-panel">
      <div className="ext-panel-head"><div><h2>{recordTitles[extensionKey] || 'Enregistrés dans cette boutique'}</h2></div><span className="badge">{data.records.length} / {data.records_pagination?.total ?? data.records.length}</span></div>
      {!hasForm && error && <p className="ext-feedback error" role="alert"><CircleAlert size={18} />{error}</p>}
      <div className="ext-records">{data.records.map((row) => <div className="ext-record" key={row.id}>
        {row.color && /^#[a-fA-F0-9]{6}$/.test(String(row.color)) ? <span className="ext-dot" style={{ background: String(row.color) }} aria-hidden="true" /> : null}
        <strong>{String(row.name ?? row.title ?? row.phone ?? row.id)}</strong>
        {row.quantity !== undefined && <small>Quantité : {String(row.quantity)}</small>}
        {row.source !== undefined && <small>{row.source === 'manual' ? 'Ajout manuel' : 'Import'}</small>}
        {['source_ads', 'black_list', 'alert'].includes(extensionKey) && data.extension.can_manage && <button className="button secondary" disabled={saving} onClick={() => setDeleteId(row.id)}>Supprimer</button>}
      </div>)}</div>
    </section>}
    <ConfirmDialog open={deleteId !== null} danger busy={saving} title="Supprimer cet élément ?" text={<p>Cette action est définitive.</p>} confirmLabel="Confirmer la suppression"
      onCancel={() => setDeleteId(null)}
      onConfirm={async () => { if (deleteId === null) return; setSaving(true); setError(''); try { await workspaceApi.deleteExtensionRecord(storeId, extensionKey, deleteId); setDeleteId(null); onSaved('Élément supprimé.'); await refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Suppression impossible.'); } finally { setSaving(false); } }} />
  </>;
}

function ProviderConnection({ data, extensionKey, storeId, refresh, onSaved }: { data: ExtensionWorkspace; extensionKey: string; storeId: string; refresh: () => Promise<void>; onSaved: (message: string) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const connectUrl = String(data.settings.connect_url ?? '');
  useEffect(() => {
    const backendOrigin = new URL(API_BASE).origin;
    const listener = (event: MessageEvent) => {
      const payload = event.data as { source?: string; extension?: string; project?: string | number; success?: boolean } | null;
      if (event.origin !== backendOrigin || payload?.source !== 'growmax-extension' || payload.extension !== extensionKey || String(payload.project) !== storeId) return;
      setPending(false);
      if (payload.success) { onSaved('Connexion Meta enregistrée.'); void refresh(); }
      else setError('La connexion Meta a échoué ou a été annulée.');
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [extensionKey, onSaved, refresh, storeId]);
  const connect = () => {
    setError('');
    if (!connectUrl) { setError('Le lien de connexion Meta est indisponible. Rechargez la page puis réessayez.'); return; }
    const popup = window.open(connectUrl, `growmax_${extensionKey}`, 'width=900,height=800');
    if (!popup) { setError('La fenêtre Meta a été bloquée. Autorisez les pop-ups puis réessayez.'); return; }
    setPending(true);
    const timer = window.setInterval(() => { if (popup.closed) { window.clearInterval(timer); setPending(false); void refresh(); } }, 1000);
  };
  return <div id="provider-connection">
    {data.extension.state === 'installed' && <p className="ext-feedback success"><Check size={17} />Compte Meta connecté et configuration complète.</p>}
    {error && <p className="ext-feedback error" role="alert"><CircleAlert size={18} />{error}</p>}
    <div className="ext-actions"><button type="button" className="button primary" disabled={pending || !data.extension.can_manage} onClick={connect}>{pending ? <><LoaderCircle className="spin" size={17} /> Connexion…</> : data.extension.state === 'installed' ? 'Reconnecter Meta' : 'Connecter avec Meta'}</button></div>
  </div>;
}
