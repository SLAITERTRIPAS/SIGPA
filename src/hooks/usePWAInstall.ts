import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __sigpaDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __sigpaAppInstalled?: boolean;
  }
}

const INSTALLED_STORAGE_KEY = 'sigpa_pwa_installed_v1';
const SESSION_ACK_KEY = 'sigpa_install_session_ack_v1';

export type DesktopOS = 'windows' | 'mac' | 'linux' | 'other';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectDesktopOS(): DesktopOS {
  if (typeof window === 'undefined') return 'other';
  const ua = window.navigator.userAgent.toLowerCase();
  if (/win/.test(ua)) return 'windows';
  if (/mac/.test(ua) && !/iphone|ipad|ipod/.test(ua)) return 'mac';
  if (/linux/.test(ua) && !/android/.test(ua)) return 'linux';
  return 'other';
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.__sigpaDeferredInstallPrompt ?? null;
  });

  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isStandalone = detectStandalone();
    if (isStandalone || window.__sigpaAppInstalled) return true;
    // If the browser already emitted beforeinstallprompt before React mounted,
    // the app is definitely NOT currently installed on this computer/mobile device.
    if (window.__sigpaDeferredInstallPrompt) return false;
    try {
      return localStorage.getItem(INSTALLED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [sessionAcknowledged, setSessionAcknowledged] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem(SESSION_ACK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [isCheckingInstallPrompt, setIsCheckingInstallPrompt] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !detectStandalone() && !window.__sigpaDeferredInstallPrompt && !window.__sigpaAppInstalled;
  });

  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [desktopOS, setDesktopOS] = useState<DesktopOS>('other');
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    const android = /android/.test(ua);
    setIsIOS(ios);
    setIsAndroid(android);
    setIsDesktop(!ios && !android);
    setDesktopOS(detectDesktopOS());

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    if (detectStandalone() || window.__sigpaAppInstalled) {
      setIsInstalled(true);
      setIsCheckingInstallPrompt(false);
      try {
        localStorage.setItem(INSTALLED_STORAGE_KEY, 'true');
      } catch {
        // ignore
      }
    } else if (window.__sigpaDeferredInstallPrompt) {
      setDeferredPrompt(window.__sigpaDeferredInstallPrompt);
      setIsInstalled(false);
      setIsCheckingInstallPrompt(false);
      try {
        localStorage.removeItem(INSTALLED_STORAGE_KEY);
      } catch {
        // ignore
      }
    }

    const navWithRelated = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ id?: string; platform?: string }>>;
    };
    if (typeof navWithRelated.getInstalledRelatedApps === 'function') {
      navWithRelated
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setIsInstalled(true);
            setIsCheckingInstallPrompt(false);
            try {
              localStorage.setItem(INSTALLED_STORAGE_KEY, 'true');
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {
          // ignore
        });
    }

    const syncFromGlobalPrompt = () => {
      if (window.__sigpaDeferredInstallPrompt) {
        setDeferredPrompt(window.__sigpaDeferredInstallPrompt);
        setIsCheckingInstallPrompt(false);
        if (!detectStandalone()) {
          setIsInstalled(false);
          try {
            localStorage.removeItem(INSTALLED_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__sigpaDeferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
      setIsCheckingInstallPrompt(false);
      if (!detectStandalone()) {
        setIsInstalled(false);
        try {
          localStorage.removeItem(INSTALLED_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
    };

    const handleAppInstalled = () => {
      window.__sigpaDeferredInstallPrompt = null;
      window.__sigpaAppInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIsCheckingInstallPrompt(false);
      try {
        localStorage.setItem(INSTALLED_STORAGE_KEY, 'true');
      } catch {
        // ignore
      }
    };

    window.addEventListener('sigpa:install-prompt-ready', syncFromGlobalPrompt);
    window.addEventListener('sigpa:app-installed', handleAppInstalled);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Give Service Worker up to 1.4s on first visit to emit beforeinstallprompt
    const checkTimer = window.setTimeout(() => {
      setIsCheckingInstallPrompt(false);
    }, 1400);

    return () => {
      window.clearTimeout(checkTimer);
      window.removeEventListener('sigpa:install-prompt-ready', syncFromGlobalPrompt);
      window.removeEventListener('sigpa:app-installed', handleAppInstalled);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    const promptToUse = deferredPrompt ?? window.__sigpaDeferredInstallPrompt;
    if (!promptToUse) return false;
    await promptToUse.prompt();
    const { outcome } = await promptToUse.userChoice;
    if (outcome === 'accepted') {
      window.__sigpaDeferredInstallPrompt = null;
      window.__sigpaAppInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
      try {
        localStorage.setItem(INSTALLED_STORAGE_KEY, 'true');
      } catch {
        // ignore
      }
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const acknowledgeManualInstall = useCallback(() => {
    setSessionAcknowledged(true);
    try {
      sessionStorage.setItem(SESSION_ACK_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

  return {
    isInstallable: Boolean(deferredPrompt),
    isCheckingInstallPrompt,
    isInstalled,
    sessionAcknowledged,
    isIOS,
    isAndroid,
    isDesktop,
    desktopOS,
    isInIframe,
    install,
    acknowledgeManualInstall,
  };
}
