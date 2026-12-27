import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui';
import { subscriptionApi } from '../../lib/subscriptionApi';
import { api, API_BASE } from '../../lib/apiClient';
import { money } from '../../lib/format';

export function SubscriptionPage() {
  const { t } = useTranslation();
  const query = useQuery({ queryKey: ['subscription'], queryFn: subscriptionApi.get });
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [checkout, setCheckout] = useState('');
  const choose = async (code: string) => {
    setPending(code); setError('');
    try {
      const result = await subscriptionApi.checkout(code);
      const data = await api.get<{ checkout_url: string }>(`/api/v1/checkout/${encodeURIComponent(result.code)}`);
      if (new URL(data.checkout_url).origin !== new URL(API_BASE).origin) throw new Error(t('seller.subscription.unavailable', { defaultValue: 'Paiement indisponible.' }));
      setCheckout(data.checkout_url);
    } catch (caught) { setError(caught instanceof Error ? caught.message : t('seller.subscription.unavailable', { defaultValue: 'Paiement indisponible.' })); }
    finally { setPending(''); }
  };
  return <>
    <Link className="members-back" to="/app/workspaces">{t('seller.ui.back', { defaultValue: 'Retour' })}</Link>
    <PageHeader title={t('seller.subscription.title', { defaultValue: 'Abonnement' })} description={t('seller.subscription.intro', { defaultValue: 'Consultez votre forfait et choisissez un forfait adapté à votre équipe.' })} />
    {query.isPending ? <p role="status">{t('common.loading')}</p> : query.error ? <p role="alert">{query.error.message}</p> : query.data?.current && <>
      <section className="card form-card"><h2>{query.data.current.title || '—'}</h2><p>{t('seller.subscription.usage', { defaultValue: '{{used}} / {{limit}} utilisateurs', used: query.data.current.users_used, limit: query.data.current.users_limit ?? '∞' })}</p><p>{t('seller.subscription.adminIncluded', { defaultValue: 'Le compte administrateur est inclus dans cette limite.' })}</p></section>
      <div className="workspace-module-grid">{query.data.plans.map((plan) => <section className="card workspace-module-card" key={plan.code}>
        <h2>{plan.title}</h2><p>{t('seller.subscription.capacity', { defaultValue: '{{users}} utilisateurs · {{stores}} boutiques', users: plan.users_limit, stores: plan.stores_limit })}</p>
        <strong>{money(Number(plan.monthly_price || 0))} / {t('seller.subscription.month', { defaultValue: 'mois' })}</strong>
        {plan.code === query.data.current.code ? <span className="badge">{t('seller.shell.currentPlan', { defaultValue: 'Plan actuel' })}</span> : !plan.is_free && <button className="button primary" disabled={Boolean(pending)} onClick={() => void choose(plan.code)}>{pending === plan.code ? t('common.loading') : t('seller.subscription.choose', { defaultValue: 'Choisir ce forfait' })}</button>}
      </section>)}</div>
    </>}
    {error && <p role="alert" className="members-error">{error}</p>}
    {checkout && <section className="card form-card"><h2>{t('seller.subscription.payment', { defaultValue: 'Finaliser le paiement' })}</h2><p>{t('seller.subscription.activation', { defaultValue: 'Votre forfait sera modifié après validation du paiement.' })}</p><iframe className="payment-checkout" style={{ width: '100%', minHeight: 700, border: 0 }} src={checkout} title={t('seller.subscription.payment', { defaultValue: 'Finaliser le paiement' })} referrerPolicy="no-referrer" allow="payment" /></section>}
  </>;
}
