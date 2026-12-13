// Run with the previous release's dist directory as the first argument.
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const serve = (outDir) =>
  preview({
    build: { outDir: resolve(outDir) },
    preview: { host: '127.0.0.1', port: 4396, strictPort: true },
  });
const b = await chromium.launch({ channel: process.env.PW_CHANNEL });
let server;
async function stop() {
  await new Promise((r) => {
    server.httpServer.close(r);
    server.httpServer.closeAllConnections();
  });
}
async function read(p) {
  return p.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('SpendWise');
        request.onsuccess = () => {
          const db = request.result;
          const get = db.transaction('vault').objectStore('vault').get('current');
          get.onsuccess = () => {
            resolve(get.result);
            db.close();
          };
        };
      }),
  );
}
try {
  server = await serve(process.argv[2]);
  const url = server.resolvedUrls.local[0],
    cases = [];
  for (const mode of ['off', 'pin', 'encrypted']) {
    const c = await b.newContext({ viewport: { width: 375, height: 780 }, isMobile: true });
    const p = await c.newPage();
    await p.goto(url);
    const oldScript = await p.locator('script[type=module]').getAttribute('src');
    const rows = Array.from({ length: 1000 }, (_, i) => ({
      id: 'row' + i,
      date: '2026-06-15',
      amount: 50.01,
      description: 'Old expense ' + i,
      categoryId: 'food',
      createdAt: '2026-06-15T12:00:00Z',
    }));
    await p.evaluate((rows) => {
      localStorage.setItem('expense-tracker-expenses', JSON.stringify(rows));
      localStorage.setItem(
        'expense-tracker-budgets',
        JSON.stringify([{ month: '2026-06', amount: 45678 }]),
      );
    }, rows);
    await p.reload();
    await p.locator('.fab').waitFor();
    const initial = await read(p);
    assert.deepEqual(initial.plain.expenses, rows);
    const secret = mode === 'pin' ? '105672' : 'test only password';
    if (mode !== 'off') {
      await p.goto(url + 'settings/protection');
      await p.getByRole('link', { name: mode === 'pin' ? /Use a PIN/ : /Use a password/ }).click();
      for (const f of await p.locator('input[type=password]').all()) await f.fill(secret);
      await p.locator('.btn-primary').click();
      await p.getByRole('status').waitFor();
    }
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    const before = await read(p);
    assert.equal(before.mode, mode);
    cases.push({ c, p, mode, secret, before, initial, oldScript });
  }
  await stop();
  server = await serve('dist');
  for (const { c, p, mode, secret, before, initial, oldScript } of cases) {
    await p
      .evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        await reg.update();
      })
      .catch(() => {});
    // Service worker updates may swap in the new shell on the next navigation.
    for (let i = 0; i < 10; i++) {
      await p.waitForTimeout(500);
      await p.goto(url);
      if ((await p.locator('script[type=module]').getAttribute('src')) !== oldScript) break;
    }
    assert.notEqual(await p.locator('script[type=module]').getAttribute('src'), oldScript);

    if (mode !== 'off') {
      await p.locator('input[type=password]').fill(secret);
      await p.getByRole('button', { name: 'Unlock' }).click();
    }
    await p.getByRole('button', { name: 'Yesterday', exact: true }).first().waitFor();
    assert.deepEqual(await read(p), before);
    await p.goto(url + 'settings/backup');
    if ((await p.getByRole('button', { name: 'Unlock' }).count()) || mode !== 'off') {
      await p.locator('input[type=password]').fill(secret);
      await p.getByRole('button', { name: 'Unlock' }).click();
    }
    await p.locator('select').selectOption('json');
    const download = p.waitForEvent('download');
    await p.getByRole('button', { name: 'Download backup' }).click();
    const text = await (await download).createReadStream();
    let raw = '';
    text.setEncoding('utf8');
    for await (const chunk of text) raw += chunk;
    const { expenses, categories, budgets } = JSON.parse(raw);
    assert.deepEqual({ expenses, categories, budgets }, initial.plain);
    console.log(mode, 'unchanged snapshot on upgrade and exact ledger export verified');
    await c.close();
  }
} finally {
  await b.close();
  if (server?.httpServer.listening) await stop();
}
