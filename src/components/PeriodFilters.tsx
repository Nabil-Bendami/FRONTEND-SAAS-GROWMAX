import { useMemo, useState } from 'react';
import { Calendar, Search } from 'lucide-react';
import { iso, monthName, type Anchor, type Period } from '../lib/period';

export function PeriodFilters({
  anchor,
  period,
  onChange,
}: {
  anchor: Anchor;
  period: Period;
  onChange: (period: Period) => void;
}) {
  const [visibleMonth, setVisibleMonth] = useState(
    () => period.start.slice(0, 7) || iso(anchor.year, anchor.month, 1).slice(0, 7),
  );
  const [year, monthNumber] = visibleMonth.split('-').map(Number);
  const month = monthNumber - 1;
  const todayDate = (day: number) => iso(anchor.year, anchor.month, day);
  const monthLabel = `${monthName(month)} ${year}`;
  const daysInMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [year, month]);
  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const first = Math.min(2020, anchor.year - 5, year);
    const last = Math.max(currentYear + 2, anchor.year + 2, year);
    return Array.from({ length: last - first + 1 }, (_, index) => last - index);
  }, [anchor.year, year]);
  const dayDate = (day: number) => iso(year, month, day);
  const presets = [
    { label: "Aujourd'hui", start: todayDate(anchor.day), end: todayDate(anchor.day) },
    { label: '7 Jours', start: todayDate(Math.max(1, anchor.day - 6)), end: todayDate(anchor.day) },
    { label: `Mois (${monthName(month)})`, start: dayDate(1), end: dayDate(daysInMonth) },
    { label: `Année (${year})`, start: iso(year, 0, 1), end: iso(year, 11, 31) },
  ];
  const [preset, setPreset] = useState(presets[2].label);
  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const selected: [number, number] =
    period.start.startsWith(prefix) && period.end.startsWith(prefix)
      ? [Number(period.start.slice(8)), Number(period.end.slice(8))]
      : [0, 0];
  const selectDay = (day: number) => {
    const range: [number, number] =
      rangeStart === null ? [day, day] : [Math.min(day, rangeStart), Math.max(day, rangeStart)];
    setRangeStart(rangeStart === null ? day : null);
    setPreset('custom');
    setMessage('');
    onChange({ start: dayDate(range[0]), end: dayDate(range[1]) });
  };
  const setBound = (bound: 'start' | 'end', value: string) => {
    setPreset('custom');
    setRangeStart(null);
    setMessage('');
    if (value) setVisibleMonth(value.slice(0, 7));
    onChange({ ...period, [bound]: value });
  };
  const showMonth = (nextYear: number, nextMonth: number) => {
    setVisibleMonth(`${nextYear}-${String(nextMonth + 1).padStart(2, '0')}`);
    setRangeStart(null);
    setPreset(`Mois (${monthName(nextMonth)})`);
    setMessage('');
    onChange({
      start: iso(nextYear, nextMonth, 1),
      end: iso(nextYear, nextMonth, new Date(nextYear, nextMonth + 1, 0).getDate()),
    });
  };
  return (
    <form
      className="card dashboard-filters"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(
          period.start > period.end
            ? 'La date de fin doit suivre la date de début.'
            : `Période appliquée : ${period.start} – ${period.end}.`,
        );
      }}
    >
      <div className="row wrap dashboard-filter-heading" style={{ justifyContent: 'space-between' }}>
        <div className="row">
          <div className="icon-btn">
            <Calendar size={20} />
          </div>
          <div>
            <h2 className="section-title" style={{ margin: 0 }}>
              Période d’analyse &amp; Filtres
            </h2>
            <span className="subtle">Affichage des données ({monthLabel})</span>
          </div>
        </div>
        <div className="row dashboard-periods">
          {presets.map(({ label, start, end }) => (
            <button
              key={label}
              type="button"
              className={`button secondary ${preset === label ? 'active' : ''}`}
              aria-pressed={preset === label}
              onClick={() => {
                setPreset(label);
                setRangeStart(null);
                setMessage('');
                setVisibleMonth(start.slice(0, 7));
                onChange({ start, end });
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="field dashboard-month-field">
          <span className="dashboard-month-label">Mois à afficher</span>
          <div className="dashboard-month-selects">
            <div>
              <label htmlFor="period-month">Mois</label>
              <select id="period-month" value={month} onChange={(event) => showMonth(year, Number(event.target.value))}>
                {Array.from({ length: 12 }, (_, index) => <option key={index} value={index}>{monthName(index)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="period-year">Année</label>
              <select id="period-year" value={year} onChange={(event) => showMonth(Number(event.target.value), month)}>
                {yearOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </div>
          </div>
        </div>
        <span className="subtle">
          <strong>Sélecteur d’intervalle de jours ({monthLabel})</strong> · Cliquez sur 2 jours pour
          sélectionner un intervalle
        </span>
        <div className="dashboard-days" aria-label={`Jours de ${monthLabel}`}>
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const active = day === selected[0] || day === selected[1];
            return (
              <button
                key={day}
                type="button"
                aria-label={`${day} ${monthName(month).toLowerCase()} ${year}`}
                aria-pressed={active}
                className={
                  active ? 'active' : day > selected[0] && day < selected[1] ? 'in-range' : ''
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
          <label htmlFor="period-filter-type">Type de filtre</label>
          <select id="period-filter-type">
            <option>Date de création des commandes</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="period-start">Date début</label>
          <input
            type="date"
            id="period-start"
            value={period.start}
            onChange={(event) => setBound('start', event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="period-end">Date fin</label>
          <input
            type="date"
            id="period-end"
            value={period.end}
            min={period.start}
            onChange={(event) => setBound('end', event.target.value)}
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
  );
}
