import { useMemo, useState } from 'react';
import { Check, PlayCircle, Plus, Search } from 'lucide-react';
import { EXERCISE_CATALOG } from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import { Exercise, Language, MuscleGroup, PlanTier } from '../domain/types';
import { GoogleAdSenseBanner } from './GoogleAdSenseBanner';

interface CatalogTabProps {
  lang: Language;
  planTier: PlanTier;
  activeExerciseIds: string[];
  onAddExercise: (exercise: Exercise) => void;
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

export function CatalogTab({
  lang,
  planTier,
  activeExerciseIds,
  onAddExercise,
  onWatchVideo,
  onOpenProModal,
}: CatalogTabProps) {
  const t = getStrings(lang).catalog;
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<'all' | MuscleGroup>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISE_CATALOG.filter((ex) => {
      if (selectedMuscle !== 'all' && ex.muscle !== selectedMuscle) return false;
      if (!q) return true;
      return (
        ex.name.ar.toLowerCase().includes(q) ||
        ex.name.en.toLowerCase().includes(q) ||
        t.muscles[ex.muscle].toLowerCase().includes(q)
      );
    });
  }, [query, selectedMuscle, t.muscles]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
          {t.title}
        </h2>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full min-h-[44px] ps-10 pe-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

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
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {muscle === 'all' ? t.allMuscles : t.muscles[muscle]}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((exercise) => {
          const inSession = activeExerciseIds.includes(exercise.id);
          return (
            <article
              key={exercise.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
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
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <PlayCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>{t.watchVideo}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onAddExercise(exercise)}
                  disabled={inSession}
                  className={`min-h-[44px] flex-1 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                    inSession
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                      : 'bg-teal-600 hover:bg-teal-700 text-white'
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

      <GoogleAdSenseBanner
        lang={lang}
        planTier={planTier}
        placementIndex={1}
        onOpenProModal={onOpenProModal}
      />
    </div>
  );
}
