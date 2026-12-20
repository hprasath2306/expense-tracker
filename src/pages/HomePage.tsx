import { useState, useMemo, useDeferredValue, useEffect } from 'react';
import { android, driveStatus, driveIsHealthy } from '../utils/drive';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
  SlidersHorizontal,
  ReceiptText,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  countLabel,
  dayLabel,
  inside,
  money,
  paisa,
  period,
  shift,
  stats,
  sum,
  title,
} from '../utils/period';
import { Calendar, PeriodBar } from '../components/Periods';
import Amounts from '../components/Amounts';
import { DynamicIcon } from '../utils/icons';

function Reminder() {
  const {
    session: {
      entry: { prefs },
    },
    preferences,
    expenses,
  } = useApp();
  const [now, setNow] = useState(() => Date.now());
  const day = 86400000;
  const [cloud, setCloud] = useState<Awaited<ReturnType<typeof driveStatus>>>();
  useEffect(() => {
    if (!android) return;
    let active = true;
    const check = () => {
      if (!document.hidden)
        void driveStatus()
          .then((status) => {
            if (active) {
              setNow(Date.now());
              setCloud(status);
            }
          })
          .catch(() => {});
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  if (cloud?.enabled) {
    if (cloud.needsConsent)
      return (
        <aside className="remind panel">
          <h3>Drive backups paused</h3>
          <p>New backups will be readable without a password. Choose whether to continue.</p>
          <Link to="/settings/backup">Review Google Drive backup</Link>
        </aside>
      );
    if (!expenses.length && !cloud.revision) return null;
    if (driveIsHealthy(cloud, now)) return null;
    return (
      <aside className="remind panel">
        <h3>Google Drive backup</h3>
        <p>{cloud.error || 'Your latest changes are waiting for a verified upload.'}</p>
        <Link to="/settings/backup">Check backup</Link>
      </aside>
    );
  }
  if (
    !expenses.length ||
    !prefs.reminder ||
    now <= prefs.snooze ||
    now < (prefs.last ? prefs.last + prefs.reminder * day : prefs.since + 7 * day)
  )
    return null;
  return (
    <aside className="remind panel">
      <h3>Keep your records safe</h3>
      <p>
        {prefs.last
          ? 'Your last backup download started ' +
            Math.floor((now - prefs.last) / day) +
            ' days ago.'
          : 'Save a backup in case you lose this device.'}
      </p>
      <Link to="/settings/backup">Save a backup</Link>
      <button className="link" onClick={() => preferences({ snooze: now + 7 * day })}>
        Remind later
      </button>
      <button
        aria-label="Dismiss"
        className="link"
        onClick={() => preferences({ snooze: now + prefs.reminder * day })}
      >
        ×
      </button>
    </aside>
  );
}
const empty = { q: '', ids: [] as string[], min: '', max: '', sort: 'new' };
export default function HomePage({ detail = false }: { detail?: boolean }) {
  const { expenses, categories, hidden, today, span, selectPeriod, focus, inspect, create } =
    useApp();
  const navigate = useNavigate();
  const [calendar, pick] = useState(false),
    [search, show] = useState(false),
    [more, expand] = useState(false);
  const [filters, set] = useState(empty);
  const [limit, page] = useState(40);
  const { q, ids, min, max, sort } = filters;
  const query = useDeferredValue(q.trim().toLowerCase());
  const p = detail && focus ? focus.p : span;
  const category = detail ? focus?.cat : undefined;
  const yesterday = shift(period('day', today), -1).from;
  const current = period('month', today);
  const cats = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const daily = useMemo(() => stats(expenses, (e) => e.date), [expenses]);
  const rows = useMemo(
    () =>
      expenses
        .filter(
          (e) =>
            inside(p, e.date) &&
            (!category || e.categoryId === category) &&
            (!ids.length || ids.includes(e.categoryId)) &&
            (!min || e.amount >= Number(min)) &&
            (!max || e.amount <= Number(max)) &&
            (!query ||
              (e.description + ' ' + cats.get(e.categoryId)?.name).toLowerCase().includes(query)),
        )
        .sort((a, b) => {
          if (sort === 'high' || sort === 'low')
            return (a.amount - b.amount) * (sort === 'low' ? 1 : -1);
          return (a.date === b.date ? 0 : a.date > b.date ? 1 : -1) * (sort === 'old' ? 1 : -1);
        }),
    [expenses, p, category, ids, min, max, query, cats, sort],
  );
  const groups = useMemo(() => stats(rows, (e) => e.date), [rows]);
  const byDate = sort === 'old' || sort === 'new';
  const isDay = p.kind === 'day';
  function update(patch: Partial<typeof empty>) {
    set({ ...filters, ...patch });
    page(40);
  }
  const choose = (next: typeof p) => {
    selectPeriod(next);
    page(40);
  };
  const when = (d: string) =>
    d === today ? 'Today' : d === yesterday ? 'Yesterday' : dayLabel(d, 'EEE, d MMM yyyy');
  const month = p.kind === 'month' && p.from === current.from;
  const total = useMemo(() => sum(rows), [rows]);
  const includesFuture = rows.some((e) => e.date > today);

  return (
    <div className="page studio">
      <header className="mast">
        {detail ? (
          <>
            <button
              className="tap"
              aria-label="Back"
              onClick={() => (focus ? navigate(-1) : navigate('/', { replace: true }))}
            >
              <ChevronLeft />
            </button>
            <h1>{cats.get(category ?? '')?.name ?? 'Expenses'}</h1>
          </>
        ) : (
          <h1 className="brand">
            <span className="mark" aria-hidden="true" />
            SpendHush
          </h1>
        )}
        <Amounts />
        {!detail && (
          <button
            className="tap"
            aria-label={search ? 'Close search' : 'Search expenses'}
            onClick={() => {
              show(!search);
              set(empty);
              expand(false);
              page(40);
            }}
          >
            {search ? <X /> : <Search />}
          </button>
        )}
      </header>
      {search ? (
        <div className="stack find">
          <div className="search-line">
            <Search size={20} />
            <input
              type="search"
              autoFocus
              placeholder="Search expenses or categories"
              aria-label="Search records"
              value={q}
              onChange={(e) => update({ q: e.target.value })}
            />
            <button onClick={() => expand(!more)} aria-expanded={more} aria-label="Filters">
              <SlidersHorizontal />
            </button>
          </div>
          {!more && (min || max || ids.length > 0 || sort !== 'new') && (
            <button className="text-action" onClick={() => set({ ...empty, q })}>
              Clear filters
            </button>
          )}
          {more && (
            <div className="panel stack">
              <div className="split">
                <label>
                  Minimum ₹
                  <input
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={min}
                    onChange={(e) => update({ min: e.target.value })}
                  />
                </label>
                <label>
                  Maximum ₹
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={max}
                    onChange={(e) => update({ max: e.target.value })}
                  />
                </label>
              </div>
              {min && max && +min > +max && (
                <p role="alert">Maximum must be at least the minimum.</p>
              )}
              <div className="chips">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    aria-pressed={ids.includes(c.id)}
                    onClick={() =>
                      update({
                        ids: ids.includes(c.id) ? ids.filter((id) => id !== c.id) : [...ids, c.id],
                      })
                    }
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <label>
                Sort expenses
                <select value={sort} onChange={(e) => update({ sort: e.target.value })}>
                  <option value="new">Newest first</option>
                  <option value="old">Oldest first</option>
                  <option value="high">Highest amount</option>
                  <option value="low">Lowest amount</option>
                </select>
              </label>
              <button className="text-action" onClick={() => set({ ...empty, q })}>
                Clear filters
              </button>
            </div>
          )}
        </div>
      ) : (
        !detail && (
          <section className="summary-card">
            <div className="engraving" />
            <p>
              {month
                ? includesFuture
                  ? 'This month including future entries'
                  : 'Spent this month'
                : isDay
                  ? 'Spent on ' + dayLabel(p.from, 'd MMM yyyy')
                  : title(p)}
            </p>
            <strong>{money(total, hidden)}</strong>
            <div className="summary-days">
              {[today, yesterday].map((d) => (
                <button key={d} onClick={() => choose(period('day', d))}>
                  <span>{when(d)}</span>
                  <b>{money(daily.get(d)?.total ?? 0, hidden)}</b>
                </button>
              ))}
            </div>
          </section>
        )
      )}
      {!detail && (
        <>
          {!search && <Reminder />}
          <div className="segments">
            <button
              aria-pressed={isDay && p.from === today}
              onClick={() => choose(period('day', today))}
            >
              Today
            </button>
            <button
              aria-pressed={isDay && p.from === yesterday}
              onClick={() => choose(period('day', yesterday))}
            >
              Yesterday
            </button>
            <button aria-pressed={month} onClick={() => choose(current)}>
              Month
            </button>
            <button
              aria-pressed={!month && (!isDay || ![today, yesterday].includes(p.from))}
              onClick={() => pick(true)}
              aria-label="Choose dates"
            >
              <CalendarDays size={20} />
            </button>
          </div>
          <PeriodBar value={p} change={choose} />
          {calendar && <Calendar value={p} change={choose} close={() => pick(false)} />}
        </>
      )}
      {detail && <h2>{title(p)}</h2>}
      {(detail || search) && (
        <div className="result-total">
          <span>{countLabel(rows.length)}</span>
          <strong>{money(total, hidden)}</strong>
        </div>
      )}
      {!rows.length && (
        <div className="blank">
          <ReceiptText size={32} />
          <h2>
            {search
              ? 'No matching expenses'
              : isDay
                ? 'No expenses on ' + dayLabel(p.from)
                : 'No expenses here yet'}
          </h2>
          {search ? (
            <button
              className="text-action"
              onClick={() => {
                if (p.kind === 'all') set(empty);
                else choose(period('all', today));
              }}
            >
              {p.kind === 'all' ? 'Clear filters' : 'Search all dates'}
            </button>
          ) : (
            <button className="text-action" onClick={() => create(isDay ? p.from : today)}>
              {isDay ? 'Add expense for ' + dayLabel(p.from, 'd MMM') : 'Add an expense'}
            </button>
          )}
        </div>
      )}
      {!detail && !search && isDay && <div className="day-info">{countLabel(rows.length)}</div>}
      <div className="ledger">
        {rows.slice(0, limit).map((e, i) => {
          const c = cats.get(e.categoryId);
          return (
            <div key={e.id}>
              {byDate && rows[i - 1]?.date !== e.date && (
                <div className="group-line">
                  <h2>{when(e.date)}</h2>
                  <span>{money(groups.get(e.date)!.total, hidden)}</span>
                </div>
              )}
              <button className="record" onClick={() => inspect(e)}>
                <span className="swatch" style={{ '--tone': c?.color } as React.CSSProperties}>
                  <DynamicIcon name={c?.icon ?? 'Wallet'} size={21} />
                </span>
                <span className="record-name">
                  <b>{e.description || c?.name || 'Expense'}</b>
                  <small>
                    {e.description && byDate
                      ? c?.name
                      : !byDate
                        ? when(e.date)
                        : dayLabel(e.date, 'd MMM yyyy')}
                  </small>
                </span>
                <b>{money(paisa(e.amount), hidden)}</b>
                <ChevronRight size={15} />
              </button>
            </div>
          );
        })}
      </div>
      {rows.length > limit && (
        <button className="more" onClick={() => page(limit + 40)}>
          Show more expenses
        </button>
      )}
    </div>
  );
}
