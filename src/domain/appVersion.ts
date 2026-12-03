export const APP_VERSION = '2.0.1';
export const APP_BUILD_CODE = 201;
export const APP_RELEASE_DATE = '2026-12-03';

export const APP_RELEASE_HIGHLIGHTS = {
  ar: [
    'قسم برامج التنحيف بمسارين منفصلين: مسار للمصابين بأمراض مزمنة ومسار للأصحاء بدون أمراض نهائياً',
    'قسم تدريب الحالات الجسدية والإصابات (الديسك القطني والرقبي، خشونة الركبة، وآلام الكتف)',
    'زر مخصص للبحث عن التحديثات والتحديث الفوري لآخر إصدار داخل التطبيق ونسخة APK',
    'المساعد الذكي الشامل، التمارين المنزلية بدون معدات، الوصفات الصحية، والساعة الذكية والركض GPS',
  ],
  en: [
    'Dedicated Weight-Loss Programs split into Chronic Conditions and Completely Healthy tracks',
    'Physical Conditions & Rehab training for Lumbar/Cervical Disc, Knee Pain, and Shoulder Care',
    'Dedicated in-app Check for Updates & instant update center for both app and Android APK',
    'Smart AI Assistant, no-equipment home workouts, healthy recipes, and smartwatch & GPS run tracking',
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
