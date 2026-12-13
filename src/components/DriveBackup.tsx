import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { drive, driveStatus, disconnectDrive, snapshot } from '../utils/drive';
import { confirmSecret } from '../utils/storage';
import { ask } from '../utils/confirm';
import { Secret, Task } from './Privacy';

export default function DriveBackup() {
  const { session } = useApp();
  const [state, set] = useState<Awaited<ReturnType<typeof driveStatus>>>();
  const [password, edit] = useState('');
  const [repeat, confirm] = useState('');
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
        <p>Automatically save an encrypted copy to your Google Drive each day you make changes.</p>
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
                if (current.enabled) await snapshot(session, true);
              }}
            />
          )}
          {state.connected && (
            <>
              <p>{state.email || 'Google Drive connected'}</p>
              {state.enabled ? (
                <>
                  <p>
                    Daily backup is on. Android checks for changes around 6 am. It may wait for a
                    connection or more battery power.
                  </p>
                  <p>
                    {state.last
                      ? 'Last verified upload on ' + new Date(state.last).toLocaleString()
                      : 'No verified upload yet.'}
                  </p>
                  {state.error ? (
                    <p role="alert">{state.error}</p>
                  ) : !session.data.expenses.length ? (
                    <p>Empty backups are skipped.</p>
                  ) : state.revision !== session.entry.rev ? (
                    <p>Latest changes are still on this device.</p>
                  ) : (
                    state.uploaded !== state.revision && <p>Waiting for upload.</p>
                  )}
                  <Task
                    label="Back up now"
                    run={async () => {
                      await snapshot(session, true);
                      set(await driveStatus());
                    }}
                  />
                  <p>
                    To restore a copy, download it from the SpendWise Backups folder in Drive and choose
                    Restore from a backup in Settings.
                  </p>
                  <Task
                    secondary
                    label="Disconnect and stop backups"
                    run={async () => {
                      if (
                        !(await ask(
                          'Stop daily backups? Your saved copies will stay in Google Drive.',
                          'Disconnect',
                          'Keep backups on',
                        ))
                      )
                        return;
                      await disconnectDrive();
                      edit('');
                      confirm('');
                      set(await driveStatus());
                    }}
                  />
                </>
              ) : (
                <Task
                  label="Turn on daily backup"
                  run={async () => {
                    confirmSecret(password, repeat);
                    await snapshot(session, true, password);
                    edit('');
                    confirm('');
                    set(await driveStatus());
                  }}
                >
                  <p>
                    Use at least 12 characters. Keep this password safe. You will need it to restore your
                    records.
                  </p>
                  <Secret label="Drive backup password" value={password} set={edit} />
                  <Secret label="Confirm Drive backup password" value={repeat} set={confirm} />
                </Task>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
