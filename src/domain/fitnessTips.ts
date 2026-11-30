import { BilingualText } from './types';

export type FitnessTipCategory = 'recovery' | 'nutrition' | 'form';

export interface FitnessTip {
  id: string;
  category: FitnessTipCategory;
  title: BilingualText;
  body: BilingualText;
}

export const FITNESS_TIPS: readonly FitnessTip[] = [
  {
    id: 'rec-sleep-consolidation',
    category: 'recovery',
    title: {
      ar: 'النوم هو محفز التعافي الأقوى',
      en: 'Sleep Drives Muscle Repair',
    },
    body: {
      ar: 'احرص على النوم من 7 إلى 9 ساعات ليلاً؛ فخلال مراحل النوم العميق يرتفع إفراز هرمون النمو وتتجدد الألياف العضلية المجهدة.',
      en: 'Aim for 7–9 hours of sleep per night. Deep sleep stages maximize growth hormone release and repair training-induced muscle micro-tears.',
    },
  },
  {
    id: 'rec-deload-timing',
    category: 'recovery',
    title: {
      ar: 'أسبوع التخفيف يحمي استمراريتك',
      en: 'Use Planned Deloads Before Burnout',
    },
    body: {
      ar: 'عند تراجع الأداء أو ارتفاع جهد التمرين (RPE) لثلاث جلسات متتالية، خفّض الحجم التدريبي بنسبة 30–40% لأسبوع واحد لاستعادة جاهزية الجهاز العصبي.',
      en: 'If strength stalls or RPE climbs across three straight sessions, cut volume by 30–40% for one week so your nervous system and joints recover.',
    },
  },
  {
    id: 'rec-active-recovery',
    category: 'recovery',
    title: {
      ar: 'الحركة الخفيفة تسرّع زوال الإجهاد',
      en: 'Active Recovery Beats Complete Inactivity',
    },
    body: {
      ar: 'المشي السريع لمدة 20–30 دقيقة في أيام الراحة ينشّط الدورة الدموية ويساعد في تقليل تيبّس العضلات دون إجهاد إضافي.',
      en: 'A brisk 20–30 minute walk on rest days boosts blood flow to sore muscles and eases stiffness without adding recovery debt.',
    },
  },
  {
    id: 'rec-hydration-electrolytes',
    category: 'recovery',
    title: {
      ar: 'الجفاف البسيط يخفض القوة العضلية',
      en: 'Even Mild Dehydration Blunts Strength',
    },
    body: {
      ar: 'فقدان 2% فقط من سوائل الجسم يقلل القدرة على إنتاج القوة ويزيد الإحساس بالتعب. اشرب الماء بانتظام قبل التمرين وأثناءه.',
      en: 'Losing as little as 2% of body water impairs force output and spikes perceived effort. Sip water steadily before and during sessions.',
    },
  },
  {
    id: 'rec-between-set-rest',
    category: 'recovery',
    title: {
      ar: 'امنح التمارين المركبة راحة كافية',
      en: 'Respect Rest Intervals on Heavy Lifts',
    },
    body: {
      ar: 'الراحة من 2 إلى 3 دقائق بين مجموعات التمارين المركبة الثقيلة تسمح بتجديد مخزون الطاقة السريع (ATP) لتحقيق أعلى حجم تدريبي.',
      en: 'Resting 2–3 minutes between heavy compound sets restores ATP-PCr stores so you can maintain high reps and load on every set.',
    },
  },
  {
    id: 'nut-protein-distribution',
    category: 'nutrition',
    title: {
      ar: 'وزّع البروتين على وجبات يومك',
      en: 'Spread Protein Across 3–5 Meals',
    },
    body: {
      ar: 'تناول 25–40 غراماً من البروتين عالي الجودة في كل وجبة يحفّز بناء البروتين العضلي بشكل أفضل من تجميعه في وجبة واحدة.',
      en: 'Hitting 25–40 g of quality protein per meal triggers muscle protein synthesis more consistently than cramming it into a single sitting.',
    },
  },
  {
    id: 'nut-preworkout-carbs',
    category: 'nutrition',
    title: {
      ar: 'الكربوهيدرات وقود الجلسات الثقيلة',
      en: 'Fuel Heavy Sessions With Carbs',
    },
    body: {
      ar: 'وجبة تحتوي على كربوهيدرات سهلة الهضم وبروتين قبل التمرين بـ 60–90 دقيقة ترفع مخزون الجليكوجين وتحسّن الأداء في المجموعات الأخيرة.',
      en: 'Eating digestible carbs and protein 60–90 minutes before training tops off glycogen and keeps intensity steady through your final sets.',
    },
  },
  {
    id: 'nut-calorie-consistency',
    category: 'nutrition',
    title: {
      ar: 'المتوسط الأسبوعي أهم من يوم واحد',
      en: 'Weekly Calorie Averages Matter Most',
    },
    body: {
      ar: 'لا تقلق من تذبذب السعرات في يوم واحد؛ التزامك بمتوسط السعرات والبروتين على مدار الأسبوع هو ما يحدد تغيّر الوزن وتكوين الجسم.',
      en: 'A single high or low day will not derail progress. Your 7-day average calorie and protein intake determines body composition changes.',
    },
  },
  {
    id: 'nut-fiber-satiety',
    category: 'nutrition',
    title: {
      ar: 'الألياف تمنحك شبعاً أطول أثناء التنشيف',
      en: 'Prioritize Fiber When Cutting',
    },
    body: {
      ar: 'إضافة الخضراوات والبقوليات والحبوب الكاملة تبطئ الهضم وتقلل نوبات الجوع خلال فترات العجز الحراري.',
      en: 'Adding vegetables, legumes, and whole grains slows digestion and keeps hunger manageable while staying in a calorie deficit.',
    },
  },
  {
    id: 'nut-creatine-daily',
    category: 'nutrition',
    title: {
      ar: 'الانتظام أهم من توقيت المكملات',
      en: 'Consistency Beats Supplement Timing',
    },
    body: {
      ar: 'إذا كنت تستخدم الكرياتين أحادي الهيدرات (3–5 غرام يومياً)، فالتناول اليومي المنتظم أهم بكثير من توقيته قبل أو بعد التمرين.',
      en: 'If you take creatine monohydrate (3–5 g daily), taking it consistently every day matters far more than timing it around your workout.',
    },
  },
  {
    id: 'form-bracing-core',
    category: 'form',
    title: {
      ar: 'تنفّس وثبّت جذعك قبل النزول',
      en: 'Brace Your Core Before Every Heavy Rep',
    },
    body: {
      ar: 'خذ شهيقاً عميقاً إلى البطن وشد عضلات الجذع وكأنك تستعد لضربة خفيفة قبل بدء السكوات أو الديدلفت لحماية العمود الفقري.',
      en: 'Take a deep belly breath and tighten your midsection 360 degrees before initiating squats or deadlifts to stabilize your spine.',
    },
  },
  {
    id: 'form-eccentric-control',
    category: 'form',
    title: {
      ar: 'تحكّم في مرحلة النزول لمدة 2–3 ثوانٍ',
      en: 'Control the Eccentric Lowering Phase',
    },
    body: {
      ar: 'إنزال الوزن ببطء وتحكم يزيد التوتر الميكانيكي على العضلة المستهدفة ويقلل الضغط المفاجئ على الأوتار والمفاصل.',
      en: 'Lowering the weight over a controlled 2–3 seconds increases mechanical tension on the target muscle and protects your tendons.',
    },
  },
  {
    id: 'form-scapular-retraction',
    category: 'form',
    title: {
      ar: 'ثبّت لوحي الكتف في تمارين الدفع',
      en: 'Set Your Shoulder Blades on Presses',
    },
    body: {
      ar: 'اسحب لوحي الكتف للخلف والأسفل على البنش برس لتوفير قاعدة ثابتة للذراعين وتخفيف الحمل عن مفصل الكتف الأمامي.',
      en: 'Pull your shoulder blades back and down into the bench before pressing to create a stable base and protect your anterior shoulders.',
    },
  },
  {
    id: 'form-full-rom',
    category: 'form',
    title: {
      ar: 'المدى الحركي الكامل يسبق زيادة الوزن',
      en: 'Own Full Range of Motion Before Adding Load',
    },
    body: {
      ar: 'إتقان التمدد والانقباض الكاملين بوزن مضبوط يحقق تحفيزاً عضلياً أعلى وأكثر أماناً من نصف تكرارات بأوزان زائدة.',
      en: 'Working through a controlled full range of motion stimulates more hypertrophy safely than cutting reps short with ego weight.',
    },
  },
  {
    id: 'form-bar-path',
    category: 'form',
    title: {
      ar: 'حافظ على مسار قريب للبار في السحب',
      en: 'Keep the Bar Close on Hinges and Pulls',
    },
    body: {
      ar: 'في الديدلفت والتجديف بالبار، إبقاء البار ملاصقاً للساقين يقلل ذراع العزم على أسفل الظهر ويجعل السحب أكثر كفاءة.',
      en: 'During deadlifts and barbell rows, keeping the bar close to your shins and thighs reduces lower-back torque and improves leverage.',
    },
  },
];

export function pickRandomTipIndex(excludeIndex?: number): number {
  if (FITNESS_TIPS.length <= 1) return 0;
  let next = Math.floor(Math.random() * FITNESS_TIPS.length);
  if (excludeIndex !== undefined && next === excludeIndex) {
    next = (next + 1 + Math.floor(Math.random() * (FITNESS_TIPS.length - 1))) % FITNESS_TIPS.length;
  }
  return next;
}
