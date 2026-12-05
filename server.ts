import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  APP_BUILD_CODE,
  APP_RELEASE_DATE,
  APP_RELEASE_HIGHLIGHTS,
  APP_VERSION,
  DEFAULT_ANDROID_APK_URL,
  DEFAULT_ANDROID_APK_VERSION,
} from './src/domain/appVersion.ts';
import {
  computeOrderSummary,
  type PaidPlanTier,
  PLAN_CATALOG,
} from './src/domain/planCatalog.ts';
import type { PaymentMethodId, SubscriptionRecord } from './src/domain/types.ts';

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

interface AssistantRequestBody {
  messages?: unknown;
  lang?: unknown;
  useWebSearch?: unknown;
}

interface GroundingSource {
  title: string;
  uri: string;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function readFirebaseAuthDomain(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        authDomain?: string;
      };
      if (parsed.authDomain && /^[a-z0-9.-]+$/i.test(parsed.authDomain)) {
        return parsed.authDomain;
      }
    }
  } catch {
    // Fallback below
  }
  return 'serious-ability-5drm3.firebaseapp.com';
}

function createGeminiClient(): GoogleGenAI | null {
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
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      errorCode: 'API_KEY_INVALID',
      message: 'Gemini API key is invalid or unauthorized.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      errorCode: 'RATE_LIMITED',
      message: 'Assistant quota temporarily reached. Please try again shortly.',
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
    message: 'Failed to generate assistant response. Please try again.',
  };
}

async function startServer() {
  const app = express();
  const firebaseAuthDomain = readFirebaseAuthDomain();

  // Reverse-proxy Firebase Auth helper endpoints on the same origin so
  // signInWithRedirect & auth iframes work under 3rd-party storage partitioning
  // (Chrome Android WebAPK, mobile browsers, and Safari).
  app.use(['/__/auth', '/__/firebase'], async (req, res) => {
    try {
      const targetUrl = `https://${firebaseAuthDomain}${req.originalUrl}`;
      const forwardHeaders = new Headers();
      for (const headerName of [
        'accept',
        'accept-language',
        'content-type',
        'cookie',
        'user-agent',
      ]) {
        const val = req.headers[headerName];
        if (typeof val === 'string' && val.length > 0) {
          forwardHeaders.set(headerName, val);
        }
      }
      forwardHeaders.set('host', firebaseAuthDomain);

      let bodyBuffer: Buffer | undefined;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        if (chunks.length > 0) {
          bodyBuffer = Buffer.concat(chunks);
        }
      }

      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers: forwardHeaders,
        body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
        redirect: 'manual',
      });

      const reqHost = req.get('host');
      const reqProto =
        (typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto'].split(',')[0].trim()
          : req.protocol) || 'https';

      upstream.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (
          lower === 'content-encoding' ||
          lower === 'content-length' ||
          lower === 'transfer-encoding' ||
          lower === 'connection' ||
          lower === 'set-cookie' ||
          lower === 'alt-svc'
        ) {
          return;
        }
        if (
          lower === 'location' &&
          reqHost &&
          value.startsWith(`https://${firebaseAuthDomain}/__/`)
        ) {
          const rewritten = value.replace(
            `https://${firebaseAuthDomain}`,
            `${reqProto}://${reqHost}`
          );
          res.setHeader('location', rewritten);
          return;
        }
        res.setHeader(key, value);
      });

      const getSetCookie = (
        upstream.headers as unknown as { getSetCookie?: () => string[] }
      ).getSetCookie;
      if (typeof getSetCookie === 'function') {
        const cookies = getSetCookie
          .call(upstream.headers)
          .map((c) => c.replace(/;\s*Domain=[^;]+/gi, ''));
        if (cookies.length > 0) {
          res.setHeader('set-cookie', cookies);
        }
      }

      res.status(upstream.status);
      const payload = Buffer.from(await upstream.arrayBuffer());
      res.send(payload);
    } catch {
      res.status(502).type('text/plain').send('Auth proxy unavailable.');
    }
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const assetLinksPath = path.resolve(
      __dirname,
      'public/.well-known/assetlinks.json'
    );
    type AssetLinkStatement = {
      relation?: string[];
      target?: {
        namespace?: string;
        package_name?: string;
        sha256_cert_fingerprints?: string[];
      };
    };

    let statements: AssetLinkStatement[] = [];
    try {
      if (fs.existsSync(assetLinksPath)) {
        const parsed = JSON.parse(fs.readFileSync(assetLinksPath, 'utf8'));
        if (Array.isArray(parsed)) {
          statements = parsed as AssetLinkStatement[];
        }
      }
    } catch {
      statements = [];
    }

    const extraFingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS ?? '')
      .split(/[\s,;]+/)
      .map((fp) => fp.trim().toUpperCase())
      .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));

    if (extraFingerprints.length > 0) {
      let matchedPrimary = false;
      statements = statements.map((entry) => {
        if (entry?.target?.package_name === 'com.strengthandfitness.app') {
          matchedPrimary = true;
          const merged = Array.from(
            new Set([
              ...(entry.target.sha256_cert_fingerprints ?? []),
              ...extraFingerprints,
            ])
          );
          return {
            ...entry,
            target: {
              ...entry.target,
              sha256_cert_fingerprints: merged,
            },
          };
        }
        return entry;
      });
      if (!matchedPrimary) {
        statements.unshift({
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'com.strengthandfitness.app',
            sha256_cert_fingerprints: extraFingerprints,
          },
        });
      }
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(statements);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  function getConfiguredEnvApkUrl(): string {
    const primary = (process.env.VITE_ANDROID_APK_URL ?? '').trim();
    if (primary) return primary;
    return (process.env.ANDROID_APK_URL ?? '').trim();
  }

  app.get('/api/apk-status', (_req, res) => {
    const envApkUrl = getConfiguredEnvApkUrl();
    const candidates = [
      path.resolve(__dirname, 'public/downloads/Strength-and-fitness.apk'),
      path.resolve(__dirname, 'dist/downloads/Strength-and-fitness.apk'),
    ];
    const targetPath = candidates.find((p) => fs.existsSync(p)) ?? null;
    const sizeBytes = targetPath ? fs.statSync(targetPath).size : null;
    const resolvedUrl =
      envApkUrl ||
      (targetPath ? '/downloads/Strength-and-fitness.apk' : '') ||
      DEFAULT_ANDROID_APK_URL;
    res.json({
      available: Boolean(resolvedUrl),
      url: resolvedUrl || null,
      sizeBytes,
    });
  });

  app.get('/api/app-version', (_req, res) => {
    const envApkUrl = getConfiguredEnvApkUrl();
    const candidates = [
      path.resolve(__dirname, 'public/downloads/Strength-and-fitness.apk'),
      path.resolve(__dirname, 'dist/downloads/Strength-and-fitness.apk'),
    ];
    const targetPath = candidates.find((p) => fs.existsSync(p)) ?? null;
    const apkSizeBytes = targetPath ? fs.statSync(targetPath).size : null;
    const resolvedUrl =
      envApkUrl ||
      (targetPath ? '/downloads/Strength-and-fitness.apk' : '') ||
      DEFAULT_ANDROID_APK_URL;
    const apkAvailable = Boolean(resolvedUrl);
    const apkVersion = envApkUrl || targetPath ? APP_VERSION : DEFAULT_ANDROID_APK_VERSION;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      version: APP_VERSION,
      buildCode: APP_BUILD_CODE,
      releasedAt: APP_RELEASE_DATE,
      appName: 'Strength and fitness',
      apkAvailable,
      apkUrl: resolvedUrl || null,
      apkVersion: apkAvailable ? apkVersion : null,
      apkSizeBytes,
      highlights: APP_RELEASE_HIGHLIGHTS,
    });
  });

  const SERVER_PROMO_CODES: Record<string, number> = {
    AZM20: 20,
    WELCOME20: 20,
    PRO10: 10,
  };

  function getStripeSecretKey(): string {
    const raw = (process.env.STRIPE_SECRET_KEY ?? '').trim();
    return raw.startsWith('sk_') ? raw : '';
  }

  function parsePaidTier(raw: unknown): PaidPlanTier | null {
    return raw === 'pro_monthly' ||
      raw === 'pro_annual' ||
      raw === 'coach_monthly'
      ? raw
      : null;
  }

  function parsePaymentMethod(raw: unknown): PaymentMethodId {
    if (raw === 'wallet' || raw === 'instant') return raw;
    return 'card';
  }

  function getFreeSubscriptionCodeSet(): Set<string> {
    const raw = (process.env.FREE_SUBSCRIPTION_CODES ?? '').trim();
    const set = new Set<string>();
    if (!raw) return set;
    for (const token of raw.split(/[\s,;]+/)) {
      const clean = token.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
      if (clean.length >= 4) {
        set.add(clean);
      }
    }
    return set;
  }

  function normalizePromoCode(raw: unknown): {
    code: string;
    discountPercent: number;
    valid: boolean;
  } {
    if (typeof raw !== 'string') {
      return { code: '', discountPercent: 0, valid: false };
    }
    const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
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

  function resolveAppBaseUrl(req: express.Request): string {
    const configured = (process.env.APP_URL ?? '').trim();
    if (configured && /^https?:\/\/[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(configured)) {
      return configured.replace(/\/+$/, '');
    }
    const host = (req.get('host') ?? '').trim();
    const safeHost = /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? host : `localhost:${PORT}`;
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto =
      typeof protoHeader === 'string' && protoHeader.split(',')[0].trim() === 'http'
        ? 'http'
        : safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1')
        ? 'http'
        : 'https';
    return `${proto}://${safeHost}`;
  }

  function buildReceiptId(prefix: string = 'SF'): string {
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

  app.get('/api/payments/config', (_req, res) => {
    const stripeConfigured = Boolean(getStripeSecretKey());
    const paymentLinkConfigured = Boolean(
      (process.env.VITE_STRIPE_MONTHLY_URL ?? '').trim() ||
        (process.env.VITE_STRIPE_ANNUAL_URL ?? '').trim()
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      stripeConfigured,
      paymentLinkConfigured,
      availableMethods: ['card', 'wallet', 'instant'],
    });
  });

  app.post('/api/payments/validate-promo', (req, res) => {
    const body = (req.body ?? {}) as { planTier?: unknown; promoCode?: unknown };
    const tier = parsePaidTier(body.planTier);
    if (!tier) {
      res.status(400).json({ error: 'Invalid plan tier.' });
      return;
    }
    const promo = normalizePromoCode(body.promoCode);
    const orderSummary = computeOrderSummary(
      tier,
      promo.discountPercent,
      promo.valid ? promo.code : null
    );
    res.json({
      valid: promo.valid,
      code: promo.code,
      discountPercent: promo.discountPercent,
      orderSummary,
    });
  });

  app.post('/api/payments/create-checkout-session', async (req, res) => {
    const body = (req.body ?? {}) as {
      planTier?: unknown;
      paymentMethod?: unknown;
      billingEmail?: unknown;
      promoCode?: unknown;
    };

    const tier = parsePaidTier(body.planTier);
    if (!tier) {
      res.status(400).json({ error: 'Invalid subscription plan selected.' });
      return;
    }

    const paymentMethod = parsePaymentMethod(body.paymentMethod);
    let billingEmail: string | undefined;
    if (typeof body.billingEmail === 'string' && body.billingEmail.trim().length > 0) {
      const cleanedEmail = body.billingEmail.trim().slice(0, 160);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
        res.status(400).json({ error: 'Please enter a valid billing email address.' });
        return;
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
    const isFreeAccessCode = orderSummary.totalCents === 0 && Boolean(orderSummary.promoCode);

    if (stripeSecret && paymentMethod !== 'instant' && orderSummary.totalCents > 0) {
      try {
        const baseUrl = resolveAppBaseUrl(req);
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
          res.status(502).json({
            error:
              sessionData.error?.message ||
              'Unable to initialize secure payment checkout right now.',
          });
          return;
        }

        res.json({
          mode: 'stripe',
          checkoutUrl: sessionData.url,
          sessionId: sessionData.id,
          orderSummary,
        });
        return;
      } catch {
        res.status(502).json({
          error: 'Payment service temporarily unreachable. Please try again.',
        });
        return;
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

    res.json({
      mode: 'direct',
      subscription,
      orderSummary: effectiveSummary,
    });
  });

  app.post('/api/support/ticket', (req, res) => {
    const body = (req.body ?? {}) as {
      senderName?: unknown;
      contactEmail?: unknown;
      category?: unknown;
      subject?: unknown;
      message?: unknown;
      appVersion?: unknown;
    };

    const senderName =
      typeof body.senderName === 'string' ? body.senderName.trim().slice(0, 80) : '';
    const contactEmail =
      typeof body.contactEmail === 'string' ? body.contactEmail.trim().slice(0, 254) : '';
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
      res.status(400).json({ error: 'Please enter your name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      res.status(400).json({ error: 'Please enter a valid contact email address.' });
      return;
    }
    if (!category) {
      res.status(400).json({ error: 'Invalid support category.' });
      return;
    }
    if (subject.length < 2) {
      res.status(400).json({ error: 'Please enter a brief subject.' });
      return;
    }
    if (message.length < 5) {
      res.status(400).json({ error: 'Please describe the issue or request (at least 5 characters).' });
      return;
    }

    const ticketId = `SUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    res.json({
      ticketId,
      receivedAt: Date.now(),
      appVersion,
      developerEmail: 'abdulkarimkhatib042@gmail.com',
    });
  });

  app.post('/api/payments/verify-session', async (req, res) => {
    const body = (req.body ?? {}) as { sessionId?: unknown };
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    if (!/^cs_(test|live)_[a-zA-Z0-9]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid checkout session identifier.' });
      return;
    }

    const stripeSecret = getStripeSecretKey();
    if (!stripeSecret) {
      res.status(503).json({ error: 'Stripe verification is not enabled on server.' });
      return;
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
        res.status(502).json({ error: 'Unable to verify payment session.' });
        return;
      }

      const paid =
        session.payment_status === 'paid' || session.status === 'complete';
      if (!paid) {
        res.json({ verified: false });
        return;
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

      res.json({ verified: true, subscription });
    } catch {
      res.status(502).json({ error: 'Payment verification failed. Please retry.' });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    const body = (req.body ?? {}) as AssistantRequestBody;
    const messages = sanitizeMessages(body.messages);
    if (messages.length === 0 || messages[messages.length - 1]?.role !== 'user') {
      res.status(400).json({
        errorCode: 'INVALID_REQUEST',
        error: 'A non-empty user message is required.',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        errorCode: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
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
            classified.errorCode === 'RATE_LIMITED'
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
          // Retry with direct Gemini generation when Search Grounding quota/tool is unavailable
          usedWebSearch = false;
          webSearchFallback = true;
          response = await callGeminiWithFallback(false);
        }
      } else {
        response = await callGeminiWithFallback(false);
      }

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          errorCode: 'EMPTY_RESPONSE',
          error: 'Assistant returned an empty response.',
        });
        return;
      }

      const sources = usedWebSearch ? extractGroundingSources(response) : [];
      res.json({
        reply,
        sources,
        ...(webSearchFallback ? { webSearchFallback: true } : {}),
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({
        errorCode: classified.errorCode,
        error: classified.message,
      });
    }
  });

  // Catch-all for unmatched /api/* routes so Express/Vite never return HTML on API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // JSON error handler for malformed JSON bodies or unexpected errors on /api/*
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!req.path.startsWith('/api')) {
        next(err);
        return;
      }
      if (res.headersSent) {
        next(err);
        return;
      }
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const safeStatus = status >= 400 && status < 600 ? status : 500;
      const message =
        safeStatus === 400 || err instanceof SyntaxError
          ? 'Invalid JSON request payload.'
          : 'Unexpected server error while processing API request.';
      res.status(safeStatus).json({ error: message });
    }
  );

  // Always serve signed APK download with proper filename header, or 404 if absent
  app.get(
    ['/downloads/Strength-and-fitness.apk', '/downloads/AzmFit.apk'],
    (_req, res) => {
      const candidates = [
        path.resolve(__dirname, 'public/downloads/Strength-and-fitness.apk'),
        path.resolve(__dirname, 'dist/downloads/Strength-and-fitness.apk'),
      ];
      const targetPath = candidates.find((p) => fs.existsSync(p)) ?? null;

      if (!targetPath) {
        res.status(404).type('text/plain').send('APK package not found.');
        return;
      }

      const stat = fs.statSync(targetPath);
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Strength-and-fitness.apk"'
      );
      fs.createReadStream(targetPath).pipe(res);
    }
  );

  let useViteDev = !IS_PROD;
  if (useViteDev) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      useViteDev = false;
    }
  }

  if (!useViteDev) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false, dotfiles: 'allow' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
