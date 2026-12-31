import { useState } from 'react';
import {
  AlertTriangle,
  Flame,
  HeartPulse,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { WORKOUT_TEMPLATES, WorkoutTemplate } from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import {
  WEIGHT_LOSS_PROGRAMS,
  WeightLossTrack,
} from '../domain/specializedPrograms';
import { Language } from '../domain/types';

interface WeightLossProgramsSectionProps {
  lang: Language;
  onStartTemplate: (template: WorkoutTemplate) => void;
}

export function WeightLossProgramsSection({
  lang,
  onStartTemplate,
}: WeightLossProgramsSectionProps) {
  const t = getStrings(lang).weightLoss;
  const [selectedTrack, setSelectedTrack] = useState<WeightLossTrack>('healthy');

  const programs = WEIGHT_LOSS_PROGRAMS.filter(
    (program) => program.track === selectedTrack
  );

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
          {t.sectionTitle}
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
          {t.sectionSubtitle}
        </p>
      </div>

      {/* Interactive Track Switcher: Healthy (No Chronic Diseases) vs Chronic Conditions */}
      <div
        role="tablist"
        aria-label={t.trackSelectorLabel}
        className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-2xl border border-slate-200/80 bg-slate-100 dm-track"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedTrack === 'healthy'}
          onClick={() => setSelectedTrack('healthy')}
          className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            selectedTrack === 'healthy'
              ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Flame className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <span>{t.trackHealthyBtn}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={selectedTrack === 'chronic'}
          onClick={() => setSelectedTrack('chronic')}
          className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            selectedTrack === 'chronic'
              ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <HeartPulse className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <span>{t.trackChronicBtn}</span>
        </button>
      </div>

      {selectedTrack === 'chronic' ? (
        <div
          role="note"
          className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-200 leading-relaxed"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">{t.chronicNoticeTitle}</p>
            <p>{t.chronicNoticeBody}</p>
          </div>
        </div>
      ) : (
        <div
          role="note"
          className="rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/50 dark:bg-[#0f2228] p-4 flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
        >
          <ShieldCheck className="w-5 h-5 shrink-0 text-teal-600 dark:text-teal-400 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {t.healthyNoticeTitle}
            </p>
            <p>{t.healthyNoticeBody}</p>
          </div>
        </div>
      )}

      <div
        role="note"
        className="rounded-2xl border border-amber-400/50 dark:border-amber-500/35 bg-amber-50/75 dark:bg-amber-950/35 backdrop-blur-md px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed"
      >
        <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-semibold">
            {t.medicalDisclaimerTitle}
          </p>
          <p>{t.medicalDisclaimerBody}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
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
                    {program.intensityLabel[lang]} ·{' '}
                    {t.weeksDaysMeta(program.durationWeeks, program.daysPerWeek)}
                  </p>
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                    {program.title[lang]}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {program.targetAudience[lang]}
                  </p>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {program.summary[lang]}
                </p>

                <div className="pt-3 border-t border-slate-100 dm-divider space-y-1">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.nutritionPlanLabel}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {program.calorieGuidance[lang]}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dm-divider space-y-1.5">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.weeklyScheduleLabel}
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc ps-4">
                    {program.weeklyPlan[lang].map((step, index) => (
                      <li key={index}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100 dm-divider">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {t.safetyLabel}:{' '}
                    </span>
                    {program.safetyNotes[lang]}
                  </p>
                </div>

                {program.track === 'chronic' && (
                  <div
                    role="note"
                    className="rounded-xl border border-amber-400/45 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2.5 flex items-start gap-2 text-xs font-medium text-amber-950 dark:text-amber-100 leading-relaxed"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <span>{t.chronicCardDisclaimer}</span>
                  </div>
                )}
              </div>

              {matchedTemplate && (
                <button
                  type="button"
                  onClick={() => onStartTemplate(matchedTemplate)}
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 shrink-0" />
                  <span>{t.startProgramBtn}</span>
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
