import type { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const APP_VERSION = '2.2.0';
export const APP_BUILD_CODE = 221;
export const APP_RELEASE_DATE = '2026-12-14';
export const DEFAULT_ANDROID_APK_URL =
  'https://github.com/karim7jr/sporte-app/releases/download/v2.2.0/Strength-and-fitness.apk';
export const DEFAULT_ANDROID_APK_VERSION = '2.2.0';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const ASSISTANT_MAX_INPUT_CHARS = 1500;
export const ASSISTANT_MAX_HISTORY_MESSAGES = 10;
export const ASSISTANT_DAILY_QUOTA_FREE = 30;
export const ASSISTANT_DAILY_QUOTA_PRO = 200;
export const MIN_FREE_ACCESS_CODE_LENGTH = 10;

export const APP_RELEASE_HIGHLIGHTS = {
  ar: [
    'مزامنة وتحديث تلقائي فوري للموقع والتطبيق ونسخة الأندرويد بعد كل تحديث دون احتجاز الذاكرة المؤقتة',
    'تحسين عارض التمارين ثلاثي الأبعاد 3D بدقة حركية واستقرار رسومي أعلى لجميع التمارين',
    'واجهة رئيسية تفاعلية محسّنة بالمؤشرات الحيوية وحماية الحد اليومي للماء وتتبع أدق للركض GPS',
    'أكواد اشتراك مجاني 100% ($0.00) + مركز الدعم الفني المباشر وتذاكر المتابعة الفورية',
    'برامج التنحيف (للأصحاء والأمراض المزمنة) + تدريب الديسك والإصابات الجسدية + 41 وصفة صحية',
  ],
  en: [
    'Instant live updates and automatic cache refresh for the website, installed PWA, and Android TWA after every deploy',
    'Upgraded 3D exercise coach viewer with refined arm IK, pulley alignment, and smoother rendering stability',
    'Enhanced interactive vitals dashboard, hydration cap safeguards, and validated GPS run telemetry',
    'Developer-issued 100% Free Access Codes ($0.00) and Support Center with direct ticket tracking',
    'Weight-Loss tracks (Healthy & Chronic Care), Disc & Physical Rehab, and 41 macro-balanced recipes',
  ],
} as const;

export type PaidPlanTier = 'pro_monthly' | 'pro_annual' | 'coach_monthly';
export type PlanTier = 'free' | PaidPlanTier;
export type PaymentMethodId = 'binance' | 'shamcash' | 'instant';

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
    verifiedEmail?: string;
    receiptId: string;
  }) => Promise<
    | { ok: true; subscription: SubscriptionRecord }
    | {
        ok: false;
        status: number;
        errorCode: string;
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
        error: string;
      }
  >;
  cancelUserSubscription?: (uid: string) => Promise<
    | { ok: true; subscription: SubscriptionRecord }
    | {
        ok: false;
        status: number;
        errorCode: string;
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

interface LazyGeminiLoadResult {
  client: GoogleGenAI | null;
  thinkingLevelLow?: ThinkingLevel;
  reason?: 'MISSING_API_KEY' | 'SDK_LOAD_ERROR';
  loadError?: unknown;
}

async function createGeminiClientAsync(): Promise<LazyGeminiLoadResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return { client: null, reason: 'MISSING_API_KEY' };
  }
  try {
    const genaiMod = (await import('@google/genai')) as {
      GoogleGenAI?: new (opts: Record<string, unknown>) => GoogleGenAI;
      ThinkingLevel?: { LOW?: ThinkingLevel };
      default?: {
        GoogleGenAI?: new (opts: Record<string, unknown>) => GoogleGenAI;
        ThinkingLevel?: { LOW?: ThinkingLevel };
      };
    };
    const GoogleGenAICtor =
      genaiMod.GoogleGenAI ?? genaiMod.default?.GoogleGenAI;
    const ThinkingLevelEnum =
      genaiMod.ThinkingLevel ?? genaiMod.default?.ThinkingLevel;
    if (typeof GoogleGenAICtor !== 'function') {
      throw new Error('@google/genai did not export GoogleGenAI constructor.');
    }
    const client = new GoogleGenAICtor({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    return {
      client,
      thinkingLevelLow: ThinkingLevelEnum?.LOW,
    };
  } catch (loadError) {
    console.error('[backendCore] Failed to lazily load @google/genai:', loadError);
    return { client: null, reason: 'SDK_LOAD_ERROR', loadError };
  }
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
      status: 503,
      errorCode: 'API_KEY_INVALID',
      message: 'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً',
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
      message: 'تم الوصول للحد المؤقت من الطلبات. يرجى المحاولة بعد قليل.',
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
      status: 503,
      errorCode: 'MODEL_NOT_FOUND',
      message: 'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً',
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
      message: 'تعذر معالجة الرسالة، يرجى إعادة الصياغة والمحاولة مجدداً.',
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
      message: 'انتهت مهلة الاتصال بالخدمة، يرجى المحاولة مرة أخرى.',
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
      message: 'الخدمة غير متاحة مؤقتاً بسبب الضغط، يرجى المحاولة لاحقاً.',
      details,
    };
  }
  return {
    status: sdkStatus ?? 502,
    errorCode: 'UPSTREAM_ERROR',
    message: 'الخدمة غير متاحة مؤقتاً، يرجى المحاولة لاحقاً.',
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

interface ResolvedApkAsset {
  available: boolean;
  url: string | null;
  sizeBytes: number | null;
  version: string | null;
}

const REMOTE_APK_CACHE_TTL_MS = 5 * 60 * 1000;
const REMOTE_APK_PROBE_TIMEOUT_MS = 4000;
let remoteApkCache: { key: string; expiresAt: number; asset: ResolvedApkAsset } | null = null;

function extractVersionFromApkUrl(url: string): string | null {
  const match =
    url.match(/\/releases\/download\/v(\d+\.\d+\.\d+)\//i) ??
    url.match(/\/v(\d+\.\d+\.\d+)\//i);
  return match?.[1] ?? null;
}

async function probeRemoteApkUrl(url: string): Promise<{ ok: boolean; sizeBytes: number | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REMOTE_APK_PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'strength-fitness-apk-check' },
    });
    if (!res.ok) {
      return { ok: false, sizeBytes: null };
    }
    const rawLen = res.headers.get('content-length');
    const parsed = rawLen ? Number.parseInt(rawLen, 10) : Number.NaN;
    return {
      ok: true,
      sizeBytes: Number.isFinite(parsed) && parsed > 0 ? parsed : null,
    };
  } catch {
    return { ok: false, sizeBytes: null };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLatestGitHubReleaseApk(repoUrl: string): Promise<ResolvedApkAsset | null> {
  const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)\/releases\//i);
  if (!match) return null;
  const [, owner, repo] = match;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REMOTE_APK_PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'strength-fitness-apk-check',
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      tag_name?: unknown;
      assets?: Array<{ name?: unknown; browser_download_url?: unknown; size?: unknown }>;
    };
    const apkAsset = (data.assets ?? []).find(
      (a) =>
        typeof a.name === 'string' &&
        a.name.toLowerCase().endsWith('.apk') &&
        typeof a.browser_download_url === 'string' &&
        a.browser_download_url.startsWith('https://')
    );
    if (!apkAsset || typeof apkAsset.browser_download_url !== 'string') {
      return null;
    }
    const tagVersion =
      typeof data.tag_name === 'string' ? data.tag_name.trim().replace(/^v/i, '') : null;
    const size =
      typeof apkAsset.size === 'number' && Number.isFinite(apkAsset.size) && apkAsset.size > 0
        ? apkAsset.size
        : null;
    return {
      available: true,
      url: apkAsset.browser_download_url,
      sizeBytes: size,
      version: tagVersion || extractVersionFromApkUrl(apkAsset.browser_download_url),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveVerifiedApkAsset(rootDir = process.cwd()): Promise<ResolvedApkAsset> {
  const targetPath = findHostedApkPath(rootDir);
  if (targetPath) {
    let sizeBytes: number | null = null;
    try {
      sizeBytes = fs.statSync(targetPath).size;
    } catch {
      sizeBytes = null;
    }
    return {
      available: true,
      url: '/downloads/Strength-and-fitness.apk',
      sizeBytes,
      version: APP_VERSION,
    };
  }

  const candidateUrl = getConfiguredEnvApkUrl() || DEFAULT_ANDROID_APK_URL;
  const now = Date.now();
  if (remoteApkCache && remoteApkCache.key === candidateUrl && remoteApkCache.expiresAt > now) {
    return remoteApkCache.asset;
  }

  let resolved: ResolvedApkAsset;
  const probe = await probeRemoteApkUrl(candidateUrl);
  if (probe.ok) {
    resolved = {
      available: true,
      url: candidateUrl,
      sizeBytes: probe.sizeBytes,
      version: extractVersionFromApkUrl(candidateUrl) ?? DEFAULT_ANDROID_APK_VERSION,
    };
  } else {
    const latest = await fetchLatestGitHubReleaseApk(candidateUrl);
    resolved = latest ?? {
      available: false,
      url: null,
      sizeBytes: null,
      version: null,
    };
  }

  remoteApkCache = {
    key: candidateUrl,
    expiresAt: now + REMOTE_APK_CACHE_TTL_MS,
    asset: resolved,
  };
  return resolved;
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

export async function getApkStatusPayloadAsync(rootDir = process.cwd()) {
  const resolved = await resolveVerifiedApkAsset(rootDir);
  return {
    available: resolved.available,
    url: resolved.url,
    sizeBytes: resolved.sizeBytes,
    version: resolved.version,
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

export async function getAppVersionPayloadAsync(rootDir = process.cwd()) {
  const resolved = await resolveVerifiedApkAsset(rootDir);
  return {
    version: APP_VERSION,
    buildCode: APP_BUILD_CODE,
    releasedAt: APP_RELEASE_DATE,
    appName: 'Strength and fitness',
    apkAvailable: resolved.available,
    apkUrl: resolved.url,
    apkVersion: resolved.available ? resolved.version : null,
    apkSizeBytes: resolved.sizeBytes,
    highlights: APP_RELEASE_HIGHLIGHTS,
  };
}

export function parsePaidTier(raw: unknown): PaidPlanTier | null {
  return raw === 'pro_monthly' ||
    raw === 'pro_annual' ||
    raw === 'coach_monthly'
    ? raw
    : null;
}

export function parsePaymentMethod(raw: unknown): PaymentMethodId {
  if (raw === 'shamcash' || raw === 'instant') return raw;
  return 'binance';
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

function readEnvTrimmed(keys: string[], maxLen: number): string {
  for (const key of keys) {
    const val = (process.env[key] ?? '').trim();
    if (val) return val.slice(0, maxLen);
  }
  return '';
}

export function getPaymentsConfigPayload() {
  const binancePayId = readEnvTrimmed(
    [
      'BINANCE_PAY_ID',
      'VITE_BINANCE_PAY_ID',
      'BINANCE_ID',
      'VITE_BINANCE_ID',
      'BINANCE_PAY',
      'VITE_BINANCE_PAY',
    ],
    80
  );
  const binanceWalletAddress = readEnvTrimmed(
    [
      'BINANCE_WALLET_ADDRESS',
      'VITE_BINANCE_WALLET_ADDRESS',
      'BINANCE_USDT_ADDRESS',
      'VITE_BINANCE_USDT_ADDRESS',
      'BINANCE_ADDRESS',
      'VITE_BINANCE_ADDRESS',
      'BINANCE_WALLET',
      'VITE_BINANCE_WALLET',
    ],
    140
  );
  const binanceNetwork = readEnvTrimmed(
    ['BINANCE_NETWORK', 'VITE_BINANCE_NETWORK'],
    40
  );
  const binanceNote = readEnvTrimmed(['BINANCE_NOTE', 'VITE_BINANCE_NOTE'], 200);

  const shamCashAccount = readEnvTrimmed(
    [
      'SHAM_CASH_ACCOUNT',
      'VITE_SHAM_CASH_ACCOUNT',
      'SHAMCASH_ACCOUNT',
      'VITE_SHAMCASH_ACCOUNT',
      'SHAM_CASH_NUMBER',
      'VITE_SHAM_CASH_NUMBER',
      'SHAMCASH_NUMBER',
      'VITE_SHAMCASH_NUMBER',
      'SHAM_CASH_PHONE',
      'VITE_SHAM_CASH_PHONE',
      'SHAM_CASH_ID',
      'VITE_SHAM_CASH_ID',
      'SHAM_CASH_WALLET',
      'VITE_SHAM_CASH_WALLET',
      'SHAM_CASH',
      'VITE_SHAM_CASH',
      'SHAMCASH',
      'VITE_SHAMCASH',
    ],
    80
  );
  const shamCashName = readEnvTrimmed(
    ['SHAM_CASH_NAME', 'VITE_SHAM_CASH_NAME', 'SHAMCASH_NAME', 'VITE_SHAMCASH_NAME'],
    80
  );
  const shamCashNote = readEnvTrimmed(
    ['SHAM_CASH_NOTE', 'VITE_SHAM_CASH_NOTE', 'SHAMCASH_NOTE', 'VITE_SHAMCASH_NOTE'],
    200
  );

  const binanceConfigured = Boolean(
    (binancePayId || binanceWalletAddress) && binanceNetwork
  );
  const shamCashConfigured = Boolean(shamCashAccount && shamCashName);

  if (!binanceConfigured) {
    const missingBinance: string[] = [];
    if (!binancePayId && !binanceWalletAddress) {
      missingBinance.push('BINANCE_PAY_ID or BINANCE_WALLET_ADDRESS');
    }
    if (!binanceNetwork) {
      missingBinance.push('BINANCE_NETWORK');
    }
    console.error(
      '[api/payments/config] Binance wallet config incomplete; missing:',
      missingBinance.join(', ')
    );
  }
  if (!shamCashConfigured) {
    const missingSham: string[] = [];
    if (!shamCashAccount) missingSham.push('SHAM_CASH_ACCOUNT');
    if (!shamCashName) missingSham.push('SHAM_CASH_NAME');
    console.error(
      '[api/payments/config] Sham Cash wallet config incomplete; missing:',
      missingSham.join(', ')
    );
  }

  return {
    availableMethods: ['binance', 'shamcash', 'instant'] as PaymentMethodId[],
    binance: {
      configured: binanceConfigured,
      payId: binanceConfigured ? binancePayId : '',
      walletAddress: binanceConfigured ? binanceWalletAddress : '',
      network: binanceConfigured ? binanceNetwork : '',
      note: binanceConfigured ? binanceNote : '',
    },
    shamcash: {
      configured: shamCashConfigured,
      accountNumber: shamCashConfigured ? shamCashAccount : '',
      accountName: shamCashConfigured ? shamCashName : '',
      note: shamCashConfigured ? shamCashNote : '',
    },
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
  const canonicalProdOrigin = 'https://strengthandfitness.app';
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
      // Fallback to verified trusted host allowlist below
    }
  }
  const nodeEnv = (process.env.NODE_ENV ?? '').trim().toLowerCase();
  const isProd =
    nodeEnv === 'production' ||
    (nodeEnv !== 'development' &&
      nodeEnv !== 'test' &&
      Boolean(
        process.env.VERCEL ||
          process.env.VERCEL_ENV === 'production' ||
          process.env.K_SERVICE ||
          process.env.K_REVISION
      ));

  const trustedHosts = new Set<string>([
    'strengthandfitness.app',
    'www.strengthandfitness.app',
  ]);
  for (const rawEntry of [
    process.env.ALLOWED_ORIGINS ?? '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '',
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  ]) {
    for (const token of rawEntry.split(/[\s,;]+/)) {
      const trimmed = token.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.host) {
          trustedHosts.add(parsed.host.toLowerCase());
        }
      } catch {
        // Ignore malformed host entries
      }
    }
  }

  const firstHost = (hostHeader ?? '').split(',')[0].trim().toLowerCase();
  const hostSyntaxOk = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(firstHost);
  const isLocalHost =
    firstHost.startsWith('localhost') || firstHost.startsWith('127.0.0.1');

  if (hostSyntaxOk && (trustedHosts.has(firstHost) || (!isProd && isLocalHost))) {
    const rawProto = (protoHeader ?? '').split(',')[0].trim().toLowerCase();
    const proto = isLocalHost
      ? rawProto === 'https'
        ? 'https'
        : 'http'
      : 'https';
    return `${proto}://${firstHost}`;
  }

  return isProd ? canonicalProdOrigin : `http://localhost:${fallbackPort}`;
}

export async function createCheckoutSessionPayload(
  rawBody: unknown,
  _baseUrl: string,
  auth: AuthUserContext | null | undefined,
  deps: PaymentBackendDeps = {}
): Promise<
  BackendResult<{
    mode?: 'manual_transfer' | 'direct';
    paymentMethod?: PaymentMethodId;
    subscription?: SubscriptionRecord;
    orderSummary?: OrderSummaryBreakdown;
    errorCode?: string;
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
    stripeSessionId?: unknown;
    stripePriceId?: unknown;
    checkoutMode?: unknown;
    action?: unknown;
  };

  const rawPaymentMethod =
    typeof body.paymentMethod === 'string'
      ? body.paymentMethod.trim().toLowerCase()
      : '';
  const isLegacyStripeRequest =
    rawPaymentMethod === 'stripe' ||
    rawPaymentMethod === 'card' ||
    body.checkoutMode === 'stripe' ||
    body.action === 'stripe_checkout' ||
    Boolean(body.stripeSessionId) ||
    Boolean(body.stripePriceId);
  if (isLegacyStripeRequest) {
    return {
      status: 501,
      body: {
        errorCode: 'STRIPE_DISABLED',
        error:
          'Stripe card checkout is disabled. Please use manual USDT (TRC20/BEP20) or Sham Cash transfer verification via payment_requests.',
      },
    };
  }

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
      console.error(
        '[payments/checkout] Free access code redemption unavailable: missing FIREBASE_SERVICE_ACCOUNT / Firestore Admin dependency.'
      );
      return {
        status: 503,
        body: {
          errorCode: 'FIREBASE_ADMIN_UNCONFIGURED',
          error: 'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً',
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
      console.error(
        '[payments/checkout] Trial activation unavailable: missing FIREBASE_SERVICE_ACCOUNT / Firestore Admin dependency.'
      );
      return {
        status: 503,
        body: {
          errorCode: 'FIREBASE_ADMIN_UNCONFIGURED',
          error: 'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً',
        },
      };
    }
    const effectiveTier: 'pro_monthly' | 'coach_monthly' =
      tier === 'coach_monthly' ? 'coach_monthly' : 'pro_monthly';
    const trialRes = await deps.activateOneTimeTrial({
      uid: auth.uid,
      tier: effectiveTier,
      billingEmail,
      verifiedEmail: auth.email || undefined,
      receiptId: buildReceiptId(
        effectiveTier === 'coach_monthly' ? 'COACHTRIAL' : 'TRIAL'
      ),
    });
    if (trialRes.ok === false) {
      return {
        status: trialRes.status,
        body: {
          errorCode: trialRes.errorCode,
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

  // 3) Paid Binance Wallet / Sham Cash Transfer Order Summary (verified in Firestore & activated by admin review)
  const orderSummary = computeOrderSummary(
    tier,
    promo.discountPercent,
    promo.valid ? promo.code : null
  );
  return {
    status: 200,
    body: {
      mode: 'manual_transfer',
      paymentMethod,
      orderSummary,
    },
  };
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
    errorCode?: string;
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

  const geminiLoad = await createGeminiClientAsync();
  const ai = geminiLoad.client;
  if (!ai) {
    if (geminiLoad.reason === 'SDK_LOAD_ERROR') {
      console.error(
        '[api/assistant/chat] Smart Assistant AI runtime failed to initialize on the server:',
        geminiLoad.loadError
      );
      return {
        status: 503,
        body: {
          errorCode: 'AI_SDK_UNAVAILABLE',
          error: 'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً',
        },
      };
    }
    console.error(
      '[api/assistant/chat] Missing required server environment variable: GEMINI_API_KEY.'
    );
    return {
      status: 503,
      body: {
        errorCode: 'MISSING_API_KEY',
        error: 'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً',
      },
    };
  }

  const lang = body.lang === 'en' ? 'en' : 'ar';

  let quotaInfo:
    | { used: number; limit: number; remaining: number; resetAtIso: string }
    | undefined;
  if (deps.consumeQuota) {
    let isPro = false;
    if (deps.isUserActivePro) {
      try {
        isPro = await deps.isUserActivePro(auth.uid);
      } catch (proErr) {
        console.error(
          '[api/assistant/chat] Subscription tier lookup failed, defaulting to free quota:',
          proErr
        );
        isPro = false;
      }
    }
    const dailyLimit = isPro
      ? ASSISTANT_DAILY_QUOTA_PRO
      : ASSISTANT_DAILY_QUOTA_FREE;
    try {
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
    } catch (quotaErr) {
      console.error(
        '[api/assistant/chat] Quota enforcement error, proceeding with upstream rate limit:',
        quotaErr
      );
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
              ...(supportsThinkingLevel && geminiLoad.thinkingLevelLow
                ? { thinkingConfig: { thinkingLevel: geminiLoad.thinkingLevelLow } }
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
      details: classified.details,
      message: err instanceof Error ? err.message : String(err),
      sdkStatus: extractGeminiSdkStatus(err),
      err,
    });
    return {
      status: classified.status,
      body: {
        errorCode: classified.errorCode,
        model,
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

  if (isProd) {
    return {
      ok: true,
      status: 'healthy' as const,
      version: APP_VERSION,
      buildCode: APP_BUILD_CODE,
      timestamp: new Date().toISOString(),
    };
  }

  return {
    ok: true,
    status: 'healthy' as const,
    version: APP_VERSION,
    buildCode: APP_BUILD_CODE,
    environment: 'development',
    timestamp: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
    checks: {
      distReady,
      firebaseConfigValid,
      geminiConfigured,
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

export type ApiRouteKey =
  | 'health'
  | 'monitoring_error'
  | 'apk_status'
  | 'app_version'
  | 'payments_config'
  | 'validate_promo'
  | 'checkout_session'
  | 'payments_cancel'
  | 'account_cleanup'
  | 'support_ticket'
  | 'assistant_chat';

export interface ApiRoutePolicy {
  bucket: string;
  maxRequestsPerMinute: number;
  requireAuth?: boolean;
  keyByIpOnly?: boolean;
  hourlyLimit?: number;
  memoryRateLimitOnly?: boolean;
  noStore?: boolean;
  fallbackError: string;
}

export const API_ROUTE_POLICIES: Record<ApiRouteKey, ApiRoutePolicy> = {
  health: {
    bucket: 'health',
    maxRequestsPerMinute: 120,
    memoryRateLimitOnly: true,
    fallbackError: 'Health check failed.',
  },
  monitoring_error: {
    bucket: 'monitoring_error',
    maxRequestsPerMinute: 20,
    memoryRateLimitOnly: true,
    fallbackError: 'Unable to record error telemetry.',
  },
  apk_status: {
    bucket: 'apk_status',
    maxRequestsPerMinute: 60,
    memoryRateLimitOnly: true,
    fallbackError: 'Unable to check APK package status.',
  },
  app_version: {
    bucket: 'app_version',
    maxRequestsPerMinute: 60,
    memoryRateLimitOnly: true,
    noStore: true,
    fallbackError: 'Unable to retrieve application version metadata.',
  },
  payments_config: {
    bucket: 'payments_config',
    maxRequestsPerMinute: 60,
    requireAuth: false,
    memoryRateLimitOnly: true,
    noStore: true,
    fallbackError: 'Unable to load payment configuration.',
  },
  validate_promo: {
    bucket: 'validate_promo',
    maxRequestsPerMinute: 5,
    requireAuth: true,
    keyByIpOnly: true,
    fallbackError: 'Unable to validate promo code.',
  },
  checkout_session: {
    bucket: 'checkout_session',
    maxRequestsPerMinute: 12,
    requireAuth: true,
    fallbackError: 'Unable to create checkout session.',
  },
  payments_cancel: {
    bucket: 'payments_cancel',
    maxRequestsPerMinute: 10,
    requireAuth: true,
    fallbackError: 'Unable to cancel subscription.',
  },
  account_cleanup: {
    bucket: 'account_cleanup',
    maxRequestsPerMinute: 5,
    requireAuth: true,
    fallbackError: 'Unable to clean up account server records.',
  },
  support_ticket: {
    bucket: 'support_ticket',
    maxRequestsPerMinute: 10,
    memoryRateLimitOnly: true,
    fallbackError: 'Unable to create support ticket.',
  },
  assistant_chat: {
    bucket: 'assistant_chat',
    maxRequestsPerMinute: 15,
    requireAuth: true,
    hourlyLimit: 15,
    fallbackError: 'Failed to process Smart Assistant request.',
  },
};

export interface ApiRouteLogEvent {
  level: 'info' | 'warn' | 'error';
  event: string;
  meta?: Record<string, unknown>;
}

export interface ApiRouteResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  logs?: ApiRouteLogEvent[];
}

export interface ApiOperationContext {
  body?: unknown;
  auth: AuthUserContext | null;
  ip: string;
  requestId: string;
  baseUrl?: string;
  rootDir?: string;
}

export interface ApiOperationDeps {
  getPaymentDeps?: () => PaymentBackendDeps;
  getAssistantDeps?: () => AssistantQuotaDeps;
  cancelSubscription?: (
    uid: string
  ) => Promise<
    | { ok: true; subscription: unknown }
    | { ok: false; status: number; errorCode: string; error: string }
  >;
  deleteServerAccountDocs?: (uid: string) => Promise<void>;
}

export async function executeApiOperation(
  routeKey: ApiRouteKey,
  ctx: ApiOperationContext,
  deps: ApiOperationDeps = {}
): Promise<ApiRouteResult> {
  switch (routeKey) {
    case 'health':
      return { status: 200, body: getRuntimeHealthPayload(ctx.rootDir) };

    case 'monitoring_error': {
      const result = normalizeClientErrorReport(ctx.body);
      return {
        status: result.status,
        body: result.body,
        logs: result.report
          ? [
              {
                level: 'error',
                event: 'client_runtime_error',
                meta: { requestId: ctx.requestId, ...result.report },
              },
            ]
          : undefined,
      };
    }

    case 'apk_status':
      return {
        status: 200,
        body: await getApkStatusPayloadAsync(ctx.rootDir),
        headers: { 'Cache-Control': 'no-store' },
      };

    case 'app_version':
      return {
        status: 200,
        body: await getAppVersionPayloadAsync(ctx.rootDir),
        headers: { 'Cache-Control': 'no-store' },
      };

    case 'payments_config':
      return {
        status: 200,
        body: getPaymentsConfigPayload(),
        headers: { 'Cache-Control': 'no-store' },
      };

    case 'validate_promo': {
      if (!deps.getPaymentDeps) {
        throw new Error('Payment dependencies missing for validate_promo');
      }
      return validatePromoPayload(ctx.body, deps.getPaymentDeps(), {
        uid: ctx.auth?.uid ?? null,
        lockoutKey: `ip:${ctx.ip}`,
      });
    }

    case 'checkout_session': {
      if (!deps.getPaymentDeps) {
        throw new Error('Payment dependencies missing for checkout_session');
      }
      const result = await createCheckoutSessionPayload(
        ctx.body,
        ctx.baseUrl ?? 'https://strengthandfitness.app',
        ctx.auth,
        deps.getPaymentDeps()
      );
      const logs: ApiRouteLogEvent[] = [];
      if (result.status === 200) {
        logs.push({
          level: 'info',
          event: 'checkout_session_created',
          meta: {
            requestId: ctx.requestId,
            uid: ctx.auth?.uid,
            mode: (result.body as { mode?: string })?.mode,
          },
        });
      } else if (result.status >= 500 && result.status !== 501) {
        logs.push({
          level: 'error',
          event: 'api_checkout_upstream_error',
          meta: { requestId: ctx.requestId, status: result.status },
        });
      }
      return { ...result, logs: logs.length > 0 ? logs : undefined };
    }

    case 'payments_cancel': {
      const uid = ctx.auth?.uid;
      if (!uid) {
        return {
          status: 401,
          body: { errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' },
        };
      }
      if (!deps.cancelSubscription) {
        throw new Error('cancelSubscription dependency missing');
      }
      const cancelled = await deps.cancelSubscription(uid);
      if (cancelled.ok === false) {
        return {
          status: cancelled.status,
          body: { errorCode: cancelled.errorCode, error: cancelled.error },
        };
      }
      return {
        status: 200,
        body: { subscription: cancelled.subscription },
        logs: [
          {
            level: 'info',
            event: 'subscription_cancelled',
            meta: { requestId: ctx.requestId, uid },
          },
        ],
      };
    }

    case 'account_cleanup': {
      const uid = ctx.auth?.uid;
      if (!uid) {
        return {
          status: 401,
          body: { errorCode: 'AUTH_REQUIRED', error: 'Authentication required.' },
        };
      }
      if (!deps.deleteServerAccountDocs) {
        throw new Error('deleteServerAccountDocs dependency missing');
      }
      await deps.deleteServerAccountDocs(uid);
      return {
        status: 200,
        body: { deleted: true },
        logs: [
          {
            level: 'info',
            event: 'account_server_docs_cleaned',
            meta: { requestId: ctx.requestId, uid },
          },
        ],
      };
    }

    case 'support_ticket': {
      const result = createSupportTicketPayload(ctx.body);
      return {
        status: result.status,
        body: result.body,
        logs:
          result.status === 200
            ? [
                {
                  level: 'info',
                  event: 'support_ticket_created',
                  meta: {
                    requestId: ctx.requestId,
                    ticketId: (result.body as { ticketId?: string })?.ticketId,
                  },
                },
              ]
            : undefined,
      };
    }

    case 'assistant_chat': {
      if (!deps.getAssistantDeps) {
        throw new Error('Assistant dependencies missing for assistant_chat');
      }
      const result = await generateAssistantChatPayload(
        ctx.body,
        ctx.auth,
        deps.getAssistantDeps()
      );
      const bodyMeta = result.body as {
        errorCode?: string;
        error?: string;
        details?: string;
        model?: string;
      };
      const logs: ApiRouteLogEvent[] = [];
      if (result.status >= 500) {
        logs.push({
          level: 'error',
          event: 'api_assistant_upstream_error',
          meta: {
            requestId: ctx.requestId,
            status: result.status,
            errorCode: bodyMeta?.errorCode,
            model: bodyMeta?.model,
            details: bodyMeta?.details || bodyMeta?.error,
          },
        });
      } else if (result.status >= 400) {
        logs.push({
          level: 'warn',
          event: 'api_assistant_client_error',
          meta: {
            requestId: ctx.requestId,
            status: result.status,
            errorCode: bodyMeta?.errorCode,
            model: bodyMeta?.model,
            details: bodyMeta?.details || bodyMeta?.error,
          },
        });
      }
      return { ...result, logs: logs.length > 0 ? logs : undefined };
    }
  }
}
