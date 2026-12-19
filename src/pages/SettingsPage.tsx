import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  KeyRound,
  ShieldCheck,
  CircleHelp,
  Mail,
  Palette,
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
import { unlock } from '../utils/database';
import { Privacy, Task, Secret, DeleteCheck } from '../components/Privacy';
import { Backup, Restore, Counts } from './Backup';
import { android, driveIsHealthy, driveStatus } from '../utils/drive';

import { version } from '../../package.json';
import { Contact, Questions } from './Support';

import PasswordNudge from '../components/PasswordNudge';
import { BackupPassword } from '../components/BackupPassword';
const titles = {
  password: 'Backup password',
  faq: 'Frequently asked questions',
  contact: 'Contact support',
  appearance: 'Appearance',
  privacy: 'How your data is kept',
  backup: 'Save a backup',
  restore: 'Restore from a backup',
  reminders: 'Backup reminders',
  storage: 'Device storage',
  delete: 'Delete all data',
};
function Row({
  to,
  icon: Icon,
  detail,
}: {
  to: keyof typeof titles;
  icon: LucideIcon;
  detail: string;
}) {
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

function Storage() {
  const { session } = useApp();
  const [status, setStatus] = useState<
    'checking' | 'enabled' | 'available' | 'declined' | 'unknown'
  >('checking');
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
      {usage !== undefined && (
        <p>SpendHush uses about {Math.ceil(usage / 1024)} KB on this device.</p>
      )}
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
            <p role="alert">
              Your browser did not enable protection. Keep a backup of your records.
            </p>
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
  const { session, save, hidden } = useApp();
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
      hidden={hidden}
      restore={async (data) => {
        if (await save(data)) finish(true);
      }}
    />
  );
}
export default function SettingsPage() {
  const { session, preferences } = useApp();
  const { prefs } = session.entry;
  const navigate = useNavigate(),
    location = useLocation();
  const route = location.pathname.split('/')[2] as keyof typeof titles;
  const tab = Object.hasOwn(titles, route) && !(android && route === 'storage') ? route : undefined;
  const [needsPassword, setNeedsPassword] = useState(false);
  const [paused, setPaused] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  useEffect(() => {
    if (!android || tab) return;
    let active = true;
    async function refresh() {
      if (document.hidden) return;
      try {
        const status = await driveStatus();
        if (active) {
          setAutomatic(driveIsHealthy(status, Date.now()));
          setPaused(!!status.paused);
          setNeedsPassword(status.needsPassword);
        }
      } catch {
        if (active) setAutomatic(false);
      }
    }
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 15000);
    return () => {
      active = false;
      setNeedsPassword(false);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [tab]);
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
        <h1>{tab ? titles[tab] : 'Settings'}</h1>
      </header>
      {!tab && (
        <>
          {needsPassword && <PasswordNudge />}
          <section>
            <h2>Preferences</h2>
            <div className="rows">
              <Row to="appearance" icon={Palette} detail="Theme, text size and amounts" />
            </div>
          </section>
          <section>
            <h2>Backups</h2>
            <div className="rows">
              <Row
                to="backup"
                icon={Download}
                detail={
                  paused
                    ? 'Drive backups paused. Review your records.'
                    : automatic
                      ? 'Automatic Google Drive backup is on'
                      : android
                        ? 'Google Drive or a file on this device'
                        : last
                }
              />
              {android && !needsPassword && (
                <Row
                  to="password"
                  icon={KeyRound}
                  detail="Manage your password and recovery code"
                />
              )}
              <Row
                to="restore"
                icon={Upload}
                detail={android ? 'Google Drive or a saved file' : 'Use a file you saved earlier'}
              />
              {!automatic && (
                <Row
                  to="reminders"
                  icon={Bell}
                  detail={prefs.reminder ? 'Every ' + prefs.reminder + ' days' : 'Off'}
                />
              )}
            </div>
          </section>
          <section>
            <h2>{android ? 'Manage data' : 'On this device'}</h2>
            <div className="rows">
              {!android && (
                <Row to="storage" icon={HardDrive} detail="Check space and protect records" />
              )}
              <Row to="delete" icon={Trash2} detail="Remove records from this device" />
            </div>
          </section>
          <section>
            <h2>Help &amp; Support</h2>
            <div className="rows">
              <Row to="faq" icon={CircleHelp} detail="Backups, privacy and moving phones" />
              <Row to="contact" icon={Mail} detail="Ask a question or report a problem" />
            </div>
          </section>
          <footer>
            <Link to="/settings/privacy" state={{ settings: true }}>
              <ShieldCheck size={17} />
              How SpendHush handles your data
            </Link>
            <small>SpendHush v{version}</small>
          </footer>
        </>
      )}

      {tab === 'faq' && <Questions />}
      {tab === 'contact' && <Contact />}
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
            Always hide amounts when opening SpendHush
          </label>
          <p>
            Use the eye button to show or hide amounts. Amounts are visible when editing or
            repeating an expense.
          </p>
        </>
      )}
      {tab === 'privacy' && <Privacy />}
      {tab === 'storage' && <Storage />}
      {tab === 'password' && android && <BackupPassword />}
      {tab === 'backup' && <Backup />}
      {tab === 'delete' && <Delete />}
      {tab === 'restore' && <RestoreSettings />}
      {tab === 'reminders' && (
        <>
          <p>
            SpendHush can remind you on the Home screen to save a backup. You choose when to save
            the file.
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
            Your first reminder appears after a week if you have expenses. You will only see
            reminders inside SpendHush.
          </p>
        </>
      )}
    </div>
  );
}
