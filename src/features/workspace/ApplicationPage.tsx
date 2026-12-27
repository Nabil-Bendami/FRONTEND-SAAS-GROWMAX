import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Copy, ExternalLink, Eye, EyeOff, FileSpreadsheet, GripVertical, KeyRound, Layers3, LoaderCircle, Pencil, PlugZap, Plus, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react';
import { Button, EmptyState, PageHeader } from '../../components/ui';
import { WorkspaceLink } from '../../components/WorkspaceLink';
import { useWorkspace } from '../../lib/workspace';
import { applicationApi, type ApplicationConfiguration } from '../../lib/applicationApi';

function CredentialsForm({ data, storeId, applicationKey, onSaved }: {
  data: ApplicationConfiguration; storeId: string; applicationKey: string; onSaved: (data: ApplicationConfiguration) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(data.connection.values);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <form className="connector-form" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try { onSaved(await applicationApi.save(storeId, applicationKey, values)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Enregistrement impossible.'); }
    finally { setBusy(false); }
  }}>
    {error && <p className="connector-feedback error" role="alert">{error}</p>}
    <fieldset disabled={busy || !data.can_manage || !data.active}>
      <div className="form-grid">
        {data.fields.map((field) => {
          const id = `app-${field.key}`;
          const saved = data.connection.configured[field.key];
          return <div className="field" key={field.key}>
            <label htmlFor={id}>{field.label}{field.required && !saved ? ' *' : ''}</label>
            <div className="connector-secret">
              <input id={id} type={field.secret && !visible[field.key] ? 'password' : field.type === 'url' ? 'url' : 'text'}
                required={field.required && !(field.secret && saved)} maxLength={4000}
                autoComplete={field.secret ? 'new-password' : 'off'} value={values[field.key] || ''}
                placeholder={field.secret && saved ? 'Identifiant enregistré' : ''}
                onChange={(e) => setValues({ ...values, [field.key]: e.target.value })} />
              {field.secret && <button type="button" className="icon-btn" aria-label={`${visible[field.key] ? 'Masquer' : 'Afficher'} ${field.label}`} onClick={() => setVisible({ ...visible, [field.key]: !visible[field.key] })}>{visible[field.key] ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
            </div>
            {field.secret && saved && <small>Enregistré. Laissez vide pour conserver la valeur actuelle.</small>}
          </div>;
        })}
      </div>
      {data.can_manage && <div className="connector-form-actions"><Button type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={18} /> Vérification…</> : <><ShieldCheck size={18} /> Vérifier et enregistrer</>}</Button></div>}
    </fieldset>
  </form>;
}

function CopyRow({ label, url, onCopied, onFailed }: { label: string; url: string; onCopied: () => void; onFailed: () => void }) {
  return <div>
    <label htmlFor={`hook-${label}`}>{label}</label>
    <div className="connector-webhook">
      <input id={`hook-${label}`} value={url} readOnly />
      <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(url); onCopied(); } catch { onFailed(); } }}><Copy size={17} /> Copier</Button>
    </div>
  </div>;
}

function SheetsForm({ data, storeId, onSaved, onRefresh }: { data: ApplicationConfiguration; storeId: string; onSaved: (data: ApplicationConfiguration, text?: string) => void; onRefresh: () => Promise<void> }) {
  const config = data.sheet_configuration!;
  const defaultFields = config.fields.filter((field) => !['confirmed_status', 'delivery_status'].includes(field.key)).map((field) => field.key);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [fields, setFields] = useState(defaultFields);
  const [editing, setEditing] = useState<number | null>(null);
  const [open, setOpen] = useState(config.sheets.length === 0);
  const [step, setStep] = useState<1 | 2>(1);
  const [dragged, setDragged] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const available = config.fields.filter((field) => !fields.includes(field.key));
  const reset = () => { setName(''); setUrl(''); setFields(defaultFields); setEditing(null); setOpen(false); setStep(1); setError(''); };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= fields.length || from === to) return;
    const next = [...fields]; const [field] = next.splice(from, 1); next.splice(to, 0, field); setFields(next);
  };
  const begin = () => { setName(''); setUrl(''); setFields(defaultFields); setEditing(null); setStep(1); setOpen(true); setError(''); };
  const edit = (sheet: typeof config.sheets[number]) => { setEditing(sheet.id); setName(sheet.name); setUrl(sheet.url); setFields(sheet.fields); setStep(1); setOpen(true); setError(''); };
  return <div className="sheet-configuration">
    <div className="sheet-workspace-head"><div><h2>Sheets du projet</h2><p><strong>{config.sheets.length} / 3</strong> Sheets utilisés</p></div>{data.can_manage && <Button disabled={busy || config.sheets.length >= 3} onClick={begin}><Plus size={17} /> Nouveau Sheet</Button>}</div>
    {open && <form className="connector-form sheet-wizard" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError('');
      try {
        const result = editing === null
          ? await applicationApi.addSheet(storeId, { name, url, fields })
          : await applicationApi.updateSheet(storeId, editing, { name, url, fields });
        onSaved(result, editing === null ? 'Google Sheet configurée.' : 'Configuration de la feuille mise à jour.');
        reset();
      } catch (e) { setError(e instanceof Error ? e.message : 'Configuration impossible.'); }
      finally { setBusy(false); }
    }}>
      <div className="sheet-wizard-top"><p><span>Applications</span> / Google Sheet</p><ol><li className={step === 1 ? 'active' : 'done'}><i>{step === 1 ? '1' : <Check size={13} />}</i> Mapping des colonnes</li><li className={step === 2 ? 'active' : ''}><i>2</i> Configuration du Sheet</li></ol></div>
      {error && <p className="connector-feedback error" role="alert">{error}</p>}
      <fieldset disabled={busy || !data.can_manage}>
        {step === 1 ? <div className="sheet-mapping">
          <div className="sheet-mapping-title"><div><h3>En-tête</h3><p>Organisez l’ordre des colonnes selon l’agencement de votre Google Sheet.</p></div><span>{fields.length} champs sélectionnés</span></div>
          <div className="sheet-mapping-grid">
            <section><h4>Champs disponibles</h4><div className={`sheet-field-pool ${available.length ? '' : 'empty'}`}>{available.length ? available.map((field) => <button type="button" key={field.key} onClick={() => setFields([...fields, field.key])}><Plus size={15} /><span>{field.label}</span></button>) : <div><Layers3 size={25} /><strong>Aucun champ restant</strong><small>Tous les champs sont actuellement sélectionnés.</small></div>}</div></section>
            <section><h4>Colonnes sélectionnées</h4><div className="sheet-selected-fields">{fields.map((key, index) => { const field = config.fields.find((item) => item.key === key); return <div key={`${key}-${index}`} draggable onDragStart={() => setDragged(index)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragged !== null) move(dragged, index); setDragged(null); }}><span className="sheet-field-number">{index + 1}</span><GripVertical size={17} /><strong>{field?.label || key}</strong><span className="sheet-field-controls"><button type="button" aria-label={`Monter ${field?.label}`} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={14} /></button><button type="button" aria-label={`Descendre ${field?.label}`} disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={14} /></button><button type="button" aria-label={`Retirer ${field?.label}`} onClick={() => setFields(fields.filter((_, position) => position !== index))}><X size={15} /></button></span></div>})}</div></section>
          </div>
        </div> : <div className="sheet-details-step">
          <div className="connector-summary-note"><ShieldCheck size={22} /><p>Partagez la feuille en modification avec <strong>{config.service_account_email}</strong> avant de l’enregistrer.</p></div>
          <div className="form-grid"><div className="field"><label htmlFor="sheet-name">Nom du Sheet *</label><input id="sheet-name" required maxLength={120} value={name} placeholder="Commandes Maroc" onChange={(e) => setName(e.target.value)} /></div><div className="field"><label htmlFor="sheet-url">URL Google Sheets *</label><input id="sheet-url" type="url" required value={url} placeholder="https://docs.google.com/spreadsheets/d/..." onChange={(e) => setUrl(e.target.value)} /></div></div>
          <div className="sheet-columns-summary"><FileSpreadsheet size={20} /><span><strong>{fields.length} colonnes</strong>{fields.map((key) => config.fields.find((item) => item.key === key)?.label || key).join(' · ')}</span></div>
        </div>}
        <div className="sheet-wizard-actions"><Button variant="secondary" onClick={reset}>Annuler</Button>{step === 1 ? <Button disabled={fields.length === 0} onClick={() => setStep(2)}>Continuer <ArrowRight size={16} /></Button> : <><Button variant="secondary" onClick={() => setStep(1)}><ArrowLeft size={16} /> Retour</Button><Button type="submit" disabled={!name.trim() || !url.trim()}>{busy ? <LoaderCircle className="spin" size={18} /> : <Check size={18} />} {editing === null ? 'Créer le Sheet' : 'Enregistrer'}</Button></>}</div>
      </fieldset>
    </form>}
    {config.sheets.length > 0 && <div className="sheet-connections">{config.sheets.map((sheet) => <article className="sheet-connection" key={sheet.id}>
      <FileSpreadsheet size={27} /><div><strong>{sheet.name}</strong><a href={sheet.url} target="_blank" rel="noreferrer">{sheet.url}<ExternalLink size={13} /></a><small>Dernière ligne synchronisée : {sheet.last_row}</small></div><span className="badge success">{sheet.fields.length} colonnes</span>
      {data.can_manage && <div className="row"><Button variant="secondary" disabled={busy} onClick={() => void onRefresh()}><RefreshCw size={16} /> Actualiser</Button><Button variant="secondary" disabled={busy} onClick={() => edit(sheet)}><Pencil size={16} /> Modifier</Button><Button className="sheet-delete" variant="secondary" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { onSaved(await applicationApi.deleteSheet(storeId, sheet.id), 'Feuille supprimée.'); } catch (e) { setError(e instanceof Error ? e.message : 'Suppression impossible.'); } finally { setBusy(false); } }}><Trash2 size={16} /> Supprimer</Button></div>}
    </article>)}</div>}
  </div>;
}

export function ApplicationPage() {
  const { storeId = '', store } = useWorkspace();
  const { applicationKey = '' } = useParams();
  const queryClient = useQueryClient();
  const key = ['application-configuration', storeId, applicationKey];
  const query = useQuery({ queryKey: key, queryFn: () => applicationApi.get(storeId, applicationKey), enabled: Boolean(storeId && applicationKey) });
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [authorization, setAuthorization] = useState('');
  const saved = (result: ApplicationConfiguration, text = 'Connexion vérifiée et enregistrée.') => {
    queryClient.setQueryData(key, result); setVersion((v) => v + 1); setError('');
    setAuthorization(result.authorization_url || '');
    setMessage(result.authorization_url ? 'Identifiants enregistrés. Autorisez GrowMax sur votre compte pour terminer la connexion.' : text);
  };
  async function action(fn: () => Promise<ApplicationConfiguration>, text: string) {
    setBusy(true); setError(''); setMessage('');
    try { saved(await fn(), text); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action impossible.'); }
    finally { setBusy(false); }
  }
  if (query.isPending) return <div className="card accounting-loading"><LoaderCircle className="spin" /> Chargement de la configuration…</div>;
  if (!query.data) return <div className="card"><EmptyState title="Configuration indisponible" text={query.error instanceof Error ? query.error.message : 'Sélectionnez une boutique.'} /><Button onClick={() => void query.refetch()}>Réessayer</Button><WorkspaceLink to="/app/applications">Retour aux applications</WorkspaceLink></div>;
  const data = query.data;
  const copied = () => { setMessage('URL copiée.'); setError(''); };
  const copyFailed = () => { setError('Copie impossible. Sélectionnez et copiez l’URL.'); setMessage(''); };
  if (data.sheet_configuration) return <div className="connector-config-page sheet-page">
    <WorkspaceLink className="connector-back" to="/app/applications"><ArrowLeft size={18} /> Applications / Google Sheet</WorkspaceLink>
    <section className="card sheet-app-hero"><div className="sheet-app-logo">{data.application.logo_url ? <img src={data.application.logo_url} alt="Google Sheet" /> : <FileSpreadsheet size={42} />}</div><div><span>{data.active ? 'APPLICATION AUTORISÉE' : 'APPLICATION DÉSACTIVÉE'}</span><h1>Google Sheet</h1><p>{data.application.description}</p></div>{data.active && data.can_manage && <Button variant="secondary" disabled={busy} onClick={() => void action(() => applicationApi.activate(storeId, applicationKey, false), 'Application désactivée.')}>Désactiver</Button>}</section>
    {message && <p className="connector-feedback success" role="status"><Check size={18} />{message}</p>}
    {error && <p className="connector-feedback error" role="alert">{error}</p>}
    <section className="card sheet-project-card">{data.active
      ? <SheetsForm data={data} storeId={storeId} onSaved={saved} onRefresh={async () => { const refreshed = await query.refetch(); if (refreshed.data) saved(refreshed.data, 'État de synchronisation actualisé.'); }} />
      : <EmptyState title="Application désactivée" text="Activez Google Sheet pour cette boutique avant de configurer vos feuilles." action={data.can_manage ? <Button disabled={busy} onClick={() => void action(() => applicationApi.activate(storeId, applicationKey, true), 'Application activée.')}><Plus size={17} /> Activer l’application</Button> : undefined} />}
    </section>
  </div>;
  return <div className="connector-config-page">
    <WorkspaceLink className="connector-back" to="/app/applications"><ArrowLeft size={18} /> Applications</WorkspaceLink>
    <PageHeader eyebrow={`CONNEXIONS · ${store?.name || ''}`} title={`Configurer ${data.application.name}`} description={data.application.description} />
    {message && <p className="connector-feedback success" role="status"><Check size={18} />{message}</p>}
    {error && <p className="connector-feedback error" role="alert">{error}</p>}
    <div className="connector-config-layout">
      <section className="card connector-main">
        <div className="connector-section-head"><div><h2>Connexion {data.application.name}</h2><p>Renseignez les identifiants fournis par {data.application.name}.</p></div><span className={`badge ${data.connected ? 'success' : 'warning'}`}>{data.connected ? 'Connectée' : 'Non connectée'}</span></div>
        {!data.active ? <EmptyState title="Application désactivée" text="Activez cette application pour cette boutique avant de la configurer." action={data.can_manage ? <Button disabled={busy} onClick={() => void action(() => applicationApi.activate(storeId, applicationKey, true), 'Application activée.')}><Plus size={17} /> Activer l’application</Button> : <p>Seul un administrateur peut activer cette application.</p>} />
          : data.sheet_configuration ? <SheetsForm data={data} storeId={storeId} onSaved={saved} onRefresh={async () => { await query.refetch(); }} />
          : !data.supported ? <EmptyState title="Configuration dédiée" text="Cette application se configure feuille par feuille depuis son écran dédié." />
            : data.fields.length === 0 ? <p>Cette application ne demande pas d’identifiants : générez sa clé API et déclarez les URLs ci-dessous.</p>
              : <CredentialsForm key={`${storeId}-${applicationKey}-${version}`} data={data} storeId={storeId} applicationKey={applicationKey} onSaved={saved} />}
        {authorization && <div className="connector-oauth"><p>Terminez l’autorisation sur {data.application.name} pour recevoir vos commandes.</p><a className="button" href={authorization} target="_blank" rel="noreferrer">Autoriser GrowMax sur {data.application.name}<ExternalLink size={16} /></a></div>}
        {!data.can_manage && <p>Seul un administrateur peut modifier cette configuration.</p>}
      </section>
      <aside className="card connector-summary">
        <div className="connector-logo">{data.application.logo_url ? <img src={data.application.logo_url} alt={data.application.name} /> : <PlugZap size={44} />}</div>
        <h2>{data.application.name}</h2><p>{store?.name}</p>
        <div className="connector-summary-note"><ShieldCheck size={22} /><p>{data.verification ? 'Les identifiants sont vérifiés auprès du fournisseur avant l’enregistrement.' : 'Vos identifiants sont enregistrés sur cette boutique uniquement.'}</p></div>
        {data.connected && data.can_manage && data.supported && !data.sheet_configuration && <div className="connector-disconnect">
          {confirmDisconnect ? <><p>Déconnecter {data.application.name} et effacer ses identifiants de cette boutique ?</p><Button variant="secondary" disabled={busy} onClick={() => setConfirmDisconnect(false)}>Annuler</Button><Button disabled={busy} onClick={() => void action(async () => { const result = await applicationApi.disconnect(storeId, applicationKey); setConfirmDisconnect(false); setAuthorization(''); return result; }, 'Application déconnectée.')}>Confirmer la déconnexion</Button></>
            : <Button variant="secondary" onClick={() => setConfirmDisconnect(true)}>Déconnecter l’application</Button>}
        </div>}
        {data.active && data.can_manage && (!data.connected || data.sheet_configuration) && <div className="connector-disconnect"><Button variant="secondary" disabled={busy} onClick={() => void action(() => applicationApi.activate(storeId, applicationKey, false), 'Application désactivée.')}>Désactiver l’application</Button></div>}
      </aside>
    </div>
    {data.api_key && <section className="card connector-panel">
      <div className="connector-section-head"><div><h2>{data.api_key.label}</h2><p>Renseignez cette clé dans {data.application.name} pour authentifier les commandes reçues.</p></div><span className={`badge ${data.api_key.configured ? 'success' : 'warning'}`}>{data.api_key.configured ? 'Générée' : 'À générer'}</span></div>
      {data.api_key.value
        ? <CopyRow label={data.api_key.label} url={data.api_key.value} onCopied={() => { setMessage('Clé copiée.'); setError(''); }} onFailed={() => { setError('Copie impossible. Sélectionnez et copiez la clé.'); setMessage(''); }} />
        : <p>Aucune clé générée pour cette boutique.</p>}
      {data.can_manage && data.active && <div className="connector-form-actions"><Button variant="secondary" disabled={busy} onClick={() => void action(() => applicationApi.generateKey(storeId, applicationKey), 'Nouvelle clé API générée.')}><KeyRound size={18} />{data.api_key.configured ? 'Régénérer la clé' : 'Générer la clé'}</Button></div>}
      {data.api_key.configured && <small>La régénération invalide immédiatement la clé précédente.</small>}
    </section>}
    {(data.webhooks.length > 0 || data.redirect_url) && <section className="card connector-panel">
      <div className="connector-section-head"><div><h2>URLs à déclarer</h2><p>Copiez ces URLs dans votre espace {data.application.name} pour recevoir les commandes.</p></div></div>
      <div className="connector-hooks">
        {data.redirect_url && <CopyRow label="URL de redirection" url={data.redirect_url} onCopied={copied} onFailed={copyFailed} />}
        {data.webhooks.map((hook) => <CopyRow key={hook.label} label={hook.label} url={hook.url} onCopied={copied} onFailed={copyFailed} />)}
      </div>
    </section>}
  </div>;
}
