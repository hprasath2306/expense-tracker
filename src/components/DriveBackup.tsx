import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, History, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { drive, driveStatus, disconnectDrive, snapshot } from '../utils/drive';
import { frequencies, type Schedule } from '../utils/android';
import { confirmSecret } from '../utils/storage';
import { ask } from '../utils/confirm';
import { Secret, Task } from './Privacy';

type State = Awaited<ReturnType<typeof driveStatus>>;
function Options({ initial, update }: { initial: State; update: (s: State) => void }) {
  const { session } = useApp();
  const [mode, frequency] = useState(initial.mode ?? 'daily');
  const [time, at] = useState(initial.time ?? '06:00');
  const [smart, rotate] = useState(initial.smart ?? false);
  const [password, edit] = useState('');
  const [repeat, confirm] = useState('');
  const manual = mode === 'manual';
  const changed = mode !== initial.mode || time !== initial.time || smart !== initial.smart;
  const [saved, notice] = useState(false);
  return (
    <Task
      secondary={initial.enabled}
      label={
        initial.enabled
          ? 'Save backup settings'
          : mode === 'daily'
            ? 'Turn on daily backup'
            : manual
              ? 'Save first backup'
              : 'Start backups'
      }
      run={async () => {
        if (!initial.enabled) confirmSecret(password, repeat);
        await drive.configure({ mode, time, smart: !manual && smart });
        if (!initial.enabled) await snapshot(session, true, password);
        else if (!manual) await snapshot(session);
        edit('');
        confirm('');
        update(await driveStatus());
        notice(true);
      }}
    >
      <label>
        Backup frequency
        <select
          value={mode}
          onChange={(e) => {
            frequency(e.target.value as Schedule['mode']);
            if (e.target.value === 'manual') rotate(false);
            notice(false);
          }}
        >
          {Object.entries(frequencies).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {manual ? (
        <p>Tap Back up now whenever you want to save a copy. All manual backups stay in Drive.</p>
      ) : (
        <>
          <label>
            Preferred time
            <input
              type="time"
              value={time}
              required
              onChange={(e) => {
                at(e.target.value);
                notice(false);
              }}
            />
          </label>
          <p>Only changes are backed up. Android may wait for internet or battery power.</p>
          <label>
            Older backups
            <select
              value={smart ? 'smart' : 'all'}
              onChange={(e) => {
                rotate(e.target.value === 'smart');
                notice(false);
              }}
            >
              <option value="all">Keep all backups</option>
              <option value="smart">Smart storage</option>
            </select>
          </label>
          {smart ? (
            <p>
              Keep the latest{' '}
              {mode === 'monthly'
                ? '12 backup days'
                : mode === 'weekly'
                  ? '4 backup days'
                  : '7 backup days'}
              , {mode !== 'monthly' && '4 weekly copies, '}12 monthly copies and one per year. After
              a verified upload, older automatic copies move to Drive trash. Files from before you
              turned on Smart storage and manual copies are excluded.
            </p>
          ) : (
            <p>No automatic cleanup. You can remove files yourself in Drive.</p>
          )}
        </>
      )}
      {!initial.enabled && (
        <>
          <p>
            Choose a password of at least 12 characters. Save it somewhere safe. You need it to
            restore these backups and we cannot reset it.
          </p>
          <Secret label="Drive backup password" value={password} set={edit} />
          <Secret label="Confirm Drive backup password" value={repeat} set={confirm} />
        </>
      )}
      {saved && !changed && <p role="status">Backup settings saved.</p>}
    </Task>
  );
}

export default function DriveBackup() {
  const { session } = useApp();
  const [state, set] = useState<State>();
  const [failed, error] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const value = await driveStatus();
        if (active) {
          set(value);
          error(false);
        }
      } catch {
        if (active) error(true);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <section className="stack drive-backup">
      {!state?.connected && (
        <p>Save encrypted copies to your own Google Drive. Choose when to back up.</p>
      )}
      {failed && <p role="alert">Could not check Google Drive backup status.</p>}
      {state && (
        <>
          {(!state.connected || state.error.startsWith('Reconnect')) && (
            <Task
              label={state.connected ? 'Reconnect Google Drive' : 'Connect Google Drive'}
              run={async () => {
                await drive.connect();
                const current = await driveStatus();
                set(current);
                if (current.enabled && !current.paused && current.mode !== 'manual')
                  await snapshot(session, true);
              }}
            />
          )}
          {state.connected && (
            <>
              <p>{state.email || 'Google Drive connected'}</p>
              {state.enabled && (
                <>
                  <div className="drive-status">
                    <strong>
                      {state.paused
                        ? 'Backups paused'
                        : state.mode === 'manual'
                          ? 'Manual backups'
                          : frequencies[state.mode ?? 'daily'] + ' · ' + (state.time ?? '06:00')}
                    </strong>
                    <p>
                      {state.last
                        ? 'Last verified upload ' + new Date(state.last).toLocaleString()
                        : 'No verified upload yet.'}
                    </p>
                    {state.error && <p role="alert">{state.error}</p>}
                    {state.cleanupError && (
                      <p>Backup saved. Some older files could not be moved to trash.</p>
                    )}
                    {state.paused ? (
                      <p role="alert">
                        Your expense count dropped by half or more. Earlier backups are protected.
                        Check your records or restore a backup first.
                      </p>
                    ) : !session.data.expenses.length ? (
                      <p>Empty backups are skipped.</p>
                    ) : state.revision !== session.entry.rev ||
                      state.uploaded !== state.revision ? (
                      <p>
                        {state.mode === 'manual'
                          ? 'Changes saved on this device.'
                          : 'Waiting for upload.'}
                      </p>
                    ) : null}
                  </div>
                  {!!session.data.expenses.length && (
                    <Task
                      label={state.paused ? 'Review and resume' : 'Back up now'}
                      run={async () => {
                        if (
                          state.paused &&
                          !(await ask(
                            'Back up the ' +
                              session.data.expenses.length +
                              ' expenses now on this phone? Earlier backups will be kept.',
                            'Resume backups',
                            'Stay paused',
                          ))
                        )
                          return;
                        await snapshot(session, true, undefined, state.paused);
                        set(await driveStatus());
                      }}
                    />
                  )}
                </>
              )}
              <div className="drive-actions">
                <Link className="drive-action" state={{ settings: true }} to="/settings/restore">
                  <History size={20} aria-hidden="true" />
                  <span>Backup history and restore</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
                {state.enabled && (
                  <details>
                    <summary className="drive-action">
                      <SlidersHorizontal size={20} aria-hidden="true" />
                      <span>Backup settings</span>
                      <ChevronDown size={18} aria-hidden="true" />
                    </summary>
                    <div className="drive-preferences">
                      <Options initial={state} update={set} />
                      <p>
                        To change your backup password, disconnect and set up backups again. Keep the
                        old password to open earlier copies.
                      </p>
                    </div>
                  </details>
                )}
              </div>
              {!state.enabled && <Options initial={state} update={set} />}
              {state.enabled && (
                <Task
                  secondary
                  label="Disconnect and stop backups"
                  run={async () => {
                    if (
                      !(await ask(
                        'Stop backups? Your saved copies will stay in Google Drive.',
                        'Disconnect',
                        'Keep backups on',
                      ))
                    )
                      return;
                    await disconnectDrive();
                    set(await driveStatus());
                  }}
                />
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
