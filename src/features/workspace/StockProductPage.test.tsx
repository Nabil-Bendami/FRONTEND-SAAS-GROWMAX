import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StockProductPage } from './StockWorkspace';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../lib/workspace', async (original) => ({
  ...await original<object>(),
  useWorkspace: () => ({ storeId: '98', store: undefined, base: '/app/store/98' }),
}));
vi.mock('../../lib/stockApi', async (original) => ({
  ...await original<object>(),
  stockApi: { get },
}));

function setup() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/app/store/98/stock/178']}>
      <Routes><Route path="/app/store/:activeStoreId/stock/:productId" element={<StockProductPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('stock product history', () => {
  it('renders the newest real stock events with their SKU and quantity', async () => {
    get.mockResolvedValue({ data: {
      id: 178, code: 'VET-S-NOIR', name: 'V TEST', description: 'hi', image: null,
      quantity: 10, buying_price: 10, selling_price: 100, active: true, is_variant: false,
      variants_count: 0, stock_status: 'in_stock', created_at: null, updated_at: null, variants: [],
      history: [
        { id: 2, variant_id: 12, code: 'VET-S-NOIR', comment: 'Modification quantité +2', quantity: 10, created_at: '2026-09-22T11:30:00Z' },
        { id: 1, variant_id: null, code: 'VET-S-NOIR', comment: 'add_new_product', quantity: 8, created_at: '2026-09-21T10:00:00Z' },
      ],
    } });
    setup();

    const history = await screen.findByRole('region', { name: 'Historique du produit' });
    expect(within(history).getByText('2 événement(s)')).toBeInTheDocument();
    expect(within(history).getByText('Modification quantité +2')).toBeInTheDocument();
    expect(within(history).getByText('Produit ajouté au stock')).toBeInTheDocument();
    expect(within(history).getAllByText('VET-S-NOIR')).toHaveLength(2);
    expect(get).toHaveBeenCalledWith('98', '178');
  });
});
