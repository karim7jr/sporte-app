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
  {
    id: 'balance_1',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 10,
    servings: 1,
    kcal: 145,
    proteinG: 7,
    carbsG: 24,
    fatG: 2,
    title: {
      ar: 'شوكولا سائلة صحية',
      en: 'Healthy Liquid Chocolate',
    },
    summary: {
      ar: 'بديل شوكولا كريمي خفيف باللبن اللايت والكاكاو والعسل دون زيوت مهدرجة.',
      en: 'Light creamy chocolate spread made with low-fat milk powder, raw cocoa, and honey.',
    },
    ingredients: {
      ar: [
        '2 ملعقة طعام حليب بودرة لايت',
        'نصف ملعقة طعام كاكاو',
        '1 ملعقة طعام عسل',
        'ربع ملعقة صغيرة فانيليا',
        'قليل من الماء',
      ],
      en: [
        '2 tbsp light milk powder',
        '1/2 tbsp raw cocoa powder',
        '1 tbsp honey',
        '1/4 tsp vanilla',
        'Splash of water',
      ],
    },
    steps: {
      ar: [
        'يخلط الحليب مع الكاكاو والعسل والفانيليا ثم يضاف الماء بالتدريج مع الخلط المستمر بسرعة لمدة 10 دقائق حتى يتجانس. يمكن إضافة مكسرات نيئة أو بذور الشيا.',
      ],
      en: [
        'Mix milk powder, cocoa, honey, and vanilla, then gradually add water while blending fast for 10 minutes until glossy. Optionally top with raw nuts or chia seeds.',
      ],
    },
  },
  {
    id: 'balance_2',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 10,
    servings: 1,
    kcal: 175,
    proteinG: 7,
    carbsG: 22,
    fatG: 6,
    title: {
      ar: 'شوكولا سائلة بيضاء صحية',
      en: 'White Healthy Chocolate',
    },
    summary: {
      ar: 'صوص شوكولا بيضاء صحي بمكونات طبيعية سريعة الخلط والتحلية بالعسل.',
      en: 'Natural white chocolate sauce sweetened with honey and blended to a smooth texture.',
    },
    ingredients: {
      ar: [
        '2 ملعقة طعام حليب بودرة لايت',
        '1 ملعقة صغيرة زبدة بقرية ذائبة',
        '1 ملعقة طعام عسل',
        'ربع ملعقة صغيرة فانيليا',
        'قليل من الماء',
      ],
      en: [
        '2 tbsp light milk powder',
        '1 tsp melted butter',
        '1 tbsp honey',
        '1/4 tsp vanilla',
        'Splash of water',
      ],
    },
    steps: {
      ar: [
        'يخلط الحليب والعسل والفانيليا والزبدة الذائبة ثم يضاف الماء بالتدريج مع الخلط السريع لمدة 10 دقائق حتى يتجانس.',
      ],
      en: [
        'Combine milk powder, honey, vanilla, and melted butter, then slowly add water while whisking fast for 10 minutes until smooth.',
      ],
    },
  },
  {
    id: 'balance_3',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 15,
    servings: 10,
    kcal: 150,
    proteinG: 2,
    carbsG: 8,
    fatG: 13,
    title: {
      ar: 'شوكولا التوازن',
      en: 'Balance Chocolate',
    },
    summary: {
      ar: 'قطع شوكولا منزلية بزيت جوز الهند والكاكاو الخام بدون سكر مكرر.',
      en: 'Homemade coconut-oil and raw cocoa chocolate bars without refined sugar.',
    },
    ingredients: {
      ar: [
        'نصف كوب زيت جوز الهند',
        'كوب كاكاو',
        '2 ملعقة طعام عسل أو نصف ملعقة ستيفيا',
        'مكسرات حسب الرغبة',
      ],
      en: [
        '1/2 cup coconut oil',
        '1 cup raw cocoa powder',
        '2 tbsp honey or 1/2 tsp stevia',
        'Nuts to taste (optional)',
      ],
    },
    steps: {
      ar: [
        'يذوب زيت جوز الهند مع العسل في حمام مائي مع التحريك، يضاف الكاكاو ويحرك 5 دقائق، يصب في قوالب سيليكون ويبرد في الثلاجة ساعتين.',
      ],
      en: [
        'Melt coconut oil with honey over a double boiler while stirring, mix in cocoa for 5 minutes, pour into silicone molds, and chill for 2 hours.',
      ],
    },
  },
  {
    id: 'balance_4',
    category: 'healthy_sweets',
    tags: ['muscle_gain'],
    prepMinutes: 25,
    servings: 20,
    kcal: 205,
    proteinG: 4,
    carbsG: 7,
    fatG: 19,
    title: {
      ar: 'نوتيلا التوازن العائلية بالبندق',
      en: 'Nutella with Hazelnut',
    },
    summary: {
      ar: 'دهن البندق والشوكولا السوداء المنزلي الغني بالدهون المفيدة دون زيوت نباتية.',
      en: 'Homemade roasted hazelnut and dark chocolate spread free of palm oil.',
    },
    ingredients: {
      ar: [
        '500 غرام بندق مقشر',
        '125 غرام شوكولاتة سوداء',
        '1 ملعقة صغيرة فانيليا طبيعية',
        'نصف ملعقة صغيرة ملح البحر',
      ],
      en: [
        '500g peeled hazelnuts',
        '125g dark chocolate',
        '1 tsp natural vanilla',
        '1/2 tsp sea salt',
      ],
    },
    steps: {
      ar: [
        'يشوى البندق بالفرن 5 دقائق ثم يطحن بالخلاط 15 دقيقة ليصبح زبدة. تذوب الشوكولاتة وتخلط مع زبدة البندق والفانيليا والملح وتحفظ بالثلاجة.',
      ],
      en: [
        'Roast hazelnuts for 5 minutes, then blend for 15 minutes until smooth nut butter forms. Fold in melted dark chocolate, vanilla, and salt, and refrigerate.',
      ],
    },
  },
  {
    id: 'balance_5',
    category: 'healthy_sweets',
    tags: ['weight_loss', 'high_protein'],
    prepMinutes: 25,
    servings: 6,
    kcal: 115,
    proteinG: 5,
    carbsG: 14,
    fatG: 5,
    title: {
      ar: 'براونيز صحي',
      en: 'Healthy Brownies',
    },
    summary: {
      ar: 'براونيز خفيف بالموز والبيض والكاكاو الخام بدون طحين أو زبدة.',
      en: 'Flourless chocolate brownies sweetened naturally with banana and raw cocoa.',
    },
    ingredients: {
      ar: [
        '2 حبة بيض',
        '2 حبة موز',
        'ثلاثة أرباع كوب كاكاو خام',
        'رشة فانيليا خام',
        'طحينة لدهن الصينية',
      ],
      en: [
        '2 eggs',
        '2 ripe bananas',
        '3/4 cup raw cocoa powder',
        'Pinch of vanilla',
        'Tahini for greasing the pan',
      ],
    },
    steps: {
      ar: [
        'يخفق البيض والفانيليا، يهرس الموز ويضاف ثم الكاكاو. يسكب في صينية مدهونة بالطحينة ويخبز على حرارة 180 لمدة 15 دقيقة. يحلى بالستيفيا أو التمر أو العسل عند التقديم.',
      ],
      en: [
        'Whisk eggs with vanilla, mash and fold in bananas and cocoa. Pour into a tahini-greased pan and bake at 180°C for 15 minutes. Sweeten lightly with stevia, dates, or honey to serve.',
      ],
    },
  },
  {
    id: 'balance_6',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 20,
    servings: 8,
    kcal: 165,
    proteinG: 2,
    carbsG: 9,
    fatG: 14,
    title: {
      ar: 'باونتي صحية',
      en: 'Healthy Bounty',
    },
    summary: {
      ar: 'أصابع جوز الهند واللوز المغطاة بالشوكولا الخام بطريقة متوازنة.',
      en: 'Coconut and almond bars coated in melted dark cocoa chocolate.',
    },
    ingredients: {
      ar: [
        '1 كوب جوز هند',
        'ربع كوب لوز مطحون',
        '3 ملاعق زيت جوز الهند',
        '3-4 ملاعق محلي طبيعي سائل',
        'شوكولا خام للتغطية',
      ],
      en: [
        '1 cup shredded coconut',
        '1/4 cup ground almonds',
        '3 tbsp coconut oil',
        '3-4 tbsp natural liquid sweetener',
        'Dark chocolate for coating',
      ],
    },
    steps: {
      ar: [
        'تخلط المكونات وتشكل أصابع وتبرد بالثلاجة 15 دقيقة، ثم تغطس بالشوكولا الخام المذابة وتبرد نصف ساعة.',
      ],
      en: [
        'Mix ingredients, shape into bars, chill 15 minutes, then dip in melted dark chocolate and chill 30 minutes.',
      ],
    },
  },
  {
    id: 'balance_7',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 8,
    servings: 2,
    kcal: 220,
    proteinG: 3,
    carbsG: 24,
    fatG: 13,
    title: {
      ar: 'الشوكولا بالأفوكادو',
      en: 'Avocado Chocolate',
    },
    summary: {
      ar: 'موس شوكولا غني بالدهون الأحادية غير المشبعة من الأفوكادو ومحلى بالتمر.',
      en: 'Silky chocolate mousse blended with creamy avocado, dates, and cocoa.',
    },
    ingredients: {
      ar: ['1 حبة أفوكادو', 'تمر مطحون', 'كاكاو'],
      en: ['1 ripe avocado', 'Crushed dates', 'Raw cocoa powder'],
    },
    steps: {
      ar: [
        'يطحن الأفوكادو مع التمر والكاكاو حتى نحصل على قوام كريمي. تؤكل مع توست أسمر على الفطور أو كسناك.',
      ],
      en: [
        'Blend avocado, dates, and cocoa until creamy. Spread on whole-wheat toast for breakfast or enjoy as a snack.',
      ],
    },
  },
  {
    id: 'balance_8',
    category: 'healthy_sweets',
    tags: ['muscle_gain'],
    prepMinutes: 10,
    servings: 3,
    kcal: 155,
    proteinG: 3,
    carbsG: 21,
    fatG: 7,
    title: {
      ar: 'تمر مغطس شوكولا',
      en: 'Dates with Chocolate',
    },
    summary: {
      ar: 'سناك طاقة سريع قبل التمرين من التمر المحشو بالمكسرات والشوكولا الداكنة.',
      en: 'Quick pre-workout energy bites made with stuffed dates dipped in dark chocolate.',
    },
    ingredients: {
      ar: ['تمر', 'زبدة الفول السوداني أو مكسرات', 'شوكولا دارك'],
      en: ['Dates', 'Peanut butter or raw nuts', 'Dark chocolate'],
    },
    steps: {
      ar: [
        'يحشى التمر بزبدة الفول السوداني أو المكسرات ثم يغطس في الشوكولا الدارك المذابة.',
      ],
      en: [
        'Stuff pitted dates with peanut butter or nuts, then dip in melted dark chocolate.',
      ],
    },
  },
  {
    id: 'balance_9',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 18,
    servings: 6,
    kcal: 110,
    proteinG: 2,
    carbsG: 13,
    fatG: 6,
    title: {
      ar: 'كرات جوز الهند',
      en: 'Coconut Balls',
    },
    summary: {
      ar: 'كرات مخبوزة سريعة بالموز وجوز الهند ولمسة شوكولا داكنة.',
      en: 'Quick baked banana-coconut bites drizzled with dark chocolate.',
    },
    ingredients: {
      ar: [
        '1 موزة مهروسة',
        'جوز الهند',
        'شوكولا دارك للزينة',
        'اختياري: شوفان، كاكاو، قرفة',
      ],
      en: [
        '1 mashed banana',
        'Shredded coconut',
        'Dark chocolate for garnish',
        'Optional: oats, cocoa, cinnamon',
      ],
    },
    steps: {
      ar: [
        'تهرس الموزة ويضاف جوز الهند لتتشكل عجينة، تشكل أقراص وتخبز بالفرن 10 دقائق ثم تزين بالشوكولا الدارك.',
      ],
      en: [
        'Mash banana and mix with coconut into a soft dough, form medallions, bake for 10 minutes, and garnish with dark chocolate.',
      ],
    },
  },
  {
    id: 'balance_10',
    category: 'healthy_sweets',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 20,
    servings: 12,
    kcal: 180,
    proteinG: 5,
    carbsG: 22,
    fatG: 9,
    title: {
      ar: 'كرات التمر',
      en: 'Date Balls',
    },
    summary: {
      ar: 'كرات طاقة متكاملة بالشوفان المحمص والمكسرات وبذور الشيا والكتان.',
      en: 'Nutrient-dense energy balls with toasted oats, raw nuts, chia, and flax seeds.',
    },
    ingredients: {
      ar: [
        '1 كوب تمر منزوع النواة',
        '1 كوب مكسرات نيئة مكسرة (جوز ولوز)',
        'فنجان قهوة بذور الكتان',
        'فنجان قهوة بذور الشيا',
        'فنجان قهوة سمسم نيء',
        '2 ملعقة طعام كاكاو',
        '1 كوب شوفان محمص',
        '1 ملعقة طعام قرفة',
        'نصف ملعقة صغيرة بهارات الكاتو',
        'نصف كوب حليب مغلي',
      ],
      en: [
        '1 cup pitted dates',
        '1 cup chopped raw walnuts & almonds',
        '1 small cup flax seeds',
        '1 small cup chia seeds',
        '1 small cup raw sesame seeds',
        '2 tbsp cocoa powder',
        '1 cup toasted oats',
        '1 tbsp cinnamon',
        '1/2 tsp baking spice',
        '1/2 cup hot milk',
      ],
    },
    steps: {
      ar: [
        'تخلط المكونات الجافة والتمر ثم يضاف الحليب المغلي تدريجياً للعجن. تشكل كرات وتغطس بالمكسرات أو جوز الهند أو الكاكاو.',
      ],
      en: [
        'Combine dry ingredients and dates, gradually knead with hot milk, roll into balls, and coat in crushed nuts, coconut, or cocoa.',
      ],
    },
  },
  {
    id: 'balance_11',
    category: 'healthy_sweets',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 35,
    servings: 8,
    kcal: 165,
    proteinG: 5,
    carbsG: 18,
    fatG: 9,
    title: {
      ar: 'كيك التوازن بالشوكولا',
      en: 'Balance Chocolate Cake',
    },
    summary: {
      ar: 'كيك شوكولا غني بالموز وزبدة الفول السوداني والعسل بدون طحين مكرر.',
      en: 'Flourless chocolate banana cake with peanut butter, coconut oil, and honey.',
    },
    ingredients: {
      ar: [
        '3 حبات بيض',
        '3 حبات موز',
        '1 ملعقة صغيرة فانيليا وبيكنغ باودر',
        '2 ملعقة زيت جوز الهند',
        '1 ملعقة زبدة الفول السوداني',
        '2 ملعقة عسل',
        'كاكاو حسب الرغبة',
        'شوكولا تشيبس للوجه',
      ],
      en: [
        '3 eggs',
        '3 ripe bananas',
        '1 tsp vanilla & baking powder',
        '2 tbsp coconut oil',
        '1 tbsp peanut butter',
        '2 tbsp honey',
        'Cocoa powder to taste',
        'Dark chocolate chips for topping',
      ],
    },
    steps: {
      ar: [
        'تخلط جميع المكونات وتصب في قالب، توضع حبات الشوكولا تشيبس على الوجه وتخبز بالفرن حتى تنضج.',
      ],
      en: [
        'Blend all ingredients, pour into a baking pan, scatter chocolate chips on top, and bake until a toothpick comes out clean.',
      ],
    },
  },
  {
    id: 'balance_12',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 15,
    servings: 4,
    kcal: 95,
    proteinG: 5,
    carbsG: 12,
    fatG: 3,
    title: {
      ar: 'جيلي النسكافيه',
      en: 'Nescafe Jelly',
    },
    summary: {
      ar: 'تحلية باردة خفيفة بنكهة القهوة والحليب، مناسبة لتقليل السعرات.',
      en: 'Light chilled coffee-milk jelly dessert suitable for calorie-controlled days.',
    },
    ingredients: {
      ar: [
        '1.5 كوب حليب',
        '1.5 كوب ماء بارد',
        '2 ملعقة طعام جيلي شفاف',
        '1 ملعقة كبيرة نسكافيه',
        '1 ملعقة عسل أو تمر',
      ],
      en: [
        '1.5 cups milk',
        '1.5 cups cold water',
        '2 tbsp plain gelatin/clear jelly',
        '1 tbsp instant coffee',
        '1 tbsp honey or dates',
      ],
    },
    steps: {
      ar: [
        'يذوب الجيلي والنسكافيه في الحليب ثم يضاف العسل أو التمر والماء البارد ويحرك جيداً، يسكب ويبرد بالبراد حتى يتماسك.',
      ],
      en: [
        'Dissolve jelly and instant coffee in milk, stir in honey or dates and cold water, pour into cups, and chill until firm.',
      ],
    },
  },
  {
    id: 'balance_13',
    category: 'healthy_sweets',
    tags: ['muscle_gain'],
    prepMinutes: 15,
    servings: 6,
    kcal: 160,
    proteinG: 4,
    carbsG: 20,
    fatG: 8,
    title: {
      ar: 'السنيكرز الصحي المتكامل',
      en: 'Healthy Snickers',
    },
    summary: {
      ar: 'طبقة تمر مع زبدة الفول السوداني وتغطية شوكولا، بديل عملي للحلويات التجارية.',
      en: 'Whole-food Snickers bites layered with dates, peanut butter, and melted chocolate.',
    },
    ingredients: {
      ar: ['تمر منزوع النواة', 'زبدة الفول السوداني', 'شوكولا ذائبة'],
      en: ['Pitted dates', 'Natural peanut butter', 'Melted dark chocolate'],
    },
    steps: {
      ar: [
        'ترص حبات التمر بجانب بعضها، تدهن بزبدة الفول السوداني، تغطى بالشوكولا الذائبة وتوضع بالفريزر حتى تجمد.',
      ],
      en: [
        'Arrange pitted dates flat side-by-side, spread peanut butter over them, coat with melted chocolate, and freeze until set.',
      ],
    },
  },
  {
    id: 'balance_14',
    category: 'healthy_sweets',
    tags: ['muscle_gain'],
    prepMinutes: 40,
    servings: 10,
    kcal: 195,
    proteinG: 7,
    carbsG: 29,
    fatG: 5,
    title: {
      ar: 'كيك بالشوكولا',
      en: 'Chocolate Cake',
    },
    summary: {
      ar: 'كيك بيتي بالطحين الأسمر أو الشوفان وزيت الزيتون ومحلى بالتمر.',
      en: 'Home-baked chocolate cake made with whole-wheat or oat flour, olive oil, and dates.',
    },
    ingredients: {
      ar: [
        '1.25 كوب حليب',
        '1 ملعقة زيت زيتون',
        'تمر',
        '2 كوب طحين أسمر أو شوفان',
        '3 حبات بيض',
        'رشة فانيليا خام وملح',
        'ظرف بيكنغ باودر + نصف ظرف كربونات',
        '1 ملعقة كبيرة كاكاو',
        '1 ملعقة كبيرة قرفة',
        '1 ملعقة صغيرة بن (اختياري)',
      ],
      en: [
        '1.25 cups milk',
        '1 tbsp olive oil',
        'Dates for sweetness',
        '2 cups whole-wheat or oat flour',
        '3 eggs',
        'Pinch of vanilla & salt',
        '1 packet baking powder + 1/2 packet baking soda',
        '1 tbsp cocoa powder',
        '1 tbsp cinnamon',
        '1 tsp coffee grounds (optional)',
      ],
    },
    steps: {
      ar: ['تخلط جميع المقادير مع بعضها وتصب في قالب وتخبز بالفرن حتى تنضج.'],
      en: ['Combine all ingredients thoroughly, pour into a greased cake pan, and bake until fully cooked.'],
    },
  },
  {
    id: 'balance_15',
    category: 'healthy_sweets',
    tags: ['high_protein', 'weight_loss'],
    prepMinutes: 40,
    servings: 2,
    kcal: 145,
    proteinG: 8,
    carbsG: 16,
    fatG: 5,
    title: {
      ar: 'كريم كراميل',
      en: 'Creme Caramel',
    },
    summary: {
      ar: 'كريم كراميل مخبوز بالحمام المائي مع العسل أو دبس التمر بدل السكر المحروق.',
      en: 'Light oven-steamed creme caramel sweetened naturally with honey or date syrup.',
    },
    ingredients: {
      ar: ['1 بيضة', '1 كوب حليب دافئ', 'فانيليا', '1 ملعقة عسل أو دبس تمر'],
      en: ['1 egg', '1 cup warm milk', 'Vanilla', '1 tbsp honey or date syrup'],
    },
    steps: {
      ar: [
        'تخفق البيضة مع الفانيليا وتضاف للحليب بالتدريج. يوضع العسل بقاع القالب ويسكب الخليط فوقه، يوضع في حمام مائي مغطى بالفرن على حرارة 180 لنصف ساعة، ثم يبرد ليلة كاملة.',
      ],
      en: [
        'Whisk egg with vanilla and temper gradually into warm milk. Coat ramekin base with honey, pour in custard, bake covered in a water bath at 180°C for 30 min, and chill overnight.',
      ],
    },
  },
  {
    id: 'balance_16',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 25,
    servings: 8,
    kcal: 130,
    proteinG: 3,
    carbsG: 16,
    fatG: 6,
    title: {
      ar: 'كوكيز التوازن',
      en: 'Balance Cookies',
    },
    summary: {
      ar: 'كوكيز بثلاثة مكونات طبيعية فقط: شوفان محمص، مكسرات نيئة، وتمر.',
      en: 'Three-ingredient cookies made solely from toasted oats, raw nuts, and dates.',
    },
    ingredients: {
      ar: [
        'نصف كوب شوفان محمص',
        'نصف كوب مكسرات نيئة',
        'نصف كوب تمر منزوع النواة',
      ],
      en: [
        '1/2 cup toasted oats',
        '1/2 cup raw nuts',
        '1/2 cup pitted dates',
      ],
    },
    steps: {
      ar: [
        'يعجن التمر وتطحن المكسرات قليلاً وتخلط مع الشوفان، تشكل أقراص وتخبز على حرارة 180 لمدة 15 دقيقة.',
      ],
      en: [
        'Mash dates into a paste, coarsely crush nuts, mix with toasted oats, shape into discs, and bake at 180°C for 15 minutes.',
      ],
    },
  },
  {
    id: 'balance_17',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 25,
    servings: 2,
    kcal: 210,
    proteinG: 6,
    carbsG: 31,
    fatG: 7,
    title: {
      ar: 'تشيز كيك صحي',
      en: 'Healthy Cheesecake',
    },
    summary: {
      ar: 'تشيز كيك طبقات خفيف من الشوفان والمهلبية وكريمة التمر والموز والكاكاو.',
      en: 'Three-layer light cheesecake built with oats, milk custard, and date-banana cocoa.',
    },
    ingredients: {
      ar: [
        'الطبقة 1: 1 ملعقة شوفان، 1 ملعقة صغيرة زبدة فول سوداني',
        'الطبقة 2: فنجان حليب، نصف ملعقة نشا، رشة فانيليا',
        'الطبقة 3: تمر منزوع النواة، 1 موزة، 1 ملعقة كاكاو، رشة قرفة (أو عصير فريز/برتقال مع نشا)',
        'للوجه: جوز هند وجوز',
      ],
      en: [
        'Layer 1: 1 tbsp oats, 1 tsp peanut butter',
        'Layer 2: 1 small cup milk, 1/2 tbsp cornstarch, pinch of vanilla',
        'Layer 3: pitted dates, 1 banana, 1 tbsp cocoa, pinch of cinnamon',
        'Topping: shredded coconut & walnuts',
      ],
    },
    steps: {
      ar: [
        'يحمص الشوفان بزبدة الفول السوداني ويمد بالصحن. يغلى الحليب والنشا والفانيليا ويسكب فوقه ويبرد. يخلط التمر المنقوع مع الموز والكاكاو والقرفة بالخلاط ويسكب كطبقة ثالثة، يبرد ساعتين ويزين.',
      ],
      en: [
        'Toast oats with peanut butter and press as base. Simmer milk, cornstarch, and vanilla, pour over base and chill. Blend soaked dates, banana, cocoa, and cinnamon for the top layer, chill 2 hours, and garnish.',
      ],
    },
  },
  {
    id: 'balance_18',
    category: 'healthy_sweets',
    tags: ['muscle_gain'],
    prepMinutes: 15,
    servings: 2,
    kcal: 235,
    proteinG: 7,
    carbsG: 33,
    fatG: 9,
    title: {
      ar: 'المامونية الصحية',
      en: 'Healthy Mamounia',
    },
    summary: {
      ar: 'مامونية سورية محضرة بالسميد والتمر والجبنة بدل القطر الثقيل.',
      en: 'Traditional Levantine semolina dessert naturally sweetened with dates and cheese.',
    },
    ingredients: {
      ar: [
        '4 ملاعق سميد',
        '1 ملعقة زبدة حيواني أو زيت جوز الهند أو سمن عربي',
        '5 تمرات مقطعة ناعم',
        'كعبين جبنة',
        'ماء',
        'رشة قرفة',
      ],
      en: [
        '4 tbsp semolina',
        '1 tbsp butter, coconut oil, or ghee',
        '5 finely chopped dates',
        '2 small cubes white cheese',
        'Water',
        'Pinch of cinnamon',
      ],
    },
    steps: {
      ar: [
        'يحمص السميد بالزبدة ثم يضاف الماء والتمر والقرفة والجبنة مع التحريك المستمر حتى الغليان.',
      ],
      en: [
        'Toast semolina lightly in butter, then stir in water, dates, cinnamon, and cheese continuously until simmering and thickened.',
      ],
    },
  },
  {
    id: 'balance_19',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 15,
    servings: 6,
    kcal: 120,
    proteinG: 3,
    carbsG: 19,
    fatG: 4,
    title: {
      ar: 'بولات صحية',
      en: 'Healthy Balls',
    },
    summary: {
      ar: 'كرات دافئة بالسميد والكاكاو والتمر وجوز الهند مع القرفة والقرنفل.',
      en: 'Spiced semolina, cocoa, date, and coconut dessert bites.',
    },
    ingredients: {
      ar: [
        'ربع كأس كاكاو مطحون',
        'ربع كوب جوز هند مبروش',
        'ربع كوب سميد',
        'ربع كوب حليب',
        'ربع ملعقة صغيرة قرفة وقرنفل',
        'ربع كوب تمر منزوع النواة',
      ],
      en: [
        '1/4 cup cocoa powder',
        '1/4 cup shredded coconut',
        '1/4 cup semolina',
        '1/4 cup milk',
        '1/4 tsp cinnamon & ground cloves',
        '1/4 cup pitted dates',
      ],
    },
    steps: {
      ar: [
        'يخلط التمر والحليب بالخلاط ثم يوضع على النار مع باقي المكونات 6-7 دقائق حتى يتماسك، ثم يشكل كرات متوسطة.',
      ],
      en: [
        'Blend dates with milk, cook with remaining ingredients over low heat for 6-7 minutes until firm, and roll into medium balls.',
      ],
    },
  },
  {
    id: 'balance_20',
    category: 'healthy_sweets',
    tags: ['weight_loss', 'high_protein'],
    prepMinutes: 12,
    servings: 2,
    kcal: 115,
    proteinG: 5,
    carbsG: 16,
    fatG: 3,
    title: {
      ar: 'مهلبية الشوكولا',
      en: 'Chocolate Muhallebi',
    },
    summary: {
      ar: 'بودينغ كاكاو منزلي خفيف محلى بالستيفيا ومزين بالفستق وجوز الهند.',
      en: 'Light stove-top cocoa milk pudding sweetened with stevia and topped with pistachios.',
    },
    ingredients: {
      ar: [
        '1 كأس حليب',
        '1 ملعقة طعام كاكاو',
        'ربع ملعقة صغيرة سكر ستيفيا',
        '1 ملعقة طعام نشا',
        'فستق وجوز هند للزينة',
      ],
      en: [
        '1 cup milk',
        '1 tbsp cocoa powder',
        '1/4 tsp stevia',
        '1 tbsp cornstarch',
        'Pistachios & coconut for garnish',
      ],
    },
    steps: {
      ar: [
        'تخلط المكونات على البارد ثم توضع على النار مع التحريك حتى تتماسك، تسكب وتبرد وتزين.',
      ],
      en: [
        'Whisk ingredients cold, cook over medium heat while stirring until thickened, pour into bowls, chill, and garnish.',
      ],
    },
  },
  {
    id: 'balance_21',
    category: 'healthy_sweets',
    tags: ['muscle_gain'],
    prepMinutes: 15,
    servings: 2,
    kcal: 205,
    proteinG: 6,
    carbsG: 39,
    fatG: 3,
    title: {
      ar: 'مهلبية التمر',
      en: 'Date Muhallebi',
    },
    summary: {
      ar: 'مهلبية تقليدية معززة بالشوفان والتمر وماء الزهر والورد.',
      en: 'Fragrant date and quick-oat milk pudding infused with orange blossom & rose water.',
    },
    ingredients: {
      ar: [
        '1 كوب حليب',
        'نصف كوب تمر منزوع النواة',
        '2 ملعقة طعام شوفان سريع التحضير',
        '2 ملعقة طعام نشا',
        '1 ملعقة ماء زهر',
        '1 ملعقة وسط ماء ورد',
      ],
      en: [
        '1 cup milk',
        '1/2 cup pitted dates',
        '2 tbsp quick oats',
        '2 tbsp cornstarch',
        '1 tbsp orange blossom water',
        '1 tsp rose water',
      ],
    },
    steps: {
      ar: [
        'يخلط التمر والحليب بالخلاط ثم تضاف باقي المكونات وتوضع على النار حتى تثقل، تسكب وتبرد.',
      ],
      en: [
        'Blend dates with milk, stir in oats, cornstarch, and floral waters, simmer until thick, and refrigerate.',
      ],
    },
  },
  {
    id: 'balance_22',
    category: 'healthy_sweets',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 15,
    servings: 2,
    kcal: 215,
    proteinG: 7,
    carbsG: 34,
    fatG: 6,
    title: {
      ar: 'التلبينة النبوية',
      en: "The Prophet's Talbinah",
    },
    summary: {
      ar: 'حساء الشعير الدافئ المغذي مع الموز والتمر والقرفة وبذور الكتان.',
      en: 'Soothing warm barley flour porridge served with banana, dates, flax seeds, and walnuts.',
    },
    ingredients: {
      ar: [
        '1 كوب حليب',
        'نصف كوب ماء',
        '2 ملعقة طحين شعير',
        'شرائح موز أو تمر أو ملعقة عسل',
        'رشة قرفة',
        '1 ملعقة بذور كتان مطحونة',
        'جوز وزبيب للزينة',
      ],
      en: [
        '1 cup milk',
        '1/2 cup water',
        '2 tbsp barley flour',
        'Sliced banana, dates, or 1 tsp honey',
        'Pinch of cinnamon',
        '1 tbsp ground flax seeds',
        'Walnuts & raisins for garnish',
      ],
    },
    steps: {
      ar: [
        'يوضع الحليب والماء وطحين الشعير على نار هادئة حتى يغلي، يسكب فوق شرائح الموز أو التمر ويزين بالقرفة وبذور الكتان والجوز والزبيب.',
      ],
      en: [
        'Simmer milk, water, and barley flour gently until thickened. Pour over sliced banana or dates and top with cinnamon, flax, walnuts, and raisins.',
      ],
    },
  },
  {
    id: 'balance_23',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 12,
    servings: 2,
    kcal: 155,
    proteinG: 5,
    carbsG: 26,
    fatG: 3,
    title: {
      ar: 'الكاسترد الصحي',
      en: 'Healthy Custard',
    },
    summary: {
      ar: 'كاسترد بطبقتين فانيليا وكاكاو مع شرائح الموز ومحلى طبيعياً.',
      en: 'Two-tone vanilla and cocoa custard layered with fresh banana slices.',
    },
    ingredients: {
      ar: [
        '1 كوب حليب',
        '1 ملعقة كاسترد',
        'سكر ستيفيا أو ملعقة عسل',
        '1 موزة',
        '1 ملعقة صغيرة كاكاو',
        'فستق للزينة',
      ],
      en: [
        '1 cup milk',
        '1 tbsp custard powder',
        'Stevia or 1 tbsp honey',
        '1 banana',
        '1 tsp cocoa powder',
        'Pistachios for garnish',
      ],
    },
    steps: {
      ar: [
        'يغلى الحليب والكاسترد والمحلي حتى يثقل. يسكب نصفه وتوضع شرائح الموز، ويضاف الكاكاو للنصف المتبقي ويسكب فوقه ويزين بالفستق.',
      ],
      en: [
        'Boil milk, custard, and sweetener until thick. Pour half into cups with banana slices, mix cocoa into the rest, layer on top, and garnish with pistachios.',
      ],
    },
  },
  {
    id: 'balance_24',
    category: 'healthy_sweets',
    tags: ['weight_loss'],
    prepMinutes: 10,
    servings: 3,
    kcal: 45,
    proteinG: 3,
    carbsG: 8,
    fatG: 0,
    title: {
      ar: 'جيليه صحي',
      en: 'Healthy Jelly',
    },
    summary: {
      ar: 'تحلية خفيفة جداً بالجيلاتين الخام وقطع الفواكه الطازجة وسكر ستيفيا.',
      en: 'Ultra-low-calorie raw gelatin dessert studded with fresh apple or strawberry cubes.',
    },
    ingredients: {
      ar: [
        '1.5 كوب ماء',
        '1 ملعقة جيلاتين خام',
        'ملون غذائي',
        'رشة سكر ستيفيا',
        'تفاح أو فريز مقطع',
      ],
      en: [
        '1.5 cups water',
        '1 tbsp unflavored gelatin',
        'Natural food coloring',
        'Pinch of stevia',
        'Diced apple or strawberries',
      ],
    },
    steps: {
      ar: [
        'يذوب الجيلاتين بالماء المغلي ويحلى بالستيفيا ويضاف الملون، يسكب في صحن به مكعبات تفاح أو فريز ويبرد.',
      ],
      en: [
        'Dissolve gelatin in boiling water, sweeten with stevia, add coloring, pour over diced apple or strawberries, and chill until firm.',
      ],
    },
  },
  {
    id: 'balance_25',
    category: 'healthy_sweets',
    tags: ['high_protein', 'weight_loss'],
    prepMinutes: 35,
    servings: 20,
    yieldLabel: {
      ar: 'حوالي 20 قطعة',
      en: '~20 pieces',
    },
    kcal: 110,
    proteinG: 5,
    carbsG: 13,
    fatG: 4,
    title: {
      ar: 'كب كيك الليمون',
      en: 'Lemon Cupcake',
    },
    summary: {
      ar: 'كب كيك غني بالبيض ومعجون التمر وعصير الليمون بالطحين الأسمر أو الشوفان.',
      en: 'High-egg whole-wheat or oat lemon cupcakes naturally sweetened with date paste.',
    },
    ingredients: {
      ar: [
        '10 حبات بيض',
        '4 ملاعق كبيرة معجون تمر (أو 15 تمرة مهروسة)',
        'فنجان قهوة زيت زيتون',
        'ربع إلى نصف كوب عصير ليمون',
        '3 ملاعق كبيرة لبن بقر',
        '5 فناجين قهوة طحين أسمر أو شوفان',
        'رشة فانيليا + ظرف بيكنغ باودر',
        'طحينة لدهن القوالب',
      ],
      en: [
        '10 eggs',
        '4 tbsp date paste (or 15 mashed dates)',
        '1 small cup olive oil',
        '1/4 to 1/2 cup lemon juice',
        '3 tbsp plain cow yogurt',
        '5 small cups whole-wheat or oat flour',
        'Pinch of vanilla + 1 packet baking powder',
        'Tahini for greasing cups',
      ],
    },
    steps: {
      ar: [
        'تخفق السوائل والتمر ثم تضاف المكونات الجافة. يوزع الخليط في قوالب مدهونة بالطحينة (ثلاثة أرباع القالب) ويخبز 20-30 دقيقة.',
      ],
      en: [
        'Whisk wet ingredients with date paste, fold in dry ingredients, fill tahini-greased muffin cups 3/4 full, and bake 20-30 minutes.',
      ],
    },
  },
  {
    id: 'balance_26',
    category: 'healthy_sweets',
    tags: ['muscle_gain'],
    prepMinutes: 40,
    servings: 10,
    kcal: 185,
    proteinG: 5,
    carbsG: 26,
    fatG: 7,
    title: {
      ar: 'كيك البرتقال',
      en: 'Orange Cake',
    },
    summary: {
      ar: 'كيك شوفان منعش بعصير وبرش البرتقال مع صلصة برتقال وعسل خفيفة.',
      en: 'Zesty oat and orange cake glazed with a light honey-yogurt orange reduction.',
    },
    ingredients: {
      ar: [
        '1 كوب شوفان',
        'ثلاثة أرباع كوب طحين',
        '1 ملعقة صغيرة فانيليا وبيكنغ باودر',
        'رشة ملح',
        '1 بيضة',
        'ربع كوب عسل',
        'ربع كوب زيت زيتون',
        'ربع كوب عصير برتقال',
        '1 كوب لبن',
        'قليل من برش البرتقال',
        'الصلصة: 1 كوب عصير برتقال، 1 ملعقة لبن، قليل من العسل',
      ],
      en: [
        '1 cup oats',
        '3/4 cup flour',
        '1 tsp vanilla & baking powder',
        'Pinch of salt',
        '1 egg',
        '1/4 cup honey',
        '1/4 cup olive oil',
        '1/4 cup orange juice',
        '1 cup yogurt',
        'Orange zest',
        'Glaze: 1 cup orange juice, 1 tbsp yogurt, touch of honey',
      ],
    },
    steps: {
      ar: [
        'تخلط مكونات الكيك وتخبز على حرارة 180 لمدة نصف ساعة، ثم تضاف الصلصة فوق الكيك مباشرة.',
      ],
      en: [
        'Mix cake batter, bake at 180°C for 30 minutes, and pour the orange glaze directly over warm cake.',
      ],
    },
  },
  {
    id: 'balance_27',
    category: 'oat_sweets',
    tags: ['weight_loss'],
    prepMinutes: 10,
    servings: 1,
    kcal: 225,
    proteinG: 10,
    carbsG: 34,
    fatG: 5,
    title: {
      ar: 'سحلب التوازن',
      en: 'Sahlap',
    },
    summary: {
      ar: 'سحلب دافئ بالشوفان المطحون والكاكاو والقرفة دون نشاء مكرر أو سكر.',
      en: 'Warm comforting sahlap thickened with ground oats, cocoa, cinnamon, and honey.',
    },
    ingredients: {
      ar: [
        '1 كوب حليب',
        '2 ملعقة شوفان مطحون',
        '1 ملعقة كاكاو',
        'ربع ملعقة قرفة',
        '1 ملعقة صغيرة عسل + رشة فانيليا',
      ],
      en: [
        '1 cup milk',
        '2 tbsp ground oat flour',
        '1 tbsp cocoa powder',
        '1/4 tsp cinnamon',
        '1 tsp honey + pinch of vanilla',
      ],
    },
    steps: {
      ar: [
        'تخلط المكونات على البارد ثم توضع على النار بقدر ذي قاعدة سميكة مع التحريك المستمر حتى يسمك المزيج.',
      ],
      en: [
        'Whisk ingredients cold, then cook in a heavy-bottomed saucepan while stirring constantly until creamy and thick.',
      ],
    },
  },
  {
    id: 'balance_28',
    category: 'oat_sweets',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 12,
    servings: 1,
    kcal: 330,
    proteinG: 13,
    carbsG: 42,
    fatG: 12,
    title: {
      ar: 'بودينغ الشوفان',
      en: 'Oat Pudding / Cocoa Pudding',
    },
    summary: {
      ar: 'بودينغ شوفان مشبع محضر بالحليب ومزين بالجوز وجوز الهند والتمر.',
      en: 'Creamy milk-simmered oat pudding topped with walnuts, shredded coconut, and dates.',
    },
    ingredients: {
      ar: [
        '4 ملاعق شوفان غير مطحون',
        '1 كوب حليب',
        'رشة جوز الهند',
        '4 حبات جوز',
        '1 ملعقة عسل أو 3 تمرات مفرومة',
        'اختياري: كاكاو',
      ],
      en: [
        '4 tbsp rolled oats',
        '1 cup milk',
        'Pinch of shredded coconut',
        '4 walnut halves',
        '1 tbsp honey or 3 chopped dates',
        'Optional: cocoa powder',
      ],
    },
    steps: {
      ar: [
        'يوضع الشوفان والحليب على النار مع التحريك حتى يسمك، يترك ليبرد لليوم التالي ثم يزين بجوز الهند والجوز والعسل أو التمر.',
      ],
      en: [
        'Simmer rolled oats and milk until thick, chill overnight, then top with coconut, walnuts, and honey or dates.',
      ],
    },
  },
  {
    id: 'balance_29',
    category: 'oat_sweets',
    tags: ['high_protein', 'muscle_gain'],
    prepMinutes: 12,
    servings: 1,
    kcal: 345,
    proteinG: 13,
    carbsG: 48,
    fatG: 11,
    title: {
      ar: 'بان كيك الشوفان',
      en: 'Oatmeal Pancake',
    },
    summary: {
      ar: 'بان كيك شوفان مطحون بالموز والبيض، محمّر في مقلاة مدهونة بالطحينة.',
      en: 'Golden oat-flour and mashed banana pancakes pan-seared lightly with tahini.',
    },
    ingredients: {
      ar: [
        '2 ملعقة شوفان مطحون',
        '1 بيضة',
        'رشة فانيليا',
        '2 ملعقة حليب',
        '1 موزة مهروسة',
        'طحينة لدهن المقلاة',
        'عسل وزبدة الفول السوداني للزينة',
      ],
      en: [
        '2 tbsp ground oat flour',
        '1 egg',
        'Pinch of vanilla',
        '2 tbsp milk',
        '1 mashed banana',
        'Tahini for greasing skillet',
        'Honey & peanut butter for topping',
      ],
    },
    steps: {
      ar: [
        'تخلط المكونات وتسكب دوائر صغيرة في مقلاة مدهونة بالطحينة وتخبز على الوجهين، ثم تزين بالعسل وزبدة الفول السوداني.',
      ],
      en: [
        'Mix batter, pour small rounds onto a tahini-brushed pan, cook both sides until golden, and finish with honey and peanut butter.',
      ],
    },
  },
  {
    id: 'balance_30',
    category: 'oat_sweets',
    tags: ['weight_loss', 'high_protein'],
    prepMinutes: 8,
    servings: 1,
    kcal: 240,
    proteinG: 10,
    carbsG: 29,
    fatG: 9,
    title: {
      ar: 'طبقات الشوفان',
      en: 'Layers of Oats',
    },
    summary: {
      ar: 'بارفيه لبن وبذور الشيا والشوفان والفواكه في مرطبان بارد سريع التحضير.',
      en: 'Layered yogurt jar with chia seeds, oats, fresh fruit, and unsalted seeds.',
    },
    ingredients: {
      ar: [
        'لبن محلى بنقطة عسل',
        '1 ملعقة بذور الشيا',
        'رشة شوفان',
        'فواكه مقطعة',
        'بذور (يقطين أو دوار الشمس غير مملح أو لوز)',
      ],
      en: [
        'Yogurt lightly sweetened with honey',
        '1 tbsp chia seeds',
        'Sprinkle of oats',
        'Chopped fresh fruit',
        'Unsalted pumpkin/sunflower seeds or almonds',
      ],
    },
    steps: {
      ar: [
        'في مرطبان صغير توضع طبقات متكررة من اللبن بالشيا، الشوفان، الفواكه، والبذور، ويوضع في البراد ساعة قبل التقديم.',
      ],
      en: [
        'Layer chia-infused yogurt, oats, chopped fruit, and seeds in a jar, then chill for 1 hour before serving.',
      ],
    },
  },
  {
    id: 'balance_31',
    category: 'oat_sweets',
    tags: ['weight_loss'],
    prepMinutes: 30,
    servings: 12,
    kcal: 115,
    proteinG: 3,
    carbsG: 15,
    fatG: 5,
    title: {
      ar: 'بسكويت الشوفان',
      en: 'Oat Biscuits',
    },
    summary: {
      ar: 'بسكويت مقرمش بطحين الشوفان وبذر الكتان وحبة البركة والكركم والقرفة.',
      en: 'Savory-sweet baked oat biscuits enriched with flax seeds, nigella seeds, turmeric, and cinnamon.',
    },
    ingredients: {
      ar: [
        '1 كوب ماء دافئ',
        '1 ملعقة صغيرة خميرة',
        '1 ملعقة صغيرة عسل',
        '2 كوب طحين شوفان',
        'ربع كوب بذر كتان',
        'رشة ملح',
        '2 ملعقة حبة بركة',
        'رشة كركم + رشة قرفة',
        '2 ملعقة زيت زيتون',
      ],
      en: [
        '1 cup warm water',
        '1 tsp yeast',
        '1 tsp honey',
        '2 cups oat flour',
        '1/4 cup flax seeds',
        'Pinch of salt',
        '2 tbsp black nigella seeds',
        'Pinch of turmeric & cinnamon',
        '2 tbsp olive oil',
      ],
    },
    steps: {
      ar: [
        'تعجن المكونات بالترتيب وتفرد بين كيسين، تقطع وتخبز بالفرن حتى تأخذ لوناً ذهبياً.',
      ],
      en: [
        'Knead ingredients in order, roll dough flat between parchment sheets, cut shapes, and bake until golden brown.',
      ],
    },
  },
  {
    id: 'balance_32',
    category: 'oat_sweets',
    tags: ['weight_loss'],
    prepMinutes: 10,
    servings: 1,
    kcal: 270,
    proteinG: 6,
    carbsG: 46,
    fatG: 7,
    title: {
      ar: 'شوفان محمص',
      en: 'Toasted Oats',
    },
    summary: {
      ar: 'وجبة سريعة من الشوفان المحمص بدون دسم فوق موزة مهروسة بالكاكاو والمكسرات.',
      en: 'Dry-toasted crisp oats served over cocoa mashed banana and chopped raw nuts.',
    },
    ingredients: {
      ar: ['شوفان', '1 موزة مهروسة', '1 ملعقة كاكاو', 'رشة مكسرات'],
      en: ['Oats', '1 mashed banana', '1 tbsp cocoa powder', 'Sprinkle of raw nuts'],
    },
    steps: {
      ar: [
        'يحمص الشوفان في مقلاة بدون دسم على نار هادئة، ثم يوضع فوق الموزة المهروسة المخلوطة بالكاكاو ويزين بالمكسرات.',
      ],
      en: [
        'Dry-toast oats in a skillet over low heat until fragrant, then spoon over banana mashed with cocoa and top with nuts.',
      ],
    },
  },
];
