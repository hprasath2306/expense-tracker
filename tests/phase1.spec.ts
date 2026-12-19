import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const local = 'local test phrase 123',
  backup = 'backup test phrase 456';
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
async function start(p: Page) {
  await p.goto('/');
  await click(p, 'Get started');
  await expect(p.locator('.fab')).toBeVisible();
}
// Earlier installations must still unlock without exposing setup to new users.
async function legacyLock(p: Page, mode: 'pin' | 'encrypted', password: string) {
  const entry = JSON.parse(await stored(p));
  const { random, derive, seal } = await import('../src/utils/crypto');
  const salt = random();
  entry.mode = mode;
  entry.prefs.timeout = 0;
  entry.box = await seal(
    mode === 'pin' ? 'verified' : entry.plain,
    await derive(password, salt),
    salt,
    mode === 'pin' ? 'pin' : 'ledger',
  );
  if (mode === 'encrypted') delete entry.plain;
  await p.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('SpendWise');
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('vault', 'readwrite');
          tx.objectStore('vault').put(value, 'current');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    entry,
  );
  await p.reload();
}
async function add(p: Page) {
  await p.locator('.fab').click();
  await p.locator('input[type=number]').fill('157.86');
  await p.locator('input[type=text]').fill('Sample receipt');
  await p.locator('.btn-primary').click();
  await expect(p.locator('.modal')).toHaveCount(0);
  await expect(p.getByText('Sample receipt')).toBeVisible();
}
async function setting(p: Page, key: string) {
  await click(p, 'Settings');
  await p.locator('[href="/settings/' + key + '"]').click();
}
async function stored(p: Page) {
  return p.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const r = indexedDB.open('SpendWise');
        r.onsuccess = () => {
          const db = r.result;
          const get = db.transaction('vault').objectStore('vault').get('current');
          get.onsuccess = () => {
            resolve(JSON.stringify(get.result));
            db.close();
          };
          get.onerror = () => reject(get.error);
        };
      }),
  );
}
test('offline add, local assets, category and modal Back', async ({ page: p, context }) => {
  const hosts = new Set<string>();
  p.on('request', (r) => hosts.add(new URL(r.url()).hostname));
  await start(p);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await p.reload();
  await add(p);
  await p.reload();
  await expect(p.getByText('Sample receipt')).toBeVisible();
  await click(p, 'Categories');
  await click(p, 'Add');
  await p.locator('.modal input').fill('Trips');
  await p.goBack();
  await click(p, 'Discard changes');
  await expect(p.locator('.modal')).toHaveCount(0);
  await p.goBack();
  await expect(p.locator('.summary-card')).toBeVisible();
  await click(p, 'Analytics');
  await expect(p.locator('.plot')).toBeVisible();
  await expect(p.locator('.breakdown .record')).toHaveCount(1);
  expect([...hosts]).toEqual(['127.0.0.1']);
});
test('encrypted ledger and portable backup, unlock and reset', async ({ page: p, browser }) => {
  await start(p);
  await add(p);
  await legacyLock(p, 'encrypted', local);
  const raw = await stored(p);
  expect(raw).not.toContain('Sample receipt');
  expect(raw).not.toContain(local);
  expect(JSON.parse(raw).box.ciphertext).toBeTruthy();

  await p.getByLabel('App password', { exact: true }).fill('wrong');
  await click(p, 'Unlock');
  await expect(p.getByRole('alert')).toBeVisible();
  await p.getByLabel('App password', { exact: true }).fill(local);
  await click(p, 'Unlock');
  await setting(p, 'backup');
  await p.getByLabel('Backup password', { exact: true }).fill(backup);
  await p.getByLabel('Confirm backup password').fill(backup);
  const downloaded = p.waitForEvent('download');
  await click(p, 'Download backup');
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/[.]spendwise$/);
  const path = await file.path();
  expect(JSON.parse(await readFile(path, 'utf8')).app).toBe('spendwise-encrypted');
  expect(await readFile(path, 'utf8')).not.toContain('Sample receipt');
  const other = await browser.newPage();
  await other.goto('http://127.0.0.1:4329/');
  await click(other, 'Restore from backup');
  await other.locator('input[type=file]').setInputFiles({
    name: 'backup.spendwise',
    mimeType: 'application/octet-stream',
    buffer: await readFile(path),
  });
  await click(other, 'View backup');
  await other.getByLabel('Backup password').fill('wrong');
  await click(other, 'View backup details');
  await expect(other.getByRole('alert')).toBeVisible();
  await other.getByLabel('Backup password').fill(backup);
  await click(other, 'View backup details');
  await expect(other.locator('.backup-preview strong')).toHaveText('\u20b9157.86');
  await expect(other.getByLabel('New app password')).toHaveCount(0);
  await click(other, 'Restore backup');
  await expect(other.getByText('Sample receipt')).toBeVisible();
  expect(JSON.parse(await stored(other)).plain.expenses[0].description).toBe('Sample receipt');
  await setting(other, 'delete');

  await other.getByLabel('Type DELETE to confirm').fill('DELETE');
  await click(other, 'Delete all data');
  await expect(other.getByText('Get started')).toBeVisible();
  await other.close();
});
test('malformed legacy data survives a failed migration', async ({ page: p }) => {
  await p.goto('/');
  await p.evaluate(() => localStorage.setItem('expense-tracker-expenses', '[broken'));
  await p.reload();
  await expect(p.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(await p.evaluate(() => localStorage.getItem('expense-tracker-expenses'))).toBe('[broken');
});
test('large legacy ledger, invalid import and merge', async ({ page: p }) => {
  await p.goto('/');
  await p.evaluate(() =>
    localStorage.setItem(
      'expense-tracker-expenses',
      JSON.stringify(
        Array.from({ length: 10000 }, (_, i) => ({
          id: 'a' + i,
          date: '2001-03-14',
          amount: 10,
          description: 'Example',
          categoryId: 'food',
          createdAt: '2001-03-14T00:00:00Z',
        })),
      ),
    ),
  );
  await p.reload();
  await expect(p.locator('.fab')).toBeVisible();
  expect(await p.evaluate(() => localStorage.getItem('expense-tracker-expenses'))).toBeNull();
  await add(p);
  await setting(p, 'restore');
  const before = await stored(p);
  const b = {
    app: 'spendwise',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...JSON.parse(before).plain,
  };
  const upload = async (data: unknown) => {
    await p.locator('input[type=file]').setInputFiles({
      name: 'old.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await click(p, 'View backup');
  };
  await upload({ ...b, expenses: [{}] });
  await expect(p.getByRole('alert')).toBeVisible();
  expect(await stored(p)).toBe(before);
  await upload(b);
  await expect(p.locator('.backup-preview strong')).toHaveText('\u20b91,00,157.86');
  expect(await stored(p)).toBe(before);

  await click(p, 'Restore backup');
  await expect(p.getByText('Restore complete')).toBeVisible();
  await expect
    .poll(async () => JSON.parse(await stored(p)).rev)
    .not.toEqual(JSON.parse(before).rev);
  expect(JSON.parse(await stored(p)).plain.expenses.length).toEqual(10001);
});

test('PIN and immediate background lock', async ({ page: p }) => {
  await start(p);
  await legacyLock(p, 'pin', '123456');
  await p.getByLabel('Six-digit PIN').fill('123456');
  await click(p, 'Unlock');
  await expect(p.locator('.fab')).toBeVisible();
  await click(p, 'Settings');
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(p.getByText('SpendHush is locked')).toBeVisible();
  await p.goBack();
  await expect(p.locator('.bottom-nav')).toHaveCount(0);
  await p.getByLabel('Six-digit PIN').fill('123456');
  await click(p, 'Unlock');
  await expect(p.locator('.bottom-nav')).toBeVisible();
});
test('stale save preserves the form and newer data', async ({ page: p, context }) => {
  await start(p);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('.fab')).toBeVisible();
  await add(p);
  await other.locator('.fab').click();
  await other.locator('input[type=number]').fill('823');
  await other.locator('.btn-primary').click();
  await expect(other.getByRole('alert')).toContainText('another tab');
  await expect(other.locator('input[type=number]')).toHaveValue('823');
  expect(JSON.parse(await stored(other)).plain.expenses[0].amount).toBe(157.86);
});
test('no lock setup on first launch, settings or the old route', async ({ page: p }) => {
  await start(p);
  await click(p, 'Settings');
  await expect(p.locator('[href="/settings/protection"]')).toHaveCount(0);
  await p.goto('/settings/protection');
  await expect(p.getByRole('link', { name: /^Appearance/ })).toBeVisible();
  await expect(p.getByText(/app lock|app password|use a pin/i)).toHaveCount(0);
});

test('reminder snoozes and respects Never', async ({ page: p }) => {
  await start(p);
  await add(p);
  const now = Date.now();
  await p.clock.setFixedTime(new Date(now + 8 * 86400000));
  await p.reload();
  await click(p, 'Remind later');
  await expect(p.locator('.remind')).toHaveCount(0);
  await p.clock.setFixedTime(new Date(now + 16 * 86400000));
  await p.reload();
  await expect(p.locator('.remind')).toBeVisible();
  await setting(p, 'reminders');
  await p.locator('select').selectOption('0');
  await expect.poll(async () => JSON.parse(await stored(p)).prefs.reminder).toBe(0);
  await p.goto('/');
  await expect(p.locator('.fab')).toBeVisible();
  await expect(p.locator('.remind')).toHaveCount(0);
});

test('local protection handles refusal, approval and reopening settings', async ({ page: p }) => {
  await start(p);
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'storage', { value: {}, configurable: true });
    let requests = 0;
    navigator.storage.persisted = async () => requests >= 2;
    navigator.storage.persist = async () => ++requests >= 2;
  });
  await setting(p, 'storage');
  await expect(p.getByText('Protect local data')).toBeVisible();
  await click(p, 'Enable protection');
  await expect(p.getByRole('alert')).toContainText('did not enable protection');
  await click(p, 'Enable protection');
  const enabled = p.getByText('Local data protection enabled');
  await expect(enabled).toBeVisible();
  await expect(p.getByText('Enable protection')).toHaveCount(0);
  await click(p, 'Back');
  await p.locator('[href="/settings/storage"]').click();
  await expect(enabled).toBeVisible();
  await expect(p.getByText('Enable protection')).toHaveCount(0);
});

test('hidden amounts stay private when previewing a saved file', async ({ page: p }) => {
  await start(p);
  await add(p);
  await click(p, 'Hide amounts');
  await setting(p, 'restore');
  const before = await stored(p);
  const backup = {
    ...JSON.parse(before).plain,
    app: 'spendwise',
    version: 1,
    exportedAt: new Date().toISOString(),
  };
  await p.locator('input[type=file]').setInputFiles({
    name: 'saved.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await click(p, 'View backup');
  await expect(p.locator('.backup-preview strong')).toHaveText('\u20b9 \u2022\u2022\u2022\u2022');
  await click(p, 'Choose another backup');
  expect(await stored(p)).toEqual(before);
});
