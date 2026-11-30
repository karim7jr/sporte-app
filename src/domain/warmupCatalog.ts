import { BilingualText, MuscleGroup, SessionExercise } from './types';

export interface WarmupExercise {
  id: string;
  name: BilingualText;
  prescription: BilingualText;
  cue: BilingualText;
}

export const WARMUP_BY_MUSCLE: Record<MuscleGroup, WarmupExercise[]> = {
  chest: [
    {
      id: 'chest_arm_circles',
      name: { ar: 'دوائر وتأرجح الذراعين', en: 'Arm Circles & Cross Swings' },
      prescription: { ar: 'مجموعتان × 12 تكرار', en: '2 × 12 reps' },
      cue: {
        ar: 'افتح صدرك للأمام والخلف بحركة سلسة لزيادة تدفق الدم لمفصل الكتف.',
        en: 'Sweep arms across chest and open wide smoothly to warm the shoulder capsule.',
      },
    },
    {
      id: 'chest_band_dislocates',
      name: { ar: 'فتح الكتفين بالمطاط أو العصا', en: 'Shoulder Pass-Throughs' },
      prescription: { ar: 'مجموعتان × 10 تكرارات', en: '2 × 10 reps' },
      cue: {
        ar: 'امسك مطاطاً أو عصا بقبضة واسعة ومرره فوق الرأس للخلف دون ثني المرفقين.',
        en: 'Use a wide grip with a band or dowel, arcing overhead with straight elbows.',
      },
    },
    {
      id: 'chest_scapular_pushups',
      name: { ar: 'ضغط لوحي الكتف', en: 'Scapular Push-Ups' },
      prescription: { ar: 'مجموعتان × 10 تكرارات', en: '2 × 10 reps' },
      cue: {
        ar: 'بذراعين مفرودتين في وضع الضغط، قرّب لوحي الكتف وباعد بينهما لتحسين ثبات البنش.',
        en: 'Keep elbows locked in a plank and glide shoulder blades together and apart.',
      },
    },
    {
      id: 'chest_open_book',
      name: { ar: 'تدوير الصدر الجانبي', en: 'Thoracic Open-Book Rotation' },
      prescription: { ar: 'مجموعة × 8 لكل جانب', en: '1 × 8 / side' },
      cue: {
        ar: 'استلقِ جانباً وافتح الذراع العلوية للخلف مع متابعة النظر لتحرير العمود الصدري.',
        en: 'Lie on your side and rotate the top arm open while keeping knees stacked.',
      },
    },
  ],
  back: [
    {
      id: 'back_cat_cow',
      name: { ar: 'تليين الظهر (القطة والجمل)', en: 'Cat-Cow Thoracic Mobility' },
      prescription: { ar: 'مجموعتان × 10 تكرارات', en: '2 × 10 reps' },
      cue: {
        ar: 'قوّس الظهر بلطف ثم مده مع تنفس بطيء لتحضير العمود الفقري للتجديف.',
        en: 'Alternate smoothly between spinal flexion and extension with controlled breathing.',
      },
    },
    {
      id: 'back_pull_aparts',
      name: { ar: 'تقريب لوحي الكتف بالمطاط', en: 'Band Pull-Aparts' },
      prescription: { ar: 'مجموعتان × 12 تكرار', en: '2 × 12 reps' },
      cue: {
        ar: 'اسحب المطاط نحو الصدر مع تثبيت الكتفين للأسفل وتفعيل عضلات منتصف الظهر.',
        en: 'Pull band apart to mid-chest while keeping traps relaxed and scapulae depressed.',
      },
    },
    {
      id: 'back_thread_needle',
      name: { ar: 'تدوير الصدر (إبرة الخيط)', en: 'Thread-the-Needle Reach' },
      prescription: { ar: 'مجموعة × 8 لكل جانب', en: '1 × 8 / side' },
      cue: {
        ar: 'أدخل ذراعاً تحت الجذع ثم ارفعها نحو السقف لفتح عضلات الظهر والكتف الخلفي.',
        en: 'Slide one arm under your torso then rotate smoothly toward the ceiling.',
      },
    },
    {
      id: 'back_lat_stretch',
      name: { ar: 'تمديد اللاتس الديناميكي', en: 'Dynamic Lat Hang / Reach' },
      prescription: { ar: 'مجموعتان × 25 ثانية', en: '2 × 25 sec' },
      cue: {
        ar: 'تعلق بخفة على العقلة أو اسحب الورك للخلف مع مسك إطار ثابت لإطالة اللاتس.',
        en: 'Take a light active hang or hinge hips back holding a rack to lengthen the lats.',
      },
    },
  ],
  legs: [
    {
      id: 'legs_worlds_greatest',
      name: { ar: 'إطالة الورك والصدر الديناميكية', en: "World's Greatest Stretch" },
      prescription: { ar: 'مجموعة × 6 لكل جانب', en: '1 × 6 / side' },
      cue: {
        ar: 'اخطُ للأمام بوضعية لانج عميق، انزل بالمرفق نحو الكاحل ثم افتح الصدر للأعلى.',
        en: 'Step into a deep lunge, drop inside elbow toward ankle, then rotate skyward.',
      },
    },
    {
      id: 'legs_swings',
      name: { ar: 'تأرجح الأرجل أمامي وجانبي', en: 'Front & Lateral Leg Swings' },
      prescription: { ar: 'مجموعتان × 12 لكل رجل', en: '2 × 12 / leg' },
      cue: {
        ar: 'أرجح الساق بتحكم للأمام والخلف ثم للجانب لتليين مفصل الورك والخلفيات.',
        en: 'Hold a support and swing each leg forward-back and side-to-side under control.',
      },
    },
    {
      id: 'legs_squat_pry',
      name: { ar: 'سكوات عميق مع فتح الوركين', en: 'Bodyweight Squat Pry' },
      prescription: { ar: 'مجموعتان × 30 ثانية', en: '2 × 30 sec' },
      cue: {
        ar: 'انزل لأسفل السكوات وادفع الركبتين للخارج بالمرفقين مع ثبات الكعبين على الأرض.',
        en: 'Sit into a deep squat, gently press knees outward with elbows, keep heels planted.',
      },
    },
    {
      id: 'legs_glute_bridge',
      name: { ar: 'جسر الأرداف مع ثبات', en: 'Paused Glute Bridges' },
      prescription: { ar: 'مجموعتان × 12 تكرار', en: '2 × 12 reps' },
      cue: {
        ar: 'ارفع الحوض بالضغط على الكعبين واثبت ثانيتين في الأعلى لتنشيط الأرداف.',
        en: 'Drive through heels, squeeze glutes for 2 seconds at the top without overarching.',
      },
    },
  ],
  shoulders: [
    {
      id: 'shoulders_dislocates',
      name: { ar: 'تحمية محيط الكتف بالمطاط', en: 'Band Shoulder Pass-Throughs' },
      prescription: { ar: 'مجموعتان × 10 تكرارات', en: '2 × 10 reps' },
      cue: {
        ar: 'حركة قوسية بطيئة فوق الرأس لفتح الكتف الأمامي والعلوي دون شد.',
        en: 'Arc smoothly overhead with relaxed traps to improve overhead range.',
      },
    },
    {
      id: 'shoulders_wall_slides',
      name: { ar: 'انزلاق الذراعين على الحائط', en: 'Scapular Wall Slides' },
      prescription: { ar: 'مجموعتان × 10 تكرارات', en: '2 × 10 reps' },
      cue: {
        ar: 'أسند ظهرك وذراعيك للحائط وارفع الساعدين للأعلى مع إبقاء المرفقين ملامسين.',
        en: 'Keep ribs down and glide forearms up the wall while maintaining contact.',
      },
    },
    {
      id: 'shoulders_ytw',
      name: { ar: 'رفرفة Y-T-W لتفعيل الكتف', en: 'Prone / Standing Y-T-W Raises' },
      prescription: { ar: 'مجموعتان × 8 لكل شكل', en: '2 × 8 each' },
      cue: {
        ar: 'بوزن الجسم أو وزن خفيف جداً، فعّل الكتف الخلفي والعضلات المثبتة للوح الكتف.',
        en: 'Use light control to prime rear delts, mid-traps, and rotator cuff.',
      },
    },
    {
      id: 'shoulders_rotations',
      name: { ar: 'تدوير الكتف الخارجي والداخلي', en: '90/90 Shoulder Rotations' },
      prescription: { ar: 'مجموعتان × 10 لكل جانب', en: '2 × 10 / side' },
      cue: {
        ar: 'اثنِ المرفق 90 درجة بمستوى الكتف ودوّر الساعد للأعلى والأسفل بسلاسة.',
        en: 'Keep upper arms at shoulder height and smoothly rotate forearms up and down.',
      },
    },
  ],
  arms: [
    {
      id: 'arms_wrist_mobility',
      name: { ar: 'تدوير وتليين الرسغين والساعدين', en: 'Wrist Circles & Forearm Rocks' },
      prescription: { ar: 'مجموعتان × 12 تكرار', en: '2 × 12 reps' },
      cue: {
        ar: 'مرّر الوزن بلطف على راحتي اليدين وحرّك الرسغ في كل الاتجاهات قبل حمل البار.',
        en: 'Warm up wrist flexors and extensors before gripping heavy bars or cables.',
      },
    },
    {
      id: 'arms_elbow_sweeps',
      name: { ar: 'تحمية مفصل المرفق الديناميكية', en: 'Dynamic Elbow Flexion Sweeps' },
      prescription: { ar: 'مجموعتان × 15 تكرار', en: '2 × 15 reps' },
      cue: {
        ar: 'اثنِ وافرد الذراعين بسلاسة لضخ الدم حول وتر البايسبس والترايسبس.',
        en: 'Perform smooth full-ROM curls and extensions with bodyweight to lubricate elbows.',
      },
    },
    {
      id: 'arms_overhead_triceps',
      name: { ar: 'تمديد ديناميكي للترايسبس', en: 'Overhead Triceps Dynamic Reach' },
      prescription: { ar: 'مجموعتان × 10 لكل جانب', en: '2 × 10 / side' },
      cue: {
        ar: 'ارفع المرفق بجانب الرأس ووجّه الكف بين لوحي الكتف ثم افرد بتحكم.',
        en: 'Reach hand behind neck, gently pulse overhead stretch, and extend cleanly.',
      },
    },
    {
      id: 'arms_band_pump',
      name: { ar: 'تفعيل البايسبس والترايسبس الخفيف', en: 'Light Band Curl-to-Pushdown' },
      prescription: { ar: 'مجموعتان × 12 تكرار', en: '2 × 12 reps' },
      cue: {
        ar: 'حركة سريعة ومنضبطة لتحضير الأوتار والمفاصل لأحمال الذراعين.',
        en: 'Controlled light reps to bring warmth into biceps and triceps tendons.',
      },
    },
  ],
  core: [
    {
      id: 'core_cat_cow',
      name: { ar: 'إمالة الحوض والعمود الفقري', en: 'Cat-Cow Pelvic Tilts' },
      prescription: { ar: 'مجموعتان × 10 تكرارات', en: '2 × 10 reps' },
      cue: {
        ar: 'استشعر التفاف الحوض للأمام والخلف مع شد خفيف لأسفل البطن.',
        en: 'Practice posterior and anterior pelvic tilt to engage lower abs.',
      },
    },
    {
      id: 'core_dead_bug',
      name: { ar: 'تمرين الحشرة الميتة للثبات', en: 'Controlled Dead Bug' },
      prescription: { ar: 'مجموعتان × 8 لكل جانب', en: '2 × 8 / side' },
      cue: {
        ar: 'ألصق أسفل الظهر بالأرض ومد الذراع والساق المتعاكستين ببطء مع الزفير.',
        en: 'Press lower back flat into the floor while extending opposite arm and leg.',
      },
    },
    {
      id: 'core_bird_dog',
      name: { ar: 'التوازن المتقاطع (Bird-Dog)', en: 'Bird-Dog Reach & Hold' },
      prescription: { ar: 'مجموعتان × 8 لكل جانب', en: '2 × 8 / side' },
      cue: {
        ar: 'مد الذراع للأمام والساق للخلف مع ثبات الجذع دون التواء الورك.',
        en: 'Extend opposite arm and leg smoothly while keeping hips level.',
      },
    },
    {
      id: 'core_wipers',
      name: { ar: 'تدوير الحوض بالركبتين', en: 'Bent-Knee Thoracic Wipers' },
      prescription: { ar: 'مجموعة × 10 لكل جانب', en: '1 × 10 / side' },
      cue: {
        ar: 'اثنِ الركبتين وأملهما من جانب لآخر بتحكم مع تثبيت الكتفين على الأرض.',
        en: 'Rock bent knees side-to-side under control with shoulder blades anchored.',
      },
    },
  ],
};

export function getPrimaryMuscleGroup(exercises: SessionExercise[]): MuscleGroup {
  if (exercises.length === 0) return 'chest';

  const scores = new Map<MuscleGroup, number>();
  for (const item of exercises) {
    const prev = scores.get(item.exercise.muscle) ?? 0;
    // Slightly prioritize compound movements as primary session focus on ties
    const weight = item.exercise.isCompound ? 1.25 : 1;
    scores.set(item.exercise.muscle, prev + weight);
  }

  let bestMuscle: MuscleGroup = exercises[0].exercise.muscle;
  let bestScore = -1;
  for (const [muscle, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestMuscle = muscle;
    }
  }
  return bestMuscle;
}
