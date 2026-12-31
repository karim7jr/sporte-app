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
  adsenseClient: string;
  adsenseSlot: string;
}

export function getMonetizationConfig(): MonetizationConfig {
  const env =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env
      : ({} as Record<string, string | undefined>);
  return {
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

export interface BinancePaymentInfo {
  configured: boolean;
  payId: string;
  walletAddress: string;
  network: string;
  note: string;
}

export interface ShamCashPaymentInfo {
  configured: boolean;
  accountNumber: string;
  accountName: string;
  note: string;
}

export interface PaymentGatewayConfig {
  availableMethods: PaymentMethodId[];
  binance: BinancePaymentInfo;
  shamcash: ShamCashPaymentInfo;
}

export interface CheckoutSessionResponse {
  mode: 'manual_transfer' | 'direct';
  paymentMethod?: PaymentMethodId;
  subscription?: SubscriptionRecord;
  orderSummary: OrderSummaryBreakdown;
}

export interface PromoValidationResponse {
  valid: boolean;
  code: string;
  discountPercent: number;
  orderSummary: OrderSummaryBreakdown;
  reason?: string;
}

export class MonetizationApiError extends Error {
  readonly errorCode?: string;
  readonly status: number;
  readonly retryAfterSec?: number;

  constructor(
    message: string,
    status = 500,
    errorCode?: string,
    retryAfterSec?: number
  ) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
    this.retryAfterSec = retryAfterSec;
  }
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

export async function getOptionalFirebaseIdToken(): Promise<string | null> {
  try {
    const { auth } = await import('../firebase/firebaseAuth');
    if (!auth.currentUser) return null;
    const token = await auth.currentUser.getIdToken();
    return token || null;
  } catch {
    return null;
  }
}

async function getRequiredFirebaseBearerHeaders(): Promise<Record<string, string>> {
  const token = await getOptionalFirebaseIdToken();
  if (!token) {
    throw new MonetizationApiError(
      'Authentication required. Please sign in with Google first.',
      401,
      'AUTH_REQUIRED'
    );
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseApiJson<T>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const rawText = await res.text();
  if (!rawText) {
    if (!res.ok) {
      throw new MonetizationApiError(`${fallbackError} (${res.status})`, res.status);
    }
    return {} as T;
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new MonetizationApiError(
      res.ok
        ? fallbackError
        : `${fallbackError} (HTTP ${res.status})`,
      res.status
    );
  }
}

export function clearPaymentGatewayConfigCache(): void {
  invalidateCache(PAYMENT_CONFIG_CACHE_KEY);
}

function readViteEnvTrimmed(
  env: Record<string, string | undefined>,
  keys: string[],
  maxLen: number
): string {
  for (const key of keys) {
    const val = (env[key] ?? '').trim();
    if (val) return val.slice(0, maxLen);
  }
  return '';
}

function defaultPaymentGatewayConfig(): PaymentGatewayConfig {
  const env =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : ({} as Record<string, string | undefined>);

  const payId = readViteEnvTrimmed(
    env,
    ['VITE_BINANCE_PAY_ID', 'VITE_BINANCE_ID', 'VITE_BINANCE_PAY'],
    80
  );
  const walletAddress = readViteEnvTrimmed(
    env,
    [
      'VITE_BINANCE_WALLET_ADDRESS',
      'VITE_BINANCE_USDT_ADDRESS',
      'VITE_BINANCE_ADDRESS',
      'VITE_BINANCE_WALLET',
    ],
    140
  );
  const network =
    readViteEnvTrimmed(env, ['VITE_BINANCE_NETWORK'], 40) || 'TRC20 (USDT)';
  const binanceNote = readViteEnvTrimmed(env, ['VITE_BINANCE_NOTE'], 200);

  const accountNumber = readViteEnvTrimmed(
    env,
    [
      'VITE_SHAM_CASH_ACCOUNT',
      'VITE_SHAMCASH_ACCOUNT',
      'VITE_SHAM_CASH_NUMBER',
      'VITE_SHAMCASH_NUMBER',
      'VITE_SHAM_CASH_PHONE',
      'VITE_SHAM_CASH_ID',
      'VITE_SHAM_CASH_WALLET',
      'VITE_SHAM_CASH',
      'VITE_SHAMCASH',
    ],
    80
  );
  const accountName = readViteEnvTrimmed(
    env,
    ['VITE_SHAM_CASH_NAME', 'VITE_SHAMCASH_NAME'],
    80
  );
  const shamCashNote = readViteEnvTrimmed(
    env,
    ['VITE_SHAM_CASH_NOTE', 'VITE_SHAMCASH_NOTE'],
    200
  );

  return {
    availableMethods: ['binance', 'shamcash', 'instant'],
    binance: {
      configured: Boolean(payId || walletAddress),
      payId,
      walletAddress,
      network,
      note: binanceNote,
    },
    shamcash: {
      configured: Boolean(accountNumber),
      accountNumber,
      accountName,
      note: shamCashNote,
    },
  };
}

export async function fetchPaymentGatewayConfig(
  forceRefresh = false
): Promise<PaymentGatewayConfig> {
  if (!forceRefresh) {
    const cached = getCached<PaymentGatewayConfig>(PAYMENT_CONFIG_CACHE_KEY);
    if (cached && cached.binance.configured && cached.shamcash.configured) {
      return cached;
    }
  }

  let resolved = defaultPaymentGatewayConfig();
  const token = await getOptionalFirebaseIdToken();

  try {
    const res = await fetch('/api/payments/config', {
      cache: 'no-store',
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    });
    if (res.ok) {
      const data = await parseApiJson<Partial<PaymentGatewayConfig>>(
        res,
        'Payment config fetch failed'
      );
      const apiPayId = String(data.binance?.payId ?? '').trim() || resolved.binance.payId;
      const apiWalletAddress =
        String(data.binance?.walletAddress ?? '').trim() ||
        resolved.binance.walletAddress;
      const apiNetwork =
        String(data.binance?.network ?? '').trim() ||
        resolved.binance.network ||
        'TRC20 (USDT)';
      const apiBinanceNote =
        String(data.binance?.note ?? '').trim() || resolved.binance.note;

      const apiShamAccount =
        String(data.shamcash?.accountNumber ?? '').trim() ||
        resolved.shamcash.accountNumber;
      const apiShamName =
        String(data.shamcash?.accountName ?? '').trim() ||
        resolved.shamcash.accountName;
      const apiShamNote =
        String(data.shamcash?.note ?? '').trim() || resolved.shamcash.note;

      resolved = {
        availableMethods: Array.isArray(data.availableMethods)
          ? data.availableMethods
          : ['binance', 'shamcash', 'instant'],
        binance: {
          configured:
            typeof data.binance?.configured === 'boolean'
              ? (data.binance.configured || Boolean(resolved.binance.payId || resolved.binance.walletAddress)) &&
                Boolean(apiPayId || apiWalletAddress) &&
                Boolean(apiNetwork)
              : Boolean((apiPayId || apiWalletAddress) && apiNetwork),
          payId: apiPayId,
          walletAddress: apiWalletAddress,
          network: apiNetwork,
          note: apiBinanceNote,
        },
        shamcash: {
          configured:
            typeof data.shamcash?.configured === 'boolean'
              ? (data.shamcash.configured || Boolean(resolved.shamcash.accountNumber)) &&
                Boolean(apiShamAccount && apiShamName)
              : Boolean(apiShamAccount && apiShamName),
          accountNumber: apiShamAccount,
          accountName: apiShamName,
          note: apiShamNote,
        },
      };
    }
  } catch {
    // Continue with Firestore config lookup
  }

  if (token) {
    try {
      const { fetchAppPaymentsConfig } = await import(
        '../firebase/supportAndGiftsService'
      );
      const fbCfg = await fetchAppPaymentsConfig(forceRefresh);
      if (fbCfg) {
        const payId = fbCfg.binancePayId || resolved.binance.payId;
        const walletAddress =
          fbCfg.binanceWalletAddress || resolved.binance.walletAddress;
        const network =
          fbCfg.binanceNetwork || resolved.binance.network || 'TRC20 (USDT)';
        const binanceNote = fbCfg.binanceNote || resolved.binance.note;

        const accountNumber =
          fbCfg.shamCashAccount || resolved.shamcash.accountNumber;
        const accountName = fbCfg.shamCashName || resolved.shamcash.accountName;
        const shamCashNote = fbCfg.shamCashNote || resolved.shamcash.note;

        resolved = {
          ...resolved,
          binance: {
            configured: Boolean(payId || walletAddress),
            payId,
            walletAddress,
            network,
            note: binanceNote,
          },
          shamcash: {
            configured: Boolean(accountNumber),
            accountNumber,
            accountName,
            note: shamCashNote,
          },
        };
      }
    } catch {
      // Ignore if offline or unauthenticated
    }
  }

  if (resolved.binance.configured || resolved.shamcash.configured) {
    setCached(PAYMENT_CONFIG_CACHE_KEY, resolved, PAYMENT_CONFIG_TTL_MS);
  }

  return resolved;
}

export async function validatePromoOnServer(
  tier: PaidPlanTier,
  promoCode: string
): Promise<PromoValidationResponse> {
  const headers = await getRequiredFirebaseBearerHeaders();
  const res = await fetch('/api/payments/validate-promo', {
    method: 'POST',
    headers,
    body: JSON.stringify({ planTier: tier, promoCode }),
  });
  const data = await parseApiJson<
    PromoValidationResponse & {
      error?: string;
      errorCode?: string;
      retryAfterSec?: number;
    }
  >(res, 'Could not verify promo code.');
  if (!res.ok) {
    throw new MonetizationApiError(
      data.error || 'Could not verify promo code.',
      res.status,
      data.errorCode,
      data.retryAfterSec
    );
  }
  return data;
}

export async function createCheckoutSession(payload: {
  planTier: PaidPlanTier;
  paymentMethod: PaymentMethodId;
  billingEmail?: string;
  promoCode?: string;
}): Promise<CheckoutSessionResponse> {
  const headers = await getRequiredFirebaseBearerHeaders();
  const res = await fetch('/api/payments/create-checkout-session', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseApiJson<
    CheckoutSessionResponse & { error?: string; errorCode?: string }
  >(res, 'Checkout service is temporarily unavailable. Please try again.');
  if (!res.ok) {
    throw new MonetizationApiError(
      data.error || 'Checkout request failed.',
      res.status,
      data.errorCode
    );
  }
  clearPaymentGatewayConfigCache();
  return data;
}

export async function cancelSubscriptionOnServer(): Promise<void> {
  const headers = await getRequiredFirebaseBearerHeaders();
  const res = await fetch('/api/payments/cancel', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = await parseApiJson<{ error?: string; errorCode?: string }>(
    res,
    'Could not cancel subscription.'
  );
  if (!res.ok) {
    throw new MonetizationApiError(
      data.error || 'Could not cancel subscription.',
      res.status,
      data.errorCode
    );
  }
  clearPaymentGatewayConfigCache();
}

export async function cleanupAccountServerDocs(options?: {
  requireAuthToken?: boolean;
}): Promise<void> {
  const token = await getOptionalFirebaseIdToken();
  if (!token) {
    if (options?.requireAuthToken) {
      throw new MonetizationApiError(
        'Authentication required to clean up account server records.',
        401,
        'AUTH_REQUIRED'
      );
    }
    return;
  }
  const res = await fetch('/api/account/cleanup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const data = await parseApiJson<{ error?: string; errorCode?: string }>(
      res,
      'Could not clean up subscription records.'
    );
    throw new MonetizationApiError(
      data.error || 'Could not clean up subscription records.',
      res.status,
      data.errorCode
    );
  }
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
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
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
