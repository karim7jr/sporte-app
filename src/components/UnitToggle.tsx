import { getStrings } from '../domain/i18n';
import { Language, WeightUnit } from '../domain/types';

interface UnitToggleProps {
  lang: Language;
  unit: WeightUnit;
  onChange: (unit: WeightUnit) => void;
}

export function UnitToggle({ lang, unit, onChange }: UnitToggleProps) {
  const t = getStrings(lang).units;

  return (
    <div
      role="group"
      aria-label={t.label}
      className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
    >
      {(['kg', 'lbs'] as const).map((option) => {
        const active = unit === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={active}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {option === 'kg' ? t.kgShort : t.lbsShort}
          </button>
        );
      })}
    </div>
  );
}
