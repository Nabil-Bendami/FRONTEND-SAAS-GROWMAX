import { useEffect, useRef, type ReactNode } from 'react';
import { Check, Inbox, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function Button({ children, variant = 'primary', type = 'button', onClick, disabled, className = '' }: { children: ReactNode; variant?: 'primary' | 'secondary' | 'danger'; type?: 'button' | 'submit'; onClick?: () => void; disabled?: boolean; className?: string }) {
  return <button className={`button ${variant} ${className}`} type={type} onClick={onClick} disabled={disabled}>{children}</button>;
}
export function PageHeader({ title, description, eyebrow = 'GrowMax', action, secondary }: { title: string; description?: string; eyebrow?: string; action?: ReactNode; secondary?: ReactNode }) {
  return <header className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{(action || secondary) && <div className="header-actions">{secondary}{action}</div>}</header>;
}
export function StatusBadge({ value }: { value: string }) {
  const { t } = useTranslation();
  const success = ['confirmed', 'delivered', 'paid', 'connected', 'active', 'closed'].includes(value);
  const warning = ['busy', 'call_later', 'scheduled', 'pending', 'waiting', 'progress'].includes(value);
  const danger = ['cancelled', 'fake', 'refused', 'returned', 'disconnected', 'high'].includes(value);
  return <span className={`badge ${success ? 'success' : warning ? 'warning' : danger ? 'danger' : 'info'}`}>{t(`status.${value}`, { defaultValue: value.replaceAll('_', ' ') })}</span>;
}
export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="card empty"><div className="empty-icon"><Inbox /></div><h2>{title}</h2><p className="subtle">{text}</p>{action}</div>;
}
export function Tabs({ items, active, onChange }: { items: string[]; active: string; onChange: (value: string) => void }) {
  return <div className="tabs" role="tablist">{items.map((item) => <button key={item} className={item === active ? 'active' : ''} onClick={() => onChange(item)} role="tab" aria-selected={item === active}>{item}</button>)}</div>;
}

/** Confirmation modal: closes on Escape and backdrop click, keeps focus on its first action. */
export function ConfirmDialog({ open, title, text, confirmLabel, cancelLabel = 'Annuler', danger = false, busy = false, onConfirm, onCancel }: {
  open: boolean; title: string; text: ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open, onCancel]);
  if (!open) return null;
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
    <div className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-text">
      <span className={`dialog-icon ${danger ? 'danger' : ''}`}>{danger ? <TriangleAlert size={22} /> : <Check size={22} />}</span>
      <h2 id="dialog-title">{title}</h2>
      <div id="dialog-text" className="dialog-text">{text}</div>
      <div className="dialog-actions">
        <button ref={first} type="button" className="button secondary" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
        <button type="button" className={`button ${danger ? 'danger' : 'primary'}`} disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </div>
  </div>;
}
/** Short-lived notification; the parent clears `message` after a delay or on click. */
export function Toast({ message, tone = 'success', onClose }: { message: string; tone?: 'success' | 'error'; onClose: () => void }) {
  useEffect(() => { if (!message) return; const timer = window.setTimeout(onClose, 4200); return () => window.clearTimeout(timer); }, [message, onClose]);
  if (!message) return null;
  return <button type="button" className={`toast toast-${tone}`} role="status" onClick={onClose}>{tone === 'success' ? <Check size={17} /> : <TriangleAlert size={17} />}{message}</button>;
}
