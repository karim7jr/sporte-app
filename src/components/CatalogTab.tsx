import { useEffect, useMemo, useState } from 'react';
import { Check, Dumbbell, Home, Play, PlayCircle, Plus, Search } from 'lucide-react';
import {
  EXERCISE_CATALOG,
  WORKOUT_TEMPLATES,
  WorkoutTemplate,
} from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import { Exercise, Language, MuscleGroup, PlanTier } from '../domain/types';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { GoogleAdSenseBanner } from './GoogleAdSenseBanner';

const CATALOG_PAGE_LIMIT = 60;

interface CatalogTabProps {
  lang: Language;
  planTier: PlanTier;
  activeExerciseIds: string[];
  onAddExercise: (exercise: Exercise) => void;
  onStartHomeTemplate?: (template: WorkoutTemplate) => void;
  onWatchVideo: (exercise: Exercise) => void;
  onOpenProModal: () => void;
}

const MUSCLE_FILTERS: Array<'all' | MuscleGroup> = [
  'all',
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
];

const ENV_FILTERS: Array<'all' | 'home' | 'gym'> = ['all', 'home', 'gym'];

export function CatalogTab({
  lang,
  planTier,
  activeExerciseIds,
  onAddExercise,
  onStartHomeTemplate,
  onWatchVideo,
  onOpenProModal,
}: CatalogTabProps) {
  const t = getStrings(lang).catalog;
  const workoutT = getStrings(lang).workout;
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 320);
  const [envFilter, setEnvFilter] = useState<'all' | 'home' | 'gym'>('all');
  const [selectedMuscle, setSelectedMuscle] = useState<'all' | MuscleGroup>('all');
  const [visibleCount, setVisibleCount] = useState(CATALOG_PAGE_LIMIT);

  useEffect(() => {
    setVisibleCount(CATALOG_PAGE_LIMIT);
  }, [debouncedQuery, envFilter, selectedMuscle]);

  const homeTemplates = useMemo(
    () => WORKOUT_TEMPLATES.filter((tpl) => tpl.category === 'home'),
    []
  );

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return EXERCISE_CATALOG.filter((ex) => {
      if (envFilter === 'home' && ex.equipment !== 'bodyweight') return false;
      if (envFilter === 'gym' && ex.equipment === 'bodyweight') return false;
      if (selectedMuscle !== 'all' && ex.muscle !== selectedMuscle) return false;
      if (!q) return true;
      return (
        ex.name.ar.toLowerCase().includes(q) ||
        ex.name.en.toLowerCase().includes(q) ||
        t.muscles[ex.muscle].toLowerCase().includes(q)
      );
    });
  }, [envFilter, debouncedQuery, selectedMuscle, t.muscles]);

  const visibleExercises = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const showHomeRoutines =
    envFilter === 'home' ||
    (envFilter === 'all' && !debouncedQuery.trim() && selectedMuscle === 'all');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t.title}
          </h2>
          <span className="px-2.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/60 text-xs font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-300">
            {filtered.length}
          </span>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full min-h-[44px] ps-10 pe-3.5 rounded-xl border border-slate-200 bg-white dm-input text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      {/* Environment Filter (All / Home No Equipment / Gym) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {ENV_FILTERS.map((env) => {
          const active = envFilter === env;
          const label =
            env === 'all'
              ? t.envAll
              : env === 'home'
              ? t.envHome
              : t.envGym;
          return (
            <button
              key={env}
              type="button"
              onClick={() => setEnvFilter(env)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50'
              }`}
            >
              {env === 'home' && <Home className="w-3.5 h-3.5 shrink-0" />}
              {env === 'gym' && <Dumbbell className="w-3.5 h-3.5 shrink-0" />}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Home No-Equipment Workout Routines */}
      {showHomeRoutines && onStartHomeTemplate && (
        <section className="rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/40 dark:bg-[#0f2228] p-5 space-y-4">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Home className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3>{t.homeSectionTitle}</h3>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {t.homeSectionSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {homeTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="card-hover rounded-xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tpl.title[lang]}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {tpl.subtitle[lang]} · {tpl.durationMinutes}{' '}
                    {workoutT.minutesSuffix}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartHomeTemplate(tpl)}
                  className="pressable min-h-[44px] w-full px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.startRoutineBtn}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Muscle filter segmented bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {MUSCLE_FILTERS.map((muscle) => {
          const active = selectedMuscle === muscle;
          return (
            <button
              key={muscle}
              type="button"
              onClick={() => setSelectedMuscle(muscle)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-white border border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              {muscle === 'all' ? t.allMuscles : t.muscles[muscle]}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[#2a384f] bg-white dm-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t.emptyResults}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleExercises.map((exercise) => {
              const inSession = activeExerciseIds.includes(exercise.id);
              return (
                <article
                  key={exercise.id}
                  className="card-hover rounded-2xl border border-slate-200 bg-white dm-card p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {exercise.name[lang]}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {t.muscles[exercise.muscle]} · {t.equipment[exercise.equipment]} ·{' '}
                      {t.targetRange(
                        exercise.repRangeMin,
                        exercise.repRangeMax,
                        exercise.defaultSets
                      )}
                    </p>
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {exercise.cues[lang]}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(exercise)}
                      className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <PlayCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>{t.watchVideo}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddExercise(exercise)}
                      disabled={inSession}
                      className={`pressable min-h-[44px] flex-1 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        inSession
                          ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                          : 'bg-teal-700 hover:bg-teal-800 text-white'
                      }`}
                    >
                      {inSession ? (
                        <>
                          <Check className="w-4 h-4 shrink-0" />
                          <span>{t.added}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 shrink-0" />
                          <span>{t.addToSession}</span>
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
                  setVisibleCount((prev) => prev + CATALOG_PAGE_LIMIT)
                }
                className="min-h-[44px] px-6 py-2.5 rounded-xl border border-slate-200 bg-white dm-btn-secondary hover:bg-slate-50 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors"
              >
                {t.loadMore(filtered.length - visibleCount)}
              </button>
            </div>
          )}
        </div>
      )}

      <GoogleAdSenseBanner
        lang={lang}
        planTier={planTier}
        placementIndex={1}
        onOpenProModal={onOpenProModal}
      />
    </div>
  );
}
