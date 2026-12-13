import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { v4 } from 'uuid';
import { AppContext, type Actions } from './context/AppContext';
import type { Expense } from './types';
import BottomNav from './components/BottomNav';
import ExpenseModal from './components/ExpenseModal';
import HomePage from './pages/HomePage';
import CategoriesPage from './pages/CategoriesPage';
import SettingsPage from './pages/SettingsPage';
import {
  commit,
  load,
  prepare,
  reset,
  unlock,
  latest,
  type Session,
  type Entry,
} from './utils/database';
import { Gate } from './pages/Gate';

const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const updates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('spendwise') : null;
let startup: ReturnType<typeof load> | undefined;
function lock() {
  document.documentElement.classList.add('covered');
  if (history.state?.sheet) history.replaceState({ ...history.state, sheet: false }, '');
  location.reload();
}
export default function App() {
  const [session, set] = useState<Session>();
  const [gate, show] = useState<{ entry?: Entry; error?: string }>();
  useEffect(() => {
    startup ??= load();
    startup
      .then(async (entry) => {
        startup = undefined;
        if (entry?.mode === 'off') set(await unlock(entry, ''));
        else show({ entry });
      })
      .catch((e) => show({ error: e.message || 'Storage unavailable' }));
  }, []);
  if (!session)
    return gate ? (
      <Gate
        {...gate}
        enter={(next) => {
          show(undefined);
          set(next);
        }}
        changed={() => updates?.postMessage('reset')}
      />
    ) : (
      <div className="center">Opening SpendWise...</div>
    );
  return (
    <BrowserRouter>
      <Workspace session={session} set={set} />
    </BrowserRouter>
  );
}

function Workspace({ session, set }: { session: Session; set: (s: Session) => void }) {
  const [modal, edit] = useState<Expense | null>();
  const [error, report] = useState('');
  const writing = useRef(false);
  const { entry, data } = session;
  const { prefs, mode } = entry;
  useEffect(() => {
    let timer: number | undefined;
    let hiddenAt = 0;
    function conceal() {
      if (mode === 'off' || hiddenAt) return;
      hiddenAt = Date.now();
      if (prefs.hide) document.documentElement.classList.add('covered');
      timer = window.setTimeout(lock, prefs.timeout * 1000);
    }
    async function reveal() {
      if (document.hidden) return;
      clearTimeout(timer);
      if (hiddenAt && Date.now() - hiddenAt >= prefs.timeout * 1000) return lock();
      hiddenAt = 0;
      try {
        const stored = writing.current ? entry : await latest();
        if (stored?.rev !== entry.rev) {
          if (mode !== 'off' || stored?.mode !== 'off') return lock();
          report('Records changed in another tab. Reload to view the latest records.');
        }
        if (!document.hidden) document.documentElement.classList.remove('covered');
      } catch {
        lock();
      }
    }
    function visibility() {
      if (document.hidden) conceal();
      else void reveal();
    }
    const sync = () => lock();
    updates?.addEventListener('message', sync);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pageshow', reveal);
    window.addEventListener('pagehide', conceal);
    if (document.hidden) conceal();
    return () => {
      clearTimeout(timer);
      updates?.removeEventListener('message', sync);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', reveal);
      window.removeEventListener('pagehide', conceal);
    };
  }, [entry, mode, prefs]);
  const save: Actions['save'] = async (next, p = prefs, change) => {
    if (writing.current) return false;
    writing.current = true;
    try {
      const result = await prepare(session, next, p, change);
      await commit(entry, result.entry);
      set(result);
      report('');
      if (change) updates?.postMessage('protection');
      return true;
    } catch (e) {
      report(
        'Could not save. ' + (e instanceof Error ? e.message : 'Check device storage and try again.'),
      );
      return false;
    } finally {
      writing.current = false;
    }
  };
  const actions: Actions = {
    ...data,
    session,
    save,
    lock: () => {
      updates?.postMessage('lock');
      lock();
    },
    erase: async () => {
      await reset(entry);
      updates?.postMessage('reset');
      location.replace('/');
    },
    preferences: (patch) => save(data, { ...prefs, ...patch }),
    addExpense: (e) =>
      save({
        ...data,
        expenses: [{ ...e, id: v4(), createdAt: new Date().toISOString() }, ...data.expenses],
      }),
    updateExpense: (e) => save({ ...data, expenses: data.expenses.map((x) => (x.id === e.id ? e : x)) }),
    deleteExpense: (id) => save({ ...data, expenses: data.expenses.filter((x) => x.id !== id) }),
    addCategory: (c) =>
      save({ ...data, categories: [...data.categories, { ...c, id: v4(), isDefault: false }] }),
    updateCategory: (c) =>
      save({ ...data, categories: data.categories.map((x) => (x.id === c.id ? c : x)) }),
    deleteCategory: (id) => save({ ...data, categories: data.categories.filter((x) => x.id !== id) }),
  };
  return (
    <AppContext.Provider value={actions}>
      <div className="app-shell">
        <main className="main-content">
          <Routes>
            <Route path="/" element={<HomePage onEdit={edit} />} />
            <Route
              path="/analytics"
              element={
                <Suspense fallback={<p>Loading charts...</p>}>
                  <AnalyticsPage />
                </Suspense>
              }
            />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/settings/*" element={<SettingsPage />} />
          </Routes>
        </main>
        <BottomNav onAddClick={() => edit(null)} />
        {modal !== undefined && <ExpenseModal onClose={() => edit(undefined)} editExpense={modal} />}
        {error && (
          <button className="toast error" role="alert" onClick={() => report('')}>
            {error} · Dismiss
          </button>
        )}
      </div>
    </AppContext.Provider>
  );
}
