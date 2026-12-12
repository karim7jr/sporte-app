export const APP_VERSION = '2.1.0';
export const APP_BUILD_CODE = 210;
export const APP_RELEASE_DATE = '2026-12-05';
export const DEFAULT_ANDROID_APK_URL =
  'https://github.com/karim7jr/sporte-app/releases/download/v2.1.0/Strength.and.fitness.apk';
export const DEFAULT_ANDROID_APK_VERSION = '2.1.0';

export const APP_RELEASE_HIGHLIGHTS = {
  ar: [
    'أكواد اشتراك مجاني 100% ($0.00) يُنشئها المطور لتفعيل باقات Pro والمدرب مجاناً للمشتركين',
    'مركز الدعم الفني والتواصل المباشر (إيميل، اتصال/واتساب، وتذاكر أعطال ومشاكل العملات والدفع)',
    'باقات Pro مع تجربة مجانية شهر كامل للمدربين ($4.49/شهرياً بدون إعلانات) والرياضيين ($2.99/شهرياً أو $24.99/سنوياً)',
    'برامج التنحيف (للأصحاء والأمراض المزمنة) + تدريب الديسك والإصابات الجسدية + 41 وصفة صحية',
    'مركز التحديثات الفوري للتطبيق و APK، المساعد الذكي الشامل، التمارين المنزلية، والساعة الذكية والركض GPS',
  ],
  en: [
    'Developer-issued 100% Free Access Codes ($0.00) to unlock Athlete Pro or Coach Pro for subscribers',
    'Support & Help Center with direct email, phone/WhatsApp links, and bug/currency/billing ticket tracking',
    '1-month free trials for Coach Pro ($4.49/mo, ad-free) and Athlete Pro ($2.99/mo or $24.99/yr)',
    'Weight-Loss tracks (Healthy & Chronic Care), Disc & Physical Rehab, and 41 macro-balanced healthy recipes',
    'Instant App & Android APK Update Center, Smart AI Assistant, home workouts, and smartwatch & GPS runs',
  ],
} as const;

export interface AppVersionResponse {
  version: string;
  buildCode: number;
  releasedAt: string;
  appName: string;
  apkAvailable: boolean;
  apkUrl: string | null;
  apkVersion: string | null;
  apkSizeBytes: number | null;
  highlights: {
    ar: readonly string[];
    en: readonly string[];
  };
}

export function parseSemver(
  version: string | null | undefined
): [number, number, number] {
  if (!version) return [0, 0, 0];
  const cleaned = version.trim().replace(/^v/i, '').split(/[-+]/)[0] ?? '';
  const parts = cleaned.split('.');
  const major = Number.parseInt(parts[0] ?? '0', 10);
  const minor = Number.parseInt(parts[1] ?? '0', 10);
  const patch = Number.parseInt(parts[2] ?? '0', 10);
  return [
    Number.isFinite(major) && major > 0 ? major : 0,
    Number.isFinite(minor) && minor > 0 ? minor : 0,
    Number.isFinite(patch) && patch > 0 ? patch : 0,
  ];
}

export function compareSemver(
  a: string | null | undefined,
  b: string | null | undefined
): -1 | 0 | 1 {
  const [aMaj, aMin, aPat] = parseSemver(a);
  const [bMaj, bMin, bPat] = parseSemver(b);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

export function isNewerVersion(
  candidateVersion: string | null | undefined,
  candidateBuildCode: number | null | undefined,
  currentVersion: string,
  currentBuildCode: number
): boolean {
  const semverCmp = compareSemver(candidateVersion, currentVersion);
  if (semverCmp > 0) return true;
  if (semverCmp < 0) return false;
  return (
    typeof candidateBuildCode === 'number' &&
    Number.isFinite(candidateBuildCode) &&
    candidateBuildCode > currentBuildCode
  );
}

export function extractApkUrlVersion(url: string | null | undefined): string | null {
  if (!url) return null;
  const match =
    url.match(/\/releases\/download\/v(\d+\.\d+\.\d+)\//i) ??
    url.match(/\/v(\d+\.\d+\.\d+)\//i);
  return match?.[1] ?? null;
}

export function isStaleApkUrl(
  url: string | null | undefined,
  minVersion = APP_VERSION
): boolean {
  const embeddedVersion = extractApkUrlVersion(url);
  if (!embeddedVersion) return false;
  return compareSemver(embeddedVersion, minVersion) < 0;
}

export function resolveEffectiveApkUrl(
  rawUrl: string | null | undefined,
  fallbackUrl = DEFAULT_ANDROID_APK_URL,
  minVersion = APP_VERSION
): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || isStaleApkUrl(trimmed, minVersion)) {
    return fallbackUrl;
  }
  return trimmed;
}

