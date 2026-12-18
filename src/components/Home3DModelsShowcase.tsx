import { Suspense, useMemo, useState } from 'react';
import { Box, Maximize2 } from 'lucide-react';
import { EXERCISE_CATALOG } from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import { Exercise, Gender, Language, MuscleGroup } from '../domain/types';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const LazyExercise3DViewer = lazyWithRetry(() =>
  import('./three/Exercise3DViewer').then((m) => ({
    default: m.Exercise3DViewer,
  }))
);

interface Home3DModelsShowcaseProps {
  lang: Language;
  defaultGender?: Gender;
  onExpandVideo: (exercise: Exercise) => void;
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

function isHomeNoEquipmentExercise(ex: Exercise): boolean {
  return (
    ex.id.startsWith('home_') ||
    ex.id === 'seated_forward_fold' ||
    ex.id.startsWith('rehab_') ||
    ex.id === 'russian_twist'
  );
}

export function Home3DModelsShowcase({
  lang,
  defaultGender = Gender.MALE,
  onExpandVideo,
}: Home3DModelsShowcaseProps) {
  const catStrings = getStrings(lang).catalog;
  const [selectedMuscle, setSelectedMuscle] = useState<'all' | MuscleGroup>('all');

  const homeExercises = useMemo(
    () => EXERCISE_CATALOG.filter(isHomeNoEquipmentExercise),
    []
  );

  const [selectedId, setSelectedId] = useState<string>(
    () => homeExercises[0]?.id ?? 'home_pushups'
  );

  const filteredExercises = useMemo(() => {
    if (selectedMuscle === 'all') return homeExercises;
    return homeExercises.filter((ex) => ex.muscle === selectedMuscle);
  }, [homeExercises, selectedMuscle]);

  const activeExercise = useMemo(() => {
    const found = filteredExercises.find((ex) => ex.id === selectedId);
    return found ?? filteredExercises[0] ?? homeExercises[0] ?? null;
  }, [filteredExercises, homeExercises, selectedId]);

  const titleText =
    lang === 'ar'
      ? 'مجسمات التمارين المنزلية (3D)'
      : 'Home Workout 3D Models';
  const subtitleText =
    lang === 'ar'
      ? 'اضغط على أي تمرين منزلي لعرض المجسم الرياضي ثلاثي الأبعاد مباشرة هنا أو تكبيره بملء الشاشة.'
      : 'Select any home exercise to preview its 3D athletic model live here or expand full screen.';
  const expandLabel = lang === 'ar' ? 'تكبير 3D' : 'Expand 3D';
  const previewHereLabel = lang === 'ar' ? 'معروضة الآن' : 'Previewing';
  const showHereLabel = lang === 'ar' ? 'عرض المجسم' : 'Show Model';

  if (!activeExercise) return null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Box className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {titleText}
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/60 text-xs font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-300">
              {filteredExercises.length}
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {subtitleText}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onExpandVideo(activeExercise)}
          className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Maximize2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span>{expandLabel}</span>
        </button>
      </div>

      {/* Inline Live 3D Stage (single WebGL context for fast mobile performance) */}
      <div className="rounded-2xl overflow-hidden border border-slate-800/80 bg-[#12181B]">
        <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#12181B]">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-100 truncate">
              {activeExercise.name[lang]}
            </p>
            <p className="text-xs text-slate-400">
              {catStrings.muscles[activeExercise.muscle]} ·{' '}
              {catStrings.equipment[activeExercise.equipment]} ·{' '}
              {activeExercise.defaultSets}×{activeExercise.repRangeMin}–
              {activeExercise.repRangeMax}
            </p>
          </div>
        </div>

        <Suspense
          fallback={
            <div className="h-[340px] sm:h-[400px] w-full bg-[#12181B] animate-pulse flex items-center justify-center text-xs text-slate-400">
              {lang === 'ar'
                ? 'جاري تجهيز المجسم ثلاثي الأبعاد...'
                : 'Loading 3D athletic model...'}
            </div>
          }
        >
          <LazyExercise3DViewer
            exercise={activeExercise}
            lang={lang}
            defaultGender={defaultGender}
          />
        </Suspense>
      </div>

      {/* Muscle Filter Bar */}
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
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-50 border border-slate-200 dm-btn-secondary text-slate-600 dark:text-slate-300 hover:bg-slate-100'
              }`}
            >
              {muscle === 'all' ? catStrings.allMuscles : catStrings.muscles[muscle]}
            </button>
          );
        })}
      </div>

      {/* Home Exercise 3D Models Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredExercises.map((ex) => {
          const isSelected = activeExercise.id === ex.id;
          return (
            <article
              key={ex.id}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                isSelected
                  ? 'border-teal-500 dark:border-teal-400 bg-teal-50/50 dark:bg-[#102429]'
                  : 'border-slate-200 bg-slate-50/70 dm-block'
              }`}
            >
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {ex.name[lang]}
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {catStrings.muscles[ex.muscle]} · {ex.defaultSets}×
                  {ex.repRangeMin}–{ex.repRangeMax}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedId(ex.id)}
                  className={`pressable min-h-[44px] flex-1 px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-teal-700 text-white'
                      : 'bg-white border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Box className="w-3.5 h-3.5 shrink-0" />
                  <span>{isSelected ? previewHereLabel : showHereLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onExpandVideo(ex)}
                  aria-label={`${expandLabel} — ${ex.name[lang]}`}
                  className="pressable min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-200 bg-white dm-btn-secondary hover:bg-slate-100 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0"
                >
                  <Maximize2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
