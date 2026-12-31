import { Crown, LogOut } from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { Language } from '../../domain/types';
import { UserAccount } from '../../firebase/coachService';
import { AccountDangerSection } from './AccountDangerSection';
import { CloudErrorBanner } from './CloudErrorBanner';

export function CoachSubscriptionGate({
  lang,
  account,
  cloudError,
  onDismissCloudError,
  onSignOut,
  onOpenCoachCheckout,
  onDeleteAccount,
  onError,
}: {
  lang: Language;
  account: UserAccount;
  cloudError?: string | null;
  onDismissCloudError?: () => void;
  onSignOut: () => Promise<void>;
  onOpenCoachCheckout: () => void;
  onDeleteAccount: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const t = getStrings(lang).coach;
  return (
    <div className="space-y-6">
      <CloudErrorBanner
        error={cloudError}
        dismissLabel={t.errors.dismissError}
        onDismiss={onDismissCloudError}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
            {account.displayName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.accountBadgeCoach}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.switchAccount}</span>
        </button>
      </div>

      <section className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-white dm-card p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <span className="inline-block px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              {t.coachSubBadge}
            </span>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {t.coachSubRequiredTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              {t.coachSubRequiredDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenCoachCheckout}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <Crown className="w-4 h-4 shrink-0" />
            <span>{t.coachSubActivateBtn}</span>
          </button>
        </div>
      </section>

      <AccountDangerSection
        lang={lang}
        onDeleteAccount={onDeleteAccount}
        onError={onError}
      />
    </div>
  );
}
