import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installGlobalErrorHandlers } from './utils/errorReporter.ts';
import { importWithRetry } from './utils/lazyWithRetry.ts';
import './index.css';

type InitialRouteKind = 'website' | 'privacy' | 'delete-account' | 'app';

function detectSavedLanguage(): 'ar' | 'en' {
  try {
    const prefsRaw = localStorage.getItem('strength_fitness_ui_prefs_v1');
    if (prefsRaw) {
      const prefs = JSON.parse(prefsRaw) as { language?: unknown };
      if (prefs?.language === 'en') return 'en';
      if (prefs?.language === 'ar') return 'ar';
    }
    const raw =
      localStorage.getItem('strength_fitness_app_data_v1') ||
      localStorage.getItem('qowafit_app_data_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { language?: unknown };
      if (parsed?.language === 'en') return 'en';
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return 'ar';
}

function detectInitialRouteKind(): InitialRouteKind {
  const path = window.location.pathname.replace(/\/+$/, '');
  const siteParam = new URLSearchParams(window.location.search).get('site');
  if (path === '/privacy-policy' || path === '/privacy') {
    return 'privacy';
  }
  if (path === '/delete-account') {
    return 'delete-account';
  }
  if (path === '/download' || path === '/website' || siteParam === '1') {
    return 'website';
  }
  return 'app';
}

async function bootstrap() {
  const rootEl = document.getElementById('root')!;
  const routeKind = detectInitialRouteKind();
  const initialLang = detectSavedLanguage();

  if (routeKind === 'website') {
    const [{ WebsitePortalShell }, { ensureWebsiteLanguageStrings }] =
      await Promise.all([
        importWithRetry(() => import('./components/WebsitePortalShell.tsx')),
        importWithRetry(() => import('./domain/i18nWebsite.ts')),
      ]);
    if (initialLang === 'en') {
      await ensureWebsiteLanguageStrings('en');
    }
    createRoot(rootEl).render(
      <ErrorBoundary>
        <WebsitePortalShell />
      </ErrorBoundary>
    );
    return;
  }

  if (routeKind === 'privacy' || routeKind === 'delete-account') {
    const [{ CompliancePortalShell }, { ensureLanguageStrings }] =
      await Promise.all([
        importWithRetry(() => import('./components/CompliancePortalShell.tsx')),
        importWithRetry(() => import('./domain/i18n.ts')),
      ]);
    if (initialLang === 'en') {
      await ensureLanguageStrings('en');
    }
    createRoot(rootEl).render(
      <ErrorBoundary>
        <CompliancePortalShell initialPage={routeKind} />
      </ErrorBoundary>
    );
    return;
  }

  const [{ default: App }, { ensureLanguageStrings }] = await Promise.all([
    importWithRetry(() => import('./App.tsx')),
    importWithRetry(() => import('./domain/i18n.ts')),
  ]);
  if (initialLang === 'en') {
    await ensureLanguageStrings('en');
  }

  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

void bootstrap().finally(() => {
  const schedule =
    typeof window !== 'undefined' && 'requestIdleCallback' in window
      ? (cb: () => void) =>
          (window as unknown as { requestIdleCallback: (fn: () => void) => void }).requestIdleCallback(cb)
      : (cb: () => void) => setTimeout(cb, 1500);
  schedule(() => {
    installGlobalErrorHandlers();
  });
});
