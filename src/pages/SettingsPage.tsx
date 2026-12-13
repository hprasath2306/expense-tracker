import { ask } from '../utils/confirm';
import { confirmSecret } from '../utils/storage';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Palette,
  LockKeyhole,
  KeyRound,
  LockOpen,
  ChevronRight,
  ChevronLeft,
  Download,
  Upload,
  Bell,
  HardDrive,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { unlock, type Mode } from '../utils/database';
import { Privacy, Task, Secret, DeleteCheck } from '../components/Privacy';
import { Backup, Restore, Counts } from './Backup';

const modes = { off: 'Off', pin: '6-digit PIN', encrypted: 'App password' };
const titles = {
  appearance: 'Appearance',
  protection: 'App lock',
  privacy: 'How your data is kept',
  backup: 'Save a backup',
  restore: 'Restore from a backup',
  reminders: 'Backup reminders',
  storage: 'Device storage',
  delete: 'Delete all data',
};
function Row({ to, icon: Icon, detail }: { to: keyof typeof titles; icon: LucideIcon; detail: string }) {
  return (
    <Link className="setting" to={'/settings/' + to} state={{ settings: true }}>
      <span className="setting-symbol">
        <Icon size={21} aria-hidden="true" />
      </span>
      <span>
        {titles[to]}
        <small>{detail}</small>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  );
}

function Protection() {
  const { session, save, preferences, lock } = useApp();
  const { mode, prefs } = session.entry;
  const navigate = useNavigate();
  const location = useLocation();
  const target = new URLSearchParams(location.search).get('set');
  const choice = target === 'pin' || target === 'encrypted' || target === 'off' ? target : null;
  const [message, notify] = useState('');
  function option(key: Mode, title: string, description: string, Icon: LucideIcon) {
    return (
      <Link className="setting" to={'?set=' + key} state={{ settings: true }} onClick={() => notify('')}>
        <span className="setting-symbol">
          <Icon size={21} />
        </span>
        <span>
          {title}
          <small>{description}</small>
        </span>
        <ChevronRight size={18} />
      </Link>
    );
  }
  if (choice && (choice !== 'off' || mode !== 'off'))
    return (
      <ChangeLock
        key={choice}
        choice={choice}
        apply={async (secret) => {
          if (await save(session.data, prefs, { mode: choice, secret })) {
            notify(
              choice === 'off'
                ? 'App lock turned off.'
                : choice === 'pin'
                  ? 'PIN saved.'
                  : 'App password saved.',
            );
            if (location.state?.settings) navigate(-1);
            else navigate('/settings/protection', { replace: true });
          }
        }}
      />
    );
  return (
    <>
      {message && <p role="status">{message}</p>}
      <h2>
        {mode === 'off'
          ? 'How would you like to unlock SpendWise?'
          : 'You use ' + (mode === 'pin' ? 'a PIN' : 'an app password')}
      </h2>
      <div className="rows">
        {option(
          'pin',
          mode === 'pin' ? 'Change PIN' : mode === 'off' ? 'Use a PIN' : 'Switch to a PIN',
          'Enter 6 digits to open SpendWise. A PIN only locks the app screen.',
          KeyRound,
        )}
        {option(
          'encrypted',
          mode === 'encrypted'
            ? 'Change app password'
            : mode === 'off'
              ? 'Use a password'
              : 'Switch to a password',
          'Lock the app and protect your saved expenses. Only your password can make them readable.',
          LockKeyhole,
        )}
        {mode !== 'off' &&
          option('off', 'Turn off app lock', 'Open SpendWise without a PIN or password.', LockOpen)}
      </div>
      {mode === 'off' && <p>App lock is currently off.</p>}
      {mode !== 'off' && (
        <>
          <label>
            Lock after I leave SpendWise
            <select
              value={prefs.timeout}
              onChange={(e) => preferences({ timeout: Number(e.target.value) })}
            >
              {[0, 30, 60, 300, 900].map((n, i) => (
                <option key={n} value={n}>
                  {['Immediately', '30 seconds', '1 minute', '5 minutes', '15 minutes'][i]}
                </option>
              ))}
            </select>
          </label>
          <label className="switch-line">
            <input
              type="checkbox"
              checked={prefs.hide}
              onChange={(e) => preferences({ hide: e.target.checked })}
            />
            Hide expenses when I switch apps
          </label>
          <p>
            Save changes before leaving. Locking closes unfinished forms. Your phone may still show a
            preview.
          </p>
          <button className="btn-secondary" onClick={lock}>
            Lock now
          </button>
        </>
      )}
      <p className="guide">
        Your app lock works on this device only. A backup is a separate file with its own optional
        password.
      </p>
    </>
  );
}
function ChangeLock({ choice, apply }: { choice: Mode; apply: (value: string) => Promise<void> }) {
  const { session } = useApp();
  const { mode } = session.entry;
  const [current, verify] = useState(''),
    [secret, set] = useState(''),
    [again, repeat] = useState('');
  const pin = choice === 'pin';
  const action = choice === 'off' ? 'Turn off app lock' : pin ? 'Save PIN' : 'Save app password';
  return (
    <>
      <h2>
        {choice === 'off'
          ? 'Turn off app lock?'
          : pin
            ? 'Choose a 6-digit PIN'
            : 'Choose an app password'}
      </h2>
      {mode === 'encrypted' && choice !== 'encrypted' && (
        <p className="warn">
          Your saved expenses will no longer be protected by your password.{' '}
          {pin
            ? 'The PIN will only lock the app screen.'
            : 'Anyone who opens SpendWise can see your expenses.'}
        </p>
      )}
      {mode === 'pin' && choice === 'off' && <p>Anyone who opens SpendWise can see your expenses.</p>}
      <Task
        label={action}
        danger={choice === 'off'}
        run={async () => {
          if (mode !== 'off') await unlock(session.entry, current);
          if (choice !== 'off') confirmSecret(secret, again, pin);
          if (
            mode === 'encrypted' &&
            choice !== 'encrypted' &&
            !(await ask(
              'Remove password protection from the records saved on this device?',
              'Remove protection',
            ))
          )
            return;
          await apply(secret);
        }}
      >
        {mode !== 'off' && (
          <Secret
            pin={mode === 'pin'}
            label={mode === 'pin' ? 'Current PIN' : 'Current app password'}
            value={current}
            set={verify}
          />
        )}
        {choice !== 'off' && (
          <>
            {!pin && <p>Use at least 12 characters. A few words together can be easier to remember.</p>}
            <Secret label={pin ? 'New PIN' : 'New app password'} pin={pin} value={secret} set={set} />
            <Secret
              label={pin ? 'Confirm PIN' : 'Confirm app password'}
              pin={pin}
              value={again}
              set={repeat}
            />
            <p className="guide">
              If you forget your {pin ? 'PIN' : 'app password'}, you will need a backup to get your
              records back.
            </p>
          </>
        )}
      </Task>
    </>
  );
}
function Storage() {
  const { session } = useApp();
  const [status, setStatus] = useState<'checking' | 'enabled' | 'available' | 'declined' | 'unknown'>(
    'checking',
  );
  const [usage, setUsage] = useState<number>();
  useEffect(() => {
    async function checkProtection() {
      try {
        const enabled = await navigator.storage?.persisted?.();
        setStatus(enabled ? 'enabled' : 'available');
      } catch {
        setStatus('unknown');
      }
    }
    void checkProtection();
    navigator.storage
      ?.estimate?.()
      .then(({ usage }) => setUsage(usage))
      .catch(() => {});
  }, []);
  return (
    <>
      <Counts data={session.data} />
      {usage !== undefined && <p>SpendWise uses about {Math.ceil(usage / 1024)} KB on this device.</p>}
      {status === 'checking' ? (
        <p>Checking storage settings...</p>
      ) : status === 'enabled' ? (
        <>
          <p role="status">
            <ShieldCheck size={18} aria-hidden="true" /> Local data protection enabled
          </p>
          <p>Your browser will keep your records when space runs low.</p>
        </>
      ) : navigator.storage?.persist ? (
        <>
          <h2>Protect local data</h2>
          <p>Ask your browser to keep your expenses when this device runs low on space.</p>
          {status === 'unknown' && <p>We could not check whether protection is enabled.</p>}
          <Task
            label="Enable protection"
            run={async () => {
              setStatus((await navigator.storage.persist()) ? 'enabled' : 'declined');
            }}
          />
          {status === 'declined' && (
            <p role="alert">Your browser did not enable protection. Keep a backup of your records.</p>
          )}
        </>
      ) : (
        <p>This browser does not offer local data protection.</p>
      )}
      <p>
        Clearing browser data can still erase your expenses. Save a backup before clearing data or
        changing phones.
      </p>
    </>
  );
}
function Delete() {
  const { session, erase } = useApp();
  const [value, set] = useState('');
  const mode = session.entry.mode;
  return (
    <>
      <Counts data={session.data} />
      <Link state={{ settings: true }} to="/settings/backup">
        Save a backup first
      </Link>
      {mode !== 'off' && (
        <Secret
          label={mode === 'pin' ? 'Current PIN' : 'Current app password'}
          pin={mode === 'pin'}
          value={value}
          set={set}
        />
      )}
      <DeleteCheck
        run={async () => {
          await unlock(session.entry, value);
          await erase();
        }}
      />
    </>
  );
}
function RestoreSettings() {
  const { session, save } = useApp();
  const [done, finish] = useState(false);
  if (done)
    return (
      <div role="status">
        <h2>Restore complete</h2>
        <Counts data={session.data} />
      </div>
    );
  return (
    <Restore
      local={session.data}
      restore={async (data) => {
        if (await save(data)) finish(true);
      }}
    />
  );
}
export default function SettingsPage() {
  const { session, preferences, lock } = useApp();
  const { prefs, mode } = session.entry;
  const navigate = useNavigate(),
    location = useLocation();
  const tab = location.pathname.split('/')[2] as keyof typeof titles;
  const last = prefs.last
    ? 'Last download started on ' +
      new Date(prefs.last).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Download a copy of your records';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.key]);
  return (
    <div className="page panel stack settings" key={tab}>
      <header className="page-header">
        {tab && (
          <button
            className="icon-btn"
            aria-label="Back"
            onClick={() =>
              location.state?.settings ? navigate(-1) : navigate('/settings', { replace: true })
            }
          >
            <ChevronLeft />
          </button>
        )}
        <h1>{titles[tab] || 'Settings'}</h1>
        {!tab && mode !== 'off' && (
          <button className="btn-secondary" onClick={lock}>
            Lock now
          </button>
        )}
      </header>
      {!tab && (
        <>
          <div className="rows">
            <Row
              to="protection"
              icon={LockKeyhole}
              detail={mode === 'off' ? 'Off. Choose a PIN or password.' : modes[mode] + ' is on'}
            />
            <Row to="appearance" icon={Palette} detail="Theme, text size and amounts" />
          </div>
          <section>
            <h2>Backups</h2>
            <div className="rows">
              <Row to="backup" icon={Download} detail={last} />
              <Row to="restore" icon={Upload} detail="Use a file you saved earlier" />
              <Row
                to="reminders"
                icon={Bell}
                detail={prefs.reminder ? 'Every ' + prefs.reminder + ' days' : 'Off'}
              />
            </div>
          </section>
          <section>
            <h2>On this device</h2>
            <div className="rows">
              <Row to="storage" icon={HardDrive} detail="Check space and protect records" />
              <Row to="delete" icon={Trash2} detail="Remove records from this device" />
            </div>
          </section>
          <footer>
            <Link to="/settings/privacy" state={{ settings: true }}>
              <ShieldCheck size={17} />
              How SpendWise handles your data
            </Link>
            <small>SpendWise v1.1.0</small>
          </footer>
        </>
      )}
      {tab === 'protection' && <Protection />}
      {tab === 'appearance' && (
        <>
          <label>
            App theme
            <select
              value={prefs.theme ?? 'system'}
              onChange={(e) => preferences({ theme: e.target.value as typeof prefs.theme })}
            >
              <option value="system">Same as phone</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label>
            Text size
            <select
              value={prefs.size ?? 'normal'}
              onChange={(e) => preferences({ size: e.target.value as typeof prefs.size })}
            >
              <option value="normal">Normal</option>
              <option value="large">Large</option>
              <option value="extra">Extra large</option>
            </select>
          </label>
          <label className="switch-line">
            <input
              type="checkbox"
              checked={!!prefs.maskOnOpen}
              onChange={(e) => preferences({ maskOnOpen: e.target.checked })}
            />
            Always hide amounts when opening SpendWise
          </label>
          <p>
            Use the eye button to show or hide amounts. Amounts are visible when editing or repeating an
            expense.
          </p>
        </>
      )}
      {tab === 'privacy' && <Privacy />}
      {tab === 'storage' && <Storage />}
      {tab === 'backup' && <Backup />}
      {tab === 'delete' && <Delete />}
      {tab === 'restore' && <RestoreSettings />}
      {tab === 'reminders' && (
        <>
          <p>
            SpendWise can remind you on the Home screen to save a backup. You choose when to save the
            file.
          </p>
          {prefs.last > 0 && <p>{last}</p>}
          <label>
            How often should I see a reminder?
            <select
              value={prefs.reminder}
              onChange={(e) => preferences({ reminder: Number(e.target.value), snooze: 0 })}
            >
              <option value="7">Weekly</option>
              <option value="15">Every 15 days</option>
              <option value="30">Every 30 days</option>
              <option value="0">Never</option>
            </select>
          </label>
          <p>
            Your first reminder appears after a week if you have expenses. You will only see reminders
            inside SpendWise.
          </p>
        </>
      )}
    </div>
  );
}
