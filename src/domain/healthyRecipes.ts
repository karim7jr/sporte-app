import { HealthyRecipe } from './types';

export const HEALTHY_RECIPES: HealthyRecipe[] = [
  {
    id: 'protein_berry_oats',
    category: 'breakfast',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 8,
    servings: 1,
    kcal: 420,
    proteinG: 32,
    carbsG: 54,
    fatG: 8,
    title: {
      ar: 'شوفان البروتين بالتوت والموز',
      en: 'High-Protein Berry & Banana Oats',
    },
    summary: {
      ar: 'وجبة صباحية مشبعة تمنحك طاقة ثابتة قبل التمرين مع 32 غرام بروتين.',
      en: 'Slow-digesting morning fuel delivering steady pre-workout carbs and 32g protein.',
    },
    ingredients: {
      ar: [
        '60 غ شوفان حبة كاملة',
        '200 مل حليب خالي أو قليل الدسم',
        '1 سكوب بروتين فانيلا (أو 120 غ زبادي يوناني)',
        'نصف موزة مقطعة + 50 غ توت أزرق',
        'رشة قرفة وبذور شيا',
      ],
      en: [
        '60g rolled oats',
        '200ml low-fat milk or unsweetened almond milk',
        '1 scoop vanilla whey protein (or 120g Greek yogurt)',
        '1/2 sliced banana + 50g fresh blueberries',
        'Pinch of cinnamon & 1 tsp chia seeds',
      ],
    },
    steps: {
      ar: [
        'اطبخ الشوفان مع الحليب على نار هادئة لمدة 4–5 دقائق حتى يتماسك.',
        'ارفع الوعاء عن النار واخلط سكوب البروتين جيداً ليذوب بسلاسة.',
        'زيّن الوجه بشرائح الموز والتوت والقرفة وقدّمه دافئاً.',
      ],
      en: [
        'Simmer oats and milk over medium-low heat for 4–5 minutes until creamy.',
        'Remove from heat and stir in protein powder thoroughly until smooth.',
        'Top with sliced banana, blueberries, cinnamon, and chia seeds.',
      ],
    },
  },
  {
    id: 'avocado_egg_omelet',
    category: 'breakfast',
    tags: ['high_protein', 'weight_loss'],
    prepMinutes: 10,
    servings: 1,
    kcal: 340,
    proteinG: 29,
    carbsG: 12,
    fatG: 18,
    title: {
      ar: 'عجة بياض البيض والسبانخ والأفوكادو',
      en: 'Spinach & Avocado Egg White Omelet',
    },
    summary: {
      ar: 'فطور خفيف ومنخفض الكربوهيدرات مثالي لفترة التنشيف مع دهون صحية.',
      en: 'Low-carb, nutrient-dense breakfast ideal for fat loss with clean healthy fats.',
    },
    ingredients: {
      ar: [
        '2 بيضة كاملة + 4 بياض بيض',
        'حفنة سبانخ طازجة مفرومة',
        'ربع حبة أفوكادو مقطعة شرائح',
        'ملعقة صغيرة زيت زيتون + رشة فلفل أسود وكمون',
      ],
      en: [
        '2 whole eggs + 4 egg whites',
        '1 cup fresh baby spinach',
        '1/4 ripe avocado, sliced',
        '1 tsp olive oil, pinch of black pepper & cumin',
      ],
    },
    steps: {
      ar: [
        'سخّن زيت الزيتون في مقلاة غير لاصقة وأذبِل السبانخ لمدة دقيقة.',
        'اخفق البيض وبياض البيض مع التوابل واسكبه فوق السبانخ على نار متوسطة.',
        'اطوِ العجة عند تماسكها وقدّمها مع شرائح الأفوكادو.',
      ],
      en: [
        'Warm olive oil in a non-stick skillet and wilt spinach for 60 seconds.',
        'Whisk whole eggs and egg whites with spices, pour over spinach on medium heat.',
        'Fold once set and serve topped with fresh avocado slices.',
      ],
    },
  },
  {
    id: 'oat_banana_pancakes',
    category: 'breakfast',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 12,
    servings: 1,
    kcal: 390,
    proteinG: 28,
    carbsG: 48,
    fatG: 9,
    title: {
      ar: 'بانكيك الشوفان والموز الصحي',
      en: 'Healthy Oat & Banana Pancakes',
    },
    summary: {
      ar: 'بديل صحي خالٍ من الدقيق الأبيض والسكر المضاف بنكهة لذيذة.',
      en: 'Flourless, refined-sugar-free protein pancakes ready in 12 minutes.',
    },
    ingredients: {
      ar: [
        '1 موزة ناضجة مهروسة',
        '50 غ شوفان مطحون',
        '2 بيضة + 100 غ زبادي يوناني أو جبنة قريش',
        'نصف ملعقة صغيرة بيكنج باودر + فانيلا',
      ],
      en: [
        '1 ripe mashed banana',
        '50g oat flour (blended rolled oats)',
        '2 eggs + 100g Greek yogurt or cottage cheese',
        '1/2 tsp baking powder + splash of vanilla extract',
      ],
    },
    steps: {
      ar: [
        'اخلط جميع المكونات في الخلاط لمدة 30 ثانية حتى يتكوّن مزيج متجانس.',
        'اسكب دوائر صغيرة في مقلاة ساخنة مدهونة بمسحة خفيفة واطهها دقيقتين لكل وجه.',
        'قدّمها مع ملعقة عسل طبيعي أو رشة فواكه.',
      ],
      en: [
        'Blend all ingredients for 30 seconds into a smooth batter.',
        'Pour small rounds onto a lightly oiled pan and cook ~2 minutes per side.',
        'Serve warm with berries or a light drizzle of honey.',
      ],
    },
  },
  {
    id: 'chicken_basmati_broccoli',
    category: 'main',
    tags: ['high_protein', 'muscle_gain', 'weight_loss'],
    prepMinutes: 20,
    servings: 1,
    kcal: 540,
    proteinG: 48,
    carbsG: 56,
    fatG: 11,
    title: {
      ar: 'صدر دجاج مشوي مع الأرز البسمتي والبروكلي',
      en: 'Grilled Chicken Breast, Basmati Rice & Broccoli',
    },
    summary: {
      ar: 'الوجبة الذهبية لبناء العضل: بروتين صافٍ عالٍ وكربوهيدرات نظيفة سهلة الهضم.',
      en: 'Classic lean muscle builder pairing 48g clean protein with digestible rice carbs.',
    },
    ingredients: {
      ar: [
        '180 غ صدر دجاج متبّل بالليمون والبابريكا والثوم',
        '150 غ أرز بسمتي مطبوخ بالبخار',
        '120 غ بروكلي مطهو على البخار',
        'ملعقة صغيرة زيت زيتون ورشة سماق',
      ],
      en: [
        '180g chicken breast marinated in lemon, paprika & garlic',
        '150g cooked steamed basmati rice',
        '120g steamed broccoli florets',
        '1 tsp olive oil & pinch of sumac or oregano',
      ],
    },
    steps: {
      ar: [
        'تبّل الدجاج واشوِه على الجريل أو في المقلاة الهوائية لمدة 12–14 دقيقة حتى ينضج تماماً.',
        'اطه البروكلي على البخار لمدة 4 دقائق ليحافظ على قرمشته وقيمته الغذائية.',
        'رتّب الأرز والدجاج والبروكلي في الطبق وأضف زيت الزيتون والليمون.',
      ],
      en: [
        'Season chicken breast and grill or air-fry for 12–14 minutes until juicy and cooked through.',
        'Steam broccoli for 4 minutes to keep vibrant crunch and micronutrients.',
        'Plate alongside warm basmati rice and finish with olive oil and lemon.',
      ],
    },
  },
  {
    id: 'lemon_salmon_sweet_potato',
    category: 'main',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 22,
    servings: 1,
    kcal: 580,
    proteinG: 42,
    carbsG: 44,
    fatG: 24,
    title: {
      ar: 'سلمون مشوي بالليمون والبطاطا الحلوة',
      en: 'Lemon Herb Salmon & Sweet Potato',
    },
    summary: {
      ar: 'غني بأحماض أوميغا-3 المضادة لالتهاب المفاصل والعضلات بعد التمارين الشاقة.',
      en: 'Rich in anti-inflammatory omega-3s to accelerate recovery after heavy sessions.',
    },
    ingredients: {
      ar: [
        '170 غ فيليه سلمون طازج',
        '180 غ بطاطا حلوة مقطعة مكعبات',
        'عصير نصف ليمونة + شبت أو بقدونس + ثوم مهروس',
        'ملعقة صغيرة زيت زيتون + فاصوليا خضراء أو هليون',
      ],
      en: [
        '170g wild salmon fillet',
        '180g sweet potato cubes',
        'Juice of 1/2 lemon, fresh dill/parsley & minced garlic',
        '1 tsp olive oil + handful of green beans or asparagus',
      ],
    },
    steps: {
      ar: [
        'اشوِ مكعبات البطاطا الحلوة بالفرن أو القلاية الهوائية على 200° لمدة 15 دقيقة.',
        'تبّل السلمون بالليمون والثوم واشوِه في الفرن أو المقلاة 8–10 دقائق.',
        'قدّمه مع الخضار المطهوة والبطاطا الحلوة المحمصة.',
      ],
      en: [
        'Roast or air-fry sweet potato cubes at 200°C (400°F) for 15 minutes.',
        'Brush salmon with lemon, garlic, and herbs; bake or pan-sear for 8–10 minutes.',
        'Serve hot with roasted sweet potatoes and crisp greens.',
      ],
    },
  },
  {
    id: 'tuna_quinoa_bowl',
    category: 'main',
    tags: ['high_protein', 'weight_loss'],
    prepMinutes: 7,
    servings: 1,
    kcal: 490,
    proteinG: 40,
    carbsG: 42,
    fatG: 17,
    title: {
      ar: 'وعاء التونة بالأفوكادو والكينوا',
      en: 'Tuna, Avocado & Quinoa Power Bowl',
    },
    summary: {
      ar: 'وجبة سريعة بدون طبخ معقد، مثالية بعد الدوام أو التمرين بسعرات متوازنة.',
      en: '7-minute high-protein recovery bowl loaded with fiber and balanced macros.',
    },
    ingredients: {
      ar: [
        'علبة تونة بالماء مصفاة (140 غ صافي)',
        '120 غ كينوا مطبوخة (أو برغل مسلوق)',
        'خيار وطماطم كرزية + ربع حبة أفوكادو',
        'عصير ليمون + ملعقة صغيرة زيت زيتون',
      ],
      en: [
        '140g drained water-packed tuna',
        '120g cooked quinoa (or bulgur)',
        'Diced cucumber, cherry tomatoes & 1/4 avocado',
        'Fresh lemon juice + 1 tsp extra-virgin olive oil',
      ],
    },
    steps: {
      ar: [
        'ضع الكينوا المطبوخة في وعاء التقديم وأضف الخضار المقطعة.',
        'وزّع التونة المصفاة وشرائح الأفوكادو فوق المكونات.',
        'تبّل بالليمون والملح الخفيف وزيت الزيتون واخلط برفق.',
      ],
      en: [
        'Layer cooked quinoa in a bowl with diced cucumber and tomatoes.',
        'Top with flaked tuna and sliced avocado.',
        'Drizzle lemon juice and olive oil, season lightly, and toss.',
      ],
    },
  },
  {
    id: 'healthy_chicken_shawarma',
    category: 'main',
    tags: ['high_protein', 'weight_loss', 'muscle_gain'],
    prepMinutes: 15,
    servings: 1,
    kcal: 460,
    proteinG: 41,
    carbsG: 43,
    fatG: 13,
    title: {
      ar: 'شاورما دجاج بيتي صحية بالخبز الأسمر',
      en: 'Healthy Homemade Chicken Shawarma Wrap',
    },
    summary: {
      ar: 'نكهة الشاورما العربية المحبوبة بنصف السعرات وبروتين مضاعف بدون دهون مضافة.',
      en: 'Authentic spiced shawarma flavor with double protein and half the calories.',
    },
    ingredients: {
      ar: [
        '160 غ شرائح صدر دجاج ببهارات الشاورما والزبادي والخل',
        '1 رغيف تورتيلا أو خبز أسمر متوسط',
        'ملعقتان زبادي يوناني مع ثوم وليمون (بديل الثومية)',
        'خس ومخلل خيار وطماطم',
      ],
      en: [
        '160g sliced chicken breast marinated in shawarma spices, yogurt & vinegar',
        '1 medium whole-wheat wrap or flatbread',
        '2 tbsp Greek yogurt mixed with garlic & lemon juice',
        'Shredded lettuce, pickles & sliced tomato',
      ],
    },
    steps: {
      ar: [
        'شوّح شرائح الدجاج المتبّلة في مقلاة ساخنة غير لاصقة 6–7 دقائق حتى تتحمر.',
        'ادهن الخبز بصوص الزبادي اليوناني بالثوم وأضف الدجاج والخضار.',
        'لفّ الساندويش وحمّصه دقيقة على الجريل ليصبح مقرمشاً.',
      ],
      en: [
        'Sear marinated chicken strips in a hot non-stick pan for 6–7 minutes until golden.',
        'Spread garlic-lemon Greek yogurt sauce over the wrap and layer chicken and veggies.',
        'Roll tightly and toast 1 minute on the grill until crisp.',
      ],
    },
  },
  {
    id: 'greek_yogurt_nuts',
    category: 'snack',
    tags: ['high_protein', 'weight_loss'],
    prepMinutes: 3,
    servings: 1,
    kcal: 260,
    proteinG: 22,
    carbsG: 18,
    fatG: 11,
    title: {
      ar: 'زبادي يوناني باللوز والعسل',
      en: 'Greek Yogurt, Almonds & Raw Honey',
    },
    summary: {
      ar: 'سناك مسائي مثالي يزوّد الجسم ببروتين الكازين بطيء الامتصاص قبل النوم.',
      en: '3-minute snack supplying slow-digesting casein protein and crunchy almonds.',
    },
    ingredients: {
      ar: [
        '180 غ زبادي يوناني قليل الدسم',
        '15 غ لوز نيّء أو جوز مفروم',
        'ملعقة صغيرة عسل طبيعي + رشة قرفة',
      ],
      en: [
        '180g low-fat Greek yogurt',
        '15g raw almonds or walnuts, chopped',
        '1 tsp raw honey + dash of cinnamon',
      ],
    },
    steps: {
      ar: [
        'اسكب الزبادي اليوناني البارد في وعاء التقديم.',
        'أضف اللوز والعسل والقرفة وقدّمه فوراً.',
      ],
      en: [
        'Spoon chilled Greek yogurt into a bowl.',
        'Top with chopped almonds, honey, and cinnamon.',
      ],
    },
  },
  {
    id: 'choco_pb_smoothie',
    category: 'snack',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 4,
    servings: 1,
    kcal: 370,
    proteinG: 33,
    carbsG: 31,
    fatG: 12,
    title: {
      ar: 'سموذي البروتين بالشوكولاتة وزبدة الفول السوداني',
      en: 'Chocolate Peanut Butter Protein Smoothie',
    },
    summary: {
      ar: 'مشروب استشفاء سريع بعد التمرين لرفع السعرات والبروتين خلال دقائق.',
      en: 'Fast post-workout recovery shake blending 33g protein and healthy energy.',
    },
    ingredients: {
      ar: [
        '1 سكوب بروتين شوكولاتة (أو كاكاو خام + زبادي يوناني)',
        'نصف موزة مجمدة',
        'ملعقة كبيرة زبدة فول سوداني طبيعية',
        '250 مل حليب قليل الدسم ومكعبات ثلج',
      ],
      en: [
        '1 scoop chocolate whey protein',
        '1/2 frozen banana',
        '1 tbsp natural peanut butter',
        '250ml cold low-fat milk + ice cubes',
      ],
    },
    steps: {
      ar: [
        'ضع الحليب والموز وزبدة الفول السوداني والبروتين والثلج في الخلاط.',
        'اخلط 30 ثانية حتى يصبح القوام كريمياً واشربه مباشرة بعد التمرين.',
      ],
      en: [
        'Add milk, frozen banana, peanut butter, protein powder, and ice to a blender.',
        'Blend for 30 seconds until velvety smooth and enjoy post-workout.',
      ],
    },
  },
];
