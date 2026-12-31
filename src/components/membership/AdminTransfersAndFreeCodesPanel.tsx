import { Dispatch, FormEvent, RefObject, SetStateAction } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  Gift,
  RefreshCw,
  Settings2,
  Trash2,
  XCircle,
} from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { formatUsd, PaidPlanTier } from '../../domain/monetization';
import { Language } from '../../domain/types';
import {
  GiftAccessCodeDoc,
  GiftCodeScope,
  PaymentTransferRequestDoc,
} from '../../firebase/supportAndGiftsService';
import { filterLocalizedNumericInput } from '../../utils/digits';

interface AdminTransfersAndFreeCodesPanelProps {
  lang: Language;
  adminWalletPanelRef: RefObject<HTMLElement | null>;
  showAdminWalletPanel: boolean;
  setShowAdminWalletPanel: Dispatch<SetStateAction<boolean>>;
  adminBinancePayId: string;
  setAdminBinancePayId: (v: string) => void;
  adminBinanceAddress: string;
  setAdminBinanceAddress: (v: string) => void;
  adminBinanceNetwork: string;
  setAdminBinanceNetwork: (v: string) => void;
  adminBinanceNote: string;
  setAdminBinanceNote: (v: string) => void;
  adminShamCashAccount: string;
  setAdminShamCashAccount: (v: string) => void;
  adminShamCashName: string;
  setAdminShamCashName: (v: string) => void;
  adminShamCashNote: string;
  setAdminShamCashNote: (v: string) => void;
  savingAdminWallets: boolean;
  adminWalletNotice: { ok: boolean; message: string } | null;
  handleSaveAdminWallets: (e: FormEvent) => Promise<void>;
  adminRequests: PaymentTransferRequestDoc[];
  loadingAdminRequests: boolean;
  loadAdminWalletData: () => Promise<void>;
  reviewingRequestId: string | null;
  adminReviewNotes: Record<string, string>;
  setAdminReviewNotes: Dispatch<SetStateAction<Record<string, string>>>;
  handleReviewTransfer: (
    reqItem: PaymentTransferRequestDoc,
    decision: 'approved' | 'rejected'
  ) => Promise<void>;
  showAdminGiftPanel: boolean;
  setShowAdminGiftPanel: Dispatch<SetStateAction<boolean>>;
  newGiftCode: string;
  setNewGiftCode: (v: string) => void;
  newGiftScope: GiftCodeScope;
  setNewGiftScope: (v: GiftCodeScope) => void;
  newGiftMaxUses: string;
  setNewGiftMaxUses: (v: string) => void;
  newGiftNote: string;
  setNewGiftNote: (v: string) => void;
  creatingGift: boolean;
  adminGiftError: string | null;
  setAdminGiftError: (v: string | null) => void;
  adminGiftCodes: GiftAccessCodeDoc[];
  loadingAdminGifts: boolean;
  adminGiftHasMore: boolean;
  copiedGiftCode: string | null;
  handleCreateGiftCode: (e: FormEvent) => Promise<void>;
  handleCopyGift: (code: string) => void;
  handleToggleGiftActive: (item: GiftAccessCodeDoc) => Promise<void>;
  handleDeleteGift: (code: string) => Promise<void>;
  handleLoadMoreGifts: () => Promise<void>;
  methodLabel: (m: 'binance' | 'shamcash') => string;
  planDisplayName: (p: PaidPlanTier) => string;
  statusBadge: (status: PaymentTransferRequestDoc['status']) => {
    label: string;
    cls: string;
  };
}

export function AdminTransfersAndFreeCodesPanel({
  lang,
  adminWalletPanelRef,
  showAdminWalletPanel,
  setShowAdminWalletPanel,
  adminBinancePayId,
  setAdminBinancePayId,
  adminBinanceAddress,
  setAdminBinanceAddress,
  adminBinanceNetwork,
  setAdminBinanceNetwork,
  adminBinanceNote,
  setAdminBinanceNote,
  adminShamCashAccount,
  setAdminShamCashAccount,
  adminShamCashName,
  setAdminShamCashName,
  adminShamCashNote,
  setAdminShamCashNote,
  savingAdminWallets,
  adminWalletNotice,
  handleSaveAdminWallets,
  adminRequests,
  loadingAdminRequests,
  loadAdminWalletData,
  reviewingRequestId,
  adminReviewNotes,
  setAdminReviewNotes,
  handleReviewTransfer,
  showAdminGiftPanel,
  setShowAdminGiftPanel,
  newGiftCode,
  setNewGiftCode,
  newGiftScope,
  setNewGiftScope,
  newGiftMaxUses,
  setNewGiftMaxUses,
  newGiftNote,
  setNewGiftNote,
  creatingGift,
  adminGiftError,
  setAdminGiftError,
  adminGiftCodes,
  loadingAdminGifts,
  adminGiftHasMore,
  copiedGiftCode,
  handleCreateGiftCode,
  handleCopyGift,
  handleToggleGiftActive,
  handleDeleteGift,
  handleLoadMoreGifts,
  methodLabel,
  planDisplayName,
  statusBadge,
}: AdminTransfersAndFreeCodesPanelProps) {
  const t = getStrings(lang).monetization;

  return (
    <>
                  <section
                    ref={adminWalletPanelRef}
                    className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-[#0f1f26] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setShowAdminWalletPanel((prev) => !prev)}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-teal-50/70 dark:hover:bg-teal-950/30 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Settings2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {t.adminWalletPanelTitle}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 transition-transform ${
                          showAdminWalletPanel ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {showAdminWalletPanel && (
                      <div className="px-4 pb-4 pt-2 border-t border-teal-200/70 dark:border-teal-900/60 space-y-5">
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {t.adminWalletPanelDesc}
                        </p>

                        <form
                          onSubmit={handleSaveAdminWallets}
                          className="space-y-4 rounded-xl border border-slate-200 bg-white dm-card p-4"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                {t.adminBinancePayIdLabel}
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={80}
                                value={adminBinancePayId}
                                onChange={(e) => setAdminBinancePayId(e.target.value)}
                                placeholder="e.g. 123456789"
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs font-mono text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                {t.adminBinanceNetworkLabel}
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={40}
                                value={adminBinanceNetwork}
                                onChange={(e) => setAdminBinanceNetwork(e.target.value)}
                                placeholder="TRC20 (USDT)"
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs font-mono text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                {t.adminBinanceAddressLabel}
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={140}
                                value={adminBinanceAddress}
                                onChange={(e) => setAdminBinanceAddress(e.target.value)}
                                placeholder="T..."
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs font-mono text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                {t.adminBinanceNoteLabel}
                              </label>
                              <input
                                type="text"
                                maxLength={200}
                                value={adminBinanceNote}
                                onChange={(e) => setAdminBinanceNote(e.target.value)}
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                {t.adminShamCashAccountLabel}
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={80}
                                value={adminShamCashAccount}
                                onChange={(e) => setAdminShamCashAccount(e.target.value)}
                                placeholder="09xxxxxxxx"
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs font-mono text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                {t.adminShamCashNameLabel}
                              </label>
                              <input
                                type="text"
                                maxLength={80}
                                value={adminShamCashName}
                                onChange={(e) => setAdminShamCashName(e.target.value)}
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                                {t.adminShamCashNoteLabel}
                              </label>
                              <input
                                type="text"
                                maxLength={200}
                                value={adminShamCashNote}
                                onChange={(e) => setAdminShamCashNote(e.target.value)}
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100"
                              />
                            </div>
                          </div>

                          {adminWalletNotice && (
                            <p
                              className={`text-xs font-medium ${
                                adminWalletNotice.ok
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {adminWalletNotice.message}
                            </p>
                          )}

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingAdminWallets}
                              className="pressable min-h-[44px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold"
                            >
                              {savingAdminWallets
                                ? t.adminWalletSavingBtn
                                : t.adminWalletSaveBtn}
                            </button>
                          </div>
                        </form>

                        {/* Admin Transfer Requests Review */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {t.adminRequestsTitle}
                            </h5>
                            <button
                              type="button"
                              onClick={() => void loadAdminWalletData()}
                              disabled={loadingAdminRequests}
                              className="min-h-[44px] px-3 rounded-lg border border-slate-200 dm-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${
                                  loadingAdminRequests ? 'animate-spin' : ''
                                }`}
                              />
                              <span>{t.adminRequestsRefreshBtn}</span>
                            </button>
                          </div>

                          {adminRequests.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {t.adminRequestsEmpty}
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {adminRequests.map((reqItem) => {
                                const badge = statusBadge(reqItem.status);
                                const isBusy =
                                  reviewingRequestId === reqItem.requestId;
                                return (
                                  <div
                                    key={reqItem.requestId}
                                    className="rounded-xl border border-slate-200 bg-white dm-card p-3.5 space-y-2.5 text-xs"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                                        <span className="font-bold text-slate-900 dark:text-slate-100">
                                          {reqItem.userDisplayName}
                                        </span>
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                          {reqItem.userEmail}
                                        </span>
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${badge.cls}`}>
                                          {badge.label}
                                        </span>
                                      </div>
                                      <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                                        {formatUsd(reqItem.amountUsd)} •{' '}
                                        {planDisplayName(reqItem.planTier)}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                                      <div>
                                        <span className="text-slate-400">
                                          {t.methodLabel}:{' '}
                                        </span>
                                        <span className="font-semibold">
                                          {methodLabel(reqItem.method)}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400">TxID: </span>
                                        <span className="font-mono font-semibold select-all">
                                          {reqItem.txReference}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400">
                                          Sender:{' '}
                                        </span>
                                        <span className="font-mono select-all">
                                          {reqItem.senderContact}
                                        </span>
                                      </div>
                                      {reqItem.note && (
                                        <div>
                                          <span className="text-slate-400">
                                            Note:{' '}
                                          </span>
                                          <span>{reqItem.note}</span>
                                        </div>
                                      )}
                                    </div>

                                    {reqItem.status === 'pending' && (
                                      <div className="pt-2 border-t border-slate-100 dm-divider flex flex-col sm:flex-row gap-2">
                                        <input
                                          type="text"
                                          maxLength={240}
                                          value={
                                            adminReviewNotes[reqItem.requestId] ?? ''
                                          }
                                          onChange={(e) =>
                                            setAdminReviewNotes((prev) => ({
                                              ...prev,
                                              [reqItem.requestId]: e.target.value,
                                            }))
                                          }
                                          placeholder={t.adminReviewNotePlaceholder}
                                          className="flex-1 min-h-[44px] px-3 rounded-lg border border-slate-200 bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100"
                                        />
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleReviewTransfer(
                                              reqItem,
                                              'approved'
                                            )
                                          }
                                          className="pressable min-h-[44px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          <span>{t.adminApproveBtn}</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleReviewTransfer(
                                              reqItem,
                                              'rejected'
                                            )
                                          }
                                          className="pressable min-h-[44px] px-3.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                                        >
                                          <XCircle className="w-3.5 h-3.5" />
                                          <span>{t.adminRejectBtn}</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Developer Admin Free Access Code Manager */}
                  <section className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-[#1d1a12] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowAdminGiftPanel((prev) => !prev)}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-amber-50/70 dark:hover:bg-amber-950/30 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {t.adminGiftPanelTitle}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 transition-transform ${
                          showAdminGiftPanel ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {showAdminGiftPanel && (
                      <div className="px-4 pb-4 pt-1 border-t border-amber-200/70 dark:border-amber-900/60 space-y-4">
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {t.adminGiftPanelDesc}
                        </p>

                        <form
                          onSubmit={handleCreateGiftCode}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-3">
                            <input
                              type="text"
                              value={newGiftCode}
                              onChange={(e) =>
                                setNewGiftCode(
                                  e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                                )
                              }
                              placeholder={t.adminGiftCodePlaceholder}
                              minLength={10}
                              maxLength={24}
                              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white dm-input text-xs font-mono uppercase text-slate-900 dark:text-slate-100"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <select
                              value={newGiftScope}
                              onChange={(e) =>
                                setNewGiftScope(e.target.value as GiftCodeScope)
                              }
                              className="w-full min-h-[44px] px-2.5 rounded-xl border border-slate-200 bg-white dm-input text-xs text-slate-900 dark:text-slate-100"
                            >
                              <option value="all">{t.adminGiftScopeAll}</option>
                              <option value="athlete">
                                {t.adminGiftScopeAthlete}
                              </option>
                              <option value="coach">{t.adminGiftScopeCoach}</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              value={newGiftMaxUses}
                              onChange={(e) => {
                                setNewGiftMaxUses(
                                  filterLocalizedNumericInput(e.target.value, false)
                                );
                                if (adminGiftError) setAdminGiftError(null);
                              }}
                              aria-label={t.adminGiftMaxUsesLabel}
                              title={t.adminGiftMaxUsesLabel}
                              className="w-full min-h-[44px] px-2.5 rounded-xl border border-slate-200 bg-white dm-input text-xs font-mono text-slate-900 dark:text-slate-100"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              value={newGiftNote}
                              onChange={(e) => setNewGiftNote(e.target.value)}
                              placeholder={t.adminGiftNotePlaceholder}
                              maxLength={120}
                              className="w-full min-h-[44px] px-2.5 rounded-xl border border-slate-200 bg-white dm-input text-xs text-slate-900 dark:text-slate-100"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <button
                              type="submit"
                              disabled={creatingGift}
                              className="pressable w-full min-h-[44px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
                            >
                              {creatingGift
                                ? t.adminGiftCreatingBtn
                                : t.adminGiftCreateBtn}
                            </button>
                          </div>
                        </form>

                        {adminGiftError && (
                          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                            {adminGiftError}
                          </p>
                        )}

                        {loadingAdminGifts && adminGiftCodes.length === 0 ? (
                          <div className="space-y-2">
                            <div className="h-12 rounded-xl bg-white/70 dark:bg-[#162132] animate-pulse" />
                            <div className="h-12 rounded-xl bg-white/70 dark:bg-[#162132] animate-pulse" />
                          </div>
                        ) : adminGiftCodes.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t.adminGiftEmpty}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {adminGiftCodes.map((item) => (
                              <div
                                key={item.code}
                                className="rounded-xl border border-slate-200 bg-white dm-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                      {item.code}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                        item.active
                                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                      }`}
                                    >
                                      {item.active
                                        ? t.adminGiftActiveBadge
                                        : t.adminGiftPausedBadge}
                                    </span>
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                      {t.adminGiftUsageLabel(
                                        item.usedCount,
                                        item.maxUses
                                      )}
                                    </span>
                                    <span className="text-[11px] text-teal-700 dark:text-teal-300">
                                      {item.scope === 'coach'
                                        ? t.adminGiftScopeCoach
                                        : item.scope === 'athlete'
                                        ? t.adminGiftScopeAthlete
                                        : t.adminGiftScopeAll}
                                    </span>
                                  </div>
                                  {item.note && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      {item.note}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyGift(item.code)}
                                    className="min-h-[44px] px-3 rounded-lg border border-slate-200 dm-btn-secondary text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Copy className="w-3 h-3" />
                                    <span>
                                      {copiedGiftCode === item.code
                                        ? t.adminGiftCopiedBtn
                                        : t.adminGiftCopyBtn}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleGiftActive(item)}
                                    className="min-h-[44px] px-3 rounded-lg border border-slate-200 dm-btn-secondary text-[11px] font-semibold"
                                  >
                                    {item.active
                                      ? t.adminGiftTogglePauseBtn
                                      : t.adminGiftToggleResumeBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteGift(item.code)}
                                    aria-label={t.adminGiftDeleteBtn}
                                    className="min-h-[44px] min-w-[44px] rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}

                            {adminGiftHasMore && (
                              <button
                                type="button"
                                disabled={loadingAdminGifts}
                                onClick={() => void handleLoadMoreGifts()}
                                className="min-h-[44px] px-4 rounded-lg border border-slate-200 dm-btn-secondary text-xs font-semibold"
                              >
                                {t.adminGiftLoadMoreBtn}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
    </>
  );
}
