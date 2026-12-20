import { android, drive } from './android';
export { android, drive } from './android';
import Dexie from 'dexie';
import type { Session } from './database';
import { check } from './storage';

export function backupFile(session: Session) {
  return { ...session.data, app: 'spendwise', version: 1, exportedAt: new Date().toISOString() };
}

export async function driveStatus() {
  const status = await drive.status();
  const enabled = status.connected && (!!status.revision || status.scheduled);
  return { ...status, enabled, needsConsent: enabled && !status.readable };
}

// An unchanged ledger can have an old upload date and still be fully backed up.
export function driveIsHealthy(status: Awaited<ReturnType<typeof driveStatus>>, now: number) {
  return (
    status.enabled &&
    !status.needsConsent &&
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

// Serialise changes so an earlier write cannot replace a more recent snapshot.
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
    if (erase) await Dexie.delete('SpendWiseBackup');
  });
}
export function snapshot(session: Session, now = false, resume = false) {
  if (!android) return Promise.resolve();
  return enqueue(async () => {
    const status = await drive.status();
    if (!status.connected) return;
    if (now) check(session.data.expenses.length, 'Add or restore expenses before backing up.');
    if (!now && !status.revision && !status.scheduled) return;
    if (!status.readable) {
      if (now) throw new Error('Confirm your Drive backup settings first.');
      return;
    }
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
    await drive.stage({
      contents: JSON.stringify(backupFile(session)),
      revision,
      count,
      resume,
      now,
    });
  });
}
