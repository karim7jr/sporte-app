import {
  Activity,
  BookOpen,
  ChefHat,
  ChevronRight,
  Dumbbell,
  Flame,
  Home,
  Sparkles,
  Watch,
} from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { Language } from '../../domain/types';

interface TodaySectionsGridProps {
  lang: Language;
  todayRunKm: number;
  onNavigateToWorkout: () => void;
  onNavigateToCatalog?: () => void;
  onNavigateToRecipes?: () => void;
  onNavigateToWeightLoss?: () => void;
  onNavigateToHomeWorkouts?: () => void;
  onNavigateToRehab?: () => void;
  onNavigateToRunTracker?: () => void;
  onOpenAssistant?: () => void;
}

export function TodaySectionsGrid({
  lang,
  todayRunKm,
  onNavigateToWorkout,
  onNavigateToCatalog,
  onNavigateToRecipes,
  onNavigateToWeightLoss,
  onNavigateToHomeWorkouts,
  onNavigateToRehab,
  onNavigateToRunTracker,
  onOpenAssistant,
}: TodaySectionsGridProps) {
  const strings = getStrings(lang);
  const t = strings.today;
  const runStrings = strings.running;

  return (
      <section aria-labelledby="main-sections-heading" className="space-y-3.5">
        <div>
          <h2
            id="main-sections-heading"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
          >
            {t.quickShortcutsTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {t.quickShortcutsSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* 1. Gym & Strength */}
          <button
            type="button"
            onClick={onNavigateToWorkout}
            className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-teal-400 dark:hover:border-teal-600 p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Dumbbell className="w-5 h-5" />
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.quickGymTitle}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.quickGymDesc}
              </p>
            </div>
            <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              {t.quickGymMeta}
            </p>
          </button>

          {/* 2. 3D Exercise Library */}
          {onNavigateToCatalog && (
            <button
              type="button"
              onClick={onNavigateToCatalog}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-indigo-400 dark:hover:border-indigo-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickCatalogTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickCatalogDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                {t.quickCatalogMeta}
              </p>
            </button>
          )}

          {/* 3. Healthy Recipes */}
          {onNavigateToRecipes && (
            <button
              type="button"
              onClick={onNavigateToRecipes}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-emerald-400 dark:hover:border-emerald-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <ChefHat className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickRecipesTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickRecipesDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {t.quickRecipesMeta}
              </p>
            </button>
          )}

          {/* 4. Weight-Loss Programs */}
          {onNavigateToWeightLoss && (
            <button
              type="button"
              onClick={onNavigateToWeightLoss}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-amber-400 dark:hover:border-amber-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickWeightLossTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickWeightLossDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {t.quickWeightLossMeta}
              </p>
            </button>
          )}

          {/* 5. Home Workouts */}
          {onNavigateToHomeWorkouts && (
            <button
              type="button"
              onClick={onNavigateToHomeWorkouts}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-cyan-400 dark:hover:border-cyan-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200/70 dark:border-cyan-800/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                  <Home className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickHomeTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickHomeDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                {t.quickHomeMeta}
              </p>
            </button>
          )}

          {/* 6. Disc & Physical Rehab */}
          {onNavigateToRehab && (
            <button
              type="button"
              onClick={onNavigateToRehab}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-rose-400 dark:hover:border-rose-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200/70 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickRehabTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickRehabDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                {t.quickRehabMeta}
              </p>
            </button>
          )}

          {/* 7. Smartwatch & GPS Run */}
          {onNavigateToRunTracker && (
            <button
              type="button"
              onClick={onNavigateToRunTracker}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-sky-400 dark:hover:border-sky-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/70 dark:border-sky-800/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Watch className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickRunTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickRunDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 font-mono tabular-nums">
                {todayRunKm > 0
                  ? `${todayRunKm.toFixed(2)} ${runStrings.kmUnit} · ${t.quickRunMeta}`
                  : t.quickRunMeta}
              </p>
            </button>
          )}

          {/* 8. Smart AI Assistant */}
          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              className="card-hover pressable text-start rounded-2xl border border-slate-200 bg-white dm-card hover:border-violet-400 dark:hover:border-violet-500 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200/70 dark:border-violet-800/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180 mt-1" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.quickAssistantTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.quickAssistantDesc}
                </p>
              </div>
              <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                {t.quickAssistantMeta}
              </p>
            </button>
          )}
        </div>
      </section>
  );
}
