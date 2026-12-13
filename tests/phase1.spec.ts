import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const local = 'local test phrase 123',
  backup = 'backup test phrase 456';
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
async function start(p: Page) {
  await p.goto('/');
  await click(p, 'Continue without an app lock');
  await expect(p.locator('.fab')).toBeVisible();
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
  p.once('dialog', (d) => d.accept());
  await p.goBack();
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
  await setting(p, 'protection');
  await p.getByRole('link', { name: /Use a password/ }).click();
  await p.getByLabel('New app password').fill(local);
  await p.getByLabel('Confirm app password').fill(local);
  await click(p, 'Save app password');
  await expect(p.getByText('App password saved.')).toBeVisible();
  const raw = await stored(p);
  expect(raw).not.toContain('Sample receipt');
  expect(raw).not.toContain(local);
  expect(JSON.parse(raw).box.ciphertext).toBeTruthy();
  await click(p, 'Lock now');
  await p.getByLabel('App password', { exact: true }).fill('wrong');
  await click(p, 'Unlock');
  await expect(p.getByRole('alert')).toBeVisible();
  await p.getByLabel('App password', { exact: true }).fill(local);
  await click(p, 'Unlock');
  await click(p, 'Back');
  await p.locator('[href="/settings/backup"]').click();
  await p.getByLabel('Backup password', { exact: true }).fill(backup);
  await p.getByLabel('Confirm backup password').fill(backup);
  const downloaded = p.waitForEvent('download');
  await click(p, 'Download backup');
  const file = await downloaded;
  const path = await file.path();
  expect(await readFile(path, 'utf8')).not.toContain('Sample receipt');
  const other = await browser.newPage();
  await other.goto('http://127.0.0.1:4329/');
  await click(other, 'Restore from backup');
  await other.locator('input[type=file]').setInputFiles({
    name: 'backup.spendwise',
    mimeType: 'application/octet-stream',
    buffer: await readFile(path),
  });
  await click(other, 'Review backup');
  await other.getByLabel('Backup password').fill('wrong');
  await click(other, 'Unlock backup');
  await expect(other.getByRole('alert')).toBeVisible();
  await other.getByLabel('Backup password').fill(backup);
  await click(other, 'Unlock backup');
  await other.getByLabel('New app password').fill(local);
  await other.getByLabel('Confirm app password').fill(local);
  await click(other, 'Restore data');
  await expect(other.getByText('Sample receipt')).toBeVisible();
  expect(await stored(other)).not.toContain('Sample receipt');
  await setting(other, 'delete');
  await other.getByLabel('Current app password').fill(local);
  await other.getByLabel('Type DELETE to confirm').fill('DELETE');
  await click(other, 'Delete all data');
  await expect(other.getByText('Continue without an app lock')).toBeVisible();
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
    await click(p, 'Review backup');
  };
  await upload({ ...b, expenses: [{}] });
  await expect(p.getByRole('alert')).toBeVisible();
  expect(await stored(p)).toBe(before);
  await upload(b);

  await click(p, 'Restore data');
  await expect(p.getByText('Restore complete')).toBeVisible();
  await expect.poll(async () => JSON.parse(await stored(p)).rev).not.toEqual(JSON.parse(before).rev);
  expect(JSON.parse(await stored(p)).plain.expenses.length).toEqual(10001);
});

test('PIN and immediate background lock', async ({ page: p }) => {
  await start(p);
  await setting(p, 'protection');
  await p.getByRole('link', { name: /Use a PIN/ }).click();
  await p.getByLabel('New PIN').fill('123456');
  await p.getByLabel('Confirm PIN').fill('123456');
  await click(p, 'Save PIN');
  await expect(p.getByText('PIN saved.')).toBeVisible();
  await p.locator('select').last().selectOption('0');
  await expect.poll(async () => JSON.parse(await stored(p)).prefs.timeout).toBe(0);
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(p.getByText('SpendWise is locked')).toBeVisible();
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
test('first record can be encrypted from onboarding', async ({ page: p }) => {
  await p.goto('/');
  await click(p, 'Set an app password');
  await p.getByLabel('New app password').fill(local);
  await p.getByLabel('Confirm app password').fill(local);
  await click(p, 'Save app password');
  await add(p);
  expect(await stored(p)).not.toContain('Sample receipt');
  await p.reload();
  await expect(p.getByText('SpendWise is locked')).toBeVisible();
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
