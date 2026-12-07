import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { WORKOUT_TEMPLATES, WorkoutTemplate } from '../domain/exerciseCatalog';
import { getStrings } from '../domain/i18n';
import {
  PHYSICAL_CONDITION_PROGRAMS,
  RehabConditionCategory,
} from '../domain/specializedPrograms';
import { Language } from '../domain/types';

interface PhysicalConditionsSectionProps {
  lang: Language;
  onStartTemplate: (template: WorkoutTemplate) => void;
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
}: PhysicalConditionsSectionProps) {
  const t = getStrings(lang).rehab;
  const [selectedCondition, setSelectedCondition] = useState<
    'all' | RehabConditionCategory
  >('all');

  const programs = PHYSICAL_CONDITION_PROGRAMS.filter(
    (program) =>
      selectedCondition === 'all' || program.condition === selectedCondition
  );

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
        className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-200 leading-relaxed"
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
