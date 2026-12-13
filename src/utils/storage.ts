import { isValid, parseISO } from 'date-fns';
import { android, drive } from './android';
import type { Expense, Category, MonthlyBudget } from '../types';

export interface Ledger {
  expenses: Expense[];
  categories: Category[];
  budgets: MonthlyBudget[];
}
export type Backup = Ledger & {
  app: 'spendwise';
  version: 1;
  exportedAt: string;
};
export function check(ok: unknown, message = 'Invalid or damaged SpendWise data.'): asserts ok {
  if (!ok) throw new Error(message);
}
function validId(x: unknown) {
  return typeof x === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x);
}
function amount(n: number) {
  return (
    Number.isFinite(n) &&
    n > 0 &&
    Number.isSafeInteger(Math.round(n * 100)) &&
    Math.abs(n * 100 - Math.round(n * 100)) < 0.0001
  );
}
function date(x: string) {
  if (typeof x !== 'string') return false;
  // Fast path for calendar dates and UTC timestamps written by SpendWise.
  if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}\.\d{3}Z)?$/.test(x)) {
    const stamp = Date.parse(x);
    if (Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, x.length) === x) return true;
  }
  return /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(x) && isValid(parseISO(x));
}
export function validate(l: Ledger): Ledger {
  check(l && Array.isArray(l.expenses) && Array.isArray(l.categories) && Array.isArray(l.budgets));
  const cats = new Set<string>(),
    ids = new Set<string>(),
    months = new Set<string>();
  for (const c of l.categories) {
    check(
      c &&
        validId(c.id) &&
        !cats.has(c.id) &&
        typeof c.name === 'string' &&
        c.name.trim() &&
        validId(c.icon) &&
        /^#[\da-f]{6}$/i.test(c.color) &&
        typeof c.isDefault === 'boolean',
      'Invalid or duplicate category.',
    );
    cats.add(c.id);
  }
  for (const e of l.expenses) {
    check(
      e &&
        validId(e.id) &&
        !ids.has(e.id) &&
        amount(e.amount) &&
        typeof e.description === 'string' &&
        date(e.date) &&
        e.date.length === 10 &&
        date(e.createdAt) &&
        cats.has(e.categoryId),
      'Invalid expense, duplicate ID or missing category.',
    );
    ids.add(e.id);
  }
  for (const b of l.budgets) {
    check(
      b &&
        typeof b.month === 'string' &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(b.month) &&
        !months.has(b.month) &&
        amount(b.amount),
      'Invalid or duplicate budget.',
    );
    months.add(b.month);
  }
  return { expenses: l.expenses, categories: l.categories, budgets: l.budgets };
}
export function merge(a: Ledger, b: Ledger) {
  let conflicts = 0;
  function join<T>(local: T[], incoming: T[], key: (t: T) => string) {
    const map = new Map(local.map((x) => [key(x), x]));
    return [
      ...local,
      ...incoming.filter((x) => {
        const old = map.get(key(x));
        if (old && JSON.stringify(old) !== JSON.stringify(x)) conflicts++;
        return !old;
      }),
    ];
  }
  const data = {
    expenses: join(a.expenses, b.expenses, (e) => e.id),
    categories: join(a.categories, b.categories, (c) => c.id),
    budgets: join(a.budgets, b.budgets, (b) => b.month),
  };
  return { data, conflicts };
}
export function readBackup(b: Backup) {
  check(
    b?.app === 'spendwise' && b.version === 1 && date(b.exportedAt),
    'Unsupported backup version or export date.',
  );
  return {
    ...validate({ ...b, budgets: b.budgets === undefined ? [] : b.budgets }),
    exportedAt: b.exportedAt,
  };
}
export function download(value: unknown, extension: string) {
  const name = 'SpendWise-' + new Date().toISOString().slice(0, 10) + '.' + extension;
  if (android) {
    return drive.saveFile({ name, contents: JSON.stringify(value) });
  }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value)], { type: 'application/octet-stream' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function confirmSecret(value: string, confirmation: string, pin = false) {
  check(
    pin ? /^\d{6}$/.test(value) : value.trim().length >= 12,
    pin ? 'Enter six digits.' : 'Use at least 12 characters.',
  );
  check(value === confirmation, 'Entries do not match.');
}
