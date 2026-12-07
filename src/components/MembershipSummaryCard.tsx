import { Crown, Download, Receipt } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import {
  buildFitnessCsvExport,
  downloadCsvFile,
  formatUsd,
  isProPlan,
} from '../domain/monetization';
import {
  Language,
  MealEntry,
  PlanTier,
  SavedWorkoutSession,
  SubscriptionRecord,
  WeightUnit,
} from '../domain/types';

interface MembershipSummaryCardProps {
  lang: Language;
  planTier: PlanTier;
  subscription: SubscriptionRecord | null;
  weightUnit: WeightUnit;
  workoutHistory: SavedWorkoutSession[];
  meals: MealEntry[];
  onOpenProModal: () => void;
}

function formatDate(epochMs: number, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toISOString().slice(0, 10);
  }
}

export function MembershipSummaryCard({
  lang,
  planTier,
  subscription,
  weightUnit,
  workoutHistory,
  meals,
  onOpenProModal,
}: MembershipSummaryCardProps) {
  const t = getStrings(lang).monetization;
  const isPro = isProPlan(planTier);

  const handleExportCsv = () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    const csv = buildFitnessCsvExport(workoutHistory, meals, weightUnit);
    const todayIso = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`strength-and-fitness-export-${todayIso}.csv`, csv);
  };

  return (
    <section
      aria-label={t.cardTitle}
      className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Crown
              className={`w-4 h-4 shrink-0 ${
                isPro
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <span className="text-slate-700 dark:text-slate-300">
              {t.cardTitle}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                isPro
                  ? 'text-teal-700 dark:text-teal-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-300'
              }
            >
              {planTier === 'coach_monthly'
                ? t.tierCoachMonthly
                : planTier === 'pro_annual'
                ? t.tierAnnual
                : planTier === 'pro_monthly'
                ? t.tierMonthly
                : t.tierFree}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isPro ? t.proActiveDesc : t.freeActiveDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 max-w-full">
          <button
            type="button"
            onClick={handleExportCsv}
            className="pressable min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{isPro ? t.exportCsvBtn : t.exportCsvProBtn}</span>
          </button>

          <button
            type="button"
            onClick={onOpenProModal}
            className={`pressable min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              isPro
                ? 'border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/50'
                : 'bg-teal-700 hover:bg-teal-800 text-white'
            }`}
          >
            {isPro ? t.managePlanBtn : t.goProBtn}
          </button>
        </div>
      </div>

      {isPro && subscription && (
        <div className="pt-3.5 border-t border-slate-100 dm-divider grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <Receipt className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="truncate">
              {t.receiptLabel}:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {subscription.receiptId}
              </strong>
            </span>
          </div>
          <div className="text-slate-600 dark:text-slate-300 truncate">
            {t.amountPaidLabel}:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {formatUsd(subscription.amountPaidUsd)}
            </strong>
          </div>
          <div className="text-slate-600 dark:text-slate-300 truncate">
            {t.methodLabel}:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {subscription.paymentMethodLabel}
            </strong>
          </div>
          {subscription.nextBillingAt && (
            <div className="text-slate-600 dark:text-slate-300 truncate">
              {t.nextBillingLabel}:{' '}
              <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
                {formatDate(subscription.nextBillingAt, lang)}
              </strong>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
