import { android, drive } from './android';
export { android, drive } from './android';
import Dexie, { type Table } from 'dexie';
import type { Session } from './database';
import { type BackupKey, decryptBackup, encryptWithKey, verifyPassword } from './crypto';
import { check } from './storage';

const vault = new Dexie('SpendWiseBackup') as Dexie & {
  keys: Table<BackupKey, string>;
};
vault.version(1).stores({ keys: '' });
export function commonKey() {
  return vault.keys.get('common');
}
export async function driveStatus() {
  const status = await drive.status();
  const shared = !!(await commonKey());
  return {
    ...status,
    shared,
    enabled:
      status.connected &&
      (!!status.revision || status.scheduled) &&
      (shared || !!(await vault.keys.get('drive'))),
  };
}

// An unchanged ledger can have an old upload date and still be fully backed up.
export function driveIsHealthy(status: Awaited<ReturnType<typeof driveStatus>>, now: number) {
  return (
    status.enabled &&
    !status.paused &&
    status.mode !== 'manual' &&
    !status.error &&
    status.last > 0 &&
    (status.uploaded === status.revision ||
      now - status.last <
        (status.mode === 'monthly'
          ? 32
          : status.mode === 'weekly'
            ? 8
            : status.mode === 'three'
              ? 4
              : 2) *
          86400000)
  );
}

// Serialise changes so a slower encryption cannot replace a more recent snapshot.
let pending = Promise.resolve();
function enqueue(task: () => Promise<void>) {
  const result = pending.then(task);
  pending = result.catch(() => {});
  return result;
}
export async function disconnectDrive(erase = false) {
  if (!android) return;
  await enqueue(async () => {
    await drive.disconnect();
    if (erase) await vault.keys.clear();
    else await vault.keys.delete('drive');
  });
}
export function snapshot(session: Session, now = false, resume = false) {
  if (!android) return Promise.resolve();
  return enqueue(async () => {
    const status = await drive.status();
    if (!status.connected) return;
    if (now) check(session.data.expenses.length, 'Add or restore expenses before backing up.');
    if (!now && !status.revision && !status.scheduled) return;
    const material = (await commonKey()) ?? (await vault.keys.get('drive'));
    if (now) check(material, 'Set up a backup password first.');
    if (!material) return;
    if (status.paused && !resume) return;
    const count = session.data.expenses.length;
    if (!count) {
      if (status.revision)
        await drive.stage({
          revision: session.entry.rev,
          count,
          resume: false,
          now: false,
        });
      return;
    }
    const revision = session.entry.rev;
    if (
      !now &&
      (status.mode === 'manual' || (revision === status.revision && status.hasCount !== false))
    )
      return;
    const encrypted = await encodeSnapshot(session, material);
    await drive.stage({ encrypted, revision, count, resume, now });
  });
}
async function encodeSnapshot(session: Session, material: BackupKey) {
  return JSON.stringify(
    await encryptWithKey(
      { ...session.data, app: 'spendwise', version: 1, exportedAt: new Date().toISOString() },
      material,
    ),
  );
}
// A fresh restore spans two IndexedDB databases. Only adopt the staged key
// after the matching ledger commit succeeds, including after process death.
export async function stageInitial(revision: string, material: BackupKey) {
  await vault.keys.put(material, 'initial:' + revision);
}
export async function resumeInitial(revision: string) {
  return vault.transaction('rw', vault.keys, async () => {
    const id = 'initial:' + revision;
    const material = await vault.keys.get(id);
    if (material) {
      await vault.keys.put(material, 'common');
      await vault.keys.delete('drive');
    }
    await vault.keys.where(':id').startsWith('initial:').delete();
    return !!(await vault.keys.get('common'))?.wrappers;
  });
}
export async function checkCurrent(password: string) {
  const saved = await commonKey();
  if (saved?.wrappers) await verifyPassword(saved.wrappers.passwordBox, password);
  else await decryptBackup(JSON.parse((await drive.pendingBackup()).contents), password);
}
export function activate(session: Session, material: BackupKey) {
  return enqueue(async () => {
    const status = await drive.status();
    if (status.connected && status.revision) {
      check(
        !status.paused && session.data.expenses.length,
        'Review your records and resume Drive backups before changing your password.',
      );
      await drive.verifyMigration({
        encrypted: await encodeSnapshot(session, material),
        count: session.data.expenses.length,
      });
    }
    await vault.transaction('rw', vault.keys, async () => {
      await vault.keys.put(material, 'common');
      await vault.keys.delete('drive');
    });
  });
}
