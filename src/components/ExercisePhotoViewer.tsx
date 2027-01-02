import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ImageOff,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { getExerciseDemoEntry } from '../domain/exerciseDemoPhotos';
import { getStrings } from '../domain/i18n';
import { type Exercise, type Language } from '../domain/types';

type PlaybackSpeed = 0.5 | 1 | 1.5;

interface ExercisePhotoViewerProps {
  exercise: Exercise;
  lang: Language;
  showCues?: boolean;
}

const BASE_INTERVAL_MS = 1000;

export function ExercisePhotoViewer({
  exercise,
  lang,
  showCues = false,
}: ExercisePhotoViewerProps) {
  const demo = getExerciseDemoEntry(exercise.id);
  const photos = demo?.images ?? null;
  const frameCount = photos?.length ?? 0;
  const isStatic = Boolean(demo?.isStatic || (photos && frameCount === 1));

  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [hudExpanded, setHudExpanded] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const isGenerated = Boolean(
    demo?.datasetId.startsWith('generated:') ||
      demo?.generatedIndices?.includes(isStatic ? 0 : frameIndex)
  );

  const intervalMs = Math.round(BASE_INTERVAL_MS / speed);

  useEffect(() => {
    setFrameIndex(0);
    setIsPlaying(true);
    setLoadFailed(false);
  }, [exercise.id]);

  useEffect(() => {
    if (!photos || isStatic || frameCount < 2 || !isPlaying || loadFailed) return;
    const id = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frameCount);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [photos, isStatic, frameCount, isPlaying, loadFailed, intervalMs]);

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
          staticHold: 'وضعية ثبات',
          aiGenerated: 'صورة توضيحية بالذكاء الاصطناعي',
          targetMuscle: `العضلة المستهدفة: ${muscleLabel}`,
          toggleControls: hudExpanded ? 'إخفاء التحكم' : 'إظهار التحكم',
          howToTitle: 'طريقة الأداء الصحيحة',
          noDemo: 'لا يتوفر عرض لهذا التمرين',
          altStatic: `${exercise.name.ar} — وضعية ثبات`,
          altFrame: (step: number, total: number) =>
            `${exercise.name.ar} — صورة ${step} من ${total}`,
          threeFrameLabels:
            exercise.id === 'home_prone_ytw'
              ? ['Y', 'T', 'W']
              : exercise.id === 'home_pushup_to_side_plank'
                ? ['بلانك', 'ضغط', 'بلانك جانبي']
                : exercise.id === 'home_burpees'
                  ? ['وقوف', 'قرفصاء', 'بلانك', 'قفز']
                  : null,
        }
      : {
          play: 'Play',
          pause: 'Pause',
          reset: 'Reset',
          step1: 'Start',
          step2: 'Finish',
          phase1: 'Start / Control',
          phase2: 'Drive / Contraction',
          staticHold: 'Static hold',
          aiGenerated: 'AI-generated illustration',
          targetMuscle: `Target: ${muscleLabel}`,
          toggleControls: hudExpanded ? 'Hide Controls' : 'Show Controls',
          howToTitle: 'How to perform',
          noDemo: 'No demonstration available',
          altStatic: `${exercise.name.en} — static hold`,
          altFrame: (step: number, total: number) =>
            `${exercise.name.en} — photo ${step} of ${total}`,
          threeFrameLabels:
            exercise.id === 'home_prone_ytw'
              ? ['Y', 'T', 'W']
              : exercise.id === 'home_pushup_to_side_plank'
                ? ['Plank', 'Push-up', 'Side Plank']
                : exercise.id === 'home_burpees'
                  ? ['Stand', 'Squat', 'Plank', 'Jump']
                  : null,
        };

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

  if (!photos || loadFailed) {
    return (
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#12181B]">
        <div className="relative w-full aspect-[4/3] sm:aspect-video min-h-[260px] flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="absolute top-2.5 inset-x-2.5 z-10 flex items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300">
              <span>{labels.targetMuscle}</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400">
            <ImageOff className="w-6 h-6" />
          </div>
          <div className="space-y-2 max-w-md">
            <p className="text-sm font-semibold text-slate-100">
              {labels.noDemo}
            </p>
            <div className="rounded-lg bg-[#171f23] border border-slate-700/70 px-3.5 py-2.5 text-start">
              <p className="text-[11px] font-semibold text-teal-300">
                {labels.howToTitle}
              </p>
              <p className="mt-1 text-xs text-slate-200 leading-relaxed">
                {exercise.cues[lang]}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isStatic) {
    return (
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#12181B]">
        <div className="relative w-full aspect-[4/3] sm:aspect-video min-h-[300px] bg-[#12181B] select-none">
          <img
            src={photos[0]}
            alt={labels.altStatic}
            loading="lazy"
            decoding="async"
            onError={() => setLoadFailed(true)}
            className="absolute inset-0 w-full h-full object-contain"
          />

          <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300">
              <span>{labels.targetMuscle}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isGenerated && (
                <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-300">
                  <span>{labels.aiGenerated}</span>
                </div>
              )}
              <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200">
                <span>{labels.staticHold}</span>
              </div>
            </div>
          </div>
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
              alt={labels.altFrame(idx + 1, frameCount)}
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

        {/* Top Overlay: Target Muscle + Movement Phase */}
        <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300">
              <span>{labels.targetMuscle}</span>
            </div>

            <div className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 tabular-nums">
              <span>
                {labels.threeFrameLabels
                  ? labels.threeFrameLabels[frameIndex] ?? `${frameIndex + 1}`
                  : frameIndex === 0
                    ? labels.phase1
                    : labels.phase2}
              </span>
              <div className="w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-400 transition-all duration-200"
                  style={{
                    width: `${Math.round(((frameIndex + 1) / frameCount) * 100)}%`,
                  }}
                />
              </div>
              <span className="text-slate-400">
                {frameIndex + 1}/{frameCount}
              </span>
            </div>
          </div>

          {isGenerated && (
            <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-300">
              <span>{labels.aiGenerated}</span>
            </div>
          )}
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
                {photos.map((_, idx) => {
                  const stepLabel = labels.threeFrameLabels
                    ? labels.threeFrameLabels[idx] ?? `${idx + 1}`
                    : idx === 0
                      ? labels.step1
                      : labels.step2;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setFrameIndex(idx);
                      }}
                      aria-pressed={frameIndex === idx}
                      className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                        frameIndex === idx
                          ? 'bg-teal-700/85 text-white border border-teal-500/70'
                          : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                      }`}
                    >
                      {stepLabel}
                    </button>
                  );
                })}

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
