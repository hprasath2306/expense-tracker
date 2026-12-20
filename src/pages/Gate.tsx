import { useState, useEffect } from 'react';
import { ChevronLeft, ShieldCheck, WifiOff, KeyRound, HardDrive } from 'lucide-react';
import {
  commit,
  fresh,
  latest,
  rawCopy,
  recover,
  unlock,
  type Session,
  type Entry,
} from '../utils/database';
import { check, download, type Ledger } from '../utils/storage';

import { DeleteCheck, Privacy, Secret, Task } from '../components/Privacy';
import { Restore } from './Backup';
import { android } from '../utils/android';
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
  async function start(data?: Ledger) {
    const first = fresh(data);
    const next = await unlock(first, '');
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
        <header className="page-header">
          <button className="icon-btn" aria-label="Back" onClick={() => history.back()}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <h1>
            {page === 'privacy'
              ? 'Privacy'
              : page === 'restore'
                ? 'Restore backup'
                : 'Reset SpendHush'}
          </h1>
        </header>
      )}
      {page === 'main' && (entry || error) && (
        <div className="emblem">{entry ? <KeyRound /> : <ShieldCheck />}</div>
      )}
      {page === 'privacy' ? (
        <Privacy />
      ) : page === 'restore' ? (
        <Restore recovery={!!copy} restore={start} />
      ) : page === 'reset' ? (
        <>
          <p>
            There is no account recovery. You can replace this device’s records from a backup or
            erase them and start again.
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
            Recovery files may contain readable personal data. Keep them private. They are for
            manual recovery only.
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
          <h1>SpendHush is locked</h1>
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
              label={pin ? 'Six-digit PIN' : 'App password'}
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
          <h1 className="welcome-brand">
            <img src="/favicon.svg" width="44" height="44" alt="" />
            SpendHush
          </h1>
          <h2>
            Your money. Your data.
            <br />
            Your device.
          </h2>
          <p>
            <HardDrive />{' '}
            {android
              ? 'Records stay on this device. Google Drive backups are optional.'
              : 'Your records stay in this browser. No account or automatic cloud sync.'}
          </p>
          <p>
            <WifiOff />{' '}
            {android
              ? 'Track expenses offline. Moving from another phone? Restore your backup below.'
              : 'Track expenses offline after the first download.'}
          </p>
          <p>
            <ShieldCheck /> Keep a backup somewhere safe in case you lose this phone.
          </p>
          <Task label="Get started" run={() => start()} />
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
