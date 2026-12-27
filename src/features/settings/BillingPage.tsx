import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, CreditCard, Landmark, LayoutGrid, SlidersHorizontal, Wallet, X } from 'lucide-react';
import { api, API_BASE } from '../../lib/apiClient';
import { money } from '../../lib/format';
import { settingsApi, type BillingPeriod, type BillingSettings } from '../../lib/settingsApi';
import { PERIODS, dateOnly, dateTime, errorMessage, useLocale, type TabProps } from './settingsUtils';
import { useSettingsPage } from './useSettingsPage';
import { Help, Loading, ModePill, Section, StatusPill } from './shared';

function BillingTab({ canEdit, notify }: TabProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const query = useQuery({ queryKey: ['settings', 'billing'], queryFn: settingsApi.billing });
  // Defaults to the seller's current billing cycle until they pick another one.
  const [chosenPeriod, setPeriod] = useState<BillingPeriod | null>(null);
  const period: BillingPeriod = chosenPeriod ?? query.data?.current.period ?? 'monthly';
  const [pending, setPending] = useState('');
  const [checkout, setCheckout] = useState<{ url: string; title: string } | null>(null);
  const checkoutRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (checkout) checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [checkout]);

  const choose = async (plan: BillingSettings['plans'][number]) => {
    setPending(plan.code);
    try {
      const { code } = await settingsApi.checkout(plan.code, period);
      const data = await api.get<{ checkout_url: string }>(`/api/v1/checkout/${encodeURIComponent(code)}`);
      if (new URL(data.checkout_url).origin !== new URL(API_BASE).origin) throw new Error(t('seller.subscription.unavailable', { defaultValue: 'Paiement indisponible.' }));
      setCheckout({ url: data.checkout_url, title: plan.title });
    } catch (error) {
      notify(errorMessage(error, t('seller.subscription.unavailable', { defaultValue: 'Paiement indisponible.' })), 'error');
    } finally {
      setPending('');
    }
  };

  if (query.isPending) return <Loading />;
  if (query.error) return <div className="st-alert" role="alert">{query.error.message}</div>;
  const { current, plans, payments, discounts } = query.data;
  const months = PERIODS.find((p) => p.key === period)?.months ?? 1;
  const progress = current.elapsed_ratio === null ? 0 : Math.round(current.elapsed_ratio * 100);

  return (
    <>
      <Help title={t('seller.settings.help.paymentTitle', { defaultValue: 'Comment passer votre paiement ?' })}>
        {t('seller.settings.help.paymentBody', { defaultValue: 'Choisissez une période de facturation, puis un pack. Un écran de paiement sécurisé s’ouvre ici même : carte bancaire, PayPal ou virement avec justificatif. Votre pack est activé dès validation du paiement.' })}
      </Help>

      <Section icon={<Wallet size={18} />} title={t('seller.settings.billing.current', { defaultValue: 'Plan actuel' })}>
        <div className="st-plan-current">
          <div className="st-plan-summary">
            <div className="st-plan-name">
              <h3>{current.title ?? '—'}</h3>
              {current.title && <span className="badge info">{current.title.toUpperCase()}</span>}
            </div>
            <div className="st-plan-price">
              <strong>{money(current.monthly_price, current.currency)}</strong> / {t('seller.subscription.month', { defaultValue: 'mois' })}
              {current.period !== 'monthly' && <> · {t('seller.settings.billing.billed', { defaultValue: 'facturé' })} {t(`seller.settings.period.${current.period}`, { defaultValue: PERIODS.find((p) => p.key === current.period)?.fr })}</>}
            </div>
            <div className="st-plan-meta">
              <div><small>{t('seller.settings.billing.activeUntil', { defaultValue: "Actif jusqu'au" })}</small><strong>{dateOnly(current.end_date, locale)}</strong></div>
              <div><small>{t('seller.settings.billing.users', { defaultValue: 'Utilisateurs' })}</small><strong>{current.users_used} / {current.users_limit ?? '∞'}</strong></div>
              <div><small>{t('seller.settings.billing.stores', { defaultValue: 'Boutiques' })}</small><strong>{current.stores_used} / {current.stores_limit ?? '∞'}</strong></div>
              <div><small>{t('seller.settings.billing.orders', { defaultValue: 'Commandes / mois' })}</small><strong>{current.orders_limit ?? '∞'}</strong></div>
            </div>
            <p className="subtle" style={{ margin: 0 }}>{t('seller.settings.billing.notice', { defaultValue: "Nous vous enverrons une notification à l'expiration de l'abonnement." })}</p>
            {canEdit && <div><a className="button primary" href="#packs">{t('seller.settings.billing.upgrade', { defaultValue: 'Mettre à niveau votre pack' })}</a></div>}
          </div>
          <div className="st-plan-side">
            {current.days_left !== null && (
              <div className={`st-callout ${current.needs_attention ? '' : 'ok'}`}>
                <strong>{current.needs_attention ? t('seller.settings.billing.attention', { defaultValue: 'Nous avons besoin de votre attention !' }) : t('seller.settings.billing.allGood', { defaultValue: 'Votre abonnement est à jour.' })}</strong>
                {current.needs_attention
                  ? t('seller.settings.billing.attentionBody', { defaultValue: 'Votre plan nécessite une mise à jour prochainement.' })
                  : t('seller.settings.billing.allGoodBody', { defaultValue: 'Aucune action requise pour le moment.' })}
              </div>
            )}
            {current.days_left !== null && (
              <div style={{ display: 'grid', gap: 8 }}>
                <strong>{t('seller.settings.billing.endsIn', { defaultValue: 'Votre abonnement prendra fin dans {{days}} jours.', days: current.days_left })}</strong>
                <div className="st-progress"><span style={{ width: `${progress}%` }} /></div>
                <div className="st-progress-label"><span>{dateOnly(current.start_date, locale)}</span><span>{dateOnly(current.end_date, locale)}</span></div>
              </div>
            )}
            <Link className="st-link-outline" to="/app/support/request"><SlidersHorizontal size={16} />{t('seller.settings.billing.custom', { defaultValue: "Vous avez besoin d'un pack sur mesure ?" })}</Link>
          </div>
        </div>
      </Section>

      <section className="st-card" id="packs">
        <div className="st-card-head"><div><h2><LayoutGrid size={18} />{t('seller.settings.billing.packs', { defaultValue: 'Nos packs' })}</h2><p>{t('seller.settings.billing.packsIntro', { defaultValue: 'Les prix affichés correspondent à la période sélectionnée.' })}</p></div></div>
        <div className="st-card-body">
          <div className="st-periods" role="radiogroup">
            {PERIODS.map((p) => {
              const discount = p.key === 'monthly' ? 0 : discounts[p.key];
              return (
                <button key={p.key} type="button" role="radio" aria-checked={period === p.key} className={`st-period ${period === p.key ? 'on' : ''}`} onClick={() => setPeriod(p.key)}>
                  {t(`seller.settings.period.${p.key}`, { defaultValue: p.fr })}
                  {discount > 0 && <span className="save">-{discount}%</span>}
                </button>
              );
            })}
          </div>
          <div className="st-plans">
            {plans.map((plan) => {
              const price = plan.prices[period];
              return (
                <article key={plan.code} className={`st-plan ${plan.is_current ? 'current' : ''}`}>
                  {plan.is_current && <span className="st-plan-ribbon">{t('seller.shell.currentPlan', { defaultValue: 'Plan actuel' })}</span>}
                  <h3>{plan.title}</h3>
                  <div className="st-plan-amount">
                    <span className="cur">{current.currency}</span><span className="num">{Math.round(price).toLocaleString(locale)}</span>
                    <span className="per"> / {t(`seller.settings.perPeriod.${period}`, { defaultValue: period === 'monthly' ? 'mois' : PERIODS.find((p) => p.key === period)?.fr.toLowerCase() })}</span>
                    {months > 1 && <span className="monthly">≈ {money(price / months, current.currency)} / {t('seller.subscription.month', { defaultValue: 'mois' })}</span>}
                  </div>
                  <ul>
                    <li className="yes"><Check size={16} />{t('seller.settings.billing.nUsers', { defaultValue: '{{n}} utilisateurs', n: plan.users_limit })}</li>
                    <li className="yes"><Check size={16} />{t('seller.settings.billing.nStores', { defaultValue: '{{n}} boutiques', n: plan.stores_limit })}</li>
                    <li className="yes"><Check size={16} />{t('seller.settings.billing.nOrders', { defaultValue: '{{n}} commandes', n: plan.orders_limit.toLocaleString(locale) })}</li>
                    {plan.features.map((f) => (
                      <li key={f.id} className={f.included ? 'yes' : 'no'}>{f.included ? <Check size={16} /> : <X size={16} />}{f.title}</li>
                    ))}
                  </ul>
                  {canEdit && (
                    <button type="button" className={`button ${plan.is_current ? 'success' : 'primary'}`} disabled={Boolean(pending)} onClick={() => void choose(plan)}>
                      {pending === plan.code ? t('common.loading') : plan.is_current ? t('seller.settings.billing.renew', { defaultValue: 'Renouveler votre pack actuel' }) : t('seller.settings.billing.upgrade', { defaultValue: 'Mettre à niveau votre pack' })}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {checkout && (
        <div ref={checkoutRef}>
          <Section icon={<CreditCard size={18} />} title={t('seller.subscription.payment', { defaultValue: 'Finaliser le paiement' })} description={t('seller.settings.billing.checkoutIntro', { defaultValue: 'Pack {{plan}} · {{period}}. Votre forfait sera modifié après validation du paiement.', plan: checkout.title, period: t(`seller.settings.period.${period}`, { defaultValue: PERIODS.find((p) => p.key === period)?.fr }) })}>
            <div className="st-checkout">
              <iframe src={checkout.url} title={t('seller.subscription.payment', { defaultValue: 'Finaliser le paiement' })} referrerPolicy="no-referrer" allow="payment" />
              <div><button type="button" className="button secondary" onClick={() => setCheckout(null)}>{t('seller.settings.cancel', { defaultValue: 'Annuler' })}</button></div>
            </div>
          </Section>
        </div>
      )}

      <Section icon={<Landmark size={18} />} title={t('seller.settings.billing.history', { defaultValue: 'Historique de paiements' })}>
        {payments.length === 0 ? (
          <div className="st-empty">{t('seller.settings.billing.noPayments', { defaultValue: 'Aucun paiement enregistré pour le moment.' })}</div>
        ) : (
          <div className="st-table-wrap">
            <table className="st-table">
              <thead><tr>
                <th>{t('seller.settings.table.date', { defaultValue: 'Date de paiement' })}</th>
                <th>{t('seller.settings.table.method', { defaultValue: 'Méthode' })}</th>
                <th>{t('seller.settings.table.type', { defaultValue: 'Type' })}</th>
                <th>{t('seller.settings.table.amount', { defaultValue: 'Montant total' })}</th>
                <th>{t('seller.settings.table.status', { defaultValue: 'Statut' })}</th>
                <th>{t('seller.settings.table.pack', { defaultValue: 'Pack' })}</th>
              </tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{dateTime(p.payment_date, locale)}</td>
                    <td><ModePill mode={p.mode} /></td>
                    <td>{p.period ? t(`seller.settings.period.${p.period}`, { defaultValue: PERIODS.find((x) => x.key === p.period)?.fr ?? p.period }) : '—'}</td>
                    <td><strong>{money(p.amount, p.currency)}</strong></td>
                    <td><StatusPill status={p.status} /></td>
                    <td>{p.pack_title ? <>{t('seller.settings.table.packPrefix', { defaultValue: 'Pack' })} : <strong>{p.pack_title}</strong></> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}


export function BillingPage() {
  const { canEdit, notify, toastNode } = useSettingsPage();
  return (
    <>
      <BillingTab canEdit={canEdit} notify={notify} />
      {toastNode}
    </>
  );
}
