import { android, drive } from './android';
export { android, drive } from './android';
import Dexie, { type Table } from 'dexie';
import type { Session } from './database';
import { derive, random, seal } from './crypto';
import { check } from './storage';

type Material = { key: CryptoKey; salt: string };
const vault = new Dexie('SpendWiseBackup') as Dexie & {
  keys: Table<Material, string>;
};
vault.version(1).stores({ keys: '' });
export async function driveStatus() {
  const status = await drive.status();
  return {
    ...status,
    enabled: status.connected && !!status.revision && !!(await vault.keys.get('drive')),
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
export async function disconnectDrive() {
  if (!android) return;
  await enqueue(async () => {
    await drive.disconnect();
    await vault.keys.clear();
  });
}
export function snapshot(session: Session, now = false, password?: string, resume = false) {
  if (!android) return Promise.resolve();
  return enqueue(async () => {
    const status = await drive.status();
    if (!status.connected) return;
    if (now) check(session.data.expenses.length, 'Add or restore expenses before backing up.');
    if (password) {
      const salt = random();
      const key = await derive(password, salt, ['encrypt']);
      await vault.keys.put({ key, salt }, 'drive');
    }
    const material = await vault.keys.get('drive');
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
    const payload = {
      ...session.data,
      app: 'spendwise',
      version: 1,
      exportedAt: new Date().toISOString(),
    };
    const box = await seal(payload, material.key, material.salt, 'backup');
    const encrypted = JSON.stringify({
      app: 'spendwise-encrypted',
      version: 1,
      ...box,
    });
    await drive.stage({ encrypted, revision, count, resume, now });
  });
}
