import { importWithRetry } from '../utils/lazyWithRetry';
import { AR_APP_NAME, AR_NAV, AR_PWA, AR_WEBSITE } from './i18nWebsiteAr';
import type {
  EN_APP_NAME,
  EN_NAV,
  EN_PWA,
  EN_WEBSITE,
} from './i18nWebsiteEn';
import { Language } from './types';

export type WebsiteStrings = {
  appName: typeof AR_APP_NAME | typeof EN_APP_NAME;
  nav: typeof AR_NAV | typeof EN_NAV;
  pwa: typeof AR_PWA | typeof EN_PWA;
  website: typeof AR_WEBSITE | typeof EN_WEBSITE;
};

const loadedWebsiteStrings: { ar: WebsiteStrings; en?: WebsiteStrings } = {
  ar: {
    appName: AR_APP_NAME,
    nav: AR_NAV,
    pwa: AR_PWA,
    website: AR_WEBSITE,
  },
};

export async function ensureWebsiteLanguageStrings(lang: Language): Promise<void> {
  if (lang === 'en' && !loadedWebsiteStrings.en) {
    const mod = await importWithRetry(() => import('./i18nWebsiteEn'));
    loadedWebsiteStrings.en = {
      appName: mod.EN_APP_NAME,
      nav: mod.EN_NAV,
      pwa: mod.EN_PWA,
      website: mod.EN_WEBSITE,
    };
  }
}

export function getWebsiteStrings(lang: Language): WebsiteStrings {
  if (lang === 'en' && loadedWebsiteStrings.en) {
    return loadedWebsiteStrings.en;
  }
  return loadedWebsiteStrings.ar;
}
