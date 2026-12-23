const ARABIC_INDIC_ZERO = 0x0660; // '٠'
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0; // '۰'

/**
 * Converts Arabic-Indic (٠-٩) and Persian/Extended Arabic-Indic (۰-۹) digits
 * into standard ASCII digits (0-9). Leaves non-digit characters intact.
 */
export function normalizeDigits(value: string): string {
  if (!value) return '';
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= ARABIC_INDIC_ZERO && code <= ARABIC_INDIC_ZERO + 9) {
      out += String(code - ARABIC_INDIC_ZERO);
    } else if (
      code >= EXTENDED_ARABIC_INDIC_ZERO &&
      code <= EXTENDED_ARABIC_INDIC_ZERO + 9
    ) {
      out += String(code - EXTENDED_ARABIC_INDIC_ZERO);
    } else {
      out += value[i];
    }
  }
  return out;
}

/**
 * Normalizes a numeric text string (digits, Arabic decimal/thousands marks,
 * comma decimal separator, and minus sign) so it can be parsed reliably.
 */
export function normalizeNumericText(value: string): string {
  if (!value) return '';
  return normalizeDigits(value)
    .replace(/[\u066C\s\u00A0\u200F\u200E]/g, '') // Arabic thousands mark, spaces, bidi marks
    .replace(/\u066B/g, '.') // Arabic decimal separator '٫'
    .replace(/,/g, '.') // Comma decimal separator
    .replace(/[\u2212\u2013\u2014]/g, '-') // Unicode minus / dashes
    .trim();
}

/**
 * Parses a localized decimal number supporting English, Arabic-Indic (٠-٩),
 * and Persian (۰-۹) digits plus '.' / ',' / '٫' decimal separators.
 * Returns NaN if empty or containing invalid characters.
 */
export function parseLocalizedFloat(value: string): number {
  const normalized = normalizeNumericText(value);
  if (!normalized) return Number.NaN;
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return Number.NaN;
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : Number.NaN;
}

/**
 * Parses a localized integer supporting English, Arabic-Indic (٠-٩),
 * and Persian (۰-۹) digits. Returns NaN if empty, fractional, or invalid.
 */
export function parseLocalizedInt(value: string): number {
  const normalized = normalizeNumericText(value);
  if (!normalized) return Number.NaN;
  if (!/^[+-]?\d+$/.test(normalized)) {
    return Number.NaN;
  }
  const num = Number.parseInt(normalized, 10);
  return Number.isFinite(num) ? num : Number.NaN;
}

/**
 * Keeps only valid numeric input characters (English, Arabic-Indic, Persian digits,
 * and optional decimal separator) for comfortable typing on Arabic/English keyboards.
 */
export function filterLocalizedNumericInput(
  value: string,
  allowDecimal: boolean
): string {
  if (!value) return '';
  const pattern = allowDecimal
    ? /[^0-9\u0660-\u0669\u06F0-\u06F9.\u066B,]/g
    : /[^0-9\u0660-\u0669\u06F0-\u06F9]/g;
  return value.replace(pattern, '');
}

/**
 * Safely reads a JSON draft from localStorage. Returns null on parse/storage error.
 */
export function loadFormDraft<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Safely writes a JSON draft to localStorage. Silently ignores quota/privacy errors.
 */
export function saveFormDraft<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

/**
 * Safely removes a form draft from localStorage.
 */
export function clearFormDraft(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}
