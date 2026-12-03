import { BilingualText } from './types';

export type WeightLossTrack = 'chronic' | 'healthy';

export type RehabConditionCategory = 'disc' | 'neck_shoulder' | 'knee' | 'recovery';

export interface WeightLossProgram {
  id: string;
  track: WeightLossTrack;
  templateId: string;
  durationWeeks: number;
  daysPerWeek: number;
  intensityLabel: BilingualText;
  title: BilingualText;
  targetAudience: BilingualText;
  summary: BilingualText;
  calorieGuidance: BilingualText;
  weeklyPlan: { ar: readonly string[]; en: readonly string[] };
  safetyNotes: BilingualText;
}

export interface PhysicalConditionProgram {
  id: string;
  condition: RehabConditionCategory;
  templateId: string;
  daysPerWeek: number;
  sessionMinutes: number;
  title: BilingualText;
  conditionBadge: BilingualText;
  summary: BilingualText;
  safeMovements: { ar: readonly string[]; en: readonly string[] };
  avoidMovements: { ar: readonly string[]; en: readonly string[] };
  precautions: BilingualText;
}

export const WEIGHT_LOSS_PROGRAMS: WeightLossProgram[] = [
  // Track 1: Chronic Medical Conditions
  {
    id: 'wl_diabetes_insulin',
    track: 'chronic',
    templateId: 'wl_chronic_metabolic',
    durationWeeks: 12,
    daysPerWeek: 4,
    intensityLabel: { ar: 'شدة خفيفة إلى متوسطة', en: 'Light to Moderate' },
    title: {
      ar: 'تنحيف وضبط السكري النوع الثاني ومقاومة الإنسولين',
      en: 'Fat Loss for Type 2 Diabetes & Insulin Resistance',
    },
    targetAudience: {
      ar: 'مناسب لمرضى السكري النوع الثاني ومقاومة الإنسولين',
      en: 'Designed for Type 2 diabetes & insulin sensitivity',
    },
    summary: {
      ar: 'برنامج يجمع المشي بعد الوجبات مع مقاومة خفيفة منتظمة لتحسين امتصاص الجلوكوز وحرق الدهون بأمان دون هبوط حاد بالسكر.',
      en: 'Pairs post-meal walking with controlled low-impact resistance to improve glucose uptake and burn fat safely without sudden hypoglycemia.',
    },
    calorieGuidance: {
      ar: 'عجز لطيف 250–350 سعرة · توزيع الكربوهيدرات المعقدة على الوجبات · بروتين كافٍ لحماية العضل',
      en: 'Gentle 250–350 kcal deficit · Evenly spaced complex carbs · High-protein meals for satiety',
    },
    weeklyPlan: {
      ar: [
        '4 أيام أسبوعياً: 25 دقيقة مقاومة منخفضة الصدمات + 15 دقيقة مشي بعد الغداء أو العشاء.',
        'هدف الخطوات: 5,500 إلى 7,500 خطوة يومياً بوتيرة مريحة.',
        'فحص سكر الدم قبل التمرين وبعده عند تغيير الجهد، وحمل مصدر سكر سريع احتياطياً.',
      ],
      en: [
        '4 days/week: 25-min low-impact strength session + 15-min post-meal walk.',
        'Daily steps target: 5,500 to 7,500 comfortable steps.',
        'Check blood glucose before and after sessions and keep fast-acting carbs nearby.',
      ],
    },
    safetyNotes: {
      ar: 'استشر طبيبك لضبط توقيت الأدوية أو الإنسولين مع النشاط البدني، وتجنب التمرين الشاق على معدة فارغة تماماً.',
      en: 'Consult your physician regarding medication/insulin timing and avoid intense fasting workouts.',
    },
  },
  {
    id: 'wl_hypertension_cardio',
    track: 'chronic',
    templateId: 'wl_chronic_metabolic',
    durationWeeks: 10,
    daysPerWeek: 4,
    intensityLabel: { ar: 'مجهود هوائي مستقر', en: 'Steady Aerobic Pace' },
    title: {
      ar: 'تنحيف لمرضى ارتفاع ضغط الدم وحالات القلب المستقرة',
      en: 'Fat Loss for Hypertension & Stable Heart Health',
    },
    targetAudience: {
      ar: 'مناسب لارتفاع ضغط الدم المستقر بإشراف طبي',
      en: 'Built for medically cleared, controlled hypertension',
    },
    summary: {
      ar: 'يركز على التنفس المنتظم أثناء الحركة، تجنب حبس النفس أو الأوزان الثقيلة، مع كارديو متدرج يخفض الوزن ويدعم صحة الأوعية الدموية.',
      en: 'Emphasizes steady breathing, avoids breath-holding (Valsalva) or straining lifts, and builds gradual aerobic calorie burn.',
    },
    calorieGuidance: {
      ar: 'عجز 300 سعرة · تقليل الصوديوم (أقل من 2غ) · زيادة الألياف والبوتاسيوم من الخضار',
      en: '300 kcal deficit · Lower sodium (<2g/day) · Potassium & fiber-rich whole foods',
    },
    weeklyPlan: {
      ar: [
        'إحماء وتبريد إلزاميان لمدة 6–8 دقائق لتجنب التغير المفاجئ في الضغط.',
        '3–4 جلسات أسبوعياً بمعدل جهد مريح (تستطيع التحدث أثناء الحركة بسهولة).',
        'الامتناع عن حبس النفس في أي تمرين، والزفير دائماً مع الجهد.',
      ],
      en: [
        'Mandatory 6–8 min gradual warmup and cooldown to prevent sudden BP swings.',
        '3–4 weekly sessions at a conversational effort level (RPE 5–6).',
        'Never hold breath during sets—exhale steadily through every effort phase.',
      ],
    },
    safetyNotes: {
      ar: 'توقف فوراً عن التمرين عند الشعور بدوار، ألم في الصدر، أو ضيق غير معتاد في التنفس، وتابع قياس الضغط بانتظام.',
      en: 'Stop immediately if dizziness, chest pressure, or unusual shortness of breath occurs, and follow physician clearance.',
    },
  },
  {
    id: 'wl_asthma_thyroid_joints',
    track: 'chronic',
    templateId: 'wl_chronic_joint_friendly',
    durationWeeks: 12,
    daysPerWeek: 4,
    intensityLabel: { ar: 'صديق للمفاصل والتنفس', en: 'Joint & Breath Friendly' },
    title: {
      ar: 'تنحيف لحالات الربو، خمول الغدة الدرقية، وخشونة المفاصل',
      en: 'Weight Loss for Asthma, Hypothyroidism & Joint Sensitivity',
    },
    targetAudience: {
      ar: 'مناسب للربو أو الغدة الدرقية أو الوزن الزائد مع ألم المفاصل',
      en: 'Tailored for asthma, thyroid care, or joint-sensitive fat loss',
    },
    summary: {
      ar: 'نظام حرق دهون بدون قفز أو صدمات مع فترات راحة مريحة لتفادي ضيق التنفس وبناء لياقة تدريجية تدعم الحرق اليومي.',
      en: 'Zero-jump fat-burning schedule with paced recovery intervals to protect airways and joints while steadily raising daily expenditure.',
    },
    calorieGuidance: {
      ar: 'عجز تدريجي 250–350 سعرة · بروتين عالٍ (1.4غ/كغ) · شرب ماء منتظم وألياف للشبع',
      en: 'Gradual 250–350 kcal deficit · High protein (1.4g/kg) · Hydration & high-volume fiber',
    },
    weeklyPlan: {
      ar: [
        'تدرّج بطيء في أول 10 دقائق من الإحماء التنفسي والعضلي قبل رفع النبض.',
        '3 جلسات تمارين مقاومة ثابتة ولطيفة + مشي هادئ في باقي الأيام.',
        'راحة 60–90 ثانية كاملة بين التمارين عند وجود حساسية صدرية.',
      ],
      en: [
        '10-min gradual breathing and mobility ramp-up before main sets.',
        '3 joint-safe strength sessions + steady low-impact walking on alternate days.',
        'Take full 60–90 sec recovery between sets to keep breathing calm.',
      ],
    },
    safetyNotes: {
      ar: 'احتفظ ببخاخ الربو قريباً عند وجود ربو، والتزم بمواعيد علاج الغدة الدرقية وتوجيهات طبيبك.',
      en: 'Keep prescribed rescue inhaler nearby if asthmatic and maintain regular thyroid follow-ups.',
    },
  },

  // Track 2: Completely Healthy (No Chronic Diseases)
  {
    id: 'wl_healthy_hiit',
    track: 'healthy',
    templateId: 'wl_healthy_hiit_burn',
    durationWeeks: 8,
    daysPerWeek: 5,
    intensityLabel: { ar: 'شدة عالية وحرق سريع', en: 'High-Intensity Burn' },
    title: {
      ar: 'برنامج حرق الدهون المكثف للأصحاء (HIIT + مقاومة)',
      en: 'Healthy Intensive Fat Loss (HIIT + Resistance)',
    },
    targetAudience: {
      ar: 'مخصص لمن لا يعاني من أي أمراض مزمنة أو إصابات مفصلية',
      en: 'For healthy individuals with zero chronic conditions or joint injuries',
    },
    summary: {
      ar: 'يرفع معدل الأيض وحرق السعرات عبر دمج تمارين المقاومة الديناميكية مع فواصل HIIT عالية الشدة ونشاط يومي مرتفع.',
      en: 'Maximizes calorie burn and metabolic conditioning by pairing dynamic compound workouts with structured HIIT intervals.',
    },
    calorieGuidance: {
      ar: 'عجز 450–500 سعرة · بروتين 1.8–2.0غ/كغ · ترطيب 3 لتر ماء يومياً',
      en: '450–500 kcal deficit · 1.8–2.0g/kg protein · 3L daily hydration',
    },
    weeklyPlan: {
      ar: [
        '3 جلسات مقاومة كاملة + جلستان HIIT مدة كل منهما 25–35 دقيقة.',
        'هدف 9,000 إلى 11,000 خطوة يومياً لرفع الحرق غير الرياضي (NEAT).',
        'يومان راحة نشطة مع نوم لا يقل عن 7 ساعات لدعم الاستشفاء.',
      ],
      en: [
        '3 full-body resistance workouts + 2 structured HIIT sessions (25–35 min).',
        '9,000–11,000 daily steps to keep non-exercise calorie burn high.',
        '2 active recovery days with 7+ hours sleep to sustain performance.',
      ],
    },
    safetyNotes: {
      ar: 'مناسب للأصحاء بدنياً فقط؛ في حال ظهور أي دوار أو ألم حاد يجب تخفيف الشدة فوراً.',
      en: 'Intended for healthy individuals; reduce intensity or pause if dizziness or sharp pain appears.',
    },
  },
  {
    id: 'wl_healthy_lean_cut',
    track: 'healthy',
    templateId: 'wl_healthy_lean_cut',
    durationWeeks: 10,
    daysPerWeek: 4,
    intensityLabel: { ar: 'تنشيف وحفظ الكتلة العضلية', en: 'Lean Cut & Muscle Retention' },
    title: {
      ar: 'برنامج التنشيف الرياضي والحفاظ على العضل للأصحاء',
      en: 'Healthy Athletic Lean Cut (Preserve Muscle)',
    },
    targetAudience: {
      ar: 'للأصحاء الراغبين بنزول الدهون وإبراز الكتلة العضلية',
      en: 'For healthy users targeting fat loss while maintaining strength & muscle',
    },
    summary: {
      ar: 'يعتمد على أوزان مركبة متوسطة-ثقيلة مع عجز سعرات محسوب وبروتين عالٍ ليفقد الجسم الدهون الصافية مع بقاء القوة العضلية.',
      en: 'Combines heavy compound lifting with a controlled calorie deficit and elevated protein so weight loss comes from fat, not muscle.',
    },
    calorieGuidance: {
      ar: 'عجز 350–450 سعرة · بروتين عالٍ 2.0غ/كغ · كربوهيدرات حول وقت التمرين',
      en: '350–450 kcal deficit · 2.0g/kg protein · Carbs timed around lifting sessions',
    },
    weeklyPlan: {
      ar: [
        '4 أيام تدريب مقاومة (علوي / سفلي) مع تتبع الحمل التدريجي.',
        '20 دقيقة مشي سريع أو ركض خفيف بعد التمرين أو في أيام الراحة.',
        'نسبة خسارة وزن مستهدفة 0.5% إلى 0.8% من وزن الجسم أسبوعياً.',
      ],
      en: [
        '4 lifting days/week (Upper/Lower) tracking progressive overload.',
        '20 min brisk incline walk or easy jog post-workout or on rest days.',
        'Target steady fat loss of 0.5%–0.8% of bodyweight per week.',
      ],
    },
    safetyNotes: {
      ar: 'استخدم مؤشر التعافي وأسبوع التخفيف (Deload) إذا انخفضت أوزانك 3 جلسات متتالية.',
      en: 'Monitor your Recovery Score and take a deload week if strength drops for 3 straight sessions.',
    },
  },
  {
    id: 'wl_healthy_kickstart',
    track: 'healthy',
    templateId: 'home_lower_burn',
    durationWeeks: 6,
    daysPerWeek: 4,
    intensityLabel: { ar: 'بداية متدرجة للأصحاء', en: 'Progressive Healthy Start' },
    title: {
      ar: 'برنامج التنحيف المتوازن للمبتدئين الأصحاء (بالمنزل)',
      en: 'Healthy Home Fat-Burn Kickstart (No Chronic Conditions)',
    },
    targetAudience: {
      ar: 'للأصحاء المبتدئين الراغبين بخسارة وزن واضحة دون معدات',
      en: 'For healthy beginners starting fat loss cleanly from home',
    },
    summary: {
      ar: 'خطة عملية تبدأ بوزن الجسم في المنزل 20–30 دقيقة مع تنظيم الوجبات والخطوات لتحقيق نزول مستدام في الوزن والخصر.',
      en: 'Practical 20–30 min bodyweight training at home paired with clean meal structure and step goals for steady waist reduction.',
    },
    calorieGuidance: {
      ar: 'عجز 350–400 سعرة · إزالة المشروبات السكرية · 3 وجبات مشبعة عالية البروتين',
      en: '350–400 kcal deficit · Cut liquid calories · 3 high-protein whole-food meals',
    },
    weeklyPlan: {
      ar: [
        '4 جلسات منزلية أسبوعياً (أرجل وحرق دهون + جسم كامل).',
        'المشي 8,000 خطوة يومياً أو 30 دقيقة حركة مستمرة.',
        'قياس الوزن مرة أو مرتين أسبوعياً صباحاً لمراقبة المتوسط العام.',
      ],
      en: [
        '4 home sessions weekly alternating full-body strength and metabolic circuits.',
        '8,000 daily steps or 30 min continuous brisk movement.',
        'Log morning weight 1–2 times weekly to track the downward trend.',
      ],
    },
    safetyNotes: {
      ar: 'لا تُهمل الإحماء قبل التمرين وزد الشدة أسبوعياً تدريجياً.',
      en: 'Always warm up first and increase reps or pace gradually each week.',
    },
  },
];

export const PHYSICAL_CONDITION_PROGRAMS: PhysicalConditionProgram[] = [
  {
    id: 'rehab_disc_lumbar',
    condition: 'disc',
    templateId: 'rehab_lumbar_disc',
    daysPerWeek: 4,
    sessionMinutes: 20,
    conditionBadge: { ar: 'الديسك القطني / أسفل الظهر', en: 'Lumbar Disc / Lower Back' },
    title: {
      ar: 'بروتوكول تمارين الانزلاق الغضروفي القطني (الديسك) وآلام أسفل الظهر',
      en: 'Lumbar Disc Herniation & Lower Back Rehabilitation Protocol',
    },
    summary: {
      ar: 'تمارين تثبيت العمود الفقري بوضعية محايدة دون تحميل عمودي أو ثني متكرر للظهر، مستوحاة من مبادئ McGill لتخفيف الضغط على الغضروف.',
      en: 'Neutral-spine core stabilization inspired by McGill Big-3 principles to strengthen back support without axial compression or flexion.',
    },
    safeMovements: {
      ar: [
        'Bird-Dog لتنشيط عضلات الظهر العميقة بتوازن ثابت.',
        'Dead Bug لتقوية البطن دون تقوّس أو ضغط على الفقرات القطنية.',
        'رفع الحوض (Glute Bridge) لتخفيف الحمل عن أسفل الظهر.',
        'المشي القصير المتكرر (10–15 دقيقة) على أرض مستوية.',
      ],
      en: [
        'Bird-Dog for deep spinal extensor endurance in neutral alignment.',
        'Dead Bug for anterior core bracing without lumbar flexion.',
        'Glute Bridge to strengthen hip extensors and unload lower back.',
        'Frequent short, flat-surface walks (10–15 min) for disc hydration.',
      ],
    },
    avoidMovements: {
      ar: [
        'تجنّب الرفعة الميتة (Deadlift) والسكوات الثقيل بالبار على الظهر.',
        'تجنّب تمارين البطن التقليدية (Sit-ups / Crunches) وثني الجذع للأسفل.',
        'تجنّب الالتفاف المفاجئ تحت أي وزن أو القفز العالي.',
      ],
      en: [
        'Avoid heavy Barbell Back Squats, Deadlifts, and Good Mornings.',
        'Avoid traditional Sit-Ups, Crunches, and loaded spinal flexion.',
        'Avoid twisting under load or high-impact jumping.',
      ],
    },
    precautions: {
      ar: 'إذا شعرت بتنميل أو ألم يمتد إلى الساق (عرق النسا) أو ضعف مفاجئ، أوقف التمرين فوراً وراجع طبيب العظام أو العلاج الطبيعي.',
      en: 'Stop immediately and consult a spine specialist or physiotherapist if radiating leg pain, numbness, or tingling increases.',
    },
  },
  {
    id: 'rehab_disc_cervical',
    condition: 'neck_shoulder',
    templateId: 'rehab_cervical_shoulder',
    daysPerWeek: 4,
    sessionMinutes: 20,
    conditionBadge: { ar: 'ديسك الرقبة والكتف', en: 'Cervical Disc & Posture' },
    title: {
      ar: 'تأهيل الديسك الرقبي، شد الرقبة، وتقوس الأكتاف',
      en: 'Cervical Disc, Neck Tension & Rounded Shoulders Rehab',
    },
    summary: {
      ar: 'يركز على تحرير عضلات الرقبة وتقوية لوحي الكتف والظهر العلوي بلطف لتخفيف الضغط عن الفقرات العنقية وتحسين استقامة الرأس.',
      en: 'Relieves cervical spine compression by strengthening upper-back stabilizers, opening chest posture, and training neutral neck alignment.',
    },
    safeMovements: {
      ar: [
        'ملائكة الحائط (Wall Angels) لاستعادة حركة الكتف دون شد الرقبة.',
        'رفع Y-T-W الأرضي لتقوية العضلات المثبتة للوح الكتف.',
        'ضغط الحائط اللطيف مع الحفاظ على الرأس بمحاذاة العمود الفقري.',
        'تمارين سحب الذقن الخفيفة (Chin Tucks) أثناء الجلوس أو الاستناد على الحائط.',
      ],
      en: [
        'Wall Angels for pain-free thoracic & scapular upward rotation.',
        'Prone Floor Y-T-W Raises to strengthen mid/lower trapezius.',
        'Wall Push-Ups with neutral neck alignment and relaxed upper traps.',
        'Gentle Wall Chin Tucks to relieve forward-head cervical strain.',
      ],
    },
    avoidMovements: {
      ar: [
        'تجنّب الضغط خلف الرأس أو الأوزان الثقيلة فوق الرأس.',
        'تجنّب هزّ الكتفين بأوزان ثقيلة (Heavy Shrugs) أو التمرين أثناء شد عضلي حاد.',
        'تجنّب سحب الرقبة باليدين في تمارين البطن.',
      ],
      en: [
        'Avoid behind-the-neck presses/pulldowns and heavy overhead loading.',
        'Avoid heavy barbell shrugs and jerky neck movements.',
        'Never pull on the back of your head during core exercises.',
      ],
    },
    precautions: {
      ar: 'أوقف الجلسة عند الشعور بخدر في الذراع أو الأصابع أو دوخة عنقية، واستشر أخصائي العلاج الطبيعي.',
      en: 'Stop if arm/finger numbness, tingling, or dizziness appears, and consult a physiotherapist.',
    },
  },
  {
    id: 'rehab_knee_care',
    condition: 'knee',
    templateId: 'rehab_knee_joint',
    daysPerWeek: 3,
    sessionMinutes: 20,
    conditionBadge: { ar: 'خشونة وآلام الركبة', en: 'Knee Pain & Arthritis' },
    title: {
      ar: 'برنامج تقوية حول الركبة لمرضى الخشونة وآلام المفاصل',
      en: 'Knee Osteoarthritis & Patellar Pain Joint-Safe Training',
    },
    summary: {
      ar: 'يقوي عضلات الفخذ الأمامية والأرداف بالثبات الحركي (Isometrics) ومدى حركة آمن يقلل الاحتكاك داخل مفصل الركبة.',
      en: 'Builds quadriceps and glute support via controlled isometric holds and hip-dominant movements to offload the knee joint.',
    },
    safeMovements: {
      ar: [
        'ثبات الحائط (Wall Sit) بزاوية مريحة فوق 90 درجة دون ألم.',
        'رفع الحوض (Glute Bridge) لتقوية السلسلة الخلفية دون ضغط على الرضفة.',
        'المشي الهادئ منخفض الصدمات لتنشيط تروية الغضروف.',
      ],
      en: [
        'Supported Wall Sit at a shallow, completely pain-free knee angle.',
        'Glute Bridge for strong hip stability without patellar shear.',
        'Low-impact marching on soft flooring to lubricate the joint.',
      ],
    },
    avoidMovements: {
      ar: [
        'تجنّب القفز، الجري على أسطح صلبة، والسكوات العميق جداً مع الألم.',
        'تجنّب التدوير المفاجئ على ركبة ثابتة أو النزول السريع بدون تحكم.',
      ],
      en: [
        'Avoid box jumps, plyometrics, hard-surface running, and painful deep squats.',
        'Avoid pivoting forcefully on a planted foot or uncontrolled drops.',
      ],
    },
    precautions: {
      ar: 'الشد الخفيف بالعضلة طبيعي، أما أي وخز حاد داخل المفصل أو تورم بعد التمرين فيستوجب تقليل العمق ومراجعة الطبيب.',
      en: 'Mild muscle fatigue is fine; sharp joint pain or post-session swelling means reduce depth and seek medical guidance.',
    },
  },
  {
    id: 'rehab_posture_recovery',
    condition: 'recovery',
    templateId: 'rehab_cervical_shoulder',
    daysPerWeek: 3,
    sessionMinutes: 20,
    conditionBadge: { ar: 'تأهيل الكتف واستعادة الحركة', en: 'Shoulder & Mobility Rehab' },
    title: {
      ar: 'تأهيل أوتار الكتف واستعادة المرونة بعد الإصابات أو الخمول الطويل',
      en: 'Shoulder Tendon Care & Post-Inactivity Mobility Recovery',
    },
    summary: {
      ar: 'برنامج تدريجي آمن لاستعادة المدى الحركي للكتف والظهر بعد الانقطاع أو التهاب الأوتار الخفيف مع تحكم كامل في السرعة.',
      en: 'Controlled tempo protocol to rebuild shoulder tendon tolerance, thoracic mobility, and core stability after inactivity or minor strain.',
    },
    safeMovements: {
      ar: [
        'ضغط الحائط ببطء (3 ثوانٍ نزول) لتقوية الأوتار بأمان.',
        'ملائكة الحائط وتمارين Y-T-W لاستقرار الكتف.',
        'مشي مكاني لتنشيط الدورة الدموية دون إجهاد.',
      ],
      en: [
        'Slow-tempo Wall Push-Ups (3-sec eccentric) for safe tendon loading.',
        'Wall Angels & Prone Y-T-W for balanced rotator cuff control.',
        'Gentle low-impact marching to promote recovery circulation.',
      ],
    },
    avoidMovements: {
      ar: [
        'تجنّب الغطس العميق (Dips) والضغط الواسع بوزن ثقيل.',
        'تجنّب دفع المفصل داخل نطاق الألم الحاد.',
      ],
      en: [
        'Avoid deep bench/parallel dips and wide-grip heavy upright rows.',
        'Never push through pinching or sharp anterior shoulder pain.',
      ],
    },
    precautions: {
      ar: 'التزم بمستوى ألم 0–2 من 10 فقط أثناء التمرين، وامنح الأوتار 48 ساعة للتعافي بين الجلسات.',
      en: 'Keep joint discomfort strictly 0–2/10 and allow 48 hours between shoulder loading days.',
    },
  },
];
