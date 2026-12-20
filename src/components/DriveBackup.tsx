import { useEffect, useState } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { drive, driveStatus, disconnectDrive, snapshot } from '../utils/drive';
import { frequencies, type Schedule } from '../utils/android';
import { check } from '../utils/storage';
import { ask } from '../utils/confirm';
import { Task } from './Privacy';

type State = Awaited<ReturnType<typeof driveStatus>>;
function Options({ initial, update }: { initial: State; update: (s: State) => void }) {
  const { session } = useApp();
  const [mode, frequency] = useState(initial.mode ?? 'daily');
  const [time, at] = useState(initial.time ?? '06:00');
  const [smart, rotate] = useState(initial.smart ?? false);
  const manual = mode === 'manual';
  const schedule = {
    mode,
    time: manual ? (initial.time ?? '06:00') : time,
    smart: !manual && smart,
  };
  const changed =
    mode !== (initial.mode ?? 'daily') ||
    schedule.time !== (initial.time ?? '06:00') ||
    schedule.smart !== (initial.smart ?? false);
  const [saved, notice] = useState(false);
  return (
    <Task
      secondary={initial.enabled}
      showSubmit={initial.needsConsent || !initial.enabled || changed}
      label={
        initial.needsConsent
          ? 'Allow backups without a password'
          : initial.enabled
            ? 'Save backup settings'
            : mode === 'daily'
              ? 'Turn on daily backup'
              : manual
                ? 'Save first backup'
                : 'Start backups'
      }
      run={async () => {
        const hasRecords = session.data.expenses.length > 0;
        if (!initial.enabled && manual)
          check(hasRecords, 'Add an expense before making a manual backup.');
        await drive.configure(schedule);
        if ((!initial.enabled || initial.needsConsent) && hasRecords && !initial.paused)
          await snapshot(session, true);
        else if (!manual) await snapshot(session);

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
      <p>
        Anyone with access to a new backup in Drive can read your expenses. Keep the folder private.
      </p>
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
                if (
                  current.enabled &&
                  !current.needsConsent &&
                  !current.paused &&
                  current.mode !== 'manual'
                )
                  await snapshot(session, true);
              }}
            />
          )}
          {state.connected && (
            <>
              <p>{state.email || 'Google Drive connected'}</p>
              {state.needsConsent && (
                <p role="status">
                  Backups are paused. New copies will no longer have a password. Your older files
                  keep their original protection.
                </p>
              )}
              {state.enabled && !state.needsConsent && (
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
                      <p>Your first backup will start after you add an expense.</p>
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
                        await snapshot(session, true, state.paused);
                        set(await driveStatus());
                      }}
                    />
                  )}
                </>
              )}
              {state.enabled && !state.needsConsent ? (
                <details className="drive-actions">
                  <summary className="drive-action">
                    <SlidersHorizontal size={20} aria-hidden="true" />
                    <span>Backup settings</span>
                    <ChevronDown size={18} aria-hidden="true" />
                  </summary>
                  <div className="drive-preferences">
                    <Options initial={state} update={set} />
                  </div>
                </details>
              ) : (
                <Options initial={state} update={set} />
              )}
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
