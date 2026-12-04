import {
  computeOrderSummary,
  type OrderSummaryBreakdown,
  type PaidPlanTier,
  PLAN_CATALOG,
  type PlanPricingSpec,
} from './planCatalog';
import {
  BilingualText,
  MealEntry,
  PaymentMethodId,
  PlanTier,
  SavedWorkoutSession,
  SubscriptionRecord,
  WeightUnit,
} from './types';
import { formatWeightNumber, getUnitLabel, toDisplayVolume } from './units';

export {
  computeOrderSummary,
  PLAN_CATALOG,
  type OrderSummaryBreakdown,
  type PaidPlanTier,
  type PlanPricingSpec,
};

export interface MonetizationConfig {
  stripeMonthlyUrl: string;
  stripeAnnualUrl: string;
  adsenseClient: string;
  adsenseSlot: string;
}

export function getMonetizationConfig(): MonetizationConfig {
  const env =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env
      : ({} as Record<string, string | undefined>);
  return {
    stripeMonthlyUrl: env.VITE_STRIPE_MONTHLY_URL ?? '',
    stripeAnnualUrl: env.VITE_STRIPE_ANNUAL_URL ?? '',
    adsenseClient: env.VITE_ADSENSE_CLIENT ?? '',
    adsenseSlot: env.VITE_ADSENSE_SLOT ?? '',
  };
}

export interface PaymentGatewayConfig {
  stripeConfigured: boolean;
  paymentLinkConfigured: boolean;
  availableMethods: PaymentMethodId[];
}

export interface CheckoutSessionResponse {
  mode: 'stripe' | 'direct';
  checkoutUrl?: string;
  sessionId?: string;
  subscription?: SubscriptionRecord;
  orderSummary: OrderSummaryBreakdown;
}

export interface PromoValidationResponse {
  valid: boolean;
  code: string;
  discountPercent: number;
  orderSummary: OrderSummaryBreakdown;
}

export function formatUsd(amountUsd: number): string {
  return `$${amountUsd.toFixed(2)}`;
}

export function isProPlan(tier: PlanTier): boolean {
  return (
    tier === 'pro_monthly' ||
    tier === 'pro_annual' ||
    tier === 'coach_monthly'
  );
}

export function isCoachPlan(tier: PlanTier): boolean {
  return tier === 'coach_monthly';
}

export async function fetchPaymentGatewayConfig(): Promise<PaymentGatewayConfig> {
  const localCfg = getMonetizationConfig();
  const paymentLinkConfigured = Boolean(
    localCfg.stripeMonthlyUrl || localCfg.stripeAnnualUrl
  );
  try {
    const res = await fetch('/api/payments/config', { cache: 'no-store' });
    if (!res.ok) throw new Error('Payment config fetch failed');
    const data = (await res.json()) as Partial<PaymentGatewayConfig>;
    return {
      stripeConfigured: Boolean(data.stripeConfigured),
      paymentLinkConfigured:
        Boolean(data.paymentLinkConfigured) || paymentLinkConfigured,
      availableMethods: Array.isArray(data.availableMethods)
        ? data.availableMethods
        : ['card', 'wallet', 'instant'],
    };
  } catch {
    return {
      stripeConfigured: false,
      paymentLinkConfigured,
      availableMethods: ['card', 'wallet', 'instant'],
    };
  }
}

export async function validatePromoOnServer(
  tier: PaidPlanTier,
  promoCode: string
): Promise<PromoValidationResponse> {
  const res = await fetch('/api/payments/validate-promo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ planTier: tier, promoCode }),
  });
  if (!res.ok) {
    throw new Error('Could not verify promo code.');
  }
  return (await res.json()) as PromoValidationResponse;
}

export async function createCheckoutSession(payload: {
  planTier: PaidPlanTier;
  paymentMethod: PaymentMethodId;
  billingEmail?: string;
  promoCode?: string;
}): Promise<CheckoutSessionResponse> {
  const res = await fetch('/api/payments/create-checkout-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as CheckoutSessionResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Checkout request failed.');
  }
  return data;
}

export async function verifyStripeCheckoutSession(
  sessionId: string
): Promise<{ verified: boolean; subscription?: SubscriptionRecord }> {
  const res = await fetch('/api/payments/verify-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId }),
  });
  const data = (await res.json()) as {
    verified?: boolean;
    subscription?: SubscriptionRecord;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not verify payment session.');
  }
  return {
    verified: Boolean(data.verified),
    subscription: data.subscription,
  };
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
