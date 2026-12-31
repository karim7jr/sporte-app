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

import { AdminTransfersAndFreeCodesPanel } from './membership/AdminTransfersAndFreeCodesPanel';
import { MembershipPlanComparison } from './membership/MembershipPlanComparison';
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

                <MembershipPlanComparison
                  lang={lang}
                  planTier={planTier}
                  isPro={isPro}
                  isCancelling={isCancelling}
                  athleteCycle={athleteCycle}
                  setAthleteCycle={setAthleteCycle}
                  setIsCancelling={setIsCancelling}
                  onDowngradeToFree={onDowngradeToFree}
                  onClose={onClose}
                  startCheckoutForPlan={startCheckoutForPlan}
                />

                {/* Developer Admin Binance Wallet & Sham Cash Settings + Transfers Review */}
                {isAdmin && (
                  <AdminTransfersAndFreeCodesPanel
                    lang={lang}
                    adminWalletPanelRef={adminWalletPanelRef}
                    showAdminWalletPanel={showAdminWalletPanel}
                    setShowAdminWalletPanel={setShowAdminWalletPanel}
                    adminBinancePayId={adminBinancePayId}
                    setAdminBinancePayId={setAdminBinancePayId}
                    adminBinanceAddress={adminBinanceAddress}
                    setAdminBinanceAddress={setAdminBinanceAddress}
                    adminBinanceNetwork={adminBinanceNetwork}
                    setAdminBinanceNetwork={setAdminBinanceNetwork}
                    adminBinanceNote={adminBinanceNote}
                    setAdminBinanceNote={setAdminBinanceNote}
                    adminShamCashAccount={adminShamCashAccount}
                    setAdminShamCashAccount={setAdminShamCashAccount}
                    adminShamCashName={adminShamCashName}
                    setAdminShamCashName={setAdminShamCashName}
                    adminShamCashNote={adminShamCashNote}
                    setAdminShamCashNote={setAdminShamCashNote}
                    savingAdminWallets={savingAdminWallets}
                    adminWalletNotice={adminWalletNotice}
                    handleSaveAdminWallets={handleSaveAdminWallets}
                    adminRequests={adminRequests}
                    loadingAdminRequests={loadingAdminRequests}
                    loadAdminWalletData={loadAdminWalletData}
                    reviewingRequestId={reviewingRequestId}
                    adminReviewNotes={adminReviewNotes}
                    setAdminReviewNotes={setAdminReviewNotes}
                    handleReviewTransfer={handleReviewTransfer}
                    showAdminGiftPanel={showAdminGiftPanel}
                    setShowAdminGiftPanel={setShowAdminGiftPanel}
                    newGiftCode={newGiftCode}
                    setNewGiftCode={setNewGiftCode}
                    newGiftScope={newGiftScope}
                    setNewGiftScope={setNewGiftScope}
                    newGiftMaxUses={newGiftMaxUses}
                    setNewGiftMaxUses={setNewGiftMaxUses}
                    newGiftNote={newGiftNote}
                    setNewGiftNote={setNewGiftNote}
                    creatingGift={creatingGift}
                    adminGiftError={adminGiftError}
                    setAdminGiftError={setAdminGiftError}
                    adminGiftCodes={adminGiftCodes}
                    loadingAdminGifts={loadingAdminGifts}
                    adminGiftHasMore={adminGiftHasMore}
                    copiedGiftCode={copiedGiftCode}
                    handleCreateGiftCode={handleCreateGiftCode}
                    handleCopyGift={handleCopyGift}
                    handleToggleGiftActive={handleToggleGiftActive}
                    handleDeleteGift={handleDeleteGift}
                    handleLoadMoreGifts={handleLoadMoreGifts}
                    methodLabel={methodLabel}
                    planDisplayName={planDisplayName}
                    statusBadge={statusBadge}
                  />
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
