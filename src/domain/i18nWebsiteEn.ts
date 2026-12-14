export const EN_APP_NAME = 'Strength and fitness';

export const EN_NAV = {
  switchLang: 'العربية',
  darkMode: 'Dark Mode',
  lightMode: 'Light Mode',
  officialWebsite: 'Website',
  checkUpdates: 'Updates',
  openApp: 'Open App',
};

export const EN_PWA = {
  installBtn: 'Install App',
  installShortBtn: 'Install',
  installIosBtn: 'Install iOS',
  installAndroidBtn: 'Install Android',
  iosModalTitle: 'Install Strength and fitness on iPhone / iPad',
  iosStep1Prefix: 'Tap the Share button',
  iosStep1Suffix: 'in the Safari toolbar.',
  iosStep2: 'Scroll down and tap "Add to Home Screen".',
  androidModalTitle: 'Install Strength and fitness on Your Phone',
  androidStepIframe: 'Open Strength and fitness in Chrome to install directly to your home screen.',
  androidStep1: 'Tap the browser menu (⋮) in the top corner.',
  androidStep2: 'Tap "Install app" or "Add to Home screen".',
  androidOpenChromeBtn: 'Open in Chrome Now',
  downloadApkBtn: 'Download Android APK',
  downloadApkShort: 'APK',
  androidApkReadyNote: 'Install directly via Chrome to receive every update automatically.',
  close: 'Close',
};

export const EN_WEBSITE = {
  navSections: 'Sections',
  navWhatsNew: "What's New",
  navPlans: 'Plans',
  navFeatures: 'Features',
  navInstall: 'How to Install',
  brandLine: 'Strength and fitness',
  versionBadge: 'Version 2.2.0 — Latest',
  metaLine: 'v2.2.0 · Interactive 3D Coach · Strength, Rehab & Mobility · Android & iOS',
  heroTitle: 'Strength and fitness — Gym, Home Workouts, Nutrition & Run Tracker',
  heroSubtitle:
    'Gym & home workouts, weight-loss and disc rehab plans with interactive 3D anatomy & deep mobility guides, 41 macro recipes, GPS run tracking, and 100% Free Access Codes.',
  heroShowcaseAlt: '3D studio render of a hyper-flexible character in a deep seated forward fold',
  heroShowcaseKicker: '3D Mobility & Form Studio',
  heroShowcaseTitle: 'Deep Seated Forward Fold',
  heroShowcaseCta: 'Launch 3D View',
  heroShowcaseLiveCta: 'Interactive 3D Live',
  heroShowcasePosterCta: 'Show Poster',
  heroShowcaseExpandCta: 'Fullscreen',
  installLatestCta: 'Install App on Phone',
  downloadApkCta: 'Download APK',
  openWebAppCta: 'Launch App Now',
  checkUpdatesCta: 'Updates',
  copyLinkBtn: 'Copy Link',
  shareBtn: 'Share',
  copiedLink: 'Link copied!',
  vitalsTitle: 'Interactive Daily Vital Indicators',
  vitalsSubtitle: 'A clean, motivating daily layout tracking calories, hydration, workout consistency, and steps in one interactive hub.',
  vitalsCards: [
    {
      id: 'calories',
      title: 'Calories & Macros',
      value: '2,150',
      unit: 'kcal target',
      meta: 'Protein · Carbs · Fat precision',
      progress: 78,
      actionLabel: 'Nutrition Calculator',
    },
    {
      id: 'water',
      title: 'Daily Hydration',
      value: '2.5 / 3.0',
      unit: 'liters/day',
      meta: 'Smart hydration nudges',
      progress: 83,
      actionLabel: 'Track Water',
    },
    {
      id: 'workouts',
      title: 'Weekly Consistency',
      value: '4 / 5',
      unit: 'sessions',
      meta: 'Smart progressive overload',
      progress: 80,
      actionLabel: 'Start Workout',
    },
    {
      id: 'steps',
      title: 'Steps & Daily Recovery',
      value: '8,450',
      unit: 'steps / 10k',
      meta: 'Health Connect sync',
      progress: 85,
      actionLabel: 'View Activity',
    },
  ] as readonly {
    id: 'calories' | 'water' | 'workouts' | 'steps';
    title: string;
    value: string;
    unit: string;
    meta: string;
    progress: number;
    actionLabel: string;
  }[],
  sectionsTitle: 'Main App Sections — Organized Visual Hub',
  sectionsSubtitle: 'Jump directly into gym & home workouts, 3D form guides, healthy recipes, physical rehab, or GPS run tracking.',
  sectionsCards: [
    {
      id: 'gym',
      title: 'Gym & Strength Programs',
      desc: 'Structured lifting plans with smart weight suggestions and background rest timer.',
      meta: 'Smart overload · Rest timer',
      cta: 'Open Workouts',
    },
    {
      id: 'catalog',
      title: '3D Exercise Library',
      desc: '56 exercises with bilingual guidance and interactive 3D anatomical form models.',
      meta: '3D model · AR / EN',
      cta: 'Browse Catalog',
    },
    {
      id: 'recipes',
      title: 'Healthy Macro Recipes',
      desc: '41 high-protein breakfast, main, and snack recipes with 1-tap meal logging.',
      meta: '41 recipes · 1-tap log',
      cta: 'Explore Recipes',
    },
    {
      id: 'weight_loss',
      title: 'Weight-Loss Programs',
      desc: 'Dedicated tracks for healthy users vs safe chronic medical condition care.',
      meta: 'Healthy · Chronic care',
      cta: 'View Tracks',
    },
    {
      id: 'home',
      title: 'Home Workouts (No Gear)',
      desc: 'Full bodyweight templates built for training anywhere with rep progression.',
      meta: 'Zero gear · Bodyweight',
      cta: 'Train at Home',
    },
    {
      id: 'rehab',
      title: 'Disc & Physical Rehab',
      desc: 'Spine, neck, knee, and shoulder protocols highlighting safe vs avoided moves.',
      meta: 'Disc · Knee · Shoulder',
      cta: 'Open Rehab',
    },
    {
      id: 'running',
      title: 'Smartwatch & GPS Run',
      desc: 'Bluetooth heart rate telemetry, live GPS route mapping, and pace tracking.',
      meta: 'BLE · GPS tracking',
      cta: 'Track Run',
    },
    {
      id: 'assistant',
      title: 'Smart AI Assistant & Coach',
      desc: 'Instant training and daily lifestyle guidance plus live Coach & Trainee cloud sync.',
      meta: 'AI Assistant · Cloud sync',
      cta: 'Launch App',
    },
  ] as readonly {
    id: 'gym' | 'catalog' | 'recipes' | 'weight_loss' | 'home' | 'rehab' | 'running' | 'assistant';
    title: string;
    desc: string;
    meta: string;
    cta: string;
  }[],
  whatsNewTitle: "What's New in Version 2.2.0",
  whatsNewSubtitle: 'Complete update featuring 100% Free Developer Access Codes, direct Support & Currency Help Center, Weight-Loss tracks, Disc Rehab, and 1-month free Pro trials.',
  whatsNewItems: [
    {
      id: 'gift_codes',
      tag: 'NEW',
      title: 'Free Subscription Access Codes ($0.00)',
      desc: 'Redeem developer-issued access codes at checkout to activate Athlete Pro or Coach Pro 100% free, backed by an admin code manager.',
    },
    {
      id: 'support',
      tag: 'NEW',
      title: 'Support & Currency Help Center',
      desc: 'Contact the developer via email, phone, or WhatsApp, or submit bug, currency, and billing tickets with live developer replies.',
    },
    {
      id: 'weight_loss',
      tag: 'UPDATED',
      title: 'Weight-Loss Programs (Healthy & Chronic Care)',
      desc: 'Dedicated high-efficiency fat-loss tracks for completely healthy users plus safe low-impact programs for diabetes, hypertension, asthma, and thyroid care.',
    },
    {
      id: 'rehab',
      tag: 'UPDATED',
      title: 'Physical Conditions & Disc Rehab Training',
      desc: 'Spine-safe and joint-friendly protocols for lumbar disc, cervical disc, knee arthritis, and shoulder recovery with clear safe/avoid guidance.',
    },
    {
      id: 'home',
      tag: 'UPDATED',
      title: 'Home / No-Equipment Workouts',
      desc: 'Bodyweight exercises, 3 home-ready templates, and rep-based progression with zero gym gear needed.',
    },
    {
      id: 'recipes',
      tag: 'UPDATED',
      title: 'Healthy Recipes & Portions Guide (41)',
      desc: '41 macro-balanced meals, healthy sweets, and oat recipes plus a full daily portions guide with 1-tap meal logging.',
    },
    {
      id: 'running',
      tag: 'UPDATED',
      title: 'Smartwatch & GPS Run Tracker',
      desc: 'Bluetooth heart rate & cadence telemetry, live GPS route tracking, and GPX/TCX watch file import.',
    },
    {
      id: 'plans',
      tag: '1-MO FREE',
      title: 'Pro Plans + 1-Month Free Trial',
      desc: 'Start 30 days free ($0 today) on Coach Pro ($4.49/mo, ad-free) or Athlete Pro ($2.99/mo or $24.99/yr).',
    },
  ] as readonly { id: string; tag: string; title: string; desc: string }[],
  plansTitle: 'Plans & Subscriptions — 1-Month Free Trial or Access Code',
  plansSubtitle:
    'Use core training and nutrition features free forever, activate a 1-month free trial ($0 today), or enter a developer Free Access Code.',
  plansCards: [
    {
      id: 'free',
      badge: 'Always Free',
      title: 'Free Plan',
      price: '$0',
      cadence: 'Free forever · no card needed',
      desc: 'Complete gym, home, rehab, nutrition, and smartwatch tools included.',
      bullets: [
        'Gym & home workouts, weight-loss tracks, and disc/joint rehab',
        'Macro calculator + 41 healthy recipes & daily portions guide',
        'Bluetooth smartwatch, GPS runs, and trainee coach-code sync',
      ],
      cta: 'Start Free Now',
    },
    {
      id: 'athlete',
      badge: 'Best Value',
      title: 'Athlete Pro',
      price: '$2.99',
      cadence: 'per month · or $24.99/year (save 30%)',
      trial: '1-month free trial or $0 with Developer Access Code',
      desc: 'Zero ads across every screen plus instant data export.',
      bullets: [
        'Remove all ads across the entire app experience',
        '1-tap CSV export for workout history and meal logs',
        'Supports 100% free Developer Access Codes + 30-day free trial',
      ],
      cta: 'Start Athlete Free Month',
    },
    {
      id: 'coach',
      badge: 'For Coaches',
      title: 'Coach Pro',
      price: '$4.49',
      cadence: 'per month · 100% ad-free',
      trial: '1-month free trial or $0 with Developer Access Code',
      desc: 'Full coaching workspace to manage unlimited athletes live.',
      bullets: [
        'Unique invite code with live athlete workouts, macros & weight tracking',
        'Send coaching notes, update weekly goals, and spot deload alerts',
        'Supports 100% free Developer Access Codes + 30-day ad-free trial',
      ],
      cta: 'Start Coach Free Month',
    },
  ] as readonly {
    id: 'free' | 'athlete' | 'coach';
    badge: string;
    title: string;
    price: string;
    cadence: string;
    trial?: string;
    desc: string;
    bullets: readonly string[];
    cta: string;
  }[],
  featuresTitle: 'Everything built inside Strength and fitness',
  featuresSubtitle: 'Fifteen offline-capable tools built for gym lifting, fat loss, disc & joint rehab, running, nutrition, and coaching.',
  features: [
    {
      id: 'weight_loss',
      title: 'Weight-Loss Tracks (Chronic vs Healthy)',
      desc: 'Separate structured fat-loss programs for people with chronic medical conditions and healthy individuals without any conditions.',
    },
    {
      id: 'rehab',
      title: 'Physical Conditions & Disc Rehab',
      desc: 'Guided lumbar/cervical disc, knee pain, and shoulder stability routines highlighting safe vs avoided exercises.',
    },
    {
      id: 'home',
      title: 'Home / No-Equipment Workouts',
      desc: 'Train anywhere using bodyweight progressions, home filters, and ready-made routines.',
    },
    {
      id: 'recipes',
      title: 'Healthy Recipes & 1-Tap Logging',
      desc: 'Filter 41 high-protein breakfast, main, and snack recipes and log them straight to your daily macros.',
    },
    {
      id: 'running',
      title: 'Smartwatch Bluetooth & GPS Run',
      desc: 'Connect your watch for live BPM and cadence, map your run via GPS, or import GPX/TCX files.',
    },
    {
      id: 'assistant',
      title: 'All-Purpose Smart AI Assistant',
      desc: 'Ask about training, nutrition, or everyday topics outside the app powered by Gemini.',
    },
    {
      id: 'engine',
      title: 'Smart Progression & Dynamic Warmup',
      desc: 'Recommends next weight/reps from history, builds muscle-specific warmup drills, and flags deload timing.',
    },
    {
      id: 'catalog',
      title: 'Bilingual Exercise Catalog with 3D Models',
      desc: 'Browse gym and home exercises in Arabic and English by muscle group or equipment with interactive 3D form guides.',
    },
    {
      id: 'timer',
      title: 'Background Rest Timer',
      desc: 'Timestamp-accurate rest countdown with audio and Android alerts even when the screen locks.',
    },
    {
      id: 'nutrition',
      title: 'Nutrition & Macro Calculator',
      desc: 'Compute daily calorie, protein, carb, and fat targets and log meals and bodyweight effortlessly.',
    },
    {
      id: 'recovery',
      title: 'Daily Recovery & Health Sync',
      desc: 'Monitor sleep, soreness, and training load, plus import activity from Health Connect and Google Fit.',
    },
    {
      id: 'analytics',
      title: 'Volume, RPE Charts & Streak Calendar',
      desc: 'Track weekly consistency streaks, 30-day volume and RPE trends, workout history calendar, and daily tips.',
    },
    {
      id: 'coach',
      title: 'Coach Pro ($4.49) & Trainee Cloud Sync',
      desc: 'Sign in with Google to connect via invite code; coaches get an ad-free 1-month free trial.',
    },
    {
      id: 'updates',
      title: 'Update Center & Account Privacy',
      desc: 'Check for app and Android APK updates anytime, backed by dedicated Privacy Policy and self-service Account Deletion.',
    },
    {
      id: 'offline',
      title: 'Offline Mode, CSV Export & Free Codes',
      desc: 'Work offline with auto-sync, toggle kg/lbs and Dark/Light themes, or unlock Pro free with developer codes.',
    },
    {
      id: 'support',
      title: 'Support & Direct Developer Contact',
      desc: 'Built-in support center for email, call/WhatsApp contact, and bug or currency/payment issue tickets.',
    },
  ] as readonly { id: string; title: string; desc: string }[],
  installTitle: 'Install Strength and fitness on your phone in seconds',
  installSubtitle: 'Lightweight instant install for Android and iPhone with every new feature and update included automatically.',
  installSteps: [
    {
      step: '1',
      title: 'Tap "Install App" or Download APK',
      desc: 'On Android Chrome, tap Install to add the full app to your home screen, or download the Android APK package when hosted.',
    },
    {
      step: '2',
      title: 'For iPhone & iPad (Safari)',
      desc: 'Open this page in Safari, tap the Share icon at the bottom, and choose "Add to Home Screen".',
    },
    {
      step: '3',
      title: 'Start Training & Claim Your Trial or Code',
      desc: 'Open Strength and fitness from your home screen, sign in with Google, and activate a 1-month trial or enter a free access code.',
    },
  ] as readonly { step: string; title: string; desc: string }[],
  footerCopyright: '© Strength and fitness · v2.2.0 — All rights reserved',
  footerBackToApp: 'Open App',
  privacyPolicyLink: 'Privacy Policy',
  deleteAccountLink: 'Delete Account',
  supportLink: 'Support & Contact',
};
