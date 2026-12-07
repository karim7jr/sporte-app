import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ensureLanguageStrings } from './domain/i18n.ts';
import './index.css';

function detectSavedLanguage(): 'ar' | 'en' {
  try {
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

function prefetchInitialRouteChunk(): void {
  const path = window.location.pathname.replace(/\/+$/, '');
  const siteParam = new URLSearchParams(window.location.search).get('site');
  if (path === '/download' || path === '/website' || siteParam === '1') {
    void import('./components/DownloadWebsitePage');
    return;
  }
  if (path === '/privacy-policy' || path === '/privacy' || path === '/delete-account') {
    void import('./components/CompliancePages');
    return;
  }
  const tabParam = new URLSearchParams(window.location.search).get('tab');
  if (path === '' || path === '/today' || (!tabParam && !path)) {
    void import('./components/TodayTab');
  }
}

function mountApp() {
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

prefetchInitialRouteChunk();
const initialLang = detectSavedLanguage();
if (initialLang === 'en') {
  void ensureLanguageStrings('en').finally(mountApp);
} else {
  mountApp();
}
