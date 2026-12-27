import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StockCatalog } from '../../lib/stockApi';
import { StockProductWizard } from './StockProductWizard';

const mocks = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
vi.mock('../../lib/workspace', async (original) => ({
  ...await original<object>(),
  useWorkspace: () => ({ storeId: '7', store: undefined, base: '/app/store/7' }),
}));
vi.mock('../../lib/stockApi', async (original) => ({
  ...await original<object>(),
  stockApi: { list: mocks.list, create: mocks.create },
}));

const catalog = (): StockCatalog => ({
  project: { id: '7', name: 'Boutique' }, can_manage: true, total: 0,
  low_stock_threshold: 5, currency: 'MAD', data: [],
  meta: { current_page: 1, last_page: 1, per_page: 10, total: 0, from: null, to: null, sort: 'created_at', direction: 'desc' },
  types: [
    { key: 'generique', label: 'Produit générique', hint: 'Attributs libres', prefix: 'GEN', attributes: [] },
    { key: 'vetements', label: 'Vêtements', hint: 'Tailles et couleurs', prefix: 'VET', attributes: [{ name: 'Taille', values: ['S', 'M'] }] },
  ],
});

function setup() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/app/store/7/stock/new']}>
        <Routes>
          <Route path="/app/store/:activeStoreId/stock/new" element={<StockProductWizard />} />
          <Route path="/app/store/:activeStoreId/stock" element={<p>Liste du stock</p>} />
          <Route path="/app/store/:activeStoreId/stock/:productId" element={<p>Fiche produit</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Walks step 1 → step 2 with the general information filled in. */
async function fillInformation(type = 'Vêtements') {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(type) }));
  fireEvent.change(screen.getByLabelText(/Titre du produit/), { target: { value: 'Bougie parfumée' } });
  fireEvent.change(screen.getByLabelText(/Prix de base/), { target: { value: '90' } });
}

const sentForm = () => mocks.create.mock.calls[0][1] as FormData;

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.create.mockReset(); });

describe('product creation wizard', () => {
  it('offers the variants choice unchecked, right under the active option', async () => {
    mocks.list.mockResolvedValue(catalog());
    await fillInformation();

    const variants = screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ });
    const active = screen.getByRole('checkbox', { name: /Produit actif dès sa création/ });
    expect(variants).not.toBeChecked();
    expect(active).toBeChecked();
    // Same card component, and the new one comes second.
    const cards = [...document.querySelectorAll('.stock-check')];
    expect(cards).toHaveLength(2);
    expect(cards[0]).toContainElement(active);
    expect(cards[1]).toContainElement(variants);
    expect(screen.getByText('Activez cette option pour ajouter des variantes comme la taille, la couleur ou le modèle.')).toBeInTheDocument();
  });

  it('creates a simple product without sending a single variant field', async () => {
    mocks.list.mockResolvedValue(catalog());
    mocks.create.mockResolvedValue({ data: { id: 42 } });
    await fillInformation();

    // Two steps only, and the main action creates straight away.
    expect(screen.getByText('Étape 2 sur 2')).toBeInTheDocument();
    const stepNav = screen.getByRole('navigation', { name: 'Étapes de création' });
    expect(stepNav.querySelectorAll('.stock-step')).toHaveLength(2);
    expect(stepNav).not.toHaveTextContent('Variantes');
    fireEvent.change(screen.getByLabelText(/Quantité totale/), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/Référence \/ SKU/), { target: { value: 'GEN-BOUGIE' } });
    fireEvent.click(screen.getByRole('button', { name: /Créer le produit/ }));

    await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
    const form = sentForm();
    expect(form.get('is_variant')).toBe('0');
    expect(form.get('quantity')).toBe('12');
    expect(form.get('code')).toBe('GEN-BOUGIE');
    expect([...form.keys()].filter((key) => key.startsWith('variants'))).toEqual([]);
    // Success lands on the stock list.
    expect(await screen.findByText('Liste du stock')).toBeInTheDocument();
  });

  it('requires a quantity before a simple product can be created', async () => {
    mocks.list.mockResolvedValue(catalog());
    await fillInformation();
    expect(screen.getByRole('button', { name: /Créer le produit/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Quantité totale/), { target: { value: '3' } });
    expect(screen.getByRole('button', { name: /Créer le produit/ })).toBeEnabled();
  });

  it('switches to a third step and a "Suivant" action once variants are enabled', async () => {
    mocks.list.mockResolvedValue(catalog());
    mocks.create.mockResolvedValue({ data: { id: 42 } });
    await fillInformation();

    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    expect(screen.getByText('Étape 2 sur 3')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Référence \/ SKU/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Suivant/ }));

    expect(await screen.findByRole('heading', { name: 'Construisez vos variantes' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Créer le produit/ }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
    const form = sentForm();
    expect(form.get('is_variant')).toBe('1');
    expect(form.get('variants[0][reference]')).toBe('VET-S');
    expect(form.get('variants[1][reference]')).toBe('VET-M');
    expect(await screen.findByText('Fiche produit')).toBeInTheDocument();
  });

  it('keeps the product information when moving to the variants step and back', async () => {
    mocks.list.mockResolvedValue(catalog());
    await fillInformation();
    fireEvent.change(screen.getByLabelText(/Quantité totale/), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    fireEvent.click(screen.getByRole('button', { name: /Suivant/ }));
    await screen.findByRole('heading', { name: 'Construisez vos variantes' });

    fireEvent.change(screen.getByLabelText('Quantité Taille: S'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: /Étape précédente/ }));
    expect(screen.getByLabelText(/Titre du produit/)).toHaveValue('Bougie parfumée');
    expect(screen.getByLabelText(/Prix de base/)).toHaveValue(90);
    expect(screen.getByLabelText(/Quantité totale/)).toHaveValue(20);
    expect(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /Suivant/ }));
    expect(await screen.findByLabelText('Quantité Taille: S')).toHaveValue(20);
  });

  it('confirms before discarding a configured variant matrix', async () => {
    mocks.list.mockResolvedValue(catalog());
    mocks.create.mockResolvedValue({ data: { id: 42 } });
    await fillInformation();
    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    fireEvent.click(screen.getByRole('button', { name: /Suivant/ }));
    await screen.findByRole('heading', { name: 'Construisez vos variantes' });
    fireEvent.change(screen.getByLabelText('Quantité Taille: S'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: /Étape précédente/ }));

    // Cancelling keeps everything.
    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Abandonner la configuration des variantes ?');
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ })).toBeChecked();

    // Confirming drops the matrix and the step with it.
    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abandonner les variantes' }));
    expect(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ })).not.toBeChecked();
    expect(screen.getByText('Étape 2 sur 2')).toBeInTheDocument();

    // The abandoned quantities are not sent, and neither is any variant key.
    fireEvent.change(screen.getByLabelText(/Quantité totale/), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /Créer le produit/ }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
    expect([...sentForm().keys()].filter((key) => key.startsWith('variants'))).toEqual([]);
  });

  it('re-enabling the option starts from a clean matrix', async () => {
    mocks.list.mockResolvedValue(catalog());
    await fillInformation();
    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    fireEvent.click(screen.getByRole('button', { name: /Suivant/ }));
    fireEvent.change(await screen.findByLabelText('Quantité Taille: S'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: /Étape précédente/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abandonner les variantes' }));

    fireEvent.click(screen.getByRole('checkbox', { name: /Ce produit possède des variantes/ }));
    fireEvent.click(screen.getByRole('button', { name: /Suivant/ }));
    expect(await screen.findByLabelText('Quantité Taille: S')).toHaveValue(0);
  });

  it('submits once however fast the create button is clicked', async () => {
    mocks.list.mockResolvedValue(catalog());
    let release: (value: { data: { id: number } }) => void = () => {};
    mocks.create.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    await fillInformation();
    fireEvent.change(screen.getByLabelText(/Quantité totale/), { target: { value: '5' } });

    const create = screen.getByRole('button', { name: /Créer le produit/ });
    fireEvent.click(create);
    fireEvent.click(create);
    fireEvent.click(create);
    expect(mocks.create).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.getByRole('button', { name: /Création…/ })).toBeDisabled());
    release({ data: { id: 1 } });
    expect(await screen.findByText('Liste du stock')).toBeInTheDocument();
  });

  it('surfaces a backend validation error without leaving the form', async () => {
    const { ApiError } = await vi.importActual<typeof import('../../lib/apiClient')>('../../lib/apiClient');
    mocks.list.mockResolvedValue(catalog());
    mocks.create.mockRejectedValue(new ApiError('Invalide', 422, 'validation', { code: ['Cette référence existe déjà dans ce projet.'] }));
    await fillInformation();
    fireEvent.change(screen.getByLabelText(/Quantité totale/), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Créer le produit/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Cette référence existe déjà dans ce projet.');
    expect(screen.getByRole('button', { name: /Créer le produit/ })).toBeEnabled();
  });
});
