import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Ban, LockKeyhole } from 'lucide-react';
import { Button } from '../../components/ui';
import { useAppStore } from '../../lib/store';

export function ForbiddenPage() {
  return (
    <div className="card empty">
      <div className="empty-icon">
        <Ban />
      </div>
      <h1>Accès interdit</h1>
      <p className="subtle">Votre rôle ne permet pas d'accéder à ce module.</p>
      <Link className="button primary" to="/app/dashboard">
        Retour au tableau de bord
      </Link>
    </div>
  );
}
export function UpgradePage() {
  return (
    <div className="card empty">
      <div className="empty-icon">
        <LockKeyhole />
      </div>
      <h1>Fonctionnalité du plan Pro</h1>
      <p className="subtle">Mettez à niveau votre abonnement pour activer ce module.</p>
      <Button>Découvrir les plans</Button>
    </div>
  );
}
export function ErrorPage() {
  const navigate = useNavigate();
  return (
    <div className="card empty">
      <div className="empty-icon">
        <AlertTriangle />
      </div>
      <h1>Une erreur est survenue</h1>
      <p className="subtle">Nous n'avons pas pu charger cette page.</p>
      <Button onClick={() => navigate(0)}>Réessayer</Button>
    </div>
  );
}
export function NotFoundPage() {
  return (
    <main className="auth-panel" style={{ minHeight: '100vh' }}>
      <div className="card empty">
        <div className="eyebrow">Erreur 404</div>
        <h1>Cette page n'existe pas</h1>
        <p className="subtle">Le lien est peut-être obsolète ou incorrect.</p>
        <Link
          className="button primary"
          to={useAppStore.getState().authenticated ? '/app/dashboard' : '/login'}
        >
          Retour à l'accueil
        </Link>
      </div>
    </main>
  );
}
