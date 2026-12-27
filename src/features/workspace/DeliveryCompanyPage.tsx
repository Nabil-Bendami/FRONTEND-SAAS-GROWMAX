import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Copy, Eye, EyeOff, LoaderCircle, MapPin, Plus, ShieldCheck, Truck } from 'lucide-react';
import { Button, EmptyState, PageHeader } from '../../components/ui';
import { WorkspaceLink } from '../../components/WorkspaceLink';
import { useWorkspace } from '../../lib/workspace';
import { deliveryApi, type DeliveryConfiguration, type DeliveryConnection } from '../../lib/deliveryApi';

function ConnectionForm({ data, connection, storeId, companyId, account = false, onSaved, onCancel }: {
  data: DeliveryConfiguration; connection: DeliveryConnection | null; storeId: string; companyId: string;
  account?: boolean; onSaved: (data: DeliveryConfiguration) => void; onCancel?: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(connection?.values || {});
  const [name, setName] = useState(connection?.name || '');
  const [stock, setStock] = useState(connection?.companyStock || false);
  const [autoReturn, setAutoReturn] = useState(connection?.auto_return || false);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [options, setOptions] = useState(data.options);
  const [busy, setBusy] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [error, setError] = useState('');
  const fields = data.fields.filter((field) => !account || !['whatsapp_link', 'business_id', 'platformSource', 'country_code'].includes(field.key));
  async function loadOptions() {
    setLoadingOptions(true); setError('');
    try { const result = await deliveryApi.options(storeId, companyId, values.token || '', account ? connection?.id || undefined : undefined); setOptions({ ...options, ...result.options }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Chargement impossible.'); }
    finally { setLoadingOptions(false); }
  }
  return <form className="connector-form" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const body = { ...values, companyStock: stock, auto_return: autoReturn, ...(account ? { name } : {}) };
      onSaved(account ? await deliveryApi.saveAccount(storeId, companyId, body, connection?.id || undefined) : await deliveryApi.save(storeId, companyId, body));
    } catch (e) { setError(e instanceof Error ? e.message : 'Enregistrement impossible.'); }
    finally { setBusy(false); }
  }}>
    {error && <p className="connector-feedback error" role="alert">{error}</p>}
    <fieldset disabled={busy || !data.can_manage}>
      <div className="form-grid">
        {account && <div className="field full"><label htmlFor="delivery-account-name">Nom du compte *</label><input id="delivery-account-name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></div>}
        {fields.map((field) => {
          const id = `delivery-${account ? 'account-' : ''}${field.key}`;
          const saved = connection?.configured[field.key];
          const choices = options[field.key] || [];
          return <div className={`field ${field.type === 'url' ? 'full' : ''}`} key={field.key}>
            <label htmlFor={id}>{field.label}{field.required && !saved ? ' *' : ''}</label>
            {field.type === 'select' ? <select id={id} required={field.required} value={values[field.key] || ''} onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}>
              <option value="">Choisir…</option>
              {values[field.key] && !choices.some((option) => option.value === values[field.key]) && <option value={values[field.key]}>{values[field.key]}</option>}
              {choices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select> : <div className="connector-secret">
              <input id={id} type={field.secret && !visible[field.key] ? 'password' : field.type === 'url' ? 'url' : 'text'}
                required={field.required && !(field.secret && saved)} maxLength={field.key === 'keyapi' ? 4000 : field.key === 'clientId' ? 200 : 250}
                autoComplete={field.secret ? 'new-password' : 'off'} value={values[field.key] || ''}
                placeholder={field.secret && saved ? 'Identifiant enregistré' : field.type === 'url' ? 'https://chat.whatsapp.com/…' : ''}
                onChange={(e) => setValues({ ...values, [field.key]: e.target.value })} />
              {field.secret && <button type="button" className="icon-btn" aria-label={`${visible[field.key] ? 'Masquer' : 'Afficher'} ${field.label}`} onClick={() => setVisible({ ...visible, [field.key]: !visible[field.key] })}>{visible[field.key] ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
            </div>}
            {field.secret && saved && <small>Enregistré. Laissez vide pour conserver la valeur actuelle.</small>}
          </div>;
        })}
        {data.company.code === 'digylog' && <div className="full"><Button variant="secondary" disabled={loadingOptions} onClick={() => void loadOptions()}>{loadingOptions ? 'Chargement…' : 'Charger les boutiques et lieux de ramassage'}</Button></div>}
      </div>
      {(data.capabilities.stock || data.capabilities.auto_return) && <div className="connector-options">
        <h3>Options de livraison</h3>
        {data.capabilities.stock && <label><input type="checkbox" checked={stock} onChange={(e) => setStock(e.target.checked)} /><span>Utiliser le stock du transporteur</span></label>}
        {data.capabilities.auto_return && <><label><input type="checkbox" checked={autoReturn} disabled={data.auto_return_blocked} onChange={(e) => setAutoReturn(e.target.checked)} /><span>Retour automatique</span></label>{data.auto_return_blocked && <p>Les bons de retour sont actifs sur cette boutique. Désactivez-les avant d’utiliser le retour automatique.</p>}</>}
      </div>}
      {data.can_manage && <div className="connector-form-actions">{onCancel && <Button variant="secondary" onClick={onCancel}>Annuler</Button>}<Button type="submit" disabled={busy || loadingOptions}>{busy ? <><LoaderCircle className="spin" size={18} /> Vérification…</> : <><ShieldCheck size={18} /> Vérifier et enregistrer</>}</Button></div>}
    </fieldset>
  </form>;
}

export function DeliveryCompanyPage() {
  const { storeId = '', store } = useWorkspace();
  const { companyId = '' } = useParams();
  const queryClient = useQueryClient();
  const key = ['delivery-configuration', storeId, companyId];
  const query = useQuery({ queryKey: key, queryFn: () => deliveryApi.get(storeId, companyId), enabled: Boolean(storeId && companyId) });
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [account, setAccount] = useState<DeliveryConnection | 'new' | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [signature, setSignature] = useState('');
  const [cities, setCities] = useState<{ id: string; name: string }[] | null>(null);
  const [citySearch, setCitySearch] = useState('');
  const saved = (result: DeliveryConfiguration, text = 'Configuration enregistrée.') => {
    queryClient.setQueryData(key, result); setVersion((v) => v + 1); setMessage(text); setError(''); setAccount(null); setDeleteId(null); setSignature('');
  };
  async function action(fn: () => Promise<DeliveryConfiguration>, text: string) {
    setBusy(true); setError(''); setMessage('');
    try { saved(await fn(), text); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action impossible.'); }
    finally { setBusy(false); }
  }
  if (query.isPending) return <div className="card accounting-loading"><LoaderCircle className="spin" /> Chargement de la configuration…</div>;
  if (!query.data) return <div className="card"><EmptyState title="Configuration indisponible" text={query.error instanceof Error ? query.error.message : 'Sélectionnez une boutique.'} /><Button onClick={() => void query.refetch()}>Réessayer</Button><WorkspaceLink to="/app/delivery-companies">Retour aux transporteurs</WorkspaceLink></div>;
  const data = query.data;
  return <div className="connector-config-page">
    <WorkspaceLink className="connector-back" to="/app/delivery-companies"><ArrowLeft size={18} /> Sociétés de livraison</WorkspaceLink>
    <PageHeader eyebrow={`LIVRAISON · ${store?.name || ''}`} title={`Configurer ${data.company.name}`} description="Gérez la connexion et les options de livraison de votre boutique." />
    {message && <p className="connector-feedback success" role="status"><Check size={18} />{message}</p>}
    {error && <p className="connector-feedback error" role="alert">{error}</p>}
    <div className="connector-config-layout">
      <section className="card connector-main">
        <div className="connector-section-head"><div><h2>Connexion {data.company.name}</h2><p>Renseignez les identifiants fournis par votre transporteur.</p></div><span className={`badge ${data.connected ? 'success' : 'warning'}`}>{data.connected ? 'Connectée' : 'Non connectée'}</span></div>
        {!data.supported ? <EmptyState title="Connecteur indisponible" text="Cette société figure au catalogue, mais son connecteur de configuration n’est pas encore disponible." />
          : <ConnectionForm key={`${storeId}-${companyId}-${version}`} data={data} connection={data.connection} storeId={storeId} companyId={companyId} onSaved={saved} />}
        {!data.can_manage && <p>Seul un administrateur peut modifier cette configuration.</p>}
      </section>
      <aside className="card connector-summary">
        <div className="connector-logo">{data.company.logo_url ? <img src={data.company.logo_url} alt={data.company.name} /> : <Truck size={44} />}</div>
        <h2>{data.company.name}</h2><p>{store?.name}</p>
        <div className="connector-summary-note"><ShieldCheck size={22} /><p>La connexion est vérifiée par le transporteur avant l’enregistrement.</p></div>
        {data.connected && data.can_manage && <div className="connector-disconnect">
          {confirmDisconnect ? <><p>Déconnecter {data.company.name} et supprimer ses comptes associés de cette boutique ?</p><Button variant="secondary" disabled={busy} onClick={() => setConfirmDisconnect(false)}>Annuler</Button><Button disabled={busy} onClick={() => void action(async () => { const result = await deliveryApi.disconnect(storeId, companyId); setConfirmDisconnect(false); setCities(null); return result; }, 'Transporteur déconnecté.')}>Confirmer la déconnexion</Button></>
            : <Button variant="secondary" onClick={() => setConfirmDisconnect(true)}>Déconnecter le transporteur</Button>}
        </div>}
      </aside>
    </div>
    {data.capabilities.webhook && <section className="card connector-panel">
      <div className="connector-section-head"><div><h2>Suivi automatique des livraisons</h2><p>Ajoutez cette URL webhook dans votre espace {data.company.name} pour recevoir les changements de statut.</p></div><span className={`badge ${data.webhook.configured ? 'success' : 'warning'}`}>{data.webhook.configured ? 'Configuration déclarée' : 'À configurer'}</span></div>
      {data.webhook.url ? <div className="connector-webhook"><input aria-label="URL webhook" value={data.webhook.url} readOnly /><Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(data.webhook.url!); setMessage('URL copiée.'); } catch { setError('Copie impossible. Sélectionnez et copiez l’URL.'); } }}><Copy size={17} /> Copier</Button></div> : <p>L’URL webhook de cette boutique n’est pas encore disponible.</p>}
      {data.can_manage && data.connected && <Button variant="secondary" disabled={busy || !data.webhook.url} onClick={() => void action(() => deliveryApi.webhook(storeId, companyId, { configured: !data.webhook.configured }), 'État du webhook enregistré.')}>{data.webhook.configured ? 'Marquer comme non configuré' : 'J’ai configuré le webhook'}</Button>}
      {data.capabilities.signature && data.connected && data.can_manage && <form className="connector-signature" onSubmit={(e) => { e.preventDefault(); void action(() => deliveryApi.webhook(storeId, companyId, { signature }), 'Signature enregistrée.'); }}><label htmlFor="webhook-signature">Signature du webhook</label><input id="webhook-signature" type="password" autoComplete="new-password" required value={signature} onChange={(e) => setSignature(e.target.value)} placeholder={data.webhook.signature_configured ? 'Signature enregistrée' : ''} /><Button type="submit" disabled={busy}>Enregistrer la signature</Button></form>}
    </section>}
    {data.connected && data.capabilities.multi && <section className="card connector-panel">
      <div className="connector-section-head"><div><h2>Comptes de livraison</h2><p>Ajoutez et gérez vos comptes {data.company.name} pour cette boutique.</p></div>{data.can_manage && <label className="connector-toggle"><input type="checkbox" checked={data.multi_enabled} disabled={busy} onChange={(e) => void action(() => deliveryApi.multi(storeId, companyId, e.target.checked), 'Mode multi-comptes enregistré.')} />Activer les comptes multiples</label>}</div>
      {data.accounts.length === 0 ? <p>Aucun compte supplémentaire.</p> : <div className="connector-accounts">{data.accounts.map((item) => <div className="connector-account" key={item.id}><strong>{item.name}</strong>{data.can_manage && <div className="row"><Button variant="secondary" disabled={busy} onClick={() => setAccount(item)}>Modifier {item.name}</Button>{deleteId === item.id ? <><Button disabled={busy} onClick={() => void action(() => deliveryApi.deleteAccount(storeId, companyId, item.id!), 'Compte supprimé.')}>Confirmer la suppression</Button><Button variant="secondary" onClick={() => setDeleteId(null)}>Annuler</Button></> : <Button variant="secondary" disabled={busy} onClick={() => setDeleteId(item.id)}>Supprimer {item.name}</Button>}</div>}</div>)}</div>}
      {data.can_manage && !account && <Button variant="secondary" onClick={() => setAccount('new')}><Plus size={18} /> Ajouter un compte</Button>}
      {account && <div className="connector-account-editor"><h3>{account === 'new' ? 'Nouveau compte' : `Modifier ${account.name}`}</h3><ConnectionForm key={account === 'new' ? 'new' : account.id} account data={data} connection={account === 'new' ? null : account} storeId={storeId} companyId={companyId} onSaved={saved} onCancel={() => setAccount(null)} /></div>}
    </section>}
    {data.connected && <section className="card connector-panel"><div className="connector-section-head"><div><h2>Villes desservies</h2><p>Consultez les villes disponibles auprès de {data.company.name}.</p></div><Button variant="secondary" disabled={busy} onClick={async () => {
      setBusy(true); setError(''); try { setCities((await deliveryApi.cities(storeId, companyId)).cities); } catch (e) { setError(e instanceof Error ? e.message : 'Chargement impossible.'); } finally { setBusy(false); }
    }}><MapPin size={18} />{busy ? 'Chargement…' : 'Charger les villes'}</Button></div>
      {cities && <><input aria-label="Rechercher une ville" placeholder="Rechercher une ville…" value={citySearch} onChange={(e) => setCitySearch(e.target.value)} /><div className="connector-cities">{cities.length === 0 ? <p>Aucune ville retournée par le transporteur.</p> : <table><thead><tr><th>Code</th><th>Ville</th></tr></thead><tbody>{cities.filter((city) => `${city.id} ${city.name}`.toLocaleLowerCase().includes(citySearch.toLocaleLowerCase())).map((city, index) => <tr key={`${city.id}-${index}`}><td>{city.id}</td><td>{city.name}</td></tr>)}</tbody></table>}</div></>}
    </section>}
  </div>;
}
