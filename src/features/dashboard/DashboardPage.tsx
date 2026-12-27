import {
  Calendar,
  Sparkles,
  TrendingUp,
  Package,
  RotateCcw,
  ShoppingBag,
  CircleDollarSign,
  Search,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../components/ui';
import { Metric } from '../../components/Metric';
import { ApiError } from '../../lib/apiClient';
import { fetchDashboard, type DashboardPayload } from '../../lib/sellerApi';
import { useAppStore } from '../../lib/store';
import { iso, monthName, periodFromDates } from '../../lib/period';
import { useWorkspace } from '../../lib/workspace';

export function DashboardPage() {
  // The picker is anchored on the current calendar month, not a fixed one.
  const today = useMemo(() => periodFromDates([]), []);
  const monthLabel = `${monthName(today.month)} ${today.year}`;
  const daysInMonth = new Date(today.year, today.month + 1, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const dayDate = (d: number) => iso(today.year, today.month, d);
  const [selectedDays, setSelectedDays] = useState<[number, number]>([today.day, today.day]);
  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const [period, setPeriod] = useState(`Mois (${monthName(today.month)})`);
  const [start, setStart] = useState(() => dayDate(today.day));
  const [end, setEnd] = useState(() => dayDate(today.day));
  const [message, setMessage] = useState('');
  const selectDay = (day: number) => {
    const range: [number, number] =
      rangeStart === null ? [day, day] : [Math.min(day, rangeStart), Math.max(day, rangeStart)];
    setSelectedDays(range);
    setStart(dayDate(range[0]));
    setEnd(dayDate(range[1]));
    setRangeStart(rangeStart === null ? day : null);
    setPeriod('custom');
    setMessage('');
  };
  const selectPeriod = (label: string) => {
    setPeriod(label);
    setRangeStart(null);
    setMessage('');
    const range: [number, number] =
      label === "Aujourd'hui" ? [today.day, today.day] : label === '7 Jours' ? [Math.max(1, today.day - 6), today.day] : [1, daysInMonth];
    setSelectedDays(range);
    setStart(label === `Année (${today.year})` ? iso(today.year, 0, 1) : dayDate(range[0]));
    setEnd(label === `Année (${today.year})` ? iso(today.year, 11, 31) : dayDate(range[1]));
  };

  const authenticated = useAppStore((state) => state.authenticated);
  const { storeId } = useWorkspace();
  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!authenticated) {
        setPayload(null);
        return;
      }
      setLoading(true);
      setLoadError(null);
      fetchDashboard({ projectId: storeId ?? null, from: start, to: end })
        .then((data) => {
          if (active) setPayload(data);
        })
        .catch((caught) => {
          if (!active) return;
          setLoadError(caught instanceof ApiError ? caught : new ApiError('Chargement impossible.', 0, 'unknown'));
          setPayload(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    void load();
    return () => {
      active = false;
    };
  }, [authenticated, storeId, start, end, reloadToken]);

  const currency = payload?.revenue.currency ?? '';
  // A missing rate is rendered as "—": the backend returns null when there is
  // no denominator, and showing 0 % there would assert something untrue.
  const percent = (value: number | null | undefined) =>
    value === null || value === undefined ? '—' : `${value}%`;
  const money = (value: number | null | undefined) =>
    value === null || value === undefined
      ? '—'
      : `${new Intl.NumberFormat('fr-FR').format(value)}${currency ? ` ${currency}` : ''}`;
  const count = (value: number | null | undefined) =>
    value === null || value === undefined ? '—' : new Intl.NumberFormat('fr-FR').format(value);

  const statuses = payload?.status_breakdown ?? [];
  const products = payload?.top_products ?? [];

  return (
    <>
      <PageHeader
        eyebrow=""
        title="BIENVENUE, GROWMAX"
        description="Tableau de bord des opérations e-commerce, calculé depuis vos commandes."
        secondary={
          <span
            className="badge info"
            style={{ padding: '10px 14px', fontSize: 13 }}
          >
            <Sparkles size={16} /> Données issues de votre back-office
          </span>
        }
      />

      <form
        className="card dashboard-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setMessage(
            start > end
              ? 'La date de fin doit suivre la date de début.'
              : `Période sélectionnée : ${start} – ${end}.`,
          );
        }}
      >
        <div
          className="row wrap dashboard-filter-heading"
          style={{ justifyContent: 'space-between' }}
        >
          <div className="row">
            <div className="icon-btn">
              <Calendar size={20} />
            </div>
            <div>
              <h2 className="section-title" style={{ margin: 0 }}>
                Période d'analyse & Filtres
              </h2>
              <span className="subtle">Affichage global des données ({monthLabel})</span>
            </div>
          </div>
          <div className="row dashboard-periods">
            {["Aujourd'hui", '7 Jours', `Mois (${monthName(today.month)})`, `Année (${today.year})`].map((label) => (
              <button
                key={label}
                type="button"
                className={`button secondary ${period === label ? 'active' : ''}`}
                aria-pressed={period === label}
                onClick={() => selectPeriod(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="subtle">
            <strong>Sélecteur d'Intervalle de Jours ({monthLabel})</strong> · Cliquez sur 2 jours
            pour sélectionner un intervalle
          </span>
          <div className="dashboard-days" aria-label={`Jours de ${monthLabel}`}>
            {days.map((day) => {
              const selected = day === selectedDays[0] || day === selectedDays[1];
              return (
                <button
                  key={day}
                  type="button"
                  aria-label={`${day} ${monthName(today.month)} ${today.year}`}
                  aria-pressed={selected}
                  className={
                    selected
                      ? 'active'
                      : day > selectedDays[0] && day < selectedDays[1]
                        ? 'in-range'
                        : ''
                  }
                  onClick={() => selectDay(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
        <div className="dashboard-date-fields">
          <div className="field">
            <label htmlFor="dashboard-filter">Type de filtre</label>
            <select id="dashboard-filter">
              <option>Date de création des commandes</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="dashboard-start">Date début</label>
            <input
              type="date"
              id="dashboard-start"
              required
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setPeriod('custom');
                setMessage('');
                setSelectedDays([0, 0]);
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="dashboard-end">Date fin</label>
            <input
              type="date"
              id="dashboard-end"
              required
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setPeriod('custom');
                setMessage('');
                setSelectedDays([0, 0]);
              }}
            />
          </div>
          <button className="button primary" type="submit">
            <Search size={16} /> Appliquer
          </button>
        </div>
        {message && (
          <p className="subtle" role="status">
            {message}
          </p>
        )}
      </form>

      {loadError && (
        <div className="card" role="alert">
          <p className="members-error">{loadError.message}</p>
          {loadError.retryable && (
            <button className="button secondary" type="button" onClick={() => setReloadToken((v) => v + 1)}>
              Réessayer
            </button>
          )}
        </div>
      )}

      <section className="metric-grid dashboard-metrics" aria-label="Indicateurs clés">
        <Metric label="TAUX DE CONFIRMATION" value={loading ? '…' : percent(payload?.rates.confirmation)} icon={TrendingUp} accent />
        <Metric label="TAUX DE LIVRAISON" value={loading ? '…' : percent(payload?.rates.delivery)} icon={Package} />
        <Metric label="TAUX DE RETOUR" value={loading ? '…' : percent(payload?.rates.return)} icon={RotateCcw} />
        <Metric label="TOTAL COMMANDES" value={loading ? '…' : count(payload?.totals.orders)} icon={ShoppingBag} accent />
      </section>

      <section className="metric-grid dashboard-metrics" aria-label="Finances">
        <Metric label="CA CONFIRMÉ" value={loading ? '…' : money(payload?.revenue.confirmed)} icon={TrendingUp} />
        <Metric label="CA LIVRÉ" value={loading ? '…' : money(payload?.revenue.delivered)} icon={Package} accent />
        <Metric label="CA RETOURNÉ" value={loading ? '…' : money(payload?.revenue.returned)} icon={RotateCcw} />
        <Metric label="CA TOTAL" value={loading ? '…' : money(payload?.revenue.total)} icon={CircleDollarSign} accent />
      </section>

      <section className="dashboard-grid dashboard-lists">
        <div className="card">
          <h2 className="section-title">Statistiques des statuts</h2>
          <div className="dashboard-ranking">
            {statuses.length === 0 && !loading && (
              <p className="subtle">Aucune commande sur la période sélectionnée.</p>
            )}
            {statuses.map((item) => (
              <div key={item.status_id} className="dashboard-ranking-row">
                <span>{item.label}</span>
                <strong>{count(item.count)}</strong>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2 className="section-title">Top Produits Commandés</h2>
          <div className="dashboard-ranking products">
            {products.length === 0 && !loading && (
              <p className="subtle">Aucun produit vendu sur la période sélectionnée.</p>
            )}
            {products.map((item, idx) => (
              <div key={item.product_id ?? `p-${idx}`} className="dashboard-ranking-row">
                <span>{item.name}</span>
                <strong>{count(item.quantity)} ventes</strong>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
