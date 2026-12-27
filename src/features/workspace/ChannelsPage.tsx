import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Copy, Info, LoaderCircle, MessageSquareText, Plus, RefreshCw, Send, Settings2, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, PageHeader, Toast } from '../../components/ui';
import { WorkspaceLink } from '../../components/WorkspaceLink';
import { useWorkspace } from '../../lib/workspace';
import { API_BASE } from '../../lib/apiClient';
import { channelCopy, channelIdentity, channelsApi, inboxApi, whatsAppTemplatesApi, type ChannelKey, type ChannelsOverview, type ChannelStatus, type InboxConversation, type WhatsAppTemplate, type WhatsAppTemplateInput } from '../../lib/channelsApi';
import '../../styles/extensions.css';
import '../../styles/channels.css';

const CHANNELS: ChannelKey[] = ['whatsapp', 'instagram', 'messenger'];
const isChannel = (value: string): value is ChannelKey => (CHANNELS as string[]).includes(value);

/** Brand marks (lucide ships no social logos). */
function BrandIcon({ channel, size = 26 }: { channel: ChannelKey; size?: number }) {
  if (channel === 'whatsapp') return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 1 1-4.2 15.3l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 0 1 12 3.8Zm-3 4.3c-.2 0-.5 0-.7.3-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.2 5 4.4 2.5 1 3 .8 3.5.7.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4l-.5-.3-2.1-1c-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.6 8.6 0 0 1-2.5-1.6 9.4 9.4 0 0 1-1.7-2.2c-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.5l-1-2.3c-.2-.6-.5-.5-.6-.5H9Z" /></svg>;
  if (channel === 'instagram') return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r="0.9" fill="currentColor" stroke="none" /></svg>;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.5 2 2 6.1 2 11.3c0 2.9 1.4 5.5 3.7 7.2V22l3.4-1.9c.9.3 1.9.4 2.9.4 5.5 0 10-4.1 10-9.3S17.5 2 12 2Zm1 12.5-2.6-2.7-5 2.7 5.5-5.8 2.6 2.7 4.9-2.7L13 14.5Z" /></svg>;
}

function ChannelBadge({ channel }: { channel: ChannelStatus }) {
  const identity = channelIdentity(channel);
  return <span className={`ext-status ${channel.connected ? 'installed' : 'disabled'} ch-badge`}>{channel.connected ? `Connecté${identity ? ` — ${identity}` : ''}` : 'Non connecté'}</span>;
}

/**
 * Same flow as the legacy screens: the Meta dialog opens in a popup; the callback either
 * posts a message back (SPA) or the popup simply closes, in which case statuses are re-read.
 */
function useChannelConnect(storeId: string, onResult: (channel: ChannelKey, success: boolean | null) => void) {
  const [pending, setPending] = useState<ChannelKey | null>(null);
  const [error, setError] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const done = useRef(false);
  const result = useRef(onResult);
  useEffect(() => { result.current = onResult; });
  const finish = useCallback((channel: ChannelKey, success: boolean | null) => {
    if (done.current) return;
    done.current = true;
    window.clearInterval(timer.current);
    setPending(null);
    result.current(channel, success);
  }, []);
  useEffect(() => {
    const backendOrigin = new URL(API_BASE).origin;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; channel?: string; project?: number | string; success?: boolean } | null;
      if (event.origin !== backendOrigin || !data || data.source !== 'growmax-channels' || String(data.project) !== storeId || !isChannel(String(data.channel))) return;
      finish(data.channel as ChannelKey, Boolean(data.success));
    };
    window.addEventListener('message', onMessage);
    return () => { window.removeEventListener('message', onMessage); window.clearInterval(timer.current); };
  }, [storeId, finish]);
  const start = async (channel: ChannelKey) => {
    if (pending) return;
    setPending(channel); setError(''); done.current = false;
    // Opened synchronously from the click so popup blockers let it through; it is pointed at Meta once the URL is known.
    const popup = window.open('', 'growmax_channel', 'width=900,height=800');
    if (!popup) { setPending(null); setError('Votre navigateur a bloqué la fenêtre de connexion. Autorisez les fenêtres pop-up pour ce site puis réessayez.'); return; }
    try { popup.location.href = (await channelsApi.connectUrl(storeId, channel)).url; }
    catch (caught) { popup.close(); setPending(null); setError(caught instanceof Error ? caught.message : 'Connexion impossible.'); return; }
    timer.current = window.setInterval(() => { if (popup.closed) finish(channel, null); }, 1000);
  };
  return { pending, error, start };
}

function useChannels(storeId: string) {
  return useQuery({ queryKey: ['messaging-channels', storeId], queryFn: () => channelsApi.list(storeId), enabled: Boolean(storeId), refetchOnWindowFocus: 'always' });
}

export function ChannelsPage() {
  const { storeId = '', store } = useWorkspace();
  const queryClient = useQueryClient();
  const query = useChannels(storeId);
  const [toast, setToast] = useState('');
  const [tone, setTone] = useState<'success' | 'error'>('success');
  const connect = useChannelConnect(storeId, async (channel, success) => {
    const before = query.data?.channels.find((item) => item.key === channel)?.connected;
    const fresh = await queryClient.fetchQuery({ queryKey: ['messaging-channels', storeId], queryFn: () => channelsApi.list(storeId), staleTime: 0 });
    const now = fresh.channels.find((item) => item.key === channel)?.connected;
    if (success === true || (success === null && now && !before)) { setTone('success'); setToast(channelCopy[channel].connectedToast); }
    else if (success === false) { setTone('error'); setToast(channelCopy[channel].failedToast); }
  });
  if (query.isPending) return <div className="card accounting-loading" role="status"><LoaderCircle className="spin" /> Chargement des canaux…</div>;
  if (!query.data) return <div className="card"><EmptyState title="Canaux indisponibles" text={query.error instanceof Error ? query.error.message : 'Activez GrowMax Connect pour cette boutique.'} action={<WorkspaceLink className="button primary" to="/app/extensions/whatsapp_cloud">Ouvrir l’extension</WorkspaceLink>} /></div>;
  const data = query.data;
  const anyConnected = data.channels.some((channel) => channel.connected);
  return <div className="ext-page ch-page">
    <WorkspaceLink className="ext-back" to="/app/extensions"><ArrowLeft size={17} /> Toutes les extensions</WorkspaceLink>
    <div className="ext-head">
      <PageHeader eyebrow="Extension · Messagerie" title="Canaux" description={`Connectez WhatsApp, Instagram et Messenger à la boîte de réception de ${store?.name || 'votre boutique'}.`} />
      <div className="ext-head-side"><WorkspaceLink className="button secondary" to="/app/extensions/whatsapp_cloud"><Settings2 size={17} /> Paramètres</WorkspaceLink></div>
    </div>
    {connect.error && <p className="ext-feedback error" role="alert"><CircleAlert size={18} />{connect.error}</p>}
    {anyConnected && <section className="card ch-inbox">
      <span className="ch-inbox-icon"><MessageSquareText size={26} /></span>
      <div className="ch-inbox-text">
        <strong>Accéder à la boîte de réception{data.unassigned > 0 && <span className="ch-unassigned">{data.unassigned} non attribué{data.unassigned > 1 ? 's' : ''}</span>}</strong>
        <p>Répondez aux conversations WhatsApp et Instagram depuis un seul endroit.</p>
      </div>
      <WorkspaceLink className="button primary" to="/app/channels/inbox">Accéder à la boîte de réception <ArrowRight size={16} /></WorkspaceLink>
    </section>}
    <p className="ch-heading">Canaux</p>
    <section className="ch-grid" aria-label="Canaux de messagerie">{data.channels.map((channel) => <article className={`card ch-card ${channel.key}`} key={channel.key} id={`channel-${channel.key}`}>
      <span className={`ch-icon ${channel.key}`}><BrandIcon channel={channel.key} /></span>
      <div className="ch-meta">
        <strong>{channelCopy[channel.key].name}</strong>
        <ChannelBadge channel={channel} />
      </div>
      {channel.connected || !data.can_manage
        ? <WorkspaceLink className="button secondary" to={`/app/channels/${channel.key}`}>{channel.connected ? 'Gérer' : 'Voir'} <ArrowRight size={16} /></WorkspaceLink>
        : <Button disabled={connect.pending !== null} onClick={() => void connect.start(channel.key)}>{connect.pending === channel.key ? <><LoaderCircle className="spin" size={16} /> Connexion…</> : <>Connecter <ArrowRight size={16} /></>}</Button>}
    </article>)}</section>
    {!data.can_manage && <p className="ch-hint">Seul un administrateur peut connecter ou déconnecter un canal.</p>}
    <Toast message={toast} tone={tone} onClose={() => setToast('')} />
  </div>;
}

export function ChannelPage() {
  const { storeId = '' } = useWorkspace();
  const { channel: channelParam = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useChannels(storeId);
  const key = isChannel(channelParam) ? channelParam : null;
  const copy = key ? channelCopy[key] : null;
  // Fallback return of the Meta callback when the popup lost its opener: …/channels/{key}?connected=1|0
  const [returned] = useState(() => new URLSearchParams(location.search).get('connected'));
  const [toast, setToast] = useState(() => !copy || returned === null ? '' : returned === '1' ? copy.connectedToast : copy.failedToast);
  const [tone, setTone] = useState<'success' | 'error'>(() => returned === '0' ? 'error' : 'success');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const refresh = (next?: ChannelsOverview) => next ? queryClient.setQueryData(['messaging-channels', storeId], next) : queryClient.invalidateQueries({ queryKey: ['messaging-channels', storeId] });
  const announce = useCallback((success: boolean) => {
    if (!copy) return;
    setTone(success ? 'success' : 'error'); setToast(success ? copy.connectedToast : copy.failedToast);
  }, [copy]);
  const connect = useChannelConnect(storeId, async (_channel, success) => {
    const before = query.data?.channels.find((item) => item.key === key)?.connected;
    const fresh = await queryClient.fetchQuery({ queryKey: ['messaging-channels', storeId], queryFn: () => channelsApi.list(storeId), staleTime: 0 });
    const now = fresh.channels.find((item) => item.key === key)?.connected;
    if (success === true || (success === null && now && !before)) announce(true);
    else if (success === false) announce(false);
  });
  useEffect(() => {
    if (returned === null) return;
    void queryClient.invalidateQueries({ queryKey: ['messaging-channels', storeId] });
    navigate(location.pathname, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const status = query.data?.channels.find((item) => item.key === key);
  const link = status?.connected ? status.details.test_link : null;
  const qr = useQuery({ queryKey: ['channel-qr', link], queryFn: () => QRCode.toDataURL(link!, { width: 176, margin: 1, color: { dark: '#242220', light: '#ffffff' } }), enabled: Boolean(link), staleTime: Infinity }).data;

  if (!key || !copy) return <div className="card"><EmptyState title="Canal introuvable" text="Ce canal n’existe pas." action={<WorkspaceLink className="button primary" to="/app/channels">Retour aux canaux</WorkspaceLink>} /></div>;
  if (query.isPending) return <div className="card accounting-loading" role="status"><LoaderCircle className="spin" /> Chargement du canal…</div>;
  if (!query.data || !status) return <div className="card"><EmptyState title="Canal indisponible" text={query.error instanceof Error ? query.error.message : 'Activez GrowMax Connect pour cette boutique.'} action={<WorkspaceLink className="button primary" to="/app/channels">Retour aux canaux</WorkspaceLink>} /></div>;
  const data = query.data;
  const connectedOn = status.connected_at ? new Date(status.connected_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  const linkedDone = Boolean(status.details.phone_linked || status.details.account_linked || status.details.page_linked);
  const linkedText = status.details.phone_number || (status.details.username ? `@${status.details.username}` : null) || status.details.page_name || copy.waiting;
  const steps = [
    { done: true, title: 'Compte connecté', text: `Votre compte ${copy.name} est lié à cette plateforme.` },
    { done: linkedDone, title: copy.linked, text: linkedText },
    { done: status.webhook_subscribed, title: 'Webhook activé', text: 'Requis pour recevoir les messages entrants en temps réel.' },
    { done: status.has_received_message, title: 'Envoyer un message de test', text: 'Scannez le code QR et envoyez un message pour le voir apparaître dans votre boîte de réception.' },
  ];
  const copyLink = async () => { if (!link) return; try { await navigator.clipboard.writeText(link); setTone('success'); setToast('Lien copié'); } catch { setError('Copie impossible. Sélectionnez et copiez le lien.'); } };
  return <div className="ext-page ch-page">
    <WorkspaceLink className="ext-back" to="/app/channels"><ArrowLeft size={17} /> Canaux</WorkspaceLink>
    <div className="ext-head ext-detail-head">
      <PageHeader eyebrow="Canal · GrowMax Connect" title={copy.title} description={status.connected ? copy.chat : copy.pitch} />
      <div className="ext-head-side"><ChannelBadge channel={status} /></div>
    </div>
    {(error || connect.error) && <p className="ext-feedback error" role="alert"><CircleAlert size={18} />{error || connect.error}</p>}

    {!status.connected ? <div className="ext-layout">
      <section className="card ext-panel ch-connect">
        <span className={`ch-icon ${key} large`}><BrandIcon channel={key} size={34} /></span>
        <h2>{copy.connect}</h2>
        <p className="hint">{copy.pitch}</p>
        {status.status === 'disconnected' && <p className="ext-feedback error"><Info size={18} />Ce canal a été déconnecté. Vous pouvez le reconnecter à tout moment.</p>}
        {data.can_manage
          ? <div className="ext-actions"><Button disabled={connect.pending !== null} onClick={() => void connect.start(key)}>{connect.pending ? <><LoaderCircle className="spin" size={17} /> Connexion en cours…</> : <><BrandIcon channel={key} size={18} /> {copy.connect}</>}</Button></div>
          : <p className="hint">Seul un administrateur peut connecter ce canal.</p>}
        {connect.pending && <p className="hint">Terminez la connexion dans la fenêtre Meta. Cette page se mettra à jour automatiquement.</p>}
      </section>
      <aside className="ext-aside"><section className="card ext-aside-card">
        <strong className="ext-aside-title">Comment ça marche</strong>
        <ul className="ext-needs">
          <li><Check size={17} />Une fenêtre Meta s’ouvre : connectez-vous et choisissez le compte à lier.</li>
          <li><Check size={17} />Le webhook est activé automatiquement.</li>
          <li><Check size={17} />Les messages arrivent ensuite dans votre boîte de réception.</li>
        </ul>
      </section></aside>
    </div> : <>
      <p className="ch-alert"><Info size={18} />{copy.alert}</p>
      <div className="ext-layout">
        <div className="ext-column">
          <section className="card ext-panel">
            <span className="ext-status installed">Connecté</span>
            <h2 className="ch-success">{copy.success}</h2>
            <p className="hint">{copy.chat}</p>
            <div className="ch-details">
              <dl>
                {key === 'whatsapp' && <><dt>Numéro de téléphone</dt><dd>{status.details.phone_number || '—'}</dd><dt>Nom vérifié</dt><dd>{status.details.verified_name || '—'}</dd><dt>Évaluation de la qualité</dt><dd>{status.details.quality_rating || '—'}</dd></>}
                {key === 'instagram' && <><dt>Nom d’utilisateur</dt><dd>{status.details.username ? `@${status.details.username}` : '—'}</dd><dt>Page liée</dt><dd>{status.details.page_name || '—'}</dd></>}
                {key === 'messenger' && <><dt>Page Facebook</dt><dd>{status.details.page_name || '—'}</dd></>}
                <dt>Connecté le</dt><dd>{connectedOn}</dd>
              </dl>
              {link && <div className="ch-qr">
                {qr ? <img src={qr} alt={`QR code vers ${link}`} width={176} height={176} /> : <span className="ch-qr-placeholder"><LoaderCircle className="spin" /></span>}
                <p>Scannez pour tester — envoyez-vous un message et voyez-le apparaître dans la boîte de réception.</p>
                <div className="ch-link"><a href={link} target="_blank" rel="noreferrer">{link.replace(/^https?:\/\//, '')}</a><button type="button" className="icon-btn" aria-label="Copier le lien" onClick={() => void copyLink()}><Copy size={16} /></button></div>
              </div>}
            </div>
            <div className="ext-actions ch-actions">
              {data.can_manage && <Button variant="secondary" className="ch-danger" disabled={busy} onClick={() => setConfirm(true)}>Déconnecter</Button>}
              <WorkspaceLink className="button primary" to="/app/channels/inbox"><MessageSquareText size={17} /> Accéder à la boîte de réception</WorkspaceLink>
            </div>
          </section>
          {key === 'whatsapp' && <section className="card ext-panel">
            <div className="ext-panel-head"><div><h2>Configurer le modèle</h2><p>Les modèles approuvés par Meta permettent d’écrire en premier ou après le délai de 24 heures.</p></div></div>
            <div className="ext-actions ch-actions"><WorkspaceLink className="button secondary" to="/app/channels/templates">Gérer les modèles</WorkspaceLink><WorkspaceLink className="button primary" to="/app/channels/templates?new=1"><Plus size={15} /> Créer un modèle</WorkspaceLink></div>
          </section>}
        </div>
        <aside className="ext-aside"><section className="card ext-aside-card" aria-label="Guide de configuration">
          <strong className="ext-aside-title">Guide de configuration</strong>
          <ol className="ch-steps">{steps.map((step) => <li key={step.title} className={step.done ? 'done' : ''}><i>{step.done ? <Check size={15} /> : null}</i><span><strong>{step.title}</strong><small>{step.text}</small></span></li>)}</ol>
        </section></aside>
      </div>
      <ConfirmDialog open={confirm} danger busy={busy} title={copy.disconnectTitle} text={<p>Vous pourrez le reconnecter ultérieurement.</p>} confirmLabel={busy ? 'Déconnexion…' : 'Oui, déconnecter'}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => { setBusy(true); setError(''); try { refresh(await channelsApi.disconnect(storeId, key)); setConfirm(false); setTone('success'); setToast('Canal déconnecté.'); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Échec de la déconnexion.'); } finally { setBusy(false); } }} />
    </>}
    <Toast message={toast} tone={tone} onClose={() => setToast('')} />
  </div>;
}

const emptyTemplate = (): WhatsAppTemplateInput => ({
  name: '', language: 'fr', header_type: 'NONE', header_text: '', body: '', footer_text: '', type: 'GENERAL', variables: [],
});

function examplesFor(body: string, previous: WhatsAppTemplateInput['variables'] = []) {
  const indexes = [...body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((match) => Number(match[1]));
  return [...new Set(indexes)].sort((a, b) => a - b).map((index) => ({ index, example: previous?.find((item) => item.index === index)?.example || '' }));
}

export function WhatsAppTemplatesPage() {
  const { storeId = '', store } = useWorkspace();
  const location = useLocation();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['whatsapp-templates', storeId], queryFn: () => whatsAppTemplatesApi.list(storeId), enabled: Boolean(storeId) });
  const [editing, setEditing] = useState(() => new URLSearchParams(location.search).get('new') === '1');
  const [form, setForm] = useState<WhatsAppTemplateInput>(emptyTemplate);
  const [busy, setBusy] = useState<'save' | 'submit' | 'sync' | 'delete' | ''>('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const update = <K extends keyof WhatsAppTemplateInput,>(key: K, value: WhatsAppTemplateInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const edit = (template: WhatsAppTemplate) => {
    setForm({ name: template.name, language: template.language, header_type: template.header_type || 'NONE', header_text: template.header_text || '', body: template.body, footer_text: template.footer_text || '', type: template.type || 'GENERAL', variables: template.variables || [] });
    setEditing(true); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const payload = () => ({ ...form, name: form.name.trim().toLowerCase().replace(/\s+/g, '_'), header_text: form.header_type === 'TEXT' ? form.header_text : '', variables: examplesFor(form.body, form.variables) });
  const persist = async (submit: boolean) => {
    setBusy(submit ? 'submit' : 'save'); setError('');
    try {
      const result = submit ? await whatsAppTemplatesApi.submit(storeId, payload()) : await whatsAppTemplatesApi.save(storeId, payload());
      setToast(result.message); setEditing(false); setForm(emptyTemplate());
      await queryClient.invalidateQueries({ queryKey: ['whatsapp-templates', storeId] });
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.'); }
    finally { setBusy(''); }
  };
  const sync = async () => {
    setBusy('sync'); setError('');
    try { const result = await whatsAppTemplatesApi.sync(storeId); queryClient.setQueryData(['whatsapp-templates', storeId], { ...query.data, templates: result.templates }); setToast(result.message); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Synchronisation impossible.'); }
    finally { setBusy(''); }
  };
  const variables = examplesFor(form.body, form.variables);
  return <div className="ext-page ch-page template-page">
    <WorkspaceLink className="ext-back" to="/app/channels/whatsapp"><ArrowLeft size={17} /> WhatsApp Business</WorkspaceLink>
    <div className="ext-head"><PageHeader eyebrow="WHATSAPP BUSINESS" title="Modèles WhatsApp" description={`Créez et synchronisez les modèles Meta de ${store?.name || 'votre boutique'}.`} />
      <div className="ext-head-side"><Button variant="secondary" disabled={busy !== '' || !query.data?.can_manage} onClick={() => void sync()}>{busy === 'sync' ? <LoaderCircle className="spin" size={17} /> : <RefreshCw size={17} />} Synchroniser avec Meta</Button><Button disabled={!query.data?.can_manage} onClick={() => { setForm(emptyTemplate()); setEditing(true); }}><Plus size={17} /> Nouveau modèle</Button></div>
    </div>
    {error && <p className="ext-feedback error" role="alert"><CircleAlert size={18} />{error}</p>}
    {editing && <section className="card ext-panel template-editor">
      <div className="ext-panel-head"><div><h2>Configurer le modèle</h2><p>Le nom accepte des lettres minuscules, chiffres et underscores. Utilisez {'{{1}}'}, {'{{2}}'}… pour les variables.</p></div></div>
      <div className="template-fields">
        <label className="field"><span>Nom *</span><input value={form.name} maxLength={512} placeholder="confirmation_commande" onChange={(event) => update('name', event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} /></label>
        <label className="field"><span>Langue *</span><select value={form.language} onChange={(event) => update('language', event.target.value)}><option value="fr">Français</option><option value="fr_FR">Français (France)</option><option value="ar">Arabe</option><option value="en_US">Anglais</option></select></label>
        <label className="field"><span>Usage *</span><select value={form.type} onChange={(event) => update('type', event.target.value as WhatsAppTemplateInput['type'])}><option value="GENERAL">Général</option><option value="NEW_CONVERSATION">Nouvelle conversation</option><option value="REOPEN">Réouvrir une conversation</option></select></label>
        <label className="field"><span>En-tête</span><select value={form.header_type || 'NONE'} onChange={(event) => update('header_type', event.target.value as 'NONE' | 'TEXT')}><option value="NONE">Aucun</option><option value="TEXT">Texte</option></select></label>
        {form.header_type === 'TEXT' && <label className="field template-wide"><span>Texte de l’en-tête *</span><input value={form.header_text || ''} maxLength={60} onChange={(event) => update('header_text', event.target.value)} /></label>}
        <label className="field template-wide"><span>Message *</span><textarea value={form.body} maxLength={1024} rows={6} onChange={(event) => update('body', event.target.value)} placeholder="Bonjour {{1}}, votre commande {{2}} est confirmée." /></label>
        {variables.map((variable, index) => <label className="field" key={variable.index}><span>Exemple pour {'{{'}{variable.index}{'}}'} *</span><input value={variable.example} maxLength={255} placeholder={index === 0 ? 'Nabil' : 'CMD-1024'} onChange={(event) => update('variables', variables.map((item) => item.index === variable.index ? { ...item, example: event.target.value } : item))} /></label>)}
        <label className="field template-wide"><span>Pied de page</span><input value={form.footer_text || ''} maxLength={60} onChange={(event) => update('footer_text', event.target.value)} /></label>
      </div>
      <div className="template-preview"><strong>Aperçu</strong><p>{form.header_type === 'TEXT' && form.header_text && <b>{form.header_text}<br /></b>}{form.body || 'Votre message apparaîtra ici.'}{form.footer_text && <small>{form.footer_text}</small>}</p></div>
      <div className="ext-actions ch-actions"><Button variant="secondary" disabled={busy !== ''} onClick={() => { setEditing(false); setError(''); }}>Annuler</Button><Button variant="secondary" disabled={busy !== '' || !query.data?.can_manage || !form.name || !form.body} onClick={() => void persist(false)}>{busy === 'save' ? <LoaderCircle className="spin" size={17} /> : null} Enregistrer le brouillon</Button><Button disabled={busy !== '' || !query.data?.can_manage || !form.name || !form.body || variables.some((item) => !item.example.trim())} onClick={() => void persist(true)}>{busy === 'submit' ? <LoaderCircle className="spin" size={17} /> : <Send size={17} />} Envoyer à Meta</Button></div>
    </section>}
    {query.isPending ? <div className="card accounting-loading"><LoaderCircle className="spin" /> Chargement des modèles…</div> : query.error ? <div className="card ext-panel" role="alert">{query.error.message}</div> : <section className="card table-card template-list"><table className="data-table"><caption>Modèles WhatsApp</caption><thead><tr><th>Nom</th><th>Message</th><th>Langue</th><th>Usage</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
      {query.data?.templates.map((template) => <tr key={template.id}><td className="customer">{template.name}</td><td className="template-body">{template.body}</td><td>{template.language}</td><td>{template.type}</td><td><span className={`badge ${template.status === 'APPROVED' ? 'success' : template.status === 'REJECTED' || template.status === 'ERROR' ? 'danger' : 'warning'}`}>{template.status}</span></td><td><div className="row"><Button variant="secondary" onClick={() => edit(template)}>Modifier</Button>{query.data.can_manage && <button type="button" className="icon-btn" aria-label={`Supprimer ${template.name}`} onClick={() => setDeleteId(template.id)}><Trash2 size={16} /></button>}</div></td></tr>)}
      {!query.data?.templates.length && <tr><td colSpan={6}><EmptyState title="Aucun modèle" text="Créez un modèle ou synchronisez ceux déjà présents dans Meta." /></td></tr>}
    </tbody></table></section>}
    <ConfirmDialog open={deleteId !== null} danger busy={busy === 'delete'} title="Supprimer ce modèle ?" text={<p>Le modèle sera supprimé de cette boutique. Cette action ne le supprime pas automatiquement de Meta.</p>} confirmLabel="Supprimer" onCancel={() => setDeleteId(null)} onConfirm={async () => { if (deleteId === null) return; setBusy('delete'); setError(''); try { const result = await whatsAppTemplatesApi.remove(storeId, deleteId); setToast(result.message); setDeleteId(null); await queryClient.invalidateQueries({ queryKey: ['whatsapp-templates', storeId] }); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Suppression impossible.'); } finally { setBusy(''); } }} />
    <Toast message={toast} tone="success" onClose={() => setToast('')} />
  </div>;
}

export function InboxPage() {
  const { storeId = '', store } = useWorkspace();
  const queryClient = useQueryClient();
  const conversations = useQuery({ queryKey: ['inbox-conversations', storeId], queryFn: () => inboxApi.conversations(storeId), enabled: Boolean(storeId), refetchInterval: 15000 });
  const [selected, setSelected] = useState<InboxConversation | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const active = selected ?? conversations.data?.conversations[0] ?? null;
  const messages = useQuery({
    queryKey: ['inbox-messages', storeId, active?.channel, active?.channel_conversation_id],
    queryFn: () => inboxApi.messages(storeId, active!.channel, active!.channel_conversation_id),
    enabled: Boolean(storeId && active), refetchInterval: 10000,
  });
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!active || !draft.trim() || sending) return;
    setSending(true); setError('');
    try {
      await inboxApi.send(storeId, active.channel, active.channel_conversation_id, draft.trim());
      setDraft('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['inbox-messages', storeId, active.channel, active.channel_conversation_id] }),
        queryClient.invalidateQueries({ queryKey: ['inbox-conversations', storeId] }),
      ]);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Message non envoyé.'); }
    finally { setSending(false); }
  };
  return <div className="ext-page ch-page">
    <WorkspaceLink className="ext-back" to="/app/channels"><ArrowLeft size={17} /> Canaux</WorkspaceLink>
    <PageHeader eyebrow="GROWMAX CONNECT" title="Boîte de réception" description={`Conversations WhatsApp, Instagram et Messenger de ${store?.name || 'votre boutique'}.`} />
    {conversations.isPending ? <div className="card accounting-loading"><LoaderCircle className="spin" /> Chargement des conversations…</div>
      : conversations.error ? <div className="card ext-panel" role="alert">{conversations.error.message}</div>
        : <div className="card inbox-workspace">
          <aside className="inbox-list">
            <div className="inbox-list-head"><strong>Conversations</strong><span className="badge">{conversations.data?.conversations.length ?? 0}</span></div>
            {conversations.data?.conversations.map((conversation) => <button key={conversation.unified_id} type="button" className={active?.unified_id === conversation.unified_id ? 'active' : ''} onClick={() => setSelected(conversation)}>
              <span className={`ch-icon ${conversation.channel === 'whatsapp_cloud' ? 'whatsapp' : conversation.channel}`}><MessageSquareText size={18} /></span>
              <span><strong>{conversation.display_name}</strong><small>{conversation.last_message || conversation.display_subtitle || 'Nouvelle conversation'}</small></span>
              {conversation.unread_count > 0 && <i>{conversation.unread_count}</i>}
            </button>)}
            {!conversations.data?.conversations.length && <p className="resource-empty">Aucune conversation.</p>}
          </aside>
          <section className="inbox-thread">
            {!active ? <EmptyState title="Aucune conversation" text="Les nouveaux messages apparaîtront ici." /> : <>
              <header><div><strong>{active.display_name}</strong><small>{active.display_subtitle}</small></div><span className={`badge ${active.within_service_window ? 'success' : 'warning'}`}>{active.within_service_window ? 'Réponse disponible' : 'Fenêtre fermée'}</span></header>
              <div className="inbox-messages">
                {messages.isPending ? <LoaderCircle className="spin" /> : messages.data?.messages.map((message) => <div key={message.id} className={`inbox-message ${message.direction}`}><p>{message.body || `[${message.type}]`}</p><small>{new Date(message.created_at).toLocaleString('fr-MA', { dateStyle: 'short', timeStyle: 'short' })}</small></div>)}
              </div>
              {error && <p className="ext-feedback error" role="alert">{error}</p>}
              <form className="inbox-compose" onSubmit={(event) => void send(event)}><textarea aria-label="Votre message" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Écrire un message…" maxLength={4096} disabled={!active.within_service_window || sending} /><Button type="submit" disabled={!active.within_service_window || !draft.trim() || sending}>{sending ? <LoaderCircle className="spin" size={17} /> : 'Envoyer'}</Button></form>
            </>}
          </section>
        </div>}
  </div>;
}
