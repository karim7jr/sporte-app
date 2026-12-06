import { useEffect, useState } from 'react';
import { ExternalLink, WifiOff, X } from 'lucide-react';
import { EXERCISE_CATALOG } from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import { Exercise, Language } from '../domain/types';

interface ExerciseVideoModalProps {
  exercise: Exercise | null;
  lang: Language;
  onClose: () => void;
}

export function ExerciseVideoModal({
  exercise,
  lang,
  onClose,
}: ExerciseVideoModalProps) {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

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
  const videoId =
    exercise.videoId ||
    EXERCISE_CATALOG.find((item) => item.id === exercise.id)?.videoId ||
    '';

  const embedUrl = videoId
    ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`
    : '';
  const watchUrl = videoId
    ? `https://www.youtube.com/watch?v=${videoId}`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(
        `${exercise.name.en} proper form`
      )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-video-title"
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-pop w-full sm:max-w-2xl bg-white border border-slate-200 dm-modal rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mt-3 shrink-0" />

        <div className="px-5 pt-4 pb-3 border-b border-slate-100 dm-divider flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {t.videoModalSubtitle}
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

        <div className="p-5 space-y-4 overflow-y-auto">
          {videoId && isOnline && (
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-[#2a384f]">
              <iframe
                key={videoId}
                src={embedUrl}
                title={exercise.name[lang]}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          )}

          {videoId && !isOnline && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 dm-block p-5 flex items-center gap-3">
              <WifiOff className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {lang === 'ar'
                  ? 'بث الفيديو يتطلب اتصالاً بالإنترنت. نقاط الأداء الصحيحة متاحة أدناه دون اتصال.'
                  : 'Video streaming requires an internet connection. Form cues below remain cached offline.'}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.cuesTitle}
            </h4>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {exercise.cues[lang]}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 dm-divider flex flex-wrap items-center justify-between gap-3">
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{t.openOnYoutube}</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 ms-auto transition-colors"
            >
              {t.closeVideo}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
