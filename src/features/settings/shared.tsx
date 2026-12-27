import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { PaymentStatus } from '../../lib/settingsApi';
import '../../styles/settings.css';

/** Presentational building blocks of the Settings pages. */

export function Help({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="st-help">
      <summary>{title}<ChevronRight size={18} /></summary>
      <div className="st-help-body">{children}</div>
    </details>
  );
}

export function Section({ icon, title, description, children, footer }: { icon: ReactNode; title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="st-card">
      <div className="st-card-head">
        <div>
          <h2>{icon}{title}</h2>
          {description && <p>{description}</p>}
        </div>
      </div>
      <div className="st-card-body">{children}</div>
      {footer && <div className="st-card-foot">{footer}</div>}
    </section>
  );
}

export function YesNo({ value, onChange, disabled, yes, no }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean; yes: string; no: string }) {
  return (
    <div className="st-seg" role="radiogroup">
      <button type="button" role="radio" aria-checked={value} className={value ? 'on' : ''} disabled={disabled} onClick={() => onChange(true)}>{yes}</button>
      <button type="button" role="radio" aria-checked={!value} className={!value ? 'on neutral' : ''} disabled={disabled} onClick={() => onChange(false)}>{no}</button>
    </div>
  );
}

export function StatusPill({ status }: { status: PaymentStatus }) {
  const { t } = useTranslation();
  const tone = status === 'confirmed' ? 'success' : status === 'pending' ? 'warning' : 'danger';
  const label = { confirmed: 'Confirmé', pending: 'En attente', refused: 'Refusé', fake: 'Faux paiement' }[status];
  return <span className={`badge ${tone}`}>{t(`seller.settings.payment.${status}`, { defaultValue: label })}</span>;
}

export function ModePill({ mode }: { mode: string | null }) {
  const { t } = useTranslation();
  const label = { rib: 'Virement bancaire', paypal: 'PayPal', stripe: 'Stripe', payzone: 'Carte bancaire' }[mode ?? ''] ?? (mode || '—');
  return <span className="st-mode">{t(`seller.settings.mode.${mode}`, { defaultValue: label })}</span>;
}

export function Loading() {
  return (
    <div className="st-card"><div className="st-card-body" style={{ display: 'grid', gap: 14 }}>
      <div className="st-skeleton" style={{ width: '40%' }} /><div className="st-skeleton" /><div className="st-skeleton" style={{ width: '70%' }} />
    </div></div>
  );
}
