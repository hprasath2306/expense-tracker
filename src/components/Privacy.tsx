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
      <h2>Your records stay here</h2>
      <p>
        SpendWise keeps expenses, categories and budgets in this browser on this device. No account,
        advertising trackers or automatic financial uploads.
      </p>
      <details>
        <summary>What needs the internet?</summary>
        <p>
          The browser downloads the app and checks for updates from its host. Once cached, you can track
          expenses and use backups offline.
        </p>
      </details>
      <details>
        <summary>Who can see my records?</summary>
        <p>
          Anyone with access to the unlocked app can view them. A PIN hides the interface. Enhanced
          privacy also encrypts saved records with a password. Preferences remain readable. Neither
          protects an unlocked session or a compromised device.
        </p>
      </details>
      <details>
        <summary>What if I clear site data or lose my phone?</summary>
        <p>
          Clearing site data, private browsing or browser storage cleanup can remove records. Keep an
          encrypted backup separately. SpendWise has no server copy and cannot recover lost passwords.
        </p>
      </details>
      <details>
        <summary>How do backups work?</summary>
        <p>
          Exports include expenses, categories and budgets. Choose where to save them. A cloud folder may
          sync the file. Anyone with a JSON export can read it. Encrypted exports require the backup
          password.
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
        This permanently removes local records, settings and locks. Exported files stay where you saved
        them.
      </p>
      <label>
        Type DELETE to confirm
        <input value={word} onChange={(e) => set(e.target.value)} />
      </label>
    </Task>
  );
}
