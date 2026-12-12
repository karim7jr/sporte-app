import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const APP_VERSION = '2.1.0';
export const APP_BUILD_CODE = 210;
export const APP_RELEASE_DATE = '2026-12-05';
export const DEFAULT_ANDROID_APK_URL =
  'https://github.com/karim7jr/sporte-app/releases/download/v2.1.0/Strength.and.fitness.apk';
export const DEFAULT_ANDROID_APK_VERSION = '2.1.0';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const ASSISTANT_MAX_INPUT_CHARS = 1500;
export const ASSISTANT_MAX_HISTORY_MESSAGES = 10;
export const ASSISTANT_DAILY_QUOTA_FREE = 30;
export const ASSISTANT_DAILY_QUOTA_PRO = 200;
export const MIN_FREE_ACCESS_CODE_LENGTH = 10;

export const APP_RELEASE_HIGHLIGHTS = {
  ar: [
    'أكواد اشتراك مجاني 100% ($0.00) يُنشئها المطور لتفعيل باقات Pro والمدرب مجاناً للمشتركين',
    'مركز الدعم الفني والتواصل المباشر (إيميل، اتصال/واتساب، وتذاكر أعطال ومشاكل العملات والدفع)',
    'باقات Pro مع تجربة مجانية شهر كامل للمدربين ($4.49/شهرياً بدون إعلانات) والرياضيين ($2.99/شهرياً أو $24.99/سنوياً)',
    'برامج التنحيف (للأصحاء والأمراض المزمنة) + تدريب الديسك والإصابات الجسدية + 41 وصفة صحية',
    'مركز التحديثات الفوري للتطبيق و APK، المساعد الذكي للّياقة والتغذية، التمارين المنزلية، والساعة الذكية والركض GPS',
  ],
  en: [
    'Developer-issued 100% Free Access Codes ($0.00) to unlock Athlete Pro or Coach Pro for subscribers',
    'Support & Help Center with direct email, phone/WhatsApp links, and bug/currency/billing ticket tracking',
    '1-month free trials for Coach Pro ($4.49/mo, ad-free) and Athlete Pro ($2.99/mo or $24.99/yr)',
    'Weight-Loss tracks (Healthy & Chronic Care), Disc & Physical Rehab, and 41 macro-balanced healthy recipes',
    'Instant App & Android APK Update Center, Fitness & Nutrition Smart Assistant, home workouts, and smartwatch & GPS runs',
  ],
} as const;

export type PaidPlanTier = 'pro_monthly' | 'pro_annual' | 'coach_monthly';
export type PlanTier = 'free' | PaidPlanTier;
export type PaymentMethodId = 'card' | 'wallet' | 'instant';

export interface SubscriptionRecord {
  tier: PlanTier;
  status: 'active' | 'cancelled';
  billingCycle: 'monthly' | 'annual' | 'free';
  activatedAt: number;
  nextBillingAt: number | null;
  amountPaidUsd: number;
  currency: 'USD';
  paymentMethodLabel: string;
  receiptId: string;
  billingEmail?: string;
  promoCode?: string;
  trialUsedAt?: number | null;
}

export interface PlanPricingSpec {
  tier: PaidPlanTier;
  billingCycle: 'monthly' | 'annual';
  priceCents: number;
  baseMonthlyEquivalentCents: number;
  priceUsd: number;
  intervalDays: number;
}

export const PLAN_CATALOG: Record<PaidPlanTier, PlanPricingSpec> = {
  pro_monthly: {
    tier: 'pro_monthly',
    billingCycle: 'monthly',
    priceCents: 299,
    baseMonthlyEquivalentCents: 299,
    priceUsd: 2.99,
    intervalDays: 30,
  },
  pro_annual: {
    tier: 'pro_annual',
    billingCycle: 'annual',
    priceCents: 2499,
    baseMonthlyEquivalentCents: 208,
    priceUsd: 24.99,
    intervalDays: 365,
  },
  coach_monthly: {
    tier: 'coach_monthly',
    billingCycle: 'monthly',
    priceCents: 449,
    baseMonthlyEquivalentCents: 449,
    priceUsd: 4.49,
    intervalDays: 30,
  },
};

export interface OrderSummaryBreakdown {
  tier: PaidPlanTier;
  baseCents: number;
  discountCents: number;
  totalCents: number;
  baseUsd: number;
  discountUsd: number;
  totalUsd: number;
  promoCode: string | null;
  discountPercent: number;
}

export interface AuthUserContext {
  uid: string;
  email: string | null;
}

export interface PaymentBackendDeps {
  getPromoLockoutStatus?: (
    identifier: string
  ) => Promise<{ locked: boolean; retryAfterSec: number }>;
  recordPromoInvalidAttempt?: (
    identifier: string
  ) => Promise<{ lockedNow: boolean; retryAfterSec: number }>;
  clearPromoInvalidAttempts?: (identifier: string) => Promise<void>;
  validateFreeCodeInDb?: (input: {
    code: string;
    tier: PaidPlanTier;
    uid?: string | null;
    envFreeCodeMatched: boolean;
  }) => Promise<{ valid: boolean; reason?: string }>;
  activateOneTimeTrial?: (input: {
    uid: string;
    tier: 'pro_monthly' | 'coach_monthly';
    billingEmail?: string;
    receiptId: string;
  }) => Promise<
    | { ok: true; subscription: SubscriptionRecord }
    | {
        ok: false;
        status: number;
        errorCode: string;
        missingEnvVar?: string;
        error: string;
      }
  >;
  redeemFreeAccessCode?: (input: {
    uid: string;
    code: string;
    tier: PaidPlanTier;
    billingCycle: 'monthly' | 'annual';
    intervalDays: number;
    billingEmail?: string;
    receiptId: string;
    envFreeCodeMatched: boolean;
  }) => Promise<
    | { ok: true; subscription: SubscriptionRecord }
    | {
        ok: false;
        status: number;
        errorCode: string;
        missingEnvVar?: string;
        error: string;
      }
  >;
  saveStripeSubscription?: (input: {
    uid: string;
    subscription: SubscriptionRecord;
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    stripeSessionId?: string;
  }) => Promise<
    | { ok: true; subscription: SubscriptionRecord }
    | {
        ok: false;
        status: number;
        errorCode: string;
        missingEnvVar?: string;
        error: string;
      }
  >;
  findUidByStripeCustomerId?: (customerId: string) => Promise<string | null>;
  cancelUserSubscription?: (uid: string) => Promise<
    | { ok: true; subscription: SubscriptionRecord }
    | {
        ok: false;
        status: number;
        errorCode: string;
        missingEnvVar?: string;
        error: string;
      }
  >;
}

export interface AssistantQuotaDeps {
  isUserActivePro?: (uid: string) => Promise<boolean>;
  consumeQuota?: (input: {
    uid: string;
    limit: number;
  }) => Promise<{
    allowed: boolean;
    used: number;
    limit: number;
    remaining: number;
    resetAtIso: string;
  }>;
}

export function computeOrderSummary(
  tier: PaidPlanTier,
  discountPercent: number = 0,
  promoCode: string | null = null
): OrderSummaryBreakdown {
  const spec = PLAN_CATALOG[tier];
  const clampedPct = Math.min(100, Math.max(0, Math.round(discountPercent)));
  const isFullFree = clampedPct >= 100;
  const discountCents = isFullFree
    ? spec.priceCents
    : Math.round((spec.priceCents * clampedPct) / 100);
  const totalCents = isFullFree
    ? 0
    : Math.max(50, spec.priceCents - discountCents);
  return {
    tier,
    baseCents: spec.priceCents,
    discountCents,
    totalCents,
    baseUsd: Number((spec.priceCents / 100).toFixed(2)),
    discountUsd: Number((discountCents / 100).toFixed(2)),
    totalUsd: Number((totalCents / 100).toFixed(2)),
    promoCode: clampedPct > 0 ? promoCode : null,
    discountPercent: clampedPct,
  };
}

export interface BackendResult<T = unknown> {
  status: number;
  body: T;
  headers?: Record<string, string>;
}

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

export const SERVER_PROMO_CODES: Record<string, number> = {
  FIT20: 20,
  STRENGTH20: 20,
  AZM20: 20,
  WELCOME20: 20,
  PRO10: 10,
};

export function resolveGeminiModel(): string {
  const raw = (process.env.GEMINI_MODEL ?? '').trim();
  return raw || DEFAULT_GEMINI_MODEL;
}

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeMessages(raw: unknown): {
  messages: ChatTurnInput[];
  tooLong: boolean;
} {
  if (!Array.isArray(raw)) return { messages: [], tooLong: false };
  const cleaned: ChatTurnInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if (
      (role === 'user' || role === 'model') &&
      typeof text === 'string' &&
      text.trim().length > 0
    ) {
      const trimmed = text.trim();
      if (role === 'user' && trimmed.length > ASSISTANT_MAX_INPUT_CHARS) {
        return { messages: [], tooLong: true };
      }
      cleaned.push({
        role,
        text: trimmed.slice(0, ASSISTANT_MAX_INPUT_CHARS),
      });
    }
  }
  return {
    messages: cleaned.slice(-ASSISTANT_MAX_HISTORY_MESSAGES),
    tooLong: false,
  };
}

function extractGroundingSources(
  response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>
): GroundingSource[] {
  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of chunks) {
    const web = (chunk as { web?: { uri?: string; title?: string } }).web;
    if (!web?.uri || !web.uri.startsWith('http')) continue;
    if (seen.has(web.uri)) continue;
    seen.add(web.uri);
    sources.push({
      title: (web.title || web.uri).trim(),
      uri: web.uri,
    });
    if (sources.length >= 6) break;
  }
  return sources;
}

function isTransientGeminiError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeUpstreamGeminiDetail(err: unknown): string {
  let rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown Gemini error');
  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: { message?: unknown; status?: unknown; code?: unknown };
      };
      if (parsed?.error && typeof parsed.error.message === 'string') {
        const statusTag =
          typeof parsed.error.status === 'string' && parsed.error.status
            ? ` (${parsed.error.status})`
            : '';
        rawMessage = `${parsed.error.message}${statusTag}`;
      }
    } catch {
      // Keep original string when not valid JSON
    }
  }
  return rawMessage
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

function extractGeminiSdkStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const candidate =
    (err as { status?: unknown }).status ??
    (err as { statusCode?: unknown }).statusCode ??
    (err as { response?: { status?: unknown } }).response?.status;
  if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 400 && candidate <= 599) {
    return candidate;
  }
  return null;
}

function classifyGeminiError(err: unknown): {
  status: number;
  errorCode: string;
  message: string;
  details: string;
} {
  const details = sanitizeUpstreamGeminiDetail(err);
  const lower = details.toLowerCase();
  const sdkStatus = extractGeminiSdkStatus(err);

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('api key expired') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    sdkStatus === 401 ||
    sdkStatus === 403
  ) {
    return {
      status: sdkStatus === 401 ? 401 : 403,
      errorCode: 'API_KEY_INVALID',
      message: details || 'GEMINI_API_KEY is invalid or lacks permission for Gemini API.',
      details,
    };
  }
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    sdkStatus === 429
  ) {
    return {
      status: 429,
      errorCode: 'RATE_LIMITED',
      message: details || 'Gemini API quota exceeded or rate limit reached.',
      details,
    };
  }
  if (
    lower.includes('not_found') ||
    lower.includes('is not found') ||
    lower.includes('model_not_found') ||
    lower.includes('does not exist') ||
    sdkStatus === 404
  ) {
    return {
      status: 404,
      errorCode: 'MODEL_NOT_FOUND',
      message: details || 'Requested Gemini model was not found or is unsupported.',
      details,
    };
  }
  if (
    lower.includes('invalid_argument') ||
    lower.includes('bad request') ||
    sdkStatus === 400
  ) {
    return {
      status: 400,
      errorCode: 'INVALID_ARGUMENT',
      message: details || 'Invalid request parameters sent to Gemini API.',
      details,
    };
  }
  if (
    lower.includes('etimedout') ||
    lower.includes('timeout') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('enotfound')
  ) {
    return {
      status: 504,
      errorCode: 'UPSTREAM_TIMEOUT',
      message: details || 'Connection to Gemini API timed out or could not be reached.',
      details,
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    sdkStatus === 503
  ) {
    return {
      status: 503,
      errorCode: 'SERVICE_UNAVAILABLE',
      message: details || 'Gemini API service is temporarily unavailable.',
      details,
    };
  }
  return {
    status: sdkStatus ?? 502,
    errorCode: 'UPSTREAM_ERROR',
    message: details || 'Unexpected error returned from Gemini API.',
    details,
  };
}

function parseSemverTuple(version: string | null | undefined): [number, number, number] {
  if (!version) return [0, 0, 0];
  const cleaned = version.trim().replace(/^v/i, '').split(/[-+]/)[0] ?? '';
  const parts = cleaned.split('.');
  const major = Number.parseInt(parts[0] ?? '0', 10);
  const minor = Number.parseInt(parts[1] ?? '0', 10);
  const patch = Number.parseInt(parts[2] ?? '0', 10);
  return [
    Number.isFinite(major) && major > 0 ? major : 0,
    Number.isFinite(minor) && minor > 0 ? minor : 0,
    Number.isFinite(patch) && patch > 0 ? patch : 0,
  ];
}

function compareSemverStrings(
  a: string | null | undefined,
  b: string | null | undefined
): -1 | 0 | 1 {
  const [aMaj, aMin, aPat] = parseSemverTuple(a);
  const [bMaj, bMin, bPat] = parseSemverTuple(b);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

export function isStaleApkUrl(
  url: string | null | undefined,
  minVersion = APP_VERSION
): boolean {
  if (!url) return false;
  const match =
    url.match(/\/releases\/download\/v(\d+\.\d+\.\d+)\//i) ??
    url.match(/\/v(\d+\.\d+\.\d+)\//i);
  const embeddedVersion = match?.[1];
  if (!embeddedVersion) return false;
  return compareSemverStrings(embeddedVersion, minVersion) < 0;
}

export function getConfiguredEnvApkUrl(): string {
  const primary = (process.env.VITE_ANDROID_APK_URL ?? '').trim();
  if (primary && !isStaleApkUrl(primary, APP_VERSION)) return primary;
  const secondary = (process.env.ANDROID_APK_URL ?? '').trim();
  if (secondary && !isStaleApkUrl(secondary, APP_VERSION)) return secondary;
  return '';
}

function findHostedApkPath(rootDir: string): string | null {
  const candidates = [
    path.resolve(rootDir, 'public/downloads/Strength-and-fitness.apk'),
    path.resolve(rootDir, 'dist/downloads/Strength-and-fitness.apk'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore filesystem lookup failures in serverless sandboxes
    }
  }
  return null;
}

export function getApkStatusPayload(rootDir = process.cwd()) {
  const envApkUrl = getConfiguredEnvApkUrl();
  const targetPath = findHostedApkPath(rootDir);
  let sizeBytes: number | null = null;
  if (targetPath) {
    try {
      sizeBytes = fs.statSync(targetPath).size;
    } catch {
      sizeBytes = null;
    }
  }
  const resolvedUrl =
    envApkUrl ||
    (targetPath ? '/downloads/Strength-and-fitness.apk' : '') ||
    DEFAULT_ANDROID_APK_URL;
  return {
    available: Boolean(resolvedUrl),
    url: resolvedUrl || null,
    sizeBytes,
  };
}

export function getAppVersionPayload(rootDir = process.cwd()) {
  const envApkUrl = getConfiguredEnvApkUrl();
  const targetPath = findHostedApkPath(rootDir);
  let apkSizeBytes: number | null = null;
  if (targetPath) {
    try {
      apkSizeBytes = fs.statSync(targetPath).size;
    } catch {
      apkSizeBytes = null;
    }
  }
  const resolvedUrl =
    envApkUrl ||
    (targetPath ? '/downloads/Strength-and-fitness.apk' : '') ||
    DEFAULT_ANDROID_APK_URL;
  const apkAvailable = Boolean(resolvedUrl);
  const apkVersion =
    envApkUrl || targetPath ? APP_VERSION : DEFAULT_ANDROID_APK_VERSION;

  return {
    version: APP_VERSION,
    buildCode: APP_BUILD_CODE,
    releasedAt: APP_RELEASE_DATE,
    appName: 'Strength and fitness',
    apkAvailable,
    apkUrl: resolvedUrl || null,
    apkVersion: apkAvailable ? apkVersion : null,
    apkSizeBytes,
    highlights: APP_RELEASE_HIGHLIGHTS,
  };
}

export function getStripeSecretKey(): string {
  const raw = (process.env.STRIPE_SECRET_KEY ?? '').trim();
  return raw.startsWith('sk_') ? raw : '';
}

export function parsePaidTier(raw: unknown): PaidPlanTier | null {
  return raw === 'pro_monthly' ||
    raw === 'pro_annual' ||
    raw === 'coach_monthly'
    ? raw
    : null;
}

export function parsePaymentMethod(raw: unknown): PaymentMethodId {
  if (raw === 'wallet' || raw === 'instant') return raw;
  return 'card';
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getFreeSubscriptionCodeSet(): Set<string> {
  const raw = (process.env.FREE_SUBSCRIPTION_CODES ?? '').trim();
  const set = new Set<string>();
  if (!raw) return set;
  for (const token of raw.split(/[\s,;]+/)) {
    const clean = token
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24);
    if (clean.length >= MIN_FREE_ACCESS_CODE_LENGTH) {
      set.add(clean);
    }
  }
  return set;
}

export function isEnvFreeSubscriptionCode(cleanCode: string): boolean {
  if (cleanCode.length < MIN_FREE_ACCESS_CODE_LENGTH) return false;
  let matched = false;
  for (const secretCode of getFreeSubscriptionCodeSet()) {
    if (timingSafeEqualString(cleanCode, secretCode)) {
      matched = true;
    }
  }
  return matched;
}

export function normalizePromoCode(raw: unknown): {
  code: string;
  discountPercent: number;
  valid: boolean;
  isEnvFreeCode: boolean;
} {
  if (typeof raw !== 'string') {
    return { code: '', discountPercent: 0, valid: false, isEnvFreeCode: false };
  }
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  if (!clean) {
    return { code: '', discountPercent: 0, valid: false, isEnvFreeCode: false };
  }
  if (isEnvFreeSubscriptionCode(clean)) {
    return {
      code: clean,
      discountPercent: 100,
      valid: true,
      isEnvFreeCode: true,
    };
  }
  const pct = SERVER_PROMO_CODES[clean] ?? 0;
  return {
    code: clean,
    discountPercent: pct,
    valid: pct > 0,
    isEnvFreeCode: false,
  };
}

export function getPaymentsConfigPayload() {
  const stripeConfigured = Boolean(getStripeSecretKey());
  const paymentLinkConfigured = Boolean(
    (process.env.VITE_STRIPE_MONTHLY_URL ?? '').trim() ||
      (process.env.VITE_STRIPE_ANNUAL_URL ?? '').trim()
  );
  const missingEnvVars: string[] = [];
  if (!stripeConfigured) {
    missingEnvVars.push('STRIPE_SECRET_KEY');
  }
  return {
    stripeConfigured,
    paymentLinkConfigured,
    availableMethods: ['card', 'wallet', 'instant'] as PaymentMethodId[],
    ...(missingEnvVars.length > 0 ? { missingEnvVars } : {}),
  };
}

export async function validatePromoPayload(
  rawBody: unknown,
  deps: PaymentBackendDeps = {},
  context?: { uid?: string | null; lockoutKey?: string }
): Promise<
  BackendResult<{
    valid?: boolean;
    code?: string;
    discountPercent?: number;
    orderSummary?: OrderSummaryBreakdown;
    reason?: string;
    errorCode?: string;
    retryAfterSec?: number;
    error?: string;
  }>
> {
  const lockoutKey = context?.lockoutKey || (context?.uid ? `uid:${context.uid}` : 'ip:unknown');
  if (deps.getPromoLockoutStatus) {
    const lock = await deps.getPromoLockoutStatus(lockoutKey);
    if (lock.locked) {
      return {
        status: 429,
        headers: { 'Retry-After': String(lock.retryAfterSec) },
        body: {
          errorCode: 'PROMO_LOCKED_OUT',
          retryAfterSec: lock.retryAfterSec,
          error:
            'Too many invalid code attempts. Please wait 15 minutes before trying again.',
        },
      };
    }
  }

  const body = (rawBody ?? {}) as { planTier?: unknown; promoCode?: unknown };
  const tier = parsePaidTier(body.planTier);
  if (!tier) {
    return { status: 400, body: { error: 'Invalid plan tier.' } };
  }

  const promo = normalizePromoCode(body.promoCode);
  let valid = promo.valid;
  let discountPercent = promo.discountPercent;
  let reason: string | undefined;

  if (promo.isEnvFreeCode && deps.validateFreeCodeInDb) {
    const dbCheck = await deps.validateFreeCodeInDb({
      code: promo.code,
      tier,
      uid: context?.uid,
      envFreeCodeMatched: true,
    });
    valid = dbCheck.valid;
    discountPercent = dbCheck.valid ? 100 : 0;
    reason = dbCheck.reason;
  } else if (
    !valid &&
    promo.code.length >= MIN_FREE_ACCESS_CODE_LENGTH &&
    deps.validateFreeCodeInDb
  ) {
    const dbCheck = await deps.validateFreeCodeInDb({
      code: promo.code,
      tier,
      uid: context?.uid,
      envFreeCodeMatched: false,
    });
    if (dbCheck.valid) {
      valid = true;
      discountPercent = 100;
    } else {
      reason = dbCheck.reason;
    }
  } else if (!valid && promo.code.length > 0 && promo.code.length < MIN_FREE_ACCESS_CODE_LENGTH) {
    reason = 'MIN_LENGTH_10';
  }

  if (promo.code) {
    if (valid) {
      await deps.clearPromoInvalidAttempts?.(lockoutKey);
    } else if (deps.recordPromoInvalidAttempt) {
      const attemptRes = await deps.recordPromoInvalidAttempt(lockoutKey);
      if (attemptRes.lockedNow) {
        return {
          status: 429,
          headers: { 'Retry-After': String(attemptRes.retryAfterSec) },
          body: {
            errorCode: 'PROMO_LOCKED_OUT',
            retryAfterSec: attemptRes.retryAfterSec,
            error:
              'Too many invalid code attempts. Temporarily locked for 15 minutes.',
          },
        };
      }
    }
  }

  const orderSummary = computeOrderSummary(
    tier,
    discountPercent,
    valid ? promo.code : null
  );
  return {
    status: 200,
    body: {
      valid,
      code: promo.code,
      discountPercent,
      orderSummary,
      ...(reason && !valid ? { reason } : {}),
    },
  };
}

function buildReceiptId(prefix = 'SF'): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function resolveSafeBaseUrl(
  hostHeader: string | null | undefined,
  protoHeader: string | null | undefined,
  fallbackPort = 3000
): string {
  const configured = (process.env.APP_URL ?? '').trim();
  if (configured && configured !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const isLocal =
          parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
        if (!isLocal && parsed.protocol === 'http:') {
          parsed.protocol = 'https:';
        }
        return parsed.origin;
      }
    } catch {
      // Fallback to verified request host below
    }
  }
  const firstHost = (hostHeader ?? '').split(',')[0].trim();
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(firstHost)
    ? firstHost
    : `localhost:${fallbackPort}`;
  const isLocalHost =
    safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1');
  const rawProto = (protoHeader ?? '').split(',')[0].trim().toLowerCase();
  const proto = isLocalHost
    ? rawProto === 'https'
      ? 'https'
      : 'http'
    : 'https';
  return `${proto}://${safeHost}`;
}

export async function createCheckoutSessionPayload(
  rawBody: unknown,
  baseUrl: string,
  auth: AuthUserContext | null | undefined,
  deps: PaymentBackendDeps = {}
): Promise<
  BackendResult<{
    mode?: 'stripe' | 'direct';
    checkoutUrl?: string;
    sessionId?: string;
    subscription?: SubscriptionRecord;
    orderSummary?: OrderSummaryBreakdown;
    errorCode?: string;
    missingEnvVar?: string;
    error?: string;
  }>
> {
  if (!auth?.uid) {
    return {
      status: 401,
      body: {
        errorCode: 'AUTH_REQUIRED',
        error: 'Authentication required. Please sign in with your Google account.',
      },
    };
  }

  const body = (rawBody ?? {}) as {
    planTier?: unknown;
    paymentMethod?: unknown;
    billingEmail?: unknown;
    promoCode?: unknown;
  };

  const tier = parsePaidTier(body.planTier);
  if (!tier) {
    return {
      status: 400,
      body: { error: 'Invalid subscription plan selected.' },
    };
  }

  const paymentMethod = parsePaymentMethod(body.paymentMethod);
  let billingEmail: string | undefined = auth.email || undefined;
  if (
    typeof body.billingEmail === 'string' &&
    body.billingEmail.trim().length > 0
  ) {
    const cleanedEmail = body.billingEmail.trim().slice(0, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      return {
        status: 400,
        body: { error: 'Please enter a valid billing email address.' },
      };
    }
    billingEmail = cleanedEmail;
  }

  const promo = normalizePromoCode(body.promoCode);
  let isDbFreeCode = false;
  if (
    !promo.valid &&
    promo.code.length >= MIN_FREE_ACCESS_CODE_LENGTH &&
    deps.validateFreeCodeInDb
  ) {
    const dbCheck = await deps.validateFreeCodeInDb({
      code: promo.code,
      tier,
      uid: auth.uid,
      envFreeCodeMatched: false,
    });
    if (dbCheck.valid) {
      isDbFreeCode = true;
    }
  }

  const isFreeAccessCode = promo.isEnvFreeCode || isDbFreeCode;

  // 1) Server-enforced 100% Free Access Code redemption (written only via Admin SDK)
  if (isFreeAccessCode) {
    if (!deps.redeemFreeAccessCode) {
      return {
        status: 503,
        body: {
          errorCode: 'FIREBASE_ADMIN_UNCONFIGURED',
          missingEnvVar: 'FIREBASE_SERVICE_ACCOUNT',
          error:
            'Server database credentials are required to redeem free access codes.',
        },
      };
    }
    const spec = PLAN_CATALOG[tier];
    const redeemed = await deps.redeemFreeAccessCode({
      uid: auth.uid,
      code: promo.code,
      tier,
      billingCycle: spec.billingCycle,
      intervalDays: spec.intervalDays,
      billingEmail,
      receiptId: buildReceiptId('FREE'),
      envFreeCodeMatched: promo.isEnvFreeCode,
    });
    if (redeemed.ok === false) {
      return {
        status: redeemed.status,
        body: {
          errorCode: redeemed.errorCode,
          ...(redeemed.missingEnvVar ? { missingEnvVar: redeemed.missingEnvVar } : {}),
          error: redeemed.error,
        },
      };
    }
    const orderSummary = computeOrderSummary(tier, 100, promo.code);
    return {
      status: 200,
      body: {
        mode: 'direct',
        subscription: redeemed.subscription,
        orderSummary,
      },
    };
  }

  // 2) Single-use 1-month trial per UID enforced via Firestore transaction + trialUsedAt
  if (paymentMethod === 'instant') {
    if (!deps.activateOneTimeTrial) {
      return {
        status: 503,
        body: {
          errorCode: 'FIREBASE_ADMIN_UNCONFIGURED',
          missingEnvVar: 'FIREBASE_SERVICE_ACCOUNT',
          error: 'Server database credentials are required to activate trials.',
        },
      };
    }
    const effectiveTier: 'pro_monthly' | 'coach_monthly' =
      tier === 'coach_monthly' ? 'coach_monthly' : 'pro_monthly';
    const trialRes = await deps.activateOneTimeTrial({
      uid: auth.uid,
      tier: effectiveTier,
      billingEmail,
      receiptId: buildReceiptId(
        effectiveTier === 'coach_monthly' ? 'COACHTRIAL' : 'TRIAL'
      ),
    });
    if (trialRes.ok === false) {
      return {
        status: trialRes.status,
        body: {
          errorCode: trialRes.errorCode,
          ...(trialRes.missingEnvVar ? { missingEnvVar: trialRes.missingEnvVar } : {}),
          error: trialRes.error,
        },
      };
    }
    const effectiveSummary: OrderSummaryBreakdown = {
      tier: effectiveTier,
      baseCents: 0,
      discountCents: 0,
      totalCents: 0,
      baseUsd: 0,
      discountUsd: 0,
      totalUsd: 0,
      promoCode: null,
      discountPercent: 0,
    };
    return {
      status: 200,
      body: {
        mode: 'direct',
        subscription: trialRes.subscription,
        orderSummary: effectiveSummary,
      },
    };
  }

  // 3) Paid Stripe Checkout ONLY (no client/fallback bypass)
  const orderSummary = computeOrderSummary(
    tier,
    promo.discountPercent,
    promo.valid ? promo.code : null
  );
  const spec = PLAN_CATALOG[tier];
  const stripeSecret = getStripeSecretKey();
  if (!stripeSecret) {
    return {
      status: 503,
      body: {
        errorCode: 'MISSING_ENV_VAR',
        missingEnvVar: 'STRIPE_SECRET_KEY',
        error:
          'Missing required server environment variable: STRIPE_SECRET_KEY. Please configure STRIPE_SECRET_KEY in Vercel Environment Variables.',
      },
    };
  }

  try {
    const params = new URLSearchParams();
    params.set('mode', 'subscription');
    params.set(
      'success_url',
      `${baseUrl}/?payment=success&session_id={CHECKOUT_SESSION_ID}`
    );
    params.set('cancel_url', `${baseUrl}/?payment=cancelled`);
    params.set('client_reference_id', auth.uid);
    params.set('metadata[uid]', auth.uid);
    params.set('metadata[planTier]', tier);
    params.set('subscription_data[metadata][uid]', auth.uid);
    params.set('subscription_data[metadata][planTier]', tier);
    if (orderSummary.promoCode) {
      params.set('metadata[promoCode]', orderSummary.promoCode);
      params.set('subscription_data[metadata][promoCode]', orderSummary.promoCode);
    }
    if (billingEmail) {
      params.set('customer_email', billingEmail);
    }

    const priceId =
      tier === 'pro_annual'
        ? (process.env.STRIPE_PRICE_ANNUAL ?? '').trim()
        : tier === 'coach_monthly'
        ? (process.env.STRIPE_PRICE_COACH_MONTHLY ?? '').trim()
        : (process.env.STRIPE_PRICE_MONTHLY ?? '').trim();

    if (priceId && !orderSummary.promoCode) {
      params.set('line_items[0][price]', priceId);
      params.set('line_items[0][quantity]', '1');
    } else {
      params.set('line_items[0][quantity]', '1');
      params.set('line_items[0][price_data][currency]', 'usd');
      params.set(
        'line_items[0][price_data][unit_amount]',
        String(orderSummary.totalCents)
      );
      params.set(
        'line_items[0][price_data][recurring][interval]',
        spec.billingCycle === 'annual' ? 'year' : 'month'
      );
      params.set(
        'line_items[0][price_data][product_data][name]',
        tier === 'pro_annual'
          ? 'Strength and fitness Pro (Annual)'
          : tier === 'coach_monthly'
          ? 'Strength and fitness Coach Pro (Monthly)'
          : 'Strength and fitness Pro (Monthly)'
      );
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const rawStripeText = await stripeRes.text();
    let sessionData: {
      id?: string;
      url?: string;
      error?: { message?: string };
    } = {};
    try {
      sessionData = rawStripeText
        ? (JSON.parse(rawStripeText) as typeof sessionData)
        : {};
    } catch {
      sessionData = {};
    }

    if (!stripeRes.ok || !sessionData.url || !sessionData.id) {
      return {
        status: 502,
        body: {
          error:
            sessionData.error?.message ||
            'Unable to initialize secure payment checkout right now.',
        },
      };
    }

    return {
      status: 200,
      body: {
        mode: 'stripe',
        checkoutUrl: sessionData.url,
        sessionId: sessionData.id,
        orderSummary,
      },
    };
  } catch {
    return {
      status: 502,
      body: {
        error: 'Payment service temporarily unreachable. Please try again.',
      },
    };
  }
}

export async function verifyStripeSessionPayload(
  rawBody: unknown,
  auth: AuthUserContext | null | undefined,
  deps: PaymentBackendDeps = {}
): Promise<
  BackendResult<{
    verified?: boolean;
    subscription?: SubscriptionRecord;
    errorCode?: string;
    missingEnvVar?: string;
    error?: string;
  }>
> {
  if (!auth?.uid) {
    return {
      status: 401,
      body: {
        errorCode: 'AUTH_REQUIRED',
        error: 'Authentication required to verify checkout session.',
      },
    };
  }

  const body = (rawBody ?? {}) as { sessionId?: unknown };
  const sessionId =
    typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  if (!/^cs_(test|live)_[a-zA-Z0-9]{10,120}$/.test(sessionId)) {
    return {
      status: 400,
      body: {
        errorCode: 'INVALID_SESSION_ID',
        error: 'Invalid checkout session identifier.',
      },
    };
  }

  const stripeSecret = getStripeSecretKey();
  if (!stripeSecret) {
    return {
      status: 503,
      body: {
        errorCode: 'MISSING_ENV_VAR',
        missingEnvVar: 'STRIPE_SECRET_KEY',
        error:
          'Missing required server environment variable: STRIPE_SECRET_KEY. Please configure STRIPE_SECRET_KEY in Vercel Environment Variables.',
      },
    };
  }

  try {
    const stripeRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: {
          Authorization: `Bearer ${stripeSecret}`,
        },
      }
    );

    const rawVerifyText = await stripeRes.text();
    let session: {
      id?: string;
      status?: string;
      payment_status?: string;
      amount_total?: number;
      client_reference_id?: string | null;
      customer?: string | null;
      subscription?: string | null;
      customer_details?: { email?: string };
      metadata?: { uid?: string; planTier?: string; promoCode?: string };
    } = {};
    try {
      session = rawVerifyText
        ? (JSON.parse(rawVerifyText) as typeof session)
        : {};
    } catch {
      session = {};
    }

    if (!stripeRes.ok || !session.id) {
      return {
        status: 502,
        body: { error: 'Unable to verify payment session.' },
      };
    }

    const sessionOwnerUid =
      (session.client_reference_id || session.metadata?.uid || '').trim();
    if (!sessionOwnerUid || sessionOwnerUid !== auth.uid) {
      return {
        status: 403,
        body: {
          errorCode: 'SESSION_USER_MISMATCH',
          error: 'This payment session does not belong to the signed-in account.',
        },
      };
    }

    const paid =
      session.payment_status === 'paid' || session.status === 'complete';
    if (!paid) {
      return { status: 200, body: { verified: false } };
    }

    const tier = parsePaidTier(session.metadata?.planTier) ?? 'pro_monthly';
    const spec = PLAN_CATALOG[tier];
    const now = Date.now();
    const amountPaidUsd =
      typeof session.amount_total === 'number' && session.amount_total >= 0
        ? Number((session.amount_total / 100).toFixed(2))
        : spec.priceUsd;

    const subscription: SubscriptionRecord = {
      tier,
      status: 'active',
      billingCycle: spec.billingCycle,
      activatedAt: now,
      nextBillingAt: now + spec.intervalDays * 86_400_000,
      amountPaidUsd,
      currency: 'USD',
      paymentMethodLabel: 'Stripe Checkout',
      receiptId: `STR-${session.id.slice(-8).toUpperCase()}`,
      ...(session.customer_details?.email
        ? { billingEmail: session.customer_details.email }
        : {}),
      ...(session.metadata?.promoCode
        ? { promoCode: session.metadata.promoCode }
        : {}),
    };

    if (deps.saveStripeSubscription) {
      const saved = await deps.saveStripeSubscription({
        uid: auth.uid,
        subscription,
        stripeCustomerId:
          typeof session.customer === 'string' ? session.customer : undefined,
        stripeSubscriptionId:
          typeof session.subscription === 'string'
            ? session.subscription
            : undefined,
        stripeSessionId: session.id,
      });
      if (saved.ok === false) {
        return {
          status: saved.status,
          body: {
            errorCode: saved.errorCode,
            ...(saved.missingEnvVar ? { missingEnvVar: saved.missingEnvVar } : {}),
            error: saved.error,
          },
        };
      }
      return { status: 200, body: { verified: true, subscription: saved.subscription } };
    }

    return { status: 200, body: { verified: true, subscription } };
  } catch {
    return {
      status: 502,
      body: { error: 'Payment verification failed. Please retry.' },
    };
  }
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  webhookSecret: string,
  toleranceSeconds = 300
): boolean {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(',');
  let timestamp = 0;
  const signatures: string[] = [];
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 't') {
      const parsedTs = Number(val);
      if (Number.isFinite(parsedTs)) timestamp = parsedTs;
    } else if (key === 'v1' && /^[0-9a-f]{64}$/i.test(val)) {
      signatures.push(val.toLowerCase());
    }
  }
  if (!timestamp || signatures.length === 0) return false;
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  if (ageSeconds > toleranceSeconds) return false;

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');

  return signatures.some((sig) => timingSafeEqualString(sig, expected));
}

export async function processStripeWebhookPayload(
  rawBody: string,
  signatureHeader: string | null | undefined,
  deps: PaymentBackendDeps
): Promise<
  BackendResult<{
    received?: boolean;
    eventType?: string;
    handled?: boolean;
    errorCode?: string;
    error?: string;
  }>
> {
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET ?? '').trim();
  if (!webhookSecret) {
    return {
      status: 503,
      body: {
        errorCode: 'MISSING_ENV_VAR',
        error: 'STRIPE_WEBHOOK_SECRET is not configured.',
      },
    };
  }

  if (!verifyStripeWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
    return {
      status: 400,
      body: {
        errorCode: 'INVALID_STRIPE_SIGNATURE',
        error: 'Invalid Stripe webhook signature.',
      },
    };
  }

  let event: {
    type?: string;
    data?: { object?: Record<string, unknown> };
  };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return {
      status: 400,
      body: { errorCode: 'INVALID_JSON', error: 'Malformed Stripe webhook JSON.' },
    };
  }

  const eventType = event.type ?? '';
  const obj = event.data?.object ?? {};

  if (eventType === 'checkout.session.completed') {
    const paymentStatus = String(obj.payment_status ?? '');
    const status = String(obj.status ?? '');
    if (paymentStatus !== 'paid' && status !== 'complete') {
      return { status: 200, body: { received: true, eventType, handled: false } };
    }
    const metadata = (obj.metadata ?? {}) as Record<string, unknown>;
    const uid =
      (typeof obj.client_reference_id === 'string' && obj.client_reference_id) ||
      (typeof metadata.uid === 'string' ? metadata.uid : '');
    if (!uid || !deps.saveStripeSubscription) {
      return { status: 200, body: { received: true, eventType, handled: false } };
    }
    const tier = parsePaidTier(metadata.planTier) ?? 'pro_monthly';
    const spec = PLAN_CATALOG[tier];
    const now = Date.now();
    const amountTotal =
      typeof obj.amount_total === 'number' && obj.amount_total >= 0
        ? Number((obj.amount_total / 100).toFixed(2))
        : spec.priceUsd;
    const customerDetails = (obj.customer_details ?? {}) as { email?: string };
    const sessionId = typeof obj.id === 'string' ? obj.id : 'WEBHOOK';
    const subscription: SubscriptionRecord = {
      tier,
      status: 'active',
      billingCycle: spec.billingCycle,
      activatedAt: now,
      nextBillingAt: now + spec.intervalDays * 86_400_000,
      amountPaidUsd: amountTotal,
      currency: 'USD',
      paymentMethodLabel: 'Stripe Checkout',
      receiptId: `STR-${sessionId.slice(-8).toUpperCase()}`,
      ...(typeof customerDetails.email === 'string'
        ? { billingEmail: customerDetails.email }
        : {}),
      ...(typeof metadata.promoCode === 'string'
        ? { promoCode: metadata.promoCode }
        : {}),
    };
    const res = await deps.saveStripeSubscription({
      uid,
      subscription,
      stripeCustomerId:
        typeof obj.customer === 'string' ? obj.customer : undefined,
      stripeSubscriptionId:
        typeof obj.subscription === 'string' ? obj.subscription : undefined,
      stripeSessionId: sessionId,
    });
    if (res.ok === false) {
      return {
        status: res.status,
        body: { errorCode: res.errorCode, error: res.error },
      };
    }
    return { status: 200, body: { received: true, eventType, handled: true } };
  }

  if (eventType === 'invoice.paid') {
    const parentSubMeta = (
      (obj.parent as { subscription_details?: { metadata?: Record<string, unknown> } })
        ?.subscription_details?.metadata ??
      (obj.subscription_details as { metadata?: Record<string, unknown> })?.metadata ??
      (obj.metadata as Record<string, unknown>) ??
      {}
    );
    const customerId = typeof obj.customer === 'string' ? obj.customer : '';
    const uid =
      (typeof parentSubMeta.uid === 'string' && parentSubMeta.uid) ||
      (customerId && deps.findUidByStripeCustomerId
        ? await deps.findUidByStripeCustomerId(customerId)
        : null);
    if (!uid || !deps.saveStripeSubscription) {
      return { status: 200, body: { received: true, eventType, handled: false } };
    }
    const tier = parsePaidTier(parentSubMeta.planTier) ?? 'pro_monthly';
    const spec = PLAN_CATALOG[tier];
    const now = Date.now();
    const lines = ((obj.lines as { data?: Array<{ period?: { end?: number } }> })?.data ?? []);
    const periodEndSec = lines[0]?.period?.end;
    const nextBillingAt =
      typeof periodEndSec === 'number' && periodEndSec > 0
        ? periodEndSec * 1000
        : now + spec.intervalDays * 86_400_000;
    const amountPaidUsd =
      typeof obj.amount_paid === 'number' && obj.amount_paid >= 0
        ? Number((obj.amount_paid / 100).toFixed(2))
        : spec.priceUsd;
    const invoiceId = typeof obj.id === 'string' ? obj.id : 'INVOICE';
    const subscription: SubscriptionRecord = {
      tier,
      status: 'active',
      billingCycle: spec.billingCycle,
      activatedAt: now,
      nextBillingAt,
      amountPaidUsd,
      currency: 'USD',
      paymentMethodLabel: 'Stripe Checkout',
      receiptId: `INV-${invoiceId.slice(-8).toUpperCase()}`,
      ...(typeof obj.customer_email === 'string'
        ? { billingEmail: obj.customer_email }
        : {}),
    };
    const res = await deps.saveStripeSubscription({
      uid,
      subscription,
      stripeCustomerId: customerId || undefined,
      stripeSubscriptionId:
        typeof obj.subscription === 'string' ? obj.subscription : undefined,
    });
    if (res.ok === false) {
      return {
        status: res.status,
        body: { errorCode: res.errorCode, error: res.error },
      };
    }
    return { status: 200, body: { received: true, eventType, handled: true } };
  }

  if (eventType === 'customer.subscription.deleted') {
    const metadata = (obj.metadata ?? {}) as Record<string, unknown>;
    const customerId = typeof obj.customer === 'string' ? obj.customer : '';
    const uid =
      (typeof metadata.uid === 'string' && metadata.uid) ||
      (customerId && deps.findUidByStripeCustomerId
        ? await deps.findUidByStripeCustomerId(customerId)
        : null);
    if (!uid || !deps.cancelUserSubscription) {
      return { status: 200, body: { received: true, eventType, handled: false } };
    }
    const res = await deps.cancelUserSubscription(uid);
    if (res.ok === false) {
      return {
        status: res.status,
        body: { errorCode: res.errorCode, error: res.error },
      };
    }
    return { status: 200, body: { received: true, eventType, handled: true } };
  }

  return { status: 200, body: { received: true, eventType, handled: false } };
}

export function createSupportTicketPayload(rawBody: unknown): BackendResult<{
  ticketId?: string;
  receivedAt?: number;
  appVersion?: string;
  developerEmail?: string;
  error?: string;
}> {
  const body = (rawBody ?? {}) as {
    senderName?: unknown;
    contactEmail?: unknown;
    category?: unknown;
    subject?: unknown;
    message?: unknown;
    appVersion?: unknown;
  };

  const cleanSingleLine = (val: unknown, maxLen: number) =>
    typeof val === 'string'
      ? val.replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, maxLen)
      : '';
  const senderName = cleanSingleLine(body.senderName, 80);
  const contactEmail = cleanSingleLine(body.contactEmail, 254);
  const category =
    body.category === 'bug' ||
    body.category === 'billing' ||
    body.category === 'code' ||
    body.category === 'other'
      ? body.category
      : null;
  const subject = cleanSingleLine(body.subject, 120);
  const message =
    typeof body.message === 'string'
      ? body.message.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, ' ').trim().slice(0, 1500)
      : '';
  const appVersion = cleanSingleLine(body.appVersion, 24) || APP_VERSION;

  if (!senderName) {
    return { status: 400, body: { error: 'Please enter your name.' } };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return {
      status: 400,
      body: { error: 'Please enter a valid contact email address.' },
    };
  }
  if (!category) {
    return { status: 400, body: { error: 'Invalid support category.' } };
  }
  if (subject.length < 2) {
    return { status: 400, body: { error: 'Please enter a brief subject.' } };
  }
  if (message.length < 5) {
    return {
      status: 400,
      body: {
        error: 'Please describe the issue or request (at least 5 characters).',
      },
    };
  }

  const ticketId = `SUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  return {
    status: 200,
    body: {
      ticketId,
      receivedAt: Date.now(),
      appVersion,
      developerEmail:
        (process.env.SUPPORT_EMAIL ?? '').trim() ||
        'support@strengthandfitness.app',
    },
  };
}

export async function generateAssistantChatPayload(
  rawBody: unknown,
  auth: AuthUserContext | null | undefined,
  deps: AssistantQuotaDeps = {}
): Promise<
  BackendResult<{
    reply?: string;
    sources?: GroundingSource[];
    webSearchFallback?: boolean;
    quota?: {
      used: number;
      limit: number;
      remaining: number;
      resetAtIso: string;
    };
    model?: string;
    details?: string;
    errorCode?: string;
    missingEnvVar?: string;
    error?: string;
  }>
> {
  if (!auth?.uid) {
    return {
      status: 401,
      body: {
        errorCode: 'AUTH_REQUIRED',
        error: 'Authentication required. Please sign in to use the Smart Assistant.',
      },
    };
  }

  const body = (rawBody ?? {}) as {
    messages?: unknown;
    prompt?: unknown;
    message?: unknown;
    lang?: unknown;
    useWebSearch?: unknown;
  };
  const parsedMsgs = sanitizeMessages(body.messages);
  if (parsedMsgs.tooLong) {
    return {
      status: 400,
      body: {
        errorCode: 'MESSAGE_TOO_LONG',
        error: `Message exceeds maximum length of ${ASSISTANT_MAX_INPUT_CHARS} characters.`,
      },
    };
  }

  let messages = parsedMsgs.messages;
  if (messages.length === 0) {
    const rawFallback =
      typeof body.prompt === 'string'
        ? body.prompt.trim()
        : typeof body.message === 'string'
        ? body.message.trim()
        : '';
    if (rawFallback.length > ASSISTANT_MAX_INPUT_CHARS) {
      return {
        status: 400,
        body: {
          errorCode: 'MESSAGE_TOO_LONG',
          error: `Message exceeds maximum length of ${ASSISTANT_MAX_INPUT_CHARS} characters.`,
        },
      };
    }
    if (rawFallback) {
      messages = [{ role: 'user', text: rawFallback }];
    }
  }
  if (messages.length === 0 || messages[messages.length - 1]?.role !== 'user') {
    return {
      status: 400,
      body: {
        errorCode: 'INVALID_REQUEST',
        error: 'A non-empty user message is required.',
      },
    };
  }

  let ai: GoogleGenAI | null = null;
  try {
    ai = createGeminiClient();
  } catch (initErr) {
    console.error('[api/assistant/chat] Failed to initialize GoogleGenAI client:', initErr);
    ai = null;
  }
  if (!ai) {
    return {
      status: 503,
      body: {
        errorCode: 'MISSING_API_KEY',
        missingEnvVar: 'GEMINI_API_KEY',
        error:
          'Missing required server environment variable: GEMINI_API_KEY. Please configure GEMINI_API_KEY in Vercel Environment Variables.',
      },
    };
  }

  const lang = body.lang === 'en' ? 'en' : 'ar';

  let quotaInfo:
    | { used: number; limit: number; remaining: number; resetAtIso: string }
    | undefined;
  if (deps.consumeQuota) {
    const isPro = deps.isUserActivePro
      ? await deps.isUserActivePro(auth.uid)
      : false;
    const dailyLimit = isPro
      ? ASSISTANT_DAILY_QUOTA_PRO
      : ASSISTANT_DAILY_QUOTA_FREE;
    const quota = await deps.consumeQuota({
      uid: auth.uid,
      limit: dailyLimit,
    });
    quotaInfo = {
      used: quota.used,
      limit: quota.limit,
      remaining: quota.remaining,
      resetAtIso: quota.resetAtIso,
    };
    if (!quota.allowed) {
      return {
        status: 429,
        headers: { 'Retry-After': '3600' },
        body: {
          errorCode: 'DAILY_QUOTA_EXCEEDED',
          quota: quotaInfo,
          error:
            lang === 'ar'
              ? `بلغت الحد اليومي للرسائل (${quota.limit} رسالة/يوم). يُعاد ضبط الرصيد يومياً، ويمكن لباقة Pro رفع الحد إلى ${ASSISTANT_DAILY_QUOTA_PRO} رسالة.`
              : `Daily Smart Assistant limit reached (${quota.limit} messages/day). Quota resets daily, and Pro raises your limit to ${ASSISTANT_DAILY_QUOTA_PRO}/day.`,
        },
      };
    }
  }

  const useWebSearch = body.useWebSearch === true;
  const model = resolveGeminiModel();
  const supportsThinkingLevel = /^gemini-[34]/i.test(model);

  const systemInstruction =
    lang === 'ar'
      ? [
          'أنت المساعد الذكي المتخصص لتطبيق "Strength and fitness".',
          'نطاقك حصري ومحدود بموضوعات اللياقة البدنية وتدريبات القوة والكارديو، التمارين المنزلية وتصحيح الأداء، برامج التنحيف وإعادة التأهيل الآمن للديسك والإصابات، التغذية وحساب السعرات والماكروز والوصفات الصحية، الاستشفاء والنوم، تتبع الساعة الذكية والركض عبر GPS، والمساعدة في استخدام ميزات وإعدادات واشتراكات ودعم تطبيق Strength and fitness.',
          'إذا طرح المستخدم سؤالاً خارج هذا النطاق (مثل البرمجة، السياسة، الأعمال المالية، الفروض المدرسية، كتابة الأكواد، أو الدردشة العامة غير المرتبطة باللياقة والتغذية والتطبيق)، اعتذر بلباقة وباختصار وأوضح أنك مخصص لمساعدة المستخدمين في اللياقة والتغذية والوصفات واستخدام التطبيق فقط.',
          'أجب بلغة المستخدم نفسها بنقاط واضحة وعملية دون حشو.',
          'في الحالات الطبية أو الإصابات أو الأمراض المزمنة، قدّم إرشاداً آمناً فقط وانصح دائماً بمراجعة الطبيب المختص قبل البدء أو التعديل.',
        ].join(' ')
      : [
          'You are the dedicated Fitness, Nutrition & App Assistant for "Strength and fitness".',
          'Your scope is strictly limited to strength & fitness training, home workouts, exercise form, healthy & chronic-condition weight-loss guidance, safe disc/injury rehab training, nutrition, calorie/macro calculations, healthy recipes, recovery, smartwatch/GPS running, and Strength and fitness app support.',
          'If a user asks about unrelated topics (such as programming, politics, school homework, finance, legal advice, or general off-topic chat), politely decline in one or two sentences and offer to help with workouts, nutrition, recipes, or app questions instead.',
          'Reply concisely in the user’s language using practical bullet points when helpful.',
          'For medical conditions, injuries, or chronic illnesses, provide cautious general fitness guidance only and advise consulting a qualified physician before training.',
        ].join(' ');

  try {
    const contents = messages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    const invokeModel = async (withSearch: boolean) => {
      const retryDelays = withSearch ? [] : [350];
      let lastErr: unknown = null;
      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          return await ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction,
              ...(supportsThinkingLevel
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              ...(withSearch ? { tools: [{ googleSearch: {} }] } : {}),
            },
          });
        } catch (err) {
          lastErr = err;
          if (attempt < retryDelays.length && isTransientGeminiError(err)) {
            await sleep(retryDelays[attempt]);
            continue;
          }
          throw err;
        }
      }
      throw lastErr ?? new Error('Assistant generation failed.');
    };

    let response: Awaited<
      ReturnType<GoogleGenAI['models']['generateContent']>
    >;
    let usedWebSearch = useWebSearch;
    let webSearchFallback = false;

    if (useWebSearch) {
      try {
        response = await invokeModel(true);
      } catch (searchErr) {
        const classifiedSearchErr = classifyGeminiError(searchErr);
        console.error('[api/assistant/chat] Google Gemini SDK Search Error:', {
          model,
          uid: auth.uid,
          errorCode: classifiedSearchErr.errorCode,
          details: classifiedSearchErr.details,
          err: searchErr,
        });
        if (
          classifiedSearchErr.errorCode === 'API_KEY_INVALID' ||
          classifiedSearchErr.errorCode === 'RATE_LIMITED' ||
          classifiedSearchErr.errorCode === 'MODEL_NOT_FOUND'
        ) {
          throw searchErr;
        }
        usedWebSearch = false;
        webSearchFallback = true;
        response = await invokeModel(false);
      }
    } else {
      response = await invokeModel(false);
    }

    const reply = (response.text ?? '').trim();
    if (!reply) {
      return {
        status: 502,
        body: {
          model,
          errorCode: 'EMPTY_RESPONSE',
          error: 'Gemini returned an empty response.',
        },
      };
    }

    const sources = usedWebSearch ? extractGroundingSources(response) : [];
    return {
      status: 200,
      body: {
        reply,
        model,
        sources,
        ...(quotaInfo ? { quota: quotaInfo } : {}),
        ...(webSearchFallback ? { webSearchFallback: true } : {}),
      },
    };
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('[api/assistant/chat] Google Gemini SDK Error:', {
      model,
      uid: auth.uid,
      status: classified.status,
      errorCode: classified.errorCode,
      message: err instanceof Error ? err.message : String(err),
      sdkStatus: extractGeminiSdkStatus(err),
      err,
    });
    return {
      status: classified.status,
      body: {
        errorCode: classified.errorCode,
        model,
        details: classified.details,
        error: classified.message,
      },
    };
  }
}

export function getRuntimeHealthPayload(rootDir = process.cwd()) {
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() &&
      process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );
  const stripeConfigured = Boolean(
    process.env.STRIPE_SECRET_KEY?.trim().startsWith('sk_')
  );
  const rawUpstashUrl = (process.env.UPSTASH_REDIS_REST_URL ?? '').trim();
  const rawUpstashToken = (process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();
  let upstashUrlValid = false;
  if (
    rawUpstashUrl &&
    !rawUpstashUrl.includes('<') &&
    !rawUpstashUrl.includes('>') &&
    !rawUpstashUrl.includes('your-') &&
    !rawUpstashUrl.includes('example.com')
  ) {
    try {
      const parsedUpstash = new URL(rawUpstashUrl);
      upstashUrlValid =
        (parsedUpstash.protocol === 'https:' || parsedUpstash.protocol === 'http:') &&
        Boolean(parsedUpstash.hostname);
    } catch {
      upstashUrlValid = false;
    }
  }
  const upstashConfigured = Boolean(upstashUrlValid && rawUpstashToken);
  let distReady = false;
  let firebaseConfigValid = false;
  try {
    distReady = fs.existsSync(path.resolve(rootDir, 'dist/index.html'));
  } catch {
    distReady = false;
  }
  try {
    const fbPath = path.resolve(rootDir, 'firebase-applet-config.json');
    if (fs.existsSync(fbPath)) {
      const parsed = JSON.parse(fs.readFileSync(fbPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      firebaseConfigValid = Boolean(
        parsed.projectId && parsed.firestoreDatabaseId
      );
    }
  } catch {
    firebaseConfigValid = false;
  }
  const nodeEnv = (process.env.NODE_ENV ?? '').trim().toLowerCase();
  const isProd =
    nodeEnv === 'production'
      ? true
      : nodeEnv === 'development' || nodeEnv === 'test'
      ? false
      : Boolean(
          process.env.VERCEL ||
            process.env.VERCEL_ENV === 'production' ||
            process.env.K_SERVICE ||
            process.env.K_REVISION
        );

  return {
    ok: true,
    status: 'healthy' as const,
    version: APP_VERSION,
    buildCode: APP_BUILD_CODE,
    environment: isProd ? 'production' : 'development',
    timestamp: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
    env: {
      GEMINI_API_KEY: geminiConfigured,
      STRIPE_SECRET_KEY: stripeConfigured,
      UPSTASH_REDIS: upstashConfigured,
    },
    checks: {
      distReady,
      firebaseConfigValid,
      geminiConfigured,
      stripeConfigured,
      upstashConfigured,
    },
  };
}

export interface NormalizedClientErrorReport {
  kind: 'react_boundary' | 'window_error' | 'unhandled_rejection';
  message: string;
  route: string;
  release: string;
  stackPreview?: string;
}

export function normalizeClientErrorReport(
  rawBody: unknown
): BackendResult<{ accepted?: boolean; errorCode?: string; error?: string }> & {
  report?: NormalizedClientErrorReport;
} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return {
      status: 400,
      body: {
        errorCode: 'INVALID_REQUEST',
        error: 'Invalid error report payload.',
      },
    };
  }
  const body = rawBody as Record<string, unknown>;
  const rawKind = body.kind;
  const kind: NormalizedClientErrorReport['kind'] =
    rawKind === 'react_boundary' ||
    rawKind === 'window_error' ||
    rawKind === 'unhandled_rejection'
      ? rawKind
      : 'window_error';

  const clean = (val: unknown, max: number) =>
    typeof val === 'string'
      ? val
          .replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ')
          .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
          .trim()
          .slice(0, max)
      : '';

  const message = clean(body.message, 300);
  if (!message) {
    return {
      status: 400,
      body: {
        errorCode: 'MISSING_MESSAGE',
        error: 'Error message is required.',
      },
    };
  }

  const route = clean(body.route, 120) || '/';
  const release = clean(body.release, 32) || APP_VERSION;
  const stackPreview = clean(body.stackPreview, 500);

  return {
    status: 202,
    body: { accepted: true },
    report: {
      kind,
      message,
      route,
      release,
      ...(stackPreview ? { stackPreview } : {}),
    },
  };
}
