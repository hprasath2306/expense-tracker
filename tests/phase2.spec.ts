import { test, expect, type Page } from '@playwright/test';
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
const example = [
  ['2026-07-01', 'Lunch', 'food', 20.1],
  ['2026-06-30', 'Petrol', 'transport', 45.55],
  ['2026-06-30', 'Dosa', 'food', 23.1],
  ['2026-06-15', 'Tea', 'food', 10.1],
  ['2026-06-15', 'Petrol refill', 'transport', 65.5],
  ['2026-06-01', 'Breakfast', 'food', 40.1],
  ['2024-02-29', 'Leap day', 'food', 120],
  ['2026-07-02', 'Later', 'food', 150],
];
async function setup(p: Page) {
  await p.clock.setFixedTime(new Date('2026-07-01T09:00:00Z'));
  await p.goto('/');
  await p.evaluate(
    (rows) =>
      localStorage.setItem(
        'expense-tracker-expenses',
        JSON.stringify(
          rows.map(([date, description, categoryId, amount], i) => ({
            id: 'a' + i,
            date,
            description,
            categoryId,
            amount,
            createdAt: date + 'T10:00:00.000Z',
          })),
        ),
      ),
    example,
  );
  await p.reload();
  await expect(p.locator('.summary-card')).toBeVisible();
}
test('yesterday across months, specific past date, leap year and range', async ({ page: p }) => {
  await setup(p);
  await click(p, 'Yesterday');
  await expect(p.locator('.record')).toHaveCount(2);
  await expect(p.locator('.summary-card strong')).toHaveText('₹68.65');
  await click(p, 'Previous day');
  await expect(p.getByText('No expenses on 29 Jun 2026')).toBeVisible();
  await click(p, 'Choose dates');
  await click(p, '15 Jun 2026');
  await expect(p.locator('.record')).toHaveCount(2);
  await expect(p.getByText('Tea', { exact: true })).toBeVisible();
  await click(p, 'Choose dates');
  await p.getByLabel('Jump to month').fill('2024-02');
  await click(p, '29 Feb 2024');
  await expect(p.getByText('Leap day')).toBeVisible();
  await click(p, 'Next day');
  await expect(p.getByText('No expenses on 1 Mar 2024')).toBeVisible();
  await click(p, 'Choose dates');
  await click(p, 'Date range');
  await p.getByLabel('From', { exact: true }).fill('2026-06-15');
  await expect(p.getByRole('button', { name: 'View expenses' })).toBeDisabled();
  await p.getByLabel('To', { exact: true }).fill('2026-06-30');
  await click(p, 'View expenses');
  await expect(p.locator('.record')).toHaveCount(4);
  await expect(p.locator('.summary-card strong')).toHaveText('₹144.25');
});
test('search across months, combined filters and sorting', async ({ page: p }) => {
  await setup(p);
  await click(p, 'Search expenses');
  await click(p, 'Choose dates');
  await click(p, 'Last month');
  await p.getByLabel('Search records').fill('petrol');
  await expect(p.locator('.result-total strong')).toHaveText('₹111.05');
  await click(p, 'Filters');
  await p.getByLabel('Minimum').fill('50');
  await expect(p.locator('.record')).toHaveCount(1);
  await click(p, 'Clear filters');
  await p.getByLabel('Search records').fill('');
  await p.getByLabel('Sort expenses').selectOption('high');
  await expect(p.locator('.record').first()).toContainText('Petrol refill');
  await click(p, 'Food & Dining');
  await expect(p.locator('.record')).toHaveCount(3);
  await click(p, 'Transport');
  await expect(p.locator('.record')).toHaveCount(5);
  await p.getByLabel('Maximum').fill('11');
  await expect(p.locator('.record')).toHaveCount(1);
  await click(p, 'Close search');
  await expect(p.locator('.record')).toHaveCount(5);
});
test('past day entry, save another, edit, repeat, undo and reload', async ({ page: p }) => {
  await setup(p);
  await click(p, 'Yesterday');
  await click(p, 'Add expense');
  await expect(p.getByLabel('Expense date')).toHaveValue('2026-06-30');
  await p.getByLabel('Amount', { exact: true }).fill('0.1');
  await p.getByPlaceholder('What did you spend on?').fill('First');
  await click(p, 'Save and add another');
  await expect(p.getByRole('status')).toBeVisible();
  await p.getByLabel('Amount', { exact: true }).fill('0.20');
  await p.getByPlaceholder('What did you spend on?').fill('Second');
  await click(p, 'Save expense');
  await expect(p.locator('.summary-card strong')).toHaveText('₹68.95');
  await p.getByText('First', { exact: true }).click();
  await click(p, 'Edit expense');
  await p.getByLabel('Amount', { exact: true }).fill('2');
  await click(p, 'Save expense');
  await expect(p.locator('.summary-card strong')).toHaveText('₹70.85');
  await p.getByText('First', { exact: true }).click();
  await click(p, 'Repeat expense');
  await expect(p.getByLabel('Expense date')).toHaveValue('2026-07-01');
  await click(p, 'Save expense');
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await click(p, 'Today');
  await p.getByText('First', { exact: true }).click();
  await click(p, 'Delete expense');
  await expect(p.getByText('First', { exact: true })).toHaveCount(0);
  await click(p, 'Undo');
  await expect(p.getByText('First', { exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByText('First', { exact: true })).toBeVisible();
});
test('analytics excludes future, compares through matching day, links to details', async ({
  page: p,
}) => {
  await setup(p);
  await click(p, 'Analytics');
  await expect(p.locator('.numbers strong')).toHaveText('₹20.10');
  await expect(p.locator('.numbers')).toContainText('₹20 less');
  await click(p, 'Previous month');
  await expect(p.locator('.facts')).toContainText('₹6.15');
  await p.locator('.plot button').nth(14).click();
  await expect(p.locator('.record')).toHaveCount(2);
  await click(p, 'Back');
  await expect(p.locator('.calendar-title')).toContainText('June 2026');
  await p.locator('.breakdown .record').filter({ hasText: 'Transport' }).click();
  await expect(p.locator('.result-total strong')).toHaveText('₹111.05');
  await click(p, 'Back');
  await click(p, 'Year');
  await expect(p.locator('.plot button')).toHaveCount(7);
  await click(p, 'All');
  await expect(p.locator('.plot button')).toHaveCount(2);
});
test('hide, restore and move a category without losing history', async ({ page: p }) => {
  await setup(p);
  await click(p, 'Categories');
  await click(p, 'Edit Food & Dining');
  await click(p, 'Hide when adding expenses');
  await expect(p.getByText(/Hidden/)).toBeVisible();
  await click(p, 'Add expense');
  await click(p, 'All categories');
  await expect(p.locator('.chips')).not.toContainText('Food & Dining');
  await click(p, 'Close');
  await click(p, 'Edit Food & Dining');
  await click(p, 'Show when adding expenses');
  await click(p, 'Edit Food & Dining');
  await p.getByText('Delete category', { exact: true }).click();
  await expect(p.getByRole('button', { name: /Move expenses/ })).toBeDisabled();
  await p.locator('.manage select').selectOption('groceries');
  await p.getByRole('button', { name: /Move expenses/ }).click();
  await click(p, 'Move and delete');
  await expect(p.locator('.modal')).toHaveCount(0);
  await p.locator('.record').filter({ hasText: 'Groceries' }).click();
  await expect(p.locator('.record')).toHaveCount(2);
  await click(p, 'Back');
  await click(p, 'Home');
  await click(p, 'Choose dates');
  await click(p, 'All expenses');
  await expect(p.locator('.record')).toHaveCount(example.length);
});
test('Normal text follows the browser default and fits narrow screens', async ({ page: p }) => {
  await setup(p);
  await expect(p.locator('meta[name="text-scale"]')).toHaveAttribute('content', 'scale');
  await p.setViewportSize({ width: 320, height: 700 });
  for (const size of [16, 20, 24]) {
    // Simulate different browser defaults without overriding author styles.
    await p.evaluate((px) => {
      const style = document.createElement('style');
      style.textContent = `@layer browser { html { font-size: ${px}px } }`;
      document.head.append(style);
    }, size);
    await expect(p.locator('.record-name b').first()).toHaveCSS('font-size', size * 0.875 + 'px');
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test('hidden amounts and appearance persist across tabs and reload', async ({ page: p }) => {
  await setup(p);
  await click(p, 'Hide amounts');
  for (const name of ['Home', 'Analytics', 'Categories']) {
    if (name !== 'Home') await click(p, name);
    await expect(p.locator('.record').first()).toBeVisible();
    await expect(p.locator('main')).not.toContainText(/₹[0-9]/);
  }
  await p.reload();
  await expect(p.getByRole('button', { name: 'Show amounts' })).toBeVisible();
  await click(p, 'Settings');
  await p.locator('[href="/settings/appearance"]').click();
  await p.getByLabel('App theme').selectOption('dark');
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark');
  await p.getByLabel('Text size').selectOption('extra');
  await expect(p.locator('html')).toHaveAttribute('data-size', 'extra');
  await p.getByLabel(/Always hide/).click();
  await expect(p.getByLabel(/Always hide/)).toBeChecked();
  await click(p, 'Back');
  await click(p, 'Home');
  await click(p, 'Show amounts');
  await expect(p.locator('.summary-card strong')).toHaveText('₹170.10');
  await p.reload();
  await expect(p.locator('.summary-card strong')).toHaveText('₹ ••••');
  await expect(p.locator('html')).toHaveAttribute('data-size', 'extra');
  await p.setViewportSize({ width: 320, height: 640 });
  for (const section of ['Home', 'Categories', 'Analytics', 'Settings']) {
    await click(p, section);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test('empty first launch, create and rename category, cancel an edit', async ({ page: p }) => {
  await p.goto('/');
  await click(p, 'Continue without an app lock');
  await expect(p.getByText('No expenses here yet')).toBeVisible();
  await click(p, 'Categories');
  await click(p, 'Add');
  await p.getByLabel('Category name').fill('Newspapers');
  await click(p, 'Add Category');
  await click(p, 'Edit Newspapers');
  await p.getByLabel('Category name').fill('Books');
  await click(p, 'Update');
  await p.getByLabel('Search categories').fill('Books');
  await expect(p.locator('.cat-line')).toHaveCount(1);
  await click(p, 'Home');
  await click(p, 'Add expense');
  await p.getByLabel('Amount', { exact: true }).fill('55.45');
  await click(p, 'All categories');
  await click(p, 'Books');
  await p.goBack();
  await click(p, 'Keep editing');
  await expect(p.getByLabel('Amount', { exact: true })).toHaveValue('55.45');
  await click(p, 'Save expense');
  await expect(p.locator('.record')).toContainText('Books');
  await p.reload();
  await expect(p.locator('.record')).toContainText('55.45');
});
test('week and year boundaries and current month from a past date', async ({ page: p }) => {
  await setup(p);
  await click(p, 'Choose dates');
  await click(p, 'This week');
  await expect(p.locator('.record')).toHaveCount(4);
  await click(p, 'Previous week');
  await expect(p.locator('.record')).toHaveCount(0);
  await click(p, 'Choose dates');
  await click(p, 'This year');
  await click(p, 'Previous year');
  await click(p, 'Previous year');
  await expect(p.locator('.record')).toHaveCount(1);
  await click(p, 'Month');
  await expect(p.locator('.record')).toHaveCount(2);
  await click(p, 'Previous month');
  await expect(p.locator('.record')).toHaveCount(5);
});
test('an interrupted database write leaves the existing records and form intact', async ({
  page: p,
}) => {
  await setup(p);
  await click(p, 'Add expense');
  await p.getByLabel('Amount', { exact: true }).fill('121');
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = put;
      const result = put.apply(this, args);
      this.transaction.abort();
      return result;
    };
  });
  await click(p, 'Save expense');
  await expect(p.getByRole('alert')).toContainText('Could not save');
  await expect(p.getByLabel('Amount', { exact: true })).toHaveValue('121');
  await p.reload();
  await expect(p.locator('.record')).toHaveCount(2);
  await expect(p.locator('.summary-card strong')).toContainText('170.10');
});
test('show more keeps totals on large histories and search finds older records', async ({ page: p }) => {
  await p.goto('/');
  await p.evaluate(() =>
    localStorage.setItem(
      'expense-tracker-expenses',
      JSON.stringify(
        Array.from({ length: 502 }, (_, i) => ({
          id: 'row' + i,
          date: '2026-01-01',
          amount: 0.01,
          description: 'Item ' + i,
          categoryId: 'food',
          createdAt: '2026-01-01T11:00:00.000Z',
        })),
      ),
    ),
  );
  await p.reload();
  await click(p, 'Choose dates');
  await click(p, 'All expenses');
  await expect(p.locator('.record')).toHaveCount(40);
  await expect(p.locator('.summary-card strong')).toContainText('5.02');
  await click(p, 'Show more expenses');
  await expect(p.locator('.record')).toHaveCount(80);
  await click(p, 'Search expenses');
  await p.getByLabel('Search records').fill('Item 501');
  await expect(p.locator('.record')).toHaveCount(1);
});

test('SpendWise discard dialog preserves drafts on Back and Escape', async ({ page: p }) => {
  await setup(p);
  await click(p, 'Add expense');
  const amount = p.getByLabel('Amount', { exact: true });
  await amount.fill('25');
  const question = p.getByRole('dialog', { name: 'Discard unsaved changes?' });
  await click(p, 'Close');
  await expect(question).toContainText('SpendWise');
  await p.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(amount).toHaveValue('25');
  await p.goBack();
  await expect(question).toBeVisible();
  await p.goBack();
  await expect(question).toHaveCount(0);
  await expect(amount).toHaveValue('25');
  await click(p, 'Close');
  await click(p, 'Discard changes');
  await expect(p.locator('.modal')).toHaveCount(0);
  await expect(p.locator('.record')).toHaveCount(2);
});
test('system bars follow the phone and explicit app theme overrides', async ({ page: p }) => {
  await p.emulateMedia({ colorScheme: 'dark' });
  await setup(p);
  const color = () =>
    p.evaluate(
      () =>
        Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')).find(
          (m) => matchMedia(m.media).matches,
        )?.content,
    );
  await expect.poll(color).toBe('#171820');
  await p.emulateMedia({ colorScheme: 'light' });
  await expect.poll(color).toBe('#ffffff');
  await click(p, 'Settings');
  await p.locator('[href="/settings/appearance"]').click();
  await p.getByLabel('App theme').selectOption('dark');
  await expect.poll(color).toBe('#171820');
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.getByLabel('App theme').selectOption('light');
  await expect.poll(color).toBe('#ffffff');
  await p.reload();
  await expect.poll(color).toBe('#ffffff');
});
