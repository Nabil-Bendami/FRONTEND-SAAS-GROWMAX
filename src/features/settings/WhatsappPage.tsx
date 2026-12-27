import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Landmark, MessageCircle, Upload, Wallet } from 'lucide-react';
import { settingsApi, type WhatsappSettings } from '../../lib/settingsApi';
import { dateTime, errorMessage, usd, useLocale, type TabProps } from './settingsUtils';
import { useSettingsPage } from './useSettingsPage';
import { Loading, ModePill, Section, StatusPill } from './shared';

function WhatsappTab({ canEdit, notify }: TabProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['settings', 'whatsapp'], queryFn: settingsApi.whatsapp });
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'rib' | 'paypal' | 'stripe'>('rib');
  const [file, setFile] = useState<File | null>(null);
  const [copied, setCopied] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);

  const topUp = useMutation({
    mutationFn: ({ value, proof }: { value: number; proof: File }) => settingsApi.topUpWhatsapp(value, proof),
    onSuccess: (data) => {
      client.setQueryData(['settings', 'whatsapp'], data);
      setAmount(''); setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      notify(t('seller.settings.whatsapp.submitted', { defaultValue: 'Paiement enregistré. Il sera validé par notre équipe.' }));
    },
    onError: (error) => notify(errorMessage(error, t('seller.settings.saveFailed', { defaultValue: 'Enregistrement impossible.' })), 'error'),
  });

  const parsed = Number(amount.replace(',', '.'));
  const promo = query.data?.promos?.[method === 'rib' ? 'credit-card' : method] ?? 0;
  const total = useMemo(() => (Number.isFinite(parsed) && parsed > 0 ? Math.max(parsed * (1 - promo / 100), 0) : 0), [parsed, promo]);

  const copy = async (label: string, value: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(label); window.setTimeout(() => setCopied(''), 1600); } catch { /* clipboard unavailable */ }
  };

  if (query.isPending) return <Loading />;
  if (query.error) return <div className="st-alert" role="alert">{query.error.message}</div>;
  const data: WhatsappSettings = query.data;
  const valid = Number.isFinite(parsed) && parsed >= data.min_amount && Boolean(file);

  return (
    <>
      <div className="st-balance">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span className="st-balance-icon"><MessageCircle size={24} /></span>
          <div>
            <small>{t('seller.settings.whatsapp.balance', { defaultValue: 'Votre solde actuel' })}</small>
            <strong>{usd(data.balance, locale)}</strong>
          </div>
        </div>
        <span className="subtle">{t('seller.settings.whatsapp.balanceHint', { defaultValue: 'Le solde est débité à chaque message WhatsApp envoyé par vos automatisations.' })}</span>
      </div>

      <form onSubmit={(e) => {
        e.preventDefault();
        if (!valid || !file || inFlight.current || topUp.isPending) return;
        inFlight.current = true;
        topUp.mutate({ value: parsed, proof: file }, { onSettled: () => { inFlight.current = false; } });
      }}>
        <Section
          icon={<Wallet size={18} />}
          title={t('seller.settings.whatsapp.title', { defaultValue: 'Recharger le solde WhatsApp' })}
          description={t('seller.settings.whatsapp.intro', { defaultValue: 'Choisissez un montant, effectuez le virement puis joignez le justificatif.' })}
          footer={<>
            <button className="button primary" type="submit" disabled={!canEdit || !valid || topUp.isPending || method !== 'rib'}>{topUp.isPending ? t('common.loading') : t('seller.settings.whatsapp.pay', { defaultValue: 'Passer votre paiement' })}</button>
            {!canEdit && <span className="st-foot-note">{t('seller.settings.readOnly', { defaultValue: 'Lecture seule : réservé à l’administrateur.' })}</span>}
          </>}
        >
          <div style={{ display: 'grid', gap: 22 }}>
            <div className="st-grid">
              <label className="st-field">
                <span>{t('seller.settings.whatsapp.amount', { defaultValue: 'Montant à ajouter (minimum {{min}} $)', min: data.min_amount })}</span>
                <input type="number" inputMode="decimal" min={data.min_amount} step="0.5" placeholder="10" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!canEdit} />
              </label>
              <div className="st-field">
                <span>{t('seller.settings.whatsapp.total', { defaultValue: 'Montant total' })}</span>
                <div className="st-total" style={{ minHeight: 46, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong>{usd(total, locale)}</strong>
                  {promo > 0 && total > 0 && <span className="badge success">-{promo}%</span>}
                </div>
              </div>
            </div>

            <div className="st-methods" role="radiogroup">
              {([
                { key: 'rib', label: 'Virement bancaire', icon: <Landmark size={20} />, enabled: true, promoKey: 'credit-card' },
                { key: 'paypal', label: 'PayPal', icon: <strong style={{ fontSize: 12 }}>PP</strong>, enabled: false, promoKey: 'paypal' },
                { key: 'stripe', label: 'Stripe', icon: <strong style={{ fontSize: 12 }}>S</strong>, enabled: false, promoKey: 'stripe' },
              ] as const).map((m) => {
                const p = data.promos?.[m.promoKey] ?? 0;
                return (
                  <label key={m.key} className={`st-method ${method === m.key ? 'on' : ''} ${m.enabled ? '' : 'disabled'}`}>
                    <input type="radio" name="method" value={m.key} checked={method === m.key} disabled={!m.enabled} onChange={() => setMethod(m.key)} />
                    <span className="logo">{m.icon}</span>
                    {t(`seller.settings.mode.${m.key}`, { defaultValue: m.label })}
                    {m.enabled ? (p > 0 && <span className="promo">-{p}%</span>) : <span className="soon">{t('seller.settings.whatsapp.soon', { defaultValue: 'Bientôt' })}</span>}
                  </label>
                );
              })}
            </div>

            <div>
              <h3 style={{ margin: '0 0 12px', fontSize: 18 }}>{t('seller.settings.whatsapp.bankInfo', { defaultValue: 'Informations bancaires' })}</h3>
              <div className="st-bank">
                <h4>{data.bank.label}</h4>
                <div><span>{t('seller.settings.whatsapp.bankName', { defaultValue: 'Nom de la banque' })}</span><span>{data.bank.bank_name}</span></div>
                <div><span>{t('seller.settings.whatsapp.accountName', { defaultValue: 'Identité du compte' })}</span><span>{data.bank.account_name}</span></div>
                {([['RIB', data.bank.rib], ['IBAN', data.bank.iban], ['SWIFT', data.bank.swift]] as const).map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                      <code>{value}</code>
                      <button type="button" className="st-copy" onClick={() => void copy(label, value)} aria-label={`${t('seller.settings.copy', { defaultValue: 'Copier' })} ${label}`}>
                        {copied === label ? <Check size={14} /> : <Copy size={14} />}{copied === label ? t('seller.settings.copied', { defaultValue: 'Copié' }) : t('seller.settings.copy', { defaultValue: 'Copier' })}
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="st-field">
              <span>{t('seller.settings.whatsapp.proof', { defaultValue: 'Votre fichier de paiement' })}</span>
              <label className="st-file">
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,application/pdf" disabled={!canEdit} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <span className="button secondary" style={{ pointerEvents: 'none' }}><Upload size={16} /> {t('seller.settings.whatsapp.chooseFile', { defaultValue: 'Choisir un fichier' })}</span>
                <span className="name">{file ? file.name : t('seller.settings.whatsapp.noFile', { defaultValue: 'Aucun fichier sélectionné · JPG, PNG ou PDF, 5 Mo max.' })}</span>
              </label>
            </div>
          </div>
        </Section>
      </form>

      <Section icon={<Landmark size={18} />} title={t('seller.settings.billing.history', { defaultValue: 'Historique de paiements' })}>
        {data.payments.length === 0 ? (
          <div className="st-empty">{t('seller.settings.billing.noPayments', { defaultValue: 'Aucun paiement enregistré pour le moment.' })}</div>
        ) : (
          <div className="st-table-wrap">
            <table className="st-table">
              <thead><tr>
                <th>{t('seller.settings.table.date', { defaultValue: 'Date de paiement' })}</th>
                <th>{t('seller.settings.table.method', { defaultValue: 'Méthode' })}</th>
                <th>{t('seller.settings.table.amount', { defaultValue: 'Montant total' })}</th>
                <th>{t('seller.settings.table.status', { defaultValue: 'Statut' })}</th>
              </tr></thead>
              <tbody>
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{dateTime(p.payment_date, locale)}</td>
                    <td><ModePill mode={p.mode} /></td>
                    <td><strong>{usd(p.amount, locale)}</strong></td>
                    <td><StatusPill status={p.status} /></td>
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


export function WhatsappPage() {
  const { canEdit, notify, toastNode } = useSettingsPage();
  return (
    <>
      <WhatsappTab canEdit={canEdit} notify={notify} />
      {toastNode}
    </>
  );
}
