// Build dist first, then run with node tests/update.mjs.
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';
import assert from 'node:assert/strict';

const previous = 'node_modules/.sw-previous';
await build({ build: { outDir: previous, assetsDir: 'previous' } });
const serve = (outDir) =>
  preview({
    build: { outDir },
    preview: { host: '127.0.0.1', port: 4397, strictPort: true },
  });
const stop = (server) =>
  new Promise((resolve) => {
    server.httpServer.close(resolve);
    server.httpServer.closeAllConnections();
  });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
let server;
try {
  server = await serve(previous);
  const url = server.resolvedUrls.local[0];
  const context = await browser.newContext({ isMobile: true, viewport: { width: 375, height: 740 } });
  const editing = await context.newPage();
  await editing.goto(url);
  await editing.getByText('Continue without an app lock').click();
  await editing.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await editing.reload();
  await editing.locator('.fab').click();
  const amount = editing.locator('input[type=number]');
  await amount.fill('25');
  await stop(server);
  server = await serve('dist');
  const launch = await context.newPage();
  await launch.goto(url);
  await launch.locator('script[src^="/assets/"]').waitFor({ state: 'attached' });
  await launch.locator('.fab').waitFor();
  assert.equal(await amount.inputValue(), '25');
  assert.equal(await editing.locator('script[src^="/previous/"]').count(), 1);
  await context.setOffline(true);
  await launch.reload();
  await launch.locator('.fab').waitFor();
  assert.equal(await launch.locator('script[src^="/assets/"]').count(), 1);
  console.log('Automatic launch update, untouched draft and offline relaunch passed');
} finally {
  await browser.close();
  if (server?.httpServer.listening) await stop(server);
}
