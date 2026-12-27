import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Clock3,
  GraduationCap,
  Heart,
  LoaderCircle,
  MessageCircle,
  MessagesSquare,
  UsersRound,
} from 'lucide-react';
import { EmptyState, PageHeader, StatusBadge } from '../../components/ui';
import { useAppStore } from '../../lib/store';
import { workspaceApi, type GeneralResources } from '../../lib/workspaceApi';

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('fr-MA', { dateStyle: 'medium' }).format(new Date(value))
    : '';

function SectionHeader({ icon: Icon, eyebrow, title, description, count, actionTo, actionLabel }: {
  icon: typeof MessagesSquare;
  eyebrow: string;
  title: string;
  description: string;
  count: number;
  actionTo?: string;
  actionLabel?: string;
}) {
  return (
    <header className="general-resource-section-head">
      <span className="metric-icon"><Icon size={23} /></span>
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <span className="badge">{count}</span>
      {actionTo && <Link className="button secondary" to={actionTo}>{actionLabel || 'Ouvrir'}</Link>}
    </header>
  );
}

function CommunitySpacePage({ page }: { page: 'chats' | 'community' | 'formations' }) {
  const authenticated = useAppStore((state) => state.authenticated);
  const [resources, setResources] = useState<GeneralResources | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      if (!authenticated) {
        setError('Connectez-vous avec votre compte GrowMax pour accéder à cet espace.');
        setLoading(false);
        return;
      }
      try {
        const response = await workspaceApi.generalResources();
        if (active) setResources(response.data);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Chargement impossible.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [authenticated]);

  return (
    <div className="general-resources-page">
      <PageHeader
        eyebrow="ESPACE COMMUNAUTÉ"
        title={page === 'chats' ? 'Mes tickets (Chat)' : page === 'formations' ? 'Formations & stratégies' : 'Communauté GrowMax'}
        description={page === 'chats' ? 'Retrouvez vos conversations avec le support.' : page === 'formations' ? 'Développez vos compétences avec les formations GrowMax.' : 'Retrouvez les échanges de la communauté GrowMax.'}
      />

      {loading ? (
        <div className="card accounting-loading"><LoaderCircle className="spin" /><span>Chargement…</span></div>
      ) : error || !resources ? (
        <EmptyState title="Données indisponibles" text={error || 'Aucune donnée reçue.'} action={<Link className="button secondary" to="/app/workspaces">Retour aux espaces</Link>} />
      ) : (
        <div className="card general-resources-hub">
          {page === 'chats' && <section id="chats" className="general-resource-section">
            <SectionHeader icon={MessagesSquare} eyebrow="ÉCHANGES PRIVÉS" title="Chats"
              description="Suivez vos demandes et reprenez une conversation avec le support." count={resources.chats.count} actionTo="/app/support/request" actionLabel="Nouvelle demande" />
            {resources.chats.items.length ? (
              <div className="general-resource-list">
                {resources.chats.items.map((ticket) => (
                  <article key={ticket.id} className="general-resource-row">
                    <span className="resource-row-icon"><MessageCircle size={18} /></span>
                    <span><strong>{ticket.subject}</strong><small>{[ticket.department, ticket.store, formatDate(ticket.created_at)].filter(Boolean).join(' · ')}</small></span>
                    <StatusBadge value={ticket.status === 'new' ? 'pending' : ticket.status === 'in_progress' ? 'progress' : 'closed'} />
                  </article>
                ))}
              </div>
            ) : <p className="resource-empty">Aucune conversation pour le moment.</p>}
          </section>}

          {page === 'community' && <section id="community" className="general-resource-section">
            <SectionHeader icon={UsersRound} eyebrow="RÉSEAU GROWMAX" title="Communauté"
              description="Découvrez les derniers échanges approuvés de la communauté." count={resources.community.count} />
            {resources.community.items.length ? (
              <div className="general-resource-list">
                {resources.community.items.map((post) => (
                  <article key={post.id} className="general-community-post">
                    <div className="resource-author">
                      {post.author_image ? <img src={post.author_image} alt="" /> : <span>{post.author.slice(0, 1).toUpperCase()}</span>}
                      <div><strong>{post.author}</strong><small>{formatDate(post.created_at)}</small></div>
                    </div>
                    <p>{post.content}</p>
                    <div className="resource-reactions"><span><Heart size={14} />{post.likes_count}</span><span><MessageCircle size={14} />{post.comments_count}</span></div>
                  </article>
                ))}
              </div>
            ) : <p className="resource-empty">Aucune publication approuvée pour le moment.</p>}
          </section>}

          {page === 'formations' && <section id="formations" className="general-resource-section">
            <SectionHeader icon={GraduationCap} eyebrow="ACADEMY" title="Formations"
              description="Retrouvez les formations actives et leur contenu vidéo." count={resources.formations.count} />
            {resources.formations.items.length ? (
              <div className="general-training-grid">
                {resources.formations.items.map((formation) => (
                  <article key={formation.id} className="general-training-card">
                    <span className="training-visual">{resources.formations.image_url ? <img src={resources.formations.image_url} alt="" /> : <BookOpen size={32} />}</span>
                    <span className="eyebrow">{formation.category || 'FORMATION'}</span>
                    <strong>{formation.title}</strong>
                    <small><Clock3 size={14} />{formation.videos_count} vidéo{formation.videos_count === 1 ? '' : 's'}{formation.minutes ? ` · ${formation.minutes} min` : ''}</small>
                  </article>
                ))}
              </div>
            ) : <p className="resource-empty">Aucune formation active pour le moment.</p>}
          </section>}
        </div>
      )}
    </div>
  );
}

export function CommunityChatsPage() { return <CommunitySpacePage page="chats" />; }
export function CommunityFeedPage() { return <CommunitySpacePage page="community" />; }
export function CommunityFormationsPage() { return <CommunitySpacePage page="formations" />; }
