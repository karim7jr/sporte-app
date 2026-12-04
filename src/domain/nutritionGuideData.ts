import { BilingualText } from './types';

export type FoodCategoryId = 'protein' | 'carbs' | 'healthy_fats' | 'fruits';

export interface AllowedPortionItem {
  item: BilingualText;
  portion: BilingualText;
}

export interface FoodCategoryGuide {
  id: FoodCategoryId;
  name: BilingualText;
  dailyRule: BilingualText;
  allowedPortions: AllowedPortionItem[];
}

export interface IdealDayItem {
  key: 'protein' | 'carbs' | 'healthy_fats' | 'fruits' | 'vegetables';
  label: BilingualText;
  rule: BilingualText;
}

export const NUTRITION_DAILY_GUIDELINES = {
  waterLiters: 3,
  essentials: {
    ar: ['شرب 3 لتر ماء يومياً', 'تناول الشايات العشبية والخضراء', 'الالتزام بالنشاط البدني'],
    en: ['Drink 3 liters of water daily', 'Include herbal & green teas', 'Stay physically active daily'],
  },
  idealDayDistribution: [
    {
      key: 'protein',
      label: { ar: 'البروتين', en: 'Protein' },
      rule: {
        ar: '3 حصص (فطور + غداء + عشاء لبن/حليب أو سناك)',
        en: '3 servings (breakfast + lunch + yogurt/milk dinner or snack)',
      },
    },
    {
      key: 'carbs',
      label: { ar: 'النشويات', en: 'Carbohydrates' },
      rule: {
        ar: 'حصتان فقط (فطور + غداء، ممنوع مساءً، أو فطور/غداء + سناك)',
        en: '2 servings only (breakfast + lunch, avoid at dinner, or 1 main + 1 snack)',
      },
    },
    {
      key: 'healthy_fats',
      label: { ar: 'الدهون الصحية', en: 'Healthy Fats' },
      rule: {
        ar: 'حصتان فقط (فطور أو غداء أو سناك)',
        en: '2 servings only (at breakfast, lunch, or snack)',
      },
    },
    {
      key: 'fruits',
      label: { ar: 'الفواكه', en: 'Fruits' },
      rule: {
        ar: 'حصة فاكهة طازجة + حصة فاكهة مجففة',
        en: '1 fresh fruit serving + 1 dried fruit serving',
      },
    },
    {
      key: 'vegetables',
      label: { ar: 'الخضار', en: 'Vegetables' },
      rule: {
        ar: 'مفتوحة حد الشبع (ما عدا النشوية مثل البطاطا والجزر فتؤخذ باعتدال)',
        en: 'Unlimited until satisfied (moderate starchy veggies like potatoes & carrots)',
      },
    },
  ] as IdealDayItem[],
  sampleDayPlan: {
    breakfast: {
      ar: 'رغيف خبز أسمر + بيضتين + مكدوسة',
      en: '1 whole-wheat flatbread + 2 eggs + 1 drained makdous',
    },
    lunch: {
      ar: 'ملاعق رز + مكسيكانو + سلطة',
      en: 'Portioned rice + chicken mexicano + fresh salad',
    },
    dinner: {
      ar: 'زبدية لبن + ملعقة شيا + رشة قرفة',
      en: '1 bowl yogurt + 1 tsp chia seeds + pinch of cinnamon',
    },
    snacks: {
      ar: ['سناك 1: تفاحة', 'سناك 2: 3 تمرات'],
      en: ['Snack 1: 1 fresh apple', 'Snack 2: 3 dates'],
    },
  },
};

export const FOOD_CATEGORIES_GUIDE: FoodCategoryGuide[] = [
  {
    id: 'protein',
    name: { ar: 'البروتين', en: 'Protein' },
    dailyRule: {
      ar: '3 حصص يومياً (فطور + غداء + عشاء لبن أو حليب)',
      en: '3 servings daily (breakfast + lunch + yogurt or milk at dinner)',
    },
    allowedPortions: [
      {
        item: { ar: 'صدر دجاج منزوع الجلد', en: 'Skinless chicken breast' },
        portion: { ar: 'حد الشبع', en: 'Until comfortably full' },
      },
      {
        item: { ar: 'البيض', en: 'Eggs' },
        portion: { ar: '6 حبات بالأسبوع', en: 'Up to 6 eggs per week' },
      },
      {
        item: { ar: 'حليب بقري', en: 'Cow milk' },
        portion: { ar: '200 مل فقط باليوم', en: '200 ml max per day' },
      },
      {
        item: { ar: 'لبنة لايت', en: 'Light labneh' },
        portion: { ar: 'صحن وسط', en: '1 medium plate' },
      },
      {
        item: { ar: 'جبنة قريش أو بيضاء أو حلوم', en: 'Cottage, white, or halloumi cheese' },
        portion: {
          ar: 'ملاعق قريش / 50 غ حلوم / كعبين بيضاء (مرتين بالأسبوع فقط)',
          en: 'Cottage spoons / 50g halloumi / 2 small white cubes (twice/week max)',
        },
      },
      {
        item: { ar: 'لبن بقري', en: 'Plain cow yogurt' },
        portion: { ar: 'زبدية', en: '1 bowl' },
      },
      {
        item: { ar: 'الأسماك والتونة والسردين', en: 'Fish, canned tuna & sardines' },
        portion: {
          ar: 'مسموحة مع تصفية الزيت وغسل العلبة من المواد الحافظة',
          en: 'Allowed; drain oil thoroughly and rinse canned fish',
        },
      },
    ],
  },
  {
    id: 'carbs',
    name: { ar: 'النشويات', en: 'Carbohydrates' },
    dailyRule: {
      ar: 'نوعان فقط (فطور + غداء)، ممنوع مساءً',
      en: '2 portions daily (breakfast + lunch), none in the evening',
    },
    allowedPortions: [
      {
        item: { ar: 'البرغل', en: 'Bulgur' },
        portion: { ar: '10 ملاعق', en: '10 tbsp' },
      },
      {
        item: { ar: 'الشوفان', en: 'Oats' },
        portion: { ar: '4 ملاعق طعام', en: '4 tbsp' },
      },
      {
        item: { ar: 'البوشار', en: 'Air-popped popcorn' },
        portion: { ar: 'صحن متوسط', en: '1 medium bowl' },
      },
      {
        item: { ar: 'البليلة', en: 'Boiled wheat / corn' },
        portion: { ar: 'كوب أو عرنوس', en: '1 cup or 1 cob' },
      },
      {
        item: { ar: 'الفريكة', en: 'Freekeh' },
        portion: { ar: '10 ملاعق طعام', en: '10 tbsp' },
      },
      {
        item: { ar: 'خبز أسمر أو شوفان', en: 'Whole-wheat or oat bread' },
        portion: { ar: 'رغيف', en: '1 loaf' },
      },
      {
        item: { ar: 'التوست الأسمر', en: 'Whole-wheat toast' },
        portion: { ar: 'شريحتان فقط بالأسبوع', en: '2 slices max per week' },
      },
      {
        item: { ar: 'البطاطا', en: 'Potato' },
        portion: { ar: 'حبة كبيرة', en: '1 large potato' },
      },
      {
        item: { ar: 'الكينوا', en: 'Quinoa' },
        portion: { ar: 'ملاعق محددة', en: 'Measured spoons' },
      },
      {
        item: { ar: 'الأرز', en: 'Rice' },
        portion: { ar: 'ملاعق محددة (مرتين بالأسبوع فقط)', en: 'Measured spoons (twice/week max)' },
      },
      {
        item: { ar: 'كستناء مشوية', en: 'Roasted chestnuts' },
        portion: { ar: '6 حبات', en: '6 pieces' },
      },
      {
        item: { ar: 'البقوليات', en: 'Legumes' },
        portion: { ar: 'نصف كوب', en: '1/2 cup' },
      },
      {
        item: { ar: 'المعكرونة', en: 'Pasta' },
        portion: {
          ar: 'نصف كوب بعد السلق مع بروتين وخضار',
          en: '1/2 cup cooked paired with protein & vegetables',
        },
      },
      {
        item: { ar: 'الطحين', en: 'Flour' },
        portion: {
          ar: 'الأفضل شوفان أو لوز أو ذرة (الأبيض باعتدال)',
          en: 'Prefer oat, almond, or corn flour (white flour sparingly)',
        },
      },
    ],
  },
  {
    id: 'healthy_fats',
    name: { ar: 'الدهون الصحية', en: 'Healthy Fats' },
    dailyRule: {
      ar: 'نوعان فقط (حصة بوجبة الفطور أو الغداء أو السناك)',
      en: '2 portions daily (at breakfast, lunch, or snack)',
    },
    allowedPortions: [
      {
        item: { ar: 'زيتون / عطون', en: 'Olives' },
        portion: { ar: '5 حبات', en: '5 olives' },
      },
      {
        item: { ar: 'مكدوس', en: 'Makdous' },
        portion: { ar: 'قطعة منشفة تماماً من الزيت', en: '1 piece thoroughly drained of oil' },
      },
      {
        item: { ar: 'أفوكادو', en: 'Avocado' },
        portion: { ar: 'نصف حبة (سناك أو فطور)', en: '1/2 avocado (snack or breakfast)' },
      },
      {
        item: { ar: 'مكسرات نيئة غير محمصة/مملحة', en: 'Raw unsalted nuts' },
        portion: {
          ar: 'نوع واحد فقط باليوم (الجوز: 4 حبات فقط)',
          en: '1 type per day (walnuts: 4 halves max)',
        },
      },
      {
        item: { ar: 'بذور الشيا والكتان', en: 'Chia & flax seeds' },
        portion: { ar: 'ملعقة صغيرة يومياً', en: '1 tsp daily' },
      },
      {
        item: { ar: 'كاكاو أو شوكولا داكنة', en: 'Raw cocoa or dark chocolate' },
        portion: {
          ar: 'ملعقة طعام كاكاو أو قطعة بحجم علبة الكبريت (مرتين بالأسبوع)',
          en: '1 tbsp cocoa or matchbox-sized piece (twice/week)',
        },
      },
      {
        item: { ar: 'زيت الزيتون / الكانولا / جوز الهند / السمسم', en: 'Olive, canola, coconut, or sesame oil' },
        portion: { ar: 'ملعقة واحدة باليوم فقط', en: '1 spoon per day max' },
      },
      {
        item: { ar: 'جوز الهند', en: 'Coconut' },
        portion: {
          ar: 'قطعتان صغار طازج أو ملعقتان صغار مبشور',
          en: '2 small fresh pieces or 2 tsp shredded',
        },
      },
      {
        item: { ar: 'الطحينة', en: 'Tahini' },
        portion: { ar: 'ملعقة طعام فقط (بديل زيت الزيتون)', en: '1 tbsp max (replaces olive oil)' },
      },
      {
        item: { ar: 'بذر الشمس غير المملح', en: 'Unsalted sunflower seeds' },
        portion: { ar: 'رشة', en: '1 light sprinkle' },
      },
      {
        item: { ar: 'زبدة الفول السوداني (خالية من السكر)', en: 'Sugar-free peanut butter' },
        portion: { ar: 'ملعقة صغيرة', en: '1 tsp' },
      },
    ],
  },
  {
    id: 'fruits',
    name: { ar: 'الفاكهة الطازجة والمجففة', en: 'Fresh & Dried Fruits' },
    dailyRule: {
      ar: 'نوع فاكهة طازجة (بحجم قبضة اليد) + نوع فاكهة مجففة. يمنع أكل الفاكهة في حال شرب عصير أو كوكتيل.',
      en: '1 fist-sized fresh fruit + 1 dried fruit serving. Skip fruit on days you drink juice or smoothies.',
    },
    allowedPortions: [
      {
        item: { ar: 'تمر', en: 'Dates' },
        portion: {
          ar: '3 حبات (يسمح به يومياً عند التعب/الصداع أو قبل الرياضة بربع ساعة - ممنوع مع الشوندر أو المانجا)',
          en: '3 dates (allowed daily for fatigue/headache or 15m pre-workout; avoid with beetroot or mango)',
        },
      },
      {
        item: { ar: 'تين مجفف', en: 'Dried figs' },
        portion: { ar: '1 حبة', en: '1 piece' },
      },
      {
        item: { ar: 'مشمش مجفف', en: 'Dried apricots' },
        portion: { ar: '2 حبة', en: '2 pieces' },
      },
      {
        item: { ar: 'زبيب', en: 'Raisins' },
        portion: { ar: 'رشة', en: '1 small sprinkle' },
      },
      {
        item: { ar: 'عسل', en: 'Honey' },
        portion: { ar: 'ملعقة', en: '1 spoon' },
      },
    ],
  },
];

export const NUTRITION_GENERAL_NOTES = {
  oatsUsage: {
    ar: 'يستخدم الشوفان الرقائق مع الشوربات والسلطات، أما المطحون فللحلويات.',
    en: 'Use rolled oats in soups and salads, and ground oat flour for healthy desserts.',
  } satisfies BilingualText,
};
