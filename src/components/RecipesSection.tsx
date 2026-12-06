import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Plus,
  Search,
  Utensils,
} from 'lucide-react';
import { HEALTHY_RECIPES } from '../domain/healthyRecipes';
import { getStrings } from '../domain/i18n';
import {
  HealthyRecipe,
  Language,
  RecipeCategory,
  RecipeGoalTag,
} from '../domain/types';
import { useDebouncedValue } from '../hooks/useDebouncedValue';

const RECIPES_PAGE_LIMIT = 50;

interface RecipesSectionProps {
  lang: Language;
  onLogRecipeAsMeal: (meal: {
    name: string;
    kcal: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
  }) => void;
}

const CATEGORIES: Array<'all' | RecipeCategory> = [
  'all',
  'breakfast',
  'main',
  'snack',
  'healthy_sweets',
  'oat_sweets',
];

const GOALS: Array<'all' | RecipeGoalTag> = [
  'all',
  'high_protein',
  'weight_loss',
  'muscle_gain',
];

export function RecipesSection({
  lang,
  onLogRecipeAsMeal,
}: RecipesSectionProps) {
  const t = getStrings(lang).recipes;
  const macroLabels = getStrings(lang).today.macros;

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 320);
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | RecipeCategory
  >('all');
  const [selectedGoal, setSelectedGoal] = useState<'all' | RecipeGoalTag>('all');
  const [visibleCount, setVisibleCount] = useState(RECIPES_PAGE_LIMIT);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [justLoggedId, setJustLoggedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setVisibleCount(RECIPES_PAGE_LIMIT);
  }, [debouncedQuery, selectedCategory, selectedGoal]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return HEALTHY_RECIPES.filter((recipe) => {
      if (selectedCategory !== 'all' && recipe.category !== selectedCategory) {
        return false;
      }
      if (selectedGoal !== 'all' && !recipe.tags.includes(selectedGoal)) {
        return false;
      }
      if (!q) return true;
      return (
        recipe.title.ar.toLowerCase().includes(q) ||
        recipe.title.en.toLowerCase().includes(q) ||
        recipe.summary.ar.toLowerCase().includes(q) ||
        recipe.summary.en.toLowerCase().includes(q) ||
        recipe.ingredients[lang].some((item) => item.toLowerCase().includes(q))
      );
    });
  }, [lang, debouncedQuery, selectedCategory, selectedGoal]);

  const visibleRecipes = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const toggleDetails = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLogRecipe = (recipe: HealthyRecipe) => {
    onLogRecipeAsMeal({
      name: recipe.title[lang],
      kcal: recipe.kcal,
      proteinG: recipe.proteinG,
      carbsG: recipe.carbsG,
      fatG: recipe.fatG,
    });
    setJustLoggedId(recipe.id);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setJustLoggedId(null);
    }, 2600);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <ChefHat className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3>{t.title}</h3>
              <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/60 text-xs font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                {filtered.length}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.subtitle}
            </p>
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[44px] ps-10 pe-3.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        {/* Category Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'bg-slate-50 border border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                {t.categories[cat]}
              </button>
            );
          })}
        </div>

        {/* Goal Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {GOALS.map((goal) => {
            const active = selectedGoal === goal;
            return (
              <button
                key={goal}
                type="button"
                onClick={() => setSelectedGoal(goal)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-teal-600 text-white'
                    : 'bg-white border border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
              >
                {t.goals[goal]}
              </button>
            );
          })}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white dm-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t.emptyState}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleRecipes.map((recipe) => {
              const isExpanded = Boolean(expandedIds[recipe.id]);
              const isLogged = justLoggedId === recipe.id;

              return (
                <article
                  key={recipe.id}
                  className="rounded-2xl border border-slate-200 bg-white dm-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {recipe.title[lang]}
                        </h4>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                          <span>{t.categories[recipe.category]}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            {t.prepTime(recipe.prepMinutes)}
                          </span>
                          <span>·</span>
                          <span>
                            {recipe.yieldLabel
                              ? recipe.yieldLabel[lang]
                              : t.servingsLabel(recipe.servings)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {recipe.summary[lang]}
                    </p>

                    {/* Macro strip */}
                    <div className="grid grid-cols-4 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 dm-block p-3 text-center">
                      <div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          kcal
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {recipe.kcal}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-teal-700 dark:text-teal-400">
                          {macroLabels.protein}
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {recipe.proteinG}
                          {macroLabels.gramUnit}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-sky-700 dark:text-sky-400">
                          {macroLabels.carbs}
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {recipe.carbsG}
                          {macroLabels.gramUnit}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-amber-700 dark:text-amber-400">
                          {macroLabels.fat}
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {recipe.fatG}
                          {macroLabels.gramUnit}
                        </span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-3 border-t border-slate-100 dm-divider space-y-3">
                        <div>
                          <h5 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                            <Utensils className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>{t.ingredientsTitle}</span>
                          </h5>
                          <ul className="space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 list-disc ps-5">
                            {recipe.ingredients[lang].map((ing, idx) => (
                              <li key={idx}>{ing}</li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <h5 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            {t.stepsTitle}
                          </h5>
                          <ol className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 list-decimal ps-5">
                            {recipe.steps[lang].map((step, idx) => (
                              <li key={idx}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleDetails(recipe.id)}
                      aria-expanded={isExpanded}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>{t.hideDetails}</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>{t.showDetails}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleLogRecipe(recipe)}
                      className={`min-h-[44px] flex-1 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                        isLogged
                          ? 'bg-emerald-600 text-white'
                          : 'bg-teal-600 hover:bg-teal-700 text-white'
                      }`}
                    >
                      {isLogged ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{t.loggedNotice}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 shrink-0" />
                          <span>{t.logMealBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {filtered.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) => prev + RECIPES_PAGE_LIMIT)
                }
                className="min-h-[44px] px-6 py-2.5 rounded-xl border border-slate-200 bg-white dm-btn-secondary hover:bg-slate-50 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors"
              >
                {t.loadMore(filtered.length - visibleCount)}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
