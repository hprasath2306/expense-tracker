import { useState, useEffect, useRef } from 'react';
import { ChevronRight, KeyRound, ShieldCheck, LifeBuoy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { prepareKey } from '../utils/crypto';
import { activate, drive, driveStatus, checkCurrent } from '../utils/drive';
import { confirmSecret } from '../utils/storage';
import { Task, Secret } from './Privacy';

type Action = 'change' | 'reset' | 'replace' | 'upgrade' | 'setup';
type Prepared = Awaited<ReturnType<typeof prepareKey>>;

export function BackupPassword({ onSaved }: { onSaved?: () => void }) {
  const { session } = useApp();
  const [status, setStatus] = useState<Awaited<ReturnType<typeof driveStatus>>>();
  const [failed, fail] = useState(false);
  const [action, choose] = useState<Action>();
  const [next, ready] = useState<Prepared>();
  const [saved, notice] = useState('');
  useEffect(() => {
    void driveStatus()
      .then(setStatus)
      .catch(() => fail(true));
  }, []);
  if (failed)
    return <p role="alert">Could not check backup settings. Reopen this page to try again.</p>;
  if (!status) return null;
  const connected = status.connected && !!status.revision;
  const mode = action ?? (!status.shared && !connected ? 'setup' : undefined);
  function start(value?: Action) {
    notice('');
    choose(value);
  }
  if (next)
    return (
      <Task
        key="code"
        label="I saved my code"
        run={async () => {
          await activate(session, next.material);
          setStatus({ ...status, shared: true });
          start();
          notice(
            (mode === 'replace' ? 'Recovery code replaced. ' : 'Backup password saved. ') +
              (connected
                ? 'A new copy was verified in Drive.'
                : 'Choose Save a backup to make a new copy.'),
          );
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

  if (mode) return <PasswordForm key={mode} mode={mode} cancel={() => start()} ready={ready} />;
  return (
    <>
      <section className="drive-status password-status">
        <ShieldCheck size={24} aria-hidden="true" />
        <div>
          <strong>
            {status.shared
              ? 'Password protection is active'
              : 'Your Drive backups are password protected'}
          </strong>
          <p>
            {status.shared
              ? 'New local and Google Drive backups use your saved password.'
              : 'You can keep your current setup. Add a recovery code to use one password for future local and Drive backups.'}
          </p>
        </div>
      </section>
      {saved && <p role="status">{saved}</p>}
      {status.shared ? (
        <div className="rows">
          <button className="setting" onClick={() => start('change')}>
            <span className="setting-symbol">
              <KeyRound size={21} aria-hidden="true" />
            </span>
            <span>Change backup password</span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button className="setting" onClick={() => start('replace')}>
            <span className="setting-symbol">
              <LifeBuoy size={21} aria-hidden="true" />
            </span>
            <span>Recovery code</span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button className="btn-primary" onClick={() => start('upgrade')}>
          Set up recovery
        </button>
      )}
      <Task
        label="Forgot password?"
        secondary
        run={async () => {
          await drive.verifyDevice();
          start('reset');
        }}
      />
    </>
  );
}

function PasswordForm({
  mode,
  cancel,
  ready,
}: {
  mode: Action;
  cancel: () => void;
  ready: (value: Prepared) => void;
}) {
  const [current, setCurrent] = useState('');
  const [password, set] = useState('');
  const [again, repeat] = useState('');
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const replace = mode === 'replace';
  const first = mode === 'setup';
  const verify = !first && mode !== 'reset';
  useEffect(() => {
    if (mode !== 'reset') return;
    function hide() {
      if (document.hidden) cancel();
    }
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [mode, cancel]);
  return (
    <>
      <Task
        label={replace ? 'Generate new code' : 'Get recovery code'}
        run={async () => {
          if (!replace) confirmSecret(password, again);
          if (verify) await checkCurrent(current);
          const result = await prepareKey(replace ? current : password);
          if (active.current) ready(result);
        }}
      >
        {first && (
          <p>
            Set one password for new local and Google Drive backups. Keep it safe so you can restore
            your records.
          </p>
        )}
        {mode === 'upgrade' && (
          <>
            <h2>Set up recovery</h2>
            <p>
              Enter your current Drive password. You can use it again as your new backup password.
            </p>
          </>
        )}
        {mode === 'change' && <h2>Change backup password</h2>}
        {mode === 'reset' && <h2>Reset backup password</h2>}
        {replace && (
          <>
            <h2>Recovery code</h2>
            <p>
              If you forget your password, choose Use recovery code when restoring a backup. We
              cannot show your saved code again.
            </p>
            <p>
              Lost your code? Confirm your password to get a new code for future backups. Your
              password stays the same.
            </p>
          </>
        )}
        {!first && <p>Keep your earlier passwords and codes for older backups.</p>}
        {verify && <Secret label="Current backup password" value={current} set={setCurrent} />}
        {!replace && (
          <>
            <p>Choose at least 12 characters.</p>
            <Secret
              label={first ? 'Backup password' : 'New backup password'}
              value={password}
              set={set}
            />
            <Secret label="Confirm backup password" value={again} set={repeat} />
          </>
        )}
      </Task>
      {!first && (
        <button type="button" className="link" onClick={cancel}>
          Cancel
        </button>
      )}
    </>
  );
}
