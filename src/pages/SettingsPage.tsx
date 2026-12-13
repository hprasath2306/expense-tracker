import { confirmSecret } from '../utils/storage';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LockKeyhole,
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

const modes = { off: 'Off', pin: 'PIN lock', encrypted: 'Enhanced privacy' };
const titles = {
  protection: 'App lock & encryption',
  privacy: 'Privacy information',
  backup: 'Create backup',
  restore: 'Restore backup',
  reminders: 'Backup reminders',
  storage: 'Local storage',
  delete: 'Delete all data',
};
function Row({
  to,
  icon: Icon,
  detail,
}: {
  to: keyof typeof titles;
  icon: LucideIcon;
  detail?: string;
}) {
  return (
    <Link className="setting" to={'/settings/' + to} state={{ settings: true }}>
      <Icon size={20} />
      <span>
        {titles[to]}
        {detail && <small>{detail}</small>}
      </span>
      <ChevronRight size={17} />
    </Link>
  );
}
function Protection() {
  const { session, save, preferences, lock } = useApp();
  const { mode, prefs } = session.entry;
  const [choice, choose] = useState<Mode>(mode);
  const [current, verify] = useState(''),
    [secret, set] = useState(''),
    [again, repeat] = useState('');
  const [message, notify] = useState('');
  const pin = choice === 'pin';
  return (
    <>
      <p>Current protection · {modes[mode]}</p>
      <Task
        label="Save protection"
        run={async () => {
          notify('');
          if (mode !== 'off') await unlock(session.entry, current);
          if (choice !== 'off') confirmSecret(secret, again, pin);
          if (
            mode === 'encrypted' &&
            choice !== 'encrypted' &&
            !confirm('Your records will be stored without encryption. Continue?')
          )
            return;
          if (await save(session.data, prefs, { mode: choice, secret })) {
            verify('');
            set('');
            repeat('');
            notify('Protection saved.');
          }
        }}
      >
        <label>
          Protection
          <select
            value={choice}
            onChange={(e) => {
              choose(e.target.value as Mode);
              set('');
              repeat('');
              notify('');
            }}
          >
            {Object.entries(modes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {mode !== 'off' && (
          <Secret
            pin={mode === 'pin'}
            label={mode === 'pin' ? 'Current PIN' : 'Current local password'}
            value={current}
            set={verify}
          />
        )}
        {choice !== 'off' && (
          <>
            <p>
              {pin
                ? 'A six-digit PIN hides the app from casual view. Saved records remain unencrypted.'
                : 'Encrypt expenses, budgets and categories on this device. Use a unique password of at least 12 characters. Preferences stay readable.'}
            </p>
            <p className="warn">
              Keep an encrypted backup. If you forget this {pin ? 'PIN' : 'password'}, you will need to
              reset the app or restore from a backup.
            </p>
            <Secret label={pin ? 'New PIN' : 'New local password'} pin={pin} value={secret} set={set} />
            <Secret
              label={pin ? 'Confirm PIN' : 'Confirm local password'}
              pin={pin}
              value={again}
              set={repeat}
            />
          </>
        )}
      </Task>
      {message && <p role="status">{message}</p>}
      {mode !== 'off' && (
        <>
          <label>
            Lock after leaving app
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
          <label>
            <input
              type="checkbox"
              checked={prefs.hide}
              onChange={(e) => preferences({ hide: e.target.checked })}
            />{' '}
            Hide content in background
          </label>
          <p>Locking closes unsaved forms. Browser previews may still show snapshots.</p>
          <button className="btn-secondary" onClick={lock}>
            Lock now
          </button>
        </>
      )}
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
      {usage !== undefined && <p>About {Math.ceil(usage / 1024)} KB for this site</p>}
      {status === 'checking' ? (
        <p>Checking local data protection...</p>
      ) : status === 'enabled' ? (
        <p role="status">
          <ShieldCheck size={18} aria-hidden="true" /> Local data protection enabled
        </p>
      ) : navigator.storage?.persist ? (
        <>
          <h2>Protect local data</h2>
          <p>
            Help prevent your browser from automatically removing your expense records when device
            storage runs low.
          </p>
          {status === 'declined' && (
            <p role="alert">Your browser did not enable protection. Keep a backup of your records.</p>
          )}
          {status === 'unknown' && <p>We could not check whether protection is enabled.</p>}
          <Task
            label="Enable protection"
            run={async () => {
              setStatus((await navigator.storage.persist()) ? 'enabled' : 'declined');
            }}
          />
        </>
      ) : (
        <p>This browser does not offer local data protection.</p>
      )}
      <p>Clearing site data can remove your records. Export a backup before changing devices.</p>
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
      <Link to="/settings/backup">Create a backup first</Link>
      {mode !== 'off' && (
        <Secret
          label={mode === 'pin' ? 'Current PIN' : 'Current local password'}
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
    ? 'Last export requested ' + new Date(prefs.last).toLocaleDateString()
    : 'No export requested yet';

  return (
    <div className="page panel stack" key={tab}>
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
          <div className="trust">
            <ShieldCheck />
            <span>
              {mode === 'encrypted' ? 'Encrypted on this device' : 'Stored on this device'}
              <small>No automatic cloud sync</small>
            </span>
          </div>
          <h3>Privacy &amp; security</h3>
          <div className="rows">
            <Row to="protection" icon={LockKeyhole} detail={modes[mode]} />
            <Row to="privacy" icon={ShieldCheck} />
          </div>
          <h3>Backup &amp; restore</h3>
          <div className="rows">
            <Row to="backup" icon={Download} detail={last} />
            <Row to="restore" icon={Upload} />
            <Row
              to="reminders"
              icon={Bell}
              detail={prefs.reminder ? 'Every ' + prefs.reminder + ' days' : 'Off'}
            />
          </div>
          <h3>Data management</h3>
          <div className="rows">
            <Row to="storage" icon={HardDrive} />
            <Row to="delete" icon={Trash2} />
          </div>
          <small>SpendWise v1.0.0</small>
        </>
      )}
      {tab === 'protection' && <Protection />}
      {tab === 'privacy' && <Privacy />}
      {tab === 'storage' && <Storage />}
      {tab === 'backup' && <Backup />}
      {tab === 'delete' && <Delete />}
      {tab === 'restore' && <RestoreSettings />}
      {tab === 'reminders' && (
        <>
          <p>{last}</p>
          <label>
            Remind me in the app
            <select
              value={prefs.reminder}
              onChange={(e) => preferences({ reminder: Number(e.target.value), snooze: 0 })}
            >
              <option value="7">Weekly</option>
              <option value="15">Every 15 days</option>
              <option value="30">Monthly</option>
              <option value="0">Never</option>
            </select>
          </label>
          <p>
            After your first week, reminders appear on Home when you have expenses. No push notifications
            or automatic exports.
          </p>
        </>
      )}
    </div>
  );
}
