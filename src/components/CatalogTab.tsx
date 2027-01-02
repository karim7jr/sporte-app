import { useEffect, useMemo, useState } from 'react';
import { Check, Dumbbell, Home, Image as ImageIcon, Play, Plus, Search } from 'lucide-react';
import {
  EXERCISE_CATALOG,
  WORKOUT_TEMPLATES,
  WorkoutTemplate,
} from '../domain/exerciseCatalog';
import { getExerciseDemoEntry } from '../domain/exerciseDemoPhotos';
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
  const [spotlightImgFailed, setSpotlightImgFailed] = useState(false);

  useEffect(() => {
    setVisibleCount(CATALOG_PAGE_LIMIT);
  }, [debouncedQuery, envFilter, selectedMuscle]);

  const homeTemplates = useMemo(
    () => WORKOUT_TEMPLATES.filter((tpl) => tpl.category === 'home'),
    []
  );

  const gymTemplates = useMemo(
    () => WORKOUT_TEMPLATES.filter((tpl) => tpl.category === 'gym'),
    []
  );

  const seatedFoldExercise = useMemo(
    () => EXERCISE_CATALOG.find((ex) => ex.id === 'seated_forward_fold'),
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

  const showGymRoutines =
    envFilter === 'gym' ||
    (envFilter === 'all' && !debouncedQuery.trim() && selectedMuscle === 'all');

  const showMobilitySpotlight =
    Boolean(seatedFoldExercise) &&
    envFilter !== 'gym' &&
    !debouncedQuery.trim() &&
    (selectedMuscle === 'all' || selectedMuscle === 'core');

  const seatedFoldInSession = seatedFoldExercise
    ? activeExerciseIds.includes(seatedFoldExercise.id)
    : false;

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

          <div
            className={
              homeTemplates.length >= 4
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5'
                : 'grid grid-cols-1 md:grid-cols-3 gap-3.5'
            }
          >
            {homeTemplates.map((tpl) => {
              const tplExercises = tpl.exerciseIds
                .map((exId) => EXERCISE_CATALOG.find((e) => e.id === exId))
                .filter((e): e is Exercise => Boolean(e));
              return (
                <div
                  key={tpl.id}
                  className="card-hover rounded-xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tpl.title[lang]}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {tpl.subtitle[lang]} · {tpl.durationMinutes}{' '}
                        {workoutT.minutesSuffix}
                      </p>
                    </div>
                    {tplExercises.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tplExercises.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() => onWatchVideo(ex)}
                            className="min-h-[32px] px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 dm-btn-secondary hover:border-teal-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors"
                          >
                            <ImageIcon className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span className="truncate max-w-[130px]">
                              {ex.name[lang]}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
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
              );
            })}
          </div>
        </section>
      )}

      {/* Gym Equipment Split Workout Routines */}
      {showGymRoutines && onStartHomeTemplate && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-[#2a384f] bg-slate-50/70 dark:bg-[#111926] p-5 space-y-4">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Dumbbell className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3>{t.gymSectionTitle}</h3>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {t.gymSectionSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {gymTemplates.map((tpl) => {
              const tplExercises = tpl.exerciseIds
                .map((exId) => EXERCISE_CATALOG.find((e) => e.id === exId))
                .filter((e): e is Exercise => Boolean(e));
              return (
                <div
                  key={tpl.id}
                  className="card-hover rounded-xl border border-slate-200 bg-white dm-card p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tpl.title[lang]}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {tpl.subtitle[lang]} · {tpl.durationMinutes}{' '}
                        {workoutT.minutesSuffix}
                      </p>
                    </div>
                    {tplExercises.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tplExercises.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() => onWatchVideo(ex)}
                            className="min-h-[32px] px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 dm-btn-secondary hover:border-teal-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors"
                          >
                            <ImageIcon className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span className="truncate max-w-[130px]">
                              {ex.name[lang]}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartHomeTemplate(tpl)}
                    className="pressable min-h-[44px] w-full px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-teal-700 dark:hover:bg-teal-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.startGymRoutineBtn}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Flexibility & Posture Photo Spotlight */}
      {showMobilitySpotlight && seatedFoldExercise && (
        <section className="overflow-hidden rounded-2xl border border-slate-800/80 dark:border-[#253652] bg-gradient-to-br from-slate-950 via-[#0d1726] to-[#0f2529] text-white shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-5 relative min-h-[190px] sm:min-h-[220px] bg-slate-950 overflow-hidden">
              {!spotlightImgFailed ? (
                <img
                  src="/exercises/seated_forward_fold/1.webp"
                  alt={t.spotlightTitle}
                  width={640}
                  height={427}
                  loading="lazy"
                  decoding="async"
                  onError={() => setSpotlightImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-br from-slate-950 via-teal-950/70 to-slate-900 flex items-center justify-center"
                >
                  <ImageIcon className="w-10 h-10 text-teal-400/70" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent md:bg-gradient-to-e md:from-transparent md:to-slate-950/60"
              />
            </div>

            <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.spotlightKicker}</span>
                </span>
                <h3 className="text-base sm:text-lg font-bold text-white [text-wrap:balance]">
                  {t.spotlightTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {t.spotlightBody}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onWatchVideo(seatedFoldExercise)}
                  className="pressable min-h-[44px] px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span>{t.spotlightPreviewBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddExercise(seatedFoldExercise)}
                  disabled={seatedFoldInSession}
                  className={`pressable min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    seatedFoldInSession
                      ? 'bg-teal-950/70 border border-teal-700/70 text-teal-300'
                      : 'border border-white/20 bg-white/10 hover:bg-white/15 text-white'
                  }`}
                >
                  {seatedFoldInSession ? (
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
            </div>
          </div>
        </section>
      )}

      {/* Muscle filter segmented bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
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
              const demo = getExerciseDemoEntry(exercise.id);
              const previewSrc = demo?.images[0] ?? null;
              const isGenerated = Boolean(
                demo?.datasetId.startsWith('generated:') ||
                  demo?.generatedIndices?.includes(0)
              );
              return (
                <article
                  key={exercise.id}
                  className="card-hover rounded-2xl border border-slate-200 bg-white dm-card overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {previewSrc && (
                      <button
                        type="button"
                        onClick={() => onWatchVideo(exercise)}
                        aria-label={`${exercise.name[lang]} — ${t.watchVideo}`}
                        className="group relative block w-full aspect-[16/10] bg-slate-950 overflow-hidden border-b border-slate-200/80 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                      >
                        <img
                          src={previewSrc}
                          alt={exercise.name[lang]}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        {isGenerated && (
                          <span className="pointer-events-none absolute bottom-2 start-2 rounded-md bg-[#12181B]/90 border border-slate-700/80 px-2 py-0.5 text-[10px] font-medium text-slate-200">
                            {lang === 'ar'
                              ? 'صورة توضيحية بالذكاء الاصطناعي'
                              : 'AI-generated illustration'}
                          </span>
                        )}
                        <span className="pointer-events-none absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/20 transition-colors" />
                      </button>
                    )}

                    <div className="p-5 pb-0">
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
                  </div>

                  <div className="p-5 pt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(exercise)}
                      className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <ImageIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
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
