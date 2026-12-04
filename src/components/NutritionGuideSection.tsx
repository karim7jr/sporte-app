import { useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Droplets,
  Info,
  Salad,
  UtensilsCrossed,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import {
  FOOD_CATEGORIES_GUIDE,
  FoodCategoryId,
  NUTRITION_DAILY_GUIDELINES,
  NUTRITION_GENERAL_NOTES,
} from '../domain/nutritionGuideData';
import { Language } from '../domain/types';

interface NutritionGuideSectionProps {
  lang: Language;
}

const FILTER_IDS: Array<'all' | FoodCategoryId> = [
  'all',
  'protein',
  'carbs',
  'healthy_fats',
  'fruits',
];

export function NutritionGuideSection({ lang }: NutritionGuideSectionProps) {
  const t = getStrings(lang).nutritionGuide;
  const [activeCategory, setActiveCategory] = useState<'all' | FoodCategoryId>('all');

  const visibleCategories =
    activeCategory === 'all'
      ? FOOD_CATEGORIES_GUIDE
      : FOOD_CATEGORIES_GUIDE.filter((cat) => cat.id === activeCategory);

  return (
    <div className="space-y-6">
      {/* Daily Essentials & Water */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <BookOpenCheck className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3>{t.title}</h3>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.subtitle}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-[#10252b] text-xs font-semibold text-teal-800 dark:text-teal-200 shrink-0 self-start sm:self-auto">
            <Droplets className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>{t.waterTargetLabel(NUTRITION_DAILY_GUIDELINES.waterLiters)}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {NUTRITION_DAILY_GUIDELINES.essentials[lang].map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200/80 bg-slate-50/80 dm-block p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Ideal Day Distribution + Sample Day Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            <Salad className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h4>{t.idealDayTitle}</h4>
          </div>

          <ul className="divide-y divide-slate-100 dm-divide-list">
            {NUTRITION_DAILY_GUIDELINES.idealDayDistribution.map((row) => (
              <li
                key={row.key}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-4"
              >
                <span className="text-xs sm:text-sm font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                  {row.label[lang]}
                </span>
                <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed sm:text-end">
                  {row.rule[lang]}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            <UtensilsCrossed className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h4>{t.sampleDayTitle}</h4>
          </div>

          <div className="space-y-3 text-xs sm:text-sm">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 dm-block p-3.5 space-y-1">
              <span className="block text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                {t.meals.breakfast}
              </span>
              <p className="text-slate-800 dark:text-slate-100">
                {NUTRITION_DAILY_GUIDELINES.sampleDayPlan.breakfast[lang]}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 dm-block p-3.5 space-y-1">
              <span className="block text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                {t.meals.lunch}
              </span>
              <p className="text-slate-800 dark:text-slate-100">
                {NUTRITION_DAILY_GUIDELINES.sampleDayPlan.lunch[lang]}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 dm-block p-3.5 space-y-1">
              <span className="block text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                {t.meals.dinner}
              </span>
              <p className="text-slate-800 dark:text-slate-100">
                {NUTRITION_DAILY_GUIDELINES.sampleDayPlan.dinner[lang]}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 dm-block p-3.5 space-y-1">
              <span className="block text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                {t.meals.snacks}
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-800 dark:text-slate-100">
                {NUTRITION_DAILY_GUIDELINES.sampleDayPlan.snacks[lang].map(
                  (snack, idx) => (
                    <span key={idx}>{snack}</span>
                  )
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Food Categories & Allowed Portions */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.categoriesTitle}
            </h4>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.categoriesSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {FILTER_IDS.map((catId) => {
            const active = activeCategory === catId;
            return (
              <button
                key={catId}
                type="button"
                onClick={() => setActiveCategory(catId)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'bg-slate-50 border border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                {t.categoryFilters[catId]}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {visibleCategories.map((cat) => (
            <article
              key={cat.id}
              className="rounded-xl border border-slate-200/90 bg-slate-50/70 dm-block p-4 sm:p-5 space-y-3"
            >
              <div className="space-y-1 border-b border-slate-200/70 dark:border-slate-700/60 pb-2.5">
                <h5 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  {cat.name[lang]}
                </h5>
                <p className="text-xs font-medium text-teal-700 dark:text-teal-300 leading-relaxed">
                  {cat.dailyRule[lang]}
                </p>
              </div>

              <ul className="divide-y divide-slate-200/60 dark:divide-slate-700/50 text-xs sm:text-sm">
                {cat.allowedPortions.map((entry, idx) => (
                  <li
                    key={idx}
                    className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {entry.item[lang]}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300 text-end shrink-0 max-w-[55%]">
                      {entry.portion[lang]}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        {/* General Oats Usage Note */}
        <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
          <div>
            <span className="font-semibold">{t.generalNoteLabel}: </span>
            <span>{NUTRITION_GENERAL_NOTES.oatsUsage[lang]}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
