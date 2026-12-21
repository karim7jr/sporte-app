import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Polyfill minimal browser localStorage before importing fitnessStore
const memStorage = new Map<string, string>();
const mockLocalStorage = {
  getItem: (k: string) => memStorage.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memStorage.set(k, v);
  },
  removeItem: (k: string) => {
    memStorage.delete(k);
  },
  clear: () => {
    memStorage.clear();
  },
};
Object.defineProperty(globalThis, 'localStorage', {
  value: mockLocalStorage,
  configurable: true,
});

// Import pure production modules directly
import { loadAppData, saveAppData } from '../src/storage/fitnessStore.ts';
import {
  PLAN_CATALOG,
  isCoachPlan,
  isProPlan,
} from '../src/domain/monetization.ts';
import {
  SERVER_PROMO_CODES,
  createCheckoutSessionPayload,
  validatePromoPayload,
} from '../api/_lib/backendCore.ts';
import {
  consumeFirestoreAssistantQuota,
  hashNormalizedEmail,
  isSubscriptionRecordActive,
  toClientSubscriptionRecord,
  validateFreeAccessCodeInFirestore,
  verifyFirebaseBearerToken,
} from '../api/_lib/firebaseAdmin.ts';
import {
  clearPromoInvalidAttempts,
  consumeAssistantDailyQuota,
  getPromoLockoutStatus,
  recordPromoInvalidAttempt,
} from '../api/_lib/rateLimit.ts';
import { checkOriginOrBearerPolicy } from '../api/_lib/securityShared.ts';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: msg });
    console.error(`FAIL  ${name}: ${msg}`);
  }
}

async function run() {
  // 1. localStorage spoofing cannot grant Pro or Coach
  await test('localStorage spoofing is stripped on loadAppData()', () => {
    memStorage.clear();
    memStorage.set(
      'strength_fitness_app_data_v1',
      JSON.stringify({
        language: 'ar',
        theme: 'light',
        weightUnit: 'kg',
        planTier: 'coach_monthly',
        subscription: {
          tier: 'coach_monthly',
          status: 'active',
          billingCycle: 'monthly',
          activatedAt: Date.now() - 1000,
          nextBillingAt: Date.now() + 86_400_000 * 365,
          amountPaidUsd: 4.49,
          currency: 'USD',
          paymentMethodLabel: 'Spoofed',
          receiptId: 'FAKE-123',
        },
        meals: [],
        weights: [],
        workoutHistory: [],
        runHistory: [],
        recoveryCheckIns: [],
        dailyActivity: [],
        waterIntake: [],
      })
    );
    const loaded = loadAppData();
    assert.equal(loaded.planTier, 'free');
    assert.equal(loaded.subscription, null);
    assert.equal(isProPlan(loaded.planTier), false);
    assert.equal(isCoachPlan(loaded.planTier), false);
  });

  await test('saveAppData() never persists spoofed planTier or subscription', () => {
    memStorage.clear();
    const loaded = loadAppData();
    saveAppData({
      ...loaded,
      planTier: 'pro_annual',
      subscription: {
        tier: 'pro_annual',
        status: 'active',
        billingCycle: 'annual',
        activatedAt: Date.now(),
        nextBillingAt: Date.now() + 86_400_000 * 365,
        amountPaidUsd: 24.99,
        currency: 'USD',
        paymentMethodLabel: 'Fake',
        receiptId: 'FAKE-999',
      },
    });
    const raw = JSON.parse(memStorage.get('strength_fitness_app_data_v1') || '{}');
    assert.equal(raw.planTier, 'free');
    assert.equal(raw.subscription, null);
  });

  // 2. Fail-closed server subscription normalization & expiry
  await test('toClientSubscriptionRecord() fails closed on unknown/non-active statuses', () => {
    const future = Date.now() + 86_400_000;
    for (const badStatus of [
      undefined,
      null,
      '',
      'cancelled',
      'expired',
      'revoked',
      'rejected',
      'paused',
      'pending',
    ]) {
      const rec = toClientSubscriptionRecord({
        tier: 'pro_monthly',
        status: badStatus,
        billingCycle: 'monthly',
        activatedAt: Date.now() - 1000,
        nextBillingAt: future,
        amountPaidUsd: 2.99,
        currency: 'USD',
        paymentMethodLabel: 'Test',
        receiptId: 'T-1',
      });
      assert.ok(rec !== null);
      assert.equal(rec.status, 'cancelled', `Expected status ${String(badStatus)} to fail closed`);
      assert.equal(isSubscriptionRecordActive(rec), false);
    }
  });

  await test('isSubscriptionRecordActive() denies null, expired, NaN, and free tier records', () => {
    const now = Date.now();
    assert.equal(
      isSubscriptionRecordActive({ tier: 'pro_annual', status: 'active', nextBillingAt: null }, now),
      false
    );
    assert.equal(
      isSubscriptionRecordActive({ tier: 'pro_annual', status: 'active', nextBillingAt: now - 1 }, now),
      false
    );
    assert.equal(
      isSubscriptionRecordActive({ tier: 'pro_annual', status: 'active', nextBillingAt: now }, now),
      false
    );
    assert.equal(
      isSubscriptionRecordActive({ tier: 'pro_annual', status: 'active', nextBillingAt: Number.NaN }, now),
      false
    );
    assert.equal(
      isSubscriptionRecordActive({ tier: 'free', status: 'active', nextBillingAt: now + 86_400_000 }, now),
      false
    );
    assert.equal(
      isSubscriptionRecordActive({ tier: 'coach_monthly', status: 'cancelled', nextBillingAt: now + 86_400_000 }, now),
      false
    );
    assert.equal(
      isSubscriptionRecordActive({ tier: 'coach_monthly', status: 'active', nextBillingAt: now + 86_400_000 }, now),
      true
    );
  });

  // 3. Client subscriptionService.ts static + logic checks (avoiding Firebase SDK init side-effect)
  await test('subscriptionService.ts fails closed on non-active status and null/expired nextBillingAt', () => {
    const src = fs.readFileSync(path.resolve('src/firebase/subscriptionService.ts'), 'utf8');
    assert.match(src, /data\.status === 'active' \? 'active' : 'cancelled'/);
    assert.match(src, /nextBillingAt === null \|\| nextBillingAt <= Date\.now\(\)/);
    assert.doesNotMatch(src, /data\.status === 'cancelled' \? 'cancelled' : 'active'/);
  });

  // 4. Hardcoded promo codes never give 100% free
  await test('SERVER_PROMO_CODES contain no 100% free or excessive discounts (max 20%)', () => {
    for (const [code, pct] of Object.entries(SERVER_PROMO_CODES)) {
      assert.ok(pct > 0 && pct <= 20, `Promo ${code} has unexpected discount ${pct}%`);
    }
  });

  // 5. Checkout requires auth and ignores spoofed client prices
  await test('createCheckoutSessionPayload() rejects unauthenticated requests with 401', async () => {
    const res = await createCheckoutSessionPayload(
      { planTier: 'pro_annual', paymentMethod: 'binance' },
      'https://example.com',
      null
    );
    assert.equal(res.status, 401);
    assert.equal(res.body.errorCode, 'AUTH_REQUIRED');
  });

  await test('createCheckoutSessionPayload() ignores spoofed client amountUsd/discountPercent/status', async () => {
    const res = await createCheckoutSessionPayload(
      {
        planTier: 'pro_annual',
        paymentMethod: 'binance',
        amountUsd: 0.01,
        totalUsd: 0,
        discountPercent: 100,
        status: 'active',
      },
      'https://example.com',
      { uid: 'user_test_1', email: 'athlete@example.com' }
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.mode, 'manual_transfer');
    assert.equal(res.body.orderSummary?.totalUsd, PLAN_CATALOG.pro_annual.priceUsd);
    assert.equal(res.body.orderSummary?.discountPercent, 0);
    assert.equal(res.body.subscription, undefined);
  });

  await test('createCheckoutSessionPayload() passes verified auth.email (not spoofed billingEmail) to trial activation', async () => {
    let receivedVerifiedEmail: string | undefined;
    let receivedBillingEmail: string | undefined;
    const res = await createCheckoutSessionPayload(
      {
        planTier: 'coach_monthly',
        paymentMethod: 'instant',
        billingEmail: 'spoofed-alias@other-domain.test',
      },
      'https://example.com',
      { uid: 'user_trial_1', email: 'RealGoogle@Gmail.com' },
      {
        activateOneTimeTrial: async (input) => {
          receivedVerifiedEmail = input.verifiedEmail;
          receivedBillingEmail = input.billingEmail;
          return {
            ok: false,
            status: 409,
            errorCode: 'TRIAL_ALREADY_USED',
            error: 'Already used',
          };
        },
      }
    );
    assert.equal(receivedVerifiedEmail, 'RealGoogle@Gmail.com');
    assert.equal(receivedBillingEmail, 'spoofed-alias@other-domain.test');
    assert.equal(res.status, 409);
    assert.equal(res.body.errorCode, 'TRIAL_ALREADY_USED');
    assert.equal(res.body.subscription, undefined);
  });

  await test('hashNormalizedEmail() produces identical hash regardless of case or whitespace', () => {
    assert.equal(
      hashNormalizedEmail('  User.Name@Gmail.COM '),
      hashNormalizedEmail('user.name@gmail.com')
    );
    assert.notEqual(
      hashNormalizedEmail('a@gmail.com'),
      hashNormalizedEmail('b@gmail.com')
    );
  });

  await test('createCheckoutSessionPayload() fails closed (503) when trial backend dep is absent', async () => {
    const res = await createCheckoutSessionPayload(
      { planTier: 'pro_monthly', paymentMethod: 'instant' },
      'https://example.com',
      { uid: 'user_no_db', email: 'test@example.com' },
      {}
    );
    assert.equal(res.status, 503);
    assert.equal(res.body.errorCode, 'FIREBASE_ADMIN_UNCONFIGURED');
  });

  // 6. Promo brute-force lockout enforcement
  await test('validatePromoPayload() locks out after 5 invalid code guesses', async () => {
    const key = `test_lockout_${Date.now()}`;
    const deps = {
      getPromoLockoutStatus,
      recordPromoInvalidAttempt,
      clearPromoInvalidAttempts,
    };
    let lastStatus = 0;
    for (let i = 0; i < 5; i++) {
      const r = await validatePromoPayload(
        { planTier: 'pro_monthly', promoCode: `BADCODE${i}12345` },
        deps,
        { uid: 'attacker_uid', lockoutKey: key }
      );
      lastStatus = r.status;
      if (i < 4) {
        assert.equal(r.body.valid, false);
      }
    }
    assert.equal(lastStatus, 429);
    const blocked = await validatePromoPayload(
      { planTier: 'pro_monthly', promoCode: 'FIT20' },
      deps,
      { uid: 'attacker_uid', lockoutKey: key }
    );
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.errorCode, 'PROMO_LOCKED_OUT');
    await clearPromoInvalidAttempts(key);
  });

  // 7. Free code validation fails closed when Admin Firestore is unconfigured
  await test('validateFreeAccessCodeInFirestore() fails closed without Admin credentials', async () => {
    const res = await validateFreeAccessCodeInFirestore({
      code: 'SUPERSECRET1234',
      tier: 'pro_annual',
      uid: 'u1',
      envFreeCodeMatched: true,
    });
    assert.equal(res.valid, false);
    assert.equal(res.reason, 'UNCONFIGURED');
  });

  // 8. Assistant quota fails closed (never unlimited) when Firestore Admin is unconfigured
  await test('consumeFirestoreAssistantQuota() throws without Admin credentials instead of returning unlimited', async () => {
    await assert.rejects(() =>
      consumeFirestoreAssistantQuota({
        uid: 'quota_test_uid',
        limit: 5,
        dayKey: '2026-12-20',
      })
    );
  });

  await test('consumeAssistantDailyQuota() enforces daily cap via fallback store', async () => {
    const uid = `quota_cap_${Date.now()}`;
    const limit = 3;
    for (let i = 1; i <= limit; i++) {
      const q = await consumeAssistantDailyQuota({
        uid,
        limit,
        firestoreFallback: consumeFirestoreAssistantQuota,
      });
      assert.equal(q.allowed, true);
      assert.equal(q.used, i);
    }
    const over = await consumeAssistantDailyQuota({
      uid,
      limit,
      firestoreFallback: consumeFirestoreAssistantQuota,
    });
    assert.equal(over.allowed, false);
    assert.equal(over.remaining, 0);
  });

  // 9. Bearer token & Origin guard
  await test('verifyFirebaseBearerToken() rejects missing/malformed tokens with 401', async () => {
    for (const h of [undefined, '', 'Basic abc', 'Bearer short', 'Bearer ']) {
      const res = await verifyFirebaseBearerToken(h);
      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.status, 401);
        assert.equal(res.errorCode, 'AUTH_REQUIRED');
      }
    }
  });

  await test('checkOriginOrBearerPolicy() blocks untrusted cross-origin and originless POST requests', () => {
    const crossOrigin = checkOriginOrBearerPolicy({
      method: 'POST',
      originHeader: 'https://evil-attacker.example',
      hostHeader: 'myapp.example.com',
      hasBearerAuth: true,
    });
    assert.equal(crossOrigin.allowed, false);
    if (!crossOrigin.allowed) assert.equal(crossOrigin.reason, 'ORIGIN_NOT_ALLOWED');

    const noOriginNoBearer = checkOriginOrBearerPolicy({
      method: 'POST',
      originHeader: null,
      hostHeader: 'myapp.example.com',
      hasBearerAuth: false,
    });
    assert.equal(noOriginNoBearer.allowed, false);
    if (!noOriginNoBearer.allowed) assert.equal(noOriginNoBearer.reason, 'ORIGIN_REQUIRED');
  });

  // 10. Firestore security rules invariants
  await test('firestore.rules enforces deny-by-default, server-only subscriptions, coach paywall, and price floors', () => {
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

    // Global safety net
    assert.match(rules, /match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/);

    // Subscription doc cannot be written or deleted by normal users
    assert.match(rules, /match \/subscription\/\{subDocId\}[\s\S]*?allow create: if isAdmin\(\)/);
    assert.match(rules, /match \/subscription\/\{subDocId\}[\s\S]*?allow update: if isAdmin\(\)/);
    assert.match(rules, /match \/subscription\/\{subDocId\}[\s\S]*?allow delete: if false;/);

    // Active coach subscription helper checks tier, active status, int expiry > request.time.toMillis()
    assert.match(rules, /function hasActiveCoachSubscription\(uid\)/);
    assert.match(rules, /tier == 'coach_monthly'/);
    assert.match(rules, /status == 'active'/);
    assert.match(rules, /nextBillingAt is int/);
    assert.match(rules, /nextBillingAt > request\.time\.toMillis\(\)/);

    // Enforced across coach account creation, coach_codes, trainee reads/writes, notes, and targeting
    const coachSubCalls = rules.match(/hasActiveCoachSubscription\(/g) ?? [];
    assert.ok(coachSubCalls.length >= 11, `Expected >=11 hasActiveCoachSubscription references, got ${coachSubCalls.length}`);

    // Anti-abuse server-only collections explicitly locked down
    for (const col of [
      'trial_claims',
      'trial_claim_emails',
      'free_code_stats',
      'free_code_redemptions',
    ]) {
      const re = new RegExp(`match \\/${col}\\/\\{[^}]+\\}\\s*\\{\\s*allow read, write: if false;`);
      assert.match(rules, re, `Collection ${col} must explicitly deny client read/write`);
    }

    // Active paid subscriptions must have nextBillingAt > activatedAt
    assert.match(rules, /data\.nextBillingAt is int && data\.nextBillingAt > data\.activatedAt/);

    // Payment requests enforce minimum plan prices
    assert.match(rules, /data\.planTier == 'pro_monthly' && data\.amountUsd >= \(data\.promoCode == '' \? 2\.99 : 2\.39\)/);
    assert.match(rules, /data\.planTier == 'pro_annual' && data\.amountUsd >= \(data\.promoCode == '' \? 24\.99 : 19\.99\)/);
    assert.match(rules, /data\.planTier == 'coach_monthly' && data\.amountUsd >= \(data\.promoCode == '' \? 4\.49 : 3\.59\)/);

    // Gift codes admin-only & redemptions deny client create/update
    assert.match(rules, /match \/gift_codes\/\{code\}[\s\S]*?allow get: if isAdmin\(\)/);
    assert.match(rules, /match \/gift_redemptions\/\{redemptionId\}[\s\S]*?allow create, update: if false;/);
  });

  // 11. Client UI & account cleanup anti-bypass invariants
  await test('UI export/ad/coach gates and cleanup protections are enforced', () => {
    const modal = fs.readFileSync(path.resolve('src/components/ProMembershipModal.tsx'), 'utf8');
    assert.match(modal, /const handleExportCsv = \(\) => \{\s*if \(!isPro\) return;/);
    assert.match(modal, /\{!submittedTransfer && isPro && \(/);

    const card = fs.readFileSync(path.resolve('src/components/MembershipSummaryCard.tsx'), 'utf8');
    assert.match(card, /if \(!isPro\) \{\s*onOpenProModal\(\);\s*return;\s*\}/);

    const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.match(app, /handleActivateSubscription[\s\S]*?record\.status !== 'active' \|\| !isValidPaidTier \|\| !hasFutureExpiry/);

    const admin = fs.readFileSync(path.resolve('api/_lib/firebaseAdmin.ts'), 'utf8');
    const cleanupBlock = admin.slice(admin.indexOf('export async function deleteUserServerAccountDocs'));
    assert.doesNotMatch(cleanupBlock, /collection\('usage'\)/);
    assert.doesNotMatch(cleanupBlock, /collection\('trial_claims'\)/);
    assert.doesNotMatch(cleanupBlock, /collection\('trial_claim_emails'\)/);
    assert.doesNotMatch(cleanupBlock, /collection\('gift_redemptions'\)/);
    assert.doesNotMatch(cleanupBlock, /collection\('free_code_redemptions'\)/);
    assert.match(cleanupBlock, /\.where\('status', '==', 'pending'\)/);
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
