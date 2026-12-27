import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StockProduct } from '../../lib/stockApi';
import { StockProductEdit } from './StockProductEdit';

const mocks = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), remove: vi.fn() }));
vi.mock('../../lib/workspace', async (original) => ({
  ...await original<object>(),
  useWorkspace: () => ({ storeId: '7', store: undefined, base: '/app/store/7' }),
}));
vi.mock('../../lib/stockApi', async (original) => ({
  ...await original<object>(),
  stockApi: { get: mocks.get, update: mocks.update, remove: mocks.remove },
}));

const product = (over: Partial<StockProduct> = {}): { data: StockProduct } => ({ data: {
  id: 5, code: 'GEN-BOUG', name: 'Bougie parfumée', description: '', image: null,
  quantity: 12, buying_price: 40, selling_price: 90, active: true, is_variant: false,
  variants_count: 0, stock_status: 'in_stock', created_at: null, updated_at: null, variants: [], ...over,
} });
const variable = () => product({
  is_variant: true, variants_count: 2, quantity: 9,
  variants: [
    { id: 1, name: 'Vanille', reference: 'BOU-VAN', quantity: 4, price: null, image: null },
    { id: 2, name: 'Ambre', reference: 'BOU-AMB', quantity: 5, price: null, image: null },
  ],
});

function setup() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/app/store/7/stock/5/edit']}>
        <Routes>
          <Route path="/app/store/:activeStoreId/stock/:productId/edit" element={<StockProductEdit />} />
          <Route path="/app/store/:activeStoreId/stock/:productId" element={<p>Fiche produit</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const variantsBox = () => screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ });
const sentForm = () => mocks.update.mock.calls[0][2] as FormData;

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.update.mockReset(); });

describe('product edit form', () => {
  it('loads a simple product with the option off and no declination matrix', async () => {
    mocks.get.mockResolvedValue(product());
    setup();

    await screen.findByDisplayValue('Bougie parfumée');
    expect(variantsBox()).not.toBeChecked();
    // The summary still names the row; only the editable matrix is gone.
    expect(document.querySelector('.stock-matrix')).toBeNull();
    expect(screen.queryByRole('button', { name: /Ajouter une déclinaison/ })).not.toBeInTheDocument();
    expect(screen.getByText('Sans variante')).toBeInTheDocument();
    expect(screen.getByLabelText(/Quantité totale/)).toHaveValue(12);
  });

  it('loads a variable product with the option on and its declinations listed', async () => {
    mocks.get.mockResolvedValue(variable());
    setup();

    await screen.findByDisplayValue('Bougie parfumée');
    expect(variantsBox()).toBeChecked();
    expect(screen.getByDisplayValue('BOU-VAN')).toBeInTheDocument();
    expect(screen.getByDisplayValue('BOU-AMB')).toBeInTheDocument();
  });

  it('saves a simple product without any variant field', async () => {
    mocks.get.mockResolvedValue(product());
    mocks.update.mockResolvedValue(product({ quantity: 20 }));
    setup();

    await screen.findByDisplayValue('Bougie parfumée');
    fireEvent.change(screen.getByLabelText(/Quantité totale/), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/ }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    const form = sentForm();
    expect(form.get('is_variant')).toBe('0');
    expect(form.get('quantity')).toBe('20');
    expect([...form.keys()].filter((key) => key.startsWith('variants'))).toEqual([]);
  });

  it('asks for confirmation before converting a variable product to a simple one', async () => {
    mocks.get.mockResolvedValue(variable());
    mocks.update.mockResolvedValue(product());
    setup();
    await screen.findByDisplayValue('BOU-VAN');

    fireEvent.click(variantsBox());
    expect(await screen.findByRole('dialog')).toHaveTextContent('Convertir en produit simple ?');
    expect(screen.getByRole('dialog')).toHaveTextContent('Les 2 déclinaison(s)');
    // Cancelling changes nothing at all.
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(variantsBox()).toBeChecked();
    expect(screen.getByDisplayValue('BOU-VAN')).toBeInTheDocument();

    fireEvent.click(variantsBox());
    fireEvent.click(await screen.findByRole('button', { name: 'Convertir en produit simple' }));
    expect(variantsBox()).not.toBeChecked();
    expect(screen.queryByDisplayValue('BOU-VAN')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/ }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    expect(sentForm().get('is_variant')).toBe('0');
    expect([...sentForm().keys()].filter((key) => key.startsWith('variants'))).toEqual([]);
  });

  it('turns a simple product into a variable one through the existing matrix', async () => {
    mocks.get.mockResolvedValue(product());
    mocks.update.mockResolvedValue(variable());
    setup();
    await screen.findByDisplayValue('Bougie parfumée');

    fireEvent.click(variantsBox());
    // No declination yet, so saving stays blocked until one is described.
    expect(screen.getByRole('button', { name: /Enregistrer les modifications/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Ajouter une déclinaison/ }));
    fireEvent.change(screen.getByLabelText('SKU de la déclinaison 1'), { target: { value: 'BOU-VAN' } });
    fireEvent.change(screen.getByLabelText('Quantité de la déclinaison 1'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/ }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    const form = sentForm();
    expect(form.get('is_variant')).toBe('1');
    expect(form.get('variants[0][reference]')).toBe('BOU-VAN');
    expect(form.get('variants[0][quantity]')).toBe('12');
  });

  it('shows the backend refusal when an ordered declination blocks the conversion', async () => {
    const { ApiError } = await vi.importActual<typeof import('../../lib/apiClient')>('../../lib/apiClient');
    mocks.get.mockResolvedValue(variable());
    mocks.update.mockRejectedValue(new ApiError('Invalide', 422, 'validation', {
      is_variant: ['Une déclinaison déjà utilisée dans une commande ne peut pas être supprimée.'],
    }));
    setup();
    await screen.findByDisplayValue('BOU-VAN');

    fireEvent.click(variantsBox());
    fireEvent.click(await screen.findByRole('button', { name: 'Convertir en produit simple' }));
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Une déclinaison déjà utilisée dans une commande ne peut pas être supprimée.');
  });
});
