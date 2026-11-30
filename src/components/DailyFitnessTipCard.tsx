import { useState } from 'react';
import { Dumbbell, Moon, RefreshCw, Utensils } from 'lucide-react';
import {
  FITNESS_TIPS,
  FitnessTipCategory,
  pickRandomTipIndex,
} from '../domain/fitnessTips';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';

interface DailyFitnessTipCardProps {
  lang: Language;
}

const CATEGORY_ICONS: Record<FitnessTipCategory, typeof Moon> = {
  recovery: Moon,
  nutrition: Utensils,
  form: Dumbbell,
};

export function DailyFitnessTipCard({ lang }: DailyFitnessTipCardProps) {
  const t = getStrings(lang).today.dailyTip;
  const [tipIndex, setTipIndex] = useState<number>(() => pickRandomTipIndex());

  const tip = FITNESS_TIPS[tipIndex] ?? FITNESS_TIPS[0];
  const CategoryIcon = CATEGORY_ICONS[tip.category];

  const handleNextTip = () => {
    setTipIndex((prev) => pickRandomTipIndex(prev));
  };

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <CategoryIcon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="text-slate-700 dark:text-slate-300">{t.title}</span>
            <span aria-hidden="true">·</span>
            <span className="text-teal-700 dark:text-teal-400">
              {t.categories[tip.category]}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {t.tipNumber(tipIndex + 1, FITNESS_TIPS.length)}
            </span>
          </div>

          <h3 className="mt-2 text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
            {tip.title[lang]}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {tip.body[lang]}
          </p>
        </div>

        <button
          type="button"
          onClick={handleNextTip}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors self-start"
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          <span>{t.nextTip}</span>
        </button>
      </div>
    </section>
  );
}
