import { Check, Users } from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { PaidPlanTier } from '../../domain/monetization';
import { Language, PlanTier } from '../../domain/types';

interface MembershipPlanComparisonProps {
  lang: Language;
  planTier: PlanTier;
  isPro: boolean;
  isCancelling: boolean;
  athleteCycle: 'pro_monthly' | 'pro_annual';
  setAthleteCycle: (cycle: 'pro_monthly' | 'pro_annual') => void;
  setIsCancelling: (val: boolean) => void;
  onDowngradeToFree: () => Promise<void> | void;
  onClose: () => void;
  startCheckoutForPlan: (plan: PaidPlanTier) => void;
}

export function MembershipPlanComparison({
  lang,
  planTier,
  isPro,
  isCancelling,
  athleteCycle,
  setAthleteCycle,
  setIsCancelling,
  onDowngradeToFree,
  onClose,
  startCheckoutForPlan,
}: MembershipPlanComparisonProps) {
  const t = getStrings(lang).monetization;

  return (
    <>
                {/* Athlete Billing Cycle Toggle */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {t.billingCycleLabel}
                  </span>
                  <div className="inline-flex items-center gap-2 p-1.5 rounded-xl border border-slate-200/80 bg-slate-100 dm-track">
                    <button
                      type="button"
                      onClick={() => setAthleteCycle('pro_monthly')}
                      className={`pressable min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        athleteCycle === 'pro_monthly'
                          ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {t.monthlyTab}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAthleteCycle('pro_annual')}
                      className={`pressable min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        athleteCycle === 'pro_annual'
                          ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {t.annualTab}
                    </button>
                  </div>
                </div>

                {/* 3-Column Plan Comparison: Free vs Athlete Pro vs Coach Pro */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                  {/* 1. Free Plan */}
                  <div
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      !isPro
                        ? 'border-slate-900 dark:border-[#4b6186] bg-slate-50/70 dm-block'
                        : 'border-slate-200 bg-white dm-card'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-slate-50">
                          {t.freeTitle}
                        </h4>
                        <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
                          $0
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {t.freeSubtitle}
                      </p>
                      <ul className="mt-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {t.freeFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsCancelling(true);
                        void Promise.resolve(onDowngradeToFree())
                          .finally(() => {
                            setIsCancelling(false);
                            onClose();
                          });
                      }}
                      disabled={!isPro || isCancelling}
                      className={`pressable min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        !isPro
                          ? 'bg-slate-200 dark:bg-[#1e293c] text-slate-700 dark:text-slate-300 cursor-default'
                          : 'border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-100 disabled:opacity-60'
                      }`}
                    >
                      {!isPro ? t.currentPlan : t.switchToFree}
                    </button>
                  </div>

                  {/* 2. Athlete Pro Plan */}
                  <div
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      planTier === 'pro_monthly' || planTier === 'pro_annual'
                        ? 'border-teal-600 dark:border-teal-400/80 bg-teal-50/40 dark:bg-[#11272e]'
                        : 'border-teal-300 dark:border-teal-600/60 bg-white dm-block'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-slate-50">
                          {t.proTitle}
                        </h4>
                        <span className="font-mono text-lg font-bold tabular-nums text-teal-700 dark:text-teal-300">
                          {athleteCycle === 'pro_annual' ? '$24.99/yr' : '$2.99/mo'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-teal-700 dark:text-teal-400">
                        {athleteCycle === 'pro_annual'
                          ? t.annualSavingsHint
                          : t.proSubtitle}
                      </p>
                      <ul className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                        {t.proFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => startCheckoutForPlan(athleteCycle)}
                      disabled={planTier === athleteCycle}
                      className={`pressable min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        planTier === athleteCycle
                          ? 'bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 cursor-default'
                          : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                      }`}
                    >
                      {planTier === athleteCycle
                        ? t.currentPlan
                        : isPro
                        ? t.switchBillingCycleBtn
                        : t.continueToCheckoutBtn}
                    </button>
                  </div>

                  {/* 3. Coach Pro Plan ($4.49/mo) */}
                  <div
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      planTier === 'coach_monthly'
                        ? 'border-amber-500 dark:border-amber-400/80 bg-amber-50/50 dark:bg-[#231d12]'
                        : 'border-amber-300 dark:border-amber-600/60 bg-amber-50/20 dark:bg-[#191b24]'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-slate-50 inline-flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{t.coachProTitle}</span>
                        </h4>
                        <span className="font-mono text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                          $4.49/mo
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                        {t.coachProSubtitle}
                      </p>
                      <ul className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                        {t.coachProFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => startCheckoutForPlan('coach_monthly')}
                      disabled={planTier === 'coach_monthly'}
                      className={`pressable min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        planTier === 'coach_monthly'
                          ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 cursor-default'
                          : 'bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 shadow-sm'
                      }`}
                    >
                      {planTier === 'coach_monthly'
                        ? t.currentPlan
                        : t.continueCoachCheckoutBtn}
                    </button>
                  </div>
                </div>
    </>
  );
}
