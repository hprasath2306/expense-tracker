import { ChevronDown, HardDrive, Cloud } from 'lucide-react';
import { dayLabel, money, sum } from '../utils/period';
import { ask } from '../utils/confirm';
import { confirmSecret } from '../utils/storage';
import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { check, download, merge, readBackup, type Ledger } from '../utils/storage';
import { decryptBackup, encryptBackup, encryptWithKey } from '../utils/crypto';
import { Task, Secret } from '../components/Privacy';
import DriveHistory from '../components/DriveHistory';
import { android, drive, commonKey, driveStatus } from '../utils/drive';
import { BackupPassword } from '../components/BackupPassword';
import DriveBackup from '../components/DriveBackup';

export function Counts({ data }: { data: Ledger }) {
  return (
    <p>
      {[
        data.expenses.length === 1 ? '1 expense' : data.expenses.length + ' expenses',
        data.categories.length === 1 ? '1 category' : data.categories.length + ' categories',
        data.budgets.length === 0
          ? ''
          : data.budgets.length === 1
            ? '1 budget'
            : data.budgets.length + ' budgets',
      ]
        .filter(Boolean)
        .join(' \u00b7 ')}
    </p>
  );
}
export function Backup() {
  const [open, select] = useState<'local' | 'drive'>();
  if (!android) return <LocalBackup />;
  return (
    <div className="backup-options">
      {(['local', 'drive'] as const).map((id) => {
        const local = id === 'local',
          expanded = id === open;
        const Icon = local ? HardDrive : Cloud;
        return (
          <section key={id}>
            <h2>
              <button
                className="backup-toggle"
                aria-expanded={expanded}
                aria-controls={'backup-' + id}
                onClick={() => select(expanded ? undefined : id)}
              >
                <Icon size={21} />
                <span>
                  {local ? 'Local backup' : 'Google Drive backup'}
                  <small>{local ? 'Save a file yourself' : 'Choose when to back up'}</small>
                </span>
                <ChevronDown size={19} />
              </button>
            </h2>
            <div id={'backup-' + id} hidden={!expanded}>
              {expanded && <div className="stack">{local ? <LocalBackup /> : <DriveBackup />}</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
function LocalBackup() {
  const [mode, change] = useState(android ? 'loading' : 'legacy');
  useEffect(() => {
    if (android)
      void driveStatus()
        .then((s) => change(s.shared ? 'shared' : s.revision ? 'legacy' : 'setup'))
        .catch(() => change('error'));
  }, []);
  const { session, preferences } = useApp();
  const [password, set] = useState(''),
    [again, repeat] = useState(''),
    [done, finish] = useState(false);
  if (mode === 'loading') return null;
  if (mode === 'error')
    return <p role="alert">Could not read your backup settings. Please try again.</p>;
  if (mode === 'setup') return <BackupPassword onSaved={() => change('shared')} />;

  return (
    <>
      <p>Save a copy of your records somewhere you can reach if you lose this phone.</p>
      <Counts data={session.data} />
      <Task
        label="Download backup"
        run={async () => {
          const key = android ? await commonKey() : undefined;
          if (!key) confirmSecret(password, again);
          const b = {
            ...session.data,
            app: 'spendwise',
            version: 1,
            exportedAt: new Date().toISOString(),
          };
          await download(
            key ? await encryptWithKey(b, key) : await encryptBackup(b, password),
            'spendwise',
          );
          set('');
          repeat('');
          finish(true);
          await preferences({ last: Date.now(), snooze: 0 });
        }}
      >
        {mode === 'shared' ? (
          <p>Your saved backup password protects this file.</p>
        ) : (
          <>
            {android && (
              <p>
                For one password across backups, set up recovery in Settings under Backup password.
              </p>
            )}
            <p>
              Choose a password of at least 12 characters. Keep it safe. You will need it to restore
              this backup.
            </p>
            <Secret label="Backup password" value={password} set={set} />
            <Secret label="Confirm backup password" value={again} set={repeat} />
          </>
        )}
      </Task>
      {done && (
        <p role="status">
          Check your Downloads folder or the location you chose. Make sure the file is there before
          deleting anything.
        </p>
      )}
    </>
  );
}
export function Restore({
  local,
  restore,
  recovery = false,
  hidden = false,
}: {
  local?: Ledger;
  restore: (data: Ledger) => Promise<void>;
  recovery?: boolean;
  hidden?: boolean;
}) {
  const [file, select] = useState<File>();
  const [useCode, toggleCode] = useState(false);
  const [password, set] = useState(''),
    [encrypted, mark] = useState(false);
  const [preview, show] = useState<ReturnType<typeof readBackup>>();
  const [replace, choose] = useState(false);

  const combined = preview && local ? merge(local, preview) : undefined;
  const dates = preview?.expenses.map((x) => x.date).sort();
  return (
    <>
      {android && !preview && (
        <DriveHistory
          preview={(data) => {
            set('');
            show(data);
          }}
        />
      )}
      {!preview ? (
        <Task
          label={encrypted ? 'View backup details' : 'View backup'}
          retryHint="If you still can't open it, try another backup."
          run={async () => {
            check(file, 'Select a backup file.');
            let parsed;
            try {
              parsed = JSON.parse(await file.text());
            } catch {
              throw new Error('Cannot read this backup file.');
            }
            if (parsed?.app === 'spendwise-encrypted') {
              mark(true);
              if (!encrypted) return;
              check(
                password,
                useCode ? 'Enter your recovery code.' : 'Enter the password for this backup.',
              );
              parsed = await decryptBackup(parsed, password, useCode);
            }
            show(readBackup(parsed));
            set('');
          }}
        >
          <label>
            Choose your backup file
            <input
              type="file"
              accept=".json,.spendwise,application/json,application/octet-stream"
              onChange={(e) => {
                select(e.target.files?.[0]);
                set('');
                toggleCode(false);
                mark(false);
              }}
            />
          </label>
          {encrypted ? (
            <>
              <p>Use the password or recovery code saved for this file.</p>
              <Secret
                label={useCode ? 'Recovery code' : 'Backup password'}
                value={password}
                set={set}
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  toggleCode(!useCode);
                  set('');
                }}
              >
                {useCode ? 'Use password' : 'Use recovery code'}
              </button>
            </>
          ) : (
            <p>You can check the contents before changing any records.</p>
          )}
        </Task>
      ) : (
        <>
          <button
            className="link"
            onClick={() => {
              show(undefined);
              choose(false);
              select(undefined);
              mark(false);
              set('');
            }}
          >
            Choose another backup
          </button>
          <section className="backup-preview" aria-label="Backup details">
            <h2>Total expenses in this backup</h2>
            <strong>{money(sum(preview.expenses), hidden)}</strong>
            <Counts data={preview} />
            {!!dates?.length && (
              <p>
                {dayLabel(dates[0])}
                {dates[0] !== dates.at(-1) && ' to ' + dayLabel(dates.at(-1)!)}
              </p>
            )}
            <small>Saved on {new Date(preview.exportedAt).toLocaleString()}</small>
          </section>
          <p>Nothing has been restored yet. Check the details before you continue.</p>
          {combined && local && (
            <>
              <label>
                What should happen to your current records?
                <select
                  value={replace ? 'replace' : 'merge'}
                  onChange={(e) => choose(e.target.value === 'replace')}
                >
                  <option value="merge">Keep my records and add new ones</option>
                  <option value="replace">Replace everything with this backup</option>
                </select>
              </label>
              {!replace && (
                <p>
                  {combined.data.expenses.length - local.expenses.length} new expenses will be
                  added. Your current records will stay as they are.{' '}
                  {combined.conflicts > 0 &&
                    'If an entry has changed, the copy on this device will be kept.'}
                </p>
              )}
            </>
          )}
          {(replace || recovery) && (
            <p className="warn">
              This will erase your current records and put the contents of this file in their place.
            </p>
          )}
          {local && local.expenses.length > 0 && (
            <details className="schedule">
              <summary>Save my current records first</summary>
              <LocalBackup />
            </details>
          )}
          <Task
            label="Restore backup"
            run={async () => {
              if (
                (replace || recovery) &&
                !(await ask(
                  'Replace all records on this device with the backup?',
                  'Replace records',
                ))
              )
                return;
              if (android) await drive.protectRestore();
              await restore(combined && !replace ? combined.data : preview);
            }}
          >
            {!local && (
              <p>
                The backup password protects the file. Anyone with access to this device can open
                the restored records.
              </p>
            )}
          </Task>
        </>
      )}
    </>
  );
}
