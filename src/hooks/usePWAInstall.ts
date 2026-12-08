import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface AzmFitAndroidBridge {
  isNativeApk?: () => boolean;
  openExternalUrl?: (url: string) => void;
  openCoachSyncInChrome?: () => void;
  startGoogleSignIn?: () => void;
  notifyTimerComplete?: (title: string, body: string) => void;
}

export function isRunningInsideNativeApk(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as unknown as { AzmFitAndroid?: AzmFitAndroidBridge })
    .AzmFitAndroid;
  try {
    return Boolean(bridge && typeof bridge.isNativeApk === 'function' && bridge.isNativeApk());
  } catch {
    return false;
  }
}

function detectStandaloneSync(nativeApk: boolean): boolean {
  if (nativeApk) return true;
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isNativeApk] = useState(() => isRunningInsideNativeApk());
  const [isInstalled, setIsInstalled] = useState(() =>
    detectStandaloneSync(isRunningInsideNativeApk())
  );
  const [isIOS] = useState(() =>
    typeof window !== 'undefined'
      ? /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase())
      : false
  );
  const [isAndroid] = useState(() =>
    typeof window !== 'undefined'
      ? /android/.test(window.navigator.userAgent.toLowerCase())
      : false
  );
  const [isInIframe] = useState(() =>
    typeof window !== 'undefined' ? window.self !== window.top : false
  );

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isNativeApk,
    isIOS,
    isAndroid,
    isInIframe,
    install,
  };
}
