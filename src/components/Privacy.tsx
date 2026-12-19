import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { check } from '../utils/storage';
import { android } from '../utils/android';
export function Secret({
  label,
  value,
  set,
  pin = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  pin?: boolean;
}) {
  const [visible, toggle] = useState(false);
  return (
    <label className="secret">
      {label}
      <span>
        <input
          aria-label={label}
          autoComplete="off"
          inputMode={pin ? 'numeric' : 'text'}
          maxLength={pin ? 6 : 256}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => set(pin ? e.target.value.replace(/\D/g, '') : e.target.value)}
        />
        <button
          type="button"
          aria-label={visible ? 'Hide' : 'Show'}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </span>
    </label>
  );
}
export function Task({
  label,
  run,
  danger = false,
  secondary = false,
  showSubmit = true,
  retryHint,
  children,
}: {
  label: string;
  run: () => Promise<unknown>;
  danger?: boolean;
  secondary?: boolean;
  showSubmit?: boolean;
  retryHint?: string;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [repeated, setRepeated] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !showSubmit) return;
        setBusy(true);
        setError('');
        try {
          await run();
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Unable to continue.';
          setRepeated(message === error);
          setError(message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && (
        <p role="alert">
          {error}
          {repeated && retryHint && ' ' + retryHint}
        </p>
      )}
      {showSubmit && (
        <button
          className={
            secondary ? 'btn-secondary' : danger ? 'btn-primary destructive' : 'btn-primary'
          }
          disabled={busy}
        >
          {busy ? 'Working...' : label}
        </button>
      )}
    </form>
  );
}
export function Privacy() {
  return (
    <section className="stack">
      <h2>Where are my expenses saved?</h2>
      <p>
        SpendHush saves your records on this device. It does not send them to us. You can use the
        app offline.
      </p>
      {android && (
        <p>
          Google Drive backup is optional. When enabled, SpendHush encrypts your records here and
          sends the encrypted files to your Drive. Google can see file names, sizes and upload
          times. Deleting local data stops backups and leaves files already in Drive. If you choose
          Smart storage, older scheduled backups from this phone can move to Drive trash after a
          verified upload. You can review backups in Settings before restoring.
        </p>
      )}
      <details>
        <summary>Who can see my expenses?</summary>
        <p>
          Anyone who can open SpendHush on your device can see your records. Use your device screen
          lock to keep them private.
        </p>
      </details>
      <details>
        <summary>Why does a backup need its own password?</summary>
        <p>
          A backup is a separate file you can take to another phone. Use the password you chose when
          saving the file to open it later. If you saved a recovery code for that backup, you can
          use it instead.
        </p>
        <p>
          New backup files always require a password. Keep older unprotected files private. Anyone
          with a copy can read them.
        </p>
      </details>
      <details>
        <summary>What if I lose my phone?</summary>
        <p>
          You can restore a backup on a new phone. Keep a copy somewhere other than this device. We
          cannot recover your records or passwords for you.
        </p>
      </details>
      <details>
        <summary>Can my records disappear?</summary>
        <p>
          Clearing browser data or using private browsing can erase your records. Save a backup
          regularly.
        </p>
      </details>
    </section>
  );
}
export function DeleteCheck({ run }: { run: () => Promise<void> }) {
  const [word, set] = useState('');
  return (
    <Task
      danger
      label="Delete all data"
      run={async () => {
        check(word === 'DELETE', 'Type DELETE to continue.');
        await run();
      }}
    >
      <p>
        This permanently deletes your expenses, categories, budgets and settings from this device.
        Backup files you saved elsewhere will stay there.
      </p>
      <label>
        Type DELETE to confirm
        <input value={word} onChange={(e) => set(e.target.value)} />
      </label>
    </Task>
  );
}
