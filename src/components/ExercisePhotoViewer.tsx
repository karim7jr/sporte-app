import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useEffect,
  useState,
} from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  ImageOff,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { getExerciseDemoPhotos } from '../domain/exerciseDemoPhotos';
import { getStrings } from '../domain/i18n';
import { Gender, type Exercise, type Language } from '../domain/types';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const LazyExercise3DViewer = lazyWithRetry(() =>
  import('./three/Exercise3DViewer').then((m) => ({
    default: m.Exercise3DViewer,
  }))
);

interface Viewer3DErrorBoundaryProps {
  resetKey: string;
  lang: Language;
  hasPhotos: boolean;
  onBackToPhotos: () => void;
  children: ReactNode;
}

interface Viewer3DErrorBoundaryState {
  hasError: boolean;
  retryCount: number;
}

class Viewer3DErrorBoundary extends Component<
  Viewer3DErrorBoundaryProps,
  Viewer3DErrorBoundaryState
> {
  state: Viewer3DErrorBoundaryState = { hasError: false, retryCount: 0 };

  static getDerivedStateFromError(): Partial<Viewer3DErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('3D viewer failed to load:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: Viewer3DErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    const isAr = this.props.lang === 'ar';
    return (
      <div className="w-full aspect-[4/3] sm:aspect-video min-h-[300px] bg-[#12181B] flex flex-col items-center justify-center p-6 text-center gap-3">
        <p className="text-sm font-semibold text-slate-100">
          {isAr
            ? 'تعذّر تحميل المجسم ثلاثي الأبعاد مؤقتاً.'
            : 'Unable to load the 3D model right now.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() =>
              this.setState((prev) => ({
                hasError: false,
                retryCount: prev.retryCount + 1,
              }))
            }
            className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors"
          >
            {isAr ? 'إعادة المحاولة' : 'Retry 3D'}
          </button>
          {this.props.hasPhotos && (
            <button
              type="button"
              onClick={this.props.onBackToPhotos}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors"
            >
              {isAr ? 'العودة للصور' : 'Back to Photos'}
            </button>
          )}
        </div>
      </div>
    );
  }
}

type PlaybackSpeed = 0.5 | 1 | 1.5;
type ViewerMode = 'photos' | '3d';

interface ExercisePhotoViewerProps {
  exercise: Exercise;
  lang: Language;
  defaultGender?: Gender;
  showCues?: boolean;
}

const BASE_INTERVAL_MS = 1000;

export function ExercisePhotoViewer({
  exercise,
  lang,
  defaultGender = Gender.MALE,
  showCues = false,
}: ExercisePhotoViewerProps) {
  const photos = getExerciseDemoPhotos(exercise.id);
  const [viewerMode, setViewerMode] = useState<ViewerMode>('photos');
  const [frameIndex, setFrameIndex] = useState<0 | 1>(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [hudExpanded, setHudExpanded] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const intervalMs = Math.round(BASE_INTERVAL_MS / speed);

  useEffect(() => {
    setViewerMode('photos');
    setFrameIndex(0);
    setIsPlaying(true);
    setLoadFailed(false);
  }, [exercise.id]);

  useEffect(() => {
    if (viewerMode !== 'photos' || !photos || !isPlaying || loadFailed) return;
    const id = window.setInterval(() => {
      setFrameIndex((prev) => (prev === 0 ? 1 : 0));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [viewerMode, photos, isPlaying, loadFailed, intervalMs]);

  const handleReset = () => {
    setFrameIndex(0);
    setSpeed(1);
    setIsPlaying(true);
  };

  const catStrings = getStrings(lang).catalog;
  const muscleLabel = catStrings.muscles[exercise.muscle];

  const labels =
    lang === 'ar'
      ? {
          play: 'تشغيل',
          pause: 'إيقاف',
          reset: 'إعادة ضبط',
          step1: 'البداية',
          step2: 'الأداء',
          phase1: 'وضع البداية / تحكم',
          phase2: 'أداء الحركة / انقباض',
          targetMuscle: `العضلة المستهدفة: ${muscleLabel}`,
          photosBtn: 'صور',
          model3dBtn: '3D',
          open3dFallback: 'عرض المجسم 3D',
          loading3d: 'جاري تجهيز المجسم ثلاثي الأبعاد...',
          toggleControls: hudExpanded ? 'إخفاء التحكم' : 'إظهار التحكم',
          howToTitle: 'طريقة الأداء الصحيحة',
          noDemo: 'لا يتوفر عرض توضيحي لهذا التمرين',
          noDemoHint:
            'يمكنك اتباع إرشادات الأداء أدناه أو التبديل إلى المجسم ثلاثي الأبعاد (3D).',
          altFrame: (step: number) =>
            `${exercise.name.ar} — صورة ${step} من 2`,
        }
      : {
          play: 'Play',
          pause: 'Pause',
          reset: 'Reset',
          step1: 'Start',
          step2: 'Finish',
          phase1: 'Start / Control',
          phase2: 'Drive / Contraction',
          targetMuscle: `Target: ${muscleLabel}`,
          photosBtn: 'Photos',
          model3dBtn: '3D',
          open3dFallback: 'Open 3D Model',
          loading3d: 'Loading 3D athletic model...',
          toggleControls: hudExpanded ? 'Hide Controls' : 'Show Controls',
          howToTitle: 'How to perform',
          noDemo: 'no demonstration available',
          noDemoHint:
            'Follow the form cues below or switch to the preserved 3D model.',
          altFrame: (step: number) =>
            `${exercise.name.en} — photo ${step} of 2`,
        };

  const modeSwitcher = (
    <div
      role="group"
      aria-label={lang === 'ar' ? 'وضع العرض' : 'Viewer Mode'}
      className="pointer-events-auto inline-flex items-center gap-1 rounded-xl bg-[#12181B]/95 border border-slate-700/90 p-1 shadow-md"
    >
      <button
        type="button"
        onClick={() => setViewerMode('photos')}
        aria-pressed={viewerMode === 'photos'}
        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
          viewerMode === 'photos'
            ? 'bg-teal-600 text-white shadow-sm'
            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
        }`}
      >
        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
        <span>{labels.photosBtn}</span>
      </button>
      <button
        type="button"
        onClick={() => setViewerMode('3d')}
        aria-pressed={viewerMode === '3d'}
        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
          viewerMode === '3d'
            ? 'bg-teal-600 text-white shadow-sm'
            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
        }`}
      >
        <Box className="w-3.5 h-3.5 shrink-0" />
        <span>{labels.model3dBtn}</span>
      </button>
    </div>
  );

  const cuesStrip = showCues ? (
    <div className="px-3.5 py-2.5 bg-[#151c20] border-t border-slate-800 text-start">
      <p className="text-[11px] font-semibold text-teal-300">
        {labels.howToTitle}
      </p>
      <p className="mt-0.5 text-xs text-slate-200 leading-relaxed">
        {exercise.cues[lang]}
      </p>
    </div>
  ) : null;

  if (viewerMode === '3d') {
    return (
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#12181B]">
        <div className="px-2.5 py-2 border-b border-slate-800 flex items-center justify-between gap-2 bg-[#12181B]">
          <span className="text-xs font-semibold text-teal-300 truncate">
            {labels.targetMuscle}
          </span>
          {modeSwitcher}
        </div>
        <Viewer3DErrorBoundary
          resetKey={exercise.id}
          lang={lang}
          hasPhotos={Boolean(photos && !loadFailed)}
          onBackToPhotos={() => setViewerMode('photos')}
        >
          <Suspense
            fallback={
              <div className="w-full aspect-[4/3] sm:aspect-video min-h-[300px] bg-[#12181B] animate-pulse flex items-center justify-center text-xs text-slate-400">
                {labels.loading3d}
              </div>
            }
          >
            <LazyExercise3DViewer
              key={`${exercise.id}-3d`}
              exercise={exercise}
              lang={lang}
              defaultGender={defaultGender}
            />
          </Suspense>
        </Viewer3DErrorBoundary>
        {cuesStrip}
      </div>
    );
  }

  if (!photos || loadFailed) {
    return (
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#12181B]">
        <div className="relative w-full aspect-[4/3] sm:aspect-video min-h-[300px] flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="absolute top-2.5 inset-x-2.5 z-10 flex items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300">
              <span>{labels.targetMuscle}</span>
            </div>
            {modeSwitcher}
          </div>
          <div className="w-12 h-12 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400">
            <ImageOff className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-semibold text-slate-100">
              {labels.noDemo}
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              {labels.noDemoHint}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setViewerMode('3d')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Box className="w-4 h-4 shrink-0" />
            <span>{labels.open3dFallback}</span>
          </button>
        </div>
        {cuesStrip}
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#12181B]">
      <div className="relative w-full aspect-[4/3] sm:aspect-video min-h-[300px] bg-[#12181B] select-none">
        {/* Real demonstration frames alternating based on selected speed */}
        {photos.map((src, idx) => {
          const active = frameIndex === idx;
          return (
            <img
              key={src}
              src={src}
              alt={labels.altFrame(idx + 1)}
              loading="lazy"
              decoding="async"
              onError={() => setLoadFailed(true)}
              aria-hidden={!active}
              className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${
                active ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />
          );
        })}

        {/* Top Overlay: Target Muscle + Movement Phase + Photos/3D Switcher */}
        <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300">
              <span>{labels.targetMuscle}</span>
            </div>

            <div className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 tabular-nums">
              <span>{frameIndex === 0 ? labels.phase1 : labels.phase2}</span>
              <div className="w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-400 transition-all duration-200"
                  style={{ width: frameIndex === 0 ? '45%' : '100%' }}
                />
              </div>
              <span className="text-slate-400">{frameIndex + 1}/2</span>
            </div>
          </div>

          {modeSwitcher}
        </div>

        {/* Bottom Collapsible Control Dock (Play/Pause, Speed, Frame, Reset, Hide/Show) */}
        <div className="absolute bottom-2.5 inset-x-2.5 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
          {hudExpanded ? (
            <div className="pointer-events-auto w-full max-w-xl rounded-xl bg-[#12181B]/95 border border-slate-700/80 px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                aria-pressed={!isPlaying}
                aria-label={isPlaying ? labels.pause : labels.play}
                className="min-h-[40px] min-w-[44px] px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 shrink-0" />
                ) : (
                  <Play className="w-4 h-4 shrink-0" />
                )}
                <span>{isPlaying ? labels.pause : labels.play}</span>
              </button>

              {/* Speed Controls (0.5x / 1x / 1.5x) */}
              <div className="flex items-center gap-1">
                {([0.5, 1, 1.5] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSpeed(val)}
                    aria-pressed={speed === val}
                    className={`min-h-[40px] min-w-[40px] px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      speed === val
                        ? 'bg-[#1e292e] text-teal-300 border border-teal-500/60'
                        : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                    }`}
                  >
                    {val}x
                  </button>
                ))}
              </div>

              {/* Frame Step + Reset + Hide Controls */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex(0);
                  }}
                  aria-pressed={frameIndex === 0}
                  className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    frameIndex === 0
                      ? 'bg-teal-700/85 text-white border border-teal-500/70'
                      : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                  }`}
                >
                  {labels.step1}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex(1);
                  }}
                  aria-pressed={frameIndex === 1}
                  className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    frameIndex === 1
                      ? 'bg-teal-700/85 text-white border border-teal-500/70'
                      : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                  }`}
                >
                  {labels.step2}
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  aria-label={labels.reset}
                  title={labels.reset}
                  className="min-h-[40px] min-w-[40px] rounded-lg bg-[#171f23] hover:bg-[#1e272c] text-slate-300 border border-slate-800 flex items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setHudExpanded(false)}
                  aria-label={labels.toggleControls}
                  title={labels.toggleControls}
                  className="min-h-[40px] min-w-[40px] rounded-lg bg-[#171f23] hover:bg-[#1e272c] text-slate-300 border border-slate-800 flex items-center justify-center transition-colors"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                aria-label={isPlaying ? labels.pause : labels.play}
                className="min-h-[40px] min-w-[44px] px-3 rounded-lg bg-[#12181B]/95 border border-slate-700 text-teal-300 flex items-center justify-center"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setHudExpanded(true)}
                aria-label={labels.toggleControls}
                className="min-h-[40px] px-3 rounded-lg bg-[#12181B]/95 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ChevronUp className="w-4 h-4" />
                <span>{labels.toggleControls}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {cuesStrip}
    </div>
  );
}
