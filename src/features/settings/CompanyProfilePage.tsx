import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Building2, ChevronDown, ImageOff, Trash2, Upload } from 'lucide-react';
import { fetchCountries } from '../../lib/sellerApi';
import { settingsApi, type CompanyInput, type CompanySettings } from '../../lib/settingsApi';
import { errorMessage, fieldErrors, type TabProps } from './settingsUtils';
import { useSettingsPage } from './useSettingsPage';
import { Help, Loading, Section, YesNo } from './shared';

function ProfileTab({ canEdit, notify }: TabProps) {
  const query = useQuery({ queryKey: ['settings', 'company'], queryFn: settingsApi.company });
  // Remounting the form on every server response is what resets it (see `key`).
  const [version, setVersion] = useState(0);
  if (query.isPending) return <Loading />;
  if (query.error) return <div className="st-alert" role="alert">{query.error.message}</div>;
  return <ProfileForm key={version} data={query.data} canEdit={canEdit} notify={notify} onSaved={() => setVersion((v) => v + 1)} />;
}

const companyInput = (data: CompanySettings): CompanyInput => ({
  name: data.company.name ?? '', short_name: data.company.short_name ?? '', email: data.company.email ?? '',
  phone: data.company.phone ?? '', address: data.company.address ?? '', country: data.company.country ?? '',
  is_active_no_answer: data.owner.is_active_no_answer, logo: null,
});

function ProfileForm({ data, canEdit, notify, onSaved }: TabProps & { data: CompanySettings; onSaved: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const countries = useQuery({ queryKey: ['countries'], queryFn: fetchCountries, staleTime: Infinity });
  const [form, setForm] = useState<CompanyInput>(() => companyInput(data));
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileInput = useRef<HTMLInputElement>(null);
  // `isPending` only flips after a re-render; this ref blocks a double click in the same tick.
  const inFlight = useRef(false);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const reset = () => {
    setForm(companyInput(data));
    setPreview(null);
    setErrors({});
    if (fileInput.current) fileInput.current.value = '';
  };
  const save = useMutation({
    mutationFn: (input: CompanyInput) => settingsApi.saveCompany(input),
    onSuccess: (next) => {
      client.setQueryData(['settings', 'company'], next);
      onSaved();
      notify(t('seller.settings.saved', { defaultValue: 'Paramètres enregistrés.' }));
    },
    onError: (error) => { setErrors(fieldErrors(error)); notify(errorMessage(error, t('seller.settings.saveFailed', { defaultValue: 'Enregistrement impossible.' })), 'error'); },
  });
  const removeLogo = useMutation({
    mutationFn: settingsApi.deleteLogo,
    onSuccess: (next) => { client.setQueryData(['settings', 'company'], next); onSaved(); notify(t('seller.settings.logoRemoved', { defaultValue: 'Logo supprimé.' })); },
    onError: (error) => notify(errorMessage(error, t('seller.settings.saveFailed', { defaultValue: 'Enregistrement impossible.' })), 'error'),
  });

  const logo = preview ?? data.company.logo;
  const busy = save.isPending || removeLogo.isPending;
  const set = <K extends keyof CompanyInput>(key: K, value: CompanyInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const pickLogo = (file: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(file ? URL.createObjectURL(file) : null);
    set('logo', file);
  };

  return (
    <>
      <Help title={t('seller.settings.help.deliveryTitle', { defaultValue: "Comment activer l'option de la livraison ?" })}>
        {t('seller.settings.help.deliveryBody', { defaultValue: 'L’option de livraison se configure dans l’onglet Options, section « Options livraison ». Activez « Option de la livraison », puis connectez une société de livraison à chaque boutique depuis son espace.' })}
        <ol>
          <li>{t('seller.settings.help.step1', { defaultValue: 'Options → Options livraison → Option de la livraison : Oui.' })}</li>
          <li>{t('seller.settings.help.step2', { defaultValue: 'Boutique → Sociétés de livraison → connecter un transporteur.' })}</li>
          <li>{t('seller.settings.help.step3', { defaultValue: 'Les commandes confirmées peuvent alors être expédiées en un clic.' })}</li>
        </ol>
      </Help>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (inFlight.current || busy) return;
          inFlight.current = true;
          setErrors({});
          save.mutate(form, { onSettled: () => { inFlight.current = false; } });
        }}
        onReset={(e) => { e.preventDefault(); reset(); }}
      >
        <Section
          icon={<Building2 size={18} />}
          title={t('seller.settings.company.title', { defaultValue: "Modifier les paramètres de l'entreprise" })}
          description={t('seller.settings.company.intro', { defaultValue: 'Ces informations apparaissent sur vos documents et notifications clients.' })}
          footer={
            <>
              <button className="button primary" type="submit" disabled={!canEdit || busy}>{save.isPending ? t('common.loading') : t('seller.settings.save', { defaultValue: 'Enregistrer' })}</button>
              <button className="button secondary" type="reset" disabled={busy}>{t('seller.settings.cancel', { defaultValue: 'Annuler' })}</button>
              {!canEdit && <span className="st-foot-note">{t('seller.settings.readOnly', { defaultValue: 'Lecture seule : réservé à l’administrateur.' })}</span>}
            </>
          }
        >
          <div className="st-logo" style={{ marginBottom: 26 }}>
            <div className="st-logo-preview">{logo ? <img src={logo} alt="" /> : <ImageOff size={40} />}</div>
            <div className="st-logo-actions">
              <div className="row">
                <button type="button" className="button primary" disabled={!canEdit || busy} onClick={() => fileInput.current?.click()}>
                  <Upload size={16} /> {t('seller.settings.company.uploadLogo', { defaultValue: 'Télécharger une nouvelle photo' })}
                </button>
                <button type="button" className="button secondary" disabled={!canEdit || busy || (!data.company.logo && !preview)} onClick={() => (preview ? pickLogo(null) : removeLogo.mutate())}>
                  <Trash2 size={16} /> {t('seller.settings.company.removeLogo', { defaultValue: 'Supprimer' })}
                </button>
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pickLogo(e.target.files?.[0] ?? null)} />
              </div>
              <small>{t('seller.settings.company.logoHint', { defaultValue: 'JPG, JPEG, PNG ou WebP · 5 Mo maximum' })}</small>
              {errors.logo && <span className="error">{errors.logo}</span>}
            </div>
          </div>

          <div className="st-grid">
            <label className="st-field">
              <span>{t('seller.settings.company.name', { defaultValue: "Nom de l'entreprise" })}</span>
              <input required value={form.name} onChange={(e) => set('name', e.target.value)} disabled={!canEdit} />
              {errors.name && <span className="error">{errors.name}</span>}
            </label>
            <label className="st-field">
              <span>{t('seller.settings.company.shortName', { defaultValue: 'Société nom court' })}</span>
              <input value={form.short_name} onChange={(e) => set('short_name', e.target.value)} disabled={!canEdit} />
              {errors.short_name && <span className="error">{errors.short_name}</span>}
            </label>
            <label className="st-field">
              <span>{t('seller.settings.company.email', { defaultValue: 'Société email' })}</span>
              <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} disabled={!canEdit} />
              {errors.email && <span className="error">{errors.email}</span>}
            </label>
            <label className="st-field">
              <span>{t('seller.settings.company.phone', { defaultValue: 'Société numéro de téléphone' })}</span>
              <input type="tel" inputMode="tel" placeholder="+212 6 00 00 00 00" value={form.phone} onChange={(e) => set('phone', e.target.value)} disabled={!canEdit} />
              {errors.phone && <span className="error">{errors.phone}</span>}
            </label>
            <label className="st-field full">
              <span>{t('seller.settings.company.address', { defaultValue: 'Adresse' })}</span>
              <textarea value={form.address} onChange={(e) => set('address', e.target.value)} disabled={!canEdit} />
            </label>
            <label className="st-field">
              <span>{t('seller.settings.company.country', { defaultValue: 'Pays' })}</span>
              <div className="st-select-wrap">
                <select value={form.country} onChange={(e) => set('country', e.target.value)} disabled={!canEdit}>
                  <option value="">—</option>
                  {form.country && !(countries.data ?? []).includes(form.country) && <option value={form.country}>{form.country}</option>}
                  {(countries.data ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <ChevronDown size={16} />
              </div>
            </label>
            <div className="st-field">
              <span>{t('seller.settings.company.externalDelivery', { defaultValue: 'Sociétés de livraison internationales' })}</span>
              <div className="st-readonly">
                <span className={`dot ${data.owner.external_delivery ? '' : 'off'}`} />
                {data.owner.external_delivery ? t('seller.ui.activated', { defaultValue: 'Activé' }) : t('seller.ui.deactivated', { defaultValue: 'Désactivé' })}
              </div>
              <small>{t('seller.settings.company.externalDeliveryHint', { defaultValue: 'Géré par l’équipe GrowMax. Contactez le support pour modifier.' })}</small>
            </div>
            <div className="st-field">
              <span>{t('seller.settings.company.noAnswer', { defaultValue: 'Dispatch après 3 fois sans réponse' })}</span>
              <YesNo value={form.is_active_no_answer} onChange={(v) => set('is_active_no_answer', v)} disabled={!canEdit} yes={t('common.yes', { defaultValue: 'Oui' })} no={t('common.no', { defaultValue: 'Non' })} />
              <small>{t('seller.settings.company.noAnswerHint', { defaultValue: 'Après trois appels sans réponse, la commande est automatiquement redistribuée.' })}</small>
            </div>
          </div>
        </Section>
      </form>
    </>
  );
}


export function CompanyProfilePage() {
  const { canEdit, notify, toastNode } = useSettingsPage();
  return (
    <>
      <ProfileTab canEdit={canEdit} notify={notify} />
      {toastNode}
    </>
  );
}
