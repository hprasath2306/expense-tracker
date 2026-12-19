import { useLayoutEffect, useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { v4 } from 'uuid';
import { AppContext, type Actions } from './context/AppContext';
import type { Expense } from './types';
import BottomNav from './components/BottomNav';
import ExpenseModal from './components/ExpenseModal';
import HomePage from './pages/HomePage';
import CategoriesPage from './pages/CategoriesPage';
import SettingsPage from './pages/SettingsPage';
import { commit, load, prepare, reset, latest, type Session, type Entry } from './utils/database';
import { Gate } from './pages/Gate';
import { android, snapshot, resumeInitial } from './utils/drive';
import { RequiredSetup, DriveOffer } from './pages/RequiredSetup';

import AnalyticsPage from './pages/AnalyticsPage';
import { iso, period, type Period } from './utils/period';
const updates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('spendwise') : null;
let startup: ReturnType<typeof load> | undefined;
function lock() {
  document.documentElement.classList.add('covered');
  if (history.state?.sheet) history.replaceState({ ...history.state, sheet: false }, '');
  location.reload();
}
export default function App() {
  const [offer, suggest] = useState(false);
  const [session, set] = useState<Session>();
  const [gate, show] = useState<{ entry?: Entry; error?: string }>();
  useEffect(() => {
    startup ??= load();
    startup
      .then(async (entry) => {
        startup = undefined;
        // Keep the original origin available for exports, locked ledgers and recovery.
        if (!entry && !android && window.location.hostname.endsWith('.vercel.app')) {
          window.location.replace('/download/');
          return;
        }
        if (entry?.mode === 'off') set({ entry, data: entry.plain! });
        else show({ entry });
      })
      .catch((e) => show({ error: e.message || 'Storage unavailable' }));
  }, []);
  const appearance = session?.entry.prefs ?? gate?.entry?.prefs;
  useLayoutEffect(() => {
    const theme = appearance?.theme ?? 'system';
    document.documentElement.dataset.theme = theme;
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    function syncBars() {
      const dark = theme === 'dark' || (theme === 'system' && system.matches);
      for (const tag of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
        tag.content = dark ? '#171820' : '#ffffff';
      }
    }
    syncBars();
    system.addEventListener('change', syncBars);
    document.documentElement.dataset.size = appearance?.size ?? 'normal';
    return () => system.removeEventListener('change', syncBars);
  }, [appearance]);
  if (!session)
    return gate ? (
      <Gate
        {...gate}
        enter={(next, first) => {
          suggest(!!first);
          show(undefined);
          set(next);
        }}
        changed={() => updates?.postMessage('reset')}
      />
    ) : (
      <div className="startup" role="status">
        <span>Opening SpendHush…</span>
      </div>
    );
  return (
    <BrowserRouter>
      <Workspace session={session} set={set} offer={offer} />
    </BrowserRouter>
  );
}

function Workspace({
  session,
  set,
  offer,
}: {
  offer: boolean;
  session: Session;
  set: (s: Session) => void;
}) {
  const [phase, show] = useState<'checking' | 'setup' | 'offer' | 'ready' | 'error'>(
    android ? 'checking' : 'ready',
  );
  const [initialRev] = useState(session.entry.rev);
  useEffect(() => {
    if (!android) return;
    let active = true;
    void resumeInitial(initialRev)
      .then((shared) => {
        if (active) show(shared ? (offer ? 'offer' : 'ready') : 'setup');
      })
      .catch(() => {
        if (active) show('error');
      });
    return () => {
      active = false;
    };
  }, [initialRev, offer]);
  const location = useLocation(),
    navigate = useNavigate();
  const [modal, edit] = useState<{ expense?: Expense; date: string }>();
  const [today, day] = useState(() => iso(new Date()));
  const [selected, selectPeriod] = useState<Period>();
  const span = selected ?? period('month', today);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<Period>();
  const [categoryPeriod, setCategoryPeriod] = useState<Period>();
  const [focus, setFocus] = useState<{ p: Period; cat?: string }>();
  const [removed, undo] = useState<{ expense: Expense; index: number }>();
  const [hidden, mask] = useState(!!(session.entry.prefs.maskOnOpen || session.entry.prefs.mask));
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => undo(undefined), 9000);
    return () => clearTimeout(t);
  }, [removed]);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    function refresh() {
      day(iso(new Date()));
    }
    const t = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const [error, report] = useState('');
  const writing = useRef(false);
  const { entry, data } = session;
  const { prefs, mode } = entry;
  useEffect(() => {
    if (phase === 'checking' || phase === 'error') return;
    void snapshot(session).catch(() =>
      report('Records saved locally. Check Google Drive backup in Settings.'),
    );
  }, [session, phase]);
  const hiddenAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    let timer: number | undefined;
    function conceal() {
      if (mode === 'off') return;
      hiddenAt.current ??= Date.now();
      clearTimeout(timer);
      if (prefs.hide) document.documentElement.classList.add('covered');
      timer = window.setTimeout(
        lock,
        Math.max(0, prefs.timeout * 1000 - (Date.now() - hiddenAt.current)),
      );
    }
    async function reveal() {
      if (document.hidden) return;
      clearTimeout(timer);
      if (hiddenAt.current !== null && Date.now() - hiddenAt.current >= prefs.timeout * 1000)
        return lock();
      hiddenAt.current = null;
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
    if (document.hidden || hiddenAt.current !== null) conceal();
    return () => {
      clearTimeout(timer);
      updates?.removeEventListener('message', sync);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', reveal);
      window.removeEventListener('pagehide', conceal);
    };
  }, [entry, mode, prefs]);
  const save: Actions['save'] = async (next, p = prefs, change) => {
    if (writing.current) {
      report('Still saving your last change. Please try again.');
      return false;
    }
    writing.current = true;
    try {
      const result = await prepare(session, next, p, change);
      await commit(entry, result.entry);
      if (next !== data) undo(undefined);
      set(result);
      report('');
      if (change) updates?.postMessage('protection');
      return true;
    } catch (e) {
      report(
        'Could not save. ' +
          (e instanceof Error ? e.message : 'Check device storage and try again.'),
      );
      return false;
    } finally {
      writing.current = false;
    }
  };
  const actions: Actions = {
    ...data,
    session,
    today,
    span,
    selectPeriod,
    hidden,
    focus,
    analyticsPeriod: analyticsPeriod ?? period('month', today),
    setAnalyticsPeriod,
    categoryPeriod: categoryPeriod ?? period('month', today),
    setCategoryPeriod,
    toggleAmounts: () => {
      mask(!hidden);
      void save(data, { ...prefs, mask: !hidden });
    },
    inspect: (expense) => edit({ expense, date: expense.date }),
    create: (date = today) => edit({ date }),
    drill: (p, cat) => {
      setFocus({ p, cat });
      navigate('/expenses');
    },
    save,
    lock: () => {
      updates?.postMessage('lock');
      lock();
    },
    erase: async () => {
      await reset(entry);
      updates?.postMessage('reset');
      window.location.replace('/');
    },
    preferences: (patch) => save(data, { ...prefs, ...patch }),
    addExpense: (e) =>
      save({
        ...data,
        expenses: [{ ...e, id: v4(), createdAt: new Date().toISOString() }, ...data.expenses],
      }),
    updateExpense: (e) =>
      save({
        ...data,
        expenses: data.expenses.map((x) => (x.id === e.id ? e : x)),
      }),
    deleteExpense: async (id) => {
      const ok = await save({
        ...data,
        expenses: data.expenses.filter((e) => e.id !== id),
      });
      const index = data.expenses.findIndex((e) => e.id === id);
      if (ok && index >= 0) undo({ expense: data.expenses[index], index });
      return ok;
    },
    addCategory: (c) =>
      save({
        ...data,
        categories: [...data.categories, { ...c, id: v4(), isDefault: false }],
      }),
    updateCategory: (c) =>
      save({
        ...data,
        categories: data.categories.map((x) => (x.id === c.id ? c : x)),
      }),
    deleteCategory: (id) =>
      save({ ...data, categories: data.categories.filter((x) => x.id !== id) }),
  };
  return (
    <AppContext.Provider value={actions}>
      {phase === 'checking' ? (
        <div className="startup" role="status">
          Opening SpendHush...
        </div>
      ) : phase === 'error' || phase === 'setup' ? (
        <RequiredSetup
          failed={phase === 'error'}
          complete={(connected) => show(connected ? 'ready' : 'offer')}
        />
      ) : phase === 'offer' ? (
        <DriveOffer done={() => show('ready')} />
      ) : (
        <div className="app-shell">
          <main className="main-content">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/expenses" element={<HomePage detail />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/settings/*" element={<SettingsPage />} />
            </Routes>
          </main>
          <BottomNav
            onAddClick={() => {
              const target =
                location.pathname === '/expenses'
                  ? focus?.p
                  : location.pathname === '/'
                    ? span
                    : location.pathname === '/analytics'
                      ? actions.analyticsPeriod
                      : location.pathname === '/categories'
                        ? actions.categoryPeriod
                        : undefined;
              actions.create(target?.kind === 'day' ? target.from : today);
            }}
          />
          {modal && (
            <ExpenseModal
              onClose={() => edit(undefined)}
              editExpense={modal.expense}
              date={modal.date}
            />
          )}
          {removed && !error && (
            <div className="undo" role="status">
              Expense deleted
              <button
                onClick={() =>
                  save({
                    ...data,
                    expenses: [
                      ...data.expenses.slice(0, removed.index),
                      removed.expense,
                      ...data.expenses.slice(removed.index),
                    ],
                  })
                }
              >
                Undo
              </button>
            </div>
          )}
        </div>
      )}
      {error && (
        <button className="toast error" role="alert" onClick={() => report('')}>
          {error} · Dismiss
        </button>
      )}
    </AppContext.Provider>
  );
}
