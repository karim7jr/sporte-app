export const APP_VERSION = '2.1.0';
export const APP_BUILD_CODE = 210;
export const APP_RELEASE_DATE = '2026-12-05';
export const DEFAULT_ANDROID_APK_URL =
  'https://github.com/karim7jr/sporte-app/releases/download/v2.0.1/Strength.and.fitness.apk';
export const DEFAULT_ANDROID_APK_VERSION = '2.0.1';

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
