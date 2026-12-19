import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

const address = 'spendhush.support@gmail.com';

test('help works offline and the draft contains only app information', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await context.setOffline(true);
  await page.locator('[href="/settings/faq"]').click();
  await expect(page.locator('summary')).toHaveCount(6);
  await page.getByText(/Why hasn't my automatic backup/).click();
  await expect(page.getByText(/available in the Android app/)).toBeVisible();
  await page.getByText('Still need help? Contact support').click();
  await expect(page.getByText(address, { exact: true })).toBeVisible();
  const link = await page.getByRole('link', { name: 'Open email app' }).getAttribute('href');
  const draft = new URL(link!);
  expect(draft.protocol).toBe('mailto:');
  expect(draft.pathname).toBe(address);
  expect([...draft.searchParams.keys()]).toEqual(['subject', 'body']);
  expect(draft.searchParams.get('subject')).toBe('SpendHush support');
  expect(draft.searchParams.get('body')).toBe(
    'Please describe what happened here.\r\n\r\nSpendHush ' + version + ' (web)',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Frequently asked questions' })).toBeVisible();
});

test('Android with no email app offers a copyable address', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      androidBridge: {},
      Capacitor: {
        PluginHeaders: [
          { name: 'SpendHushSupport', methods: [{ name: 'compose', rtype: 'promise' }] },
        ],
        async nativePromise(name: string, method: string) {
          if (name === 'SpendHushSupport' && method === 'compose')
            throw new Error('No mail client');
          return { connected: false };
        },
      },
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => sessionStorage.setItem('copied', value) },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByLabel('Backup password', { exact: true }).fill('test password 1');
  await page.getByLabel('Confirm backup password').fill('test password 1');
  await page.getByText('Get recovery code').click();
  await page.getByText('I saved my code').click();
  await page.getByText('Maybe later').click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('[href="/settings/contact"]').click();
  await page.getByRole('link', { name: 'Open email app' }).click();
  await expect(page.getByText(/Could not open an email app/)).toBeVisible();
  await page.getByRole('button', { name: 'Copy email address' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(address);
});

test('download page and privacy policy route support to email', async ({ page }) => {
  for (const path of ['/download/', '/download/privacy.html']) {
    await page.goto(path);
    await expect(
      page.getByRole('link', { name: path.endsWith('/') ? 'Contact support' : address }),
    ).toHaveAttribute('href', /^mailto:spendhush\.support@gmail\.com(\?|$)/);
    await expect(page.locator('a[href*="github.com"]')).toHaveCount(0);
  }
});

test('product page offers the current Android release only', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/download/');
  await expect(page.locator('nav a')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Privacy', exact: true })).toBeVisible();
  await expect(page.locator('a[href="/"]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download for Android' })).toHaveAttribute(
    'href',
    '/download/SpendHush-' + version + '.apk',
  );
});
