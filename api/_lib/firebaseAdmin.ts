import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { App, ServiceAccount } from 'firebase-admin/app';
import type { Firestore } from 'firebase-admin/firestore';
import { verifyFirebaseIdTokenWithPublicCerts } from './verifyFirebaseJwt.mjs';

export interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
}

export type AdminPaidPlanTier = 'pro_monthly' | 'pro_annual' | 'coach_monthly';
export type AdminPlanTier = 'free' | AdminPaidPlanTier;

export interface AdminSubscriptionRecord {
  tier: AdminPlanTier;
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
  source?: 'trial' | 'free_code' | 'binance' | 'shamcash' | 'cancelled';
  updatedAt?: number;
}

const DEFAULT_PROJECT_ID = 'serious-ability-5drm3';
const DEFAULT_DATABASE_ID =
  'ai-studio-qowafitsmartfitn-35b73b85-404f-4ddb-b24d-08cab6be018c';
const DEFAULT_AUTH_DOMAIN = 'serious-ability-5drm3.firebaseapp.com';

type FirebaseAdminAppModule = typeof import('firebase-admin/app');
type FirebaseAdminAuthModule = typeof import('firebase-admin/auth');
type FirebaseAdminFirestoreModule = typeof import('firebase-admin/firestore');

let cachedAppletConfig: FirebaseAppletConfig | null = null;
let cachedApp: App | null = null;
let cachedFirestore: Firestore | null = null;
let cachedAppModule: FirebaseAdminAppModule | null = null;
let cachedAuthModule: FirebaseAdminAuthModule | null = null;
let cachedFirestoreModule: FirebaseAdminFirestoreModule | null = null;

async function loadFirebaseAdminAppModule(): Promise<FirebaseAdminAppModule> {
  if (cachedAppModule) return cachedAppModule;
  const mod = (await import('firebase-admin/app')) as FirebaseAdminAppModule & {
    default?: FirebaseAdminAppModule;
  };
  cachedAppModule =
    typeof mod.initializeApp === 'function' ? mod : mod.default ?? mod;
  return cachedAppModule;
}

async function loadFirebaseAdminAuthModule(): Promise<FirebaseAdminAuthModule> {
  if (cachedAuthModule) return cachedAuthModule;
  const mod = (await import('firebase-admin/auth')) as FirebaseAdminAuthModule & {
    default?: FirebaseAdminAuthModule;
  };
  cachedAuthModule =
    typeof mod.getAuth === 'function' ? mod : mod.default ?? mod;
  return cachedAuthModule;
}

async function loadFirebaseAdminFirestoreModule(): Promise<FirebaseAdminFirestoreModule> {
  if (cachedFirestoreModule) return cachedFirestoreModule;
  const mod = (await import(
    'firebase-admin/firestore'
  )) as FirebaseAdminFirestoreModule & {
    default?: FirebaseAdminFirestoreModule;
  };
  cachedFirestoreModule =
    typeof mod.getFirestore === 'function' ? mod : mod.default ?? mod;
  return cachedFirestoreModule;
}

function stripSurroundingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function getFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedAppletConfig) return cachedAppletConfig;
  let projectId =
    (process.env.FIREBASE_PROJECT_ID ?? '').trim() ||
    (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '').trim() ||
    DEFAULT_PROJECT_ID;
  let firestoreDatabaseId =
    (process.env.FIREBASE_DATABASE_ID ?? '').trim() || DEFAULT_DATABASE_ID;
  let authDomain = DEFAULT_AUTH_DOMAIN;

  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const cfgPath of candidates) {
    try {
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(
          fs.readFileSync(cfgPath, 'utf8')
        ) as Partial<FirebaseAppletConfig>;
        if (parsed.projectId && !process.env.FIREBASE_PROJECT_ID?.trim()) {
          projectId = parsed.projectId.trim();
        }
        if (
          parsed.firestoreDatabaseId &&
          !process.env.FIREBASE_DATABASE_ID?.trim()
        ) {
          firestoreDatabaseId = parsed.firestoreDatabaseId.trim();
        }
        if (parsed.authDomain) authDomain = parsed.authDomain.trim();
        break;
      }
    } catch {
      // Fallback to defaults / env vars
    }
  }

  cachedAppletConfig = { projectId, firestoreDatabaseId, authDomain };
  return cachedAppletConfig;
}

function normalizePrivateKey(raw: string): string {
  return stripSurroundingQuotes(raw).replace(/\\n/g, '\n');
}

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const envProjectId = (process.env.FIREBASE_PROJECT_ID ?? '').trim();
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT ?? '').trim();
  if (rawJson) {
    const cleaned = stripSurroundingQuotes(rawJson);
    const candidates: string[] = [];
    if (cleaned.startsWith('{')) {
      candidates.push(cleaned);
    } else {
      try {
        const b64Normalized = cleaned
          .replace(/\s+/g, '')
          .replace(/-/g, '+')
          .replace(/_/g, '/');
        candidates.push(
          Buffer.from(b64Normalized, 'base64').toString('utf8').trim()
        );
      } catch {
        // Ignore invalid base64
      }
      candidates.push(cleaned);
    }
    for (const candidate of candidates) {
      if (!candidate.startsWith('{')) continue;
      try {
        const parsed = JSON.parse(candidate) as Record<string, unknown>;
        const parsedProjectId =
          typeof parsed.project_id === 'string'
            ? parsed.project_id.trim()
            : typeof parsed.projectId === 'string'
            ? parsed.projectId.trim()
            : '';
        const projectId = parsedProjectId || envProjectId;
        const clientEmail =
          typeof parsed.client_email === 'string'
            ? parsed.client_email.trim()
            : typeof parsed.clientEmail === 'string'
            ? parsed.clientEmail.trim()
            : '';
        const privateKeyRaw =
          typeof parsed.private_key === 'string'
            ? parsed.private_key
            : typeof parsed.privateKey === 'string'
            ? parsed.privateKey
            : '';
        const privateKey = normalizePrivateKey(privateKeyRaw);
        if (
          projectId &&
          clientEmail &&
          privateKey.includes('BEGIN PRIVATE KEY')
        ) {
          return {
            projectId,
            clientEmail,
            privateKey,
          };
        }
      } catch {
        // Ignore invalid JSON candidate and try next
      }
    }
    console.error(
      '[firebaseAdmin] FIREBASE_SERVICE_ACCOUNT is set but could not be parsed into a valid service account credential.'
    );
  }

  const clientEmail = stripSurroundingQuotes(
    process.env.FIREBASE_CLIENT_EMAIL ?? ''
  );
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY ?? '');
  const { projectId } = getFirebaseAppletConfig();
  if (
    projectId &&
    clientEmail &&
    privateKey &&
    privateKey.includes('BEGIN PRIVATE KEY')
  ) {
    return { projectId, clientEmail, privateKey };
  }

  return null;
}

export async function getAdminAppAsync(): Promise<App> {
  if (cachedApp) return cachedApp;
  const appMod = await loadFirebaseAdminAppModule();
  const existing = appMod.getApps()[0];
  if (existing) {
    cachedApp = existing;
    return existing;
  }

  const envProjectId = (process.env.FIREBASE_PROJECT_ID ?? '').trim();
  const { projectId: configProjectId } = getFirebaseAppletConfig();
  const serviceAccount = parseServiceAccountFromEnv();
  const resolvedProjectId =
    envProjectId || serviceAccount?.projectId || configProjectId;
  if (serviceAccount) {
    try {
      cachedApp = appMod.initializeApp({
        credential: appMod.cert({
          ...serviceAccount,
          projectId: resolvedProjectId,
        }),
        projectId: resolvedProjectId,
      });
      return cachedApp;
    } catch (certErr) {
      console.error(
        '[firebaseAdmin] Failed to initialize with service account certificate (check FIREBASE_SERVICE_ACCOUNT and FIREBASE_PROJECT_ID):',
        certErr
      );
      throw certErr;
    }
  }

  cachedApp = appMod.initializeApp({ projectId: resolvedProjectId });
  return cachedApp;
}

export function hasAdminFirestoreAccess(): boolean {
  try {
    return Boolean(
      parseServiceAccountFromEnv() ||
        (process.env.GOOGLE_APPLICATION_CREDENTIALS ?? '').trim() ||
        (process.env.K_SERVICE ?? '').trim()
    );
  } catch {
    return false;
  }
}

export async function getAdminFirestoreAsync(): Promise<Firestore> {
  if (cachedFirestore) return cachedFirestore;
  const [app, fsMod] = await Promise.all([
    getAdminAppAsync(),
    loadFirebaseAdminFirestoreModule(),
  ]);
  const { firestoreDatabaseId } = getFirebaseAppletConfig();
  cachedFirestore = fsMod.getFirestore(app, firestoreDatabaseId);
  return cachedFirestore;
}

export type VerifiedAuthResult =
  | {
      ok: true;
      uid: string;
      email: string | null;
      emailVerified: boolean;
    }
  | {
      ok: false;
      status: number;
      errorCode: string;
      error: string;
    };

export async function verifyFirebaseBearerToken(
  authHeader: string | null | undefined
): Promise<VerifiedAuthResult> {
  const raw = (authHeader ?? '').trim();
  const match = /^Bearer\s+(.+)$/i.exec(raw);
  const idToken = match?.[1]?.trim() ?? '';
  if (!idToken || idToken.length < 32 || idToken.length > 8192) {
    return {
      ok: false,
      status: 401,
      errorCode: 'AUTH_REQUIRED',
      error: 'Authentication required. Please sign in with your Google account.',
    };
  }

  const checkRevoked =
    (process.env.FIREBASE_CHECK_REVOKED ?? '').trim().toLowerCase() === 'true';
  if (!checkRevoked) {
    const { projectId } = getFirebaseAppletConfig();
    return verifyFirebaseIdTokenWithPublicCerts(idToken, projectId);
  }

  let app: App;
  let authMod: FirebaseAdminAuthModule;
  try {
    [app, authMod] = await Promise.all([
      getAdminAppAsync(),
      loadFirebaseAdminAuthModule(),
    ]);
  } catch (initErr) {
    console.error(
      '[firebaseAdmin] Firebase Admin initialization failed during token verification. Falling back to public cert verification:',
      initErr
    );
    const { projectId } = getFirebaseAppletConfig();
    return verifyFirebaseIdTokenWithPublicCerts(idToken, projectId);
  }

  try {
    const decoded = await authMod.getAuth(app).verifyIdToken(idToken, checkRevoked);
    if (!decoded?.uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(decoded.uid)) {
      return {
        ok: false,
        status: 401,
        errorCode: 'INVALID_AUTH_TOKEN',
        error: 'Invalid authentication token.',
      };
    }
    if (decoded.email_verified !== true) {
      return {
        ok: false,
        status: 403,
        errorCode: 'EMAIL_NOT_VERIFIED',
        error: 'A verified Google email address is required.',
      };
    }
    return {
      ok: true,
      uid: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : null,
      emailVerified: true,
    };
  } catch (err) {
    const code =
      typeof (err as { code?: unknown })?.code === 'string'
        ? (err as { code: string }).code
        : '';
    const isRevoked = code.includes('revoked');
    const isExpired = code.includes('expired');
    return {
      ok: false,
      status: 401,
      errorCode: isRevoked
        ? 'AUTH_TOKEN_REVOKED'
        : isExpired
        ? 'AUTH_TOKEN_EXPIRED'
        : 'INVALID_AUTH_TOKEN',
      error: isRevoked
        ? 'Your sign-in session was revoked. Please sign in again.'
        : isExpired
        ? 'Your sign-in session expired. Please refresh or sign in again.'
        : 'Invalid or expired authentication token.',
    };
  }
}

const GENERIC_SERVER_CONFIG_ERROR_AR =
  'الخدمة غير متاحة مؤقتاً بسبب إعدادات الخادم، يرجى المحاولة لاحقاً';

function getMissingAdminFirestoreError(): {
  ok: false;
  status: number;
  errorCode: string;
  error: string;
} {
  console.error(
    '[firebaseAdmin] Missing required server credentials for Firestore Admin access: FIREBASE_SERVICE_ACCOUNT / FIREBASE_PROJECT_ID.'
  );
  return {
    ok: false,
    status: 503,
    errorCode: 'FIREBASE_ADMIN_UNCONFIGURED',
    error: GENERIC_SERVER_CONFIG_ERROR_AR,
  };
}

function isFirestorePermissionError(err: unknown): boolean {
  const code = (err as { code?: unknown })?.code;
  if (code === 7 || code === 'permission-denied' || code === 'PERMISSION_DENIED') {
    return true;
  }
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('permission_denied') ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('could not load the default credentials')
  );
}

function isScopeAllowedForTier(scope: string, tier: AdminPaidPlanTier): boolean {
  if (scope === 'all') return true;
  if (scope === 'coach') return tier === 'coach_monthly';
  if (scope === 'athlete') return tier === 'pro_monthly' || tier === 'pro_annual';
  return false;
}

export function hashNormalizedEmail(email: string): string {
  return crypto
    .createHash('sha256')
    .update(email.trim().toLowerCase())
    .digest('hex');
}

export function isSubscriptionRecordActive(
  sub: Pick<AdminSubscriptionRecord, 'tier' | 'status' | 'nextBillingAt'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!sub) return false;
  if (sub.status !== 'active') return false;
  if (
    sub.tier !== 'pro_monthly' &&
    sub.tier !== 'pro_annual' &&
    sub.tier !== 'coach_monthly'
  ) {
    return false;
  }
  return (
    typeof sub.nextBillingAt === 'number' &&
    Number.isFinite(sub.nextBillingAt) &&
    sub.nextBillingAt > nowMs
  );
}

export function toClientSubscriptionRecord(
  data: Record<string, unknown> | undefined
): AdminSubscriptionRecord | null {
  if (!data) return null;
  const tier = data.tier;
  if (
    tier !== 'free' &&
    tier !== 'pro_monthly' &&
    tier !== 'pro_annual' &&
    tier !== 'coach_monthly'
  ) {
    return null;
  }
  // Fail-closed: only explicit 'active' status grants active status
  const status = data.status === 'active' ? 'active' : 'cancelled';
  const billingCycle =
    data.billingCycle === 'annual' ||
    data.billingCycle === 'monthly' ||
    data.billingCycle === 'free'
      ? data.billingCycle
      : 'monthly';

  return {
    tier,
    status,
    billingCycle,
    activatedAt:
      typeof data.activatedAt === 'number' ? data.activatedAt : Date.now(),
    nextBillingAt:
      typeof data.nextBillingAt === 'number' ? data.nextBillingAt : null,
    amountPaidUsd:
      typeof data.amountPaidUsd === 'number' ? data.amountPaidUsd : 0,
    currency: 'USD',
    paymentMethodLabel:
      typeof data.paymentMethodLabel === 'string'
        ? data.paymentMethodLabel
        : 'Subscription',
    receiptId: typeof data.receiptId === 'string' ? data.receiptId : 'SF-SERVER',
    ...(typeof data.billingEmail === 'string'
      ? { billingEmail: data.billingEmail }
      : {}),
    ...(typeof data.promoCode === 'string' ? { promoCode: data.promoCode } : {}),
    ...(typeof data.trialUsedAt === 'number'
      ? { trialUsedAt: data.trialUsedAt }
      : {}),
  };
}

export async function getUserSubscriptionRecord(uid: string): Promise<
  | {
      ok: true;
      subscription: AdminSubscriptionRecord | null;
      trialUsedAt: number | null;
      isActivePro: boolean;
    }
  | {
      ok: false;
      status: number;
      errorCode: string;
      error: string;
    }
> {
  if (!hasAdminFirestoreAccess()) {
    return {
      ok: true,
      subscription: null,
      trialUsedAt: null,
      isActivePro: false,
    };
  }
  try {
    const db = await getAdminFirestoreAsync();
    const snap = await db
      .collection('users')
      .doc(uid)
      .collection('subscription')
      .doc('current')
      .get();
    if (!snap.exists) {
      return {
        ok: true,
        subscription: null,
        trialUsedAt: null,
        isActivePro: false,
      };
    }
    const data = snap.data() as Record<string, unknown>;
    const sub = toClientSubscriptionRecord(data);
    const trialUsedAt =
      typeof data.trialUsedAt === 'number' ? data.trialUsedAt : null;
    const isActivePro = isSubscriptionRecordActive(sub, Date.now());
    return {
      ok: true,
      subscription: isActivePro ? sub : null,
      trialUsedAt,
      isActivePro,
    };
  } catch (err) {
    console.error('[firebaseAdmin] getUserSubscriptionRecord failed:', err);
    return {
      ok: false,
      status: 503,
      errorCode: 'FIRESTORE_UNAVAILABLE',
      error: 'Unable to verify subscription state right now.',
    };
  }
}

export async function activateOneTimeTrialInFirestore(input: {
  uid: string;
  tier: 'pro_monthly' | 'coach_monthly';
  billingEmail?: string;
  verifiedEmail?: string;
  receiptId: string;
}): Promise<
  | { ok: true; subscription: AdminSubscriptionRecord }
  | {
      ok: false;
      status: number;
      errorCode: string;
      error: string;
    }
> {
  if (!hasAdminFirestoreAccess()) {
    return getMissingAdminFirestoreError();
  }

  try {
    const db = await getAdminFirestoreAsync();
    const subRef = db
      .collection('users')
      .doc(input.uid)
      .collection('subscription')
      .doc('current');
    const claimRef = db.collection('trial_claims').doc(input.uid);
    const normalizedVerifiedEmail = (input.verifiedEmail ?? '')
      .trim()
      .toLowerCase();
    const emailClaimRef =
      normalizedVerifiedEmail && normalizedVerifiedEmail.includes('@')
        ? db
            .collection('trial_claim_emails')
            .doc(hashNormalizedEmail(normalizedVerifiedEmail))
        : null;

    const result = await db.runTransaction(async (tx) => {
      const reads = emailClaimRef
        ? [tx.get(subRef), tx.get(claimRef), tx.get(emailClaimRef)]
        : [tx.get(subRef), tx.get(claimRef)];
      const [snap, claimSnap, emailClaimSnap] = await Promise.all(reads);
      const data = snap.exists ? (snap.data() as Record<string, unknown>) : {};
      const trialAlreadyUsed =
        (typeof data.trialUsedAt === 'number' && data.trialUsedAt > 0) ||
        claimSnap.exists ||
        Boolean(emailClaimSnap?.exists);
      if (trialAlreadyUsed) {
        return {
          ok: false as const,
          status: 409,
          errorCode: 'TRIAL_ALREADY_USED',
          error:
            'Your 1-month free trial has already been claimed on this account.',
        };
      }
      const existingNext =
        typeof data.nextBillingAt === 'number' &&
        Number.isFinite(data.nextBillingAt)
          ? data.nextBillingAt
          : null;
      if (
        data.status === 'active' &&
        (data.tier === 'pro_monthly' ||
          data.tier === 'pro_annual' ||
          data.tier === 'coach_monthly') &&
        existingNext !== null &&
        existingNext > Date.now()
      ) {
        return {
          ok: false as const,
          status: 409,
          errorCode: 'ALREADY_SUBSCRIBED',
          error: 'You already have an active Pro subscription.',
        };
      }

      const now = Date.now();
      const record: AdminSubscriptionRecord = {
        tier: input.tier,
        status: 'active',
        billingCycle: 'monthly',
        activatedAt: now,
        nextBillingAt: now + 30 * 86_400_000,
        amountPaidUsd: 0,
        currency: 'USD',
        paymentMethodLabel: 'Trial (1 Month)',
        receiptId: input.receiptId,
        ...(input.billingEmail ? { billingEmail: input.billingEmail } : {}),
        trialUsedAt: now,
        source: 'trial',
        updatedAt: now,
      };
      tx.set(subRef, record);
      tx.set(claimRef, {
        uid: input.uid,
        tier: input.tier,
        claimedAt: now,
      });
      if (emailClaimRef) {
        tx.set(emailClaimRef, {
          emailHash: emailClaimRef.id,
          tier: input.tier,
          claimedAt: now,
        });
      }
      return { ok: true as const, subscription: record };
    });
    return result;
  } catch (err) {
    console.error('[firebaseAdmin] activateOneTimeTrialInFirestore failed:', err);
    if (isFirestorePermissionError(err)) {
      return getMissingAdminFirestoreError();
    }
    return {
      ok: false,
      status: 503,
      errorCode: 'FIRESTORE_WRITE_FAILED',
      error: 'Unable to activate free trial right now. Please try again.',
    };
  }
}

export async function validateFreeAccessCodeInFirestore(input: {
  code: string;
  tier: AdminPaidPlanTier;
  uid?: string | null;
  envFreeCodeMatched: boolean;
}): Promise<{
  valid: boolean;
  reason?:
    | 'INVALID'
    | 'NOT_FOUND'
    | 'INACTIVE'
    | 'EXHAUSTED'
    | 'WRONG_SCOPE'
    | 'ALREADY_REDEEMED'
    | 'UNCONFIGURED';
}> {
  if (!/^[A-Z0-9_-]{10,24}$/.test(input.code)) {
    return { valid: false, reason: 'INVALID' };
  }
  if (!hasAdminFirestoreAccess()) {
    return { valid: false, reason: 'UNCONFIGURED' };
  }

  try {
    const db = await getAdminFirestoreAsync();
    if (input.envFreeCodeMatched) {
      const maxEnvUses = Math.max(
        1,
        Math.min(
          10000,
          Number(process.env.FREE_SUBSCRIPTION_CODE_MAX_USES || 1) || 1
        )
      );
      const statsSnap = await db
        .collection('free_code_stats')
        .doc(input.code)
        .get();
      const usedCount = statsSnap.exists
        ? Number((statsSnap.data() as { usedCount?: unknown })?.usedCount ?? 0)
        : 0;
      if (usedCount >= maxEnvUses) {
        return { valid: false, reason: 'EXHAUSTED' };
      }
      if (input.uid) {
        const redemptionSnap = await db
          .collection('free_code_redemptions')
          .doc(`${input.code}_${input.uid}`)
          .get();
        if (redemptionSnap.exists) {
          return { valid: false, reason: 'ALREADY_REDEEMED' };
        }
      }
      return { valid: true };
    }

    const codeSnap = await db.collection('gift_codes').doc(input.code).get();
    if (!codeSnap.exists) {
      return { valid: false, reason: 'NOT_FOUND' };
    }
    const data = codeSnap.data() as {
      active?: boolean;
      usedCount?: number;
      maxUses?: number;
      scope?: string;
    };
    if (!data.active) {
      return { valid: false, reason: 'INACTIVE' };
    }
    if ((data.usedCount ?? 0) >= (data.maxUses ?? 1)) {
      return { valid: false, reason: 'EXHAUSTED' };
    }
    if (!isScopeAllowedForTier(String(data.scope ?? 'all'), input.tier)) {
      return { valid: false, reason: 'WRONG_SCOPE' };
    }
    if (input.uid) {
      const redemptionSnap = await db
        .collection('gift_redemptions')
        .doc(`${input.code}_${input.uid}`)
        .get();
      if (redemptionSnap.exists) {
        return { valid: false, reason: 'ALREADY_REDEEMED' };
      }
    }
    return { valid: true };
  } catch (err) {
    console.error('[firebaseAdmin] validateFreeAccessCodeInFirestore failed:', err);
    return { valid: false, reason: 'UNCONFIGURED' };
  }
}

export async function redeemFreeAccessCodeInFirestore(input: {
  uid: string;
  code: string;
  tier: AdminPaidPlanTier;
  billingCycle: 'monthly' | 'annual';
  intervalDays: number;
  billingEmail?: string;
  receiptId: string;
  envFreeCodeMatched: boolean;
}): Promise<
  | { ok: true; subscription: AdminSubscriptionRecord }
  | {
      ok: false;
      status: number;
      errorCode: string;
      error: string;
    }
> {
  if (!/^[A-Z0-9_-]{10,24}$/.test(input.code)) {
    return {
      ok: false,
      status: 400,
      errorCode: 'INVALID_ACCESS_CODE',
      error: 'Free access codes must be 10–24 valid characters.',
    };
  }
  if (!hasAdminFirestoreAccess()) {
    return getMissingAdminFirestoreError();
  }

  try {
    const db = await getAdminFirestoreAsync();
    const subRef = db
      .collection('users')
      .doc(input.uid)
      .collection('subscription')
      .doc('current');

    return await db.runTransaction(async (tx) => {
      const existingSubSnap = await tx.get(subRef);
      const existingSubData = existingSubSnap.exists
        ? (existingSubSnap.data() as Record<string, unknown>)
        : {};
      const preservedTrialUsedAt =
        typeof existingSubData.trialUsedAt === 'number'
          ? existingSubData.trialUsedAt
          : null;

      if (input.envFreeCodeMatched) {
        const maxEnvUses = Math.max(
          1,
          Math.min(
            10000,
            Number(process.env.FREE_SUBSCRIPTION_CODE_MAX_USES || 1) || 1
          )
        );
        const statsRef = db.collection('free_code_stats').doc(input.code);
        const redemptionRef = db
          .collection('free_code_redemptions')
          .doc(`${input.code}_${input.uid}`);
        const [statsSnap, redemptionSnap] = await Promise.all([
          tx.get(statsRef),
          tx.get(redemptionRef),
        ]);
        if (redemptionSnap.exists) {
          return {
            ok: false as const,
            status: 409,
            errorCode: 'CODE_ALREADY_REDEEMED',
            error: 'This access code has already been redeemed on your account.',
          };
        }
        const usedCount = statsSnap.exists
          ? Number((statsSnap.data() as { usedCount?: unknown })?.usedCount ?? 0)
          : 0;
        if (usedCount >= maxEnvUses) {
          return {
            ok: false as const,
            status: 409,
            errorCode: 'CODE_EXHAUSTED',
            error: 'This access code has reached its maximum redemptions.',
          };
        }

        const now = Date.now();
        const subscription: AdminSubscriptionRecord = {
          tier: input.tier,
          status: 'active',
          billingCycle: input.billingCycle,
          activatedAt: now,
          nextBillingAt: now + input.intervalDays * 86_400_000,
          amountPaidUsd: 0,
          currency: 'USD',
          paymentMethodLabel: 'Access Code (100% Free)',
          receiptId: input.receiptId,
          promoCode: input.code,
          ...(input.billingEmail ? { billingEmail: input.billingEmail } : {}),
          ...(preservedTrialUsedAt ? { trialUsedAt: preservedTrialUsedAt } : {}),
          source: 'free_code',
          updatedAt: now,
        };

        tx.set(statsRef, {
          codeHash: crypto.createHash('sha256').update(input.code).digest('hex'),
          usedCount: usedCount + 1,
          maxUses: maxEnvUses,
          updatedAt: now,
        });
        tx.set(redemptionRef, {
          uid: input.uid,
          code: input.code,
          planTier: input.tier,
          redeemedAt: now,
        });
        tx.set(subRef, subscription);
        return { ok: true as const, subscription };
      }

      const codeRef = db.collection('gift_codes').doc(input.code);
      const redemptionId = `${input.code}_${input.uid}`;
      const redemptionRef = db.collection('gift_redemptions').doc(redemptionId);
      const [codeSnap, redemptionSnap] = await Promise.all([
        tx.get(codeRef),
        tx.get(redemptionRef),
      ]);

      if (!codeSnap.exists) {
        return {
          ok: false as const,
          status: 404,
          errorCode: 'CODE_NOT_FOUND',
          error: 'Invalid or unrecognized free access code.',
        };
      }
      const codeData = codeSnap.data() as {
        active?: boolean;
        usedCount?: number;
        maxUses?: number;
        scope?: string;
      };
      if (!codeData.active) {
        return {
          ok: false as const,
          status: 409,
          errorCode: 'CODE_INACTIVE',
          error: 'This access code has been deactivated.',
        };
      }
      const currentUsed = Number(codeData.usedCount ?? 0);
      const maxUses = Number(codeData.maxUses ?? 1);
      if (currentUsed >= maxUses) {
        return {
          ok: false as const,
          status: 409,
          errorCode: 'CODE_EXHAUSTED',
          error: 'This access code has reached its usage limit.',
        };
      }
      if (!isScopeAllowedForTier(String(codeData.scope ?? 'all'), input.tier)) {
        return {
          ok: false as const,
          status: 400,
          errorCode: 'CODE_WRONG_SCOPE',
          error: 'This access code applies to a different plan tier.',
        };
      }
      if (redemptionSnap.exists) {
        return {
          ok: false as const,
          status: 409,
          errorCode: 'CODE_ALREADY_REDEEMED',
          error: 'You have already redeemed this access code.',
        };
      }

      const now = Date.now();
      const subscription: AdminSubscriptionRecord = {
        tier: input.tier,
        status: 'active',
        billingCycle: input.billingCycle,
        activatedAt: now,
        nextBillingAt: now + input.intervalDays * 86_400_000,
        amountPaidUsd: 0,
        currency: 'USD',
        paymentMethodLabel: 'Access Code (100% Free)',
        receiptId: input.receiptId,
        promoCode: input.code,
        ...(input.billingEmail ? { billingEmail: input.billingEmail } : {}),
        ...(preservedTrialUsedAt ? { trialUsedAt: preservedTrialUsedAt } : {}),
        source: 'free_code',
        updatedAt: now,
      };

      tx.update(codeRef, {
        usedCount: currentUsed + 1,
        updatedAt: new Date(),
      });
      tx.set(redemptionRef, {
        redemptionId,
        code: input.code,
        uid: input.uid,
        planTier: input.tier,
        createdAt: new Date(),
      });
      tx.set(subRef, subscription);

      return { ok: true as const, subscription };
    });
  } catch (err) {
    console.error('[firebaseAdmin] redeemFreeAccessCodeInFirestore failed:', err);
    if (isFirestorePermissionError(err)) {
      return getMissingAdminFirestoreError();
    }
    return {
      ok: false,
      status: 503,
      errorCode: 'FIRESTORE_WRITE_FAILED',
      error: 'Unable to redeem access code right now. Please try again.',
    };
  }
}

export async function cancelUserSubscriptionInFirestore(uid: string): Promise<
  | { ok: true; subscription: AdminSubscriptionRecord }
  | {
      ok: false;
      status: number;
      errorCode: string;
      error: string;
    }
> {
  if (!hasAdminFirestoreAccess()) {
    return getMissingAdminFirestoreError();
  }

  try {
    const db = await getAdminFirestoreAsync();
    const subRef = db
      .collection('users')
      .doc(uid)
      .collection('subscription')
      .doc('current');

    const cancelledRecord = await db.runTransaction(async (tx) => {
      const snap = await tx.get(subRef);
      const existing = snap.exists
        ? (snap.data() as Record<string, unknown>)
        : {};
      const now = Date.now();
      const record: AdminSubscriptionRecord = {
        tier: 'free',
        status: 'cancelled',
        billingCycle: 'free',
        activatedAt:
          typeof existing.activatedAt === 'number' ? existing.activatedAt : now,
        nextBillingAt: null,
        amountPaidUsd: 0,
        currency: 'USD',
        paymentMethodLabel:
          typeof existing.paymentMethodLabel === 'string'
            ? existing.paymentMethodLabel
            : 'Cancelled',
        receiptId:
          typeof existing.receiptId === 'string'
            ? existing.receiptId
            : 'CANCELLED',
        ...(typeof existing.trialUsedAt === 'number'
          ? { trialUsedAt: existing.trialUsedAt }
          : {}),
        source: 'cancelled',
        updatedAt: now,
      };
      tx.set(subRef, record);
      return record;
    });
    return { ok: true, subscription: cancelledRecord };
  } catch (err) {
    console.error('[firebaseAdmin] cancelUserSubscriptionInFirestore failed:', err);
    if (isFirestorePermissionError(err)) {
      return getMissingAdminFirestoreError();
    }
    return {
      ok: false,
      status: 503,
      errorCode: 'FIRESTORE_WRITE_FAILED',
      error: 'Unable to update subscription cancellation.',
    };
  }
}

export async function consumeFirestoreAssistantQuota(input: {
  uid: string;
  limit: number;
  dayKey: string;
}): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  if (
    !/^[a-zA-Z0-9_-]{1,128}$/.test(input.uid) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.dayKey)
  ) {
    throw new Error('INVALID_QUOTA_KEY');
  }
  if (!hasAdminFirestoreAccess()) {
    // Throw so consumeAssistantDailyQuota falls through to its enforced memory quota store
    throw new Error('FIREBASE_ADMIN_UNCONFIGURED');
  }
  const db = await getAdminFirestoreAsync();
  const usageRef = db
    .collection('users')
    .doc(input.uid)
    .collection('usage')
    .doc(`assistant_${input.dayKey}`);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(usageRef);
    const prevCount = snap.exists
      ? Number((snap.data() as { count?: unknown })?.count ?? 0)
      : 0;
    if (prevCount >= input.limit) {
      return {
        allowed: false,
        used: prevCount,
        limit: input.limit,
        remaining: 0,
      };
    }
    const nextCount = prevCount + 1;
    tx.set(
      usageRef,
      {
        uid: input.uid,
        dayKey: input.dayKey,
        count: nextCount,
        limit: input.limit,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
    return {
      allowed: true,
      used: nextCount,
      limit: input.limit,
      remaining: Math.max(0, input.limit - nextCount),
    };
  });
}

export async function deleteUserServerAccountDocs(uid: string): Promise<void> {
  if (!hasAdminFirestoreAccess()) return;
  try {
    const db = await getAdminFirestoreAsync();
    const userRef = db.collection('users').doc(uid);
    // Preserve trial_claims, trial_claim_emails, gift_redemptions, free_code_redemptions,
    // usage quotas, and approved/rejected payment records so account cleanup cannot be abused
    // to reset free trials, replay codes, wipe daily AI quotas, or erase billing audit logs.
    const [subSnap, payReqSnap] = await Promise.all([
      userRef.collection('subscription').get(),
      db
        .collection('payment_requests')
        .where('uid', '==', uid)
        .where('status', '==', 'pending')
        .get(),
    ]);
    const lockRefsToDelete = payReqSnap.docs.flatMap((d) => {
      const txLockId = d.data()?.txLockId;
      return typeof txLockId === 'string' &&
        /^[a-zA-Z0-9_-]{1,128}$/.test(txLockId)
        ? [db.collection('payment_tx_locks').doc(txLockId)]
        : [];
    });
    const refsToDelete = [
      ...subSnap.docs.map((d) => d.ref),
      ...payReqSnap.docs.map((d) => d.ref),
      ...lockRefsToDelete,
    ];
    if (refsToDelete.length === 0) return;
    const BATCH_LIMIT = 450;
    for (let i = 0; i < refsToDelete.length; i += BATCH_LIMIT) {
      const batch = db.batch();
      for (const ref of refsToDelete.slice(i, i + BATCH_LIMIT)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      console.warn(
        '[firebaseAdmin] Skipping server account doc cleanup due to missing Firestore IAM permissions.'
      );
      return;
    }
    console.error('[firebaseAdmin] deleteUserServerAccountDocs failed:', err);
    throw err;
  }
}
