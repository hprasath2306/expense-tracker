import { prepareKey, encryptWithKey, encryptBackup } from '../src/utils/crypto';
import { test, expect } from '@playwright/test';

test('welcome subpages use a left-aligned Back icon and return to the welcome screen', async ({
  page,
}) => {
  await mockAndroid(page);
  await page.goto('/');
  for (const name of ['Learn about privacy', 'Restore from backup']) {
    await page.getByRole('button', { name, exact: true }).click();
    const back = page.getByRole('button', { name: 'Back', exact: true });
    await expect(back.locator('svg')).toBeVisible();
    await expect(back).toHaveText('');
    const position = await back.boundingBox();
    expect(position!.x).toBeLessThan(40);
    expect(position!.width).toBeGreaterThanOrEqual(44);
    await back.click();
    await expect(page.locator('.welcome-brand')).toBeVisible();
  }
});

test('Android stages readable backups, restores on web and stops on disconnect', async ({
  page: p,
  browser,
}) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await expect(p.getByText(/Moving from another phone/)).toBeVisible();
  await expect(p.locator('.gate > .welcome-brand:first-child')).toBeVisible();
  await button('Get started').click();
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
  expect(JSON.parse(initial)).toMatchObject({ version: 1, app: 'spendwise' });
  expect(initial).toContain('Sample lunch');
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

  await expect(p.locator('[href="/settings/password"]')).toHaveCount(0);
  await p.locator('[href="/settings/restore"]').click();
  await button('View Google Drive backups').click();
  await p
    .getByRole('button', { name: /View backup/ })
    .filter({ has: p.locator('small') })
    .click();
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
            mode: string;
            revision: string;
            now: boolean;
            resume: boolean;
          },
        ) {
          if (method === 'saveFile') localStorage.setItem('export', data.contents);
          if (method === 'connect') localStorage.setItem('connected', 'true');
          if (method === 'disconnect') localStorage.removeItem('connected');
          if (method === 'history')
            return { files: [{ id: 'example', date: '2026-12-01T06:00:00Z' }] };
          if (method === 'download') return { contents: localStorage.getItem('pending') };
          if (method === 'configure')
            localStorage.setItem(
              'options',
              JSON.stringify({ ...data, readable: true, scheduled: data.mode !== 'manual' }),
            );
          if (method === 'protectRestore') localStorage.setItem('protected', 'yes');
          if (method === 'stage') {
            if (data.resume) localStorage.removeItem('paused');
            localStorage.setItem('pending', data.contents);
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

test('existing users can edit offline before opting into readable Drive backups', async ({
  page: p,
}) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await button('Get started').click();
  await expect(p.locator('.fab')).toBeVisible();
  await p.evaluate(() => {
    localStorage.setItem('connected', 'true');
    localStorage.setItem('rev', 'old');
    localStorage.setItem('pending', 'previous');
    localStorage.setItem(
      'options',
      JSON.stringify({ mode: 'weekly', scheduled: true, time: '10:15', smart: true }),
    );
  });
  await p.reload();
  await p.locator('.fab').click();
  await p.locator('input[type=number]').fill('187');
  await p.locator('.btn-primary').click();
  await p.getByText('Review Google Drive backup').click();
  await p.getByRole('button', { name: /Google Drive backup/ }).click();
  const pending = () => p.evaluate(() => localStorage.getItem('pending'));
  expect(await pending()).toBe('previous');
  await button('Allow backups without a password').click();
  await expect(p.getByText(/Weekly.*10:15/)).toBeVisible();
  await expect.poll(pending).toContain('187');
  await p.goto('/');
  await expect(p.getByText('Drive backups paused')).toHaveCount(0);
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
  test('fresh restore via ' + source + ' opens Home directly', async ({ page: p }) => {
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
    await expect(p.locator('.fab')).toBeVisible();
    await p.reload();
    await button('Settings').click();
    await p.locator('[href="/settings/backup"]').click();
    await p.getByRole('button', { name: /Local backup/ }).click();
    await button('Download backup').click();
    await expect(p.getByRole('status').filter({ hasText: 'Downloads' })).toBeVisible();
    const result = await p.evaluate(() => JSON.parse(localStorage.getItem('export')!));
    expect(result.expenses).toEqual(exampleBackup.expenses);
    expect(await p.evaluate(() => localStorage.getItem('rev'))).toBeNull();
  });
}

test('optional Drive setup waits for the first expense', async ({ page: p }) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await button('Get started').click();
  await button('Settings').click();
  await p.locator('[href="/settings/backup"]').click();
  await p.getByRole('button', { name: /Google Drive backup/ }).click();
  await button('Connect Google Drive').click();
  await button('Turn on daily backup').click();
  await expect(p.getByText(/first backup will start/)).toBeVisible();
  await p.goto('/');
  expect(await p.evaluate(() => localStorage.getItem('pending'))).toBeNull();
  await p.reload();
  await p.locator('.fab').click();
  await p.locator('input[type=number]').fill('187');
  await p.locator('.btn-primary').click();
  await expect.poll(() => p.evaluate(() => localStorage.getItem('pending'))).not.toBeNull();
});

test('a restore inside Settings keeps future exports password-free', async ({ page: p }) => {
  await mockAndroid(p);
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await button('Get started').click();
  await button('Settings').click();
  await p.locator('[href="/settings/restore"]').click();
  const old = await encryptBackup(exampleBackup, prior);
  await p.locator('input[type=file]').setInputFiles({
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
  expect(result.expenses).toEqual(exampleBackup.expenses);
});
