import { ApiError } from '../../lib/apiClient';
import { StoreCategories } from './StoreCategories';
import { workspaceApi, type ProjectOptions, type StoreProfile } from '../../lib/workspaceApi';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  ChartNoAxesCombined,
  BookOpen,
  Store as StoreIcon,
  ShoppingBag,
  Package,
  Users,
  Search,
  Plus,
  LayoutGrid,
  List,
  TrendingUp,
  RotateCcw,
  CircleDollarSign,
  ImagePlus,
  UserPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Phone,
  LoaderCircle,
} from 'lucide-react';
import { PageHeader, EmptyState } from '../../components/ui';
import { Metric } from '../../components/Metric';
import { PeriodFilters } from '../../components/PeriodFilters';
import { monthRange, periodFromDates, type Period } from '../../lib/period';
import { useAppStore } from '../../lib/store';
import { memberRoles, useBackendMembers, useOwnerMembers, type Member } from '../../lib/members';
import { useStores, useWorkspace } from '../../lib/workspace';
import { CONFIRMATION_STATUS_ROWS, DELIVERY_STATUS_NAMES, DELIVERY_STATUS_ROWS, countByNames, useDashboard } from '../../lib/useDashboard';
import { money } from '../../lib/format';
import { can } from '../../lib/permissions';
import type { Store } from '../../types/domain';

const generalPages = [
  {
    path: 'statistics',
    title: 'Statistiques générales',
    description: 'Les indicateurs de toutes vos boutiques, réunis dans un seul espace.',
    icon: BarChart3,
    capability: 'dashboard' as const,
  },
  {
    path: 'analysis',
    title: 'Analyse',
    description: 'Comparez les boutiques et comprenez vos résultats opérationnels.',
    icon: ChartNoAxesCombined,
    capability: 'dashboard' as const,
  },
  {
    path: 'accounting',
    title: 'Plan comptable',
    description: 'Organisez les comptes de votre activité dans un référentiel commun.',
    icon: BookOpen,
    capability: 'finance' as const,
  },
];

export function StoreLogo({ store }: { store: Store & { logo?: string } }) {
  return (
    <span className="workspace-logo" style={{ color: store.color }}>
      {store.logo ? (
        <img src={store.logo} alt={`Logo ${store.name}`} />
      ) : (
        <span aria-label={`Monogramme ${store.name}`}>
          {store.name
            .split(' ')
            .map((word) => word[0])
            .slice(0, 2)
            .join('')}
        </span>
      )}
    </span>
  );
}

export function WorkspaceHomePage() {
  const stores = useStores();
  const role = useAppStore((s) => s.role);
  const [search, setSearch] = useState('');
  const [view, setView] = useState('grid');
  const filtered = stores.filter((store) =>
    `${store.name} ${store.slug}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="workspace-home">
      <PageHeader
        eyebrow="VOTRE ESPACE GROWMAX"
        title="Espaces & Boutiques"
        description="Sélectionnez une boutique pour ouvrir votre session de travail ou créez un nouveau store."
      />
      <div className="workspace-toolbar">
        <label className="workspace-search">
          <Search size={20} />
          <input
            aria-label="Rechercher une boutique"
            placeholder="Rechercher une boutique…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="workspace-view-toggle">
          <button
            aria-label="Vue cartes"
            aria-pressed={view === 'grid'}
            onClick={() => setView('grid')}
          >
            <LayoutGrid size={19} />
          </button>
          <button
            aria-label="Vue liste"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            <List size={19} />
          </button>
        </div>
        {can(role, 'stores') && (
          <Link className="button primary" to="/app/workspaces/new">
            <Plus size={19} />
            Nouveau Store
          </Link>
        )}
      </div>
      {can(role, 'stores') && stores.some((store) => /^\d+$/.test(store.id)) && <StoreCategories stores={stores} />}
      <div className={`workspace-store-grid ${view === 'list' ? 'list-view' : ''}`}>
        {filtered.map((store) => (
          <Link
            key={store.id}
            to={`/app/store/${store.id}`}
            className="card workspace-store-card"
            aria-label={`Ouvrir ${store.name}`}
          >
            <div className="row workspace-store-heading">
              <StoreLogo store={store} />
              <div>
                <h2>{store.name}</h2>
                <p className="subtle">{store.slug}</p>
              </div>
              <span
                className={`workspace-presence ${store.active ? 'active' : ''}`}
                aria-label={store.active ? 'Active' : 'En pause'}
              />
            </div>
            <div className="workspace-store-meta">
              <span>{store.orders.toLocaleString('fr-MA')} commandes</span>
              <span>{store.members} membre{store.members > 1 ? 's' : ''}</span>
            </div>
            <div className="workspace-store-footer">
              <span>{store.active ? 'Espace disponible' : 'Boutique en pause'}</span>
              <strong>
                Accéder <ArrowRight size={17} />
              </strong>
            </div>
          </Link>
        ))}
        {can(role, 'stores') && (
          <Link to="/app/workspaces/new" className="workspace-create-card">
            <span className="metric-icon">
              <Plus size={27} />
            </span>
            <strong>Créer un nouveau store</strong>
            <span>Ajouter une boutique à votre espace Growmax</span>
          </Link>
        )}
      </div>
      {filtered.length === 0 && <p role="status">Aucune boutique trouvée.</p>}
      <section className="workspace-general" aria-labelledby="general-title">
        <div className="workspace-section-heading">
          <div>
            <div className="eyebrow">TOUTES VOS BOUTIQUES</div>
            <h2 id="general-title">Vos espaces de gestion</h2>
          </div>
          <span className="badge">Vue consolidée</span>
        </div>
        <div className="workspace-module-grid">
          {[
            {
              path: '/app/general/statistics',
              title: 'Espace général',
              description: can(role, 'finance')
                ? 'Statistiques générales, analyse et plan comptable de toutes vos boutiques, réunis dans un seul espace.'
                : 'Statistiques générales et analyse de toutes vos boutiques, réunies dans un seul espace.',
              icon: BarChart3,
              capability: 'dashboard' as const,
            },
            {
              path: '/app/orders',
              title: 'Toutes les commandes',
              description:
                'Consultez et traitez les commandes de toutes vos boutiques dans une seule liste.',
              icon: ShoppingBag,
              capability: 'orders' as const,
            },
            {
              path: '/app/members',
              title: 'Membres & Opérateurs',
              description:
                'Gérez votre équipe, les rôles et les affectations de vos opérateurs aux boutiques.',
              icon: Users,
              capability: 'users' as const,
            },
            {
              path: '/app/confirmation',
              title: 'Espace de confirmation',
              description:
                'Traitez les commandes de toutes vos boutiques depuis un seul poste de confirmation.',
              icon: Phone,
              capability: 'confirmation' as const,
            },
            {
              path: '/app/community/feed',
              title: 'Espace communauté',
              description:
                'Retrouvez vos chats, la communauté GrowMax et toutes vos formations dans le même espace.',
              icon: BookOpen,
              capability: 'dashboard' as const,
            },
          ]
            .filter((page) => can(role, page.capability))
            .map(({ path, title, description, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className="card workspace-module-card"
                aria-label={`Ouvrir ${title}`}
              >
                <span className="metric-icon">
                  <Icon size={24} />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="workspace-card-action">
                  Ouvrir l’espace <ArrowRight size={17} />
                </span>
              </Link>
            ))}
        </div>
      </section>
    </div>
  );
}

const newStoreSteps = ['Profil', 'Préférences', 'Tickets', 'Opérateurs', 'Vérification'];

type StoreReview = {
  name: string;
  email: string;
  phone: string;
  category: string;
  country: string;
  currency: string;
  allowOpening: boolean;
  fragileOrders: boolean;
  allowProductTrial: boolean;
  ticketThankYouText: string;
};

export function NewStorePage() {
  const setBackendStores = useAppStore((s) => s.setBackendStores);
  const [saving, setSaving] = useState(false);
  const [projectOptions, setProjectOptions] = useState<ProjectOptions | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const [optionsForbidden, setOptionsForbidden] = useState(false);
  useEffect(() => {
    let active = true;
    workspaceApi.projectOptions().then((data) => { if (active) setProjectOptions(data); }).catch((caught) => { if (active) { const forbidden = caught instanceof ApiError && caught.status === 403; setOptionsForbidden(forbidden); setOptionsError(forbidden ? 'Ce compte ne peut pas créer de boutique. Connectez-vous avec le compte administrateur de votre entreprise.' : caught instanceof Error ? caught.message : 'Chargement impossible.'); } });
    return () => { active = false; };
  }, [optionsAttempt]);
  const { members: backendMembers, loading: membersLoading, error: membersError, retry: retryMembers } = useBackendMembers();
  const members = backendMembers.filter((member) => member.status === 'active');
  const navigate = useNavigate();
  const [logo, setLogo] = useState('');
  const [ticketLogo, setTicketLogo] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [review, setReview] = useState<StoreReview | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const loadImage = (file: File | undefined, setter: (value: string) => void) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Utilisez une image JPG, JPEG ou PNG.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('L’image ne doit pas dépasser 2 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setter(String(reader.result)); setError(''); };
    reader.readAsDataURL(file);
  };

  const readStoreForm = () => {
    if (!formRef.current) return null;
    const data = new FormData(formRef.current);
    return {
      name: String(data.get('name')).trim(),
      email: String(data.get('email')).trim().toLowerCase(),
      phone: String(data.get('phone')).trim(),
      category: String(data.get('category') ?? ''),
      country: String(data.get('country') ?? ''),
      currency: String(data.get('currency')),
      allowOpening: data.get('allowOpening') === 'yes',
      fragileOrders: data.get('fragileOrders') === 'yes',
      allowProductTrial: data.get('allowProductTrial') === 'yes',
      ticketThankYouText: String(data.get('ticketThankYouText')).trim(),
      password: String(data.get('password')),
    };
  };

  const nextStep = () => {
    if (!projectOptions) return;
    const values = readStoreForm();
    if (!values) return;
    if (step === 0) {
      if (!values.name || !values.email) return setError('Le nom et l’email de la boutique sont obligatoires.');
      if (!/^\S+@\S+\.\S+$/.test(values.email)) return setError('Saisissez une adresse email valide.');
      if (!projectOptions.countries.some((country) => String(country.id) === values.country)) return setError('Choisissez un pays valide.');
      if (values.password.length < 6) return setError('Le mot de passe doit contenir au moins 6 caractères.');
    }
    if (step === newStoreSteps.length - 2) {
      setReview({
        name: values.name,
        email: values.email,
        phone: values.phone,
        category: values.category,
        country: values.country,
        currency: values.currency,
        allowOpening: values.allowOpening,
        fragileOrders: values.fragileOrders,
        allowProductTrial: values.allowProductTrial,
        ticketThankYouText: values.ticketThankYouText,
      });
    }
    setError('');
    setStep((current) => Math.min(current + 1, newStoreSteps.length - 1));
  };

  return (
    <div className="workspace-home new-store-page">
      <div className="new-store-breadcrumb"><Link to="/app/workspaces">Boutiques</Link><span>/</span><strong>Nouvelle Boutique</strong></div>
      <PageHeader
        title="Informations de la boutique"
        description="Suivez chaque étape pour configurer la boutique, ses préférences et ses opérateurs sans rien oublier."
      />
      {optionsError && <div role="alert" className="members-error"><p>{optionsError}</p>{optionsForbidden ? <button type="button" className="button secondary" onClick={() => { useAppStore.getState().logout(); navigate('/login'); }}>Se connecter avec un autre compte</button> : <button type="button" className="button secondary" onClick={() => { setOptionsError(''); setOptionsForbidden(false); setOptionsAttempt((n) => n + 1); }}>Réessayer le chargement</button>}</div>}
      <div className="new-store-wizard-steps" aria-label="Étapes de création de la boutique">
        {newStoreSteps.map((item, index) => (
          <button
            key={item}
            type="button"
            className={index === step ? 'active' : index < step ? 'done' : ''}
            onClick={() => {
              if (index < step) {
                setError('');
                setStep(index);
              }
            }}
          >
            <span>{index < step ? <Check size={15} /> : index + 1}</span>
            {item}
          </button>
        ))}
      </div>
      <form
        ref={formRef}
        className="card form-card new-store-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (step !== newStoreSteps.length - 1 || saving) return;
          const values = readStoreForm();
          if (!values) return;
          setSaving(true); setError('');
          try {
            const payload = new FormData();
            Object.entries(values).forEach(([key, value]) => payload.append(key, typeof value === 'boolean' ? (value ? '1' : '0') : value));
            selectedMembers.forEach((id) => payload.append('memberIds[]', id));
            for (const [key, dataUrl] of [['logo', logo], ['ticketLogo', ticketLogo]]) {
              if (dataUrl) payload.append(key, await (await fetch(dataUrl)).blob(), `${key}.png`);
            }
            await workspaceApi.createProject(payload);
            // A catalog refresh failure must not retry creation of a saved shop.
            try { setBackendStores((await workspaceApi.projects()).data); } catch { /* The workspace reloads its catalog. */ }
            navigate('/app/workspaces');
          } catch (caught) { setError(caught instanceof Error ? caught.message : 'Création impossible.'); }
          finally { setSaving(false); }
        }}
      >
        <div className="new-store-step-heading">
          <div><span className="eyebrow">ÉTAPE {step + 1} SUR {newStoreSteps.length}</span><h2>{newStoreSteps[step]}</h2></div>
          <span className="badge">{Math.round(((step + 1) / newStoreSteps.length) * 100)}%</span>
        </div>

        <section className="new-store-section" hidden={step !== 0}>
          <h2>Profil de la boutique</h2>
          <label className="new-store-logo-picker">
            <span className="new-store-logo-preview">{logo ? <img src={logo} alt="Aperçu de la boutique" /> : <ImagePlus size={30} />}</span>
            <span><strong>Télécharger une photo</strong><small>JPG, JPEG ou PNG · 2 Mo maximum</small></span>
            <input aria-label="Photo de la boutique" type="file" accept="image/jpeg,image/png" onChange={(e) => loadImage(e.target.files?.[0], setLogo)} />
          </label>
          <div className="new-store-fields">
            <label className="field">Nom de la boutique *<input name="name" required maxLength={80} /></label>
            <label className="field">Email *<input name="email" type="email" required maxLength={200} /></label>
            <label className="field">Numéro de téléphone<input name="phone" type="tel" maxLength={30} placeholder="+212 …" /></label>
            {!projectOptions?.is_first_store && Boolean(projectOptions?.categories.length) && <label className="field">Catégorie{projectOptions?.category_required ? ' *' : ''}<select name="category" required={projectOptions?.category_required} defaultValue=""><option value="">Choisir une catégorie</option>{projectOptions?.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
            <label className="field">Mot de passe *<input name="password" type="password" required minLength={6} autoComplete="new-password" /></label>
            <label className="field">Pays<select name="country" key={projectOptions ? 'ready' : 'loading'} defaultValue={projectOptions?.countries.find((item) => String(item.code_num) === '212')?.id} disabled={!projectOptions}>{projectOptions?.countries.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="field">Devise<select name="currency" defaultValue="MAD"><option>MAD</option><option>EUR</option><option>USD</option><option>DZD</option><option>TND</option></select></label>
          </div>
        </section>

        <section className="new-store-section" hidden={step !== 1}>
          <h2>Préférences des commandes</h2>
          <div className="new-store-preferences">
            <label className="field">Autoriser l’ouverture ?<select name="allowOpening" defaultValue="no"><option value="no">Non</option><option value="yes">Oui</option></select></label>
            <label className="field">Commande fragile ?<select name="fragileOrders" defaultValue="no"><option value="no">Non</option><option value="yes">Oui</option></select></label>
            <label className="field">Autoriser l’essayage du produit ?<select name="allowProductTrial" defaultValue="no"><option value="no">Non</option><option value="yes">Oui</option></select></label>
          </div>
        </section>

        <section className="new-store-section" hidden={step !== 2}>
          <h2>Tickets de livraison</h2>
          <label className="field">Texte de remerciement<textarea name="ticketThankYouText" rows={3} placeholder="Merci pour votre commande…" /></label>
          <label className="new-store-logo-picker ticket-logo">
            <span className="new-store-logo-preview">{ticketLogo ? <img src={ticketLogo} alt="Aperçu du logo des tickets" /> : <ImagePlus size={26} />}</span>
            <span><strong>Logo des tickets</strong><small>Image carrée recommandée · JPG ou PNG</small></span>
            <input aria-label="Logo des tickets" type="file" accept="image/jpeg,image/png" onChange={(e) => loadImage(e.target.files?.[0], setTicketLogo)} />
          </label>
        </section>

        <section className="new-store-section" hidden={step !== 3}>
          <div className="new-store-members-heading"><div><h2>Membres de la boutique</h2><p>Sélectionnez les opérateurs qui auront accès à cette boutique.</p></div><Link to="/app/members/new"><UserPlus size={17} />Ajouter un opérateur</Link></div>
          {membersLoading && <p role="status">Chargement des opérateurs…</p>}
          {membersError && <div className="members-error" role="alert">{membersError.message} <button type="button" onClick={retryMembers}>Réessayer</button></div>}
          {members.length ? <div className="new-store-members">{members.map((member) => <label key={member.id}><input type="checkbox" checked={selectedMembers.includes(member.id)} onChange={() => setSelectedMembers((current) => current.includes(member.id) ? current.filter((id) => id !== member.id) : [...current, member.id])} /><span className="member-avatar">{member.profileImage ? <img src={member.profileImage} alt="" /> : member.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('')}</span><span><strong>{member.name}</strong><small>{member.roles?.map((role) => role === 'cashier' ? 'Caissier' : role === 'responder' ? 'Répondeur' : memberRoles[role]?.label).filter(Boolean).join(' · ') || memberRoles[member.role].label}</small></span><span className={`badge ${member.status === 'active' ? 'success' : 'warning'}`}>{member.status === 'active' ? 'Actif' : 'Suspendu'}</span></label>)}</div> : !membersLoading && !membersError ? <div className="new-store-no-members"><Users size={24} /><p>Aucun opérateur créé. Vous pouvez enregistrer la boutique maintenant et en ajouter plus tard.</p></div> : null}
        </section>

        {step === 4 && review && (
          <section className="new-store-review" aria-label="Vérification de la boutique">
            <div className="new-store-review-profile">
              <span className="new-store-logo-preview">{logo ? <img src={logo} alt="" /> : <StoreIcon size={30} />}</span>
              <div><h3>{review.name}</h3><p>{review.email}{review.phone ? ` · ${review.phone}` : ''}</p><span className="badge success">Prête à créer</span></div>
            </div>
            <dl>
              <div><dt>Catégorie</dt><dd>{projectOptions?.categories.find((item) => String(item.id) === review.category)?.name || 'À définir plus tard'}</dd></div>
              <div><dt>Pays / Devise</dt><dd>{projectOptions?.countries.find((item) => String(item.id) === review.country)?.name || 'Pays non sélectionné'} · {review.currency}</dd></div>
              <div><dt>Ouverture autorisée</dt><dd>{review.allowOpening ? 'Oui' : 'Non'}</dd></div>
              <div><dt>Commandes fragiles</dt><dd>{review.fragileOrders ? 'Oui' : 'Non'}</dd></div>
              <div><dt>Essayage autorisé</dt><dd>{review.allowProductTrial ? 'Oui' : 'Non'}</dd></div>
              <div><dt>Logo tickets</dt><dd>{ticketLogo ? 'Ajouté' : 'Non ajouté'}</dd></div>
              <div><dt>Texte tickets</dt><dd>{review.ticketThankYouText || 'Non renseigné'}</dd></div>
              <div><dt>Opérateurs affectés</dt><dd>{selectedMembers.length ? selectedMembers.map((id) => members.find((member) => member.id === id)?.name).filter(Boolean).join(', ') : 'Aucun pour le moment'}</dd></div>
            </dl>
          </section>
        )}

        {error && <p className="members-error" role="alert">{error}</p>}
        <div className="member-form-actions new-store-actions">
          {step === 0 ? (
            <Link className="button secondary" to="/app/workspaces">Annuler</Link>
          ) : (
            <button className="button secondary" type="button" onClick={() => { setError(''); setStep((current) => current - 1); }}><ChevronLeft size={17} />Précédent</button>
          )}
          {step < newStoreSteps.length - 1 ? (
            <button key="continue-store" className="button primary" type="button" disabled={!projectOptions || saving} onClick={nextStep}>Continuer<ChevronRight size={17} /></button>
          ) : (
            <button key="create-store" className="button primary" type="submit" disabled={saving || !projectOptions}><Check size={17} />{saving ? 'Enregistrement…' : 'Créer la boutique'}</button>
          )}
        </div>
      </form>
    </div>
  );
}

export function GeneralLayout() {
  const role = useAppStore((s) => s.role);
  return (
    <>
      <div className="tabs workspace-tabs" aria-label="Espace général">
        {generalPages
          .filter((page) => can(role, page.capability))
          .map((page) => (
            <NavLink key={page.path} to={`/app/general/${page.path}`}>
              {page.title}
            </NavLink>
          ))}
      </div>
      <Outlet />
    </>
  );
}

export function StoreWorkspace() {
  const { store, storeId } = useWorkspace();
  const location = useLocation();
  if (!store)
    return (
      <EmptyState
        title="Boutique introuvable"
        text="Retournez à Mes boutiques pour sélectionner une boutique existante."
      />
    );
  return (
    <div key={`${storeId}:${location.pathname}`} className="store-workspace">
      <Outlet />
    </div>
  );
}

type StatisticsFilterBarProps = {
  stores: Store[];
  members?: Member[];
  storeId: string;
  operatorId?: string;
  dateType: string;
  period: Period;
  onStoreChange: (value: string) => void;
  onOperatorChange?: (value: string) => void;
  onDateTypeChange: (value: string) => void;
  onPeriodChange: (period: Period) => void;
  showOperator?: boolean;
  showDateType?: boolean;
};

function StatisticsFilterBar({
  stores,
  members = [],
  storeId,
  operatorId = 'all',
  dateType,
  period,
  onStoreChange,
  onOperatorChange,
  onDateTypeChange,
  onPeriodChange,
  showOperator = false,
  showDateType = true,
}: StatisticsFilterBarProps) {
  return (
    <div className={`statistics-filter-grid ${showOperator ? 'has-operator' : ''}`}>
      <label className="field">
        <span>Boutique</span>
        <select value={storeId} onChange={(event) => onStoreChange(event.target.value)}>
          <option value="all">Toutes les boutiques</option>
          {stores.map((item) => (
            <option value={item.id} key={item.id}>{item.name}</option>
          ))}
        </select>
      </label>
      {showOperator && (
        <label className="field">
          <span>Opérateur</span>
          <select value={operatorId} onChange={(event) => onOperatorChange?.(event.target.value)}>
            <option value="all">Tous les opérateurs</option>
            {members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}
          </select>
        </label>
      )}
      {showDateType && (
        <label className="field">
          <span>Type date</span>
          <select value={dateType} onChange={(event) => onDateTypeChange(event.target.value)}>
            <option value="created">Date de création</option>
            <option value="modified">Date de modification</option>
          </select>
        </label>
      )}
      <div className="field statistics-date-field">
        <span>Date</span>
        <div className="statistics-date-range">
          <input
            aria-label="Date de début"
            type="date"
            value={period.start}
            onChange={(event) => onPeriodChange({ ...period, start: event.target.value })}
          />
          <span>—</span>
          <input
            aria-label="Date de fin"
            type="date"
            min={period.start}
            value={period.end}
            onChange={(event) => onPeriodChange({ ...period, end: event.target.value })}
          />
        </div>
      </div>
      <button className="button primary statistics-search" type="button" aria-label="Appliquer les filtres">
        <Search size={18} />
      </button>
    </div>
  );
}

function StatisticsStatusCard({ label, count, total }: { label: string; count: number; total: number }) {
  const percentage = total ? (count / total) * 100 : 0;
  return (
    <article className="card statistics-status-card">
      <div>
        <h3>{label}</h3>
        <p><strong>{percentage ? `${percentage.toFixed(1)}%` : '0%'}</strong><span>{count} commandes</span></p>
      </div>
      <span className="statistics-status-icon"><TrendingUp size={20} /></span>
    </article>
  );
}

export function StatisticsPage() {
  const { store } = useWorkspace();
  const stores = useStores();
  const anchor = useMemo(() => periodFromDates([]), []);
  const [period, setPeriod] = useState<Period | null>(null);
  const [selectedStore, setSelectedStore] = useState('all');
  const [dateType, setDateType] = useState('created');
  const active = period ?? monthRange(anchor);
  const valid = active.start <= active.end;
  const projectId = store ? store.id : selectedStore;
  const stats = useDashboard({ projectId, from: active.start, to: active.end }, valid);
  const payload = stats.data;
  const currency = payload?.revenue.currency || store?.currency || 'MAD';
  const percent = (value: number | null | undefined) => (value === null || value === undefined ? '—' : `${value.toFixed(1)}%`);
  const amount = (value: number | undefined) => (value === undefined ? '—' : money(value, currency));
  const total = payload?.totals.orders ?? 0;
  const filterProps = {
    stores,
    storeId: selectedStore,
    dateType,
    period: active,
    onStoreChange: setSelectedStore,
    onDateTypeChange: setDateType,
    onPeriodChange: setPeriod,
  };

  return (
    <>
      <PageHeader
        eyebrow={store ? 'ESPACE BOUTIQUE' : 'ESPACE GÉNÉRAL'}
        title={store ? 'Statistiques' : 'Statistiques générales'}
        description={`${store ? 'Cette boutique uniquement' : 'Toutes vos boutiques'} · Indicateurs calculés côté serveur sur l’ensemble des commandes de la période.`}
      />

      {store ? (
        <PeriodFilters anchor={anchor} period={active} onChange={setPeriod} />
      ) : (
        <section className="card statistics-main-filters" aria-label="Filtres des statistiques générales">
          <StatisticsFilterBar {...filterProps} showDateType={false} />
        </section>
      )}
      {!valid && <p role="alert">La date de fin doit suivre la date de début.</p>}
      {stats.isPending && valid && <p className="subtle" role="status"><LoaderCircle className="spin" size={16} /> Chargement des statistiques…</p>}
      {stats.error && (
        <div className="card" role="alert">
          <p className="members-error">{stats.error.message}</p>
          <button type="button" className="button secondary" onClick={() => void stats.refetch()}>Réessayer</button>
        </div>
      )}

      {store ? (
        <>
          <section className="metric-grid dashboard-metrics" aria-label="Indicateurs clés">
            <Metric label="TAUX DE CONFIRMATION" value={percent(payload?.rates.confirmation)} icon={TrendingUp} accent />
            <Metric label="TAUX DE LIVRAISON" value={percent(payload?.rates.delivery)} icon={Package} />
            <Metric label="TAUX DE RETOUR" value={percent(payload?.rates.return)} icon={RotateCcw} badge={payload?.totals.returned_orders ? { text: 'Alerte', type: 'warning' } : undefined} />
            <Metric label="TOTAL COMMANDES" value={payload ? String(total) : '—'} icon={ShoppingBag} accent />
          </section>
          <section className="metric-grid dashboard-metrics" aria-label="Finances">
            <Metric label="CA CONFIRMÉ" value={amount(payload?.revenue.confirmed)} icon={TrendingUp} />
            <Metric label="CA LIVRÉ" value={amount(payload?.revenue.delivered)} icon={Package} accent />
            <Metric label="CA RETOURNÉ" value={amount(payload?.revenue.returned)} icon={RotateCcw} />
            <Metric label="CA TOTAL" value={amount(payload?.revenue.total)} icon={CircleDollarSign} accent />
          </section>
          {payload && total === 0 ? (
            <EmptyState title="Aucune commande sur cette période" text="Modifiez les dates ou choisissez une autre période pour consulter les données." />
          ) : payload && (
            <section className="dashboard-grid dashboard-lists">
              <div className="card">
                <h2 className="section-title">Statistiques des statuts</h2>
                <div className="dashboard-ranking">
                  {payload.status_breakdown.map((row) => <div key={row.status_id} className="dashboard-ranking-row"><span className="badge" style={row.color ? { color: row.color } : undefined}>{row.label}</span><strong>{row.count}</strong></div>)}
                </div>
              </div>
              <div className="card">
                <h2 className="section-title">Top produits commandés</h2>
                <div className="dashboard-ranking products">
                  {payload.top_products.length === 0 && <p className="subtle">Aucun produit sur la période.</p>}
                  {payload.top_products.map((product) => <div key={`${product.product_id}-${product.name}`} className="dashboard-ranking-row"><span>{product.name}</span><strong>{product.quantity} ventes</strong></div>)}
                </div>
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <section className="statistics-status-section">
            <h2>Les Statuts de confirmation</h2>
            <div className="statistics-status-grid">
              {CONFIRMATION_STATUS_ROWS.map((row) => <StatisticsStatusCard key={row.label} label={row.label} count={countByNames(payload, row.names)} total={total} />)}
            </div>
          </section>
          <section className="statistics-status-section">
            <h2>Les Statuts de livraison</h2>
            <div className="statistics-status-grid">
              {DELIVERY_STATUS_ROWS.map((row) => <StatisticsStatusCard key={row.label} label={row.label} count={countByNames(payload, row.names)} total={total} />)}
            </div>
          </section>
          {payload && (
            <section className="dashboard-grid dashboard-lists">
              <div className="card">
                <h2 className="section-title">Commandes par boutique</h2>
                <div className="dashboard-ranking">
                  {payload.by_project.length === 0 && <p className="subtle">Aucune commande sur la période.</p>}
                  {payload.by_project.map((row) => <div key={String(row.id)} className="dashboard-ranking-row"><span>{row.label}</span><strong>{row.count}</strong></div>)}
                </div>
              </div>
              <div className="card">
                <h2 className="section-title">Top produits commandés</h2>
                <div className="dashboard-ranking products">
                  {payload.top_products.length === 0 && <p className="subtle">Aucun produit sur la période.</p>}
                  {payload.top_products.map((product) => <div key={`${product.product_id}-${product.name}`} className="dashboard-ranking-row"><span>{product.name}</span><strong>{product.quantity} ventes</strong></div>)}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}

export function AnalysisPage() {
  const stores = useStores();
  const members = useOwnerMembers();
  const anchor = useMemo(() => periodFromDates([]), []);
  const [period, setPeriod] = useState<Period | null>(null);
  const [selectedStore, setSelectedStore] = useState('all');
  const [selectedOperator, setSelectedOperator] = useState('all');
  const [dateType, setDateType] = useState('created');
  const active = period ?? monthRange(anchor);
  const valid = active.start <= active.end;
  const stats = useDashboard({ projectId: selectedStore, operatorId: selectedOperator, from: active.start, to: active.end }, valid);
  const payload = stats.data;
  const currency = payload?.revenue.currency || 'MAD';
  const total = payload?.totals.orders ?? 0;
  const percent = (value: number | null | undefined) => (value === null || value === undefined ? '—' : `${value.toFixed(1)}%`);
  const amount = (value: number | undefined) => (value === undefined ? '—' : money(value, currency));
  const confirmationRows = (payload?.status_breakdown ?? []).filter((row) => !DELIVERY_STATUS_NAMES.has(row.name.toUpperCase()));
  const deliveryRows = (payload?.status_breakdown ?? []).filter((row) => DELIVERY_STATUS_NAMES.has(row.name.toUpperCase()));
  const filterProps = {
    stores,
    members,
    storeId: selectedStore,
    operatorId: selectedOperator,
    dateType,
    period: active,
    onStoreChange: setSelectedStore,
    onOperatorChange: setSelectedOperator,
    onDateTypeChange: setDateType,
    onPeriodChange: setPeriod,
  };
  const rate = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '—');

  return (
    <>
      <PageHeader
        eyebrow="ESPACE GÉNÉRAL"
        title="Analyse générale"
        description="Analyse consolidée des boutiques, opérateurs, produits et sociétés de livraison, calculée côté serveur."
      />
      <section className="card analysis-main-panel">
        <StatisticsFilterBar {...filterProps} showOperator showDateType={false} />
        {!valid && <p role="alert">La date de fin doit suivre la date de début.</p>}
        {stats.isPending && valid && <p className="subtle" role="status"><LoaderCircle className="spin" size={16} /> Chargement…</p>}
        {stats.error && <p className="members-error" role="alert">{stats.error.message} <button type="button" className="button secondary" onClick={() => void stats.refetch()}>Réessayer</button></p>}
        <div className="metric-grid dashboard-metrics analysis-metrics">
          <Metric label="TAUX DE CONFIRMATION" value={percent(payload?.rates.confirmation)} icon={TrendingUp} accent />
          <Metric label="TAUX DE LIVRAISON" value={percent(payload?.rates.delivery)} icon={Package} />
          <Metric label="TAUX DE RETOUR" value={percent(payload?.rates.return)} icon={RotateCcw} />
          <Metric label="NB COMMANDES" value={payload ? String(total) : '—'} icon={ShoppingBag} accent />
          <Metric label="CA COMMANDES CONFIRMÉES" value={amount(payload?.revenue.confirmed)} icon={CircleDollarSign} />
          <Metric label="CA COMMANDES LIVRÉES" value={amount(payload?.revenue.delivered)} icon={CircleDollarSign} accent />
          <Metric label="CA COMMANDES RETOURNÉES" value={amount(payload?.revenue.returned)} icon={CircleDollarSign} />
          <Metric label="CA TOTAL DES COMMANDES" value={amount(payload?.revenue.total)} icon={CircleDollarSign} accent />
        </div>
      </section>

      <section className="analysis-section">
        <h2>Statistiques des statuts</h2>
        <div className="analysis-two-columns">
          <article className="card analysis-detail-card">
            <h3>Statuts de confirmation</h3>
            <div className="dashboard-ranking">
              {confirmationRows.length === 0 && <p className="subtle">Aucune commande sur la période.</p>}
              {confirmationRows.map((row) => <div className="dashboard-ranking-row" key={row.status_id}><span>{row.label}</span><strong>{row.count}</strong></div>)}
            </div>
          </article>
          <article className="card analysis-detail-card">
            <h3>Statuts de livraison</h3>
            <div className="dashboard-ranking">
              {deliveryRows.length === 0 && <p className="subtle">Aucune commande en livraison sur la période.</p>}
              {deliveryRows.map((row) => <div className="dashboard-ranking-row" key={row.status_id}><span>{row.label}</span><strong>{row.count}</strong></div>)}
            </div>
          </article>
        </div>
      </section>

      <section className="analysis-section">
        <h2>Statistiques des boutiques et des opérateurs</h2>
        <article className="card analysis-detail-card analysis-operator-card">
          <h3>Commandes par boutique</h3>
          <div className="analysis-operator-visual">
            <div><span>Total</span><strong>{total}</strong><small>commandes sur la période</small></div>
            <div className="analysis-store-bars">
              {(payload?.by_project ?? []).map((row) => <span key={String(row.id)}><i style={{ height: `${Math.max(8, (row.count / Math.max(total, 1)) * 120)}px`, background: 'var(--primary)' }} /><small>{row.label}</small></span>)}
            </div>
          </div>
        </article>
        <article className="card analysis-detail-card">
          <h3>Opérateurs (commandes et taux de confirmation)</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Opérateur</th><th>Commandes</th><th>Confirmées</th><th>Taux</th><th>Livrées</th><th>Retournées</th></tr></thead>
              <tbody>
                {(payload?.by_operator ?? []).length === 0 && <tr><td colSpan={6} className="subtle">Aucune commande sur la période.</td></tr>}
                {(payload?.by_operator ?? []).map((row) => (
                  <tr key={String(row.id)}><td>{row.id === null ? 'Non affectées' : row.label}</td><td>{row.count}</td><td>{row.confirmed}</td><td>{rate(row.confirmed, row.count)}</td><td>{row.delivered}</td><td>{row.returned}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="analysis-section">
        <h2>Produits et sociétés de livraison</h2>
        <article className="card analysis-detail-card">
          <h3>Top produits</h3>
          <div className="dashboard-ranking products">
            {(payload?.top_products ?? []).length === 0 && <p className="subtle">Aucun produit sur la période.</p>}
            {(payload?.top_products ?? []).map((product) => <div className="dashboard-ranking-row" key={`${product.product_id}-${product.name}`}><span>{product.name}</span><strong>{product.quantity} ventes · {product.orders_count} commandes</strong></div>)}
          </div>
        </article>
        <article className="card analysis-detail-card">
          <h3>Sociétés de livraison</h3>
          <div className="dashboard-ranking products">
            {(payload?.by_company ?? []).length === 0 && <p className="subtle">Aucune commande confiée à une société de livraison sur la période.</p>}
            {(payload?.by_company ?? []).map((row) => <div className="dashboard-ranking-row" key={String(row.id)}><span>{row.id === null ? 'Sans société' : row.label}</span><strong>{row.count} commandes · {row.delivered} livrées · {row.returned} retournées</strong></div>)}
          </div>
        </article>
      </section>
    </>
  );
}

// The accounting plan lives in its own module; re-exported so existing imports keep working.
export { AccountingPage } from './AccountingPage';

export function StoreSettingsPage() {
  const { store, storeId } = useWorkspace();
  const role = useAppStore((s) => s.role);
  const setBackendStores = useAppStore((s) => s.setBackendStores);
  const backendStores = useAppStore((s) => s.backendStores);
  const canEdit = role === 'owner' || role === 'admin';
  const [countries, setCountries] = useState<ProjectOptions['countries']>([]);
  useEffect(() => {
    let active = true;
    if (!canEdit) return;
    workspaceApi.projectOptions().then((data) => { if (active) setCountries(data.countries); }).catch(() => { /* country list is optional here */ });
    return () => { active = false; };
  }, [canEdit]);
  if (!store || !storeId) return null;
  // Replace the store in the shared list so the sidebar, switcher and cards
  // pick up the saved name/logo without a full reload.
  const apply = (profile: StoreProfile) =>
    setBackendStores((backendStores ?? []).map((item) => item.id === profile.id ? { ...item, name: profile.name, active: profile.active, logo: profile.logo ?? undefined, email: profile.email ?? undefined, phone: profile.phone ?? undefined, country: profile.country ?? undefined, country_id: profile.country_id, currency: profile.currency ?? undefined } : item));
  // Keyed by store id only: switching stores resets the form, saving keeps it
  // mounted so the confirmation message stays visible.
  return <StoreSettingsForm key={store.id} store={store} canEdit={canEdit} countries={countries} onSaved={apply} />;
}

function StoreSettingsForm({ store, canEdit, countries, onSaved }: { store: Store; canEdit: boolean; countries: ProjectOptions['countries']; onSaved: (profile: StoreProfile) => void }) {
  const [form, setForm] = useState({ name: store.name, email: store.email ?? '', phone: store.phone ?? '', country: store.country_id ? String(store.country_id) : '', currency: store.currency ?? '' });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [removeLogo, setRemoveLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // Synchronous guard: a double click lands before React re-renders `saving`.
  const inFlight = useRef(false);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const reset = () => {
    setForm({ name: store.name, email: store.email ?? '', phone: store.phone ?? '', country: store.country_id ? String(store.country_id) : '', currency: store.currency ?? '' });
    setLogoFile(null); setPreview(''); setRemoveLogo(false); setFieldErrors({}); setError(''); setMessage('');
  };
  const pickLogo = (file: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    if (!file) { setLogoFile(null); setPreview(''); return; }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setFieldErrors((current) => ({ ...current, logo: 'Choisissez une image PNG, JPG ou WebP de 5 Mo maximum.' }));
      return;
    }
    setFieldErrors((current) => { const next = { ...current }; delete next.logo; return next; });
    setLogoFile(file); setPreview(URL.createObjectURL(file)); setRemoveLogo(false);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || inFlight.current) return;
    inFlight.current = true;
    setSaving(true); setError(''); setMessage(''); setFieldErrors({});
    try {
      const body = new FormData();
      body.set('name', form.name.trim());
      body.set('email', form.email.trim());
      body.set('phone', form.phone.trim());
      if (form.country) body.set('country', form.country);
      if (form.currency) body.set('currency', form.currency);
      if (logoFile) body.set('logo', logoFile);
      if (removeLogo && !logoFile) body.set('remove_logo', '1');
      const { data } = await workspaceApi.updateProject(store.id, body);
      onSaved(data);
      if (preview) URL.revokeObjectURL(preview);
      setLogoFile(null); setPreview(''); setRemoveLogo(false);
      setMessage('Boutique enregistrée.');
    } catch (caught) {
      if (caught instanceof ApiError && caught.kind === 'validation') {
        setFieldErrors(Object.fromEntries(Object.entries(caught.errors).map(([key, value]) => [key, value[0] ?? ''])));
      }
      setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };
  const toggleActive = async () => {
    if (toggling) return;
    setToggling(true); setError(''); setMessage('');
    try {
      const { data } = await workspaceApi.setProjectActive(store.id, !store.active);
      onSaved(data);
      setMessage(data.active ? 'Boutique activée.' : 'Boutique mise en pause.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Changement impossible.');
    } finally {
      setToggling(false);
    }
  };
  const shownLogo = removeLogo ? undefined : (preview || store.logo);
  return (
    <>
      <PageHeader
        eyebrow={store.name}
        title="Paramètres boutique"
        description="Identité de la boutique telle qu’enregistrée dans votre compte GrowMax."
        action={canEdit ? <button type="button" className={`button ${store.active ? 'secondary' : 'primary'}`} disabled={toggling} onClick={() => void toggleActive()}>{toggling ? '…' : store.active ? 'Mettre en pause' : 'Activer la boutique'}</button> : undefined}
      />
      <form className="card form-card" onSubmit={(event) => void submit(event)} onReset={(event) => { event.preventDefault(); reset(); }}>
        <div className="form-grid">
          <div className="full">
            <StoreLogo store={{ ...store, logo: shownLogo }} />
          </div>
          <label className="field">
            Nom de la boutique
            <input name="name" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={!canEdit} />
            {fieldErrors.name && <small className="members-error">{fieldErrors.name}</small>}
          </label>
          <label className="field">
            Email boutique
            <input name="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={!canEdit} />
            {fieldErrors.email && <small className="members-error">{fieldErrors.email}</small>}
          </label>
          <label className="field">
            Téléphone
            <input name="phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} disabled={!canEdit} placeholder="+212 6…" />
            {fieldErrors.phone && <small className="members-error">{fieldErrors.phone}</small>}
          </label>
          <label className="field">
            Devise
            <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} disabled={!canEdit}>
              <option value="">—</option>
              {['MAD', 'EUR', 'USD', 'DZD', 'TND'].map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
          <label className="field">
            Pays
            <select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} disabled={!canEdit || countries.length === 0}>
              <option value="">{store.country || '—'}</option>
              {countries.map((country) => <option key={country.id} value={String(country.id)}>{country.name}</option>)}
            </select>
          </label>
          <label className="field">
            Logo de la boutique (PNG, JPG ou WebP · 5 Mo max.)
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={!canEdit} onChange={(event) => pickLogo(event.target.files?.[0] ?? null)} />
            {fieldErrors.logo && <small className="members-error">{fieldErrors.logo}</small>}
            {(store.logo || preview) && canEdit && (
              <button type="button" className="button secondary" onClick={() => { pickLogo(null); setRemoveLogo(true); }}>Retirer le logo</button>
            )}
          </label>
          <div className="full row">
            <button className="button primary" type="submit" disabled={!canEdit || saving}>
              <StoreIcon size={17} />
              {saving ? 'Enregistrement…' : 'Enregistrer la boutique'}
            </button>
            <button className="button secondary" type="reset" disabled={saving}>Annuler</button>
            {!canEdit && <span className="subtle">Lecture seule : réservé à l’administrateur.</span>}
          </div>
        </div>
        {message && <p role="status">{message}</p>}
        {error && <p className="members-error" role="alert">{error}</p>}
      </form>
    </>
  );
}
