import { confirmSecret } from '../utils/storage';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { check, download, merge, readBackup, type Ledger } from '../utils/storage';
import { decryptBackup, encryptBackup } from '../utils/crypto';
import { Task, Secret } from '../components/Privacy';

export function Counts({ data }: { data: Ledger }) {
  return (
    <p>
      {data.expenses.length} expenses · {data.categories.length} categories · {data.budgets.length}{' '}
      budgets
    </p>
  );
}
export function Backup() {
  const { session, preferences } = useApp();
  const [plain, toggle] = useState(false),
    [password, set] = useState(''),
    [again, repeat] = useState(''),
    [done, finish] = useState(false);
  return (
    <>
      <Counts data={session.data} />
      <Task
        label="Create backup"
        run={async () => {
          if (!plain) confirmSecret(password, again);
          const b = {
            ...session.data,
            app: 'spendwise',
            version: 1,
            exportedAt: new Date().toISOString(),
          };
          download(plain ? b : await encryptBackup(b, password), plain ? 'json' : 'spendwise');
          set('');
          repeat('');
          finish(true);
          await preferences({ last: Date.now(), snooze: 0 });
        }}
      >
        <label>
          Backup format
          <select
            value={plain ? 'json' : 'protected'}
            onChange={(e) => {
              toggle(e.target.value === 'json');
              finish(false);
            }}
          >
            <option value="protected">Encrypted · recommended</option>
            <option value="json">Readable JSON</option>
          </select>
        </label>
        {plain ? (
          <p className="warn">Anyone with this file can read your records.</p>
        ) : (
          <>
            <p>
              Choose a separate password of at least 12 characters. Save it somewhere safe. We cannot
              recover it.
            </p>
            <Secret label="Backup password" value={password} set={set} />
            <Secret label="Confirm backup password" value={again} set={repeat} />
          </>
        )}
      </Task>
      {done && (
        <p role="status">Download requested. Check that the file was saved before clearing data.</p>
      )}
    </>
  );
}
export function Restore({
  local,
  restore,
  recovery = false,
}: {
  local?: Ledger;
  restore: (data: Ledger, password: string) => Promise<void>;
  recovery?: boolean;
}) {
  const [file, select] = useState<File>();
  const [password, set] = useState(''),
    [encrypted, mark] = useState(false);
  const [preview, show] = useState<ReturnType<typeof readBackup>>();
  const [replace, choose] = useState(false);
  const [secret, protect] = useState(''),
    [again, repeat] = useState('');
  const combined = preview && local ? merge(local, preview) : undefined;
  const dates = preview?.expenses.map((x) => x.date).sort();
  return (
    <>
      {!preview ? (
        <Task
          label={encrypted ? 'Unlock backup' : 'Review backup'}
          run={async () => {
            check(file, 'Select a backup file.');
            let parsed;
            try {
              parsed = JSON.parse(await file.text());
            } catch {
              throw new Error('Cannot read this backup file.');
            }
            if (parsed?.app === 'spendwise-encrypted') {
              mark(true);
              if (!password) return;
              parsed = await decryptBackup(parsed, password);
            }
            show(readBackup(parsed));
            set('');
          }}
        >
          <label>
            SpendWise backup
            <input
              type="file"
              accept=".json,.spendwise,application/json,application/octet-stream"
              onChange={(e) => {
                select(e.target.files?.[0]);
                set('');
                mark(false);
              }}
            />
          </label>
          {encrypted && <Secret label="Backup password" value={password} set={set} />}
        </Task>
      ) : (
        <>
          <h2>Backup preview</h2>
          <p>Exported {new Date(preview.exportedAt).toLocaleString()}</p>
          <Counts data={preview} />
          {!!dates?.length && (
            <p>
              {dates[0]} to {dates.at(-1)}
            </p>
          )}
          {combined && local && (
            <>
              <label>
                Restore method
                <select
                  value={replace ? 'replace' : 'merge'}
                  onChange={(e) => choose(e.target.value === 'replace')}
                >
                  <option value="merge">Merge with existing</option>
                  <option value="replace">Replace all records</option>
                </select>
              </label>
              {!replace && (
                <p>
                  {combined.data.expenses.length - local.expenses.length} new expenses.{' '}
                  {combined.conflicts} conflicting records. Existing entries with matching IDs or budget
                  months are kept.
                </p>
              )}
            </>
          )}
          {(replace || recovery) && (
            <p className="warn">This replaces all current records. Save a backup first.</p>
          )}
          <Task
            label="Restore data"
            run={async () => {
              if (!local && (encrypted || secret || again)) confirmSecret(secret, again);
              if ((replace || recovery) && !window.confirm('Permanently replace all local records?'))
                return;
              await restore(combined && !replace ? combined.data : preview, secret);
            }}
          >
            {!local && (
              <>
                <p>
                  {encrypted
                    ? 'Set a new local password to keep these records encrypted.'
                    : 'Optional enhanced privacy. Leave both fields empty for unencrypted storage.'}{' '}
                  Use at least 12 characters and keep it safe.
                </p>
                <Secret label="New local password" value={secret} set={protect} />
                <Secret label="Confirm local password" value={again} set={repeat} />
              </>
            )}
          </Task>
        </>
      )}
    </>
  );
}
