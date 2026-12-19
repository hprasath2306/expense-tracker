import { prepareKey, encryptWithKey, encryptBackup, decryptBackup } from '../src/utils/crypto';
import { test, expect } from '@playwright/test';

test('Android stages only encrypted data, restores on web and stops on disconnect', async ({
  page: p,
  browser,
}) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await expect(p.getByText(/Moving from another phone/)).toBeVisible();
  await button('Get started').click();
  await button('Get recovery code').click();
  await expect(p.getByRole('alert')).toContainText('12 characters');
  await p.getByLabel('Backup password', { exact: true }).fill('test backup password');
  await p.getByLabel('Confirm backup password').fill('different password');
  await button('Get recovery code').click();
  await expect(p.getByRole('alert')).toContainText('Entries do not match');
  const secret = 'sample backup only';
  const code = await completeSetup(p, secret);
  const add = async (name: string) => {
    await p.locator('.fab').click();
    await p.locator('input[type=number]').fill('23');
    await p.locator('input[type=text]').fill(name);
    await p.locator('.btn-primary').click();
    await expect(p.getByText(name, { exact: true })).toBeVisible();
  };
  const settings = async () => {
    await button('Settings').click();
    await expect(p.locator('[href="/settings/storage"]')).toHaveCount(0);
    await expect(p.locator('[href="/settings/delete"]')).toBeVisible();
    await p.locator('[href="/settings/backup"]').click();
  };
  await add('Sample lunch');
  await settings();
  const local = p.getByRole('button', { name: /Local backup/ });
  const cloud = p.getByRole('button', { name: /Google Drive backup/ });
  await expect(local).toHaveAttribute('aria-expanded', 'false');
  await expect(cloud).toHaveAttribute('aria-expanded', 'false');
  await local.click();
  await expect(button('Download backup')).toBeVisible();
  await expect(p.locator('#backup-local select,input[type=password]')).toHaveCount(0);
  await cloud.click();
  await expect(local).toHaveAttribute('aria-expanded', 'false');
  await cloud.click();
  await expect(cloud).toHaveAttribute('aria-expanded', 'false');
  await cloud.click();
  await button('Connect Google Drive').click();
  const disconnect = button('Disconnect and stop backups');
  await expect(disconnect).toHaveCount(0);
  await button('Turn on daily backup').click();
  await expect(button('Back up now')).toBeVisible();
  await expect(p.locator('[href="/settings/restore"]')).toHaveCount(0);
  const schedule = p.locator('.drive-actions summary');
  await expect(schedule).toHaveText('Backup settings');
  const height = await schedule.evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(44);
  expect(height).toBeLessThanOrEqual(56);
  await expect(p.locator('.drive-backup')).toHaveCSS('border-bottom-width', '0px');
  await expect(p.locator('.backup-options > section:last-child')).toHaveCSS(
    'border-bottom-width',
    '0px',
  );
  const pending = () => p.evaluate(() => localStorage.getItem('pending')!);
  const initial = await pending();
  expect(JSON.parse(initial).version).toBe(2);
  expect(initial).not.toContain(code.replaceAll('-', ''));
  expect(JSON.parse(initial).app).toBe('spendwise-encrypted');
  expect(initial).not.toContain('Sample lunch');
  expect(initial).not.toContain(secret);
  expect(await p.evaluate(() => localStorage.getItem('now'))).toBe('true');
  const reminders = p.locator('[href="/settings/reminders"]');
  await button('Back').click();
  await expect(p.getByText('Automatic Google Drive backup is on')).toBeVisible();
  await expect(reminders).toHaveCount(0);
  await p.evaluate(() => localStorage.setItem('driveError', 'Reconnect Google Drive'));
  await p.reload();
  await expect(reminders).toBeVisible();
  await p.evaluate(() => localStorage.removeItem('driveError'));
  await p.goto('/');
  await add('Sample tea');
  await expect.poll(pending).not.toEqual(initial);
  const copy = await pending();
  expect(await p.evaluate(() => localStorage.getItem('now'))).toBe('false');
  const other = await browser.newPage();
  await other.goto('http://127.0.0.1:4329/');
  await other.getByText('Restore from backup').click();
  await other.locator('input[type=file]').setInputFiles({
    name: 'copy.spendwise',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(copy),
  });
  await other.getByText('View backup').click();
  await other.getByText('Use recovery code').click();
  await other
    .getByLabel('Recovery code', { exact: true })
    .fill(code.toLowerCase().replaceAll('-', ''));

  await other.getByText('View backup details').click();
  await expect(other.getByText(/2 expenses/)).toBeVisible();
  await other.close();
  await settings();
  await cloud.click();
  await p.getByText('Backup settings', { exact: true }).click();
  const saveSettings = button('Save backup settings');
  await expect(saveSettings).toHaveCount(0);
  await p.getByLabel('Older backups').selectOption('smart');
  await expect(saveSettings).toBeVisible();
  await p.getByLabel('Older backups').selectOption('all');
  await expect(saveSettings).toHaveCount(0);
  await p.getByLabel('Preferred time').fill('17:30');
  await expect(saveSettings).toBeVisible();
  await p.getByLabel('Preferred time').fill('06:00');
  await expect(saveSettings).toHaveCount(0);
  await p.getByLabel('Backup frequency').selectOption('weekly');
  await p.getByLabel('Preferred time').fill('19:15');
  await p.getByLabel('Older backups').selectOption('smart');
  await button('Save backup settings').click();
  await expect(p.getByText('Weekly \u00b7 19:15')).toBeVisible();
  await expect(saveSettings).toHaveCount(0);
  await p.getByLabel('Backup frequency').selectOption('manual');
  await expect(saveSettings).toBeVisible();
  await p.getByLabel('Backup frequency').selectOption('weekly');
  await expect(p.getByLabel('Older backups')).toHaveValue('smart');
  await expect(saveSettings).toHaveCount(0);
  await button('Back').click();

  await p.locator('[href="/settings/password"]').click();
  await expect(p.getByText('Password protection is active')).toBeVisible();
  await expect(p.locator('input[type=password]')).toHaveCount(0);
  await button('Forgot password?').click();
  await expect(p.getByRole('alert')).toContainText('Verification cancelled');
  await expect(p.locator('input[type=password]')).toHaveCount(0);
  await button('Change backup password').click();
  await p.getByLabel('Current backup password').fill(secret);
  await p.getByLabel('New backup password').fill('new password sample');
  await p.getByLabel('Confirm backup password').fill('new password sample');
  await button('Get recovery code').click();
  await button('I saved my code').click();
  await expect(p.getByRole('alert')).toContainText('Password unchanged');
  expect(await pending()).toBe(copy);
  await button('Back').click();
  await p.locator('[href="/settings/restore"]').click();
  await button('View Google Drive backups').click();
  await p
    .getByRole('button', { name: /View backup/ })
    .filter({ has: p.locator('small') })
    .click();
  await p.getByLabel('Backup password', { exact: true }).fill('wrong password');
  await button('View backup details').click();
  await expect(p.getByRole('alert')).toHaveText(
    "Couldn't open this backup. Please check your password and try again.",
  );
  await expect(button('Restore backup')).toHaveCount(0);
  await button('View backup details').click();
  await expect(p.getByRole('alert')).toContainText('try another backup');

  await p.getByLabel('Backup password', { exact: true }).fill(secret);
  await button('View backup details').click();
  await expect(p.getByText(/2 expenses/).first()).toBeVisible();
  await expect(p.locator('.backup-preview strong')).toHaveText('\u20b946');
  expect(await p.evaluate(() => localStorage.getItem('protected'))).toBeNull();
  expect(await pending()).toBe(copy);
  await button('Restore backup').click();
  await expect(p.getByText('Restore complete')).toBeVisible();
  expect(await p.evaluate(() => localStorage.getItem('protected'))).toBe('yes');
  await p.goto('/');
  await expect(p.getByText('Sample lunch', { exact: true })).toBeVisible();
  await expect.poll(pending).not.toEqual(copy);
  const restored = await pending();

  await settings();
  await cloud.click();
  await p.getByText('Backup settings', { exact: true }).click();
  await p.getByLabel('Backup frequency').selectOption('manual');
  await expect(p.getByLabel('Older backups')).toHaveCount(0);
  await button('Save backup settings').click();
  await expect(p.getByText('Manual backups', { exact: true })).toBeVisible();
  await p.goto('/');
  await add('Manual mode change');
  await settings();
  await cloud.click();
  await expect(button('Back up now')).toBeVisible();
  expect(await pending()).toEqual(restored);
  await p.evaluate(() => localStorage.setItem('paused', '1'));
  await p.reload();
  await cloud.click();
  await button('Review and resume').click();
  await button('Stay paused').click();
  expect(await pending()).toEqual(restored);
  await button('Review and resume').click();
  await button('Resume backups').click();
  await expect.poll(pending).not.toEqual(restored);
  const resumed = await pending();
  await disconnect.click();
  await button('Keep backups on').click();
  await expect(button('Back up now')).toBeVisible();
  await disconnect.click();
  await button('Disconnect').click();
  await expect(button('Connect Google Drive')).toBeVisible();
  await button('Back').click();
  await expect(reminders).toBeVisible();
  await p.goto('/');
  await add('After disconnect');
  expect(await pending()).toBe(resumed);
});

async function mockAndroid(p: import('@playwright/test').Page) {
  await p.addInitScript(() => {
    const methods = [
      'status',
      'saveFile',
      'connect',
      'disconnect',
      'configure',
      'history',
      'download',
      'protectRestore',
      'stage',
      'verifyMigration',
      'verifyDevice',
      'pendingBackup',
    ].map((name) => ({
      name,
      rtype: 'promise',
    }));
    Object.assign(window, {
      androidBridge: {},
      Capacitor: {
        PluginHeaders: [{ name: 'SpendWiseDrive', methods }],
        async nativePromise(
          _plugin: string,
          method: string,
          data: {
            contents: string;
            encrypted: string;
            revision: string;
            now: boolean;
            resume: boolean;
          },
        ) {
          if (method === 'saveFile') localStorage.setItem('export', data.contents);
          if (method === 'verifyMigration') {
            if (!localStorage.getItem('online')) throw new Error('Password unchanged.');
            localStorage.setItem('verified', data.encrypted);
          }
          if (method === 'verifyDevice' && !localStorage.getItem('unlock'))
            throw new Error('Verification cancelled.');
          if (method === 'connect') localStorage.setItem('connected', 'true');
          if (method === 'disconnect') localStorage.removeItem('connected');
          if (method === 'history')
            return { files: [{ id: 'example', date: '2026-12-01T06:00:00Z' }] };
          if (method === 'download' || method === 'pendingBackup')
            return { contents: localStorage.getItem('pending') };
          if (method === 'configure')
            localStorage.setItem('options', JSON.stringify({ ...data, scheduled: true }));
          if (method === 'protectRestore') localStorage.setItem('protected', 'yes');
          if (method === 'stage') {
            if (data.resume) localStorage.removeItem('paused');
            localStorage.setItem('pending', data.encrypted);
            localStorage.setItem('rev', data.revision);
            localStorage.setItem('now', String(data.now));
          }
          return {
            ...JSON.parse(localStorage.getItem('options') || '{}'),
            paused: !!localStorage.getItem('paused'),
            connected: !!localStorage.getItem('connected'),
            email: 'test@example.org',
            revision: localStorage.getItem('rev'),
            last: localStorage.getItem('rev') ? Date.now() : 0,
            error: localStorage.getItem('driveError') || '',
          };
        },
      },
    });
  });
}

test('existing Drive users keep their old setup until a new copy is verified', async ({
  page: p,
}) => {
  await mockAndroid(p);
  await p.goto('/');
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await seedExisting(p);
  await p.reload();
  await expect(button('View or export records')).toBeVisible();
  const old = 'previous test password';
  await p.evaluate(async (password) => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const base = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt'],
    );
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('SpendWiseBackup');
      request.onupgradeneeded = () => request.result.createObjectStore('keys');
      request.onsuccess = () => {
        const tx = request.result.transaction('keys', 'readwrite');
        tx.objectStore('keys').put({ key, salt: btoa(String.fromCharCode(...salt)) }, 'drive');
        tx.oncomplete = () => {
          request.result.close();
          resolve();
        };
        tx.onabort = () => reject(tx.error);
      };
    });
    localStorage.setItem('options', JSON.stringify({ mode: 'weekly', time: '19:15', smart: true }));
    localStorage.setItem('rev', 'old');
    localStorage.setItem('connected', 'true');
  }, old);
  await p.reload();
  const pending = () => p.evaluate(() => JSON.parse(localStorage.getItem('pending') || '{}'));
  await expect.poll(async () => (await pending()).version).toBe(1);
  await expect(p.locator('.fab')).toHaveCount(0);
  await expect(p.locator('input[type=password]')).toHaveCount(0);
  await button('Set up recovery').click();
  await p.getByLabel('Current backup password').fill(old);

  await button('Get recovery code').click();
  await button('I saved my code').click();
  await expect(p.getByRole('alert')).toContainText('Password unchanged');
  expect((await pending()).version).toBe(1);
  await p.evaluate(() => localStorage.setItem('online', 'yes'));
  await button('I saved my code').click();
  await expect(p.locator('.fab')).toBeVisible();
  const verified = await p.evaluate(() => JSON.parse(localStorage.getItem('verified')!));
  expect(verified.version).toBe(2);
  await button('Settings').click();
  await p.locator('[href="/settings/backup"]').click();
  await p.getByRole('button', { name: /Local backup/ }).click();
  await expect(button('Download backup')).toBeVisible();
  await expect(p.locator('input[type=password]')).toHaveCount(0);
  await p.getByRole('button', { name: /Google Drive backup/ }).click();
  await expect(p.getByText(/Weekly.*19:15/)).toBeVisible();
  await button('Back up now').click();
  await expect.poll(async () => (await pending()).salt).toBe(verified.salt);
});

test('protection overview survives reopening, code replacement and verified reset', async ({
  page: p,
}) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  const protection = p.getByText('Password protection is active');
  await p.goto('/');
  await button('Get started').click();
  const original = 'only for this test';
  const code = await completeSetup(p, original);
  await button('Settings').click();
  await p.locator('[href="/settings/password"]').click();
  await p.reload();
  await expect(protection).toBeVisible();
  await expect(p.locator('input[type=password]')).toHaveCount(0);
  await button('Recovery code').click();
  await expect(p.getByText(code)).toHaveCount(0);
  await p.getByLabel('Current backup password').fill('wrong');
  await button('Generate new code').click();
  await expect(p.getByRole('alert')).toContainText('check your password');
  await p.getByLabel('Current backup password').fill(original);
  await button('Generate new code').click();
  expect(await p.locator('.recovery-code').innerText()).not.toBe(code);
  await button('I saved my code').click();
  await expect(p.getByRole('status').filter({ hasText: 'Recovery code replaced' })).toBeVisible();
  await button('Change backup password').click();
  await p.getByLabel('Current backup password').fill(original);
  await button('Cancel').click();
  await button('Recovery code').click();
  await expect(p.getByLabel('Current backup password')).toHaveValue('');
  await p.getByLabel('Current backup password').fill(original);
  await button('Generate new code').click();
  await expect(button('I saved my code')).toBeVisible();
  await p.reload();
  await p.evaluate(() => localStorage.setItem('unlock', 'yes'));
  await button('Forgot password?').click();
  await expect(p.getByLabel('Current backup password')).toHaveCount(0);
  await p.getByLabel('New backup password').fill('changed test password');
  await p.getByLabel('Confirm backup password').fill('changed test password');
  await button('Get recovery code').click();
  await button('I saved my code').click();
  await expect(protection).toBeVisible();
  await button('Recovery code').click();
  await p.getByLabel('Current backup password').fill('changed test password');
  await button('Generate new code').click();
  await expect(button('I saved my code')).toBeVisible();
});

async function completeSetup(p: import('@playwright/test').Page, secret: string) {
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.getByLabel('Backup password', { exact: true }).fill(secret);
  await p.getByLabel('Confirm backup password').fill(secret);
  await button('Get recovery code').click();
  const code = await p.locator('.recovery-code').innerText();
  await button('I saved my code').click();
  await button('Maybe later').click();
  return code;
}
async function seedExisting(p: import('@playwright/test').Page) {
  await p.evaluate(() =>
    localStorage.setItem(
      'expense-tracker-expenses',
      JSON.stringify([
        {
          id: 'a',
          date: '2026-11-01',
          createdAt: '2026-11-01T10:00:00Z',
          description: 'Before update',
          categoryId: 'food',
          amount: 157,
        },
      ]),
    ),
  );
}
test('existing offline records are read-only and exportable until setup', async ({ page: p }) => {
  await mockAndroid(p);
  await p.goto('/');
  await seedExisting(p);
  await p.reload();
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await button('View or export records').click();
  await expect(p.getByText(/Before update/)).toHaveText('Before update \u20b9157');
  await expect(p.locator('.fab')).toHaveCount(0);
  await p.getByText('Save an encrypted copy').click();
  await p.getByLabel('Backup password', { exact: true }).fill('emergency export');
  await p.getByLabel('Confirm backup password').fill('emergency export');
  await button('Download backup').click();
  await expect
    .poll(() => p.evaluate(() => JSON.parse(localStorage.getItem('export') || '{}').version))
    .toBe(1);
  await p.reload();
  await expect(button('View or export records')).toBeVisible();
  await completeSetup(p, 'offline test password');
  await p.reload();
  await expect(p.locator('.fab')).toBeVisible();
  await button('Categories').click();
  const sort = p.getByLabel('Sort categories');
  for (const colorScheme of ['light', 'dark'] as const) {
    await p.emulateMedia({ colorScheme });
    await expect(sort).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await sort.selectOption('name');
    await expect(sort).toHaveValue('name');
    await sort.selectOption('total');
  }
});

const exampleBackup = {
  app: 'spendwise',
  version: 1,
  exportedAt: '2026-11-01T10:00:00.000Z',
  expenses: [
    {
      id: 'a',
      description: 'Old phone lunch',
      categoryId: 'food',
      amount: 125,
      date: '2026-11-01',
      createdAt: '2026-11-01T10:00:00.000Z',
    },
  ],
  categories: [
    { id: 'food', name: 'Food', icon: 'UtensilsCrossed', color: '#333333', isDefault: true },
  ],
  budgets: [],
};
const prior = 'old phone password';
for (const source of ['file', 'drive', 'code', 'json', 'short'] as const) {
  test('fresh restore via ' + source + ' requires a fresh recovery code', async ({ page: p }) => {
    await mockAndroid(p);
    const button = (name: string) => p.getByRole('button', { name, exact: true });
    const old = await prepareKey(prior);
    const file =
      source === 'json'
        ? exampleBackup
        : source === 'short'
          ? await encryptBackup(exampleBackup, 'tiny')
          : source === 'file'
            ? await encryptBackup(exampleBackup, prior)
            : await encryptWithKey(exampleBackup, old.material);
    await p.goto('/');
    const open = async () => {
      await button('Restore from backup').click();
      if (source === 'drive') {
        await p.evaluate((value) => localStorage.setItem('pending', value), JSON.stringify(file));
        await button('View Google Drive backups').click();
        await p.locator('.history-row').click();
      } else {
        await p.locator('input[type=file]').setInputFiles({
          name: 'prior.spendwise',
          mimeType: 'application/octet-stream',
          buffer: Buffer.from(JSON.stringify(file)),
        });
        await button('View backup').click();
      }
      if (source === 'code') await button('Use recovery code').click();
      if (source !== 'json') {
        await p
          .getByLabel(source === 'code' ? 'Recovery code' : 'Backup password', { exact: true })
          .fill(source === 'code' ? old.code : source === 'short' ? 'tiny' : prior);
        await button('View backup details').click();
      }
      await expect(p.locator('.backup-preview')).toContainText('1 expense');
      await button('Restore backup').click();
    };
    await open();
    const reuse = source === 'file' || source === 'drive';
    const password = reuse ? prior : 'new phone password';
    if (!reuse) {
      await p.getByLabel('Backup password', { exact: true }).fill(password);
      await p.getByLabel('Confirm backup password').fill(password);
      await button('Get recovery code').click();
    }
    if (source === 'file') {
      await expect(p.locator('.recovery-code')).toBeVisible();
      await p.reload();
      await expect(button('Get started')).toBeVisible();
      await open();
    }
    const fresh = await p.locator('.recovery-code').innerText();
    expect(fresh).not.toBe(old.code);
    await expect(p.locator('.fab')).toHaveCount(0);
    await button('I saved my code').click();
    await button('Maybe later').click();
    await p.reload();
    await button('Settings').click();
    await p.locator('[href="/settings/backup"]').click();
    await p.getByRole('button', { name: /Local backup/ }).click();
    await button('Download backup').click();
    await expect(p.getByRole('status').filter({ hasText: 'Downloads' })).toBeVisible();
    const result = await p.evaluate(() => JSON.parse(localStorage.getItem('export')!));
    expect((await decryptBackup(result, password)).expenses).toEqual(exampleBackup.expenses);
    expect((await decryptBackup(result, fresh, true)).expenses).toEqual(exampleBackup.expenses);
    expect(await p.evaluate(() => localStorage.getItem('rev'))).toBeNull();
  });
}

test('optional Drive setup waits for the first expense', async ({ page: p }) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await button('Get started').click();
  await p.getByLabel('Backup password', { exact: true }).fill(prior);
  await p.getByLabel('Confirm backup password').fill(prior);
  await button('Get recovery code').click();
  await button('I saved my code').click();
  await button('Set up Google Drive backup').click();
  await button('Connect Google Drive').click();
  await button('Turn on daily backup').click();
  await expect(p.getByText(/first backup will start/)).toBeVisible();
  await button('Continue to Home').click();
  expect(await p.evaluate(() => localStorage.getItem('pending'))).toBeNull();
  await p.reload();
  await p.locator('.fab').click();
  await p.locator('input[type=number]').fill('187');
  await p.locator('.btn-primary').click();
  await expect.poll(() => p.evaluate(() => localStorage.getItem('pending'))).not.toBeNull();
});

test('a restore inside Settings leaves the existing password and recovery code in place', async ({
  page: p,
}) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await button('Get started').click();
  const secret = 'password on this device';
  const code = await completeSetup(p, secret);
  await button('Settings').click();
  await p.locator('[href="/settings/restore"]').click();
  const old = await encryptBackup(exampleBackup, prior);
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'old.spendwise',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(JSON.stringify(old)),
    });
  await button('View backup').click();
  await p.getByLabel('Backup password', { exact: true }).fill(prior);
  await button('View backup details').click();
  await button('Restore backup').click();
  await expect(p.getByText('Restore complete')).toBeVisible();
  await button('Back').click();
  await p.locator('[href="/settings/backup"]').click();
  await p.getByRole('button', { name: /Local backup/ }).click();
  await button('Download backup').click();
  await expect(p.getByText(/Check your Downloads/)).toBeVisible();
  const result = await p.evaluate(() => JSON.parse(localStorage.getItem('export')!));
  expect((await decryptBackup(result, secret)).expenses).toEqual(exampleBackup.expenses);
  expect((await decryptBackup(result, code, true)).expenses).toEqual(exampleBackup.expenses);
  await expect(decryptBackup(result, prior)).rejects.toThrow();
});
