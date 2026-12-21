import { doc, onSnapshot } from 'firebase/firestore';
import type { PlanTier, SubscriptionRecord } from '../domain/types';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface UserSubscriptionSnapshot {
  planTier: PlanTier;
  subscription: SubscriptionRecord | null;
  trialUsedAt: number | null;
}

function parsePaidOrFreeTier(raw: unknown): PlanTier {
  if (
    raw === 'pro_monthly' ||
    raw === 'pro_annual' ||
    raw === 'coach_monthly'
  ) {
    return raw;
  }
  return 'free';
}

export function normalizeServerSubscriptionDoc(
  data: Record<string, unknown> | undefined
): UserSubscriptionSnapshot {
  if (!data) {
    return { planTier: 'free', subscription: null, trialUsedAt: null };
  }

  const trialUsedAt =
    typeof data.trialUsedAt === 'number' && Number.isFinite(data.trialUsedAt)
      ? data.trialUsedAt
      : null;

  const tier = parsePaidOrFreeTier(data.tier);
  // Fail-closed: any status other than explicit 'active' is treated as inactive/cancelled
  const status = data.status === 'active' ? 'active' : 'cancelled';
  const nextBillingAt =
    typeof data.nextBillingAt === 'number' && Number.isFinite(data.nextBillingAt)
      ? data.nextBillingAt
      : null;

  // Fail-closed: active paid plans must carry a finite future expiration timestamp
  const isExpiredOrUnbounded =
    nextBillingAt === null || nextBillingAt <= Date.now();
  if (tier === 'free' || status !== 'active' || isExpiredOrUnbounded) {
    return {
      planTier: 'free',
      subscription: null,
      trialUsedAt,
    };
  }

  const billingCycle =
    data.billingCycle === 'annual'
      ? 'annual'
      : data.billingCycle === 'free'
      ? 'free'
      : 'monthly';

  const record: SubscriptionRecord = {
    tier,
    status: 'active',
    billingCycle,
    activatedAt:
      typeof data.activatedAt === 'number' && Number.isFinite(data.activatedAt)
        ? data.activatedAt
        : Date.now(),
    nextBillingAt,
    amountPaidUsd:
      typeof data.amountPaidUsd === 'number' && Number.isFinite(data.amountPaidUsd)
        ? Number(data.amountPaidUsd.toFixed(2))
        : 0,
    currency: 'USD',
    paymentMethodLabel:
      typeof data.paymentMethodLabel === 'string' && data.paymentMethodLabel.trim()
        ? data.paymentMethodLabel.trim().slice(0, 60)
        : 'Subscription',
    receiptId:
      typeof data.receiptId === 'string' && data.receiptId.trim()
        ? data.receiptId.trim().slice(0, 40)
        : 'SF-ACTIVE',
    ...(typeof data.billingEmail === 'string' && data.billingEmail.trim()
      ? { billingEmail: data.billingEmail.trim().slice(0, 160) }
      : {}),
    ...(typeof data.promoCode === 'string' && data.promoCode.trim()
      ? { promoCode: data.promoCode.trim().slice(0, 32) }
      : {}),
  };

  return {
    planTier: tier,
    subscription: record,
    trialUsedAt,
  };
}

export function subscribeUserSubscription(
  uid: string,
  onData: (snapshot: UserSubscriptionSnapshot) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/subscription/current`;
  const subRef = doc(db, 'users', uid, 'subscription', 'current');
  return onSnapshot(
    subRef,
    (snap) => {
      if (!snap.exists()) {
        onData({ planTier: 'free', subscription: null, trialUsedAt: null });
        return;
      }
      onData(normalizeServerSubscriptionDoc(snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}
