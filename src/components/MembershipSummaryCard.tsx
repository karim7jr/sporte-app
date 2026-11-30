import { Crown, Download } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import {
  buildFitnessCsvExport,
  downloadCsvFile,
  isProPlan,
} from '../domain/monetization';
import {
  Language,
  MealEntry,
  PlanTier,
  SavedWorkoutSession,
  WeightUnit,
} from '../domain/types';

interface MembershipSummaryCardProps {
  lang: Language;
  planTier: PlanTier;
  weightUnit: WeightUnit;
  workoutHistory: SavedWorkoutSession[];
  meals: MealEntry[];
  onOpenProModal: () => void;
}

export function MembershipSummaryCard({
  lang,
  planTier,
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
    downloadCsvFile(`qowafit-export-${todayIso}.csv`, csv);
  };

  return (
    <section
      aria-label={t.cardTitle}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Crown
              className={`w-4 h-4 shrink-0 ${
                isPro
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-400 dark:text-slate-500'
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
              {planTier === 'pro_annual'
                ? t.tierAnnual
                : planTier === 'pro_monthly'
                ? t.tierMonthly
                : t.tierFree}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            {isPro ? t.proActiveDesc : t.freeActiveDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{isPro ? t.exportCsvBtn : t.exportCsvProBtn}</span>
          </button>

          <button
            type="button"
            onClick={onOpenProModal}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              isPro
                ? 'border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/50'
                : 'bg-teal-600 hover:bg-teal-700 text-white'
            }`}
          >
            {isPro ? t.managePlanBtn : t.goProBtn}
          </button>
        </div>
      </div>
    </section>
  );
}
