import { useState } from 'react';
import { drive, type DriveFile } from '../utils/android';
import { Task, Secret } from './Privacy';
import { decryptBackup } from '../utils/crypto';
import { readBackup, check } from '../utils/storage';

export default function DriveHistory({
  preview,
}: {
  preview: (data: ReturnType<typeof readBackup>) => void;
}) {
  const [files, list] = useState<DriveFile[]>();
  const [canLeave, allowLeave] = useState(false);
  const [email, account] = useState('');
  const [selected, select] = useState<string>();
  const [useCode, toggleCode] = useState(false);
  const [password, edit] = useState('');
  const [encrypted, protect] = useState<string>();
  const [loading, wait] = useState(false);
  const [error, report] = useState('');
  const [limit, more] = useState(8);
  return (
    <div className="stack history">
      <Task
        secondary
        label={files ? 'Refresh backup history' : 'View Google Drive backups'}
        run={async () => {
          const current = await drive.status();
          const status =
            !current.connected || current.error.startsWith('Reconnect')
              ? await drive.connect()
              : current;
          account(status.email);
          allowLeave(!status.revision);
          select(undefined);
          edit('');
          list(undefined);
          const { files } = await drive.history();
          list(files.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)));
        }}
      />
      {email && <p>{email}</p>}
      {canLeave && (
        <Task
          secondary
          label="Disconnect this account"
          run={async () => {
            if ((await drive.status()).revision)
              throw new Error('Manage your active backups in Settings.');
            await drive.disconnect();
            account('');
            select(undefined);
            list(undefined);
            edit('');
            allowLeave(false);
          }}
        />
      )}
      {files &&
        (files.length === 0 ? (
          <p>No backups found in this account. You can still choose a file below.</p>
        ) : (
          <>
            <h2>Backup history</h2>
            <p>
              Choose a backup to check its dates and total. Viewing it will not change your records.
            </p>
            {files.slice(0, limit).map((file) => (
              <div className="history-item" key={file.id}>
                <button
                  className="history-row"
                  type="button"
                  aria-expanded={selected === file.id}
                  disabled={loading}
                  onClick={async () => {
                    toggleCode(false);
                    edit('');
                    protect(undefined);
                    report('');
                    if (selected === file.id && !error) return select(undefined);
                    select(file.id);
                    wait(true);
                    try {
                      const { contents } = await drive.download({ id: file.id });
                      const data = JSON.parse(contents);
                      if (data?.app === 'spendwise-encrypted') protect(contents);
                      else preview(readBackup(data));
                    } catch {
                      report(
                        'Could not open this backup. Check your connection or try another copy.',
                      );
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  <span>
                    {new Date(file.date).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                    <small>{new Date(file.date).toLocaleTimeString()}</small>
                  </span>
                  {selected !== file.id
                    ? 'View backup'
                    : loading
                      ? 'Opening...'
                      : error
                        ? 'Retry'
                        : 'Close'}
                </button>
                {selected === file.id && error && <p role="alert">{error}</p>}
                {selected === file.id && encrypted && (
                  <Task
                    label="View backup details"
                    retryHint="If you still can't open it, try another backup."
                    run={async () => {
                      check(
                        password,
                        useCode
                          ? 'Enter your recovery code.'
                          : 'Enter the password for this backup.',
                      );
                      preview(
                        readBackup(await decryptBackup(JSON.parse(encrypted), password, useCode)),
                      );
                      edit('');
                    }}
                  >
                    <Secret
                      label={useCode ? 'Recovery code' : 'Backup password'}
                      value={password}
                      set={edit}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        toggleCode(!useCode);
                        edit('');
                      }}
                    >
                      {useCode ? 'Use password' : 'Use recovery code'}
                    </button>
                  </Task>
                )}
              </div>
            ))}
            {limit < files.length && (
              <button className="link" onClick={() => more(limit + 12)}>
                Show older backups
              </button>
            )}
          </>
        ))}
    </div>
  );
}
