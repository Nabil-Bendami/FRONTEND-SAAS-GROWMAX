const monthNames = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export interface Period {
  start: string;
  end: string;
}

export interface Anchor {
  year: number;
  month: number;
  day: number;
}

export const monthName = (month: number) => monthNames[month];

export const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** Anchors the period pickers on the most recent month present in the data. */
export function periodFromDates(dates: string[]): Anchor {
  const latest = dates.length
    ? new Date(dates.reduce((max, date) => (date > max ? date : max)))
    : new Date();
  return { year: latest.getFullYear(), month: latest.getMonth(), day: latest.getDate() };
}

/** Full calendar month around an anchor — the default range for the filters. */
export function monthRange(anchor: Anchor): Period {
  const last = new Date(anchor.year, anchor.month + 1, 0).getDate();
  return { start: iso(anchor.year, anchor.month, 1), end: iso(anchor.year, anchor.month, last) };
}

export type PeriodPreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

export const PERIOD_PRESETS: PeriodPreset[] = [
  'all',
  'today',
  'yesterday',
  'last7',
  'last30',
  'this_month',
  'last_month',
  'this_year',
  'custom',
];

const dayOf = (value: Date) => iso(value.getFullYear(), value.getMonth(), value.getDate());
const daysBefore = (from: Date, days: number) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() - days);

/**
 * Calendar bounds of a named period, in the browser timezone.
 *
 * `all` and an untouched `custom` range return empty strings, which the API
 * client drops from the query string — no date filter reaches the server.
 */
export function presetRange(preset: PeriodPreset, today = new Date()): Period {
  const year = today.getFullYear();
  const month = today.getMonth();
  const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  switch (preset) {
    case 'today':
      return { start: dayOf(today), end: dayOf(today) };
    case 'yesterday': {
      const value = daysBefore(today, 1);
      return { start: dayOf(value), end: dayOf(value) };
    }
    case 'last7':
      return { start: dayOf(daysBefore(today, 6)), end: dayOf(today) };
    case 'last30':
      return { start: dayOf(daysBefore(today, 29)), end: dayOf(today) };
    case 'this_month':
      return { start: iso(year, month, 1), end: iso(year, month, lastDay(year, month)) };
    case 'last_month': {
      const y = month === 0 ? year - 1 : year;
      const m = month === 0 ? 11 : month - 1;
      return { start: iso(y, m, 1), end: iso(y, m, lastDay(y, m)) };
    }
    case 'this_year':
      return { start: iso(year, 0, 1), end: iso(year, 11, 31) };
    default:
      return { start: '', end: '' };
  }
}
