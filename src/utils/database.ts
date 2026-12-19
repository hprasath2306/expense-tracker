import Dexie, { type Table } from 'dexie';
import { DEFAULT_CATEGORIES, STORAGE_KEYS } from './constants';
import { check, validate, type Ledger } from './storage';
import { derive, open, random, seal, type Box } from './crypto';
import { disconnectDrive } from './drive';

export type Mode = 'off' | 'pin' | 'encrypted';
export interface Prefs {
  timeout: number;
  reminder: number;
  since: number;
  last: number;
  snooze: number;
  passwordSnooze?: number;
  hide: boolean;
  theme?: 'system' | 'light' | 'dark';
  size?: 'normal' | 'large' | 'extra';
  mask?: boolean;
  maskOnOpen?: boolean;
}
export interface Entry {
  rev: string;
  mode: Mode;
  prefs: Prefs;
  plain?: Ledger;
  box?: Box;
}
export interface Session {
  entry: Entry;
  data: Ledger;
  key?: CryptoKey;
}
const db = new Dexie('SpendWise') as Dexie & { vault: Table<Entry, string> };
db.version(1).stores({ vault: '' });
const current = () => db.vault.get('current');
const names = Object.values(STORAGE_KEYS);
function legacy() {
  return names.map((k) => localStorage.getItem(k));
}
function cleanup(values: (string | null)[]) {
  names.forEach((k, i) => {
    if (values[i] !== null && localStorage.getItem(k) === values[i]) localStorage.removeItem(k);
  });
}
export function fresh(
  data: Ledger = { expenses: [], categories: DEFAULT_CATEGORIES, budgets: [] },
): Entry {
  return {
    rev: random(),
    mode: 'off',
    plain: validate(data),
    prefs: { timeout: 60, hide: true, reminder: 30, since: Date.now(), last: 0, snooze: 0 },
  };
}
// Do crypto outside IndexedDB transactions. Compare revisions inside the write transaction.
export async function commit(old: Entry | undefined, next?: Entry) {
  await db.transaction('rw', db.vault, async () => {
    const actual = await current();
    check(
      actual?.rev === old?.rev && !!actual === !!old,
      'Records changed in another tab. Reload before continuing.',
    );
    if (next) await db.vault.put(next, 'current');
    else await db.vault.delete('current');
  });
}
export async function load() {
  const stored = await current();
  const raw = legacy();
  if (stored !== undefined) {
    check(stored?.rev && stored.prefs && ['off', 'pin', 'encrypted'].includes(stored.mode));
    check(
      [0, 30, 60, 300, 900].includes(stored.prefs.timeout) && typeof stored.prefs.hide === 'boolean',
    );
    check(stored.mode !== 'encrypted' || stored.plain === undefined);
    if (stored.mode !== 'encrypted') validate(stored.plain!);
    if (stored.mode !== 'off') check(stored.box?.salt && stored.box.iv && stored.box.ciphertext);
    if (raw.some((x) => x !== null)) {
      const existing = stored.plain;
      check(
        existing &&
          raw.every(
            (x, i) =>
              x === null ||
              JSON.stringify(JSON.parse(x)) ===
                JSON.stringify([existing.expenses, existing.categories, existing.budgets][i]),
          ),
        'Different records found in older storage. Export recovery data before resetting.',
      );
      cleanup(raw);
    }
    return stored;
  }
  if (raw.every((x) => x === null)) return;
  const [expenses, categories, budgets] = raw;
  const next = fresh({
    expenses: JSON.parse(expenses ?? '[]'),
    categories: categories === null ? DEFAULT_CATEGORIES : JSON.parse(categories),
    budgets: JSON.parse(budgets ?? '[]'),
  });
  await commit(undefined, next);
  // Keep the source until the committed copy and unchanged source have both been checked.
  const copy = await current();
  check(
    JSON.stringify(copy) === JSON.stringify(next) && JSON.stringify(raw) === JSON.stringify(legacy()),
    'Migration could not be verified.',
  );
  cleanup(raw);
  return next;
}
export async function unlock(entry: Entry, secret: string): Promise<Session> {
  if (entry.mode === 'off') return { entry, data: validate(entry.plain!) };
  const box = entry.box!;
  const key = await derive(secret, box.salt);
  if (entry.mode === 'pin') {
    check((await open(box, key, 'pin')) === 'verified');
    return { entry, data: validate(entry.plain!) };
  }
  return { entry, data: validate(await open(box, key, 'ledger')), key };
}
export async function prepare(
  s: Session,
  data: Ledger,
  prefs: Prefs,
  change?: { mode: Mode; secret: string },
): Promise<Session> {
  const mode = change?.mode ?? s.entry.mode;
  const entry: Entry = { rev: random(), prefs, mode };
  if (!change && data === s.data) return { ...s, entry: { ...s.entry, rev: entry.rev, prefs } };
  validate(data);
  if (mode !== 'encrypted') entry.plain = data;
  if (mode === 'off') return { entry, data };
  const salt = change ? random() : s.entry.box!.salt;
  const key = change ? await derive(change.secret, salt) : s.key;
  if (mode === 'pin') {
    entry.box = change ? await seal('verified', key!, salt, 'pin') : s.entry.box;
    return { entry, data };
  }
  entry.box = await seal(data, key!, salt, 'ledger');
  return { entry, key, data };
}
export async function rawCopy() {
  return { vault: await current(), legacy: legacy() };
}
export async function reset(old?: Entry) {
  await disconnectDrive(true);
  const raw = legacy();
  await commit(old);
  cleanup(raw);
  localStorage.removeItem('expense-tracker-theme');
}
export async function recover(copy: Awaited<ReturnType<typeof rawCopy>>, next?: Entry) {
  check(JSON.stringify(copy) === JSON.stringify(await rawCopy()), 'Data changed. Reload first.');
  await disconnectDrive(true);
  await commit(copy.vault, next);
  cleanup(copy.legacy);
  localStorage.removeItem('expense-tracker-theme');
}
export const latest = current;
