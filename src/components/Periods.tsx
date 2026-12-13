import { useState } from 'react';
import { addMonths, eachDayOfInterval, endOfMonth, parseISO, startOfMonth } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { dayLabel, iso, period, shift, title, type Period } from '../utils/period';
import { useDiscard } from '../hooks/useDiscard';
type Props = { value: Period; change: (p: Period) => void };
export function PeriodBar({ value, change }: Props) {
  const [open, set] = useState(false);
  return (
    <>
      <div className="period-bar">
        {value.kind !== 'all' && (
          <button
            aria-label={'Previous ' + value.kind}
            disabled={value.from <= '0001-01-01'}
            onClick={() => change(shift(value, -1))}
          >
            <ChevronLeft />
          </button>
        )}
        <button className="calendar-title" onClick={() => set(true)}>
          <CalendarDays size={18} />
          {title(value)}
        </button>
        {value.kind !== 'all' && (
          <button
            aria-label={'Next ' + value.kind}
            disabled={value.to >= '9999-12-31'}
            onClick={() => change(shift(value, 1))}
          >
            <ChevronRight />
          </button>
        )}
      </div>
      {open && <Calendar value={value} change={change} close={() => set(false)} />}
    </>
  );
}
export function Calendar({ value, change, close }: Props & { close: () => void }) {
  const { today, expenses } = useApp();
  const [month, setMonth] = useState((value.from || today).slice(0, 7));
  const [range, setRange] = useState(value.kind === 'range');
  const [from, start] = useState(value.from || today),
    [to, end] = useState(value.kind === 'all' ? today : value.to);
  const { onClose, done } = useDiscard(close, []);
  const days = new Set(expenses.map((e) => e.date));
  const first = startOfMonth(parseISO(month + '-01'));
  function select(p: Period) {
    change(p);
    done();
  }
  const shortcuts: [string, Period][] = [
    ['Today', period('day', today)],
    ['Yesterday', shift(period('day', today), -1)],
    ['This week', period('week', today)],
    ['Last week', shift(period('week', today), -1)],
    ['This month', period('month', today)],
    ['Last month', shift(period('month', today), -1)],
    ['This year', period('year', today)],
    ['All expenses', period('all', today)],
  ];
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal studio"
        role="dialog"
        aria-label="Choose dates"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Choose dates</h2>
          <button aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="quick-grid">
          {shortcuts.map(([label, p]) => (
            <button key={label} onClick={() => select(p)}>
              {label}
            </button>
          ))}
        </div>
        <div className="segments">
          {['Pick a day', 'Date range'].map((label, i) => (
            <button key={label} aria-pressed={range === !!i} onClick={() => setRange(!!i)}>
              {label}
            </button>
          ))}
        </div>
        {range ? (
          <div className="panel stack">
            <label>
              From
              <input type="date" value={from} onChange={(e) => start(e.target.value)} />
            </label>
            <label>
              To
              <input type="date" value={to} onChange={(e) => end(e.target.value)} />
            </label>
            {to < from && <p role="alert">Choose an end date on or after the start date.</p>}
            <button
              className="btn-primary"
              disabled={!from || !to || to < from || to.length !== 10 || from.length !== 10}
              onClick={() => select({ kind: 'range', from, to })}
            >
              View expenses
            </button>
          </div>
        ) : (
          <>
            <div className="period-bar">
              <button
                aria-label="Earlier month"
                disabled={month === '0001-01'}
                onClick={() => setMonth(iso(addMonths(first, -1)).slice(0, 7))}
              >
                <ChevronLeft />
              </button>
              <input
                type="month"
                aria-label="Jump to month"
                value={month}
                min="0001-01"
                max="9999-12"
                onChange={(e) => {
                  if (e.target.validity.valid && /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value))
                    setMonth(e.target.value);
                }}
              />
              <button
                aria-label="Later month"
                disabled={month === '9999-12'}
                onClick={() => setMonth(iso(addMonths(first, 1)).slice(0, 7))}
              >
                <ChevronRight />
              </button>
            </div>
            <div className="dates">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => (
                <small key={i}>{x}</small>
              ))}
              {eachDayOfInterval({ start: first, end: endOfMonth(first) }).map((d, i) => {
                const date = iso(d);
                return (
                  <button
                    key={date}
                    style={i === 0 ? { gridColumnStart: ((d.getDay() + 6) % 7) + 1 } : undefined}
                    className={days.has(date) ? 'has-record' : ''}
                    aria-pressed={date === value.from && value.kind === 'day'}
                    aria-label={dayLabel(date)}
                    onClick={() => select(period('day', date))}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <p className="hint">A dot marks a day with expenses.</p>
            <button className="btn-primary" onClick={() => select(period('month', iso(first)))}>
              View all of {dayLabel(iso(first), 'MMMM yyyy')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
