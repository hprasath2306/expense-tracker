import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { check } from '../utils/storage';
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
        <button type="button" aria-label={visible ? 'Hide' : 'Show'} onClick={() => toggle(!visible)}>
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
  children,
}: {
  label: string;
  run: () => Promise<unknown>;
  danger?: boolean;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
          await run();
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Unable to continue.');
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button className={'btn-primary ' + (danger ? 'destructive' : '')} disabled={busy}>
        {busy ? 'Working...' : label}
      </button>
    </form>
  );
}
export function Privacy() {
  return (
    <section className="stack">
      <h2>Where are my expenses saved?</h2>
      <p>
        SpendWise saves your records in this browser on this device. It does not send them to us. You can
        use the app offline after the first download.
      </p>
      <details>
        <summary>Who can see my expenses?</summary>
        <p>
          Anyone who can open the unlocked app can see them. A PIN locks the screen. An app password also
          makes the records saved on this device unreadable without the password.
        </p>
      </details>
      <details>
        <summary>Why does a backup need its own password?</summary>
        <p>
          A backup is a separate file you can take to another phone. Your app lock stays on this device.
          Use the password you chose when saving the file to open it later.
        </p>
        <p>
          Anyone can read a backup saved without a password. If you choose a cloud folder, the folder may
          copy the file online.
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
          regularly, even if you use an app lock.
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
        This permanently deletes your expenses, categories, budgets and settings from this device. Backup
        files you saved elsewhere will stay there.
      </p>
      <label>
        Type DELETE to confirm
        <input value={word} onChange={(e) => set(e.target.value)} />
      </label>
    </Task>
  );
}
