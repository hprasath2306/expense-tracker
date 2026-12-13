import { test, expect } from '@playwright/test';

test('Android stages only encrypted data, restores on web and stops on disconnect', async ({
  page: p,
  browser,
}) => {
  await p.addInitScript(() => {
    const methods = ['status', 'connect', 'disconnect', 'stage'].map((name) => ({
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
          data: { encrypted: string; revision: string; now: boolean },
        ) {
          if (method === 'connect') localStorage.setItem('connected', 'true');
          if (method === 'disconnect') localStorage.removeItem('connected');
          if (method === 'stage') {
            localStorage.setItem('pending', data.encrypted);
            localStorage.setItem('rev', data.revision);
            localStorage.setItem('now', String(data.now));
          }
          return {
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
  const button = (name: string) => p.getByRole('button', { name, exact: true });
  await p.goto('/');
  await expect(p.getByText(/Moving from another phone/)).toBeVisible();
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
  await cloud.click();
  await expect(button('Download backup')).toHaveCount(0);
  await expect(local).toHaveAttribute('aria-expanded', 'false');
  await cloud.click();
  await expect(cloud).toHaveAttribute('aria-expanded', 'false');
  await cloud.click();
  await button('Connect Google Drive').click();
  const disconnect = button('Disconnect and stop backups');
  await expect(disconnect).toHaveCount(0);
  await p.getByLabel('Drive backup password', { exact: true }).fill('short');
  await button('Turn on daily backup').click();
  await expect(p.getByRole('alert')).toContainText('12 characters');
  await expect(disconnect).toHaveCount(0);
  const secret = 'sample backup only';
  await p.getByLabel('Drive backup password', { exact: true }).fill(secret);
  await p.getByLabel('Confirm Drive backup password').fill(secret);
  await button('Turn on daily backup').click();
  await expect(button('Back up now')).toBeVisible();
  const pending = () => p.evaluate(() => localStorage.getItem('pending')!);
  const initial = await pending();
  expect(JSON.parse(initial).app).toBe('spendwise-encrypted');
  expect(initial).not.toContain('Sample lunch');
  expect(initial).not.toContain(secret);
  expect(await p.evaluate(() => localStorage.getItem('now'))).toBe('true');
  const reminders = p.locator('[href="/settings/reminders"]');
  await button('Back').click();
  await expect(p.getByText('Daily Google Drive backup is on')).toBeVisible();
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
  await other.getByText('Review backup').click();
  await other.getByLabel('Backup password').fill(secret);
  await other.getByText('Unlock backup').click();
  await expect(other.getByText(/2 expenses/)).toBeVisible();
  await other.close();
  await settings();
  await cloud.click();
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
  expect(await pending()).toBe(copy);
});
