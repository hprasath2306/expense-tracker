import { useState, useEffect } from 'react';
import { ShieldCheck, WifiOff, KeyRound, HardDrive } from 'lucide-react';
import {
  commit,
  fresh,
  latest,
  prepare,
  rawCopy,
  recover,
  unlock,
  type Session,
  type Entry,
} from '../utils/database';
import { check, confirmSecret, download, type Ledger } from '../utils/storage';

import { DeleteCheck, Privacy, Secret, Task } from '../components/Privacy';
import { Restore } from './Backup';

export function Gate({
  entry,
  error,
  enter,
  changed,
}: {
  entry?: Entry;
  error?: string;
  enter: (s: Session) => void;
  changed: () => void;
}) {
  const [page, view] = useState('main'),
    [secret, set] = useState('');
  const [attempts, miss] = useState(0),
    [until, delay] = useState(0);
  const [copy, capture] = useState<Awaited<ReturnType<typeof rawCopy>>>();
  const pin = entry?.mode === 'pin';
  useEffect(() => {
    function back() {
      capture(undefined);
      view('main');
      set('');
    }
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  function go(to: string) {
    if (page === 'main') history.pushState({ gate: true }, '');
    view(to);
    set('');
  }
  async function start(data?: Ledger, password = '') {
    const first = fresh(data);
    const s = await unlock(first, '');
    const next = password
      ? await prepare(s, s.data, first.prefs, { mode: 'encrypted', secret: password })
      : s;
    if (copy) await recover(copy, next.entry);
    else await commit(undefined, next.entry);
    changed();
    void navigator.storage?.persist?.().catch(() => false);
    history.replaceState({}, '', '/');
    enter(next);
  }
  return (
    <main className="gate panel stack">
      {page !== 'main' && (
        <button className="link" onClick={() => history.back()}>
          Back
        </button>
      )}
      <div className="emblem">{entry ? <KeyRound /> : <ShieldCheck />}</div>
      {page === 'secure' ? (
        <Setup start={start} />
      ) : page === 'privacy' ? (
        <Privacy />
      ) : page === 'restore' ? (
        <>
          <h1>Restore backup</h1>
          <Restore recovery={!!copy} restore={start} />
        </>
      ) : page === 'reset' ? (
        <>
          <h1>Reset SpendWise</h1>
          <p>
            There is no account recovery. You can replace this device’s records from a backup or erase
            them and start again.
          </p>
          <button className="btn-secondary" onClick={() => go('restore')}>
            Restore from backup
          </button>
          <DeleteCheck
            run={async () => {
              check(copy);
              await recover(copy);
              changed();
              location.replace('/');
            }}
          />
        </>
      ) : error ? (
        <>
          <h1>Couldn’t load your data</h1>
          <p>We stopped loading to protect your saved records. Close other tabs and try again.</p>
          <button className="btn-primary" onClick={() => location.reload()}>
            Try again
          </button>
          <p>
            Recovery files may contain readable personal data. Keep them private. They are for manual
            recovery only.
          </p>
          <Task
            label="Export recovery data"
            run={async () => download(await rawCopy(), 'recovery.json')}
          />
          <Task
            label="Restore or reset"
            run={async () => {
              capture(await rawCopy());
              go('reset');
            }}
          />
        </>
      ) : entry ? (
        <>
          <h1>SpendWise is locked</h1>
          <Task
            label="Unlock"
            run={async () => {
              check(
                Date.now() >= until,
                'Please wait ' + Math.ceil((until - Date.now()) / 1000) + ' seconds.',
              );
              try {
                const s = await unlock(entry, secret);
                if ((await latest())?.rev !== entry.rev) return location.reload();
                enter(s);
              } catch (e) {
                set('');
                miss(attempts + 1);
                if (attempts >= 2) delay(Date.now() + Math.min(60000, 2000 * 2 ** (attempts - 2)));
                throw e;
              }
            }}
          >
            <Secret
              label={pin ? 'Six-digit PIN' : 'Local password'}
              pin={pin}
              value={secret}
              set={set}
            />
          </Task>
          <button
            className="link"
            onClick={async () => {
              const snapshot = await rawCopy();
              if (snapshot.vault?.rev !== entry.rev) return location.reload();
              capture(snapshot);
              go('reset');
            }}
          >
            Forgot {pin ? 'PIN' : 'password'}?
          </button>
        </>
      ) : (
        <>
          <h1>SpendWise</h1>
          <h2>
            Your money. Your data.
            <br />
            Your device.
          </h2>
          <p>
            <HardDrive /> Your records stay in this browser. No account or automatic cloud sync.
          </p>
          <p>
            <WifiOff /> Track expenses offline after the first download.
          </p>
          <p>
            <ShieldCheck /> Choose password encryption now or later in Settings. Keep a backup in case
            you lose this phone.
          </p>
          <button className="btn-primary" onClick={() => go('secure')}>
            Start with enhanced privacy
          </button>
          <Task label="Continue without encryption" run={() => start()} />
          <button className="btn-secondary" onClick={() => go('restore')}>
            Restore from backup
          </button>
          <button className="link" onClick={() => go('privacy')}>
            Learn about privacy
          </button>
        </>
      )}
    </main>
  );
}

function Setup({ start }: { start: (data?: Ledger, password?: string) => Promise<void> }) {
  const [password, set] = useState(''),
    [again, repeat] = useState('');
  return (
    <>
      <h1>Enhanced privacy</h1>
      <p>
        Encrypt your records before the first expense. Use a unique password of at least 12 characters.
        SpendWise cannot recover it. Keep a separate encrypted backup.
      </p>
      <Task
        label="Start encrypted"
        run={async () => {
          confirmSecret(password, again);
          await start(undefined, password);
        }}
      >
        <Secret label="New local password" value={password} set={set} />
        <Secret label="Confirm local password" value={again} set={repeat} />
      </Task>
    </>
  );
}
