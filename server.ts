import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type AssistantQuotaDeps,
  type AuthUserContext,
  createCheckoutSessionPayload,
  createSupportTicketPayload,
  generateAssistantChatPayload,
  getApkStatusPayload,
  getAppVersionPayload,
  getPaymentsConfigPayload,
  getRuntimeHealthPayload,
  normalizeClientErrorReport,
  type PaymentBackendDeps,
  processStripeWebhookPayload,
  resolveSafeBaseUrl,
  validatePromoPayload,
  verifyStripeSessionPayload,
} from './api/_lib/backendCore.ts';
import {
  activateOneTimeTrialInFirestore,
  cancelUserSubscriptionInFirestore,
  consumeFirestoreAssistantQuota,
  deleteUserServerAccountDocs,
  findUidByStripeCustomerId,
  getUserSubscriptionRecord,
  redeemFreeAccessCodeInFirestore,
  saveStripeSubscriptionInFirestore,
  validateFreeAccessCodeInFirestore,
  verifyFirebaseBearerToken,
} from './api/_lib/firebaseAdmin.ts';
import {
  checkDistributedRateLimit,
  clearPromoInvalidAttempts,
  consumeAssistantDailyQuota,
  getPromoLockoutStatus,
  recordPromoInvalidAttempt,
} from './api/_lib/rateLimit.ts';
import {
  buildContentSecurityPolicy,
  buildCorsHeaders,
  checkOriginOrBearerPolicy,
  isTrustedOrigin,
  publicErrorMessage,
  sanitizePlainJsonObject,
  SECURITY_RESPONSE_HEADERS,
} from './api/_lib/securityShared.ts';
import { logError, logInfo, logWarn } from './api/_lib/logger.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveListenPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  for (const arg of process.argv) {
    if (arg.startsWith('--port=')) {
      const cliPort = Number(arg.slice('--port='.length));
      if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
    }
  }
  const envPort = Number(process.env.PORT);
  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}

const PORT = resolveListenPort();
const distDir = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const isExplicitDev =
  process.env.npm_lifecycle_event === 'dev' ||
  process.env.NODE_ENV === 'development' ||
  process.execArgv.some((arg) => arg.includes('tsx'));
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (!isExplicitDev &&
    (Boolean(process.env.K_SERVICE) ||
      Boolean(process.env.K_REVISION) ||
      fs.existsSync(distIndexPath)));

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

function getExpressClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

const expressPaymentDeps: PaymentBackendDeps = {
  getPromoLockoutStatus,
  recordPromoInvalidAttempt,
  clearPromoInvalidAttempts,
  validateFreeCodeInDb: validateFreeAccessCodeInFirestore,
  activateOneTimeTrial: activateOneTimeTrialInFirestore,
  redeemFreeAccessCode: redeemFreeAccessCodeInFirestore,
  saveStripeSubscription: saveStripeSubscriptionInFirestore,
  findUidByStripeCustomerId,
  cancelUserSubscription: cancelUserSubscriptionInFirestore,
};

const expressAssistantDeps: AssistantQuotaDeps = {
  isUserActivePro: async (uid: string) => {
    const res = await getUserSubscriptionRecord(uid);
    return res.ok ? res.isActivePro : false;
  },
  consumeQuota: async ({ uid, limit }) =>
    consumeAssistantDailyQuota({
      uid,
      limit,
      firestoreFallback: consumeFirestoreAssistantQuota,
    }),
};

async function guardExpressApi(
  req: express.Request,
  res: express.Response,
  bucket: string,
  maxRequestsPerMinute: number,
  options?: { requireAuth?: boolean; keyByIpOnly?: boolean; hourlyLimit?: number }
): Promise<{ ok: true; auth: AuthUserContext | null; ip: string } | { ok: false }> {
  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const hasBearerAuth = /^Bearer\s+.+/i.test(authHeader.trim());

  let verifiedAuth: AuthUserContext | null = null;
  if (options?.requireAuth || hasBearerAuth) {
    const authRes = await verifyFirebaseBearerToken(authHeader);
    if (authRes.ok === false) {
      if (options?.requireAuth) {
        logWarn('express_auth_rejected', {
          requestId: res.locals.requestId,
          bucket,
          errorCode: authRes.errorCode,
        });
        res.status(authRes.status).json({
          errorCode: authRes.errorCode,
          error: authRes.error,
        });
        return { ok: false };
      }
    } else {
      verifiedAuth = { uid: authRes.uid, email: authRes.email };
    }
  }

  const ip = getExpressClientIp(req);
  const identifier =
    options?.keyByIpOnly || !verifiedAuth?.uid
      ? `ip:${ip}`
      : `uid:${verifiedAuth.uid}`;

  const result = await checkDistributedRateLimit({
    bucket,
    identifier,
    maxRequests: maxRequestsPerMinute,
    windowSec: 60,
  });

  if (result.allowed === false) {
    logWarn('express_rate_limited', {
      requestId: res.locals.requestId,
      bucket,
      identifier,
      retryAfterSec: result.retryAfterSec,
      provider: result.provider,
    });
    res.setHeader('Retry-After', String(result.retryAfterSec));
    res.status(429).json({
      errorCode: 'RATE_LIMITED',
      retryAfterSec: result.retryAfterSec,
      error: 'Too many requests. Please slow down and try again shortly.',
    });
    return { ok: false };
  }

  if (options?.hourlyLimit && options.hourlyLimit > 0) {
    const hourlyResult = await checkDistributedRateLimit({
      bucket: `${bucket}_hourly`,
      identifier,
      maxRequests: options.hourlyLimit,
      windowSec: 3600,
    });
    if (hourlyResult.allowed === false) {
      logWarn('express_hourly_rate_limited', {
        requestId: res.locals.requestId,
        bucket,
        identifier,
        retryAfterSec: hourlyResult.retryAfterSec,
        provider: hourlyResult.provider,
      });
      res.setHeader('Retry-After', String(hourlyResult.retryAfterSec));
      res.status(429).json({
        errorCode: 'HOURLY_RATE_LIMITED',
        retryAfterSec: hourlyResult.retryAfterSec,
        error: `Hourly limit reached (${options.hourlyLimit} requests/hour). Please try again in ${Math.max(1, Math.ceil(hourlyResult.retryAfterSec / 60))} minute(s).`,
      });
      return { ok: false };
    }
  }

  return { ok: true, auth: verifiedAuth, ip };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const firebaseAuthDomain = readFirebaseAuthDomain();

  // Global security headers & production HTTPS enforcement
  app.use((req, res, next) => {
    for (const [header, value] of Object.entries(SECURITY_RESPONSE_HEADERS)) {
      res.setHeader(header, value);
    }
    if (IS_PROD) {
      res.setHeader(
        'Content-Security-Policy',
        buildContentSecurityPolicy({
          upgradeInsecureRequests:
            process.env.DISABLE_HTTPS_REDIRECT !== 'true',
          allowAiStudioFraming: Boolean(process.env.K_SERVICE),
        })
      );
    }

    if (IS_PROD && process.env.DISABLE_HTTPS_REDIRECT !== 'true') {
      const rawHost = (
        (typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : req.get('host')) ?? ''
      )
        .split(',')[0]
        .trim();
      const forwardedProto =
        typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
          : '';
      const ua = String(req.headers['user-agent'] ?? '');
      const isHealthProbe =
        req.path === '/api/health' ||
        ua.includes('GoogleHC') ||
        ua.includes('kube-probe');
      const isLocal =
        !rawHost ||
        rawHost.startsWith('localhost') ||
        rawHost.startsWith('127.0.0.1');
      if (!isLocal && forwardedProto === 'http' && !isHealthProbe) {
        const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : '';
        if (safeHost) {
          res.redirect(308, `https://${safeHost}${req.originalUrl}`);
          return;
        }
      }
    }
    next();
  });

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
    } catch (err) {
      logError('firebase_auth_proxy_unavailable', err, { path: req.path });
      res.status(502).type('text/plain').send('Auth proxy unavailable.');
    }
  });

  // Mount Stripe raw-body webhook BEFORE express.json() so HMAC signature verification sees exact bytes
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req, res) => {
      const requestId = `req_${crypto.randomBytes(6).toString('hex')}`;
      res.locals.requestId = requestId;
      res.setHeader('X-Request-Id', requestId);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      const ip = getExpressClientIp(req);
      const rl = await checkDistributedRateLimit({
        bucket: 'stripe_webhook',
        identifier: `ip:${ip}`,
        maxRequests: 120,
        windowSec: 60,
      });
      if (rl.allowed === false) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        res.status(429).json({ errorCode: 'RATE_LIMITED', error: 'Too many requests.' });
        return;
      }
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body.toString('utf8')
          : typeof req.body === 'string'
          ? req.body
          : '';
        const sigHeader =
          typeof req.headers['stripe-signature'] === 'string'
            ? req.headers['stripe-signature']
            : null;
        const result = await processStripeWebhookPayload(
          rawBody,
          sigHeader,
          expressPaymentDeps
        );
        if (result.status === 200) {
          logInfo('express_stripe_webhook_processed', {
            requestId,
            eventType: (result.body as { eventType?: string })?.eventType,
          });
        } else {
          logWarn('express_stripe_webhook_rejected', {
            requestId,
            status: result.status,
            errorCode: (result.body as { errorCode?: string })?.errorCode,
          });
        }
        res.status(result.status).json(result.body);
      } catch (err) {
        logError('express_stripe_webhook_failed', err, { requestId });
        res.status(500).json({
          errorCode: 'INTERNAL_ERROR',
          error: publicErrorMessage(err, 'Unable to process Stripe webhook.'),
        });
      }
    }
  );

  app.use('/api', (req, res, next) => {
    const incomingId =
      typeof req.headers['x-request-id'] === 'string' &&
      /^[a-zA-Z0-9_-]{8,64}$/.test(req.headers['x-request-id'].trim())
        ? req.headers['x-request-id'].trim()
        : `req_${crypto.randomBytes(6).toString('hex')}`;
    res.locals.requestId = incomingId;
    res.setHeader('X-Request-Id', incomingId);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const origin =
      typeof req.headers.origin === 'string' ? req.headers.origin : null;
    const referer =
      typeof req.headers.referer === 'string' ? req.headers.referer : null;
    const host =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host']
        : req.get('host')) ?? null;
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const hasBearerAuth = /^Bearer\s+.+/i.test(authHeader.trim());

    if (req.method === 'OPTIONS') {
      if (origin && !isTrustedOrigin(origin, host)) {
        res.status(403).end();
        return;
      }
      for (const [k, v] of Object.entries(buildCorsHeaders(origin, host))) {
        res.setHeader(k, v);
      }
      res.status(204).end();
      return;
    }

    const originCheck = checkOriginOrBearerPolicy({
      method: req.method,
      originHeader: origin,
      refererHeader: referer,
      hostHeader: host,
      hasBearerAuth,
    });
    if (originCheck.allowed === false) {
      logWarn('express_origin_rejected', {
        requestId: incomingId,
        path: req.path,
        origin,
        host,
        reason: originCheck.reason,
      });
      res.status(403).json({
        errorCode: originCheck.reason,
        error:
          originCheck.reason === 'ORIGIN_REQUIRED'
            ? 'Missing Origin header or authentication token on state-changing request.'
            : 'Cross-origin request rejected.',
      });
      return;
    }

    for (const [k, v] of Object.entries(buildCorsHeaders(origin, host))) {
      res.setHeader(k, v);
    }
    next();
  });

  app.use('/api', express.json({ limit: '128kb' }));
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const sanitized = sanitizePlainJsonObject(req.body ?? {});
      if (!sanitized) {
        res.status(400).json({
          errorCode: 'INVALID_JSON',
          error: 'Request body must be a JSON object.',
        });
        return;
      }
      req.body = sanitized;
    }
    next();
  });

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

  app.get('/api/health', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'health', 120);
    if (guard.ok === false) return;
    try {
      res.json(getRuntimeHealthPayload(__dirname));
    } catch (err) {
      logError('express_health_failed', err, { requestId: res.locals.requestId });
      res.status(500).json({
        ok: false,
        status: 'unhealthy',
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Health check failed.'),
      });
    }
  });

  app.post('/api/monitoring/error', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'monitoring_error', 20);
    if (guard.ok === false) return;
    try {
      const result = normalizeClientErrorReport(req.body);
      if (result.report) {
        logError('client_runtime_error', undefined, {
          requestId: res.locals.requestId,
          ...result.report,
        });
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      logError('express_monitoring_error_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to record error telemetry.'),
      });
    }
  });

  app.get('/api/apk-status', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'apk_status', 60);
    if (guard.ok === false) return;
    try {
      res.json(getApkStatusPayload(__dirname));
    } catch (err) {
      logError('express_apk_status_failed', err, { requestId: res.locals.requestId });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to check APK status.'),
      });
    }
  });

  app.get('/api/app-version', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'app_version', 60);
    if (guard.ok === false) return;
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json(getAppVersionPayload(__dirname));
    } catch (err) {
      logError('express_app_version_failed', err, { requestId: res.locals.requestId });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to retrieve app version.'),
      });
    }
  });

  app.get('/api/payments/config', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'payments_config', 60, {
      requireAuth: true,
    });
    if (guard.ok === false) return;
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json(getPaymentsConfigPayload());
    } catch (err) {
      logError('express_payments_config_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to load payment configuration.'),
      });
    }
  });

  app.post('/api/payments/validate-promo', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'validate_promo', 5, {
      requireAuth: true,
      keyByIpOnly: true,
    });
    if (guard.ok === false) return;
    try {
      const result = await validatePromoPayload(req.body, expressPaymentDeps, {
        uid: guard.auth?.uid ?? null,
        lockoutKey: `ip:${guard.ip}`,
      });
      if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v);
        }
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      logError('express_validate_promo_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to validate promo code.'),
      });
    }
  });

  app.post('/api/payments/create-checkout-session', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'checkout_session', 12, {
      requireAuth: true,
    });
    if (guard.ok === false) return;
    try {
      const protoHeader = req.headers['x-forwarded-proto'];
      const hostHeader =
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : req.get('host');
      const baseUrl = resolveSafeBaseUrl(
        hostHeader,
        typeof protoHeader === 'string' ? protoHeader : req.protocol,
        PORT
      );
      const result = await createCheckoutSessionPayload(
        req.body,
        baseUrl,
        guard.auth,
        expressPaymentDeps
      );
      if (result.status === 200) {
        logInfo('checkout_session_created', {
          requestId: res.locals.requestId,
          uid: guard.auth?.uid,
          mode: (result.body as { mode?: string })?.mode,
        });
      }
      if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v);
        }
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      logError('express_checkout_session_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to create checkout session.'),
      });
    }
  });

  app.post('/api/payments/cancel', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'payments_cancel', 10, {
      requireAuth: true,
    });
    if (guard.ok === false) return;
    try {
      const uid = guard.auth?.uid;
      if (!uid) {
        res.status(401).json({ errorCode: 'AUTH_REQUIRED', error: 'Auth required.' });
        return;
      }
      const cancelled = await cancelUserSubscriptionInFirestore(uid);
      if (cancelled.ok === false) {
        res.status(cancelled.status).json({
          errorCode: cancelled.errorCode,
          ...(cancelled.missingEnvVar ? { missingEnvVar: cancelled.missingEnvVar } : {}),
          error: cancelled.error,
        });
        return;
      }
      res.status(200).json({ subscription: cancelled.subscription });
    } catch (err) {
      logError('express_payments_cancel_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to cancel subscription.'),
      });
    }
  });

  app.post('/api/account/cleanup', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'account_cleanup', 5, {
      requireAuth: true,
    });
    if (guard.ok === false) return;
    try {
      const uid = guard.auth?.uid;
      if (!uid) {
        res.status(401).json({ errorCode: 'AUTH_REQUIRED', error: 'Auth required.' });
        return;
      }
      await deleteUserServerAccountDocs(uid);
      res.status(200).json({ deleted: true });
    } catch (err) {
      logError('express_account_cleanup_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to clean up account server records.'),
      });
    }
  });

  app.post('/api/support/ticket', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'support_ticket', 10);
    if (guard.ok === false) return;
    try {
      const result = createSupportTicketPayload(req.body);
      if (result.status === 200) {
        logInfo('support_ticket_created', {
          requestId: res.locals.requestId,
          ticketId: (result.body as { ticketId?: string })?.ticketId,
        });
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      logError('express_support_ticket_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to create support ticket.'),
      });
    }
  });

  app.post('/api/payments/verify-session', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'verify_session', 15, {
      requireAuth: true,
    });
    if (guard.ok === false) return;
    try {
      const result = await verifyStripeSessionPayload(
        req.body,
        guard.auth,
        expressPaymentDeps
      );
      if (result.status === 200 && (result.body as { verified?: boolean })?.verified) {
        logInfo('checkout_session_verified', {
          requestId: res.locals.requestId,
          uid: guard.auth?.uid,
        });
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      logError('express_verify_session_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to verify payment session.'),
      });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    const guard = await guardExpressApi(req, res, 'assistant_chat', 15, {
      requireAuth: true,
      hourlyLimit: 15,
    });
    if (guard.ok === false) return;
    try {
      const result = await generateAssistantChatPayload(
        req.body,
        guard.auth,
        expressAssistantDeps
      );
      const bodyMeta = result.body as {
        errorCode?: string;
        error?: string;
        details?: string;
        model?: string;
      };
      if (result.status >= 400) {
        logError('express_assistant_upstream_error', undefined, {
          requestId: res.locals.requestId,
          status: result.status,
          errorCode: bodyMeta?.errorCode,
          model: bodyMeta?.model,
          details: bodyMeta?.details || bodyMeta?.error,
        });
      }
      if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v);
        }
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      logError('express_assistant_chat_failed', err, {
        requestId: res.locals.requestId,
      });
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(
          err,
          'Unexpected server error while contacting Smart Assistant.'
        ),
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
      if (safeStatus >= 500) {
        logError('express_api_unhandled_error', err, {
          requestId: res.locals.requestId,
          path: req.path,
          status: safeStatus,
        });
      }
      const message =
        safeStatus === 413
          ? 'Request payload exceeds maximum allowed size.'
          : safeStatus === 400 || err instanceof SyntaxError
          ? 'Invalid JSON request payload.'
          : 'Unexpected server error while processing API request.';
      res.status(safeStatus).json({ error: message });
    }
  );

  // Always serve signed APK download with proper filename header, or 404 if absent
  app.get(
    [
      '/downloads/Strength-and-fitness.apk',
      '/downloads/Strength.and.fitness.apk',
      '/downloads/AzmFit.apk',
    ],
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
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      useViteDev = false;
    }
  }

  if (!useViteDev) {
    app.use(
      express.static(distDir, {
        index: false,
        dotfiles: 'allow',
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/') && !normalized.includes('/assets/aistudio/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(webp|png|jpg|jpeg|svg|ico|woff2)$/i.test(normalized)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=2592000, stale-while-revalidate=86400'
            );
          } else if (/(sw\.js|dev-sw\.js|workbox-.*\.js|manifest\.webmanifest|\.html)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          } else if (/(sitemap\.xml|robots\.txt)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
    interface ViteManifestEntry {
      file?: string;
      imports?: string[];
    }
    let cachedIndexHtml: string | null = null;
    let cachedManifest: Record<string, ViteManifestEntry> | null = null;

    const resolvePreloadTagsForPath = (
      requestPath: string,
      baseHtml: string
    ): string => {
      if (!cachedManifest) {
        const manifestPath = path.join(distDir, '.vite', 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          try {
            cachedManifest = JSON.parse(
              fs.readFileSync(manifestPath, 'utf8')
            ) as Record<string, ViteManifestEntry>;
          } catch {
            cachedManifest = {};
          }
        } else {
          cachedManifest = {};
        }
      }

      const normalizedPath = requestPath.replace(/\/+$/, '') || '/';
      const entryKeys =
        normalizedPath === '/download' || normalizedPath === '/website'
          ? [
              'src/components/WebsitePortalShell.tsx',
              'src/components/DownloadWebsitePage.tsx',
              'src/domain/i18nWebsite.ts',
            ]
          : normalizedPath === '/privacy-policy' ||
            normalizedPath === '/privacy' ||
            normalizedPath === '/delete-account'
          ? ['src/components/CompliancePortalShell.tsx', 'src/domain/i18n.ts']
          : ['src/App.tsx', 'src/domain/i18n.ts'];

      const seenKeys = new Set<string>();
      const files = new Set<string>();
      const collectStaticImports = (key: string, depth: number) => {
        if (depth > 4 || seenKeys.has(key) || key === 'index.html') return;
        seenKeys.add(key);
        const node = cachedManifest?.[key];
        if (!node) return;
        if (node.file && node.file.endsWith('.js')) {
          files.add(node.file);
        }
        if (Array.isArray(node.imports)) {
          for (const imp of node.imports) {
            collectStaticImports(imp, depth + 1);
          }
        }
      };

      for (const key of entryKeys) {
        collectStaticImports(key, 0);
      }

      const tags: string[] = [];
      for (const file of files) {
        const href = `/${file.replace(/^\/+/, '')}`;
        if (!baseHtml.includes(href)) {
          tags.push(`<link rel="modulepreload" crossorigin href="${href}" />`);
        }
      }
      return tags.join('\n    ');
    };

    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (!fs.existsSync(distIndexPath)) {
        res.status(503).type('text/plain').send('Application build not ready.');
        return;
      }
      if (!cachedIndexHtml) {
        cachedIndexHtml = fs.readFileSync(distIndexPath, 'utf8');
      }
      const protoHeader = req.headers['x-forwarded-proto'];
      const hostHeader =
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : req.get('host');
      const baseUrl = resolveSafeBaseUrl(
        hostHeader,
        typeof protoHeader === 'string' ? protoHeader : req.protocol,
        PORT
      );
      const safePath = req.path.replace(/[^a-zA-Z0-9/._-]/g, '') || '/';
      const pageUrl = `${baseUrl}${safePath.startsWith('/') ? safePath : `/${safePath}`}`;
      const defaultOrigin = 'https://strengthandfitness.app';
      const routePreloads = resolvePreloadTagsForPath(safePath, cachedIndexHtml);
      let htmlWithAbsMeta = cachedIndexHtml
        .replace(`<link rel="canonical" href="${defaultOrigin}/"`, `<link rel="canonical" href="${pageUrl}"`)
        .replace(`property="og:url" content="${defaultOrigin}/"`, `property="og:url" content="${pageUrl}"`)
        .replace(`name="twitter:url" content="${defaultOrigin}/"`, `name="twitter:url" content="${pageUrl}"`)
        .replaceAll(defaultOrigin, baseUrl);
      const normalizedSafePath = safePath.replace(/\/+$/, '') || '/';
      if (
        normalizedSafePath === '/privacy-policy' ||
        normalizedSafePath === '/privacy' ||
        normalizedSafePath === '/delete-account'
      ) {
        htmlWithAbsMeta = htmlWithAbsMeta.replace(
          /<link\s+[^>]*href="\/hero-cover(?:-sm)?\.webp"[^>]*>\s*/gi,
          ''
        );
      }
      if (routePreloads) {
        htmlWithAbsMeta = htmlWithAbsMeta.replace(
          '</head>',
          `    ${routePreloads}\n  </head>`
        );
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.type('text/html; charset=utf-8').send(htmlWithAbsMeta);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Server listening on http://0.0.0.0:${PORT} (${useViteDev ? 'vite-dev' : 'production'})`
    );
  });

  server.on('error', (err) => {
    logError('http_server_bind_failed', err, { port: PORT });
    process.exit(1);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 4000).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

process.on('unhandledRejection', (reason) => {
  logError('process_unhandled_rejection', reason);
});

process.on('uncaughtException', (err) => {
  logError('process_uncaught_exception', err);
  process.exit(1);
});

startServer().catch((err) => {
  logError('fatal_server_startup_error', err);
  process.exit(1);
});
