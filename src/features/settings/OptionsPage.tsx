import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Coins, SlidersHorizontal, Truck } from 'lucide-react';
import { settingsApi, type OptionsSettings } from '../../lib/settingsApi';
import { errorMessage, type TabProps } from './settingsUtils';
import { useSettingsPage } from './useSettingsPage';
import { Loading, Section, YesNo } from './shared';

function OptionsTab({ canEdit, notify }: TabProps) {
  const query = useQuery({ queryKey: ['settings', 'options'], queryFn: settingsApi.options });
  const [version, setVersion] = useState(0);
  if (query.isPending) return <Loading />;
  if (query.error) return <div className="st-alert" role="alert">{query.error.message}</div>;
  return <OptionsForms key={version} data={query.data} canEdit={canEdit} notify={notify} onSaved={() => setVersion((v) => v + 1)} />;
}

function OptionsForms({ data, canEdit, notify, onSaved }: TabProps & { data: OptionsSettings; onSaved: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [coins, setCoins] = useState<OptionsSettings['coins']>(data.coins);
  const [delivery, setDelivery] = useState<OptionsSettings['delivery']>(data.delivery);
  const [delivering, setDelivering] = useState<boolean>(data.delivering_status);

  const onSuccess = (next: OptionsSettings) => { client.setQueryData(['settings', 'options'], next); onSaved(); notify(t('seller.settings.saved', { defaultValue: 'Paramètres enregistrés.' })); };
  const onError = (error: unknown) => notify(errorMessage(error, t('seller.settings.saveFailed', { defaultValue: 'Enregistrement impossible.' })), 'error');
  const saveCoins = useMutation({ mutationFn: settingsApi.saveCoins, onSuccess, onError });
  const saveDelivery = useMutation({ mutationFn: settingsApi.saveDelivery, onSuccess, onError });
  const saveDelivering = useMutation({ mutationFn: settingsApi.saveDeliveringStatus, onSuccess, onError });
  const inFlight = useRef(false);
  const once = (run: () => void) => {
    if (inFlight.current || saveCoins.isPending || saveDelivery.isPending || saveDelivering.isPending) return;
    inFlight.current = true;
    run();
  };
  const settle = { onSettled: () => { inFlight.current = false; } };

  const yes = t('common.yes', { defaultValue: 'Oui' });
  const no = t('common.no', { defaultValue: 'Non' });
  const numberOrNull = (v: string) => (v === '' ? null : Number(v));

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); once(() => saveCoins.mutate(coins, settle)); }} onReset={(e) => { e.preventDefault(); setCoins(data.coins); }}>
        <Section
          icon={<Coins size={18} />}
          title={t('seller.settings.options.coinsTitle', { defaultValue: 'Options coins' })}
          description={t('seller.settings.options.coinsIntro', { defaultValue: 'Rémunération de vos opérateurs par commande confirmée ou livrée.' })}
          footer={<>
            <button className="button primary" type="submit" disabled={!canEdit || saveCoins.isPending}>{saveCoins.isPending ? t('common.loading') : t('seller.settings.save', { defaultValue: 'Enregistrer' })}</button>
            <button className="button secondary" type="reset">{t('seller.settings.cancel', { defaultValue: 'Annuler' })}</button>
          </>}
        >
          <div className="st-grid">
            <div className="st-field full">
              <span>{t('seller.settings.options.coins', { defaultValue: 'Calcul des coins' })}</span>
              <YesNo value={coins.enabled} onChange={(v) => setCoins({ ...coins, enabled: v })} disabled={!canEdit} yes={yes} no={no} />
            </div>
            <label className="st-field">
              <span>{t('seller.settings.options.confirmedPrice', { defaultValue: 'Prix pour confirmé' })}</span>
              <input type="number" min={0} step="0.01" value={coins.confirmed_price ?? ''} onChange={(e) => setCoins({ ...coins, confirmed_price: numberOrNull(e.target.value) })} disabled={!canEdit || !coins.enabled} />
            </label>
            <label className="st-field">
              <span>{t('seller.settings.options.deliveredPrice', { defaultValue: 'Prix pour livré' })}</span>
              <input type="number" min={0} step="0.01" value={coins.delivered_price ?? ''} onChange={(e) => setCoins({ ...coins, delivered_price: numberOrNull(e.target.value) })} disabled={!canEdit || !coins.enabled} />
            </label>
            <label className="st-field">
              <span>{t('seller.settings.options.upsellPrice', { defaultValue: 'Prix pour upsell' })}</span>
              <input type="number" min={0} step="0.01" value={coins.upsell_price ?? ''} onChange={(e) => setCoins({ ...coins, upsell_price: numberOrNull(e.target.value) })} disabled={!canEdit || !coins.enabled} />
            </label>
            <label className="st-field">
              <span>{t('seller.settings.options.coinsBy', { defaultValue: 'Calcul des coins par' })}</span>
              <div className="st-select-wrap">
                <select value={coins.period} onChange={(e) => setCoins({ ...coins, period: e.target.value as OptionsSettings['coins']['period'] })} disabled={!canEdit || !coins.enabled}>
                  <option value="month">{t('seller.settings.options.month', { defaultValue: 'Mois' })}</option>
                  <option value="week">{t('seller.settings.options.week', { defaultValue: 'Semaine' })}</option>
                  <option value="day">{t('seller.settings.options.day', { defaultValue: 'Jour' })}</option>
                </select>
                <ChevronDown size={16} />
              </div>
            </label>
          </div>
        </Section>
      </form>

      <form onSubmit={(e) => { e.preventDefault(); once(() => saveDelivery.mutate(delivery, settle)); }} onReset={(e) => { e.preventDefault(); setDelivery(data.delivery); }}>
        <Section
          icon={<Truck size={18} />}
          title={t('seller.settings.options.deliveryTitle', { defaultValue: 'Options livraison' })}
          description={t('seller.settings.options.deliveryIntro', { defaultValue: 'Délai de confirmation et expédition des commandes confirmées.' })}
          footer={<>
            <button className="button primary" type="submit" disabled={!canEdit || saveDelivery.isPending}>{saveDelivery.isPending ? t('common.loading') : t('seller.settings.save', { defaultValue: 'Enregistrer' })}</button>
            <button className="button secondary" type="reset">{t('seller.settings.cancel', { defaultValue: 'Annuler' })}</button>
          </>}
        >
          <div className="st-grid">
            <label className="st-field">
              <span>{t('seller.settings.options.confirmationTime', { defaultValue: 'Temps de confirmation (minutes)' })}</span>
              <input type="number" min={1} max={1440} required value={delivery.confirmation_time} onChange={(e) => setDelivery({ ...delivery, confirmation_time: Number(e.target.value) })} disabled={!canEdit} />
              <small>{t('seller.settings.options.confirmationTimeHint', { defaultValue: 'Durée pendant laquelle une commande reste réservée à l’opérateur qui l’a prise.' })}</small>
            </label>
            <div className="st-field">
              <span>{t('seller.settings.options.deliveryOption', { defaultValue: 'Option de la livraison' })}</span>
              <YesNo value={delivery.delivery_option} onChange={(v) => setDelivery({ ...delivery, delivery_option: v })} disabled={!canEdit} yes={yes} no={no} />
            </div>
          </div>
        </Section>
      </form>

      <form onSubmit={(e) => { e.preventDefault(); once(() => saveDelivering.mutate(delivering, settle)); }} onReset={(e) => { e.preventDefault(); setDelivering(data.delivering_status); }}>
        <Section
          icon={<SlidersHorizontal size={18} />}
          title={t('seller.settings.options.deliveringTitle', { defaultValue: 'Activer le statut « En attente de livraison »' })}
          description={t('seller.settings.options.deliveringIntro', { defaultValue: 'Ajoute une étape intermédiaire entre la confirmation et l’expédition.' })}
          footer={<>
            <button className="button primary" type="submit" disabled={!canEdit || saveDelivering.isPending}>{saveDelivering.isPending ? t('common.loading') : t('seller.settings.save', { defaultValue: 'Enregistrer' })}</button>
            <button className="button secondary" type="reset">{t('seller.settings.cancel', { defaultValue: 'Annuler' })}</button>
          </>}
        >
          <div className="st-field">
            <span>{t('seller.settings.options.delivering', { defaultValue: 'Afficher le statut en attente de livraison' })}</span>
            <YesNo value={delivering} onChange={setDelivering} disabled={!canEdit} yes={yes} no={no} />
          </div>
        </Section>
      </form>
    </>
  );
}


export function OptionsPage() {
  const { canEdit, notify, toastNode } = useSettingsPage();
  return (
    <>
      <OptionsTab canEdit={canEdit} notify={notify} />
      {toastNode}
    </>
  );
}
