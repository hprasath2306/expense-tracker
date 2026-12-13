import { ask } from '../utils/confirm';
import { confirmSecret } from '../utils/storage';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { check, download, merge, readBackup, type Ledger } from '../utils/storage';
import { decryptBackup, encryptBackup } from '../utils/crypto';
import { Task, Secret } from '../components/Privacy';

export function Counts({ data }: { data: Ledger }) {
  return (
    <p>
      {[
        data.expenses.length === 1 ? '1 expense' : data.expenses.length + ' expenses',
        data.categories.length === 1 ? '1 category' : data.categories.length + ' categories',
        data.budgets.length === 0
          ? ''
          : data.budgets.length === 1
            ? '1 budget'
            : data.budgets.length + ' budgets',
      ]
        .filter(Boolean)
        .join(' \u00b7 ')}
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
      <p>A backup is a copy of your records. Save it somewhere you can reach if you lose this phone.</p>
      <Counts data={session.data} />
      <Task
        label="Download backup"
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
          Who can open the backup file?
          <select
            value={plain ? 'json' : 'protected'}
            onChange={(e) => {
              toggle(e.target.value === 'json');
              finish(false);
            }}
          >
            <option value="protected">Only someone with the password</option>
            <option value="json">Anyone with the file (JSON)</option>
          </select>
        </label>
        {plain ? (
          <p className="warn">
            This file has no password. Anyone who gets a copy can read all your expenses.
          </p>
        ) : (
          <>
            <p>
              Your app lock stays on this device. Choose a separate password of at least 12 characters
              for the file. You will need it to restore this backup.
            </p>
            <Secret label="Backup password" value={password} set={set} />
            <Secret label="Confirm backup password" value={again} set={repeat} />
          </>
        )}
      </Task>
      {done && (
        <p role="status">
          Check your Downloads folder or the location you chose. Make sure the file is there before
          deleting anything.
        </p>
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
            Choose your backup file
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
          {encrypted ? (
            <>
              <p>Enter the password you chose when you saved this file.</p>
              <Secret label="Backup password" value={password} set={set} />
            </>
          ) : (
            <p>You can check the contents before changing any records.</p>
          )}
        </Task>
      ) : (
        <>
          <h2>Backup preview</h2>
          <p>Saved on {new Date(preview.exportedAt).toLocaleString()}</p>
          <Counts data={preview} />
          {!!dates?.length && (
            <p>
              {dates[0]} to {dates.at(-1)}
            </p>
          )}
          {combined && local && (
            <>
              <label>
                What should happen to your current records?
                <select
                  value={replace ? 'replace' : 'merge'}
                  onChange={(e) => choose(e.target.value === 'replace')}
                >
                  <option value="merge">Keep my records and add new ones</option>
                  <option value="replace">Replace everything with this backup</option>
                </select>
              </label>
              {!replace && (
                <p>
                  {combined.data.expenses.length - local.expenses.length} new expenses will be added.
                  Your current records will stay as they are.{' '}
                  {combined.conflicts > 0 &&
                    'If an entry has changed, the copy on this device will be kept.'}
                </p>
              )}
            </>
          )}
          {(replace || recovery) && (
            <p className="warn">
              This will erase your current records and put the contents of this file in their place.
            </p>
          )}
          <Task
            label="Restore data"
            run={async () => {
              if (!local && (encrypted || secret || again)) confirmSecret(secret, again);
              if (
                (replace || recovery) &&
                !(await ask('Replace all records on this device with the backup?', 'Replace records'))
              )
                return;
              await restore(combined && !replace ? combined.data : preview, secret);
            }}
          >
            {!local && (
              <>
                <p>
                  {encrypted
                    ? 'Choose a new app password to protect your records on this device. This will not change your backup password.'
                    : 'To lock the app, choose a password. Leave both fields empty to open the app without a password.'}{' '}
                  Use at least 12 characters and keep it safe.
                </p>
                <Secret label="New app password" value={secret} set={protect} />
                <Secret label="Confirm app password" value={again} set={repeat} />
              </>
            )}
          </Task>
        </>
      )}
    </>
  );
}
