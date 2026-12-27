import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StockCatalog, StockKpis, StockProduct } from '../../lib/stockApi';
import { StockWorkspace } from './StockWorkspace';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  kpis: vi.fn(),
  remove: vi.fn().mockResolvedValue({ deleted: true }),
  download: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../lib/workspace', async (original) => ({
  ...await original<object>(),
  useWorkspace: () => ({ storeId: '7', store: undefined, base: '/app/store/7' }),
}));
vi.mock('../../lib/stockApi', async (original) => ({
  ...await original<object>(),
  stockApi: { list: mocks.list, kpis: mocks.kpis, remove: mocks.remove },
  downloadStock: mocks.download,
}));

const product = (over: Partial<StockProduct> = {}): StockProduct => ({
  id: 1, code: 'VET-S-NOIR', name: 'T-shirt essentiel', description: '', image: null,
  quantity: 40, buying_price: 80, selling_price: 200, active: true, is_variant: true,
  variants_count: 2, stock_status: 'in_stock', created_at: '2026-01-10T09:00:00+00:00',
  updated_at: '2026-01-10T09:00:00+00:00', ...over,
});
const kpis = (over: Partial<StockKpis> = {}): { data: StockKpis } => ({ data: {
  total_products: 3, total_quantity: 43, active_products: 2, low_stock: 1, out_of_stock: 1,
  stock_value: 460, outgoing_products: 2, outgoing_variants: 3, outgoing_quantity: 7,
  low_stock_threshold: 5, currency: 'MAD', ...over,
} });
const catalog = (rows: StockProduct[], over: Partial<StockCatalog> = {}): StockCatalog => ({
  project: { id: '7', name: 'Boutique' }, can_manage: true, total: rows.length,
  low_stock_threshold: 5, currency: 'MAD', types: [], data: rows,
  meta: { current_page: 1, last_page: 1, per_page: 10, total: rows.length, from: 1, to: rows.length, sort: 'created_at', direction: 'desc' },
  ...over,
});

function setup(url = '/app/store/7/stock') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <Routes><Route path="/app/store/:activeStoreId/stock" element={<StockWorkspace />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const lastListCall = () => mocks.list.mock.calls[mocks.list.mock.calls.length - 1][1];

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.remove.mockReset().mockResolvedValue({ deleted: true }); mocks.download.mockReset().mockResolvedValue(undefined); });

describe('stock management page', () => {
  it('renders every KPI from the API aggregates and the product row', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    setup();

    const indicators = await screen.findByRole('region', { name: 'Indicateurs du stock' });
    for (const [labelText, value] of [
      ['PRODUITS', '3'], ['QUANTITÉ DISPONIBLE', '43'], ['PRODUITS SORTANTS', '2'],
      ['QUANTITÉ SORTANTE', '7'], ['STOCK FAIBLE', '1'], ['RUPTURES', '1'],
      ['DÉCLINAISONS SORTANTES', '3'],
    ] as const) {
      const card = within(indicators).getByText(labelText).closest('.metric') as HTMLElement;
      expect(within(card).getByText(value)).toBeInTheDocument();
    }
    expect(within(indicators).getByText('VALEUR DU STOCK')).toBeInTheDocument();
    expect(within(indicators).getByText('5 unité(s) ou moins')).toBeInTheDocument();

    const row = screen.getByRole('link', { name: 'T-shirt essentiel' }).closest('tr') as HTMLElement;
    expect(within(row).getByText('VET-S-NOIR')).toBeInTheDocument();
    expect(within(row).getByText('40')).toBeInTheDocument();
    expect(within(row).getByText('En stock')).toBeInTheDocument();
    expect(within(row).getByText('Actif')).toBeInTheDocument();
    expect(within(row).getByText('2 déclinaisons')).toBeInTheDocument();
  });

  it('shows skeletons rather than invented figures while the aggregates load', async () => {
    mocks.kpis.mockReturnValue(new Promise(() => {}));
    mocks.list.mockResolvedValue(catalog([product()]));
    setup();

    const indicators = await screen.findByRole('region', { name: 'Indicateurs du stock' });
    expect(within(indicators).getAllByText(/PRODUITS/)[0].closest('.metric')).toHaveAttribute('aria-busy', 'true');
    expect(within(indicators).queryByText('—')).not.toBeInTheDocument();
  });

  it('reports a KPI failure instead of showing zeroes', async () => {
    mocks.kpis.mockRejectedValue(new Error('Indicateurs hors service.'));
    mocks.list.mockResolvedValue(catalog([product()]));
    setup();

    expect(await screen.findByText('Indicateurs hors service.')).toBeInTheDocument();
    const card = screen.getByText('PRODUITS').closest('.metric') as HTMLElement;
    expect(within(card).getByText('—')).toBeInTheDocument();
  });

  it('sends the status and period filters to both endpoints and keeps them in the URL', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    setup();
    await screen.findByRole('region', { name: 'Indicateurs du stock' });

    fireEvent.change(screen.getByLabelText('Statut'), { target: { value: 'low_stock' } });
    await waitFor(() => expect(lastListCall()).toMatchObject({ status: 'low_stock' }));
    expect(mocks.kpis).toHaveBeenLastCalledWith('7', expect.objectContaining({ status: 'low_stock' }));

    fireEvent.change(screen.getByLabelText('Période'), { target: { value: 'custom' } });
    fireEvent.change(await screen.findByLabelText('Du'), { target: { value: '2026-03-01' } });
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-03-31' } });
    await waitFor(() => expect(lastListCall()).toMatchObject({ date_from: '2026-03-01', date_to: '2026-03-31' }));
  });

  it('restores the filters written in the query string on load', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    setup('/app/store/7/stock?q=casque&status=out_of_stock&period=today&size=25&sort=quantity&dir=asc&page=2');

    await screen.findByRole('region', { name: 'Indicateurs du stock' });
    expect(lastListCall()).toMatchObject({ search: 'casque', status: 'out_of_stock', page: 2, per_page: 25, sort: 'quantity', direction: 'asc' });
    expect(screen.getByLabelText('Rechercher par nom, référence ou SKU')).toHaveValue('casque');
    expect(screen.getByLabelText('Statut')).toHaveValue('out_of_stock');
  });

  it('refuses a reversed custom range and sends no date to the API', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    setup('/app/store/7/stock?period=custom&from=2026-05-10&to=2026-05-01');

    expect(await screen.findByRole('alert')).toHaveTextContent('La date de fin doit suivre la date de début.');
    expect(lastListCall().date_from).toBeUndefined();
    expect(lastListCall().date_to).toBeUndefined();
  });

  it('sorts through the API rather than in the browser', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    setup();
    await screen.findByRole('region', { name: 'Indicateurs du stock' });

    fireEvent.click(screen.getByRole('button', { name: /Quantité/ }));
    await waitFor(() => expect(lastListCall()).toMatchObject({ sort: 'quantity', direction: 'desc' }));
    fireEvent.click(screen.getByRole('button', { name: /Quantité/ }));
    await waitFor(() => expect(lastListCall()).toMatchObject({ sort: 'quantity', direction: 'asc' }));
  });

  it('deletes the selected products once confirmed and refreshes the figures', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product(), product({ id: 2, code: 'VET-M', name: 'Pull' })]));
    setup();
    await screen.findByRole('region', { name: 'Indicateurs du stock' });

    expect(screen.queryByRole('button', { name: /Supprimer la sélection/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Sélectionner Pull'));
    fireEvent.click(screen.getByRole('button', { name: /Supprimer la sélection/ }));
    expect(mocks.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith('7', 2));
    expect(mocks.remove).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('1 produit(s) supprimé(s).')).toBeInTheDocument();
  });

  it('surfaces the backend reason when a selected product cannot be deleted', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    mocks.remove.mockRejectedValue(new Error('Ce produit est utilisé dans des commandes.'));
    setup();
    await screen.findByRole('region', { name: 'Indicateurs du stock' });

    fireEvent.click(screen.getByLabelText('Tout sélectionner'));
    fireEvent.click(screen.getByRole('button', { name: /Supprimer la sélection/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByText(/VET-S-NOIR — Ce produit est utilisé dans des commandes\./)).toBeInTheDocument();
  });

  it('exports the filtered catalogue and disables the action when nothing matches', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    setup('/app/store/7/stock?status=active');
    await screen.findByRole('region', { name: 'Indicateurs du stock' });

    fireEvent.click(screen.getByRole('button', { name: /Exporter le stock/ }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledWith('7', 'xlsx', expect.objectContaining({ status: 'active' })));
    expect(await screen.findByText('Export téléchargé.')).toBeInTheDocument();

    cleanup();
    mocks.list.mockResolvedValue(catalog([], { total: 4, meta: { current_page: 1, last_page: 1, per_page: 10, total: 0, from: null, to: null, sort: 'created_at', direction: 'desc' } }));
    setup();
    await screen.findByText('Aucun produit ne correspond à ces filtres.');
    expect(screen.getByRole('button', { name: /Exporter le stock/ })).toBeDisabled();
  });

  it('ignores repeated clicks while a request is already in flight', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    let release = () => {};
    mocks.download.mockImplementation(() => new Promise<void>((resolve) => { release = () => resolve(); }));
    setup();
    await screen.findByRole('region', { name: 'Indicateurs du stock' });

    const exportButton = screen.getByRole('button', { name: /Exporter le stock/ });
    fireEvent.click(exportButton);
    await waitFor(() => expect(exportButton).toBeDisabled());
    fireEvent.click(exportButton);
    fireEvent.click(exportButton);
    expect(mocks.download).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(exportButton).toBeEnabled());

    // The same guard covers the confirmation dialog.
    let finish = () => {};
    mocks.remove.mockImplementation(() => new Promise((resolve) => { finish = () => resolve({ deleted: true }); }));
    fireEvent.click(screen.getByLabelText('Tout sélectionner'));
    fireEvent.click(screen.getByRole('button', { name: /Supprimer la sélection/ }));
    const confirm = screen.getByRole('button', { name: 'Supprimer' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(mocks.remove).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('offers a first-product call to action and no table when the store is empty', async () => {
    mocks.kpis.mockResolvedValue(kpis({ total_products: 0, total_quantity: 0, low_stock: 0, out_of_stock: 0, stock_value: 0, outgoing_products: 0, outgoing_variants: 0, outgoing_quantity: 0 }));
    mocks.list.mockResolvedValue(catalog([]));
    setup();

    expect(await screen.findByRole('link', { name: /Créer votre premier produit/ })).toHaveAttribute('href', '/app/store/7/stock/new');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Exporter le stock/ })).toBeDisabled();
    const card = screen.getByText('PRODUITS').closest('.metric') as HTMLElement;
    expect(within(card).getByText('0')).toBeInTheDocument();
  });

  it('hides the managing actions from an operator', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()], { can_manage: false }));
    setup();
    await screen.findByRole('region', { name: 'Indicateurs du stock' });

    expect(screen.queryByRole('link', { name: /Créer un produit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Modifier' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Consulter' })).toBeInTheDocument();
  });

  it('explains how to activate stock management without leaving the page', async () => {
    mocks.kpis.mockResolvedValue(kpis());
    mocks.list.mockResolvedValue(catalog([product()]));
    setup();

    const help = await screen.findByText('Comment activer la gestion de stock et ajouter des produits ?');
    expect(help.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(help);
    expect(screen.getByText('Activez l’extension')).toBeVisible();
  });
});
