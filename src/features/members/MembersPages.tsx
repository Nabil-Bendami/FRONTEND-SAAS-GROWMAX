import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { subscriptionApi } from '../../lib/subscriptionApi';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Users,
  UserPlus,
  Search,
  ShieldCheck,
  Pencil,
  Pause,
  Play,
  Trash2,
  ArrowLeft,
  Store,
  ChevronLeft,
  ChevronRight,
  Check,
  ImagePlus,
  ChartNoAxesCombined,
} from 'lucide-react';
import { PageHeader } from '../../components/ui';
import { saveMember, setMemberStatus } from '../../lib/sellerApi';
import { ApiError } from '../../lib/apiClient';
import {
  memberRoles,
  useBackendMembers,
  type Member,
  type MemberRole,
  type OperatorAccessRole,
} from '../../lib/members';
import { useAppStore } from '../../lib/store';
import { useStores, useWorkspace } from '../../lib/workspace';

export function LegacyMembersRedirect() {
  const { base } = useWorkspace();
  const { pathname } = useLocation();
  const userId = pathname.match(/\/users\/([^/]+)\/edit$/)?.[1];
  return (
    <Navigate
      to={`${base}/members${userId ? `/${userId}/edit` : pathname.endsWith('/new') ? '/new' : ''}`}
      replace
    />
  );
}

export function MembersPage() {
  const { members: backendMembers, loading: membersLoading, error: membersError, remove: removeBackendMember, retry } = useBackendMembers();
  const allMembers = backendMembers;
  const { storeId, store, base } = useWorkspace();
  const stores = useStores();
  const isOwner = useAppStore((state) => state.role === 'owner');
  const location = useLocation();
  const [message, setMessage] = useState<string>(location.state?.message || '');
  const [actionError, setActionError] = useState('');
  const [pendingMember, setPendingMember] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatusFilter] = useState('all');
  const [selectedStore, setSelectedStore] = useState(storeId || 'all');
  const members = allMembers.filter((member) => !storeId || member.storeIds.includes(storeId));
  const filtered = members.filter(
    (member) =>
      `${member.name} ${member.email} ${member.phone}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (role === 'all' || member.role === role) &&
      (status === 'all' || member.status === status) &&
      (selectedStore === 'all' || member.storeIds.includes(selectedStore)),
  );
  const act = async (member: Member, action: 'toggle' | 'remove') => {
    if (pendingMember) return;
    if (
      action === 'remove' &&
      !window.confirm(
        `Supprimer ${member.name} ? Cette suppression est définitive.`,
      )
    )
      return;
    setMessage('');
    setActionError('');
    setPendingMember(member.id);
    try {
      if (action === 'remove') {
        await removeBackendMember(member.id);
      }
      else {
        await setMemberStatus(member.id, member.status === 'active' ? 'suspended' : 'active');
        retry();
      }
      setMessage(
        action === 'remove'
          ? 'Opérateur supprimé avec succès.'
          : `Fiche de ${member.name} ${member.status === 'active' ? 'suspendue' : 'réactivée'}.`,
      );
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'La modification n’a pas pu être enregistrée.',
      );
    } finally {
      setPendingMember(null);
    }
  };
  return (
    <div className="members-page">
      {membersLoading && <p className="subtle" role="status">Chargement des membres…</p>}
      {membersError && <p className="members-error" role="alert">{membersError.message}</p>}
      {actionError && <p className="members-error" role="alert">{actionError}</p>}
      <PageHeader
        eyebrow={store?.name || 'ESPACE PROPRIÉTAIRE'}
        title="Membres & Opérateurs"
        description="Constituez votre équipe et organisez les rôles et les boutiques de chaque membre."
        action={
          isOwner && (
            <Link className="button primary" to={`${base}/members/new`}>
              <UserPlus size={18} />
              Ajouter un membre
            </Link>
          )
        }
      />
      <div className="members-local-note">
        <ShieldCheck size={19} />
        <p>
          Les membres, leurs rôles et leurs accès aux boutiques sont enregistrés sur le serveur.
        </p>
      </div>
      {!isOwner && (
        <p className="card" role="status">
          Consultation uniquement : seul le propriétaire peut modifier les membres.
        </p>
      )}
      <section className="members-summary" aria-label="Résumé des membres">
        {[
          ['Membres', members.length],
          ['Actifs', members.filter((member) => member.status === 'active').length],
          ['Suspendus', members.filter((member) => member.status === 'suspended').length],
          [
            'Boutiques affectées',
            new Set(
              members
                .flatMap((member) => member.storeIds)
                .filter((id) => !storeId || id === storeId),
            ).size,
          ],
        ].map(([label, value]) => (
          <div className="card" key={label}>
            <span className="eyebrow">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>
      <div className="card members-filters">
        <label className="members-search">
          <Search size={18} />
          <input
            aria-label="Rechercher un membre"
            placeholder="Nom, email ou téléphone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Filtrer par rôle"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="all">Tous les rôles</option>
          {Object.entries(memberRoles).map(([key, value]) => (
            <option key={key} value={key}>
              {value.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrer par statut"
          value={status}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">Tous les statuts</option>
          <option value="active">Actifs</option>
          <option value="suspended">Suspendus</option>
        </select>
        {!storeId && (
          <select
            aria-label="Filtrer par boutique"
            value={selectedStore}
            onChange={(e) => setSelectedStore(e.target.value)}
          >
            <option value="all">Toutes les boutiques</option>
            {stores.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {message && (
        <p className="members-feedback" role="status">
          {message}
        </p>
      )}
      <div className="members-results">
        <h2>Votre équipe</h2>
        <span className="subtle">{filtered.length} membre(s)</span>
      </div>
      {!filtered.length ? (
        <section className="card members-empty">
          <span className="metric-icon">
            <Users size={28} />
          </span>
          <h2>{members.length ? 'Aucun membre trouvé' : 'Votre équipe commence ici'}</h2>
          <p>
            {members.length
              ? 'Essayez un autre nom ou modifiez vos filtres.'
              : 'Ajoutez votre premier membre et choisissez les boutiques sur lesquelles il intervient.'}
          </p>
          {!members.length && isOwner && (
            <Link className="button primary" to={`${base}/members/new`}>
              <UserPlus size={17} />
              Créer la première fiche
            </Link>
          )}
        </section>
      ) : (
        <div className="members-grid">
          {filtered.map((member) => (
            <article className="card member-card" key={member.id}>
              <div className="member-heading">
                <span className="member-avatar">
                  {member.profileImage ? (
                    <img src={member.profileImage} alt="" />
                  ) : (
                    member.name
                      .split(/\s+/)
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join('')
                  )}
                </span>
                <div>
                  <h3>{member.name}</h3>
                  <span className="subtle">{memberRoles[member.role].label}</span>
                </div>
                <span className={`badge ${member.status === 'active' ? 'success' : 'warning'}`}>
                  {member.status === 'active' ? 'Actif' : 'Suspendu'}
                </span>
              </div>
              <dl className="member-contact">
                <div>
                  <dt>Email</dt>
                  <dd>{member.email}</dd>
                </div>
                <div>
                  <dt>Téléphone</dt>
                  <dd>{member.phone || 'Non renseigné'}</dd>
                </div>
              </dl>
              <div className="member-assignments">
                <span className="eyebrow">Boutiques affectées</span>
                <div>
                  {member.storeIds
                    .filter((id) => !storeId || id === storeId)
                    .map((id) => (
                      <span className="badge" key={id}>
                        <Store size={12} />
                        {stores.find((item) => item.id === id)?.name || 'Boutique indisponible'}
                      </span>
                    ))}
                </div>
              </div>
              <small className="subtle">
                {member.createdAt ? `Ajouté le ${new Date(member.createdAt).toLocaleDateString('fr-FR')}` : 'Date non renseignée'}
              </small>
              {isOwner && (
                <div className="member-actions">
                  <Link className="button secondary member-performance-link" to={`${base}/members/statistics?member=${member.id}`}>
                    <ChartNoAxesCombined size={15} />
                    Performance & historique
                  </Link>
                  <Link className="button secondary" to={`${base}/members/${member.id}/edit`}>
                    <Pencil size={15} />
                    Modifier
                  </Link>
                  <button className="button secondary" disabled={pendingMember !== null} onClick={() => act(member, 'toggle')}>
                    {member.status === 'active' ? <Pause size={15} /> : <Play size={15} />}
                    {member.status === 'active' ? 'Suspendre' : 'Réactiver'}
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Supprimer ${member.name}`}
                    disabled={pendingMember !== null}
                    onClick={() => act(member, 'remove')}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function MemberFormPage() {
  const { memberId } = useParams();
  const { base, storeId, store } = useWorkspace();
  const { members: backendMembers, loading } = useBackendMembers();
  const members = backendMembers;
  const existing = members.find(
    (member) => member.id === memberId && (!storeId || member.storeIds.includes(storeId)),
  );
  const owner = useAppStore((state) => state.role === 'owner');
  if (!owner) return <Navigate to="/forbidden" replace />;
  if (memberId && loading) return <p role="status">Chargement des membres…</p>;
  if (memberId && !existing)
    return (
      <div className="card members-empty">
        <h1>Membre introuvable</h1>
        <p>Ce membre n’appartient pas à cet espace.</p>
        <Link className="button secondary" to={`${base}/members`}>
          Retour aux membres
        </Link>
      </div>
    );
  return (
    <MemberEditor
      key={`${storeId || 'all'}:${memberId || 'new'}`}
      existing={existing}
      base={base}
      storeId={storeId}
      storeName={store?.name}
    />
  );
}

const memberSteps = [
  'Détails de base',
  'Accès & rôles',
  'Statuts à afficher',
  'Statuts à traiter',
  'Vérification',
];

const operatorRoleOptions: { id: OperatorAccessRole; label: string; description: string }[] = [
  { id: 'confirmation', label: 'Confirmation', description: 'Confirmer et qualifier les commandes' },
  { id: 'tracking', label: 'Suivi', description: 'Suivre la livraison et les retours' },
  { id: 'cashier', label: 'Caissier', description: 'Consulter les encaissements autorisés' },
  { id: 'responder', label: 'Répondeur', description: 'Répondre aux demandes et conversations' },
];

const operatorStatuses = [
  { id: 'all', label: 'Tous' },
  { id: 'new', label: 'Nouvelle commande' },
  { id: 'confirmed', label: 'Confirmé' },
  { id: 'no_answer', label: 'Pas de réponse' },
  { id: 'busy', label: 'Occupé' },
  { id: 'cancelled', label: 'Annulé' },
  { id: 'call_later', label: 'Appeler plus tard' },
  { id: 'duplicate', label: 'Double commande' },
  { id: 'out_of_stock', label: 'Rupture de stock' },
  { id: 'cancelled_price', label: 'Annuler à cause du prix' },
  { id: 'pending_delivery', label: 'En attente de livraison' },
  { id: 'scheduled_confirmed', label: 'Programmé Confirmé' },
  { id: 'fraudulent', label: 'Commande frauduleuse' },
  { id: 'wrong_number', label: 'Numéro erroné' },
];

function StatusPermissionStep({
  title,
  values,
  onChange,
}: {
  title: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const statusIds = operatorStatuses.filter((item) => item.id !== 'all').map((item) => item.id);
  const allSelected = statusIds.every((id) => values.includes(id));
  return (
    <div className="member-step-content">
      <div className="member-permission-intro">
        <ShieldCheck size={24} />
        <div><h3>{title}</h3><p>Sélectionnez précisément les statuts autorisés pour cet opérateur.</p></div>
      </div>
      <fieldset className="member-status-grid">
        {operatorStatuses.map((item) => {
          const checked = item.id === 'all' ? allSelected : values.includes(item.id);
          return (
            <label key={item.id} className={item.id === 'all' ? 'select-all' : ''}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => {
                  if (item.id === 'all') onChange(allSelected ? [] : statusIds);
                  else onChange(checked ? values.filter((id) => id !== item.id) : [...values, item.id]);
                }}
              />
              <span>{item.label}</span>
            </label>
          );
        })}
      </fieldset>
    </div>
  );
}

function MemberEditor({
  existing,
  base,
  storeId,
  storeName,
}: {
  existing?: Member;
  base: string;
  storeId?: string;
  storeName?: string;
}) {
  const { t } = useTranslation();
  const subscription = useQuery({ queryKey: ['subscription'], queryFn: subscriptionApi.get });
  const limitReached = !existing && subscription.data?.current?.can_add_member === false;
  const stores = useStores();
  const navigate = useNavigate();
  const existingNames = existing?.name.trim().split(/\s+/) || [];
  const [step, setStep] = useState(0);
  const [profileImage, setProfileImage] = useState(existing?.profileImage || '');
  const [firstName, setFirstName] = useState(existing?.firstName || existingNames[0] || '');
  const [lastName, setLastName] = useState(
    existing?.lastName || existingNames.slice(1).join(' ') || '',
  );
  const [email, setEmail] = useState(existing?.email || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [username, setUsername] = useState(existing?.username || existing?.email.split('@')[0] || '');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<Member['status']>(existing?.status || 'active');
  const [isAdmin, setIsAdmin] = useState(existing?.isAdmin || existing?.role === 'admin');
  const [isManager, setIsManager] = useState(existing?.isManager || false);
  const [roles, setRoles] = useState<OperatorAccessRole[]>(
    existing?.roles || [existing?.role === 'admin' ? 'confirmation' : existing?.role || 'confirmation'],
  );
  const allStatusIds = operatorStatuses.filter((item) => item.id !== 'all').map((item) => item.id);
  const [visibleStatuses, setVisibleStatuses] = useState<string[]>(
    existing?.visibleStatuses || allStatusIds,
  );
  const [handledStatuses, setHandledStatuses] = useState<string[]>(
    existing?.handledStatuses || allStatusIds,
  );
  const [assignedStores, setAssignedStores] = useState<string[]>(
    storeId ? [...new Set([...(existing?.storeIds || []), storeId])] : existing?.storeIds || [],
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleValue = <T extends string>(values: T[], value: T, setter: (next: T[]) => void) =>
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  const validateStep = () => {
    if (step === 0) {
      if (!firstName.trim() || !lastName.trim() || !email.trim() || !username.trim())
        return 'Complétez le prénom, le nom, l’email et le nom d’utilisateur.';
      if (!/^\S+@\S+\.\S+$/.test(email)) return 'Saisissez une adresse email valide.';
      if (!existing && password.length < 6) return 'Le mot de passe doit contenir au moins 6 caractères.';
      if (password && password.length < 6) return 'Le mot de passe doit contenir au moins 6 caractères.';
    }
    if (step === 1 && !roles.length) return 'Choisissez au moins un rôle pour l’opérateur.';
    if (step === 2 && !visibleStatuses.length) return 'Choisissez au moins un statut à afficher.';
    if (step === 3 && !handledStatuses.length) return 'Choisissez au moins un statut à traiter.';
    return '';
  };
  const next = () => {
    const message = validateStep();
    if (message) return setError(message);
    setError('');
    setStep((current) => Math.min(current + 1, memberSteps.length - 1));
  };
  const primaryRole: MemberRole = isAdmin
    ? 'admin'
    : roles.includes('tracking')
      ? 'tracking'
      : roles.includes('cashier')
        ? 'finance'
        : 'confirmation';

  const submit = async () => {
    if (saving || limitReached) return;
    setSaving(true);
    setError('');
    try {
      await saveMember(
        {
          name: `${firstName.trim()} ${lastName.trim()}`,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email,
          phone,
          username: username.trim(),
          password: password || undefined,
          profileImage,
          role: primaryRole,
          roles,
          isAdmin,
          isManager,
          visibleStatuses,
          handledStatuses,
          credentialConfigured: existing?.credentialConfigured || Boolean(password),
          storeIds: assignedStores,
          status,
        },
        existing?.id,
      );
      navigate(`${base}/members`, {
        state: { message: existing ? 'Opérateur modifié avec succès.' : 'Opérateur ajouté avec succès.' },
      });
    } catch (caught) {
      setError(caught instanceof ApiError
        ? Object.values(caught.errors).flat().join(' ') || caught.message
        : caught instanceof Error ? caught.message : 'Impossible d’enregistrer cet opérateur.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Link className="members-back" to={`${base}/members`}>
        <ArrowLeft size={16} />
        Retour aux membres
      </Link>
      <PageHeader
        eyebrow={storeName || 'ESPACE PROPRIÉTAIRE'}
        title={existing ? `Modifier ${existing.name}` : 'Créer un opérateur'}
        description="Suivez chaque étape pour configurer le profil, les accès et les statuts sans rien oublier."
      />
      <div className="member-wizard-steps" aria-label="Étapes de création">
        {memberSteps.map((item, index) => (
          <button key={item} type="button" className={index === step ? 'active' : index < step ? 'done' : ''} onClick={() => index < step && setStep(index)}>
            <span>{index < step ? <Check size={15} /> : index + 1}</span>
            {item}
          </button>
        ))}
      </div>
      <form className="card member-editor member-wizard" onSubmit={(event) => event.preventDefault()}>
          {limitReached && <div className="members-error" role="alert"><p>{t('seller.subscription.limitReached', { defaultValue: 'Votre forfait {{plan}} autorise {{limit}} utilisateurs. {{used}} sont déjà utilisés, compte administrateur inclus.', plan: subscription.data?.current.title, limit: subscription.data?.current.users_limit, used: subscription.data?.current.users_used })}</p><Link className="button secondary" to="/app/subscription">{t('seller.subscription.view', { defaultValue: 'Voir les forfaits' })}</Link></div>}
          <div className="member-step-heading">
            <div><span className="eyebrow">ÉTAPE {step + 1} SUR {memberSteps.length}</span><h2>{memberSteps[step]}</h2></div>
            <span className="badge">{Math.round(((step + 1) / memberSteps.length) * 100)}%</span>
          </div>

          {step === 0 && (
            <div className="member-step-content">
              <label className="member-photo-picker">
                <span className="member-photo-preview">{profileImage ? <img src={profileImage} alt="Aperçu du profil" /> : <ImagePlus size={30} />}</span>
                <span><strong>Image du profil</strong><small>PNG ou JPG, 2 Mo maximum</small></span>
                <input type="file" accept="image/png,image/jpeg" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.size > 2 * 1024 * 1024) return setError('L’image ne doit pas dépasser 2 Mo.');
                  const reader = new FileReader();
                  reader.onload = () => setProfileImage(String(reader.result));
                  reader.readAsDataURL(file);
                }} />
              </label>
              <div className="form-grid">
                <label className="field">Prénom *<input aria-label="Prénom *" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" /></label>
                <label className="field">Nom de famille *<input aria-label="Nom de famille *" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" /></label>
                <label className="field">Email *<input aria-label="Email *" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
                <label className="field">Téléphone<input aria-label="Téléphone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+212 …" /></label>
                <label className="field">Nom d’utilisateur *<input aria-label="Nom d’utilisateur *" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" /></label>
                <label className="field">Mot de passe {existing ? '(laisser vide pour conserver)' : '*'}<input aria-label="Mot de passe" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></label>
                <label className="field">Statut<select aria-label="Statut" value={status} onChange={(e) => setStatus(e.target.value as Member['status'])}><option value="active">Activé</option><option value="suspended">Suspendu</option></select></label>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="member-step-content">
              <div className="member-privilege-grid">
                <label><input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} /><span><strong>Est admin</strong><small>Accès administrateur étendu</small></span></label>
                <label><input type="checkbox" checked={isManager} onChange={(e) => setIsManager(e.target.checked)} /><span><strong>Est manager</strong><small>Supervision des opérateurs</small></span></label>
              </div>
              <fieldset className="member-check-grid"><legend>Rôle de l’opérateur *</legend>{operatorRoleOptions.map((item) => <label key={item.id}><input type="checkbox" checked={roles.includes(item.id)} onChange={() => toggleValue(roles, item.id, setRoles)} /><span><strong>{item.label}</strong><small>{item.description}</small></span></label>)}</fieldset>
              <fieldset className="member-store-picker">
                <legend>Boutiques affectées (facultatif)</legend>
                <p className="subtle">Vous pouvez créer cet opérateur sans boutique et lui en affecter plus tard.</p>
                {!stores.length && <p className="subtle">Aucune boutique pour le moment. Vous pouvez continuer la création de l’opérateur.</p>}
                {stores.filter((item) => !storeId || item.id === storeId).map((item) => <label key={item.id}><input type="checkbox" checked={assignedStores.includes(item.id)} disabled={Boolean(storeId)} onChange={() => toggleValue(assignedStores, item.id, setAssignedStores)} /><span><strong>{item.name}</strong><small>{item.slug}</small></span></label>)}
              </fieldset>
            </div>
          )}

          {step === 2 && <StatusPermissionStep title="Statuts que l’opérateur peut afficher" values={visibleStatuses} onChange={setVisibleStatuses} />}
          {step === 3 && <StatusPermissionStep title="Statuts que l’opérateur peut traiter" values={handledStatuses} onChange={setHandledStatuses} />}
          {step === 4 && (
            <div className="member-review">
              <div className="member-review-profile"><span className="member-photo-preview">{profileImage ? <img src={profileImage} alt="" /> : `${firstName[0] || ''}${lastName[0] || ''}`}</span><div><h3>{firstName} {lastName}</h3><p>{email} · @{username}</p><span className={`badge ${status === 'active' ? 'success' : 'warning'}`}>{status === 'active' ? 'Activé' : 'Suspendu'}</span></div></div>
              <dl><div><dt>Rôles</dt><dd>{roles.map((id) => operatorRoleOptions.find((item) => item.id === id)?.label).join(', ')}</dd></div><div><dt>Profil spécial</dt><dd>{[isAdmin && 'Admin', isManager && 'Manager'].filter(Boolean).join(', ') || 'Aucun'}</dd></div><div><dt>Boutiques</dt><dd>{assignedStores.length ? assignedStores.map((id) => stores.find((item) => item.id === id)?.name || 'Boutique indisponible').join(', ') : 'Aucune boutique affectée'}</dd></div><div><dt>Statuts affichés</dt><dd>{visibleStatuses.length}</dd></div><div><dt>Statuts à traiter</dt><dd>{handledStatuses.length}</dd></div></dl>
              <p className="members-local-note"><ShieldCheck size={18} />Le mot de passe est enregistré de manière sécurisée sur le serveur.</p>
            </div>
          )}

          {error && (
            <p role="alert" className="members-error">
              {error}
            </p>
          )}
          <div className="member-form-actions">
            {step === 0 ? <Link className="button secondary" to={`${base}/members`}>Annuler</Link> : <button className="button secondary" type="button" onClick={() => { setError(''); setStep((current) => current - 1); }}><ChevronLeft size={17} />Précédent</button>}
            {step < memberSteps.length - 1 ? <button className="button primary" type="button" onClick={next}>Continuer<ChevronRight size={17} /></button> : <button className="button primary" type="button" disabled={saving || limitReached} onClick={() => void submit()}><Check size={17} />{saving ? 'Enregistrement…' : existing ? 'Enregistrer les modifications' : 'Créer l’opérateur'}</button>}
          </div>
      </form>
    </>
  );
}
