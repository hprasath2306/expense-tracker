// Keep the cached app usable while Workbox downloads the next release.
import { Capacitor } from '@capacitor/core';
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  const workers = navigator.serviceWorker;
  const returning = Boolean(workers.controller);
  if (returning) {
    // Once someone starts using this page, leave the update for the next launch.
    // This also protects forms outside the expense editor and pending writes.
    const refresh = () => location.reload();
    workers.addEventListener('controllerchange', refresh, { once: true });
    const defer = () => workers.removeEventListener('controllerchange', refresh);
    for (const event of ['pointerdown', 'keydown', 'input', 'click', 'wheel']) {
      window.addEventListener(event, defer, { capture: true, once: true, passive: true });
    }
  }

  async function check() {
    try {
      const registration = await workers.register('/sw.js', { updateViaCache: 'none' });
      if (returning && !registration.installing) await registration.update();
    } catch {
      // Offline or interrupted download. Retry on reconnect or next launch.
    }
  }
  void check();
  window.addEventListener('online', check);
}
