import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { prepareKey } from '../utils/crypto';
import { activate, drive, driveStatus, checkCurrent } from '../utils/drive';
import { confirmSecret } from '../utils/storage';
import { Task, Secret } from './Privacy';

export function BackupPassword({ onSaved }: { onSaved?: () => void }) {
  const { session } = useApp();
  const [status, setStatus] = useState<Awaited<ReturnType<typeof driveStatus>>>();
  const [failed, fail] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, set] = useState('');
  const [again, repeat] = useState('');
  const [forgot, reset] = useState(false);
  const [next, ready] = useState<Awaited<ReturnType<typeof prepareKey>>>();
  const [done, finish] = useState(false);
  useEffect(() => {
    void driveStatus()
      .then(setStatus)
      .catch(() => fail(true));
  }, []);
  if (failed)
    return <p role="alert">Could not check backup settings. Reopen this page to try again.</p>;
  if (!status) return null;
  const connected = status.connected && !!status.revision;
  const existing = status.shared || connected;
  if (done)
    return (
      <p role="status">
        Backup password saved.{' '}
        {connected
          ? 'A new copy was verified in Drive.'
          : 'Choose Save a backup to make a new copy.'}{' '}
        Keep older passwords for earlier files.
      </p>
    );
  if (next)
    return (
      <Task
        key="code"
        label="I saved my code"
        run={async () => {
          await activate(session, next.material);
          finish(true);
          ready(undefined);
          onSaved?.();
        }}
      >
        <h2>Save your recovery code</h2>
        <p>
          Write this down and keep it away from your phone. Anyone with this code can open your new
          backups. We cannot show it again.
        </p>
        <code className="recovery-code">{next.code}</code>
        <p>
          {connected
            ? 'We will verify a new copy in Drive before switching. Keep this screen open.'
            : 'Tap below to finish setting up your password.'}
        </p>
      </Task>
    );
  return (
    <>
      <Task
        key="password"
        label="Get recovery code"
        run={async () => {
          confirmSecret(password, again);
          if (existing) {
            if (forgot) await drive.verifyDevice();
            else await checkCurrent(current);
          }
          ready(await prepareKey(password));
          setCurrent('');
          set('');
          repeat('');
        }}
      >
        <p>
          Use one password for new local and Google Drive backups. You only need to enter it when
          restoring a file or changing your password.
        </p>
        {connected && !status.shared && (
          <p>
            Your current Drive backups can continue as they are. To add recovery, enter your Drive
            password below. You can use the same password again.
          </p>
        )}
        {existing && (
          <>
            <p>
              Older files still need their original password or recovery code. Setting a password
              creates a new code.
            </p>
            {!forgot && <Secret label="Current backup password" value={current} set={setCurrent} />}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                reset(!forgot);
                setCurrent('');
              }}
            >
              {forgot ? 'Use current password' : 'Forgot password?'}
            </button>
            {forgot && (
              <p>
                Confirm your phone screen lock in the next step to set a new password for future
                backups.
              </p>
            )}
          </>
        )}
        <p>Choose at least 12 characters.</p>
        <Secret
          label={existing ? 'New backup password' : 'Backup password'}
          value={password}
          set={set}
        />
        <Secret label="Confirm backup password" value={again} set={repeat} />
      </Task>
    </>
  );
}
