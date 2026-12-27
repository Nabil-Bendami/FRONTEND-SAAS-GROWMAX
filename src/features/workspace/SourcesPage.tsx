import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../../components/ui';
import { useWorkspace } from '../../lib/workspace';
import { useOrders } from '../../lib/useOrders';
import { workspaceApi, type ProductSource } from '../../lib/workspaceApi';
import { useStoreExtensions } from '../../lib/extensions';

export function SourcesPage() {
  const { storeId } = useWorkspace();
  const queryClient = useQueryClient();
  const extensions = useStoreExtensions(storeId);
  const active = extensions.items.some((item) => item.key === 'source_ads' && item.active);
  const synced = Boolean(storeId && /^\d+$/.test(storeId));
  const query = useQuery({ queryKey: ['product-sources', storeId, extensions.scope], queryFn: () => workspaceApi.sources(storeId!), enabled: synced });
  const [name, setName] = useState('');
  const [color, setColor] = useState('#ff5e00');
  const [sourceImage, setSourceImage] = useState<File | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  return <div className="workspace-home">
    <PageHeader title="Gestion des sources" description="Ajoutez les sources des commandes de cette boutique." />
    <Link to={`/app/store/${storeId}/extensions`}>Extensions</Link>
    {!synced ? <p role="alert">Sélectionnez une boutique enregistrée sur le serveur pour gérer ses sources.</p> : <>
      {!extensions.loading && !active && <p>Activez « Sources publicitaires » dans les extensions pour ajouter une source.</p>}
      <section className="card form-card">
        <h2>Liste des sources</h2>
        {query.isLoading && <p role="status">Chargement des sources…</p>}
        {query.error && <p role="alert">{query.error.message} <button type="button" onClick={() => void query.refetch()}>Réessayer</button></p>}
        {query.data && (query.data.data.length ? <ul>{query.data.data.map((source) => <li key={source.id}><span style={{ color: source.color }}>●</span> {source.name}</li>)}</ul> : <p>Aucune source ajoutée.</p>)}
        <button className="button primary" disabled={!active} onClick={() => { setAdding(true); setMessage(''); }}>Nouvelle source</button>
        {adding && <form onSubmit={async (event) => {
          event.preventDefault();
          if (!storeId || saving) return;
          setSaving(true); setError(''); setMessage('');
          try {
            const payload = new FormData();
            payload.append('name', name.trim()); payload.append('color', color);
            if (sourceImage) payload.append('image', sourceImage);
            await workspaceApi.addExtensionRecord(storeId, 'source_ads', payload);
            await queryClient.invalidateQueries({ queryKey: ['product-sources', storeId] });
            setName(''); setSourceImage(null); setAdding(false); setMessage('Source ajoutée avec succès.');
          } catch (caught) { setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.'); }
          finally { setSaving(false); }
        }}>
          <label>Nom de la source<input required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Couleur<input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
          <label>Image JPG ou PNG (facultatif, 2 Mo maximum)<input type="file" accept="image/jpeg,image/png" onChange={(event) => setSourceImage(event.target.files?.[0] ?? null)} /></label>
          {error && <p role="alert">{error}</p>}
          <button className="button primary" disabled={saving || !active || !name.trim()}>{saving ? 'Enregistrement…' : 'Ajouter'}</button>
          <button type="button" className="button secondary" disabled={saving} onClick={() => setAdding(false)}>Annuler</button>
        </form>}
        {message && <p role="status">{message}</p>}
      </section>
      {query.data && <SourceOrders sources={query.data.data} />}
    </>}
  </div>;
}

function SourceOrders({ sources }: { sources: ProductSource[] }) {
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [filters, setFilters] = useState({ tearm: '', orderSource: '' });
  const { orders, loading, error, page, lastPage, setPage, refresh } = useOrders(filters);
  const { storeId } = useWorkspace();
  const [selected, setSelected] = useState<string[]>([]);
  const [assignId, setAssignId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  const [assignmentMessage, setAssignmentMessage] = useState('');
  return <section className="card form-card">
    <h2>Liste des commandes</h2>
    <form onSubmit={(event) => { event.preventDefault(); setFilters({ tearm: search, orderSource: source }); }}>
      <label>Chercher<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Source<select value={source} onChange={(event) => setSource(event.target.value)}><option value="">Toutes</option>{sources.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <button className="button primary">Chercher</button>
    </form>
    <form onSubmit={async (event) => {
      event.preventDefault(); if (!storeId || assigning) return; setAssigning(true); setAssignmentError(''); setAssignmentMessage('');
      try { await workspaceApi.assignSource(storeId, Number(assignId), selected); setSelected([]); setAssignmentMessage('Source affectée aux commandes sélectionnées.'); refresh(); }
      catch (caught) { setAssignmentError(caught instanceof Error ? caught.message : 'Affectation impossible.'); } finally { setAssigning(false); }
    }}><label>Affecter une source<select value={assignId} onChange={(event) => setAssignId(event.target.value)} required><option value="">Choisir une source</option>{sources.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button className="button secondary" disabled={assigning || !selected.length || !assignId}>Affecter ({selected.length})</button></form>
    {assignmentError && <p role="alert">{assignmentError}</p>}{assignmentMessage && <p role="status">{assignmentMessage}</p>}
    {loading ? <p role="status">Chargement des commandes…</p> : error ? <p role="alert">{error.message}</p> : <>
      <div style={{ overflowX: 'auto' }}><table><thead><tr>{['Sélection', 'Commande', 'Téléphone', 'Client', 'Produit', 'Ville', 'Prix total', 'Date'].map((title) => <th key={title}>{title}</th>)}</tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><input type="checkbox" aria-label={`Sélectionner ${order.number}`} checked={selected.includes(order.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, order.id] : current.filter((id) => id !== order.id))} /></td><td>{order.number}</td><td>{order.phone}</td><td>{order.customer}</td><td>{order.items.map((item) => item.name).join(', ')}</td><td>{order.city}</td><td>{order.total}</td><td>{order.date}</td></tr>)}</tbody></table></div>
      {!orders.length && <p>Aucune commande trouvée.</p>}
      <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button><span> {page} / {lastPage} </span><button type="button" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>Suivant</button>
    </>}
  </section>;
}
