import { useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { Language } from '../domain/types';

interface AppCoverShowcaseProps {
  lang: Language;
  onStartWorkout: () => void;
}

export function AppCoverShowcase({
  lang,
  onStartWorkout,
}: AppCoverShowcaseProps) {
  const t = getStrings(lang);
  const cover = t.today.heroCover;
  const [coverFailed, setCoverFailed] = useState(false);

  return (
    <section
      aria-label={t.appName}
      className="relative overflow-hidden rounded-2xl border border-slate-800 dark:border-[#26354d] bg-slate-950 text-white shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_30px_-10px_rgba(0,0,0,0.65)]"
    >
      {!coverFailed ? (
        <picture aria-hidden="true">
          <source
            media="(max-width: 640px)"
            srcSet="/hero-cover-sm.webp"
            type="image/webp"
          />
          <source
            media="(min-width: 641px)"
            srcSet="/hero-cover.webp"
            type="image/webp"
          />
          <img
            src="/hero-cover.webp"
            alt=""
            aria-hidden="true"
            width={1280}
            height={714}
            loading="eager"
            fetchPriority="high"
            decoding="sync"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
          />
        </picture>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-slate-950 via-teal-950/70 to-slate-900"
        />
      )}

      {/* Measured contrast scrim for WCAG AA legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-slate-950/35"
      />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-5 p-5 sm:p-7 min-h-[172px] sm:min-h-[200px]">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 max-w-2xl">
          <picture aria-hidden="true" className="shrink-0">
            <source
              srcSet="/app-logo-xs.webp 64w, /app-logo-thumb.webp 128w"
              sizes="64px"
              type="image/webp"
            />
            <img
              src="/app-logo-thumb.webp"
              alt=""
              aria-hidden="true"
              width={64}
              height={64}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border border-white/20 object-cover shrink-0 shadow-lg"
            />
          </picture>
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
              {cover.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-xl">
              {cover.subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onStartWorkout}
          className="pressable min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm"
        >
          <Dumbbell className="w-4 h-4 shrink-0" />
          <span>{cover.startBtn}</span>
        </button>
      </div>
    </section>
  );
}
