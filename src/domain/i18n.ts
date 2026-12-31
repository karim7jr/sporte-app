import { importWithRetry } from '../utils/lazyWithRetry';
import { AR_STRINGS } from './i18nAr';
import type { EN_STRINGS } from './i18nEn';
import { Language } from './types';

export type AppStrings = typeof AR_STRINGS | typeof EN_STRINGS;

const loadedStrings: { ar: typeof AR_STRINGS; en?: typeof EN_STRINGS } = {
  ar: AR_STRINGS,
};

export async function ensureLanguageStrings(lang: Language): Promise<void> {
  if (lang === 'en' && !loadedStrings.en) {
    const mod = await importWithRetry(() => import('./i18nEn'));
    loadedStrings.en = mod.EN_STRINGS;
  }
}

export function getStrings(lang: Language): AppStrings {
  if (lang === 'en' && loadedStrings.en) {
    return loadedStrings.en;
  }
  return loadedStrings.ar;
}
