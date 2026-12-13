import { useRef, useState } from 'react';
import { X, Copy, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useDiscard } from '../hooks/useDiscard';
import { DynamicIcon } from '../utils/icons';
import { dayLabel, money, paisa, period, shift, stats } from '../utils/period';
import type { Expense } from '../types';

export default function ExpenseModal({
  editExpense: e,
  date: initial,
  onClose: close,
}: {
  editExpense?: Expense;
  date: string;
  onClose: () => void;
}) {
  const { categories, expenses, today, hidden, addExpense, updateExpense, deleteExpense } = useApp();
  const [action, view] = useState(e ? 'details' : 'add');
  const [usage] = useState(() => stats(expenses, (x) => x.categoryId));
  const visible = categories
    .filter((c) => !c.hidden || c.id === e?.categoryId)
    .sort((a, b) => (usage.get(b.id)?.count ?? 0) - (usage.get(a.id)?.count ?? 0));
  const [amount, setAmount] = useState(e ? String(e.amount) : '');
  const [description, describe] = useState(e?.description ?? '');
  const [categoryId, choose] = useState(e?.categoryId ?? visible[0]?.id ?? '');
  const [date, when] = useState(initial);
  const [all, expand] = useState(false);
  const [busy, wait] = useState(false);
  const [message, notify] = useState('');
  const amountInput = useRef<HTMLInputElement>(null);
  const category = categories.find((c) => c.id === categoryId);
  const { onClose, done, reset } = useDiscard(close, [amount, description, categoryId, date]);
  const yesterday = shift(period('day', today), -1).from;
  async function save(another: boolean) {
    if (busy || !categoryId || !date || +amount <= 0) return;
    wait(true);
    try {
      const fields = { amount: Number(amount), description: description.trim(), categoryId, date };
      const ok =
        e && action === 'edit' ? await updateExpense({ ...e, ...fields }) : await addExpense(fields);
      if (!ok) return;
      if (!another) {
        done();
        return;
      }
      reset(['', '', categoryId, date]);
      setAmount('');
      describe('');
      notify('Expense saved. Ready for another.');
      view('add');
      amountInput.current?.focus();
    } finally {
      wait(false);
    }
  }
  return (
    <div className="modal-overlay" onClick={() => !busy && onClose()}>
      <div
        className="modal studio"
        role="dialog"
        aria-label="Expense"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="modal-header">
          <h2>
            {
              {
                details: 'Expense details',
                edit: 'Edit expense',
                add: 'Add expense',
                repeat: 'Repeat expense',
              }[action]
            }
          </h2>
          <button aria-label="Close" disabled={busy} onClick={onClose}>
            <X />
          </button>
        </div>
        {action === 'details' && e ? (
          <div className="details stack">
            <strong>{money(paisa(e.amount), hidden)}</strong>
            <h2>{e.description || category?.name}</h2>
            <p>
              {category?.name} · {dayLabel(date)}
            </p>
            <button className="btn-primary" onClick={() => view('edit')}>
              Edit expense
            </button>
            <button
              className="more"
              onClick={() => {
                view('repeat');
                when(today);
              }}
            >
              <Copy size={18} /> Repeat expense
            </button>
            <button
              className="text-action remove"
              disabled={busy}
              onClick={async () => {
                wait(true);
                if (await deleteExpense(e.id)) done();
                else wait(false);
              }}
            >
              <Trash2 size={18} /> Delete expense
            </button>
          </div>
        ) : (
          <form
            className="entry panel stack"
            onSubmit={(ev) => {
              ev.preventDefault();
              void save((ev.nativeEvent as SubmitEvent).submitter?.id === 'another');
            }}
          >
            <label className="entry-amount">
              ₹
              <input
                aria-label="Amount"
                type="number"
                ref={amountInput}
                inputMode="decimal"
                placeholder="0.00"
                min=".01"
                step=".01"
                required
                value={amount}
                autoFocus
                onChange={(ev) => {
                  setAmount(ev.target.value);
                  notify('');
                }}
              />
            </label>
            {message && <p role="status">{message}</p>}
            <label>
              Description (optional)
              <input
                type="text"
                placeholder="What did you spend on?"
                value={description}
                onChange={(ev) => describe(ev.target.value)}
              />
            </label>
            <div>
              <div className="row-title">
                <b>{all || !usage.size ? 'Category' : 'Frequently used'}</b>
                {visible.length > 4 && (
                  <button type="button" className="text-action" onClick={() => expand(!all)}>
                    {all ? 'Show fewer' : 'All categories'}
                  </button>
                )}
              </div>
              <div className="chips">
                {visible
                  .filter((c, i) => all || i < 4 || c.id === categoryId)
                  .map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      aria-pressed={categoryId === c.id}
                      onClick={() => choose(c.id)}
                    >
                      <DynamicIcon name={c.icon} size={17} />
                      {c.name}
                    </button>
                  ))}
              </div>
              {!visible.length && <p>Show or add a category on the Categories page first.</p>}
            </div>
            <div>
              <div className="row-title">
                <b>Expense date</b>
              </div>
              <div className="date-picks">
                <button type="button" aria-pressed={date === today} onClick={() => when(today)}>
                  Today
                </button>
                <button type="button" aria-pressed={date === yesterday} onClick={() => when(yesterday)}>
                  Yesterday
                </button>
                <input
                  type="date"
                  aria-label="Expense date"
                  required
                  max="9999-12-31"
                  value={date}
                  onChange={(ev) => when(ev.target.value)}
                />
              </div>
            </div>
            <button className="btn-primary" disabled={busy || !categoryId}>
              {busy ? 'Saving…' : 'Save expense'}
            </button>
            {action !== 'edit' && (
              <button id="another" className="text-action" disabled={busy || !categoryId}>
                Save and add another
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
