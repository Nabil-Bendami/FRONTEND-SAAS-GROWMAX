import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Search, LifeBuoy, FileText, ArrowLeft, Send, MessageSquare } from 'lucide-react';
import { PageHeader } from '../../components/ui';
import { supportApi } from '../../lib/supportApi';
import { useStores } from '../../lib/workspace';
import { workspaceApi } from '../../lib/workspaceApi';

const guides = [
  { id: 'workspaces', category: 'Navigation', title: 'Comment changer d’espace ?', answer: 'Cliquez sur le logo GROWMAX pour revenir à Espaces & Boutiques. Choisissez ensuite une boutique, Espace général, Membres & Opérateurs ou Support. Chaque espace possède son propre menu.' },
  { id: 'members', category: 'Membres', title: 'Comment gérer mes opérateurs ?', answer: 'Depuis Espaces & Boutiques, ouvrez Membres & Opérateurs. En tant que propriétaire, ajoutez un membre, choisissez son rôle et ses boutiques. Les comptes, rôles et affectations sont enregistrés sur le serveur GrowMax et valables sur tous vos appareils.' },
  { id: 'stores', category: 'Boutiques', title: 'Comment personnaliser une boutique ?', answer: 'Ouvrez la boutique depuis l’accueil, puis Paramètres boutique. Modifiez son nom, son email, son téléphone ou son logo et enregistrez : les changements sont écrits dans votre compte et visibles par toute l’équipe.' },
  { id: 'settings', category: 'Entreprise', title: 'Où se trouvent les paramètres de l’entreprise ?', answer: 'Via l’icône ⚙️ de la barre supérieure ou l’entrée Mes paramètres : profil de l’entreprise (logo, coordonnées), paiement et abonnement, options coins/livraison et solde WhatsApp. Chaque onglet lit et enregistre ses données sur le serveur.' },
  { id: 'data', category: 'Données', title: 'Mes données sont-elles synchronisées avec le serveur ?', answer: 'Oui. Commandes, boutiques, membres, statistiques et paramètres sont lus et enregistrés via l’API GrowMax (Laravel + MySQL). Le navigateur ne conserve que la session en cours et des préférences d’affichage (langue, menu).' },
  { id: 'contact', category: 'Assistance', title: 'Comment contacter le support ?', answer: 'Ouvrez Préparer une demande, choisissez la boutique et le service concernés, décrivez le problème puis envoyez : un ticket est créé et notre équipe vous répond dans l’espace Chats (Communauté → Chats).' },
];

export function SupportPage() {
  const [search, setSearch] = useState('');
  const visible = guides.filter((guide) => `${guide.category} ${guide.title} ${guide.answer}`.toLowerCase().includes(search.toLowerCase()));
  const resources = useQuery({ queryKey: ['general-resources'], queryFn: workspaceApi.generalResources, staleTime: 30_000 });
  const open = resources.data?.data.chats.open_count;
  return <div className="support-page"><PageHeader eyebrow="ESPACE SUPPORT" title="Centre d’aide" description="Guides d’utilisation et création de demandes d’assistance." />
    <div className="support-intro card"><span className="metric-icon"><LifeBuoy size={26} /></span><div><h2>Comment pouvons-nous vous aider ?</h2><p>Recherchez un sujet dans les guides ci-dessous ou ouvrez un ticket auprès de notre équipe.</p></div></div>
    <label className="card support-search"><Search size={20} /><input aria-label="Rechercher dans l’aide" placeholder="Rechercher une réponse…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <div className="support-guides">{visible.map((guide) => <details className="card" key={guide.id}><summary><span className="eyebrow">{guide.category}</span><strong>{guide.title}</strong></summary><p>{guide.answer}</p></details>)}</div>
    {!visible.length && <div className="card empty"><h2>Aucun guide trouvé</h2><p>Essayez un autre mot-clé.</p><button className="button secondary" onClick={() => setSearch('')}>Réinitialiser la recherche</button></div>}
    <section className="card support-contact">
      <div>
        <h2>Décrire un problème</h2>
        <p>Créez un ticket pour la boutique concernée. {typeof open === 'number' ? `Vous avez ${open} ticket${open > 1 ? 's' : ''} ouvert${open > 1 ? 's' : ''}.` : ''}</p>
      </div>
      <div className="row wrap">
        <Link className="button secondary" to="/app/community/chats"><MessageSquare size={18} />Mes tickets</Link>
        <Link className="button primary" to="/app/support/request"><FileText size={18} />Préparer une demande</Link>
      </div>
    </section>
  </div>;
}

export function SupportRequestPage() {
  const stores = useStores();
  const client = useQueryClient();
  const departments = useQuery({ queryKey: ['support-departments'], queryFn: supportApi.departments, staleTime: 5 * 60_000 });
  const [storeId, setStoreId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: supportApi.createTicket,
    onSuccess: () => void client.invalidateQueries({ queryKey: ['general-resources'] }),
    onError: (caught) => setError(caught instanceof Error ? caught.message : 'Envoi impossible.'),
  });
  const selectedStore = storeId || (stores.length === 1 ? stores[0].id : '');
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (create.isPending) return;
    if (!selectedStore || !departmentId) { setError('Choisissez la boutique et le service concernés.'); return; }
    // The ticket "object" is the first message of the conversation (max 255 chars server-side).
    const text = `${subject.trim()}${description.trim() ? ` — ${description.trim()}` : ''}`.slice(0, 255);
    if (!subject.trim()) { setError('Renseignez le sujet.'); return; }
    create.mutate({ department_id: Number(departmentId), store_id: Number(selectedStore), subject: text });
  };
  const result = create.data;
  return <div className="support-page"><Link className="members-back" to="/app/support"><ArrowLeft size={16} />Retour au centre d’aide</Link><PageHeader eyebrow="ESPACE SUPPORT" title="Préparer une demande" description="Le ticket est enregistré sur le serveur et transmis au service choisi ; la conversation se poursuit dans l’espace Chats." />
    {result ? (
      <section className="card support-request-form" role="status">
        <h2>{result.already_open ? 'Un ticket est déjà ouvert' : 'Ticket créé'}</h2>
        <p>{result.message} — Ticket n° {result.data.id} · {result.data.store ?? ''} · {result.data.status}</p>
        <div className="row wrap">
          <Link className="button primary" to="/app/community/chats"><MessageSquare size={17} />Ouvrir mes tickets</Link>
          <button type="button" className="button secondary" onClick={() => { create.reset(); setSubject(''); setDescription(''); }}>Nouvelle demande</button>
        </div>
      </section>
    ) : (
      <form className="card support-request-form" onSubmit={submit}>
        <div className="form-grid">
          <label className="field">Boutique *
            <select required aria-label="Boutique" value={selectedStore} onChange={(event) => setStoreId(event.target.value)}>
              <option value="">Choisir…</option>
              {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
            </select>
          </label>
          <label className="field">Service *
            <select required aria-label="Service" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} disabled={departments.isPending}>
              <option value="">{departments.isPending ? 'Chargement…' : departments.error ? 'Services indisponibles' : 'Choisir…'}</option>
              {(departments.data ?? []).map((department) => <option key={department.id} value={String(department.id)}>{department.name}</option>)}
            </select>
            {departments.error && <small className="members-error">{departments.error.message} <button type="button" className="st-copy" onClick={() => void departments.refetch()}>Réessayer</button></small>}
          </label>
          <label className="field full">Sujet *<input required maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
          <label className="field full">Description du problème<textarea rows={5} maxLength={130} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Que vouliez-vous faire ? Que s’est-il passé ?" /><small className="subtle">{Math.max(0, 255 - subject.trim().length - (description.trim() ? description.trim().length + 3 : 0))} caractères restants pour le premier message.</small></label>
        </div>
        <p className="subtle">N’incluez pas de mots de passe, clés API ou données personnelles de vos clients.</p>
        <div className="row wrap"><button className="button primary" type="submit" disabled={create.isPending || stores.length === 0}><Send size={17} />{create.isPending ? 'Envoi…' : 'Envoyer la demande'}</button></div>
        {stores.length === 0 && <p className="subtle">Créez d’abord une boutique pour ouvrir un ticket.</p>}
        {error && <p role="alert" className="members-error">{error}</p>}
      </form>
    )}
  </div>;
}
