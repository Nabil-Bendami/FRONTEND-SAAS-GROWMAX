import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OrderActions } from './OrderActions';
import type { Order } from '../../types/domain';
const mocks = vi.hoisted(() => ({ navigate: vi.fn(), remove: vi.fn().mockResolvedValue({}), download: vi.fn().mockResolvedValue(undefined), history: vi.fn().mockResolvedValue([]), status: vi.fn().mockResolvedValue({}) }));
vi.mock('../../lib/workspace', () => ({ useStores: () => [{ id: '1', country: 'Morocco' }], useWorkspaceNavigate: () => mocks.navigate }));
vi.mock('../../lib/sellerApi', () => ({ deleteOrder: mocks.remove, fetchOrderHistory: mocks.history, fetchOrder: vi.fn().mockResolvedValue({ statusName: 'NEW ORDER' }), changeOrderStatus: mocks.status }));
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: { catalog: vi.fn().mockResolvedValue({ data: [] }) } }));
vi.mock('../../lib/orderActions', async (original) => ({ ...await original<object>(), downloadOrder: mocks.download }));
const order = { id: '185', number: 'GRM185', storeId: '1', phone: '0677889900' } as Order;
function setup() {
  const changed = vi.fn();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><OrderActions order={order} onChanged={changed} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole('button', { name: /GRM185/ }));
  return changed;
}
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe('order row actions', () => {
  it('shows all nine actions and valid recipient links', () => {
    setup();
    expect(screen.getAllByRole('menuitem')).toHaveLength(9);
    expect(screen.getByRole('menuitem', { name: 'Appeler destinataire' })).toHaveAttribute('href', 'tel:0677889900');
    expect(screen.getByRole('menuitem', { name: 'Message WhatsApp' })).toHaveAttribute('href', 'https://wa.me/212677889900');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /GRM185/ })).toHaveFocus();
  });
  it('opens the editor through workspace navigation', () => {
    setup(); fireEvent.click(screen.getByRole('menuitem', { name: 'Mettre à jour' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/app/orders/185/edit');
  });
  it.each([['Exporter CSV', 'csv'], ['Exporter Excel', 'xlsx']])('downloads %s', async (label, format) => {
    setup(); fireEvent.click(screen.getByRole('menuitem', { name: label }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledWith('185', format));
  });
  it('requires confirmation before deleting and refreshes the list', async () => {
    const changed = setup(); fireEvent.click(screen.getByRole('menuitem', { name: 'Supprimer' }));
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(changed).toHaveBeenCalledOnce());
    expect(mocks.remove).toHaveBeenCalledWith('185');
  });
  it('loads history only when requested', async () => {
    setup(); expect(mocks.history).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Historiques' }));
    await screen.findByText('Aucun événement enregistré.');
    expect(mocks.history).toHaveBeenCalledWith('185');
  });
  it('saves the selected status through the real API contract', async () => {
    const changed = setup(); fireEvent.click(screen.getByRole('menuitem', { name: 'Changer le statut' }));
    await waitFor(() => expect(screen.getByRole('combobox')).not.toBeDisabled());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'CANCELLED' } });
    fireEvent.submit(screen.getByRole('combobox').closest('form')!);
    await waitFor(() => expect(changed).toHaveBeenCalledOnce());
    expect(mocks.status).toHaveBeenCalledWith('185', 'CANCELLED', { companyId: null, statusNote: '' });
  });
});
