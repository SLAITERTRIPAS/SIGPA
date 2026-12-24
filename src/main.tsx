import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadingForUpdate = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only auto-reload when replacing an existing Service Worker (avoid extra reload on first install)
    if (!hadController || reloadingForUpdate) return;
    reloadingForUpdate = true;
    window.location.reload();
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const checkForAppUpdate = () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        registration.update().catch(() => {
          // Ignore transient offline/network errors during update polling
        });
      };

      // Check shortly after launch (handles installed APK / Desktop app resume)
      window.setTimeout(checkForAppUpdate, 1500);

      // Check whenever user returns to the installed app or regains connectivity
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForAppUpdate();
        }
      });
      window.addEventListener('focus', checkForAppUpdate);
      window.addEventListener('online', checkForAppUpdate);

      // Periodic background check while installed app stays open
      window.setInterval(checkForAppUpdate, 60 * 1000);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
