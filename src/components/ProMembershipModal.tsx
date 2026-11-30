import { useEffect, useState } from 'react';
import { Check, Crown, ExternalLink, X } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { getMonetizationConfig, isProPlan } from '../domain/monetization';
import { Language, PlanTier } from '../domain/types';

interface ProMembershipModalProps {
  isOpen: boolean;
  lang: Language;
  planTier: PlanTier;
  onChangePlanTier: (tier: PlanTier) => void;
  onClose: () => void;
}

export function ProMembershipModal({
  isOpen,
  lang,
  planTier,
  onChangePlanTier,
  onClose,
}: ProMembershipModalProps) {
  const [selectedCycle, setSelectedCycle] = useState<'pro_monthly' | 'pro_annual'>(
    planTier === 'pro_monthly' ? 'pro_monthly' : 'pro_annual'
  );
  const t = getStrings(lang).monetization;
  const config = getMonetizationConfig();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isPro = isProPlan(planTier);
  const checkoutUrl =
    selectedCycle === 'pro_annual'
      ? config.stripeAnnualUrl
      : config.stripeMonthlyUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="px-5 sm:px-6 pt-4 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
              <Crown className="w-4 h-4 shrink-0" />
              <span>{t.modalKicker}</span>
            </div>
            <h3
              id="pro-modal-title"
              className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50"
            >
              {t.modalTitle}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.modalSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          {/* Billing cycle selector */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.billingCycleLabel}
            </span>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setSelectedCycle('pro_monthly')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCycle === 'pro_monthly'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {t.monthlyTab}
              </button>
              <button
                type="button"
                onClick={() => setSelectedCycle('pro_annual')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCycle === 'pro_annual'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {t.annualTab}
              </button>
            </div>
          </div>

          {/* 2-Column Plan Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
            {/* Free Plan */}
            <div
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                !isPro
                  ? 'border-slate-900 dark:border-slate-200 bg-slate-50/70 dark:bg-slate-800/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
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
                onClick={() => onChangePlanTier('free')}
                disabled={!isPro}
                className={`min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  !isPro
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-default'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {!isPro ? t.currentPlan : t.switchToFree}
              </button>
            </div>

            {/* Pro Plan */}
            <div
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                isPro
                  ? 'border-teal-600 dark:border-teal-400 bg-teal-50/40 dark:bg-teal-950/30'
                  : 'border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900'
              }`}
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    {t.proTitle}
                  </h4>
                  <span className="font-mono text-lg font-bold tabular-nums text-teal-700 dark:text-teal-300">
                    {selectedCycle === 'pro_annual' ? '$24.99/yr' : '$2.99/mo'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-teal-700 dark:text-teal-400">
                  {selectedCycle === 'pro_annual'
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

              <div className="space-y-2">
                {checkoutUrl ? (
                  <a
                    href={checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <span>{t.checkoutLinkBtn}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    onChangePlanTier(selectedCycle);
                    onClose();
                  }}
                  disabled={planTier === selectedCycle}
                  className={`min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    planTier === selectedCycle
                      ? 'bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 cursor-default'
                      : checkoutUrl
                      ? 'border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950/60'
                      : 'bg-teal-600 hover:bg-teal-700 text-white'
                  }`}
                >
                  {planTier === selectedCycle
                    ? t.currentPlan
                    : checkoutUrl
                    ? t.activatePreviewBtn
                    : t.upgradeBtn(
                        selectedCycle === 'pro_annual' ? '$24.99/yr' : '$2.99/mo'
                      )}
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
            {checkoutUrl ? t.livePaymentNote : t.sandboxPaymentNote}
          </p>
        </div>
      </div>
    </div>
  );
}
