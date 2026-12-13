import {
  addDays,
  addMonths,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns';
import type { Expense, TimeRange } from '../types';
export type Period = { kind: TimeRange | 'range'; from: string; to: string };
export const iso = (d: Date) => format(d, 'yyyy-MM-dd');
export const dayLabel = (date: string, pattern = 'd MMM yyyy') => format(parseISO(date), pattern);
export function period(kind: TimeRange, date: string): Period {
  const d = parseISO(date);
  if (kind === 'all') return { kind, from: '', to: '9999-12-31' };
  if (kind === 'day') return { kind, from: date, to: date };
  const [lo, hi] =
    kind === 'week'
      ? [startOfWeek(d, { weekStartsOn: 1 }), endOfWeek(d, { weekStartsOn: 1 })]
      : kind === 'month'
        ? [startOfMonth(d), endOfMonth(d)]
        : [startOfYear(d), endOfYear(d)];
  return { kind, from: iso(lo), to: iso(hi) };
}
export function shift(p: Period, n: number): Period {
  const d = parseISO(p.from);
  if (p.kind === 'range') {
    const len = differenceInCalendarDays(parseISO(p.to), d) + 1;
    return { kind: p.kind, from: iso(addDays(d, len * n)), to: iso(addDays(d, len * n + len - 1)) };
  }
  return period(
    p.kind,
    iso(
      p.kind === 'year'
        ? addYears(d, n)
        : p.kind === 'month'
          ? addMonths(d, n)
          : addDays(d, p.kind === 'week' ? 7 * n : n),
    ),
  );
}
export function title(p: Period) {
  if (p.kind === 'all') return 'All expenses';
  if (p.kind === 'day') return dayLabel(p.from, 'EEE, d MMM yyyy');
  if (p.kind === 'month') return dayLabel(p.from, 'MMMM yyyy');
  if (p.kind === 'year') return p.from.slice(0, 4);
  return (
    dayLabel(p.from, p.from.slice(0, 4) === p.to.slice(0, 4) ? 'd MMM' : 'd MMM yy') +
    ' – ' +
    dayLabel(p.to, 'd MMM yy')
  );
}
export const inside = (p: Period, date: string) => date >= p.from && date <= p.to;
export const paisa = (n: number) => Math.round(n * 100);
export const sum = (rows: Expense[]) => rows.reduce((n, e) => n + paisa(e.amount), 0);
const whole = new Intl.NumberFormat('en-IN'),
  decimal = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function money(paise: number, hidden = false) {
  return hidden ? '₹ ••••' : '₹' + (paise % 100 ? decimal : whole).format(paise / 100);
}
export function stats(rows: Expense[], by: (e: Expense) => string) {
  const groups = new Map<string, { count: number; total: number }>();
  for (const e of rows) {
    const k = by(e),
      v = groups.get(k) ?? { count: 0, total: 0 };
    v.count++;
    v.total += paisa(e.amount);
    groups.set(k, v);
  }
  return groups;
}
export const countLabel = (n: number) => n + ' expense' + (n === 1 ? '' : 's');
