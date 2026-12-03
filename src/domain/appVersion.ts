export const APP_VERSION = '2.0.1';
export const APP_BUILD_CODE = 201;
export const APP_RELEASE_DATE = '2026-12-03';

export const APP_RELEASE_HIGHLIGHTS = {
  ar: [
    'زر مخصص للبحث عن التحديثات والتحديث الفوري لآخر إصدار داخل التطبيق ونسخة APK',
    'تحديث الأيقونة الرسمية وصورة الغلاف الجديدة في التطبيق والموقع والتثبيت',
    'المساعد الذكي الشامل المرتبط بـ Gemini داخل وخارج التطبيق',
    'التمارين المنزلية بدون معدات، الوصفات الصحية المحسوبة، والساعة الذكية والركض GPS',
  ],
  en: [
    'Dedicated in-app Check for Updates & instant update center for both app and Android APK',
    'New official app icon and hero cover across app, website, and install screens',
    'All-purpose Smart AI Assistant connected live to Gemini',
    'No-equipment home workouts, macro-calculated healthy recipes, and BLE smartwatch & GPS run tracking',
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
