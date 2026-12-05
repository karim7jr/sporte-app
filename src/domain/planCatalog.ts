export type PaidPlanTier = 'pro_monthly' | 'pro_annual' | 'coach_monthly';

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
