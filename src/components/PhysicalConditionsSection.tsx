import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Box,
  CheckCircle2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import {
  EXERCISE_CATALOG,
  WORKOUT_TEMPLATES,
  WorkoutTemplate,
} from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import {
  PHYSICAL_CONDITION_PROGRAMS,
  RehabConditionCategory,
} from '../domain/specializedPrograms';
import { Exercise, Language } from '../domain/types';

interface PhysicalConditionsSectionProps {
  lang: Language;
  onStartTemplate: (template: WorkoutTemplate) => void;
  onPreviewExercise?: (exercise: Exercise) => void;
}

const CONDITION_FILTERS: Array<'all' | RehabConditionCategory> = [
  'all',
  'disc',
  'neck_shoulder',
  'knee',
  'recovery',
];

export function PhysicalConditionsSection({
  lang,
  onStartTemplate,
  onPreviewExercise,
}: PhysicalConditionsSectionProps) {
  const t = getStrings(lang).rehab;
  const [selectedCondition, setSelectedCondition] = useState<
    'all' | RehabConditionCategory
  >('all');
  const [mobilityImgFailed, setMobilityImgFailed] = useState(false);

  const seatedFoldExercise = useMemo(
    () => EXERCISE_CATALOG.find((ex) => ex.id === 'seated_forward_fold'),
    []
  );

  const programs = PHYSICAL_CONDITION_PROGRAMS.filter(
    (program) =>
      selectedCondition === 'all' || program.condition === selectedCondition
  );

  const showMobilityCard =
    Boolean(seatedFoldExercise) &&
    Boolean(onPreviewExercise) &&
    (selectedCondition === 'all' || selectedCondition === 'recovery');

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
            {t.sectionTitle}
          </h3>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
          {t.sectionSubtitle}
        </p>
      </div>

      {/* Medical Safety Reminder */}
      <div
        role="note"
        className="rounded-2xl border border-amber-400/50 dark:border-amber-500/35 bg-amber-50/75 dark:bg-amber-950/35 backdrop-blur-md p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed"
      >
        <ShieldAlert className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">{t.medicalNoticeTitle}</p>
          <p>{t.medicalNoticeBody}</p>
        </div>
      </div>

      {/* Condition Filter Buttons */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CONDITION_FILTERS.map((filterKey) => {
          const active = selectedCondition === filterKey;
          return (
            <button
              key={filterKey}
              type="button"
              onClick={() => setSelectedCondition(filterKey)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.filters[filterKey]}
            </button>
          );
        })}
      </div>

      {showMobilityCard && seatedFoldExercise && onPreviewExercise && (
        <div className="overflow-hidden rounded-2xl border border-slate-800/80 dark:border-[#253652] bg-slate-950 text-white">
          <div className="grid grid-cols-1 md:grid-cols-12 items-center">
            <div className="md:col-span-4 relative min-h-[160px] h-full bg-slate-950 overflow-hidden">
              {!mobilityImgFailed ? (
                <img
                  src="/seated-forward-fold-3d.jpg"
                  alt={t.mobilitySpotlightTitle}
                  width={1200}
                  height={900}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setMobilityImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-br from-slate-950 via-teal-950/70 to-slate-900 flex items-center justify-center"
                >
                  <Box className="w-8 h-8 text-teal-400/70" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent md:bg-gradient-to-e md:from-transparent md:to-slate-950/60"
              />
            </div>

            <div className="md:col-span-8 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                  <Box className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.mobilitySpotlightKicker}</span>
                </span>
                <h4 className="text-sm sm:text-base font-bold text-white">
                  {t.mobilitySpotlightTitle}
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                  {t.mobilitySpotlightBody}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onPreviewExercise(seatedFoldExercise)}
                className="pressable min-h-[44px] px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Box className="w-4 h-4 shrink-0" />
                <span>{t.mobilityPreviewBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {programs.map((program) => {
          const matchedTemplate = WORKOUT_TEMPLATES.find(
            (tpl) => tpl.id === program.templateId
          );

          return (
            <article
              key={program.id}
              className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-300 tabular-nums">
                    {program.conditionBadge[lang]} ·{' '}
                    {t.sessionMeta(program.daysPerWeek, program.sessionMinutes)}
                  </p>
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                    {program.title[lang]}
                  </h4>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {program.summary[lang]}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dm-divider">
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{t.safeMovementsTitle}</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc ps-4">
                      {program.safeMovements[lang].map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                      <Ban className="w-4 h-4 shrink-0" />
                      <span>{t.avoidMovementsTitle}</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc ps-4">
                      {program.avoidMovements[lang].map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dm-divider flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>{program.precautions[lang]}</span>
                </div>

                {program.condition === 'disc' && (
                  <div
                    role="note"
                    className="rounded-xl border border-amber-400/45 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2.5 flex items-start gap-2 text-xs font-medium text-amber-950 dark:text-amber-100 leading-relaxed"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <span>{t.discCardDisclaimer}</span>
                  </div>
                )}
              </div>

              {matchedTemplate && (
                <button
                  type="button"
                  onClick={() => onStartTemplate(matchedTemplate)}
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 shrink-0" />
                  <span>{t.startSafeRoutineBtn}</span>
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
