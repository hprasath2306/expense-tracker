import { useMemo } from 'react';
import { addDays, addMonths, differenceInCalendarDays, parseISO } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PeriodBar } from '../components/Periods';
import { DynamicIcon } from '../utils/icons';
import Amounts from '../components/Amounts';
import {
  dayLabel,
  inside,
  iso,
  money,
  period,
  shift,
  stats,
  sum,
  title,
  type Period,
} from '../utils/period';
import type { Expense } from '../types';

function insights(expenses: Expense[], p: Period, today: string) {
  const rows = expenses.filter((e) => inside(p, e.date));
  const first = p.kind === 'all' ? rows.reduce((a, e) => (a < e.date ? a : e.date), today) : p.from;
  const last = p.to > today ? today : p.to;
  const days = Math.max(0, differenceInCalendarDays(parseISO(last), parseISO(first)) + 1);
  const actual = rows.filter((e) => e.date <= last);
  const total = sum(actual);
  const daily = stats(actual, (e) => e.date);
  const cats = stats(actual, (e) => e.categoryId);
  let comparison = '';
  let delta = 0;
  if (p.kind !== 'all' && days && p.from > '0001-01-01') {
    const prior = shift(p, -1);
    const end = iso(addDays(parseISO(prior.from), days - 1));
    const through = last === p.to || end > prior.to ? prior.to : end;
    const previous = expenses.filter((e) => e.date >= prior.from && e.date <= through);
    if (previous.length) {
      comparison =
        dayLabel(prior.from, 'd MMM yy') +
        (through === prior.from ? '' : ' – ' + dayLabel(through, 'd MMM yy'));
      delta = total - sum(previous);
    }
  }
  const peak = [...daily].reduce<[string, { total: number }] | undefined>(
    (best, it) => (!best || it[1].total > best[1].total ? it : best),
    undefined,
  );
  const buckets: { span: Period; amount: number; label: string }[] = [];
  const months = p.kind === 'year' || (days > 35 && days <= 366);
  const years = days > 366;
  const grouped = months || years ? stats(actual, (e) => e.date.slice(0, years ? 4 : 7)) : daily;
  if (years) {
    for (const key of [...grouped.keys()].sort())
      buckets.push({
        label: key,
        amount: grouped.get(key)!.total,
        span: {
          kind: 'range',
          from: key + '-01-01' < first ? first : key + '-01-01',
          to: key + '-12-31' > last ? last : key + '-12-31',
        },
      });
  } else {
    let d = parseISO(first);
    while (iso(d) <= last && buckets.length < 36) {
      const date = iso(d);
      const end = months ? period('month', date).to : date;
      buckets.push({
        label: dayLabel(date, months ? 'MMM' : p.kind === 'week' ? 'EEE' : 'd'),
        amount: grouped.get(months ? date.slice(0, 7) : date)?.total ?? 0,
        span: months ? { kind: 'range', from: date, to: end > last ? last : end } : period('day', date),
      });
      d = months ? addMonths(new Date(d.getFullYear(), d.getMonth(), 1), 1) : addDays(d, 1);
    }
  }
  return {
    total,
    count: actual.length,
    upcoming: rows.length - actual.length,
    days,
    cats,
    peak,
    buckets,
    delta,
    comparison,
    months,
    years,
  };
}
export default function AnalyticsPage() {
  const {
    today,
    expenses,
    categories,
    hidden,
    drill,
    analyticsPeriod: p,
    setAnalyticsPeriod: change,
  } = useApp();
  const { total, count, upcoming, days, cats, peak, buckets, delta, comparison, months, years } =
    useMemo(() => insights(expenses, p, today), [expenses, p, today]);
  const max = Math.max(1, ...buckets.map((b) => b.amount));
  const sorted = categories
    .filter((c) => cats.has(c.id))
    .sort((a, b) => cats.get(b.id)!.total - cats.get(a.id)!.total);
  return (
    <div className="page studio">
      <header className="mast">
        <h1>Analytics</h1>
        <Amounts />
      </header>
      <div className="segments">
        {(['week', 'month', 'year', 'all'] as const).map((k) => (
          <button key={k} aria-pressed={p.kind === k} onClick={() => change(period(k, today))}>
            {k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>
      <PeriodBar value={p} change={change} />
      <section className="numbers">
        <p>{inside(p, today) ? 'Spent through today' : 'Total spent'}</p>
        <strong>{money(total, hidden)}</strong>
        {comparison && !hidden && (
          <p>
            {delta === 0
              ? 'Same spending as'
              : money(Math.abs(delta)) + (delta < 0 ? ' less than' : ' more than')}{' '}
            {comparison}
          </p>
        )}
        <div className="facts">
          <span>
            Daily average<b>{money(days ? Math.round(total / days) : 0, hidden)}</b>
          </span>
          <span>
            Expenses<b>{count}</b>
          </span>
        </div>
      </section>
      {upcoming > 0 && <p className="hint">Future expenses are excluded from these figures.</p>}
      {!count ? (
        <div className="blank">
          <h2>No expenses in this period</h2>
          <button className="text-action" onClick={() => change(period('all', today))}>
            View all dates
          </button>
        </div>
      ) : (
        <>
          {!hidden && (
            <section className="trend">
              <h2>Spending by {years ? 'year' : months ? 'month' : 'day'}</h2>
              {buckets.length > 7 && (
                <p className="hint">Swipe for more dates. Tap a bar to see expenses.</p>
              )}
              <div
                className="plot"
                key={p.from + p.kind}
                ref={(el) => {
                  if (el && el.dataset.positioned !== 'yes') {
                    el.dataset.positioned = 'yes';
                    const last = el.querySelectorAll<HTMLButtonElement>('button:enabled');
                    const item = last[last.length - 1];
                    if (item) el.scrollLeft = item.offsetLeft + item.offsetWidth - el.clientWidth;
                  }
                }}
              >
                {buckets.map((b) => (
                  <button
                    key={b.span.from}
                    disabled={!b.amount}
                    aria-label={title(b.span) + ', ' + money(b.amount)}
                    onClick={() => drill(b.span)}
                  >
                    <span>
                      <i
                        style={{ height: (b.amount ? Math.max(3, (b.amount / max) * 100) : 0) + '%' }}
                        className={b.amount === max ? 'highest' : ''}
                      />
                    </span>
                    {b.label}
                  </button>
                ))}
              </div>
              {peak && (
                <button className="peak" onClick={() => drill(period('day', peak[0]))}>
                  Highest day · {dayLabel(peak[0], 'd MMM yy')} <b>{money(peak[1].total)}</b>
                  <ChevronRight size={16} />
                </button>
              )}
            </section>
          )}
          <section className="breakdown">
            <h2>Where your money went</h2>
            {sorted.map((c) => {
              const item = cats.get(c.id)!;
              const percent = (item.total / total) * 100;
              return (
                <button
                  key={c.id}
                  className="record"
                  style={{ '--tone': c.color } as React.CSSProperties}
                  onClick={() =>
                    drill(
                      {
                        ...p,
                        to: p.to > today ? today : p.to,
                        kind: p.kind === 'all' ? 'all' : 'range',
                      },
                      c.id,
                    )
                  }
                >
                  <span className="swatch">
                    <DynamicIcon name={c.icon} size={20} />
                  </span>
                  <span className="record-name">
                    <b>{c.name}</b>
                    {!hidden && (
                      <span className="rail">
                        <i style={{ width: percent + '%' }} />
                      </span>
                    )}
                  </span>
                  <b>
                    {money(item.total, hidden)}
                    {!hidden && <small>{percent.toFixed(1)}%</small>}
                  </b>
                  <ChevronRight size={16} />
                </button>
              );
            })}
            <p className="hint">Daily average includes days without expenses.</p>
          </section>
        </>
      )}
    </div>
  );
}
