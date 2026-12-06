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
import { getCached, invalidateCache, setCached } from '../storage/smartCache';

const PAYMENT_CONFIG_CACHE_KEY = 'payment_gateway_config';
const PAYMENT_CONFIG_TTL_MS = 5 * 60 * 1000;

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

export interface SupportContactConfig {
  email: string;
  phone: string;
  whatsapp: string;
}

export function getSupportContactConfig(): SupportContactConfig {
  const env =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env
      : ({} as Record<string, string | undefined>);
  return {
    email:
      (env.VITE_SUPPORT_EMAIL ?? '').trim() ||
      'support@strengthandfitness.app',
    phone: (env.VITE_SUPPORT_PHONE ?? '').trim(),
    whatsapp: (env.VITE_SUPPORT_WHATSAPP ?? '').trim().replace(/[^0-9+]/g, ''),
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

async function parseApiJson<T>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const rawText = await res.text();
  if (!rawText) {
    if (!res.ok) {
      throw new Error(`${fallbackError} (${res.status})`);
    }
    return {} as T;
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new Error(
      res.ok
        ? fallbackError
        : `${fallbackError} (HTTP ${res.status})`
    );
  }
}

export function clearPaymentGatewayConfigCache(): void {
  invalidateCache(PAYMENT_CONFIG_CACHE_KEY);
}

export async function fetchPaymentGatewayConfig(
  forceRefresh = false
): Promise<PaymentGatewayConfig> {
  if (!forceRefresh) {
    const cached = getCached<PaymentGatewayConfig>(PAYMENT_CONFIG_CACHE_KEY);
    if (cached) return cached;
  }

  const localCfg = getMonetizationConfig();
  const paymentLinkConfigured = Boolean(
    localCfg.stripeMonthlyUrl || localCfg.stripeAnnualUrl
  );
  try {
    const res = await fetch('/api/payments/config', { cache: 'no-store' });
    if (!res.ok) throw new Error('Payment config fetch failed');
    const data = await parseApiJson<Partial<PaymentGatewayConfig>>(
      res,
      'Payment config fetch failed'
    );
    const resolved: PaymentGatewayConfig = {
      stripeConfigured: Boolean(data.stripeConfigured),
      paymentLinkConfigured:
        Boolean(data.paymentLinkConfigured) || paymentLinkConfigured,
      availableMethods: Array.isArray(data.availableMethods)
        ? data.availableMethods
        : ['card', 'wallet', 'instant'],
    };
    setCached(PAYMENT_CONFIG_CACHE_KEY, resolved, PAYMENT_CONFIG_TTL_MS);
    return resolved;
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
  const data = await parseApiJson<PromoValidationResponse & { error?: string }>(
    res,
    'Could not verify promo code.'
  );
  if (!res.ok) {
    throw new Error(data.error || 'Could not verify promo code.');
  }
  return data;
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
  const data = await parseApiJson<CheckoutSessionResponse & { error?: string }>(
    res,
    'Checkout service is temporarily unavailable. Please try again.'
  );
  if (!res.ok) {
    throw new Error(data.error || 'Checkout request failed.');
  }
  clearPaymentGatewayConfigCache();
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
  const data = await parseApiJson<{
    verified?: boolean;
    subscription?: SubscriptionRecord;
    error?: string;
  }>(res, 'Could not verify payment session.');
  if (!res.ok) {
    throw new Error(data.error || 'Could not verify payment session.');
  }
  clearPaymentGatewayConfigCache();
  return {
    verified: Boolean(data.verified),
    subscription: data.subscription,
  };
}

export type SupportTicketCategory = 'bug' | 'billing' | 'code' | 'other';

export interface GuestSupportTicketResponse {
  ticketId: string;
  receivedAt: number;
  appVersion: string;
  developerEmail: string;
}

export async function submitGuestSupportTicket(payload: {
  senderName: string;
  contactEmail: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  appVersion: string;
}): Promise<GuestSupportTicketResponse> {
  const res = await fetch('/api/support/ticket', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseApiJson<GuestSupportTicketResponse & { error?: string }>(
    res,
    'Could not submit support request.'
  );
  if (!res.ok) {
    throw new Error(data.error || 'Could not submit support request.');
  }
  return data;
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
