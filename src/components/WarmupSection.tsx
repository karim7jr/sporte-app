import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, HeartPulse } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Language, SessionExercise } from '../domain/types';
import {
  getPrimaryMuscleGroup,
  WARMUP_BY_MUSCLE,
} from '../domain/warmupCatalog';

interface WarmupSectionProps {
  lang: Language;
  exercises: SessionExercise[];
}

export function WarmupSection({ lang, exercises }: WarmupSectionProps) {
  const t = getStrings(lang).workout.warmup;
  const muscleNames = getStrings(lang).catalog.muscles;

  const primaryMuscle = getPrimaryMuscleGroup(exercises);
  const drills = WARMUP_BY_MUSCLE[primaryMuscle];

  const [expanded, setExpanded] = useState(true);
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  const completedCount = drills.filter((d) => checkedIds[d.id]).length;
  const allDone = drills.length > 0 && completedCount === drills.length;

  const toggleDrill = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      aria-label={t.title}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.title}
            </h3>
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                allDone
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {allDone ? t.allDone : t.progress(completedCount, drills.length)}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.subtitle(muscleNames[primaryMuscle], drills.length)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <span>{expanded ? t.toggleHide : t.toggleShow}</span>
          {expanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>
      </div>

      {expanded && (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
          {drills.map((drill) => {
            const done = Boolean(checkedIds[drill.id]);
            return (
              <li key={drill.id} className="py-3 first:pt-3 last:pb-0">
                <button
                  type="button"
                  onClick={() => toggleDrill(drill.id)}
                  aria-pressed={done}
                  className="w-full min-h-[44px] text-start flex items-start gap-3 rounded-xl p-1.5 -mx-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <span
                    className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      done
                        ? 'bg-teal-600 text-white'
                        : 'border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className={`text-sm font-medium ${
                          done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {drill.name[lang]}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                        {drill.prescription[lang]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {drill.cue[lang]}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
