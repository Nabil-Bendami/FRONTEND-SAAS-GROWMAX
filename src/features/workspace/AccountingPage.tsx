import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Building2, Check, ExternalLink, FileSpreadsheet,
  FileText, Globe2, ImageOff, LoaderCircle,
} from 'lucide-react';
import { PageHeader } from '../../components/ui';
import { useAppStore } from '../../lib/store';
import {
  accountingApi, downloadAccountingChart,
  type AccountingActivity, type AccountingCompany, type AccountingLegalForm, type AccountingProfile,
  type AccountingProfiles, type AccountingSelection, type AccountingSource, type AccountingState,
  type AccountingTaxRegime, type AccountingTemplate,
} from '../../lib/accountingApi';

type Step = 1 | 2 | 3 | 4 | 5 | 6;
type Busy = 'pdf' | 'csv' | null;

/** Picks the label matching the active language from the API's three columns. */
const localized = (item: { label: string; label_en: string; label_ar: string }, language: string) =>
  language.startsWith('ar') ? item.label_ar : language.startsWith('en') ? item.label_en : item.label;

function Sources({ sources, title }: { sources: AccountingSource[]; title: string }) {
  if (!sources.length) return null;
  const seen = new Set<string>();
  const unique = sources.filter((source) => !seen.has(source.url) && seen.add(source.url));
  return (
    <div className="accounting-sources">
      <span className="accounting-sources-title">{title}</span>
      {unique.map((source) => (
        <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
          {source.label}
          <ExternalLink size={14} />
        </a>
      ))}
    </div>
  );
}

/** Company band shown above the table and reproduced inside every export. */
function CompanyHeader({ company, chart, t }: {
  company: AccountingCompany;
  chart: { title: string; rows: [string, string][] };
  t: (key: string, fallback: string) => string;
}) {
  const [logoBroken, setLogoBroken] = useState(false);
  const showLogo = Boolean(company.logo) && !logoBroken;
  const identifiers: [string, string | null][] = [
    ['ICE', company.ice], [t('address', 'Adresse'), company.address],
    [t('email', 'E-mail'), company.email], [t('phone', 'Téléphone'), company.phone],
  ];
  return (
    <section className="card accounting-identity">
      <div className="accounting-identity-head">
        <span className="accounting-identity-logo">
          {showLogo
            ? <img src={company.logo ?? ''} alt={company.name ?? ''} onError={() => setLogoBroken(true)} />
            : <ImageOff size={22} aria-hidden />}
        </span>
        <div>
          <h2>{company.name || t('companyUnnamed', 'Entreprise sans nom')}</h2>
          {company.commercial_name && <p className="subtle">{company.commercial_name}</p>}
          <p className="accounting-identity-title">{chart.title}</p>
        </div>
      </div>
      <dl className="accounting-identity-grid">
        {chart.rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
        {/* An identifier the account does not hold is omitted, never shown as a dash. */}
        {identifiers.filter(([, value]) => Boolean(value)).map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
    </section>
  );
}

export function AccountingPage() {
  const { t: translate, i18n } = useTranslation();
  const language = i18n.language;
  const isArabic = language.startsWith('ar');
  const t = useCallback(
    (key: string, fallback: string) => translate(`seller.accounting.${key}`, { defaultValue: fallback }),
    [translate],
  );
  const authenticated = useAppStore((s) => s.authenticated);

  const [state, setState] = useState<AccountingState | null>(null);
  const [templates, setTemplates] = useState<AccountingTemplate[]>([]);
  const [company, setCompany] = useState<AccountingCompany | null>(null);
  const [profiles, setProfiles] = useState<AccountingProfiles | null>(null);
  const [countryCode, setCountryCode] = useState('MA');
  const [step, setStep] = useState<Step>(1);
  const [legalForm, setLegalForm] = useState('');
  const [taxRegime, setTaxRegime] = useState('');
  const [activity, setActivity] = useState('');
  const [preview, setPreview] = useState<AccountingProfile | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const [search, setSearch] = useState('');
  const [exportFiltered, setExportFiltered] = useState(false);
  const [draft, setDraft] = useState({ code: '', name: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        if (authenticated) {
          const payload = await accountingApi.show();
          if (!active) return;
          setState(payload.data);
          setTemplates(payload.templates);
          setCompany(payload.company);
          setProfiles(payload.profiles);
          setCountryCode(payload.data.setting?.country_code || payload.business_country_code || 'MA');
        } else {
          const payload = await accountingApi.templates();
          if (!active) return;
          setTemplates(payload.templates);
          setState({ configured: false, has_accounts: false, setting: null, accounts: [] });
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : t('loadFailed', 'Chargement impossible.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [authenticated, t]);

  // Legal forms depend on the country, so the rest of the wizard resets with it.
  const selectCountry = async (code: string) => {
    setCountryCode(code);
    setLegalForm(''); setTaxRegime(''); setActivity(''); setPreview(null);
    if (!authenticated) return;
    try { setProfiles((await accountingApi.profiles(code)).profiles); }
    catch { setProfiles(null); }
  };

  const selectedTemplate = templates.find((template) => template.country_code === countryCode);
  const legalForms: AccountingLegalForm[] = profiles?.legal_forms ?? [];
  const currentForm = legalForms.find((form) => form.key === legalForm) ?? null;
  // Only the regimes the selected legal form actually allows are offered.
  const regimes: AccountingTaxRegime[] = (profiles?.tax_regimes ?? []).filter(
    (regime) => currentForm?.tax_regimes.includes(regime.key),
  );
  const activities: AccountingActivity[] = profiles?.activities ?? [];

  const loadPreview = useCallback(async (selection: AccountingSelection) => {
    setPreviewing(true); setError('');
    try { setPreview((await accountingApi.preview(countryCode, selection)).profile); }
    catch (caught) {
      setPreview(null);
      setError(caught instanceof Error ? caught.message : t('previewFailed', 'Modèle indisponible.'));
    } finally { setPreviewing(false); }
  }, [countryCode, t]);

  const goToStep = (next: Step) => {
    setError('');
    if (next === 5 && legalForm && taxRegime && activity) {
      void loadPreview({ legal_form: legalForm, tax_regime: taxRegime, business_activity: activity });
    }
    setStep(next);
  };

  const confirm = async () => {
    if (!authenticated || saving || !selectedTemplate?.available) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const selection: AccountingSelection | null = legalForm && taxRegime && activity
        ? { legal_form: legalForm, tax_regime: taxRegime, business_activity: activity }
        : null;
      const result = state?.has_accounts
        ? await accountingApi.configureExisting(countryCode, selection)
        : await accountingApi.create(countryCode, selection);
      setState(result.data);
      setMessage(result.message);
      setStep(1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('configureFailed', 'Configuration impossible.'));
    } finally { setSaving(false); }
  };

  const accounts = useMemo(() => state?.accounts ?? [], [state]);
  const term = search.trim().toLowerCase();
  const visible = useMemo(
    () => accounts.filter((account) => `${account.code} ${account.name} ${account.name_ar || ''}`.toLowerCase().includes(term)),
    [accounts, term],
  );
  const hasUnsavedDraft = draft.code.trim() !== '' || draft.name.trim() !== '';

  const runExport = async (format: 'pdf' | 'csv') => {
    if (busy || accounts.length === 0) return;
    setBusy(format); setError(''); setMessage('');
    try {
      await downloadAccountingChart(format, exportFiltered && term ? { search: search.trim() } : undefined);
      setMessage(t('exportSuccess', 'Document téléchargé.'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('exportFailed', 'Export impossible. Réessayez.'));
    } finally { setBusy(null); }
  };

  if (loading) {
    return <div className="card accounting-loading" role="status"><LoaderCircle className="spin" /><span>{t('loading', 'Chargement du plan comptable…')}</span></div>;
  }

  const setting = state?.setting;
  const metadata = setting?.template_metadata;
  const configuredTemplate = templates.find((template) => template.country_code === setting?.country_code);
  const headerRows: [string, string][] = [
    [t('country', 'Pays'), configuredTemplate ? (isArabic ? configuredTemplate.country_ar : configuredTemplate.country) : (setting?.country_code ?? '—')],
    ...(metadata?.legal_form_label ? [[t('legalForm', 'Forme juridique'), metadata.legal_form_label] as [string, string]] : []),
    ...(metadata?.tax_regime_label ? [[t('taxRegime', 'Régime fiscal'), metadata.tax_regime_label] as [string, string]] : []),
    ...(metadata?.business_activity_label ? [[t('activity', 'Activité'), metadata.business_activity_label] as [string, string]] : []),
    [t('reference', 'Référentiel comptable'), metadata?.framework ?? '—'],
    [t('version', 'Version'), setting?.template_version ?? '—'],
    ...(metadata?.effective_date ? [[t('effectiveDate', 'En vigueur depuis'), metadata.effective_date] as [string, string]] : []),
    [t('generatedOn', 'Généré le'), new Date().toLocaleDateString(language)],
    ...(company?.currency ? [[t('currency', 'Devise'), company.currency] as [string, string]] : []),
  ];

  const stepTitles = [
    t('step1', 'Pays'), t('step2', 'Forme juridique'), t('step3', 'Régime fiscal'),
    t('step4', 'Activité'), t('step5', 'Modèle suggéré'), t('step6', 'Confirmation'),
  ];

  return (
    <div className="accounting-page" dir={isArabic ? 'rtl' : 'ltr'}>
      <PageHeader eyebrow={t('eyebrow', 'ESPACE GÉNÉRAL')} title={t('title', 'Plan comptable')} description={t('description', 'Un référentiel comptable commun à toutes vos boutiques, enregistré pour votre entreprise.')} />

      {company && company.missing.length > 0 && (
        <p className="accounting-warning" role="status">
          <AlertTriangle size={18} />
          <span>
            {company.missing.includes('name') && company.missing.includes('logo')
              ? t('missingBoth', 'Le nom et le logo de votre entreprise sont absents : les exports resteront possibles mais moins complets.')
              : company.missing.includes('logo')
                ? t('missingLogo', 'Le logo de votre entreprise est absent : les exports resteront possibles sans logo.')
                : t('missingName', 'Le nom de votre entreprise est absent : complétez-le pour des exports complets.')}
          </span>
          <Link className="button secondary" to={company.settings_url}><Building2 size={16} /> {t('configureCompany', 'Configurer les informations de l’entreprise')}</Link>
        </p>
      )}

      {!state?.configured && (
        <section className="card accounting-setup">
          <div className="accounting-setup-head">
            <span className="metric-icon"><Globe2 /></span>
            <div><h2>{t('wizardTitle', 'Configurer votre plan comptable')}</h2><p>{t('wizardHint', 'Le pays, la forme juridique, le régime fiscal et l’activité déterminent le modèle proposé.')}</p></div>
          </div>

          <ol className="accounting-steps" aria-label={t('stepsLabel', 'Étapes de configuration')}>
            {stepTitles.map((title, index) => (
              <li key={title} className={step === index + 1 ? 'current' : step > index + 1 ? 'done' : ''} aria-current={step === index + 1 ? 'step' : undefined}>
                <i>{step > index + 1 ? <Check size={14} /> : index + 1}</i><span>{title}</span>
              </li>
            ))}
          </ol>

          {step === 1 && (
            <label className="field accounting-country-select">
              {t('chooseCountry', 'Choisissez le pays comptable')}
              <select value={countryCode} onChange={(event) => void selectCountry(event.target.value)}>
                {templates.map((template) => <option key={template.country_code} value={template.country_code}>{isArabic ? template.country_ar : template.country}</option>)}
              </select>
              {selectedTemplate && !selectedTemplate.available && <small className="accounting-inline-warning">{t('templateUnavailable', 'Template non disponible pour le moment')}</small>}
            </label>
          )}

          {step === 2 && (
            <div className="accounting-choices" role="radiogroup" aria-label={stepTitles[1]}>
              {legalForms.map((form) => (
                <button key={form.key} type="button" role="radio" aria-checked={legalForm === form.key}
                  className={`accounting-choice ${legalForm === form.key ? 'selected' : ''}`}
                  onClick={() => { setLegalForm(form.key); setTaxRegime(''); setPreview(null); }}>
                  <strong>{localized(form, language)}</strong>
                  {form.requires_verification && <span className="badge warning">{t('toVerify', 'À vérifier')}</span>}
                </button>
              ))}
              {legalForms.length === 0 && <p className="subtle">{t('noProfiles', 'Aucun profil comptable n’est encore proposé pour ce pays.')}</p>}
            </div>
          )}

          {step === 3 && (
            <div className="accounting-choices" role="radiogroup" aria-label={stepTitles[2]}>
              {regimes.map((regime) => (
                <button key={regime.key} type="button" role="radio" aria-checked={taxRegime === regime.key}
                  className={`accounting-choice wide ${taxRegime === regime.key ? 'selected' : ''}`}
                  onClick={() => { setTaxRegime(regime.key); setPreview(null); }}>
                  <strong>{localized(regime, language)}</strong>
                  {regime.note && <small>{regime.note}</small>}
                </button>
              ))}
              {regimes.length === 0 && <p className="subtle">{t('noRegimes', 'Choisissez d’abord une forme juridique.')}</p>}
            </div>
          )}

          {step === 4 && (
            <div className="accounting-choices" role="radiogroup" aria-label={stepTitles[3]}>
              {activities.map((item) => (
                <button key={item.key} type="button" role="radio" aria-checked={activity === item.key}
                  className={`accounting-choice ${activity === item.key ? 'selected' : ''}`}
                  onClick={() => { setActivity(item.key); setPreview(null); }}>
                  <strong>{localized(item, language)}</strong>
                </button>
              ))}
            </div>
          )}

          {step === 5 && (
            previewing ? <p className="accounting-loading" role="status"><LoaderCircle className="spin" size={18} /> {t('previewLoading', 'Calcul du modèle…')}</p>
              : preview ? (
                <article className="accounting-template-preview">
                  <div>
                    <span className="badge success">{t('starter', 'Modèle suggéré et modifiable')}</span>
                    <h3>{isArabic ? preview.name_ar : language.startsWith('en') ? preview.name_en : preview.name}</h3>
                    <p>{preview.scope}</p>
                  </div>
                  <dl>
                    <div><dt>{t('country', 'Pays')}</dt><dd>{isArabic ? selectedTemplate?.country_ar : selectedTemplate?.country}</dd></div>
                    <div><dt>{t('legalForm', 'Forme juridique')}</dt><dd>{preview.legal_form_label}</dd></div>
                    <div><dt>{t('taxRegime', 'Régime fiscal')}</dt><dd>{preview.tax_regime_label}</dd></div>
                    <div><dt>{t('activity', 'Activité')}</dt><dd>{preview.business_activity_label}</dd></div>
                    <div><dt>{t('reference', 'Référentiel comptable')}</dt><dd>{preview.framework}</dd></div>
                    <div><dt>{t('version', 'Version')}</dt><dd>{preview.version}</dd></div>
                    {preview.effective_date && <div><dt>{t('effectiveDate', 'En vigueur depuis')}</dt><dd>{preview.effective_date}</dd></div>}
                    <div><dt>{t('accountsCount', 'Comptes générés')}</dt><dd>{preview.accounts_count}</dd></div>
                  </dl>
                  {preview.requires_verification && <p className="accounting-warning"><AlertTriangle size={18} />{t('requiresVerification', 'Cette configuration n’a pas pu être vérifiée sur une source officielle : faites-la valider par un comptable.')}</p>}
                  <Sources sources={preview.sources} title={t('sources', 'Sources')} />
                </article>
              ) : <p className="subtle">{t('previewMissing', 'Complétez les étapes précédentes pour voir le modèle proposé.')}</p>
          )}

          {step === 6 && preview && company && (
            <div className="accounting-confirm">
              <h3>{t('confirmTitle', 'Vérifiez avant de créer le plan')}</h3>
              <dl>
                <div><dt>{t('company', 'Entreprise')}</dt><dd>{company.name || t('companyUnnamed', 'Entreprise sans nom')}</dd></div>
                {company.ice && <div><dt>ICE</dt><dd>{company.ice}</dd></div>}
                <div><dt>{t('country', 'Pays')}</dt><dd>{isArabic ? selectedTemplate?.country_ar : selectedTemplate?.country}</dd></div>
                <div><dt>{t('legalForm', 'Forme juridique')}</dt><dd>{preview.legal_form_label}</dd></div>
                <div><dt>{t('taxRegime', 'Régime fiscal')}</dt><dd>{preview.tax_regime_label}</dd></div>
                <div><dt>{t('activity', 'Activité')}</dt><dd>{preview.business_activity_label}</dd></div>
                <div><dt>{t('reference', 'Référentiel comptable')}</dt><dd>{preview.framework} · v{preview.version}</dd></div>
              </dl>
              <p className="subtle">{t('disclaimer', 'Modèle suggéré et modifiable — à faire valider par un professionnel de la comptabilité. Ce document ne constitue pas un conseil fiscal.')}</p>
              {state?.has_accounts && <p className="accounting-warning"><AlertTriangle size={18} />{t('existingAccounts', 'Des comptes existent déjà : seules les métadonnées seront enregistrées, vos comptes ne seront pas remplacés.')}</p>}
            </div>
          )}

          {!authenticated && <p className="accounting-warning"><AlertTriangle size={18} />{t('authRequired', 'Connectez-vous avec votre compte backend pour créer et enregistrer le plan.')}</p>}
          {error && <p className="members-error" role="alert">{error}</p>}

          <div className="accounting-wizard-actions">
            <button type="button" className="button secondary" disabled={step === 1 || saving} onClick={() => goToStep((step - 1) as Step)}>
              <ArrowLeft size={16} /> {t('back', 'Retour')}
            </button>
            {step < 6 ? (
              <button type="button" className="button primary" disabled={
                saving
                || (step === 1 && !selectedTemplate?.available)
                || (step === 2 && !legalForm)
                || (step === 3 && !taxRegime)
                || (step === 4 && !activity)
                || (step === 5 && !preview)
              } onClick={() => goToStep((step + 1) as Step)}>
                {t('next', 'Continuer')} <ArrowRight size={16} />
              </button>
            ) : (
              <button type="button" className="button primary" disabled={!authenticated || saving || !preview} onClick={() => void confirm()}>
                {saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
                {state?.has_accounts ? t('saveMetadata', 'Enregistrer sans régénérer') : t('createPlan', 'Créer mon plan comptable')}
              </button>
            )}
          </div>
        </section>
      )}

      {state?.configured && company && (
        <>
          <CompanyHeader company={company} chart={{ title: t('title', 'Plan comptable'), rows: headerRows }} t={t} />
          {metadata?.requires_verification && (
            <p className="accounting-warning" role="status"><AlertTriangle size={18} />{t('requiresVerification', 'Cette configuration n’a pas pu être vérifiée sur une source officielle : faites-la valider par un comptable.')}</p>
          )}

          <div className="card filterbar accounting-filterbar">
            <label className="field">
              {t('search', 'Rechercher un compte')}
              <input value={search} onChange={(event) => { setSearch(event.target.value); if (!event.target.value.trim()) setExportFiltered(false); }} placeholder={t('searchPlaceholder', 'Code ou libellé')} />
            </label>
            <div className="accounting-export-actions">
              {term && (
                <label className="accounting-export-scope">
                  <input type="checkbox" checked={exportFiltered} onChange={(event) => setExportFiltered(event.target.checked)} />
                  <span>{t('exportFiltered', 'Exporter les résultats filtrés ({{count}})').replace('{{count}}', String(visible.length))}</span>
                </label>
              )}
              <button type="button" className="button secondary" disabled={accounts.length === 0 || busy !== null} onClick={() => void runExport('pdf')}>
                {busy === 'pdf' ? <LoaderCircle className="spin" size={16} /> : <FileText size={16} />} {t('exportPdf', 'Exporter en PDF')}
              </button>
              <button type="button" className="button secondary" disabled={accounts.length === 0 || busy !== null} onClick={() => void runExport('csv')}>
                {busy === 'csv' ? <LoaderCircle className="spin" size={16} /> : <FileSpreadsheet size={16} />} {t('exportCsv', 'Exporter en CSV')}
              </button>
            </div>
          </div>

          {hasUnsavedDraft && <p className="accounting-warning" role="status"><AlertTriangle size={18} />{t('unsavedDraft', 'Le compte en cours de saisie n’est pas enregistré : l’export contiendra la dernière version sauvegardée.')}</p>}
          {message && <p className="accounting-success" role="status">{message}</p>}
          {error && <p className="members-error" role="alert">{error}</p>}

          <div className="card table-card">
            <div className="table-scroll accounting-table-scroll">
              <table className="data-table">
                <caption>{t('caption', 'Référentiel des comptes')}</caption>
                <thead>
                  <tr>
                    <th>{t('code', 'Code')}</th><th>{t('accountName', 'Libellé')}</th>
                    <th>{t('category', 'Catégorie')}</th><th>{t('type', 'Type')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.length === 0 && <tr><td colSpan={4} className="subtle">{t('empty', 'Aucun compte à afficher.')}</td></tr>}
                  {visible.map((account) => (
                    <tr key={account.code}>
                      <td><strong>{account.code}</strong></td>
                      <td>{isArabic && account.name_ar ? account.name_ar : account.name}</td>
                      <td><span className="badge">{t(`categories.${account.category}`, account.category)}</span></td>
                      <td>{account.is_group ? t('group', 'Groupe') : t('posting', 'Compte imputable')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form className="card workspace-account-form" onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const code = String(data.get('code')).trim();
            const name = String(data.get('name')).trim();
            if (!code || !name) return setMessage(t('required', 'Le code et le libellé sont requis.'));
            if (!authenticated) return setMessage(t('authRequired', 'Connectez-vous avec votre compte backend pour créer et enregistrer le plan.'));
            setSaving(true);
            void accountingApi.addAccount({ code, name, category: String(data.get('category')) })
              .then((result) => { setState(result.data); form.reset(); setDraft({ code: '', name: '' }); setMessage(result.message); setError(''); })
              .catch((caught) => setError(caught instanceof Error ? caught.message : t('addFailed', 'Ajout impossible.')))
              .finally(() => setSaving(false));
          }}>
            <h2 className="section-title">{t('addAccount', 'Ajouter un compte')}</h2>
            <div className="form-grid">
              <label className="field">{t('code', 'Code')}<input name="code" required maxLength={24} value={draft.code} onChange={(event) => setDraft((current) => ({ ...current, code: event.target.value }))} /></label>
              <label className="field">{t('accountName', 'Libellé')}<input name="name" required maxLength={100} value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} /></label>
              <label className="field">
                {t('category', 'Catégorie')}
                <select name="category">
                  {['asset', 'liability', 'equity', 'revenue', 'expense', 'other'].map((key) => (
                    <option key={key} value={key}>{t(`categories.${key}`, key)}</option>
                  ))}
                </select>
              </label>
              <button className="button primary" type="submit" disabled={saving}>{saving ? '…' : t('addAccount', 'Ajouter un compte')}</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
