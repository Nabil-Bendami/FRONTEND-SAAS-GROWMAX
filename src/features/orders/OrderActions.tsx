import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Eye, History, MessageCircle, MoreHorizontal, Pencil, Phone, SquarePen, Trash2, Upload, X } from 'lucide-react';
import { useStores, useWorkspaceNavigate } from '../../lib/workspace';
import { changeOrderStatus, deleteOrder, fetchOrder, fetchOrderHistory, type ConfirmationStatusName } from '../../lib/sellerApi';
import { workspaceApi } from '../../lib/workspaceApi';
import { downloadOrder, orderContactLinks } from '../../lib/orderActions';
import type { Order } from '../../types/domain';
import './order-actions.css';

function ActionDialog({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLElement>('button, input, select')?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  return createPortal(<div className="dialog-backdrop order-action-backdrop" onMouseDown={(event) => { if (!busy && event.target === event.currentTarget) onClose(); }}>
    <div ref={dialog} className="dialog-card order-action-dialog" role="dialog" aria-modal="true" aria-labelledby={id} data-i18n-skip onKeyDown={(event) => {
      if (event.key === 'Escape' && !busy) { event.stopPropagation(); onClose(); }
      if (event.key === 'Tab') {
        const items = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)') ?? [])];
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
      <div className="order-action-heading"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label={t('seller.orderActions.close', { defaultValue: 'Fermer' })} disabled={busy} onClick={onClose}><X size={18} /></button></div>
      {children}
    </div>
  </div>, document.body);
}

const statuses: [ConfirmationStatusName, string, string][] = [
  ['NEW ORDER', 'new', 'Nouveau'], ['NO ANSWER', 'no_answer', 'Sans réponse'], ['BUSY', 'busy', 'Occupé'],
  ['CALL LATER', 'call_later', 'Rappeler'], ['CONFIRMED', 'confirmed', 'Confirmé'], ['CANCELLED', 'cancelled', 'Annulé'], ['FAKE ORDER', 'fake', 'Frauduleuse'],
];

export function OrderActions({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const { t, i18n } = useTranslation();
  const navigate = useWorkspaceNavigate();
  const stores = useStores();
  const client = useQueryClient();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [action, setAction] = useState<'history' | 'status' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<ConfirmationStatusName | ''>('');
  const [carrier, setCarrier] = useState('');
  const [note, setNote] = useState('');
  const history = useQuery({ queryKey: ['order-history', order.id], queryFn: () => fetchOrderHistory(order.id), enabled: action === 'history', staleTime: 0 });
  const detail = useQuery({ queryKey: ['order', order.id], queryFn: () => fetchOrder(order.id), enabled: action === 'status', staleTime: 0 });
  const companies = useQuery({ queryKey: ['order-delivery-companies', order.storeId], queryFn: () => workspaceApi.catalog(order.storeId, 'delivery-companies'), enabled: action === 'status' });
  const connected = (companies.data?.data ?? []).filter((item) => item.connected);
  const contacts = orderContactLinks(order.phone, stores.find((store) => store.id === order.storeId)?.country);
  const label = (key: string, fallback: string) => t(`seller.orderActions.${key}`, { defaultValue: fallback });
  const closeMenu = () => { setPosition(null); trigger.current?.focus(); };
  const openDialog = (next: typeof action) => { closeMenu(); setError(''); setStatus(''); setCarrier(''); setNote(''); setAction(next); };

  useEffect(() => {
    if (!position) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const outside = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setPosition(null); };
    const close = () => setPosition(null);
    const scroll = (event: Event) => { if (!menu.current?.contains(event.target as Node)) close(); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('resize', close); window.removeEventListener('scroll', scroll, true); };
  }, [position]);

  const run = async (task: () => Promise<unknown>, close = true) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await task(); if (close) setAction(null); }
    catch (caught) { setError(caught instanceof Error ? caught.message : label('failed', 'Action impossible. Réessayez.')); }
    finally { setBusy(false); }
  };
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['order', order.id] });
    void client.invalidateQueries({ queryKey: ['order-history', order.id] });
    void client.invalidateQueries({ queryKey: ['dashboard'] });
    onChanged();
  };
  const exportFile = (format: 'csv' | 'xlsx') => { closeMenu(); void run(() => downloadOrder(order.id, format), false); };
  const current = detail.data?.statusName;
  const selectedCarrier = carrier || (connected.some((item) => Number(item.id) === detail.data?.companyId) ? String(detail.data?.companyId) : connected.length === 1 ? String(connected[0].id) : '');
  const loading = t('common.loading');

  return <>
    <button ref={trigger} type="button" className="icon-btn" disabled={busy} aria-label={t('seller.orderActions.trigger', { defaultValue: 'Actions de la commande {{number}}', number: order.number })} aria-haspopup="menu" aria-expanded={Boolean(position)} aria-controls={position ? menuId : undefined}
      onClick={() => { if (position) { closeMenu(); return; } const rect = trigger.current!.getBoundingClientRect(); setPosition({ left: Math.max(8, Math.min(rect.right - 252, window.innerWidth - 260)), top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 410)) }); }}>
      <MoreHorizontal size={18} />
    </button>
    {position && createPortal(<div ref={menu} id={menuId} role="menu" className="order-actions-menu" style={position} aria-label={label('menu', 'Actions de la commande')} data-i18n-skip onKeyDown={(event) => {
      const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === 'Escape') { event.preventDefault(); closeMenu(); }
      if (event.key === 'Tab') setPosition(null);
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) { event.preventDefault(); items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); }
    }}>
      <button role="menuitem" onClick={() => { closeMenu(); navigate(`/app/orders/${order.id}/edit`); }}><Pencil size={18} />{label('edit', 'Mettre à jour')}</button>
      <button role="menuitem" onClick={() => openDialog('status')}><SquarePen size={18} />{label('status', 'Changer le statut')}</button>
      <button role="menuitem" onClick={() => openDialog('history')}><History size={18} />{label('history', 'Historiques')}</button>
      <button role="menuitem" onClick={() => exportFile('csv')}><Upload size={18} />{label('csv', 'Exporter CSV')}</button>
      <button role="menuitem" onClick={() => { closeMenu(); navigate(`/app/orders/${order.id}`); }}><Eye size={18} />{label('view', 'Consulter')}</button>
      <button role="menuitem" onClick={() => exportFile('xlsx')}><Upload size={18} />{label('excel', 'Exporter Excel')}</button>
      <button role="menuitem" className="danger" onClick={() => openDialog('delete')}><Trash2 size={18} />{label('delete', 'Supprimer')}</button>
      {contacts.call ? <a role="menuitem" href={contacts.call} onClick={closeMenu}><Phone size={18} />{label('call', 'Appeler destinataire')}</a> : <button role="menuitem" disabled title={label('phoneRequired', 'Ajoutez un numéro de téléphone valide.')}><Phone size={18} />{label('call', 'Appeler destinataire')}</button>}
      {contacts.whatsapp ? <a role="menuitem" href={contacts.whatsapp} target="_blank" rel="noopener noreferrer" onClick={closeMenu}><MessageCircle size={18} />{label('whatsapp', 'Message WhatsApp')}</a> : <button role="menuitem" disabled title={label('internationalPhone', 'Ajoutez un téléphone avec indicatif international.')}><MessageCircle size={18} />{label('whatsapp', 'Message WhatsApp')}</button>}
    </div>, document.body)}
    {error && !action && <span role="alert" className="order-action-error">{error}</span>}
    {action && <ActionDialog title={`${label(action, action === 'history' ? 'Historiques' : action === 'status' ? 'Changer le statut' : 'Supprimer')} · #${order.number}`} busy={busy} onClose={() => { setAction(null); trigger.current?.focus(); }}>
      {error && <p role="alert" className="members-error">{error}</p>}
      {action === 'history' && <div className="timeline">
        {history.isFetching && <p role="status">{loading}</p>}
        {history.error && <p role="alert">{history.error.message} <button onClick={() => void history.refetch()}>{t('common.retry', { defaultValue: 'Réessayer' })}</button></p>}
        {history.data?.length === 0 && <p>{label('noHistory', 'Aucun événement enregistré.')}</p>}
        {history.data?.map((entry) => <div className="timeline-item" key={entry.id}><strong>{entry.statu?.title || entry.statu?.name || label('updated', 'Mise à jour')}</strong><div className="subtle">{entry.created_at && new Date(entry.created_at).toLocaleString(i18n.language)}{entry.user && ` · ${[entry.user.first_name, entry.user.last_name].filter(Boolean).join(' ')}`}</div>{entry.comment && <p>{entry.comment}</p>}</div>)}
      </div>}
      {action === 'delete' && <><p>{label('deleteWarning', 'Cette commande sera supprimée de votre compte. Confirmer la suppression ?')}</p><div className="dialog-actions"><button className="button secondary" disabled={busy} onClick={() => setAction(null)}>{t('common.cancel')}</button><button className="button danger" disabled={busy} onClick={() => void run(async () => { await deleteOrder(order.id); refresh(); })}>{busy ? loading : label('delete', 'Supprimer')}</button></div></>}
      {action === 'status' && <form onSubmit={(event) => { event.preventDefault(); if (!status) return; void run(async () => { await changeOrderStatus(order.id, status, { companyId: status === 'CONFIRMED' ? Number(selectedCarrier) || null : null, statusNote: note }); refresh(); }); }}>
        {detail.error && <p role="alert">{detail.error.message}</p>}
        <label className="field"><span>{label('status', 'Changer le statut')}</span><select required value={status} disabled={busy || detail.isPending || Boolean(detail.error)} onChange={(event) => setStatus(event.target.value as ConfirmationStatusName)}><option value="">{label('chooseStatus', 'Choisir un statut…')}</option>{statuses.filter(([value]) => value !== current).map(([value, key, fallback]) => <option key={value} value={value}>{t(`status.${key}`, { defaultValue: fallback })}</option>)}</select></label>
        {status === 'CONFIRMED' && <label className="field"><span>{label('carrier', 'Société de livraison')}</span><select required value={selectedCarrier} disabled={busy || companies.isPending} onChange={(event) => setCarrier(event.target.value)}><option value="">{companies.isPending ? loading : label('chooseCarrier', 'Choisir une société…')}</option>{connected.map((item) => <option key={item.id} value={String(item.id)}>{item.name}</option>)}</select>{companies.error && <span role="alert">{companies.error.message}</span>}{companies.data && !connected.length && <span>{label('noCarrier', 'Connectez une société de livraison à cette boutique avant de confirmer.')}</span>}</label>}
        <label className="field"><span>{label('note', 'Note de statut (facultatif)')}</span><textarea maxLength={2000} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} /></label>
        <div className="dialog-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => setAction(null)}>{t('common.cancel')}</button><button type="submit" className="button primary" disabled={busy || !status || detail.isPending || Boolean(detail.error) || (status === 'CONFIRMED' && !selectedCarrier)}>{busy ? loading : t('common.save')}</button></div>
      </form>}
    </ActionDialog>}
  </>;
}
