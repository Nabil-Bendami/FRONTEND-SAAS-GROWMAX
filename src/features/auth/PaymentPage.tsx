import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, API_BASE } from '../../lib/apiClient';
import './payment.css';

export function PaymentPage() {
  const { code = '' } = useParams();
  const query = useQuery({ queryKey: ['checkout', code], queryFn: () => api.get<{ plan: string; period: string; checkout_url: string }>(`/api/v1/checkout/${encodeURIComponent(code)}`, { auth: false }), retry: false, gcTime: 0 });
  const periods: Record<string, string> = { monthly: 'Mensuel', quarterly: 'Trimestriel', semiannually: 'Semestriel', annually: 'Annuel' };
  const checkout = query.data && new URL(query.data.checkout_url).origin === new URL(API_BASE).origin ? query.data.checkout_url : null;
  return <main className="payment-page"><header><Link to="/login" className="payment-brand">GROWMAX</Link><Link className="button secondary" to="/login">Se connecter</Link></header><section className="payment-intro"><span>FINALISER VOTRE INSCRIPTION</span><h1>Activation de votre compte</h1><p>Vérifiez votre forfait et choisissez votre méthode de paiement.</p></section>{query.isPending ? <p role="status">Chargement de votre demande…</p> : query.error ? <section className="card" role="alert"><h2>Paiement indisponible</h2><p>{query.error.message}</p><button className="button secondary" onClick={() => void query.refetch()}>Réessayer</button><Link className="button ghost" to="/login">Retour à la connexion</Link></section> : checkout ? <><section className="card payment-summary"><div><small>FORFAIT CHOISI</small><h2>{query.data.plan}</h2><p>{periods[query.data.period] ?? query.data.period}</p></div><p>Pour un virement bancaire, ajoutez votre justificatif. Votre compte sera activé après validation du paiement.</p></section><iframe className="payment-checkout" title="Méthodes de paiement et justificatif" src={checkout} referrerPolicy="no-referrer" allow="payment" /><p className="payment-fallback">Le formulaire ne s’affiche pas ? <a href={checkout}>Ouvrir le formulaire de paiement</a></p></> : <p role="alert">Le formulaire de paiement est indisponible.</p>}</main>;
}
