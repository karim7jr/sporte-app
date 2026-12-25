import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Globe,
  LogIn,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { Language, ThemeMode } from '../domain/types';
import { getFriendlyAuthError } from '../firebase/authMessages';
import { getStrings } from '../domain/i18n';
import type { UserAccount } from '../firebase/coachService';

const DEVELOPER_EMAIL =
  (import.meta.env.VITE_SUPPORT_EMAIL ?? '').trim() ||
  'support@strengthandfitness.app';
const EFFECTIVE_DATE_AR = '1 ديسمبر 2026';
const EFFECTIVE_DATE_EN = 'December 1, 2026';

interface ComplianceHeaderProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onBackToApp: () => void;
  onNavigatePrivacy: () => void;
  onNavigateDeleteAccount: () => void;
  activePage: 'privacy' | 'delete-account';
}

function ComplianceHeader({
  lang,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onBackToApp,
  onNavigatePrivacy,
  onNavigateDeleteAccount,
  activePage,
}: ComplianceHeaderProps) {
  const isAr = lang === 'ar';
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-[#1d2738] bg-white/95 dark:bg-[#0b111b]/95 backdrop-blur-md">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToApp}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50 hover:text-teal-600 dark:hover:text-teal-400 transition-colors min-w-0"
        >
          <picture aria-hidden="true" className="shrink-0">
            <source srcSet="/app-logo-xs.webp 64w, /app-logo-thumb.webp 128w" sizes="28px" type="image/webp" />
            <img
              src="/app-logo-xs.webp"
              alt=""
              aria-hidden="true"
              width={28}
              height={28}
              decoding="async"
              className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-[#2a384f]"
            />
          </picture>
          <span className="truncate">Strength and fitness</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/privacy-policy"
            onClick={(e) => {
              e.preventDefault();
              onNavigatePrivacy();
            }}
            className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center transition-colors ${
              activePage === 'privacy'
                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2333]'
            }`}
          >
            {isAr ? 'الخصوصية' : 'Privacy'}
          </a>
          <a
            href="/delete-account"
            onClick={(e) => {
              e.preventDefault();
              onNavigateDeleteAccount();
            }}
            className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center transition-colors ${
              activePage === 'delete-account'
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2333]'
            }`}
          >
            {isAr ? 'حذف الحساب' : 'Delete Account'}
          </a>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="min-h-[44px] min-w-[44px] rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleLanguage}
            className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'EN' : 'عربي'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

interface PrivacyPolicyPageProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onBackToApp: () => void;
  onNavigatePrivacy: () => void;
  onNavigateDeleteAccount: () => void;
  onOpenSupport?: () => void;
}

export function PrivacyPolicyPage({
  lang,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onBackToApp,
  onNavigatePrivacy,
  onNavigateDeleteAccount,
  onOpenSupport,
}: PrivacyPolicyPageProps) {
  const isAr = lang === 'ar';

  const sections = isAr
    ? [
        {
          title: '1. المعلومات التي يجمعها التطبيق',
          items: [
            'بيانات الحساب السحابي (اختياري عند تسجيل الدخول بـ Google): الاسم المعروض، البريد الإلكتروني الموثق، نوع الحساب (مدرب أو متدرب)، وكود الربط بين المدرب والمتدرب.',
            'بيانات التمرين والتغذية المتزامنة مع المدرب: إجمالي الجلسات، السعرات والماكروز اليومية، الوزن الأخير، وملاحظات المدرب عند تفعيل حساب متدرب مرتبط.',
            'بيانات محفوظة محلياً على جهازك فقط: سجلات التمارين التفصيلية، الوجبات، الماء، التعافي، الوصفات، وتتبع الوزن.',
          ],
        },
        {
          title: '2. الأذونات الاختيارية (الموقع، البلوتوث، الإشعارات)',
          items: [
            'الموقع الجغرافي (GPS): يُستخدم فقط عندما تبدأ تتبع جلسة ركض لحساب المسافة والسرعة والمسار على جهازك، ولا يتم بيع بيانات موقعك لأي جهة.',
            'البلوتوث (Bluetooth): يُستخدم حصراً لربط ساعة الرياضة أو حساس نبض القلب لعرض النبض ومعدل الخطوات أثناء التمرين.',
            'الإشعارات المحلية: تُستخدم لتنبيه انتهاء مؤقت الراحة بين المجموعات أو تذكيرات شرب الماء والتمرين حسب اختيارك.',
          ],
        },
        {
          title: '3. المساعد الذكي والمدفوعات',
          items: [
            'عند استخدام المساعد الذكي، يتم إرسال استفسارك عبر اتصال مشفر HTTPS لتوليد الإجابة ولا نستخدم محادثاتك للإعلانات الموجهة.',
            'تتم معالجة المدفوعات والاشتراكات عبر طرق الدفع المعتمدة داخل التطبيق (محفظة باينانس، شام كاش، أو فوترة Google Play)، ولا يقوم تطبيق Strength and fitness بتخزين أرقام بطاقات ائتمانية.',
          ],
        },
        {
          title: '4. إخلاء المسؤولية الصحية والطبية (مهم لمتجر Google Play)',
          items: [
            'يقدّم تطبيق Strength and fitness برامج لياقة بدنية، مسارات تنحيف (بما يشمل مسارات آمنة لحالات مثل السكري والضغط والربو)، وبروتوكولات تمرين مساعدة للديسك والركبة والكتف لأغراض تعليمية ورياضية عامة فقط.',
            'لا يُعد التطبيق بديلاً عن التشخيص الطبي أو العلاج الفيزيائي أو استشارة الطبيب المختص. إذا كنت تعاني من ألم حاد، خدر، إصابة حديثة، أو مرض مزمن غير مستقر، يرجى استشارة طبيبك قبل بدء أي برنامج تدريبي أو غذائي.',
          ],
        },
        {
          title: '5. حقوقك وحذف الحساب والبيانات',
          items: [
            'يمكنك حذف حسابك السحابي وكافة بياناتك المرتبطة به في أي وقت مباشرة من داخل التطبيق (تبويب المدرب) أو عبر صفحة حذف الحساب المخصصة أدناه.',
            'كما يمكنك مسح بيانات التدريب والتغذية المحلية من نفس الصفحة أو عبر إعدادات المتصفح/النظام.',
          ],
        },
      ]
    : [
        {
          title: '1. Data We Collect',
          items: [
            'Optional Cloud Account Data (Google Sign-In): Verified email address, display name, account role (Coach or Trainee), and invite code linking.',
            'Coach-Trainee Sync Data: Completed workout summaries, daily nutrition macros/calories, latest bodyweight, and coaching notes when you choose to link with a coach.',
            'On-Device Local Data: Detailed exercise logs, meal entries, water intake, recovery check-ins, and saved runs stored locally on your device.',
          ],
        },
        {
          title: '2. Optional Device Permissions (Location, Bluetooth, Notifications)',
          items: [
            'Location (GPS): Used solely when you explicitly start an outdoor run to measure distance, pace, and route. We never sell location data.',
            'Bluetooth: Used solely to connect compatible heart-rate monitors or smartwatches during workouts and runs.',
            'Notifications: Used solely for rest-timer completion alerts and optional hydration or workout reminders.',
          ],
        },
        {
          title: '3. Smart Assistant & Payments',
          items: [
            'Smart Assistant queries are transmitted securely over HTTPS to generate fitness and general responses and are not sold to data brokers.',
            'Subscription payments are processed via the supported in-app methods (Binance Wallet, Sham Cash, or Google Play Billing); Strength and fitness never stores raw credit card numbers.',
          ],
        },
        {
          title: '4. Health, Fitness & Medical Disclaimer',
          items: [
            'Strength and fitness provides workout plans, fat-loss tracks (including low-impact options for users managing chronic conditions), and joint/spine-friendly mobility & rehab routines for general fitness and educational purposes only.',
            'The app is not a medical device and does not replace professional medical advice, diagnosis, or physical therapy. Always consult a qualified physician before starting any exercise or nutrition program if you have an acute injury, disc herniation with neurological symptoms, or chronic medical condition.',
          ],
        },
        {
          title: '5. Your Rights & Account Deletion',
          items: [
            'You may permanently delete your cloud account and all associated cloud records at any time inside the Coach tab or via the dedicated Account Deletion page below.',
            'You can also erase device-local training and nutrition logs directly from the deletion page.',
          ],
        },
      ];

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 dm-canvas text-slate-900 dark:text-slate-100">
      <ComplianceHeader
        lang={lang}
        theme={theme}
        onToggleLanguage={onToggleLanguage}
        onToggleTheme={onToggleTheme}
        onBackToApp={onBackToApp}
        onNavigatePrivacy={onNavigatePrivacy}
        onNavigateDeleteAccount={onNavigateDeleteAccount}
        activePage="privacy"
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#243247] bg-white dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'العودة إلى التطبيق' : 'Back to App'}</span>
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? `تاريخ السريان: ${EFFECTIVE_DATE_AR}`
              : `Effective Date: ${EFFECTIVE_DATE_EN}`}
          </span>
        </div>

        <section className="rounded-2xl border border-slate-200 dark:border-[#1f2c3f] bg-white dm-card p-6 sm:p-8 space-y-3">
          <div className="inline-flex items-center gap-2 text-teal-700 dark:text-teal-300 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>com.strengthandfitness.app</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
            {isAr ? 'سياسة الخصوصية وإخلاء المسؤولية الصحية' : 'Privacy Policy & Health Disclaimer'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isAr
              ? 'توضح هذه السياسة كيفية تعامل تطبيق Strength and fitness مع بياناتك الشخصية والرياضية على الويب وأجهزة أندرويد.'
              : 'This Privacy Policy explains how Strength and fitness collects, uses, and protects your personal and fitness data across Web and Android.'}
          </p>
        </section>

        <div className="space-y-4">
          {sections.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-slate-200 dark:border-[#1f2c3f] bg-white dm-card p-5 sm:p-6 space-y-3"
            >
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50">
                {section.title}
              </h2>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed list-disc list-inside">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Terms & Conditions / الشروط والأحكام (Google Play Compliance) */}
        <section
          id="terms"
          className="rounded-2xl border border-slate-200 dark:border-[#1f2c3f] bg-white dm-card p-5 sm:p-6 space-y-4 scroll-mt-20"
        >
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {isAr ? 'الشروط والأحكام (Terms & Conditions)' : 'Terms & Conditions'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isAr
                ? 'باستخدامك تطبيق Strength and fitness على الويب أو أندرويد فإنك توافق على الشروط التالية:'
                : 'By using Strength and fitness on Web or Android, you agree to the following terms:'}
            </p>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed list-disc list-inside">
            {isAr ? (
              <>
                <li>
                  <strong>الأهلية والاستخدام الآمن:</strong> يجب أن لا يقل عمر المستخدم عن 13 عاماً (و18 عاماً أو موافقة ولي الأمر للمشتريات والاشتراكات المدفوعة). يلتزم المستخدم بعدم إساءة استخدام التطبيق أو محاولة تجاوز أنظمة الحماية أو الاشتراكات.
                </li>
                <li>
                  <strong>الاشتراكات والإلغاء والاسترداد:</strong> تتيح خطط Pro ومدرب Pro مزايا إضافية اختيارية بدون إعلانات. في نسخة Google Play تخضع المدفوعات الرقمية لسياسة فوترة متجر Google Play؛ يمكنك إلغاء التجديد أو طلب إدارة الاشتراك من إعدادات المتجر أو من داخل التطبيق حسب طريقة الدفع.
                </li>
                <li>
                  <strong>إخلاء المسؤولية الطبية والرياضية:</strong> جميع الخطط والوصفات والتنبيهات معلومات رياضية وتغذوية عامة وليست تشخيصاً طبياً. يتحمل المستخدم مسؤولية مراجعة الطبيب قبل بدء أي تمرين جديد، خصوصاً في حالات الإصابة أو الأمراض المزمنة.
                </li>
                <li>
                  <strong>خصوصية المدرب والمتدرب:</strong> يحق للمتدرب إلغاء الربط مع المدرب أو حذف حسابه وجميع بياناته السحابية نهائياً في أي وقت دون أي عوائق.
                </li>
                <li>
                  <strong>الملكية الفكرية والتحديثات:</strong> جميع حقوق التصميم، الشعار، النماذج ثلاثية الأبعاد، والمحتوى الرياضي محفوظة لـ Strength and fitness. قد نحدّث هذه الشروط عند إضافة ميزات جديدة مع نشر تاريخ السريان المحدّث هنا.
                </li>
              </>
            ) : (
              <>
                <li>
                  <strong>Eligibility &amp; Acceptable Use:</strong> Users must be at least 13 years old (18+ or guardian consent for paid subscriptions). You agree not to misuse the app, harass others, or attempt to bypass authentication, quotas, or subscription controls.
                </li>
                <li>
                  <strong>Subscriptions, Cancellation &amp; Refunds:</strong> Pro and Coach Pro plans unlock optional ad-free features. For Google Play builds, digital subscriptions must comply with Google Play Payments policies. You may cancel renewal anytime via your store subscription settings or inside the app depending on payment method.
                </li>
                <li>
                  <strong>Medical &amp; Fitness Disclaimer:</strong> All workouts, nutrition guides, recipes, and recovery tips are for educational and fitness purposes only and are not medical advice. Consult a licensed physician before starting any exercise or diet plan, especially if you have injuries or chronic conditions.
                </li>
                <li>
                  <strong>Coach–Trainee Controls:</strong> Trainees may unlink from a coach or permanently delete their account and cloud records at any time from inside the app or the Account Deletion page.
                </li>
                <li>
                  <strong>Intellectual Property &amp; Changes:</strong> All app branding, UI, 3D exercise coach models, and curated content belong to Strength and fitness. We may update these terms as new features launch, reflected by the effective date above.
                </li>
              </>
            )}
          </ul>
        </section>

        <section className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/70 dark:bg-[#10252b] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'التواصل وطلبات الخصوصية' : 'Privacy Contact & Account Deletion'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <a
                href={`mailto:${DEVELOPER_EMAIL}`}
                className="min-h-[44px] inline-flex items-center font-semibold text-teal-700 dark:text-teal-300 hover:underline"
              >
                {DEVELOPER_EMAIL}
              </a>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-[#162132] text-teal-800 dark:text-teal-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span>{isAr ? 'فتح مركز الدعم' : 'Open Support'}</span>
              </button>
            )}
            <a
              href="/delete-account"
              onClick={(e) => {
                e.preventDefault();
                onNavigateDeleteAccount();
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'صفحة حذف الحساب والبيانات' : 'Account & Data Deletion Page'}</span>
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}

interface DeleteAccountPageProps {
  lang: Language;
  theme: ThemeMode;
  firebaseUser: User | null;
  account: UserAccount | null;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onBackToApp: () => void;
  onNavigatePrivacy: () => void;
  onNavigateDeleteAccount: () => void;
  onSignIn: () => Promise<void>;
  onDeleteAccount: (wipeLocalData: boolean) => Promise<void>;
  onOpenSupport?: () => void;
}

export function DeleteAccountPage({
  lang,
  theme,
  firebaseUser,
  account,
  onToggleLanguage,
  onToggleTheme,
  onBackToApp,
  onNavigatePrivacy,
  onNavigateDeleteAccount,
  onSignIn,
  onDeleteAccount,
  onOpenSupport,
}: DeleteAccountPageProps) {
  const isAr = lang === 'ar';
  const tErrors = getStrings(lang).coach.errors;
  const [confirmStep, setConfirmStep] = useState(false);
  const [wipeLocalData, setWipeLocalData] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const signingInRef = useRef(false);
  const deletingRef = useRef(false);
  const [deletedDone, setDeletedDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignInClick = async () => {
    if (signingInRef.current || isSigningIn) return;
    signingInRef.current = true;
    setErrorMsg(null);
    setIsSigningIn(true);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err, tErrors, 'signin'));
    } finally {
      signingInRef.current = false;
      setIsSigningIn(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deletingRef.current || isDeleting) return;
    deletingRef.current = true;
    setErrorMsg(null);
    setIsDeleting(true);
    try {
      await onDeleteAccount(wipeLocalData);
      setDeletedDone(true);
      setConfirmStep(false);
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err, tErrors, 'create'));
    } finally {
      deletingRef.current = false;
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 dm-canvas text-slate-900 dark:text-slate-100">
      <ComplianceHeader
        lang={lang}
        theme={theme}
        onToggleLanguage={onToggleLanguage}
        onToggleTheme={onToggleTheme}
        onBackToApp={onBackToApp}
        onNavigatePrivacy={onNavigatePrivacy}
        onNavigateDeleteAccount={onNavigateDeleteAccount}
        activePage="delete-account"
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <button
          type="button"
          onClick={onBackToApp}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#243247] bg-white dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'العودة إلى التطبيق' : 'Back to App'}</span>
        </button>

        <section className="rounded-2xl border border-slate-200 dark:border-[#1f2c3f] bg-white dm-card p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
                {isAr
                  ? 'حذف حساب Strength and fitness والبيانات المرتبطة'
                  : 'Delete Strength and fitness Account & Data'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAr
                  ? 'وفق متطلبات متجر Google Play، يمكنك هنا حذف حسابك السحابي وكافة بياناتك بشكل فوري ونهائي.'
                  : 'In compliance with Google Play requirements, you can permanently delete your cloud account and associated data immediately below.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#243247] bg-slate-50 dm-block p-4 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? 'البيانات التي سيتم حذفها نهائياً:' : 'Data permanently deleted:'}
            </p>
            <ul className="space-y-1 list-disc list-inside">
              <li>
                {isAr
                  ? 'حساب المصادقة (Google Sign-In / Firebase Auth) والبريد الإلكتروني المرتبط.'
                  : 'Authentication profile (Firebase Auth UID and private verified email record).'}
              </li>
              <li>
                {isAr
                  ? 'ملف المستخدم السحابي، كود دعوة المدرب (إن وجد)، وملف التقدم المتزامن.'
                  : 'Cloud user profile, coach invite code (if Coach), and synced progress metrics.'}
              </li>
              <li>
                {isAr
                  ? 'سجلات الجلسات السحابية وملاحظات التدريب المرتبطة بالحساب.'
                  : 'Synced cloud workout session summaries and coaching feedback notes.'}
              </li>
            </ul>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {deletedDone ? (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-[#10252b] p-5 space-y-3">
              <div className="flex items-center gap-2 text-teal-800 dark:text-teal-200 font-bold text-sm sm:text-base">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {isAr
                    ? 'تم حذف حسابك وبياناتك السحابية بنجاح.'
                    : 'Your account and cloud data have been permanently deleted.'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-teal-700 dark:text-teal-300">
                {isAr
                  ? 'إذا كان لديك اشتراك مدفوع نشط عبر Google Play، تأكد أيضاً من إلغاء التجديد من إعدادات اشتراكات المتجر.'
                  : 'If you have an active recurring subscription via Google Play, please also ensure renewal is cancelled in your store subscription settings.'}
              </p>
            </div>
          ) : !firebaseUser ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'الخطوة 1: سجّل الدخول بحساب Google الذي ترغب بحذفه للتحقق من ملكية الحساب.'
                  : 'Step 1: Sign in with the Google account you want to delete to verify ownership.'}
              </p>
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void handleSignInClick()}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>
                  {isAr ? 'تسجيل الدخول بحساب Google' : 'Sign in with Google'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-[#243247] p-4 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isAr ? 'الحساب المسجل حالياً:' : 'Currently signed in as:'}
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {firebaseUser.email || account?.displayName || firebaseUser.uid}
                </p>
              </div>

              <label className="min-h-[44px] flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wipeLocalData}
                  onChange={(e) => setWipeLocalData(e.target.checked)}
                  className="w-6 h-6 shrink-0 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span>
                  {isAr
                    ? 'مسح سجلات التمرين والتغذية والوزن المحفوظة محلياً على هذا الجهاز أيضاً.'
                    : 'Also erase locally stored workouts, nutrition logs, and weights on this device.'}
                </span>
              </label>

              {!confirmStep ? (
                <button
                  type="button"
                  onClick={() => setConfirmStep(true)}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr
                      ? 'حذف الحساب وجميع البيانات السحابية'
                      : 'Delete Account & Cloud Data'}
                  </span>
                </button>
              ) : (
                <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30 p-4 space-y-3">
                  <p className="text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-200">
                    {isAr
                      ? 'تأكيد نهائي: لا يمكن التراجع عن حذف الحساب والبيانات السحابية. هل تريد المتابعة؟'
                      : 'Final confirmation: Account and cloud data deletion cannot be undone. Proceed?'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleConfirmDelete()}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      {isDeleting
                        ? isAr
                          ? 'جارٍ الحذف النهائي...'
                          : 'Deleting...'
                        : isAr
                        ? 'نعم، احذف حسابي نهائياً'
                        : 'Yes, Permanently Delete'}
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmStep(false)}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#2a384f] bg-white dark:bg-[#111927] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 dark:border-[#1f2c3f] text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <p className="font-semibold text-slate-700 dark:text-slate-300">
              {isAr
                ? 'هل تحتاج إلى المساعدة أو طلب حذف يدوي عبر البريد؟'
                : 'Need manual assistance deleting your data?'}
            </p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                {isAr ? 'تواصل معنا عبر البريد الإلكتروني: ' : 'Contact us at '}
                <a
                  href={`mailto:${DEVELOPER_EMAIL}?subject=Delete%20Strength%20and%20fitness%20Account`}
                  className="min-h-[44px] inline-flex items-center font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                >
                  {DEVELOPER_EMAIL}
                </a>
              </span>
              {onOpenSupport && (
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="min-h-[44px] px-2 inline-flex items-center font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                >
                  {isAr ? 'أو افتح مركز الدعم الفني' : 'Or open Support Center'}
                </button>
              )}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
