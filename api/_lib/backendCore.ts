import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_BUILD_CODE,
  APP_RELEASE_DATE,
  APP_RELEASE_HIGHLIGHTS,
  APP_VERSION,
  DEFAULT_ANDROID_APK_URL,
  DEFAULT_ANDROID_APK_VERSION,
} from '../../src/domain/appVersion.ts';
import {
  computeOrderSummary,
  type OrderSummaryBreakdown,
  type PaidPlanTier,
  PLAN_CATALOG,
} from '../../src/domain/planCatalog.ts';
import type { PaymentMethodId, SubscriptionRecord } from '../../src/domain/types.ts';

export interface BackendResult<T = unknown> {
  status: number;
  body: T;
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

function sanitizeMessages(raw: unknown): ChatTurnInput[] {
  if (!Array.isArray(raw)) return [];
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
      cleaned.push({
        role,
        text: text.trim().slice(0, 4000),
      });
    }
  }
  return cleaned.slice(-16);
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

function classifyGeminiError(err: unknown): {
  status: number;
  errorCode: string;
  message: string;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      errorCode: 'API_KEY_INVALID',
      message: 'GEMINI_API_KEY is invalid or lacks permission for Gemini API.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      errorCode: 'RATE_LIMITED',
      message: 'Gemini API quota temporarily reached. Please try again shortly.',
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return {
      status: 503,
      errorCode: 'SERVICE_UNAVAILABLE',
      message:
        'Smart Assistant is experiencing high demand right now. Please try again shortly.',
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
      message: 'Connection to Gemini API timed out or could not be reached.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      errorCode: 'MODEL_NOT_FOUND',
      message: 'Requested Gemini model is unavailable.',
    };
  }
  return {
    status: 502,
    errorCode: 'UPSTREAM_ERROR',
    message: 'Failed to connect to Gemini API. Please try again shortly.',
  };
}

export function getConfiguredEnvApkUrl(): string {
  const primary = (process.env.VITE_ANDROID_APK_URL ?? '').trim();
  if (primary) return primary;
  return (process.env.ANDROID_APK_URL ?? '').trim();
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
    if (clean.length >= 4) {
      set.add(clean);
    }
  }
  return set;
}

export function normalizePromoCode(raw: unknown): {
  code: string;
  discountPercent: number;
  valid: boolean;
} {
  if (typeof raw !== 'string') {
    return { code: '', discountPercent: 0, valid: false };
  }
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  if (!clean) {
    return { code: '', discountPercent: 0, valid: false };
  }
  if (getFreeSubscriptionCodeSet().has(clean)) {
    return {
      code: clean,
      discountPercent: 100,
      valid: true,
    };
  }
  const pct = SERVER_PROMO_CODES[clean] ?? 0;
  return {
    code: clean,
    discountPercent: pct,
    valid: pct > 0,
  };
}

export function getPaymentsConfigPayload() {
  const stripeConfigured = Boolean(getStripeSecretKey());
  const paymentLinkConfigured = Boolean(
    (process.env.VITE_STRIPE_MONTHLY_URL ?? '').trim() ||
      (process.env.VITE_STRIPE_ANNUAL_URL ?? '').trim()
  );
  return {
    stripeConfigured,
    paymentLinkConfigured,
    availableMethods: ['card', 'wallet', 'instant'] as PaymentMethodId[],
  };
}

export function validatePromoPayload(rawBody: unknown): BackendResult<{
  valid?: boolean;
  code?: string;
  discountPercent?: number;
  orderSummary?: OrderSummaryBreakdown;
  error?: string;
}> {
  const body = (rawBody ?? {}) as { planTier?: unknown; promoCode?: unknown };
  const tier = parsePaidTier(body.planTier);
  if (!tier) {
    return { status: 400, body: { error: 'Invalid plan tier.' } };
  }
  const promo = normalizePromoCode(body.promoCode);
  const orderSummary = computeOrderSummary(
    tier,
    promo.discountPercent,
    promo.valid ? promo.code : null
  );
  return {
    status: 200,
    body: {
      valid: promo.valid,
      code: promo.code,
      discountPercent: promo.discountPercent,
      orderSummary,
    },
  };
}

function buildReceiptId(prefix = 'SF'): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function formatPaymentMethodLabel(
  method: PaymentMethodId,
  viaStripe: boolean,
  isFreeCode: boolean
): string {
  if (isFreeCode) return 'Access Code (100% Free)';
  if (viaStripe) return 'Stripe Checkout';
  if (method === 'wallet') return 'Apple Pay / Google Pay';
  if (method === 'instant') return 'Trial (1 Month)';
  return 'Card';
}

export function resolveSafeBaseUrl(
  hostHeader: string | null | undefined,
  protoHeader: string | null | undefined,
  fallbackPort = 3000
): string {
  const configured = (process.env.APP_URL ?? '').trim();
  if (configured && /^https?:\/\/[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const host = (hostHeader ?? '').trim();
  const safeHost = /^[a-z0-9.-]+(:\d+)?$/i.test(host)
    ? host
    : `localhost:${fallbackPort}`;
  const rawProto = (protoHeader ?? '').split(',')[0].trim();
  const proto =
    rawProto === 'http'
      ? 'http'
      : safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1')
      ? 'http'
      : 'https';
  return `${proto}://${safeHost}`;
}

export async function createCheckoutSessionPayload(
  rawBody: unknown,
  baseUrl: string
): Promise<
  BackendResult<{
    mode?: 'stripe' | 'direct';
    checkoutUrl?: string;
    sessionId?: string;
    subscription?: SubscriptionRecord;
    orderSummary?: OrderSummaryBreakdown;
    error?: string;
  }>
> {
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
  let billingEmail: string | undefined;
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
  const orderSummary = computeOrderSummary(
    tier,
    promo.discountPercent,
    promo.valid ? promo.code : null
  );
  const spec = PLAN_CATALOG[tier];
  const stripeSecret = getStripeSecretKey();
  const isFreeAccessCode =
    orderSummary.totalCents === 0 && Boolean(orderSummary.promoCode);

  if (stripeSecret && paymentMethod !== 'instant' && orderSummary.totalCents > 0) {
    try {
      const params = new URLSearchParams();
      params.set('mode', 'subscription');
      params.set(
        'success_url',
        `${baseUrl}/?payment=success&session_id={CHECKOUT_SESSION_ID}`
      );
      params.set('cancel_url', `${baseUrl}/?payment=cancelled`);
      params.set('metadata[planTier]', tier);
      if (orderSummary.promoCode) {
        params.set('metadata[promoCode]', orderSummary.promoCode);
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

  const now = Date.now();
  const isTrial = paymentMethod === 'instant' && !isFreeAccessCode;
  const effectiveTier: PaidPlanTier = isTrial
    ? tier === 'coach_monthly'
      ? 'coach_monthly'
      : 'pro_monthly'
    : tier;
  const effectiveSpec = PLAN_CATALOG[effectiveTier];
  const effectiveSummary = isTrial
    ? {
        ...orderSummary,
        tier: effectiveTier,
        baseCents: 0,
        discountCents: 0,
        totalCents: 0,
        baseUsd: 0,
        discountUsd: 0,
        totalUsd: 0,
        promoCode: null,
        discountPercent: 0,
      }
    : orderSummary;

  const subscription: SubscriptionRecord = {
    tier: effectiveTier,
    status: 'active',
    billingCycle: effectiveSpec.billingCycle,
    activatedAt: now,
    nextBillingAt: now + effectiveSpec.intervalDays * 86_400_000,
    amountPaidUsd: effectiveSummary.totalUsd,
    currency: 'USD',
    paymentMethodLabel: formatPaymentMethodLabel(
      paymentMethod,
      false,
      isFreeAccessCode
    ),
    receiptId: buildReceiptId(
      isFreeAccessCode
        ? 'FREE'
        : isTrial
        ? effectiveTier === 'coach_monthly'
          ? 'COACHTRIAL'
          : 'TRIAL'
        : effectiveTier === 'coach_monthly'
        ? 'COACH'
        : 'SF'
    ),
    ...(billingEmail ? { billingEmail } : {}),
    ...(!isTrial && effectiveSummary.promoCode
      ? { promoCode: effectiveSummary.promoCode }
      : {}),
  };

  return {
    status: 200,
    body: {
      mode: 'direct',
      subscription,
      orderSummary: effectiveSummary,
    },
  };
}

export async function verifyStripeSessionPayload(
  rawBody: unknown
): Promise<
  BackendResult<{
    verified?: boolean;
    subscription?: SubscriptionRecord;
    error?: string;
  }>
> {
  const body = (rawBody ?? {}) as { sessionId?: unknown };
  const sessionId =
    typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  if (!/^cs_(test|live)_[a-zA-Z0-9]+$/.test(sessionId)) {
    return {
      status: 400,
      body: { error: 'Invalid checkout session identifier.' },
    };
  }

  const stripeSecret = getStripeSecretKey();
  if (!stripeSecret) {
    return {
      status: 503,
      body: { error: 'Stripe verification is not enabled on server.' },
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
      customer_details?: { email?: string };
      metadata?: { planTier?: string; promoCode?: string };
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

    return { status: 200, body: { verified: true, subscription } };
  } catch {
    return {
      status: 502,
      body: { error: 'Payment verification failed. Please retry.' },
    };
  }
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

  const senderName =
    typeof body.senderName === 'string'
      ? body.senderName.trim().slice(0, 80)
      : '';
  const contactEmail =
    typeof body.contactEmail === 'string'
      ? body.contactEmail.trim().slice(0, 254)
      : '';
  const category =
    body.category === 'bug' ||
    body.category === 'billing' ||
    body.category === 'code' ||
    body.category === 'other'
      ? body.category
      : null;
  const subject =
    typeof body.subject === 'string' ? body.subject.trim().slice(0, 120) : '';
  const message =
    typeof body.message === 'string' ? body.message.trim().slice(0, 1500) : '';
  const appVersion =
    typeof body.appVersion === 'string' && body.appVersion.trim()
      ? body.appVersion.trim().slice(0, 24)
      : APP_VERSION;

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
  rawBody: unknown
): Promise<
  BackendResult<{
    reply?: string;
    sources?: GroundingSource[];
    webSearchFallback?: boolean;
    errorCode?: string;
    error?: string;
  }>
> {
  const body = (rawBody ?? {}) as {
    messages?: unknown;
    prompt?: unknown;
    message?: unknown;
    lang?: unknown;
    useWebSearch?: unknown;
  };
  let messages = sanitizeMessages(body.messages);
  if (messages.length === 0) {
    const fallbackPrompt =
      typeof body.prompt === 'string'
        ? body.prompt.trim()
        : typeof body.message === 'string'
        ? body.message.trim()
        : '';
    if (fallbackPrompt) {
      messages = [{ role: 'user', text: fallbackPrompt.slice(0, 4000) }];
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

  const ai = createGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: {
        errorCode: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured on the server.',
      },
    };
  }

  const lang = body.lang === 'en' ? 'en' : 'ar';
  const useWebSearch = body.useWebSearch === true;

  const systemInstruction =
    lang === 'ar'
      ? [
          'أنت المساعد الذكي الشامل لتطبيق "Strength and fitness".',
          'تساعد المستخدمين في كل ما يحتاجونه داخل التطبيق (التمارين، التغذية، الوصفات، الساعة الذكية والركض) وكذلك في أي شيء يحتاجونه خارج التطبيق (أسئلة يومية، معرفة عامة، نصائح تقنية، ترجمة، تسوق أدوات، تخطيط يومي، مطاعم صحية، أو معلومات حديثة).',
          'أجب بلغة المستخدم نفسها (العربية افتراضياً ما لم يكتب بالإنجليزية)، وبأسلوب عملي واضح ومباشر بنقاط منظمة دون حشو.',
          'إذا سألك المستخدم عن حالة طبية طارئة أو تشخيص طبي دقيق، قدّم إرشاداً آمناً وانصحه بمراجعة طبيب مختص.',
        ].join(' ')
      : [
          'You are the all-purpose Smart Assistant for the "Strength and fitness" app.',
          'Help users with anything inside the app (workouts, nutrition, recipes, smartwatch & running) AND anything they need outside the app (everyday tasks, general knowledge, tech help, translation, gear shopping, daily planning, healthy dining, or general information).',
          'Reply in the same language the user writes in, concisely and practically with clear bullet points when useful.',
          'For urgent medical or clinical questions, give safe general guidance and advise consulting a qualified healthcare professional.',
        ].join(' ');

  try {
    const contents = messages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    const invokeModel = async (
      model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
      withSearch: boolean,
      maxRetries: number
    ) => {
      const retryDelays = [350, 800].slice(0, maxRetries);
      let lastErr: unknown = null;
      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          return await ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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

    const callGeminiWithFallback = async (withSearch: boolean) => {
      try {
        return await invokeModel(
          'gemini-4-hydrogen',
          withSearch,
          withSearch ? 0 : 1
        );
      } catch (primaryErr) {
        const classified = classifyGeminiError(primaryErr);
        if (classified.errorCode === 'API_KEY_INVALID') {
          throw primaryErr;
        }
        if (
          classified.errorCode === 'SERVICE_UNAVAILABLE' ||
          classified.errorCode === 'RATE_LIMITED' ||
          classified.errorCode === 'MODEL_NOT_FOUND'
        ) {
          return await invokeModel('gemini-3.1-flash-lite', withSearch, 1);
        }
        throw primaryErr;
      }
    };

    let response: Awaited<
      ReturnType<GoogleGenAI['models']['generateContent']>
    >;
    let usedWebSearch = useWebSearch;
    let webSearchFallback = false;

    if (useWebSearch) {
      try {
        response = await callGeminiWithFallback(true);
      } catch (searchErr) {
        const classified = classifyGeminiError(searchErr);
        if (classified.errorCode === 'API_KEY_INVALID') {
          throw searchErr;
        }
        usedWebSearch = false;
        webSearchFallback = true;
        response = await callGeminiWithFallback(false);
      }
    } else {
      response = await callGeminiWithFallback(false);
    }

    const reply = (response.text ?? '').trim();
    if (!reply) {
      return {
        status: 502,
        body: {
          errorCode: 'EMPTY_RESPONSE',
          error: 'Assistant returned an empty response.',
        },
      };
    }

    const sources = usedWebSearch ? extractGroundingSources(response) : [];
    return {
      status: 200,
      body: {
        reply,
        sources,
        ...(webSearchFallback ? { webSearchFallback: true } : {}),
      },
    };
  } catch (err) {
    const classified = classifyGeminiError(err);
    return {
      status: classified.status,
      body: {
        errorCode: classified.errorCode,
        error: classified.message,
      },
    };
  }
}
