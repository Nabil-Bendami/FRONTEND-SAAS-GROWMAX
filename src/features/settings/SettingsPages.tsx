import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ImageOff, KeyRound, Trash2, Upload, UserRound } from 'lucide-react';
import { ApiError } from '../../lib/apiClient';
import { setLanguage } from '../../i18n';
import { fetchProfile, updateProfile, type UserProfile, type UserProfileInput } from '../../lib/sellerApi';
import { Loading, Section } from './shared';
import { useSettingsPage } from './useSettingsPage';

/**
 * "Mon profil" — the session user's own `users` row (GET/POST /api/v1/profile).
 * Rendered inside the Settings layout, so the page title lives there.
 */
export function ProfilePage() {
  const query = useQuery({ queryKey: ['profile'], queryFn: fetchProfile });
  const [version, setVersion] = useState(0);
  // The toast lives here: the form below is remounted (key) after each save.
  const { notify, toastNode } = useSettingsPage();
  if (query.isPending) return <Loading />;
  if (query.error) return <div className="st-alert" role="alert">{query.error.message} <button type="button" className="st-copy" onClick={() => void query.refetch()}>Réessayer</button></div>;
  return (
    <>
      <ProfileForm key={version} profile={query.data} notify={notify} onSaved={() => setVersion((v) => v + 1)} />
      {toastNode}
    </>
  );
}

const toInput = (profile: UserProfile): UserProfileInput => ({
  first_name: profile.first_name ?? '', last_name: profile.last_name ?? '', contact_number: profile.contact_number ?? '',
  address: profile.address ?? '', lang: profile.lang ?? 'fr', current_password: '', password: '', password_confirmation: '', image: null, remove_image: false,
});

function ProfileForm({ profile, notify, onSaved }: { profile: UserProfile; notify: (message: string, tone?: 'success' | 'error') => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [form, setForm] = useState<UserProfileInput>(() => toInput(profile));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const save = useMutation({
    mutationFn: updateProfile,
    onSuccess: (result) => {
      client.setQueryData(['profile'], result.data);
      if (result.data.lang && result.data.lang !== profile.lang) setLanguage(result.data.lang, false);
      onSaved();
      notify(result.message || t('seller.settings.saved', { defaultValue: 'Paramètres enregistrés.' }));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.kind === 'validation') setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0] ?? ''])));
      notify(error instanceof Error ? error.message : t('seller.settings.saveFailed', { defaultValue: 'Enregistrement impossible.' }), 'error');
    },
  });
  const set = <K extends keyof UserProfileInput>(key: K, value: UserProfileInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const pickImage = (file: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(file ? URL.createObjectURL(file) : null);
    set('image', file);
    if (file) set('remove_image', false);
  };
  const busy = save.isPending;
  const shown = form.remove_image ? null : (preview ?? profile.image);

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (inFlight.current || busy) return;
          inFlight.current = true;
          setErrors({});
          save.mutate(form, { onSettled: () => { inFlight.current = false; } });
        }}
        onReset={(e) => { e.preventDefault(); setForm(toInput(profile)); setErrors({}); pickImage(null); }}
      >
        <Section
          icon={<UserRound size={18} />}
          title={t('seller.profile.title', { defaultValue: 'Mon compte' })}
          description={t('seller.profile.intro', { defaultValue: 'Vos informations personnelles, votre langue et votre mot de passe.' })}
          footer={<>
            <button className="button primary" type="submit" disabled={busy}>{busy ? t('common.loading') : t('seller.settings.save', { defaultValue: 'Enregistrer' })}</button>
            <button className="button secondary" type="reset" disabled={busy}>{t('seller.settings.cancel', { defaultValue: 'Annuler' })}</button>
            <span className="st-foot-note">{profile.email} · {profile.is_admin ? t('seller.settings.adminAccess', { defaultValue: 'Accès administrateur' }) : t('seller.ui.operator', { defaultValue: 'Opérateur' })}</span>
          </>}
        >
          <div className="st-logo" style={{ marginBottom: 26 }}>
            <div className="st-logo-preview">{shown ? <img src={shown} alt="" /> : <ImageOff size={40} />}</div>
            <div className="st-logo-actions">
              <div className="row">
                <button type="button" className="button primary" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={16} /> {t('seller.profile.uploadPhoto', { defaultValue: 'Changer la photo' })}</button>
                <button type="button" className="button secondary" disabled={busy || (!profile.image && !preview)} onClick={() => { pickImage(null); set('remove_image', true); }}><Trash2 size={16} /> {t('seller.settings.company.removeLogo', { defaultValue: 'Supprimer' })}</button>
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pickImage(e.target.files?.[0] ?? null)} />
              </div>
              <small>{t('seller.profile.photoHint', { defaultValue: 'JPG, PNG ou WebP · 2 Mo maximum' })}</small>
              {errors.image && <span className="error">{errors.image}</span>}
            </div>
          </div>
          <div className="st-grid">
            <label className="st-field"><span>{t('seller.profile.firstName', { defaultValue: 'Prénom' })}</span><input required value={form.first_name} onChange={(e) => set('first_name', e.target.value)} />{errors.first_name && <span className="error">{errors.first_name}</span>}</label>
            <label className="st-field"><span>{t('seller.profile.lastName', { defaultValue: 'Nom' })}</span><input value={form.last_name} onChange={(e) => set('last_name', e.target.value)} />{errors.last_name && <span className="error">{errors.last_name}</span>}</label>
            <label className="st-field"><span>{t('seller.profile.email', { defaultValue: 'Email' })}</span><input type="email" value={profile.email} readOnly disabled /><small>{t('seller.profile.emailHint', { defaultValue: 'L’adresse de connexion ne se modifie pas ici.' })}</small></label>
            <label className="st-field"><span>{t('seller.profile.phone', { defaultValue: 'Téléphone' })}</span><input type="tel" value={form.contact_number} onChange={(e) => set('contact_number', e.target.value)} placeholder="+212 6…" />{errors.contact_number && <span className="error">{errors.contact_number}</span>}</label>
            <label className="st-field full"><span>{t('seller.profile.address', { defaultValue: 'Adresse' })}</span><input value={form.address} onChange={(e) => set('address', e.target.value)} />{errors.address && <span className="error">{errors.address}</span>}</label>
            <label className="st-field"><span>{t('seller.profile.language', { defaultValue: 'Langue de l’interface' })}</span>
              <select value={form.lang} onChange={(e) => set('lang', e.target.value)}>
                <option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option>
              </select>
            </label>
          </div>
        </Section>
        <Section
          icon={<KeyRound size={18} />}
          title={t('seller.profile.passwordTitle', { defaultValue: 'Mot de passe' })}
          description={t('seller.profile.passwordIntro', { defaultValue: 'Laissez vide pour conserver le mot de passe actuel.' })}
        >
          <div className="st-grid">
            <label className="st-field"><span>{t('seller.profile.currentPassword', { defaultValue: 'Mot de passe actuel' })}</span><input type="password" autoComplete="current-password" value={form.current_password} onChange={(e) => set('current_password', e.target.value)} />{errors.current_password && <span className="error">{errors.current_password}</span>}</label>
            <div />
            <label className="st-field"><span>{t('seller.profile.newPassword', { defaultValue: 'Nouveau mot de passe' })}</span><input type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => set('password', e.target.value)} />{errors.password && <span className="error">{errors.password}</span>}</label>
            <label className="st-field"><span>{t('seller.profile.confirmPassword', { defaultValue: 'Confirmer le nouveau mot de passe' })}</span><input type="password" autoComplete="new-password" value={form.password_confirmation} onChange={(e) => set('password_confirmation', e.target.value)} /></label>
          </div>
        </Section>
      </form>
    </>
  );
}
