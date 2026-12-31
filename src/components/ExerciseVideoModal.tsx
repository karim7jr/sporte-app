import { lazy, Suspense, useEffect, useState } from 'react';
import { Box, Layers, X } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Exercise, Gender, Language } from '../domain/types';
const LazyExercise3DViewer = lazy(() =>
  import('./three/Exercise3DViewer').then((m) => ({
    default: m.Exercise3DViewer,
  }))
);

const LazyPhotorealStretchCanvas = lazy(() =>
  import('./three/PhotorealStretchCanvas').then((m) => ({
    default: m.PhotorealStretchCanvas,
  }))
);

type ViewerMode = 'unified' | 'pose_studio';

interface ExerciseVideoModalProps {
  exercise: Exercise | null;
  lang: Language;
  defaultGender?: Gender;
  onClose: () => void;
}

export function ExerciseVideoModal({
  exercise,
  lang,
  defaultGender = Gender.MALE,
  onClose,
}: ExerciseVideoModalProps) {
  const supportsPoseStudio = exercise?.id === 'seated_forward_fold';
  const [viewerMode, setViewerMode] = useState<ViewerMode>('unified');

  useEffect(() => {
    setViewerMode('unified');
  }, [exercise?.id]);

  useEffect(() => {
    if (!exercise) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [exercise, onClose]);

  if (!exercise) return null;

  const t = getStrings(lang).catalog;
  const activeMode: ViewerMode = supportsPoseStudio ? viewerMode : 'unified';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-video-title"
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-pop w-full sm:max-w-3xl bg-white border border-slate-200 dm-modal rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mt-3 shrink-0" />

        <div className="px-5 pt-4 pb-3 border-b border-slate-100 dm-divider flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {activeMode === 'pose_studio'
                ? t.viewerStudioSubtitle
                : t.videoModalSubtitle}
            </p>
            <h3
              id="exercise-video-title"
              className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-50 truncate"
            >
              {exercise.name[lang]}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t.muscles[exercise.muscle]} · {t.equipment[exercise.equipment]} ·{' '}
              {t.targetRange(
                exercise.repRangeMin,
                exercise.repRangeMax,
                exercise.defaultSets
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeVideo}
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e293c] hover:text-slate-900 dark:hover:text-slate-100 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {supportsPoseStudio && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewerMode('unified')}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                  activeMode === 'unified'
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>{t.viewerAnatomyBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewerMode('pose_studio')}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                  activeMode === 'pose_studio'
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Box className="w-4 h-4 shrink-0" />
                <span>{t.viewerPhotorealBtn}</span>
              </button>
            </div>
          )}

          {activeMode === 'pose_studio' ? (
            <Suspense
              fallback={
                <div className="w-full aspect-[4/3] sm:aspect-video min-h-[300px] rounded-xl bg-[#12181B] border border-neutral-800 flex items-center justify-center">
                  <Box className="w-8 h-8 text-teal-400" />
                </div>
              }
            >
              <LazyPhotorealStretchCanvas
                key={`${exercise.id}-photoreal`}
                lang={lang}
                defaultGender={defaultGender}
                initialPose="fold"
              />
            </Suspense>
          ) : (
            <Suspense
              fallback={
                <div className="w-full aspect-[4/3] sm:aspect-video min-h-[300px] rounded-xl bg-[#12181B] border border-neutral-800 flex items-center justify-center">
                  <Box className="w-8 h-8 text-teal-400" />
                </div>
              }
            >
              <LazyExercise3DViewer
                key={exercise.id}
                exercise={exercise}
                lang={lang}
                defaultGender={defaultGender}
              />
            </Suspense>
          )}

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.cuesTitle}
            </h4>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {exercise.cues[lang]}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 dm-divider flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {t.closeVideo}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
