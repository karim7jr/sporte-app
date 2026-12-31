import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Download,
  Gift,
  Headphones,
  Lock,
  LogIn,
  Receipt,
  RefreshCw,
  Settings2,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import {
  buildFitnessCsvExport,
  clearPaymentGatewayConfigCache,
  computeOrderSummary,
  createCheckoutSession,
  downloadCsvFile,
  fetchPaymentGatewayConfig,
  formatUsd,
  isProPlan,
  MonetizationApiError,
  OrderSummaryBreakdown,
  PaidPlanTier,
  PaymentGatewayConfig,
  validatePromoOnServer,
} from '../domain/monetization';
import {
  Language,
  MealEntry,
  PaymentMethodId,
  PlanTier,
  SavedWorkoutSession,
  SubscriptionRecord,
  WeightUnit,
} from '../domain/types';
import {
  cancelUserPendingPaymentRequest,
  createAdminGiftCode,
  deleteAdminGiftCode,
  GiftAccessCodeDoc,
  GiftCodeScope,
  isDeveloperAdmin,
  listAdminGiftCodes,
  listAdminPaymentRequests,
  listUserPaymentRequests,
  normalizeGiftCodeInput,
  PaymentTransferRequestDoc,
  reviewAdminPaymentRequest,
  saveAdminPaymentsConfig,
  submitPaymentTransferRequest,
  toggleAdminGiftCodeActive,
} from '../firebase/supportAndGiftsService';
import { getFriendlyAuthError } from '../firebase/authMessages';
import {
  clearFormDraft,
  filterLocalizedNumericInput,
  loadFormDraft,
  normalizeDigits,
  parseLocalizedInt,
  saveFormDraft,
} from '../utils/digits';

const CHECKOUT_DRAFT_KEY = 'sf_checkout_draft_v1';

interface CheckoutDraft {
  billingEmail: string;
  txReference: string;
  senderContact: string;
  transferNote: string;
  promoInput: string;
}

interface CheckoutFieldErrors {
  billingEmail?: string;
  txReference?: string;
  senderContact?: string;
}

export type CheckoutStep = 'plans' | 'checkout' | 'receipt';

interface ProMembershipModalProps {
  isOpen: boolean;
  lang: Language;
  planTier: PlanTier;
  subscription: SubscriptionRecord | null;
  initialPlan?: PaidPlanTier;
  initialStep?: 'plans' | 'checkout';
  defaultEmail?: string;
  firebaseUser?: User | null;
  onSignIn?: () => Promise<void>;
  onOpenSupport?: (category?: 'billing' | 'code') => void;
  weightUnit: WeightUnit;
  workoutHistory: SavedWorkoutSession[];
  meals: MealEntry[];
  onActivateSubscription: (record: SubscriptionRecord) => void;
  onDowngradeToFree: () => Promise<void> | void;
  onClose: () => void;
}

function formatShortDate(epochMs: number, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toISOString().slice(0, 10);
  }
}

export function ProMembershipModal({
  isOpen,
  lang,
  planTier,
  subscription,
  initialPlan,
  initialStep = 'plans',
  defaultEmail,
  firebaseUser = null,
  onSignIn,
  onOpenSupport,
  weightUnit,
  workoutHistory,
  meals,
  onActivateSubscription,
  onDowngradeToFree,
  onClose,
}: ProMembershipModalProps) {
  const t = getStrings(lang).monetization;
  const isAdmin = isDeveloperAdmin(firebaseUser);

  const [step, setStep] = useState<CheckoutStep>(initialStep);
  const [athleteCycle, setAthleteCycle] = useState<'pro_monthly' | 'pro_annual'>(
    planTier === 'pro_monthly' ? 'pro_monthly' : 'pro_annual'
  );
  const [selectedCycle, setSelectedCycle] = useState<PaidPlanTier>(
    initialPlan ??
      (planTier === 'coach_monthly'
        ? 'coach_monthly'
        : planTier === 'pro_monthly'
        ? 'pro_monthly'
        : 'pro_annual')
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('binance');
  const [loadingGatewayConfig, setLoadingGatewayConfig] = useState(false);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>({
    availableMethods: ['binance', 'shamcash', 'instant'],
    binance: {
      configured: false,
      payId: '',
      walletAddress: '',
      network: 'TRC20 (USDT)',
      note: '',
    },
    shamcash: {
      configured: false,
      accountNumber: '',
      accountName: '',
      note: '',
    },
  });

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountPercent: number;
  } | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<{
    ok: boolean;
    message: string;
    needsSignIn?: boolean;
  } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  const [billingEmail, setBillingEmail] = useState(
    defaultEmail ?? subscription?.billingEmail ?? ''
  );
  const [txReference, setTxReference] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [copiedWalletField, setCopiedWalletField] = useState<string | null>(null);

  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutFieldErrors, setCheckoutFieldErrors] = useState<CheckoutFieldErrors>({});
  const [checkoutDraftRestored, setCheckoutDraftRestored] = useState(false);
  const [checkoutNeedsSignIn, setCheckoutNeedsSignIn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [gatewayLoadError, setGatewayLoadError] = useState<string | null>(null);
  const [transfersLoadError, setTransfersLoadError] = useState<string | null>(null);
  const submittingPaymentRef = useRef(false);
  const checkingPromoRef = useRef(false);
  const savingWalletsRef = useRef(false);
  const creatingGiftRef = useRef(false);
  const [latestReceipt, setLatestReceipt] = useState<SubscriptionRecord | null>(
    null
  );
  const [submittedTransfer, setSubmittedTransfer] =
    useState<PaymentTransferRequestDoc | null>(null);
  const [myTransferRequests, setMyTransferRequests] = useState<
    PaymentTransferRequestDoc[]
  >([]);

  // Developer Admin Wallet Config & Transfer Review state
  const [showAdminWalletPanel, setShowAdminWalletPanel] = useState(false);
  const [adminBinancePayId, setAdminBinancePayId] = useState('');
  const [adminBinanceAddress, setAdminBinanceAddress] = useState('');
  const [adminBinanceNetwork, setAdminBinanceNetwork] = useState('TRC20 (USDT)');
  const [adminBinanceNote, setAdminBinanceNote] = useState('');
  const [adminShamCashAccount, setAdminShamCashAccount] = useState('');
  const [adminShamCashName, setAdminShamCashName] = useState('');
  const [adminShamCashNote, setAdminShamCashNote] = useState('');
  const [savingAdminWallets, setSavingAdminWallets] = useState(false);
  const [adminWalletNotice, setAdminWalletNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [adminRequests, setAdminRequests] = useState<
    PaymentTransferRequestDoc[]
  >([]);
  const [loadingAdminRequests, setLoadingAdminRequests] = useState(false);
  const [reviewingRequestId, setReviewingRequestId] = useState<string | null>(null);
  const [adminReviewNotes, setAdminReviewNotes] = useState<
    Record<string, string>
  >({});

  // Developer Admin Gift Code Manager state
  const [showAdminGiftPanel, setShowAdminGiftPanel] = useState(false);
  const [adminGiftCodes, setAdminGiftCodes] = useState<GiftAccessCodeDoc[]>([]);
  const [adminGiftCursor, setAdminGiftCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [adminGiftHasMore, setAdminGiftHasMore] = useState(false);
  const [loadingAdminGifts, setLoadingAdminGifts] = useState(false);
  const [newGiftCode, setNewGiftCode] = useState('');
  const [newGiftScope, setNewGiftScope] = useState<GiftCodeScope>('all');
  const [newGiftMaxUses, setNewGiftMaxUses] = useState('5');
  const [newGiftNote, setNewGiftNote] = useState('');
  const [creatingGift, setCreatingGift] = useState(false);
  const [adminGiftError, setAdminGiftError] = useState<string | null>(null);
  const [copiedGiftCode, setCopiedGiftCode] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const adminWalletPanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadUserTransfers = useCallback(async () => {
    if (!firebaseUser?.uid) {
      setMyTransferRequests([]);
      setTransfersLoadError(null);
      return;
    }
    setTransfersLoadError(null);
    try {
      const items = await listUserPaymentRequests(firebaseUser.uid);
      setMyTransferRequests(items);
    } catch {
      setTransfersLoadError(t.transfersLoadError);
    }
  }, [firebaseUser?.uid, t.transfersLoadError]);

  const loadAdminGifts = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAdminGifts(true);
    setAdminGiftError(null);
    try {
      const page = await listAdminGiftCodes(null);
      setAdminGiftCodes(page.items);
      setAdminGiftCursor(page.lastDoc);
      setAdminGiftHasMore(page.hasMore);
    } catch (err) {
      setAdminGiftError(
        err instanceof Error ? err.message : 'Unable to load access codes.'
      );
    } finally {
      setLoadingAdminGifts(false);
    }
  }, [isAdmin]);

  const loadAdminWalletData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAdminRequests(true);
    try {
      const [cfg, requests] = await Promise.all([
        fetchPaymentGatewayConfig(true),
        listAdminPaymentRequests(),
      ]);
      setGatewayConfig(cfg);
      setAdminBinancePayId(cfg.binance.payId);
      setAdminBinanceAddress(cfg.binance.walletAddress);
      setAdminBinanceNetwork(cfg.binance.network || 'TRC20 (USDT)');
      setAdminBinanceNote(cfg.binance.note);
      setAdminShamCashAccount(cfg.shamcash.accountNumber);
      setAdminShamCashName(cfg.shamcash.accountName);
      setAdminShamCashNote(cfg.shamcash.note);
      setAdminRequests(requests);
    } catch (err) {
      setAdminWalletNotice({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Unable to load transfer requests.',
      });
    } finally {
      setLoadingAdminRequests(false);
    }
  }, [isAdmin]);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      const defaultAthlete =
        planTier === 'pro_monthly' ? 'pro_monthly' : 'pro_annual';
      setAthleteCycle(defaultAthlete);
      const resolvedPlan: PaidPlanTier =
        initialPlan ??
        (planTier === 'coach_monthly' ? 'coach_monthly' : defaultAthlete);
      setSelectedCycle(resolvedPlan);
      setStep(initialStep);
      setCheckoutError(null);
      setCheckoutFieldErrors({});
      setCheckoutNeedsSignIn(false);
      setLatestReceipt(null);
      setSubmittedTransfer(null);
      const savedDraft = loadFormDraft<Partial<CheckoutDraft>>(CHECKOUT_DRAFT_KEY);
      const hasDraft = Boolean(
        savedDraft &&
          ((typeof savedDraft.txReference === 'string' && savedDraft.txReference.trim()) ||
            (typeof savedDraft.senderContact === 'string' && savedDraft.senderContact.trim()) ||
            (typeof savedDraft.transferNote === 'string' && savedDraft.transferNote.trim()))
      );
      setTxReference(savedDraft?.txReference ?? '');
      setSenderContact(savedDraft?.senderContact ?? '');
      setTransferNote(savedDraft?.transferNote ?? '');
      setCheckoutDraftRestored(hasDraft);
      setPromoFeedback(null);
      setAppliedPromo(null);
      setPromoInput(savedDraft?.promoInput ?? '');
      setBillingEmail(
        savedDraft?.billingEmail ||
          defaultEmail ||
          subscription?.billingEmail ||
          firebaseUser?.email ||
          ''
      );
    }
  }, [
    isOpen,
    planTier,
    initialPlan,
    initialStep,
    defaultEmail,
    subscription?.billingEmail,
    firebaseUser?.email,
  ]);

  // Auto-save checkout transfer details so closing modal to check Binance/Sham Cash never loses input
  useEffect(() => {
    if (!isOpen || submittedTransfer || latestReceipt) return;
    const hasAny = Boolean(
      txReference.trim() || senderContact.trim() || transferNote.trim() || promoInput.trim()
    );
    if (!hasAny) return;
    saveFormDraft<CheckoutDraft>(CHECKOUT_DRAFT_KEY, {
      billingEmail,
      txReference,
      senderContact,
      transferNote,
      promoInput,
    });
  }, [
    isOpen,
    submittedTransfer,
    latestReceipt,
    billingEmail,
    txReference,
    senderContact,
    transferNote,
    promoInput,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const candidateEmail =
      defaultEmail ?? subscription?.billingEmail ?? firebaseUser?.email ?? '';
    if (candidateEmail) {
      setBillingEmail((prev) => prev || candidateEmail);
    }
    if (firebaseUser) {
      setCheckoutNeedsSignIn(false);
      setCheckoutError((prev) => (prev === t.checkoutSignInPrompt ? null : prev));
      setPromoFeedback((prev) => (prev?.needsSignIn ? null : prev));
    }
  }, [
    isOpen,
    defaultEmail,
    subscription?.billingEmail,
    firebaseUser,
    t.checkoutSignInPrompt,
  ]);

  const refreshGatewayConfig = useCallback(async (force = true) => {
    setLoadingGatewayConfig(true);
    setGatewayLoadError(null);
    try {
      const cfg = await fetchPaymentGatewayConfig(force);
      setGatewayConfig(cfg);
      setPaymentMethod((prev) => {
        if (cfg.availableMethods.length > 0 && !cfg.availableMethods.includes(prev)) {
          return cfg.availableMethods[0];
        }
        // Auto-pick whichever manual wallet is actually configured if the current selection is empty
        if (
          prev === 'binance' &&
          !cfg.binance.configured &&
          cfg.shamcash.configured &&
          cfg.availableMethods.includes('shamcash')
        ) {
          return 'shamcash';
        }
        if (
          prev === 'shamcash' &&
          !cfg.shamcash.configured &&
          cfg.binance.configured &&
          cfg.availableMethods.includes('binance')
        ) {
          return 'binance';
        }
        return prev;
      });
    } catch {
      setGatewayLoadError(t.walletLoadError);
    } finally {
      setLoadingGatewayConfig(false);
    }
  }, [t.walletLoadError]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingGatewayConfig(true);
    setGatewayLoadError(null);
    void fetchPaymentGatewayConfig(true)
      .then((cfg) => {
        if (!active) return;
        setGatewayConfig(cfg);
        setPaymentMethod((prev) => {
          if (cfg.availableMethods.length > 0 && !cfg.availableMethods.includes(prev)) {
            return cfg.availableMethods[0];
          }
          if (
            prev === 'binance' &&
            !cfg.binance.configured &&
            cfg.shamcash.configured &&
            cfg.availableMethods.includes('shamcash')
          ) {
            return 'shamcash';
          }
          if (
            prev === 'shamcash' &&
            !cfg.shamcash.configured &&
            cfg.binance.configured &&
            cfg.availableMethods.includes('binance')
          ) {
            return 'binance';
          }
          return prev;
        });
      })
      .catch(() => {
        if (active) setGatewayLoadError(t.walletLoadError);
      })
      .finally(() => {
        if (active) setLoadingGatewayConfig(false);
      });
    void loadUserTransfers();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, firebaseUser?.uid, loadUserTransfers, onClose]);

  useEffect(() => {
    if (isOpen && isAdmin && showAdminGiftPanel) {
      void loadAdminGifts();
    }
  }, [isOpen, isAdmin, showAdminGiftPanel, loadAdminGifts]);

  useEffect(() => {
    if (isOpen && isAdmin && showAdminWalletPanel) {
      void loadAdminWalletData();
    }
  }, [isOpen, isAdmin, showAdminWalletPanel, loadAdminWalletData]);

  if (!isOpen) return null;

  const isPro = isProPlan(planTier);
  const isCoachSelected = selectedCycle === 'coach_monthly';
  const orderSummary: OrderSummaryBreakdown = computeOrderSummary(
    selectedCycle,
    appliedPromo?.discountPercent ?? 0,
    appliedPromo?.code ?? null
  );
  const isFreeCodeApplied =
    Boolean(appliedPromo) && orderSummary.totalCents === 0;
  const effectiveTrialMode = paymentMethod === 'instant' && !isFreeCodeApplied;
  const isManualTransferMode =
    !isFreeCodeApplied &&
    (paymentMethod === 'binance' || paymentMethod === 'shamcash');
  const isSelectedWalletConfigured =
    paymentMethod === 'binance'
      ? gatewayConfig.binance.configured
      : paymentMethod === 'shamcash'
      ? gatewayConfig.shamcash.configured
      : true;
  const openAdminWalletSettings = () => {
    setStep('plans');
    setShowAdminWalletPanel(true);
    window.setTimeout(() => {
      adminWalletPanelRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 120);
  };

  const startCheckoutForPlan = (targetPlan: PaidPlanTier) => {
    setSelectedCycle(targetPlan);
    setCheckoutError(null);
    setCheckoutNeedsSignIn(false);
    setSubmittedTransfer(null);
    setLatestReceipt(null);
    if (appliedPromo && appliedPromo.discountPercent >= 100) {
      setAppliedPromo(null);
      setPromoFeedback(null);
    }
    setStep('checkout');
  };

  const handleCopyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedWalletField(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(
        () => setCopiedWalletField(null),
        2000
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleApplyPromo = async () => {
    if (checkingPromoRef.current || checkingPromo) return;
    const cleanCode = normalizeGiftCodeInput(normalizeDigits(promoInput));
    if (!cleanCode) {
      setAppliedPromo(null);
      setPromoFeedback(null);
      return;
    }
    setPromoInput(cleanCode);

    if (!firebaseUser) {
      setAppliedPromo(null);
      setPromoFeedback({
        ok: false,
        message: t.giftCodeSignInPrompt,
        needsSignIn: Boolean(onSignIn),
      });
      return;
    }

    checkingPromoRef.current = true;
    setCheckingPromo(true);
    setPromoFeedback(null);
    try {
      const res = await validatePromoOnServer(selectedCycle, cleanCode);
      if (res.valid) {
        setAppliedPromo({
          code: res.code,
          discountPercent: res.discountPercent,
        });
        if (res.discountPercent >= 100 && paymentMethod === 'instant') {
          setPaymentMethod('binance');
        }
        setPromoFeedback({
          ok: true,
          message:
            res.discountPercent >= 100
              ? t.promoFreeAppliedMsg(res.code)
              : t.promoAppliedMsg(res.code, res.discountPercent),
        });
      } else {
        setAppliedPromo(null);
        let msg: string = t.promoInvalidMsg;
        if (res.reason === 'INACTIVE') msg = t.giftCodeInactive;
        else if (res.reason === 'EXHAUSTED') msg = t.giftCodeExhausted;
        else if (res.reason === 'WRONG_SCOPE') msg = t.giftCodeWrongPlan;
        else if (res.reason === 'ALREADY_REDEEMED') msg = t.giftCodeAlreadyUsed;
        setPromoFeedback({
          ok: false,
          message: msg,
        });
      }
    } catch (err) {
      setAppliedPromo(null);
      if (err instanceof MonetizationApiError) {
        if (err.errorCode === 'PROMO_LOCKED_OUT') {
          setPromoFeedback({ ok: false, message: t.promoLockedOut });
          return;
        }
        if (err.errorCode === 'AUTH_REQUIRED' || err.status === 401) {
          setPromoFeedback({
            ok: false,
            message: t.giftCodeSignInPrompt,
            needsSignIn: Boolean(onSignIn),
          });
          return;
        }
      }
      setPromoFeedback({
        ok: false,
        message: t.promoInvalidMsg,
      });
    } finally {
      checkingPromoRef.current = false;
      setCheckingPromo(false);
    }
  };

  const handleConfirmPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingPaymentRef.current || isSubmitting) return;
    setCheckoutError(null);
    setCheckoutFieldErrors({});
    setCheckoutNeedsSignIn(false);

    if (!firebaseUser) {
      setCheckoutError(t.checkoutSignInPrompt);
      setCheckoutNeedsSignIn(Boolean(onSignIn));
      return;
    }

    const trimmedEmail = billingEmail.trim();
    const normalizedTxRef = normalizeDigits(txReference).trim();
    const normalizedContact = normalizeDigits(senderContact).trim();
    const nextFieldErrors: CheckoutFieldErrors = {};

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextFieldErrors.billingEmail = t.emailInvalidMsg;
    }

    if (isManualTransferMode) {
      if (!isSelectedWalletConfigured) {
        setCheckoutError(t.walletNotConfiguredWarning);
        return;
      }
      if (normalizedTxRef.length < 4) {
        nextFieldErrors.txReference = t.txReferenceInvalidMsg;
      }
      if (normalizedContact.length < 2) {
        nextFieldErrors.senderContact = t.senderContactInvalidMsg;
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setCheckoutFieldErrors(nextFieldErrors);
      return;
    }

    submittingPaymentRef.current = true;
    setIsSubmitting(true);
    try {
      if (isFreeCodeApplied || effectiveTrialMode) {
        const res = await createCheckoutSession({
          planTier: selectedCycle,
          paymentMethod: isFreeCodeApplied ? 'binance' : 'instant',
          ...(trimmedEmail ? { billingEmail: trimmedEmail } : {}),
          ...(appliedPromo?.code ? { promoCode: appliedPromo.code } : {}),
        });
        if (res.subscription) {
          clearFormDraft(CHECKOUT_DRAFT_KEY);
          setCheckoutDraftRestored(false);
          onActivateSubscription(res.subscription);
          setLatestReceipt(res.subscription);
          setSubmittedTransfer(null);
          setStep('receipt');
        }
        return;
      }

      const transferMethod =
        paymentMethod === 'shamcash' ? 'shamcash' : 'binance';
      let verifiedAmountUsd = orderSummary.totalUsd;
      let verifiedPromoCode = appliedPromo?.code ?? '';

      try {
        const serverCheck = await createCheckoutSession({
          planTier: selectedCycle,
          paymentMethod: transferMethod,
          ...(trimmedEmail ? { billingEmail: trimmedEmail } : {}),
          ...(appliedPromo?.code ? { promoCode: appliedPromo.code } : {}),
        });
        if (serverCheck.orderSummary) {
          verifiedAmountUsd = serverCheck.orderSummary.totalUsd;
          verifiedPromoCode = serverCheck.orderSummary.promoCode ?? '';
        }
      } catch (serverErr) {
        // Re-throw explicit client/auth validation errors instead of masking them with local totals
        if (
          serverErr instanceof MonetizationApiError &&
          serverErr.status >= 400 &&
          serverErr.status < 500
        ) {
          throw serverErr;
        }
      }

      const submitted = await submitPaymentTransferRequest(firebaseUser, {
        planTier: selectedCycle,
        method: transferMethod,
        amountUsd: verifiedAmountUsd,
        promoCode: verifiedPromoCode,
        txReference: normalizedTxRef,
        senderContact: normalizedContact,
        note: transferNote,
        billingEmail: trimmedEmail,
      });

      clearFormDraft(CHECKOUT_DRAFT_KEY);
      setCheckoutDraftRestored(false);
      setCheckoutFieldErrors({});
      setSubmittedTransfer(submitted);
      setLatestReceipt(null);
      setMyTransferRequests((prev) => [submitted, ...prev]);
      setTxReference('');
      setSenderContact('');
      setTransferNote('');
      setStep('receipt');
    } catch (err) {
      if (err instanceof MonetizationApiError) {
        if (err.errorCode === 'AUTH_REQUIRED' || err.status === 401) {
          setCheckoutError(t.checkoutSignInPrompt);
          setCheckoutNeedsSignIn(Boolean(onSignIn));
          return;
        }
        if (err.errorCode === 'TRIAL_ALREADY_USED') {
          setCheckoutError(t.trialAlreadyUsed);
          return;
        }
        if (err.errorCode === 'CODE_ALREADY_REDEEMED') {
          setCheckoutError(t.giftCodeAlreadyUsed);
          return;
        }
        if (err.errorCode === 'CODE_EXHAUSTED') {
          setCheckoutError(t.giftCodeExhausted);
          return;
        }
        if (
          err.errorCode === 'CODE_WRONG_SCOPE' ||
          err.errorCode === 'WRONG_PLAN_SCOPE'
        ) {
          setCheckoutError(t.giftCodeWrongPlan);
          return;
        }
        if (err.errorCode === 'CODE_INACTIVE') {
          setCheckoutError(t.giftCodeInactive);
          return;
        }
        if (
          err.errorCode === 'CODE_NOT_FOUND' ||
          err.errorCode === 'INVALID_ACCESS_CODE'
        ) {
          setCheckoutError(t.promoInvalidMsg);
          return;
        }
      }
      if (err instanceof Error && err.message === 'DUPLICATE_TX_REFERENCE') {
        setCheckoutFieldErrors((prev) => ({
          ...prev,
          txReference: t.txReferenceDuplicateMsg,
        }));
        setCheckoutError(t.txReferenceDuplicateMsg);
        return;
      }
      setCheckoutError(
        err instanceof Error && err.message ? err.message : t.verifyFailedBanner
      );
    } finally {
      submittingPaymentRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCancelUserTransfer = async (
    requestId: string,
    txLockId?: string
  ) => {
    setMyTransferRequests((prev) =>
      prev.filter((r) => r.requestId !== requestId)
    );
    try {
      await cancelUserPendingPaymentRequest(requestId, txLockId);
    } catch {
      void loadUserTransfers();
    }
  };

  const handleSaveAdminWallets = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAdmin || savingWalletsRef.current) return;
    savingWalletsRef.current = true;
    setSavingAdminWallets(true);
    setAdminWalletNotice(null);
    try {
      await saveAdminPaymentsConfig(firebaseUser, {
        binancePayId: normalizeDigits(adminBinancePayId),
        binanceWalletAddress: adminBinanceAddress,
        binanceNetwork: adminBinanceNetwork,
        binanceNote: adminBinanceNote,
        shamCashAccount: normalizeDigits(adminShamCashAccount),
        shamCashName: adminShamCashName,
        shamCashNote: adminShamCashNote,
      });
      clearPaymentGatewayConfigCache();
      const refreshed = await fetchPaymentGatewayConfig(true);
      setGatewayConfig(refreshed);
      setAdminWalletNotice({ ok: true, message: t.adminWalletSavedMsg });
    } catch (err) {
      setAdminWalletNotice({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Unable to save payment settings.',
      });
    } finally {
      savingWalletsRef.current = false;
      setSavingAdminWallets(false);
    }
  };

  const handleReviewTransfer = async (
    reqItem: PaymentTransferRequestDoc,
    decision: 'approved' | 'rejected'
  ) => {
    if (!firebaseUser || !isAdmin) return;
    setReviewingRequestId(reqItem.requestId);
    setAdminWalletNotice(null);
    try {
      const note = adminReviewNotes[reqItem.requestId] ?? '';
      const res = await reviewAdminPaymentRequest(
        firebaseUser,
        reqItem,
        decision,
        note
      );
      setAdminRequests((prev) =>
        prev.map((item) =>
          item.requestId === reqItem.requestId
            ? {
                ...item,
                status: res.status,
                adminNote: note,
                receiptId: res.receiptId,
              }
            : item
        )
      );
      if (reqItem.uid === firebaseUser.uid) {
        void loadUserTransfers();
      }
    } catch (err) {
      setAdminWalletNotice({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Unable to review transfer.',
      });
    } finally {
      setReviewingRequestId(null);
    }
  };

  const handleInlineSignIn = async (source: 'promo' | 'checkout') => {
    if (!onSignIn) return;
    try {
      await onSignIn();
    } catch (err) {
      const friendly = getFriendlyAuthError(
        err,
        getStrings(lang).coach.errors,
        'signin'
      );
      if (source === 'promo') {
        setPromoFeedback({
          ok: false,
          message: friendly,
          needsSignIn: true,
        });
      } else {
        setCheckoutError(friendly);
        setCheckoutNeedsSignIn(true);
      }
    }
  };

  const handleCreateGiftCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAdmin || creatingGiftRef.current) return;
    setAdminGiftError(null);
    const parsedMaxUses = parseLocalizedInt(newGiftMaxUses);
    if (!Number.isFinite(parsedMaxUses) || parsedMaxUses < 1 || parsedMaxUses > 10000) {
      setAdminGiftError(t.giftMaxUsesInvalidMsg);
      return;
    }
    creatingGiftRef.current = true;
    setCreatingGift(true);
    try {
      const created = await createAdminGiftCode(firebaseUser, {
        code: normalizeDigits(newGiftCode),
        scope: newGiftScope,
        maxUses: parsedMaxUses,
        note: newGiftNote,
      });
      setAdminGiftCodes((prev) => [created, ...prev]);
      setNewGiftCode('');
      setNewGiftNote('');
    } catch (err) {
      setAdminGiftError(
        err instanceof Error ? err.message : 'Unable to create gift code.'
      );
    } finally {
      creatingGiftRef.current = false;
      setCreatingGift(false);
    }
  };

  const handleToggleGiftActive = async (item: GiftAccessCodeDoc) => {
    const nextActive = !item.active;
    setAdminGiftCodes((prev) =>
      prev.map((c) => (c.code === item.code ? { ...c, active: nextActive } : c))
    );
    try {
      await toggleAdminGiftCodeActive(item.code, nextActive);
    } catch {
      void loadAdminGifts();
    }
  };

  const handleDeleteGift = async (code: string) => {
    setAdminGiftCodes((prev) => prev.filter((c) => c.code !== code));
    try {
      await deleteAdminGiftCode(code);
    } catch {
      void loadAdminGifts();
    }
  };

  const handleCopyGift = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedGiftCode(code);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedGiftCode(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleLoadMoreGifts = async () => {
    if (!adminGiftCursor || loadingAdminGifts) return;
    setLoadingAdminGifts(true);
    try {
      const next = await listAdminGiftCodes(adminGiftCursor);
      setAdminGiftCodes((prev) => [...prev, ...next.items]);
      setAdminGiftCursor(next.lastDoc);
      setAdminGiftHasMore(next.hasMore);
    } catch {
      // Ignore
    } finally {
      setLoadingAdminGifts(false);
    }
  };

  const handleExportCsv = () => {
    if (!isPro) return;
    const csv = buildFitnessCsvExport(workoutHistory, meals, weightUnit);
    const todayIso = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`strength-and-fitness-export-${todayIso}.csv`, csv);
  };

  const activeRecord = latestReceipt ?? subscription;

  const stepsMeta: { key: CheckoutStep; label: string }[] = [
    { key: 'plans', label: t.stepPlans },
    { key: 'checkout', label: t.stepCheckout },
    { key: 'receipt', label: t.stepReceipt },
  ];

  const methodCandidates: {
    id: PaymentMethodId;
    title: string;
    desc: string;
    icon: typeof Wallet;
  }[] = [
    {
      id: 'binance',
      title: t.methodBinanceTitle,
      desc: t.methodBinanceDesc,
      icon: Wallet,
    },
    {
      id: 'shamcash',
      title: t.methodShamCashTitle,
      desc: t.methodShamCashDesc,
      icon: Smartphone,
    },
    {
      id: 'instant',
      title: t.methodInstantTitle,
      desc: isCoachSelected ? t.methodInstantCoachDesc : t.methodInstantDesc,
      icon: Sparkles,
    },
  ];
  const methodOptions = methodCandidates.filter((opt) =>
    gatewayConfig.availableMethods.includes(opt.id)
  );

  const planDisplayName = (tier: PlanTier) => {
    if (tier === 'coach_monthly') return t.tierCoachMonthly;
    if (tier === 'pro_annual') return t.tierAnnual;
    if (tier === 'pro_monthly') return t.tierMonthly;
    return t.tierFree;
  };

  const methodLabel = (method: 'binance' | 'shamcash') =>
    method === 'binance' ? t.methodBinanceTitle : t.methodShamCashTitle;

  const statusBadge = (status: PaymentTransferRequestDoc['status']) => {
    if (status === 'approved') {
      return {
        label: t.transferStatusApproved,
        cls: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300',
      };
    }
    if (status === 'rejected') {
      return {
        label: t.transferStatusRejected,
        cls: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300',
      };
    }
    return {
      label: t.transferStatusPending,
      cls: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300',
    };
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-pop w-full sm:max-w-4xl bg-white border border-slate-200 dm-modal rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="px-4 sm:px-6 pt-3.5 pb-3.5 border-b border-slate-100 dm-divider flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
              <Crown className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.modalKicker}</span>
            </div>
            <h3
              id="pro-modal-title"
              className="mt-1 text-base sm:text-xl font-bold leading-snug text-slate-900 dark:text-slate-50"
            >
              {t.modalTitle}
            </h3>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.modalSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="pressable min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e293c] hover:text-slate-900 dark:hover:text-slate-100 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator Strip */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50/80 dark:bg-[#0d1420] border-b border-slate-100 dm-divider grid grid-cols-3 gap-2 shrink-0">
          {stepsMeta.map((item) => {
            const active = step === item.key;
            const passed =
              (item.key === 'plans' && step !== 'plans') ||
              (item.key === 'checkout' && step === 'receipt');
            return (
              <div
                key={item.key}
                className={`text-[11px] sm:text-xs font-semibold truncate text-center py-1 rounded-lg transition-colors ${
                  active
                    ? 'text-teal-700 dark:text-teal-300 bg-white dark:bg-[#162132] shadow-xs border border-teal-200/70 dark:border-teal-800/70'
                    : passed
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {item.label}
              </div>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] scroll-pb-28 overflow-y-auto overscroll-contain">
          <div key={step} className="animate-view-enter space-y-5">
            {step === 'plans' && (
              <>
                {/* Active Subscription Summary (when already Pro or Coach Pro) */}
                {isPro && subscription && (
                  <section className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/60 dark:bg-[#10252b] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-teal-800 dark:text-teal-300">
                        <Receipt className="w-4 h-4 shrink-0" />
                        <span>{t.activeSummaryTitle}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#162132] border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-200 inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.exportCsvBtn}</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">
                          {t.receiptLabel}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {subscription.receiptId}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">
                          {t.amountPaidLabel}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatUsd(subscription.amountPaidUsd)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-500 dark:text-slate-400">
                          {t.methodLabel}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate block">
                          {subscription.paymentMethodLabel}
                        </span>
                      </div>
                      {subscription.nextBillingAt && (
                        <div>
                          <span className="block text-slate-500 dark:text-slate-400">
                            {t.nextBillingLabel}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatShortDate(subscription.nextBillingAt, lang)}
                          </span>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* Transfers Load Error with Retry */}
                {transfersLoadError && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p className="font-medium text-rose-700 dark:text-rose-300">
                      {transfersLoadError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadUserTransfers()}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0"
                    >
                      {t.retryBtn}
                    </button>
                  </div>
                )}

                {/* User's Recent Payment Transfer Requests */}
                {myTransferRequests.length > 0 && (
                  <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dm-card-muted p-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {t.myTransfersTitle}
                    </h4>
                    <div className="space-y-2">
                      {myTransferRequests.slice(0, 4).map((reqItem) => {
                        const badge = statusBadge(reqItem.status);
                        return (
                          <div
                            key={reqItem.requestId}
                            className="rounded-xl border border-slate-200 bg-white dm-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {planDisplayName(reqItem.planTier)}
                                </span>
                                <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                                  {formatUsd(reqItem.amountUsd)}
                                </span>
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                                {methodLabel(reqItem.method)} • {reqItem.txReference}
                              </p>
                              {reqItem.adminNote && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                  {reqItem.adminNote}
                                </p>
                              )}
                            </div>
                            {reqItem.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCancelUserTransfer(
                                    reqItem.requestId,
                                    reqItem.txLockId
                                  )
                                }
                                className="min-h-[44px] px-3 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-semibold"
                              >
                                {t.cancelPendingTransferBtn}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Athlete Billing Cycle Toggle */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {t.billingCycleLabel}
                  </span>
                  <div className="inline-flex items-center gap-2 p-1.5 rounded-xl border border-slate-200/80 bg-slate-100 dm-track">
                    <button
                      type="button"
                      onClick={() => setAthleteCycle('pro_monthly')}
                      className={`pressable min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        athleteCycle === 'pro_monthly'
                          ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {t.monthlyTab}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAthleteCycle('pro_annual')}
                      className={`pressable min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        athleteCycle === 'pro_annual'
                          ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {t.annualTab}
                    </button>
                  </div>
                </div>

                {/* 3-Column Plan Comparison: Free vs Athlete Pro vs Coach Pro */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                  {/* 1. Free Plan */}
                  <div
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      !isPro
                        ? 'border-slate-900 dark:border-[#4b6186] bg-slate-50/70 dm-block'
                        : 'border-slate-200 bg-white dm-card'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-slate-50">
                          {t.freeTitle}
                        </h4>
                        <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
                          $0
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {t.freeSubtitle}
                      </p>
                      <ul className="mt-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {t.freeFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsCancelling(true);
                        void Promise.resolve(onDowngradeToFree())
                          .finally(() => {
                            setIsCancelling(false);
                            onClose();
                          });
                      }}
                      disabled={!isPro || isCancelling}
                      className={`pressable min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        !isPro
                          ? 'bg-slate-200 dark:bg-[#1e293c] text-slate-700 dark:text-slate-300 cursor-default'
                          : 'border border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-200 hover:bg-slate-100 disabled:opacity-60'
                      }`}
                    >
                      {!isPro ? t.currentPlan : t.switchToFree}
                    </button>
                  </div>

                  {/* 2. Athlete Pro Plan */}
                  <div
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      planTier === 'pro_monthly' || planTier === 'pro_annual'
                        ? 'border-teal-600 dark:border-teal-400/80 bg-teal-50/40 dark:bg-[#11272e]'
                        : 'border-teal-300 dark:border-teal-600/60 bg-white dm-block'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-slate-50">
                          {t.proTitle}
                        </h4>
                        <span className="font-mono text-lg font-bold tabular-nums text-teal-700 dark:text-teal-300">
                          {athleteCycle === 'pro_annual' ? '$24.99/yr' : '$2.99/mo'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-teal-700 dark:text-teal-400">
                        {athleteCycle === 'pro_annual'
                          ? t.annualSavingsHint
                          : t.proSubtitle}
                      </p>
                      <ul className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                        {t.proFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => startCheckoutForPlan(athleteCycle)}
                      disabled={planTier === athleteCycle}
                      className={`pressable min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        planTier === athleteCycle
                          ? 'bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 cursor-default'
                          : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                      }`}
                    >
                      {planTier === athleteCycle
                        ? t.currentPlan
                        : isPro
                        ? t.switchBillingCycleBtn
                        : t.continueToCheckoutBtn}
                    </button>
                  </div>

                  {/* 3. Coach Pro Plan ($4.49/mo) */}
                  <div
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      planTier === 'coach_monthly'
                        ? 'border-amber-500 dark:border-amber-400/80 bg-amber-50/50 dark:bg-[#231d12]'
                        : 'border-amber-300 dark:border-amber-600/60 bg-amber-50/20 dark:bg-[#191b24]'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-base font-bold text-slate-900 dark:text-slate-50 inline-flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{t.coachProTitle}</span>
                        </h4>
                        <span className="font-mono text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                          $4.49/mo
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                        {t.coachProSubtitle}
                      </p>
                      <ul className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                        {t.coachProFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => startCheckoutForPlan('coach_monthly')}
                      disabled={planTier === 'coach_monthly'}
                      className={`pressable min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        planTier === 'coach_monthly'
                          ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 cursor-default'
                          : 'bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 shadow-sm'
                      }`}
                    >
                      {planTier === 'coach_monthly'
                        ? t.currentPlan
                        : t.continueCoachCheckoutBtn}
                    </button>
                  </div>
                </div>

                {/* Developer Admin Binance Wallet & Sham Cash Settings + Transfers Review */}
                {isAdmin && (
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
                )}

                {/* Developer Admin Free Access Code Manager */}
                {isAdmin && (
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
                )}

                {onOpenSupport && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSupport('billing');
                      }}
                      className="min-h-[44px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1.5"
                    >
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.billingHelpLink}</span>
                    </button>
                  </div>
                )}
              </>
            )}

            {step === 'checkout' && (
              <form onSubmit={handleConfirmPayment} noValidate className="space-y-5">
                {checkoutDraftRestored && (
                  <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                    {t.draftRestoredHint}
                  </p>
                )}
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutError(null);
                      setStep('plans');
                    }}
                    className="pressable min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" />
                    <span>{t.backToPlansBtn}</span>
                  </button>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <Lock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>SSL / TLS</span>
                  </div>
                </div>

                {isCoachSelected && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-[#231d12] px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200">
                    {t.coachRequiredNote}
                  </div>
                )}

                {/* Order Summary Box */}
                <section className="rounded-2xl border border-slate-200 bg-slate-50/70 dm-card-muted p-4 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t.orderSummaryTitle}
                  </h4>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-600 dark:text-slate-300">
                      {t.planLineLabel}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {effectiveTrialMode
                        ? isCoachSelected
                          ? t.tierCoachMonthly
                          : t.tierMonthly
                        : planDisplayName(selectedCycle)}
                    </span>
                  </div>
                  {effectiveTrialMode ? (
                    <div className="flex items-center justify-between text-xs sm:text-sm text-teal-700 dark:text-teal-300">
                      <span>{t.trialPlanLineLabel}</span>
                      <span className="font-semibold">{t.trialDurationValue}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="text-slate-600 dark:text-slate-300">
                          {t.regularPriceLabel}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatUsd(orderSummary.baseUsd)}
                        </span>
                      </div>
                      {orderSummary.discountCents > 0 && (
                        <div className="flex items-center justify-between text-xs sm:text-sm text-emerald-700 dark:text-emerald-400">
                          <span>
                            {t.discountLineLabel} ({orderSummary.promoCode})
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            -{formatUsd(orderSummary.discountUsd)}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="pt-2.5 border-t border-slate-200 dm-divider flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                      {t.totalDueLabel}
                    </span>
                    <span className="text-lg font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300">
                      {effectiveTrialMode
                        ? formatUsd(0)
                        : formatUsd(orderSummary.totalUsd)}
                    </span>
                  </div>
                </section>

                {/* Free Access Code / Promo Code & Billing Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pro-promo-input"
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                    >
                      <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span>{t.promoLabel}</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="pro-promo-input"
                        type="text"
                        dir={promoInput ? 'ltr' : lang === 'ar' ? 'rtl' : 'ltr'}
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        placeholder={t.promoPlaceholder}
                        maxLength={24}
                        className="min-w-0 flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs font-mono uppercase placeholder:font-sans placeholder:normal-case text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                      <button
                        type="button"
                        onClick={() => void handleApplyPromo()}
                        disabled={checkingPromo}
                        className="pressable min-h-[44px] px-3.5 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        {t.promoApplyBtn}
                      </button>
                    </div>
                    {promoFeedback && (
                      <div className="space-y-1.5">
                        <p
                          className={`text-xs font-medium ${
                            promoFeedback.ok
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {promoFeedback.message}
                        </p>
                        {promoFeedback.needsSignIn && onSignIn && (
                          <button
                            type="button"
                            onClick={() => void handleInlineSignIn('promo')}
                            className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <LogIn className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.giftCodeSignInBtn}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pro-email-input"
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                    >
                      {t.emailLabel}
                    </label>
                    <input
                      id="pro-email-input"
                      type="email"
                      value={billingEmail}
                      aria-invalid={Boolean(checkoutFieldErrors.billingEmail)}
                      aria-describedby={
                        checkoutFieldErrors.billingEmail ? 'pro-email-err' : undefined
                      }
                      onChange={(e) => {
                        setBillingEmail(e.target.value);
                        if (checkoutFieldErrors.billingEmail) {
                          setCheckoutFieldErrors((prev) => ({
                            ...prev,
                            billingEmail: undefined,
                          }));
                        }
                      }}
                      placeholder={t.emailPlaceholder}
                      dir="ltr"
                      className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                        checkoutFieldErrors.billingEmail
                          ? 'border-rose-400 dark:border-rose-500'
                          : 'border-slate-200'
                      }`}
                    />
                    {checkoutFieldErrors.billingEmail && (
                      <p
                        id="pro-email-err"
                        role="alert"
                        className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                      >
                        {checkoutFieldErrors.billingEmail}
                      </p>
                    )}
                  </div>
                </div>

                {/* Payment Method Selector (hidden when 100% free access code is active) */}
                {!isFreeCodeApplied && (
                  <div className="space-y-2.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      {t.paymentMethodTitle}
                    </span>
                    <div className="grid grid-cols-1 gap-2.5">
                      {methodOptions.map((method) => {
                        const Icon = method.icon;
                        const selected = paymentMethod === method.id;
                        return (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => {
                              setPaymentMethod(method.id);
                              setCheckoutError(null);
                            }}
                            className={`pressable min-h-[56px] w-full text-start rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                              selected
                                ? 'border-teal-600 dark:border-teal-400 bg-teal-50/50 dark:bg-[#10252b]'
                                : 'border-slate-200 bg-white dm-card hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'bg-teal-600 text-white'
                                    : 'bg-slate-100 dark:bg-[#1a2435] text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {method.title}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                  {method.desc}
                                </p>
                              </div>
                            </div>
                            <span
                              aria-hidden="true"
                              className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                                selected
                                  ? 'border-teal-600 dark:border-teal-400'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {selected && (
                                <span className="w-2 h-2 rounded-full bg-teal-600 dark:bg-teal-400" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Binance Wallet / Sham Cash Receiving Info + Transfer Form */}
                {isManualTransferMode && (
                  <section className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-[#0f2228] p-4 space-y-4">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      {paymentMethod === 'binance' ? (
                        <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      )}
                      <span>
                        {paymentMethod === 'binance'
                          ? t.binanceDetailsTitle
                          : t.shamCashDetailsTitle}
                      </span>
                    </h4>

                    {loadingGatewayConfig ? (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-white/70 dark:bg-[#13212a] px-3.5 py-3 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                        <RefreshCw className="w-4 h-4 animate-spin text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>{t.walletLoadingMsg}</span>
                      </div>
                    ) : gatewayLoadError ? (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <p className="font-medium text-rose-700 dark:text-rose-300">
                          {gatewayLoadError}
                        </p>
                        <button
                          type="button"
                          onClick={() => void refreshGatewayConfig(true)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 shrink-0"
                        >
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.retryBtn}</span>
                        </button>
                      </div>
                    ) : paymentMethod === 'binance' ? (
                      gatewayConfig.binance.configured ? (
                        <div className="space-y-2.5 text-xs">
                          {gatewayConfig.binance.payId && (
                            <div className="rounded-xl border border-slate-200 bg-white dm-card p-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                  {t.binancePayIdField}
                                </span>
                                <span
                                  dir="ltr"
                                  className="font-mono font-bold text-slate-900 dark:text-slate-100 select-all"
                                >
                                  {gatewayConfig.binance.payId}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(
                                    'binance_pay_id',
                                    gatewayConfig.binance.payId
                                  )
                                }
                                className="min-h-[44px] px-3 rounded-lg border border-slate-200 dm-btn-secondary text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>
                                  {copiedWalletField === 'binance_pay_id'
                                    ? t.adminGiftCopiedBtn
                                    : t.adminGiftCopyBtn}
                                </span>
                              </button>
                            </div>
                          )}

                          {gatewayConfig.binance.walletAddress && (
                            <div className="rounded-xl border border-slate-200 bg-white dm-card p-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                  {t.binanceWalletField} ({gatewayConfig.binance.network})
                                </span>
                                <span
                                  dir="ltr"
                                  className="font-mono font-bold text-slate-900 dark:text-slate-100 break-all select-all"
                                >
                                  {gatewayConfig.binance.walletAddress}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(
                                    'binance_wallet',
                                    gatewayConfig.binance.walletAddress
                                  )
                                }
                                className="min-h-[44px] px-3 rounded-lg border border-slate-200 dm-btn-secondary text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>
                                  {copiedWalletField === 'binance_wallet'
                                    ? t.adminGiftCopiedBtn
                                    : t.adminGiftCopyBtn}
                                </span>
                              </button>
                            </div>
                          )}

                          {gatewayConfig.binance.note && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {gatewayConfig.binance.note}
                            </p>
                          )}
                        </div>
                      ) : !firebaseUser ? (
                        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 space-y-2.5">
                          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                            {t.checkoutSignInPrompt}
                          </p>
                          {onSignIn && (
                            <button
                              type="button"
                              onClick={() => void handleInlineSignIn('checkout')}
                              className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <LogIn className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.giftCodeSignInBtn}</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 space-y-2.5">
                          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                            {t.walletNotConfiguredWarning}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void refreshGatewayConfig(true)}
                              className="pressable min-h-[44px] px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.refreshWalletBtn}</span>
                            </button>
                            {gatewayConfig.shamcash.configured && (
                              <button
                                type="button"
                                onClick={() => setPaymentMethod('shamcash')}
                                className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                              >
                                {t.switchToMethodBtn(t.methodShamCashTitle)}
                              </button>
                            )}
                            {gatewayConfig.availableMethods.includes('instant') && (
                              <button
                                type="button"
                                onClick={() => setPaymentMethod('instant')}
                                className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                              >
                                {t.switchToMethodBtn(t.methodInstantTitle)}
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={openAdminWalletSettings}
                                className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Settings2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{t.adminWalletPanelTitle}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    ) : gatewayConfig.shamcash.configured ? (
                      <div className="space-y-2.5 text-xs">
                        <div className="rounded-xl border border-slate-200 bg-white dm-card p-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              {t.shamCashAccountField}
                            </span>
                            <span
                              dir="ltr"
                              className="font-mono font-bold text-slate-900 dark:text-slate-100 select-all"
                            >
                              {gatewayConfig.shamcash.accountNumber}
                            </span>
                            {gatewayConfig.shamcash.accountName && (
                              <span className="block text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                {t.shamCashNameField}:{' '}
                                {gatewayConfig.shamcash.accountName}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(
                                'shamcash_acc',
                                gatewayConfig.shamcash.accountNumber
                              )
                            }
                            className="min-h-[44px] px-3 rounded-lg border border-slate-200 dm-btn-secondary text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>
                              {copiedWalletField === 'shamcash_acc'
                                ? t.adminGiftCopiedBtn
                                : t.adminGiftCopyBtn}
                            </span>
                          </button>
                        </div>
                        {gatewayConfig.shamcash.note && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {gatewayConfig.shamcash.note}
                          </p>
                        )}
                      </div>
                    ) : !firebaseUser ? (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 space-y-2.5">
                        <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                          {t.checkoutSignInPrompt}
                        </p>
                        {onSignIn && (
                          <button
                            type="button"
                            onClick={() => void handleInlineSignIn('checkout')}
                            className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <LogIn className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.giftCodeSignInBtn}</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 space-y-2.5">
                        <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                          {t.walletNotConfiguredWarning}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void refreshGatewayConfig(true)}
                            className="pressable min-h-[44px] px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.refreshWalletBtn}</span>
                          </button>
                          {gatewayConfig.binance.configured && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod('binance')}
                              className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                            >
                              {t.switchToMethodBtn(t.methodBinanceTitle)}
                            </button>
                          )}
                          {gatewayConfig.availableMethods.includes('instant') && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod('instant')}
                              className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                            >
                              {t.switchToMethodBtn(t.methodInstantTitle)}
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={openAdminWalletSettings}
                              className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Settings2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.adminWalletPanelTitle}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {isSelectedWalletConfigured && !loadingGatewayConfig && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="transfer-tx-ref"
                            className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                          >
                            {t.txReferenceLabel}
                          </label>
                          <input
                            id="transfer-tx-ref"
                            type="text"
                            dir={
                              txReference
                                ? 'ltr'
                                : lang === 'ar'
                                ? 'rtl'
                                : 'ltr'
                            }
                            maxLength={80}
                            value={txReference}
                            aria-invalid={Boolean(checkoutFieldErrors.txReference)}
                            aria-describedby={
                              checkoutFieldErrors.txReference ? 'transfer-tx-ref-err' : undefined
                            }
                            onChange={(e) => {
                              setTxReference(e.target.value);
                              if (checkoutFieldErrors.txReference) {
                                setCheckoutFieldErrors((prev) => ({
                                  ...prev,
                                  txReference: undefined,
                                }));
                              }
                            }}
                            placeholder={t.txReferencePlaceholder}
                            className={`w-full min-h-[44px] px-3 rounded-xl border bg-white dm-input text-xs font-mono placeholder:font-sans text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                              checkoutFieldErrors.txReference
                                ? 'border-rose-400 dark:border-rose-500'
                                : 'border-slate-200'
                            }`}
                          />
                          {checkoutFieldErrors.txReference && (
                            <p
                              id="transfer-tx-ref-err"
                              role="alert"
                              className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                            >
                              {checkoutFieldErrors.txReference}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="transfer-sender-contact"
                            className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                          >
                            {t.senderContactLabel}
                          </label>
                          <input
                            id="transfer-sender-contact"
                            type="text"
                            dir="auto"
                            maxLength={100}
                            value={senderContact}
                            aria-invalid={Boolean(checkoutFieldErrors.senderContact)}
                            aria-describedby={
                              checkoutFieldErrors.senderContact
                                ? 'transfer-sender-contact-err'
                                : undefined
                            }
                            onChange={(e) => {
                              setSenderContact(e.target.value);
                              if (checkoutFieldErrors.senderContact) {
                                setCheckoutFieldErrors((prev) => ({
                                  ...prev,
                                  senderContact: undefined,
                                }));
                              }
                            }}
                            placeholder={t.senderContactPlaceholder}
                            className={`w-full min-h-[44px] px-3 rounded-xl border bg-white dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                              checkoutFieldErrors.senderContact
                                ? 'border-rose-400 dark:border-rose-500'
                                : 'border-slate-200'
                            }`}
                          />
                          {checkoutFieldErrors.senderContact && (
                            <p
                              id="transfer-sender-contact-err"
                              role="alert"
                              className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                            >
                              {checkoutFieldErrors.senderContact}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2 space-y-1.5">
                          <label
                            htmlFor="transfer-note-input"
                            className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                          >
                            {t.transferNoteLabel}
                          </label>
                          <input
                            id="transfer-note-input"
                            type="text"
                            dir="auto"
                            maxLength={240}
                            value={transferNote}
                            onChange={(e) => setTransferNote(e.target.value)}
                            placeholder={t.transferNotePlaceholder}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {checkoutError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 space-y-2"
                  >
                    <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                      {checkoutError}
                    </p>
                    {checkoutNeedsSignIn && onSignIn && (
                      <button
                        type="button"
                        onClick={() => void handleInlineSignIn('checkout')}
                        className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <LogIn className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.giftCodeSignInBtn}</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (isManualTransferMode &&
                      (loadingGatewayConfig || !isSelectedWalletConfigured))
                  }
                  className="pressable min-h-[48px] w-full px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {isFreeCodeApplied ? (
                    <Gift className="w-4 h-4 shrink-0" />
                  ) : (
                    <Lock className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isSubmitting
                      ? t.processingPayBtn
                      : isFreeCodeApplied
                      ? t.giftCodeCheckoutBtn
                      : effectiveTrialMode
                      ? t.activateTrialBtn
                      : loadingGatewayConfig
                      ? t.walletLoadingMsg
                      : !isSelectedWalletConfigured
                      ? t.walletUnavailableSubmitBtn
                      : t.submitTransferBtn(formatUsd(orderSummary.totalUsd))}
                  </span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.securityNote}
                  </p>
                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSupport('billing');
                      }}
                      className="min-h-[44px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
                    >
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.billingHelpLink}</span>
                    </button>
                  )}
                </div>
              </form>
            )}

            {step === 'receipt' && (
              <div className="space-y-5 text-center py-2">
                {submittedTransfer ? (
                  <>
                    <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                      <Clock className="w-8 h-8" />
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                        {t.transferSubmittedTitle}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                        {t.transferSubmittedSubtitle}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 dm-card-muted p-4 text-start space-y-2.5 max-w-md mx-auto text-xs sm:text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          {t.planLineLabel}
                        </span>
                        <span className="font-semibold text-teal-700 dark:text-teal-300">
                          {planDisplayName(submittedTransfer.planTier)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          {t.amountPaidLabel}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatUsd(submittedTransfer.amountUsd)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          {t.methodLabel}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {methodLabel(submittedTransfer.method)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          TxID
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {submittedTransfer.txReference}
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                        {t.receiptTitle}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                        {t.receiptSubtitle}
                      </p>
                    </div>

                    {activeRecord && (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 dm-card-muted p-4 text-start space-y-2.5 max-w-md mx-auto text-xs sm:text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.receiptLabel}
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {activeRecord.receiptId}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.planLineLabel}
                          </span>
                          <span className="font-semibold text-teal-700 dark:text-teal-300">
                            {planDisplayName(activeRecord.tier)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.amountPaidLabel}
                          </span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatUsd(activeRecord.amountPaidUsd)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.methodLabel}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeRecord.paymentMethodLabel}
                          </span>
                        </div>
                        {activeRecord.nextBillingAt && (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dm-divider">
                            <span className="text-slate-500 dark:text-slate-400">
                              {t.nextBillingLabel}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatShortDate(activeRecord.nextBillingAt, lang)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  {!submittedTransfer && isPro && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="pressable min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-100 hover:bg-slate-50 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>{t.receiptExportBtn}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold"
                  >
                    {t.receiptDoneBtn}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
