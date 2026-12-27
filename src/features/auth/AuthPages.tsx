import { api } from '../../lib/apiClient';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, Globe, Lock, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAppStore } from '../../lib/store';
import { setLanguage } from '../../i18n';
import { login as backendLogin } from '../../lib/sellerApi';

const loginSchema = z.object({
  email: z.string().optional(),
  password: z.string().optional(),
});
type LoginData = z.infer<typeof loginSchema>;

/** Decorative badges scattered around the card; positions are percentages of the viewport. */
const bubbles = [
  { title: 'Stock', text: 'en temps réel', top: '9%', left: '43%', size: 172 },
  { title: 'Statistiques', text: 'en direct', top: '40%', left: '95%', size: 164 },
  { title: '30+', text: 'sociétés de livraison', top: '86%', left: '7%', size: 158 },
  { title: 'Confirmation', text: 'et suivi', top: '91%', left: '82%', size: 148 },
];

function LanguageSwitcher() {
  const { i18n } = useTranslation();
  return (
    <div className="auth-languages">
      <Globe size={18} />
      {['fr', 'en', 'ar'].map((code) => (
        <button
          key={code}
          type="button"
          className={i18n.language === code ? 'active' : ''}
          aria-pressed={i18n.language === code}
          onClick={() => setLanguage(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

function AuthLayout({ eyebrow, title, text, children }: {
  eyebrow: string;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <main className="auth-page">
      <div className="auth-bubbles" aria-hidden="true">
        {bubbles.map((bubble) => (
          <span
            key={bubble.title}
            className="auth-bubble"
            style={{ top: bubble.top, left: bubble.left, width: bubble.size, height: bubble.size }}
          >
            <strong>{bubble.title}</strong>
            <small>{bubble.text}</small>
          </span>
        ))}
        <span className="auth-orb one" />
        <span className="auth-orb two" />
      </div>
      <LanguageSwitcher />
      <div className="auth-card">
        <aside className="auth-visual">
          <span className="auth-badge">{eyebrow}</span>
          <div>
            <h1>{title}</h1>
            <p>{text}</p>
          </div>
          <div className="auth-logo">
            <span className="auth-logo-inner">
              <span className="brand-name">GROWMAX</span>
            </span>
          </div>
          <small className="auth-copyright">GrowMax Store Manager © {new Date().getFullYear()}</small>
        </aside>
        <section className="auth-panel">{children}</section>
      </div>
    </main>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const setAuthenticatedSession = useAppStore((s) => s.setAuthenticatedSession);
  const [pending, setPending] = useState(false);
  const [reveal, setReveal] = useState(false);
  const {
    register,
    handleSubmit,
  } = useForm<LoginData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const submit = handleSubmit(async (data) => {
    setPending(true);
    try {
      if (data.email && data.password) {
        const session = await backendLogin(data.email, data.password);
        setAuthenticatedSession(session.user.email || data.email, session.token, Number(session.user.is_admin) === 1 ? 'owner' : Number(session.user.is_manager) === 1 ? 'admin' : 'confirmation');
        if (session.user.lang) setLanguage(session.user.lang, false);
        navigate('/app/workspaces');
        return;
      }
    } catch {
      // Backend not available or verification skipped
    } finally {
      setPending(false);
    }
    // Directly log in without requiring backend email and password verification
    setAuthenticatedSession(data.email || 'admin@growmax.test', 'demo-token', 'owner');
    navigate('/app/workspaces');
  });
  return (
    <AuthLayout
      eyebrow="GROWMAX E-COMMERCE"
      title="BIENVENUE"
      text="Votre plateforme unifiée de gestion de boutique, commandes et stocks."
    >
      <h2>Se connecter</h2>
      <p className="auth-lead">Content de vous revoir ! Connectez-vous à votre compte.</p>
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">E-MAIL DU PROJET</label>
          <div className="auth-input">
            <User size={18} />
            <input
              id="email"
              type="text"
              placeholder="Adresse e-mail du projet"
              {...register('email')}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="password">MOT DE PASSE</label>
          <div className="auth-input">
            <Lock size={18} />
            <input
              id="password"
              type={reveal ? 'text' : 'password'}
              placeholder="Votre mot de passe"
              {...register('password')}
            />
            <button
              type="button"
              className="auth-reveal"
              aria-pressed={reveal}
              onClick={() => setReveal(!reveal)}
            >
              {reveal ? <EyeOff size={17} /> : <Eye size={17} />}
              {reveal ? 'MASQUER' : 'AFFICHER'}
            </button>
          </div>
        </div>
        <div className="auth-options">
          <label>
            <input type="checkbox" defaultChecked /> Se souvenir de moi
          </label>
          <a href="#forgot">Mot de passe oublié ?</a>
        </div>
        <button className="button primary auth-submit" type="submit" disabled={pending}>
          {pending ? 'Connexion…' : 'Se connecter'}
        </button>
        <p className="auth-foot">
          Pas encore de compte ? <Link to="/register/scale">Créer un espace</Link>
        </p>
      </form>
    </AuthLayout>
  );
}

const registerSchema = z.object({
  company: z.string().min(2),
  name: z.string().min(2),
  phone: z.string().min(10),
  email: z.string().email(),
  password: z.string().min(8),
  plan: z.string().min(1),
});

export function RegisterPage() {
  const { planId } = useParams();
  const [result, setResult] = useState('');
  const [serverError, setServerError] = useState('');
  const options = useQuery({ queryKey: ['registration-options'], queryFn: () => api.get<{ plans: { code: string; title: string; is_free: number }[] }>('/api/v1/registration-options', { auth: false }) });
  const [reveal, setReveal] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema) });
  return (
    <AuthLayout
      eyebrow={`PLAN ${String(planId || '').toUpperCase()}`}
      title="COMMENCER"
      text="Créez votre compte pour gérer vos boutiques, commandes et stocks."
    >
      <h2>Créer votre espace</h2>{result && <p role="status">{result}</p>}{serverError && <p role="alert">{serverError}</p>}
      <p className="auth-lead">Choisissez votre forfait. L’activation se termine depuis l’e-mail reçu.</p>
      <form
        onSubmit={handleSubmit(async (data) => {
          setServerError('');
          try { const response = await api.post<{ message: string }>('/api/v1/register', data, { auth: false }); setResult(response.message); }
          catch (error) { setServerError(error instanceof Error ? error.message : 'Inscription impossible.'); }
        })}
      >
        <div className="field">
          <label htmlFor="register-plan">FORFAIT</label>
          {options.error ? <p role="alert">Chargement des forfaits impossible. <button type="button" onClick={() => void options.refetch()}>Réessayer</button></p> : <select id="register-plan" {...register('plan')} disabled={!options.data || Boolean(result)}><option value="">Choisir un forfait</option>{options.data?.plans.map((p) => <option key={p.code} value={p.code}>{p.title} — {Number(p.is_free) === 1 ? 'Gratuit' : 'Paiement requis'}</option>)}</select>}
          {errors.plan && <small role="alert">Choisissez un forfait.</small>}
          <label htmlFor="company">SOCIÉTÉ</label>
          <div className="auth-input">
            <User size={18} />
            <input id="company" placeholder="Nom de votre société" {...register('company')} />
          </div>
          {errors.company && <small role="alert">Nom requis</small>}
        </div>
        <div className="auth-row">
          <div className="field">
            <label htmlFor="name">NOM COMPLET</label>
            <div className="auth-input">
              <input id="name" placeholder="Votre nom" {...register('name')} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="phone">TÉLÉPHONE</label>
            <div className="auth-input">
              <input id="phone" placeholder="+212 6…" {...register('phone')} />
            </div>
          </div>
        </div>
        <div className="field">
          <label htmlFor="register-email">E-MAIL DU PROJET</label>
          <div className="auth-input">
            <User size={18} />
            <input
              id="register-email"
              type="email"
              placeholder="Adresse e-mail du projet"
              {...register('email')}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="register-password">MOT DE PASSE</label>
          <div className="auth-input">
            <Lock size={18} />
            <input
              id="register-password"
              type={reveal ? 'text' : 'password'}
              placeholder="8 caractères minimum"
              {...register('password')}
            />
            <button
              type="button"
              className="auth-reveal"
              aria-pressed={reveal}
              onClick={() => setReveal(!reveal)}
            >
              {reveal ? <EyeOff size={17} /> : <Eye size={17} />}
              {reveal ? 'MASQUER' : 'AFFICHER'}
            </button>
          </div>
        </div>
        <button className="button primary auth-submit" type="submit" disabled={isSubmitting || !options.data || Boolean(result)}>
          {isSubmitting ? 'Création…' : 'Créer mon compte'}
        </button>
        <p className="auth-foot">
          J’ai déjà un compte ? <Link to="/login">Se connecter</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
