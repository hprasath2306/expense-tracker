import { useState, useEffect } from 'react';
import { ShieldCheck, Cloud } from 'lucide-react';
import { BackupPassword } from '../components/BackupPassword';
import DriveBackup from '../components/DriveBackup';
import { Task } from '../components/Privacy';
import { useApp } from '../context/AppContext';
import { drive, disconnectDrive, snapshot } from '../utils/drive';
import { ask } from '../utils/confirm';
import { money, paisa, dayLabel } from '../utils/period';
import { Counts, LocalBackup, Restore } from './Backup';

export function DriveOffer({ done }: { done: () => void }) {
  const [configure, open] = useState(false);
  return (
    <main className="gate panel stack">
      <div className="emblem">
        <Cloud />
      </div>
      <h1>{configure ? 'Google Drive backup' : 'Keep your expenses safe'}</h1>
      {configure ? (
        <DriveBackup />
      ) : (
        <>
          <p>
            Your backup password is ready. To recover your expenses if you lose this phone, save a
            copy somewhere else.
          </p>
          <p>
            SpendHush can save encrypted copies to your Google Drive after you add expenses. You can
            also save a file yourself in Settings.
          </p>
          <button className="btn-primary" onClick={() => open(true)}>
            Set up Google Drive backup
          </button>
        </>
      )}
      <button className="btn-secondary" onClick={done}>
        {configure ? 'Continue to Home' : 'Maybe later'}
      </button>
    </main>
  );
}

function EmergencyRecords() {
  const { session, hidden } = useApp();
  const [limit, more] = useState(30);
  const [masked, hide] = useState(hidden);
  const { expenses, categories } = session.data;
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <>
      <h1>Your records</h1>
      <p>
        Read only until you finish backup setup. Save an encrypted file somewhere safe before
        changing phones.
      </p>
      <details>
        <summary>Save an encrypted copy</summary>
        <div className="stack">
          <LocalBackup emergency />
        </div>
      </details>
      <Counts data={session.data} />
      <button className="link" onClick={() => hide(!masked)}>
        {masked ? 'Show amounts' : 'Hide amounts'}
      </button>
      {[...expenses]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, limit)
        .map((e) => (
          <div key={e.id} className="drive-status">
            <strong>
              {e.description || names.get(e.categoryId)} {money(paisa(e.amount), masked)}
            </strong>
            <p>
              {dayLabel(e.date)} {names.get(e.categoryId)}
            </p>
          </div>
        ))}
      {limit < expenses.length && (
        <button className="btn-secondary" onClick={() => more(limit + 30)}>
          Show more
        </button>
      )}
    </>
  );
}

export function RequiredSetup({
  failed,
  complete,
}: {
  failed: boolean;
  complete: (connected: boolean) => void;
}) {
  const { session, save, hidden } = useApp();
  const [saving, busy] = useState(false);
  const [page, go] = useState<'setup' | 'view' | 'restore' | 'drive'>('setup');
  const [status, setStatus] = useState<Awaited<ReturnType<typeof drive.status>>>();
  useEffect(() => {
    let active = true;
    void drive
      .status()
      .then((s) => {
        if (active) setStatus(s);
      })
      .catch(() => {});
    window.scrollTo(0, 0);
    return () => {
      active = false;
    };
  }, [page]);
  return (
    <main className="gate panel stack">
      {page !== 'setup' && (
        <button disabled={saving} className="link" onClick={() => go('setup')}>
          Back to setup
        </button>
      )}
      {page === 'view' ? (
        <EmergencyRecords />
      ) : page === 'restore' ? (
        <>
          <h1>Restore backup</h1>
          <Restore
            local={session.data}
            hidden={hidden}
            emergency
            restore={async (data) => {
              if (await save(data)) go('setup');
            }}
          />
        </>
      ) : page === 'drive' ? (
        <>
          <h1>Drive backup help</h1>
          <p>
            We need to verify a new copy before switching passwords. Check your connection and
            available Drive space, then retry setup.
          </p>
          {status?.paused && !!session.data.expenses.length && (
            <Task
              label="Review and resume"
              run={async () => {
                if (
                  await ask(
                    'Back up the ' +
                      session.data.expenses.length +
                      ' expenses on this phone? Earlier backups will be kept.',
                    'Resume backups',
                    'Stay paused',
                  )
                ) {
                  await snapshot(session, true, true);
                  go('setup');
                }
              }}
            />
          )}
          <Task
            label="Reconnect Google Drive"
            run={async () => {
              await drive.connect();
              go('setup');
            }}
          />
          <Task
            secondary
            label="Disconnect and set up offline"
            run={async () => {
              if (
                await ask(
                  'Stop automatic backups on this phone? Existing Drive files will stay in Drive and need their old password.',
                  'Disconnect',
                  'Keep backups on',
                )
              ) {
                await disconnectDrive();
                go('setup');
              }
            }}
          />
        </>
      ) : (
        <>
          <div className="emblem">
            <ShieldCheck />
          </div>
          <h1>Protect your backups</h1>
          {failed ? (
            <>
              <p role="alert">
                We could not check your backup password. Your records are still on this device.
              </p>
              <button className="btn-primary" onClick={() => location.reload()}>
                Try again
              </button>
            </>
          ) : (
            <>
              <p>
                Finish this one-time setup to continue tracking expenses. Your current records will
                stay on this device.
              </p>
              <BackupPassword onSaved={complete} onBusy={busy} />
              {status?.revision && (
                <button disabled={saving} className="link" onClick={() => go('drive')}>
                  Having trouble with Drive?
                </button>
              )}
            </>
          )}
          <button disabled={saving} className="btn-secondary" onClick={() => go('view')}>
            View or export records
          </button>
          {!failed && (
            <button disabled={saving} className="link" onClick={() => go('restore')}>
              Restore from backup
            </button>
          )}
        </>
      )}
    </main>
  );
}
