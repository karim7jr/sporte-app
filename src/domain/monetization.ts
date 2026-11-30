import {
  BilingualText,
  MealEntry,
  PlanTier,
  SavedWorkoutSession,
  WeightUnit,
} from './types';
import { formatWeightNumber, getUnitLabel, toDisplayVolume } from './units';

export interface MonetizationConfig {
  stripeMonthlyUrl: string;
  stripeAnnualUrl: string;
  adsenseClient: string;
  adsenseSlot: string;
}

export function getMonetizationConfig(): MonetizationConfig {
  return {
    stripeMonthlyUrl: import.meta.env.VITE_STRIPE_MONTHLY_URL ?? '',
    stripeAnnualUrl: import.meta.env.VITE_STRIPE_ANNUAL_URL ?? '',
    adsenseClient: import.meta.env.VITE_ADSENSE_CLIENT ?? '',
    adsenseSlot: import.meta.env.VITE_ADSENSE_SLOT ?? '',
  };
}

export function isProPlan(tier: PlanTier): boolean {
  return tier === 'pro_monthly' || tier === 'pro_annual';
}

export interface SponsoredPlacement {
  id: string;
  sponsor: BilingualText;
  headline: BilingualText;
  description: BilingualText;
  ctaLabel: BilingualText;
  href: string;
}

export const SPONSORED_PLACEMENTS: readonly SponsoredPlacement[] = [
  {
    id: 'partner-whey-recovery',
    sponsor: { ar: 'شريك تغذية', en: 'Nutrition Partner' },
    headline: {
      ar: 'تغذية متوازنة بعد التمرين لدعم الاستشفاء العضلي',
      en: 'Clean Post-Workout Protein for Faster Recovery',
    },
    description: {
      ar: 'اختر مكملات بروتين معتمدة خالية من السكر المضاف لاستكمال احتياجك اليومي بسهولة.',
      en: 'Meet your daily protein target with lab-tested whey isolate and zero added fillers.',
    },
    ctaLabel: { ar: 'اعرف المزيد', en: 'Learn More' },
    href: '#pro-upgrade',
  },
  {
    id: 'partner-mobility-kit',
    sponsor: { ar: 'معدات تدريب', en: 'Training Gear' },
    headline: {
      ar: 'أربطة المقاومة المثالية للإحماء قبل الأوزان الثقيلة',
      en: 'Fabric Mobility Bands Built for Pre-Lift Warmups',
    },
    description: {
      ar: 'حسّن مرونة الكتف والورك خلال 5 دقائق قبل بدء جلستك التدريبية.',
      en: 'Prime shoulders and hips in 5 minutes before compound lifts without slipping.',
    },
    ctaLabel: { ar: 'استكشف العرض', en: 'View Offer' },
    href: '#pro-upgrade',
  },
];

function escapeCsv(value: string | number): string {
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildFitnessCsvExport(
  sessions: SavedWorkoutSession[],
  meals: MealEntry[],
  unit: WeightUnit
): string {
  const unitLabel = getUnitLabel(unit, 'en');
  const lines: string[] = [];

  lines.push(
    [
      'RecordType',
      'Date',
      'Title',
      'ExerciseOrMeal',
      'SetsOrKcal',
      'RepsOrProteinG',
      `Weight(${unitLabel})OrCarbsG`,
      `Volume(${unitLabel})OrFatG`,
      'RPE',
      'Notes',
    ].join(',')
  );

  for (const s of sessions) {
    const dateStr = new Date(s.startedAt).toISOString().slice(0, 10);
    const totalVol = Math.round(toDisplayVolume(s.totalVolumeKg, unit));
    for (const ex of s.exercises) {
      for (const set of ex.sets) {
        lines.push(
          [
            'WORKOUT_SET',
            dateStr,
            escapeCsv(s.title.en),
            escapeCsv(ex.exerciseName.en),
            set.index,
            set.reps,
            formatWeightNumber(set.weight, unit, 1),
            totalVol,
            set.rpe,
            escapeCsv(ex.notes ?? ''),
          ].join(',')
        );
      }
    }
  }

  for (const m of meals) {
    const dateStr = new Date(m.dateEpochDay * 86_400_000)
      .toISOString()
      .slice(0, 10);
    lines.push(
      [
        'MEAL',
        dateStr,
        'Nutrition Log',
        escapeCsv(m.name),
        m.kcal,
        m.proteinG ?? 0,
        m.carbsG ?? 0,
        m.fatG ?? 0,
        '',
        '',
      ].join(',')
    );
  }

  return lines.join('\n');
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
