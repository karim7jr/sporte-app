import { AlertTriangle, X } from 'lucide-react';

export function CloudErrorBanner({
  error,
  dismissLabel,
  onDismiss,
}: {
  error?: string | null;
  dismissLabel: string;
  onDismiss?: () => void;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span className="break-words">{error}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-rose-100 dark:hover:bg-rose-900/40 flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
