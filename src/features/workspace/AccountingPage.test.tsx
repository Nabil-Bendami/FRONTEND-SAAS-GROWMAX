import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { AccountingAccount, AccountingCompany, AccountingPayload, AccountingProfile } from '../../lib/accountingApi';
import { AccountingPage } from './AccountingPage';

const mocks = vi.hoisted(() => ({
  show: vi.fn(), templates: vi.fn(), profiles: vi.fn(), preview: vi.fn(),
  create: vi.fn(), configureExisting: vi.fn(), addAccount: vi.fn(), download: vi.fn(),
}));
vi.mock('../../lib/accountingApi', async (original) => ({
  ...await original<object>(),
  accountingApi: {
    show: mocks.show, templates: mocks.templates, profiles: mocks.profiles, preview: mocks.preview,
    create: mocks.create, configureExisting: mocks.configureExisting, addAccount: mocks.addAccount,
  },
  downloadAccountingChart: mocks.download,
}));
vi.mock('../../lib/store', () => ({ useAppStore: (selector: (s: { authenticated: boolean }) => unknown) => selector({ authenticated: true }) }));

const company = (over: Partial<AccountingCompany> = {}): AccountingCompany => ({
  name: 'ACME Distribution SARL AU', commercial_name: 'ACME Store',
  logo: 'https://cdn.example.test/acme.png', country: 'Maroc',
  address: '12 rue des Fleurs, Casablanca', email: 'contact@acme.test', phone: '+212600112233',
  ice: '002589634000071', currency: 'MAD', missing: [], settings_url: '/app/settings/company', ...over,
});
const profiles = () => ({
  country_code: 'MA',
  legal_forms: [
    { key: 'auto_entrepreneur', label: 'Auto-entrepreneur', label_en: 'Sole trader', label_ar: 'المقاول الذاتي', tax_regimes: ['ir_cpu'], requires_verification: false, sources: [] },
    { key: 'sarl', label: 'SARL', label_en: 'SARL', label_ar: 'ش.م.م', tax_regimes: ['is_rnr'], requires_verification: false, sources: [] },
    { key: 'sas', label: 'SAS', label_en: 'SAS', label_ar: 'ش.م.ب', tax_regimes: ['is_rnr'], requires_verification: true, sources: [] },
  ],
  tax_regimes: [
    { key: 'ir_cpu', label: 'IR — CPU', label_en: 'IR — CPU', label_ar: 'ض.د — م.م.م', note: 'Personnes physiques.', requires_verification: false, sources: [] },
    { key: 'is_rnr', label: 'IS — Résultat net réel', label_en: 'Corporate tax', label_ar: 'ض.ش', note: null, requires_verification: false, sources: [] },
  ],
  activities: [
    { key: 'ecommerce', label: 'E-commerce', label_en: 'E-commerce', label_ar: 'التجارة الإلكترونية' },
    { key: 'services', label: 'Prestations de services', label_en: 'Services', label_ar: 'الخدمات' },
  ],
});
const profile = (over: Partial<AccountingProfile> = {}): AccountingProfile => ({
  country_code: 'MA', legal_form: 'sarl', legal_form_label: 'SARL',
  tax_regime: 'is_rnr', tax_regime_label: 'IS — Résultat net réel',
  business_activity: 'ecommerce', business_activity_label: 'E-commerce',
  framework_key: 'ma-cgnc-normal', name: 'CGNC — modèle normal', name_en: 'CGNC — normal', name_ar: 'المخطط',
  framework: 'Code Général de la Normalisation Comptable (CGNC)', version: '2026.1',
  effective_date: '1994-01-01', scope: 'Socle de comptes modifiable.', official: false,
  requires_verification: false, sources: [{ label: 'CGNC', url: 'https://example.test/cgnc' }],
  accounts_count: 21, ...over,
});
const payload = (over: Partial<AccountingPayload> = {}): AccountingPayload => ({
  data: { configured: false, has_accounts: false, setting: null, accounts: [] },
  templates: [{ country_code: 'MA', country: 'Maroc', country_ar: 'المغرب', available: true, description: 'CGNC' }],
  business_country_code: 'MA', company: company(), profiles: profiles(), ...over,
});
const configured = (accounts: AccountingAccount[] = [{ id: 1, parent_id: null, code: '1111', name: 'Capital social', name_ar: 'رأس المال', category: 'equity', is_group: false, active: true }]) =>
  payload({
    data: {
      configured: true, has_accounts: true, accounts,
      setting: {
        country_code: 'MA', template_key: 'ma-cgnc-normal', template_version: '2026.1',
        template_metadata: {
          name: 'CGNC — modèle normal', framework: 'Code Général de la Normalisation Comptable (CGNC)',
          official: false, scope: 'Socle modifiable.', legal_form_label: 'SARL',
          tax_regime_label: 'IS — Résultat net réel', business_activity_label: 'E-commerce',
          effective_date: '1994-01-01',
        },
      },
    },
  });

const setup = () => render(<MemoryRouter><AccountingPage /></MemoryRouter>);

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.download.mockReset().mockResolvedValue(undefined); });

describe('accounting plan page', () => {
  it('walks the six configuration steps and only offers compatible tax regimes', async () => {
    mocks.show.mockResolvedValue(payload());
    mocks.preview.mockResolvedValue({ profile: profile() });
    mocks.create.mockResolvedValue({ data: configured().data, message: 'Plan créé.' });
    setup();

    const steps = await screen.findByRole('list', { name: 'Étapes de configuration' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(6);

    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    // Step 2: an unverified legal form is badged as such.
    const sas = screen.getByRole('radio', { name: /SAS/ });
    expect(within(sas).getByText('À vérifier')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'SARL' }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 3: a SARL can never be offered the CPU regime.
    expect(screen.getByRole('radio', { name: /IS — Résultat net réel/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /CPU/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /IS — Résultat net réel/ }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    fireEvent.click(screen.getByRole('radio', { name: 'E-commerce' }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 5: the suggested model with its reference, version and effective date.
    expect(await screen.findByText('CGNC — modèle normal')).toBeInTheDocument();
    expect(screen.getByText('Modèle suggéré et modifiable')).toBeInTheDocument();
    expect(screen.getByText('1994-01-01')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /CGNC/ })).toHaveAttribute('href', 'https://example.test/cgnc');
    expect(mocks.preview).toHaveBeenCalledWith('MA', { legal_form: 'sarl', tax_regime: 'is_rnr', business_activity: 'ecommerce' });

    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    // Step 6: the company identity loaded from Settings is shown before creating.
    expect(screen.getByText('Vérifiez avant de créer le plan')).toBeInTheDocument();
    expect(screen.getByText('ACME Distribution SARL AU')).toBeInTheDocument();
    expect(screen.getByText('002589634000071')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Créer mon plan comptable/ }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith('MA', { legal_form: 'sarl', tax_regime: 'is_rnr', business_activity: 'ecommerce' }));
  });

  it('warns that an unverified profile needs an accountant', async () => {
    mocks.show.mockResolvedValue(payload());
    mocks.preview.mockResolvedValue({ profile: profile({ requires_verification: true }) });
    setup();
    await screen.findByRole('list', { name: 'Étapes de configuration' });

    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    fireEvent.click(screen.getByRole('radio', { name: /SAS/ }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    fireEvent.click(screen.getByRole('radio', { name: /IS — Résultat net réel/ }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'E-commerce' }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    expect(await screen.findByText(/faites-la valider par un comptable/)).toBeInTheDocument();
  });

  it('shows the branded header built from the Settings company record', async () => {
    mocks.show.mockResolvedValue(configured());
    setup();

    expect(await screen.findByRole('heading', { name: 'ACME Distribution SARL AU' })).toBeInTheDocument();
    expect(screen.getByText('ACME Store')).toBeInTheDocument();
    expect(screen.getByAltText('ACME Distribution SARL AU')).toHaveAttribute('src', 'https://cdn.example.test/acme.png');
    for (const value of ['SARL', 'IS — Résultat net réel', 'E-commerce', 'Code Général de la Normalisation Comptable (CGNC)', '2026.1', '002589634000071', 'MAD']) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
  });

  it('hides identifiers the company does not have instead of printing a dash', async () => {
    mocks.show.mockResolvedValue(configured());
    mocks.show.mockResolvedValue({ ...configured(), company: company({ ice: null, address: null, phone: null, commercial_name: null }) });
    setup();

    await screen.findByRole('heading', { name: 'ACME Distribution SARL AU' });
    expect(screen.queryByText('ICE')).not.toBeInTheDocument();
    expect(screen.queryByText('Adresse')).not.toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('warns about a missing logo without blocking the exports', async () => {
    mocks.show.mockResolvedValue({ ...configured(), company: company({ logo: null, missing: ['logo'] }) });
    setup();

    expect(await screen.findByText(/Le logo de votre entreprise est absent/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Configurer les informations de l’entreprise/ })).toHaveAttribute('href', '/app/settings/company');
    // No broken image is rendered, and both exports stay available.
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Exporter en PDF/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Exporter en CSV/ })).toBeEnabled();
  });

  it('exports the whole plan, or only the filtered rows when asked', async () => {
    mocks.show.mockResolvedValue(configured([
      { id: 1, parent_id: null, code: '1111', name: 'Capital social', name_ar: null, category: 'equity', is_group: false, active: true },
      { id: 2, parent_id: null, code: '5141', name: 'Banques', name_ar: null, category: 'asset', is_group: false, active: true },
    ]));
    setup();
    await screen.findByRole('heading', { name: 'ACME Distribution SARL AU' });

    fireEvent.click(screen.getByRole('button', { name: /Exporter en PDF/ }));
    await waitFor(() => expect(mocks.download).toHaveBeenCalledWith('pdf', undefined));
    expect(await screen.findByText('Document téléchargé.')).toBeInTheDocument();

    // A filter alone does not narrow the export; the explicit checkbox does.
    fireEvent.change(screen.getByLabelText(/Rechercher un compte/), { target: { value: 'Banques' } });
    fireEvent.click(screen.getByRole('button', { name: /Exporter en CSV/ }));
    await waitFor(() => expect(mocks.download).toHaveBeenLastCalledWith('csv', undefined));

    fireEvent.click(screen.getByRole('checkbox', { name: /Exporter les résultats filtrés/ }));
    fireEvent.click(screen.getByRole('button', { name: /Exporter en CSV/ }));
    await waitFor(() => expect(mocks.download).toHaveBeenLastCalledWith('csv', { search: 'Banques' }));
  });

  it('disables the exports when the plan holds no account', async () => {
    mocks.show.mockResolvedValue(configured([]));
    setup();

    await screen.findByRole('heading', { name: 'ACME Distribution SARL AU' });
    expect(screen.getByRole('button', { name: /Exporter en PDF/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Exporter en CSV/ })).toBeDisabled();
    expect(screen.getByText('Aucun compte à afficher.')).toBeInTheDocument();
  });

  it('runs a single export however fast the button is clicked, and reports a failure', async () => {
    mocks.show.mockResolvedValue(configured());
    let release: () => void = () => {};
    mocks.download.mockImplementation(() => new Promise<void>((resolve) => { release = () => resolve(); }));
    setup();
    await screen.findByRole('heading', { name: 'ACME Distribution SARL AU' });

    const pdf = screen.getByRole('button', { name: /Exporter en PDF/ });
    fireEvent.click(pdf);
    await waitFor(() => expect(pdf).toBeDisabled());
    fireEvent.click(pdf);
    fireEvent.click(screen.getByRole('button', { name: /Exporter en CSV/ }));
    expect(mocks.download).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(pdf).toBeEnabled());

    mocks.download.mockRejectedValue(new Error('Le serveur a échoué.'));
    fireEvent.click(pdf);
    expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur a échoué.');
  });

  it('warns that a half-typed account will not be in the export', async () => {
    mocks.show.mockResolvedValue(configured());
    setup();
    await screen.findByRole('heading', { name: 'ACME Distribution SARL AU' });

    expect(screen.queryByText(/n’est pas enregistré/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Code' }), { target: { value: '6182' } });
    expect(screen.getByText(/l’export contiendra la dernière version sauvegardée/)).toBeInTheDocument();
  });
});
