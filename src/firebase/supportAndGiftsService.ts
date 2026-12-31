import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { APP_VERSION } from '../domain/appVersion';
import type { SupportTicketCategory } from '../domain/monetization';
import { PLAN_CATALOG, type PaidPlanTier } from '../domain/planCatalog';
import { FIRESTORE_PAGE_LIMIT, type PaginatedResult } from './coachService';
import { getCached, invalidateCache, setCached } from '../storage/smartCache';
import { normalizeDigits } from '../utils/digits';
import { db, handleFirestoreError, OperationType } from './firebase';

export const DEVELOPER_ADMIN_EMAIL = 'abdulkarimkhatib042@gmail.com';
const APP_RELEASE_CACHE_KEY = 'app_release_config';
const APP_PAYMENTS_CACHE_KEY = 'app_payments_config';
const APP_RELEASE_TTL_MS = 5 * 60 * 1000;

export interface AppPaymentsConfigDoc {
  configId: 'payments';
  binancePayId: string;
  binanceWalletAddress: string;
  binanceNetwork: string;
  binanceNote: string;
  shamCashAccount: string;
  shamCashName: string;
  shamCashNote: string;
  updatedByUid: string;
  updatedAtMs: number;
}

export type TransferPaymentMethod = 'binance' | 'shamcash';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentTransferRequestDoc {
  requestId: string;
  uid: string;
  userDisplayName: string;
  userEmail: string;
  planTier: PaidPlanTier;
  method: TransferPaymentMethod;
  amountUsd: number;
  promoCode: string;
  txReference: string;
  txLockId?: string;
  senderContact: string;
  note: string;
  status: PaymentRequestStatus;
  adminNote: string;
  receiptId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function normalizeTxReferenceKey(raw: string): string {
  return normalizeDigits(raw)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function buildPaymentTxLockId(
  method: TransferPaymentMethod,
  rawTxReference: string
): { txReferenceKey: string; txLockId: string } {
  const txReferenceKey = normalizeTxReferenceKey(rawTxReference);
  return {
    txReferenceKey,
    txLockId: `${method}_${txReferenceKey}`,
  };
}

export interface AppReleaseConfigDoc {
  configId: 'release';
  apkUrl: string;
  apkVersion: string;
  updatedByUid: string;
  updatedAtMs: number;
}

export type GiftCodeScope = 'all' | 'athlete' | 'coach';

export interface GiftAccessCodeDoc {
  code: string;
  scope: GiftCodeScope;
  maxUses: number;
  usedCount: number;
  active: boolean;
  note: string;
  createdByUid: string;
  createdAtMs: number;
}

export interface SupportTicketDoc {
  ticketId: string;
  uid: string;
  senderName: string;
  contactEmail: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  appVersion: string;
  status: 'open' | 'resolved';
  adminReply: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function isDeveloperAdmin(user: User | null | undefined): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.trim().toLowerCase() === DEVELOPER_ADMIN_EMAIL;
}

export function normalizeGiftCodeInput(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function isGiftCodeMatchingPlan(
  scope: GiftCodeScope,
  planTier: PaidPlanTier
): boolean {
  if (scope === 'all') return true;
  if (scope === 'coach') return planTier === 'coach_monthly';
  return planTier === 'pro_monthly' || planTier === 'pro_annual';
}

function clampStr(value: string, maxLen: number, fallback = ''): string {
  const clean = value.trim();
  if (!clean) return fallback;
  return clean.slice(0, maxLen);
}

function toMillis(ts: unknown, fallback = Date.now()): number {
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function mapGiftCodeDoc(
  snap: QueryDocumentSnapshot<DocumentData> | { data: () => DocumentData }
): GiftAccessCodeDoc {
  const d = snap.data();
  return {
    code: String(d.code ?? ''),
    scope:
      d.scope === 'athlete' || d.scope === 'coach' ? d.scope : 'all',
    maxUses: Number(d.maxUses ?? 1),
    usedCount: Number(d.usedCount ?? 0),
    active: Boolean(d.active),
    note: String(d.note ?? ''),
    createdByUid: String(d.createdByUid ?? ''),
    createdAtMs: toMillis(d.createdAt),
  };
}

function mapSupportTicketDoc(
  snap: QueryDocumentSnapshot<DocumentData>
): SupportTicketDoc {
  const d = snap.data();
  const cat = d.category;
  const category: SupportTicketCategory =
    cat === 'bug' || cat === 'billing' || cat === 'code' ? cat : 'other';
  return {
    ticketId: String(d.ticketId ?? snap.id),
    uid: String(d.uid ?? ''),
    senderName: String(d.senderName ?? ''),
    contactEmail: String(d.contactEmail ?? ''),
    category,
    subject: String(d.subject ?? ''),
    message: String(d.message ?? ''),
    appVersion: String(d.appVersion ?? APP_VERSION),
    status: d.status === 'resolved' ? 'resolved' : 'open',
    adminReply: String(d.adminReply ?? ''),
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}


export async function listAdminGiftCodes(
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<GiftAccessCodeDoc>> {
  const path = 'gift_codes';
  try {
    const q = cursor
      ? query(
          collection(db, 'gift_codes'),
          orderBy('createdAt', 'desc'),
          startAfter(cursor),
          limit(FIRESTORE_PAGE_LIMIT)
        )
      : query(
          collection(db, 'gift_codes'),
          orderBy('createdAt', 'desc'),
          limit(FIRESTORE_PAGE_LIMIT)
        );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map(mapGiftCodeDoc),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAdminGiftCode(
  user: User,
  input: {
    code: string;
    scope: GiftCodeScope;
    maxUses: number;
    note: string;
  }
): Promise<GiftAccessCodeDoc> {
  const code = normalizeGiftCodeInput(input.code);
  if (!/^[A-Z0-9_-]{10,24}$/.test(code)) {
    throw new Error('Code must be 10-24 English letters, numbers, - or _.');
  }
  const maxUses = Math.min(10000, Math.max(1, Math.round(input.maxUses || 1)));
  const note = clampStr(input.note, 120, '');
  const path = `gift_codes/${code}`;
  const docRef = doc(db, 'gift_codes', code);

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      throw new Error('This access code already exists.');
    }
    await setDoc(docRef, {
      code,
      scope: input.scope,
      maxUses,
      usedCount: 0,
      active: true,
      note,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      code,
      scope: input.scope,
      maxUses,
      usedCount: 0,
      active: true,
      note,
      createdByUid: user.uid,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleAdminGiftCodeActive(
  rawCode: string,
  active: boolean
): Promise<void> {
  const code = normalizeGiftCodeInput(rawCode);
  if (!/^[A-Z0-9_-]{10,24}$/.test(code)) {
    throw new Error('Invalid access code identifier.');
  }
  const path = `gift_codes/${code}`;
  try {
    await updateDoc(doc(db, 'gift_codes', code), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminGiftCode(rawCode: string): Promise<void> {
  const code = normalizeGiftCodeInput(rawCode);
  if (!/^[A-Z0-9_-]{10,24}$/.test(code)) {
    throw new Error('Invalid access code identifier.');
  }
  const path = `gift_codes/${code}`;
  try {
    await deleteDoc(doc(db, 'gift_codes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createFirestoreSupportTicket(
  user: User,
  input: {
    senderName: string;
    contactEmail: string;
    category: SupportTicketCategory;
    subject: string;
    message: string;
    appVersion?: string;
  }
): Promise<SupportTicketDoc> {
  const ticketId = `SUP_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const senderName = clampStr(input.senderName, 80, user.displayName || 'User');
  const contactEmail = clampStr(
    input.contactEmail || user.email || '',
    254,
    'unknown@example.com'
  );
  const subject = clampStr(input.subject, 120, 'Support Request');
  const message = clampStr(input.message, 1500, '');
  const appVersion = clampStr(input.appVersion || APP_VERSION, 24, APP_VERSION);

  if (subject.length < 2 || message.length < 5) {
    throw new Error('Subject and message are too short.');
  }

  const path = `support_tickets/${ticketId}`;
  try {
    await setDoc(doc(db, 'support_tickets', ticketId), {
      ticketId,
      uid: user.uid,
      senderName,
      contactEmail,
      category: input.category,
      subject,
      message,
      appVersion,
      status: 'open',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      ticketId,
      uid: user.uid,
      senderName,
      contactEmail,
      category: input.category,
      subject,
      message,
      appVersion,
      status: 'open',
      adminReply: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserSupportTickets(
  uid: string
): Promise<SupportTicketDoc[]> {
  const path = 'support_tickets';
  try {
    const q = query(
      collection(db, 'support_tickets'),
      where('uid', '==', uid),
      limit(FIRESTORE_PAGE_LIMIT)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(mapSupportTicketDoc)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAdminSupportTickets(
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<SupportTicketDoc>> {
  const path = 'support_tickets';
  try {
    const q = cursor
      ? query(
          collection(db, 'support_tickets'),
          orderBy('createdAt', 'desc'),
          startAfter(cursor),
          limit(FIRESTORE_PAGE_LIMIT)
        )
      : query(
          collection(db, 'support_tickets'),
          orderBy('createdAt', 'desc'),
          limit(FIRESTORE_PAGE_LIMIT)
        );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map(mapSupportTicketDoc),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function resolveAdminSupportTicket(
  ticketId: string,
  status: 'open' | 'resolved',
  adminReply: string
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(ticketId)) {
    throw new Error('Invalid support ticket identifier.');
  }
  const path = `support_tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status,
      adminReply: clampStr(adminReply, 600, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAppReleaseConfig(
  forceRefresh = false
): Promise<AppReleaseConfigDoc | null> {
  if (!forceRefresh) {
    const cached = getCached<AppReleaseConfigDoc>(APP_RELEASE_CACHE_KEY);
    if (cached) return cached;
  } else {
    invalidateCache(APP_RELEASE_CACHE_KEY);
  }
  try {
    const snap = await getDoc(doc(db, 'app_config', 'release'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const config: AppReleaseConfigDoc = {
      configId: 'release',
      apkUrl: String(d.apkUrl ?? '').trim(),
      apkVersion: String(d.apkVersion ?? APP_VERSION).trim(),
      updatedByUid: String(d.updatedByUid ?? ''),
      updatedAtMs: toMillis(d.updatedAt),
    };
    setCached(APP_RELEASE_CACHE_KEY, config, APP_RELEASE_TTL_MS);
    return config;
  } catch {
    return null;
  }
}

export async function saveAdminApkUrl(
  user: User,
  rawApkUrl: string,
  rawApkVersion?: string
): Promise<AppReleaseConfigDoc> {
  if (!isDeveloperAdmin(user)) {
    throw new Error('Only the verified developer admin can update the APK URL.');
  }
  const apkUrl = rawApkUrl.trim().slice(0, 500);
  if (apkUrl !== '' && !/^https:\/\/.{4,492}$/i.test(apkUrl)) {
    throw new Error('APK URL must start with https:// (for example a GitHub Releases link).');
  }
  const apkVersion = clampStr(rawApkVersion || APP_VERSION, 24, APP_VERSION);
  const path = 'app_config/release';

  try {
    await setDoc(doc(db, 'app_config', 'release'), {
      configId: 'release',
      apkUrl,
      apkVersion,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    const saved: AppReleaseConfigDoc = {
      configId: 'release',
      apkUrl,
      apkVersion,
      updatedByUid: user.uid,
      updatedAtMs: Date.now(),
    };
    invalidateCache(APP_RELEASE_CACHE_KEY);
    invalidateCache('apk_status');
    invalidateCache('apk_status_v2');
    invalidateCache('app_version_info');
    invalidateCache('app_version_info_v2');
    setCached(APP_RELEASE_CACHE_KEY, saved, APP_RELEASE_TTL_MS);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapPaymentRequestDoc(
  snap: QueryDocumentSnapshot<DocumentData>
): PaymentTransferRequestDoc {
  const d = snap.data();
  const rawTier = d.planTier;
  const planTier: PaidPlanTier =
    rawTier === 'pro_annual' || rawTier === 'coach_monthly'
      ? rawTier
      : 'pro_monthly';
  const rawStatus = d.status;
  const status: PaymentRequestStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  return {
    requestId: String(d.requestId ?? snap.id),
    uid: String(d.uid ?? ''),
    userDisplayName: String(d.userDisplayName ?? ''),
    userEmail: String(d.userEmail ?? ''),
    planTier,
    method: d.method === 'shamcash' ? 'shamcash' : 'binance',
    amountUsd: Number(d.amountUsd ?? 0),
    promoCode: String(d.promoCode ?? ''),
    txReference: String(d.txReference ?? ''),
    ...(typeof d.txLockId === 'string' && d.txLockId.trim()
      ? { txLockId: d.txLockId.trim() }
      : {}),
    senderContact: String(d.senderContact ?? ''),
    note: String(d.note ?? ''),
    status,
    adminNote: String(d.adminNote ?? ''),
    receiptId: String(d.receiptId ?? ''),
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export async function fetchAppPaymentsConfig(
  forceRefresh = false
): Promise<AppPaymentsConfigDoc | null> {
  if (!forceRefresh) {
    const cached = getCached<AppPaymentsConfigDoc>(APP_PAYMENTS_CACHE_KEY);
    if (cached) return cached;
  } else {
    invalidateCache(APP_PAYMENTS_CACHE_KEY);
  }
  try {
    const snap = await getDoc(doc(db, 'app_config', 'payments'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const cfg: AppPaymentsConfigDoc = {
      configId: 'payments',
      binancePayId: String(d.binancePayId ?? '').trim().slice(0, 80),
      binanceWalletAddress: String(d.binanceWalletAddress ?? '')
        .trim()
        .slice(0, 140),
      binanceNetwork:
        String(d.binanceNetwork ?? 'TRC20 (USDT)').trim().slice(0, 40) ||
        'TRC20 (USDT)',
      binanceNote: String(d.binanceNote ?? '').trim().slice(0, 200),
      shamCashAccount: String(d.shamCashAccount ?? '').trim().slice(0, 80),
      shamCashName: String(d.shamCashName ?? '').trim().slice(0, 80),
      shamCashNote: String(d.shamCashNote ?? '').trim().slice(0, 200),
      updatedByUid: String(d.updatedByUid ?? ''),
      updatedAtMs: toMillis(d.updatedAt),
    };
    setCached(APP_PAYMENTS_CACHE_KEY, cfg, APP_RELEASE_TTL_MS);
    return cfg;
  } catch {
    return null;
  }
}

export async function saveAdminPaymentsConfig(
  user: User,
  input: {
    binancePayId: string;
    binanceWalletAddress: string;
    binanceNetwork: string;
    binanceNote: string;
    shamCashAccount: string;
    shamCashName: string;
    shamCashNote: string;
  }
): Promise<AppPaymentsConfigDoc> {
  if (!isDeveloperAdmin(user)) {
    throw new Error('Only the verified developer admin can update payment settings.');
  }
  const binancePayId = input.binancePayId.trim().slice(0, 80);
  const binanceWalletAddress = input.binanceWalletAddress.trim().slice(0, 140);
  const binanceNetwork =
    input.binanceNetwork.trim().slice(0, 40) || 'TRC20 (USDT)';
  const binanceNote = input.binanceNote.trim().slice(0, 200);
  const shamCashAccount = input.shamCashAccount.trim().slice(0, 80);
  const shamCashName = input.shamCashName.trim().slice(0, 80);
  const shamCashNote = input.shamCashNote.trim().slice(0, 200);
  const path = 'app_config/payments';

  try {
    await setDoc(doc(db, 'app_config', 'payments'), {
      configId: 'payments',
      binancePayId,
      binanceWalletAddress,
      binanceNetwork,
      binanceNote,
      shamCashAccount,
      shamCashName,
      shamCashNote,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    const saved: AppPaymentsConfigDoc = {
      configId: 'payments',
      binancePayId,
      binanceWalletAddress,
      binanceNetwork,
      binanceNote,
      shamCashAccount,
      shamCashName,
      shamCashNote,
      updatedByUid: user.uid,
      updatedAtMs: Date.now(),
    };
    invalidateCache(APP_PAYMENTS_CACHE_KEY);
    invalidateCache('payment_gateway_config');
    setCached(APP_PAYMENTS_CACHE_KEY, saved, APP_RELEASE_TTL_MS);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitPaymentTransferRequest(
  user: User,
  input: {
    planTier: PaidPlanTier;
    method: TransferPaymentMethod;
    amountUsd: number;
    promoCode?: string;
    txReference: string;
    senderContact: string;
    note?: string;
    billingEmail?: string;
  }
): Promise<PaymentTransferRequestDoc> {
  const txReference = clampStr(normalizeDigits(input.txReference), 80, '');
  if (txReference.length < 4) {
    throw new Error('Transaction / transfer reference must be at least 4 characters.');
  }
  const { txReferenceKey, txLockId } = buildPaymentTxLockId(
    input.method,
    txReference
  );
  if (txReferenceKey.length < 4 || !/^[a-zA-Z0-9_]{6,128}$/.test(txLockId)) {
    throw new Error(
      'Transaction / transfer reference must contain at least 4 letters or digits.'
    );
  }
  const senderContact = clampStr(input.senderContact, 100, '');
  if (senderContact.length < 2) {
    throw new Error('Please enter your sender account / phone / Binance ID.');
  }
  const amountUsd = Number(input.amountUsd.toFixed(2));
  const promoCode = clampStr(input.promoCode || '', 24, '');
  const minAllowedAmount = (() => {
    const spec = PLAN_CATALOG[input.planTier];
    const base = spec.priceUsd;
    if (!promoCode) return base;
    // Maximum server promo discount is 20%, rounded down to nearest cent
    return Math.floor(spec.priceCents * 0.8) / 100;
  })();
  if (
    !Number.isFinite(amountUsd) ||
    amountUsd < minAllowedAmount ||
    amountUsd > 500
  ) {
    throw new Error(
      `Invalid payment transfer amount. Minimum for this plan is $${minAllowedAmount.toFixed(2)}.`
    );
  }
  const requestId = `PAY_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const userDisplayName = clampStr(user.displayName || 'Athlete', 80, 'Athlete');
  const userEmail = clampStr(
    input.billingEmail || user.email || '',
    254,
    'unknown@example.com'
  );
  const note = clampStr(input.note || '', 240, '');
  const path = `payment_requests/${requestId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'payment_requests', requestId), {
      requestId,
      uid: user.uid,
      userDisplayName,
      userEmail,
      planTier: input.planTier,
      method: input.method,
      amountUsd,
      promoCode,
      txReference,
      txLockId,
      senderContact,
      note,
      status: 'pending',
      adminNote: '',
      receiptId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'payment_tx_locks', txLockId), {
      lockId: txLockId,
      method: input.method,
      txReferenceKey,
      requestId,
      uid: user.uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    const now = Date.now();
    return {
      requestId,
      uid: user.uid,
      userDisplayName,
      userEmail,
      planTier: input.planTier,
      method: input.method,
      amountUsd,
      promoCode,
      txReference,
      txLockId,
      senderContact,
      note,
      status: 'pending',
      adminNote: '',
      receiptId: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (
      (code === 'permission-denied' || code === 'already-exists') &&
      user.emailVerified
    ) {
      const dupErr = new Error('DUPLICATE_TX_REFERENCE');
      (dupErr as { code?: string }).code = 'DUPLICATE_TX_REFERENCE';
      throw dupErr;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserPaymentRequests(
  uid: string
): Promise<PaymentTransferRequestDoc[]> {
  const path = 'payment_requests';
  try {
    const q = query(
      collection(db, 'payment_requests'),
      where('uid', '==', uid),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(mapPaymentRequestDoc)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function cancelUserPendingPaymentRequest(
  requestId: string,
  txLockId?: string
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(requestId)) {
    throw new Error('Invalid payment request identifier.');
  }
  const path = `payment_requests/${requestId}`;
  try {
    const reqRef = doc(db, 'payment_requests', requestId);
    let resolvedLockId =
      typeof txLockId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(txLockId)
        ? txLockId
        : '';
    if (!resolvedLockId) {
      const snap = await getDoc(reqRef);
      if (snap.exists()) {
        const storedLock = snap.data()?.txLockId;
        if (
          typeof storedLock === 'string' &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(storedLock)
        ) {
          resolvedLockId = storedLock;
        }
      }
    }

    if (resolvedLockId) {
      const batch = writeBatch(db);
      batch.delete(reqRef);
      batch.delete(doc(db, 'payment_tx_locks', resolvedLockId));
      await batch.commit();
      return;
    }

    await deleteDoc(reqRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAdminPaymentRequests(): Promise<PaymentTransferRequestDoc[]> {
  const path = 'payment_requests';
  try {
    const q = query(
      collection(db, 'payment_requests'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapPaymentRequestDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reviewAdminPaymentRequest(
  adminUser: User,
  request: PaymentTransferRequestDoc,
  decision: 'approved' | 'rejected',
  adminNote = ''
): Promise<{ status: 'approved' | 'rejected'; receiptId: string }> {
  if (!isDeveloperAdmin(adminUser)) {
    throw new Error('Only the verified developer admin can review payment requests.');
  }
  const cleanNote = clampStr(adminNote, 240, '');
  const now = Date.now();
  const prefix = request.method === 'binance' ? 'BN' : 'SC';
  const receiptId =
    decision === 'approved'
      ? `${prefix}-${request.requestId.slice(-8).toUpperCase()}`
      : '';

  const batch = writeBatch(db);
  const reqRef = doc(db, 'payment_requests', request.requestId);
  batch.update(reqRef, {
    status: decision,
    adminNote: cleanNote,
    receiptId,
    updatedAt: serverTimestamp(),
  });

  if (decision === 'approved') {
    const subRef = doc(db, 'users', request.uid, 'subscription', 'current');
    let preservedTrialUsedAt: number | null = null;
    try {
      const existingSubSnap = await getDoc(subRef);
      if (existingSubSnap.exists()) {
        const existingTrial = existingSubSnap.data()?.trialUsedAt;
        if (typeof existingTrial === 'number' && Number.isFinite(existingTrial)) {
          preservedTrialUsedAt = existingTrial;
        }
      }
    } catch {
      // Proceed without trialUsedAt if unavailable
    }

    const spec = PLAN_CATALOG[request.planTier];
    const minRequiredUsd = request.promoCode
      ? Math.floor(spec.priceCents * 0.8) / 100
      : spec.priceUsd;
    if (
      !Number.isFinite(request.amountUsd) ||
      request.amountUsd < minRequiredUsd ||
      request.amountUsd > 500
    ) {
      throw new Error(
        `Payment amount ($${Number(request.amountUsd || 0).toFixed(2)}) is below the minimum ($${minRequiredUsd.toFixed(2)}) for ${request.planTier}.`
      );
    }
    batch.set(subRef, {
      tier: request.planTier,
      status: 'active',
      billingCycle: spec.billingCycle,
      activatedAt: now,
      nextBillingAt: now + spec.intervalDays * 86_400_000,
      amountPaidUsd: request.amountUsd,
      currency: 'USD',
      paymentMethodLabel:
        request.method === 'binance' ? 'Binance Wallet' : 'Sham Cash',
      receiptId,
      ...(request.userEmail ? { billingEmail: request.userEmail } : {}),
      ...(request.promoCode ? { promoCode: request.promoCode } : {}),
      ...(preservedTrialUsedAt !== null ? { trialUsedAt: preservedTrialUsedAt } : {}),
      source: request.method,
      updatedAt: now,
    });
  } else if (decision === 'rejected') {
    let resolvedLockId =
      typeof request.txLockId === 'string' &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(request.txLockId)
        ? request.txLockId
        : '';
    if (!resolvedLockId && request.txReference) {
      const derived = buildPaymentTxLockId(request.method, request.txReference);
      if (
        derived.txReferenceKey.length >= 4 &&
        /^[a-zA-Z0-9_]{6,128}$/.test(derived.txLockId)
      ) {
        resolvedLockId = derived.txLockId;
      }
    }
    if (resolvedLockId) {
      const lockPath = `payment_tx_locks/${resolvedLockId}`;
      const lockRef = doc(db, 'payment_tx_locks', resolvedLockId);
      try {
        const lockSnap = await getDoc(lockRef);
        if (
          lockSnap.exists() &&
          lockSnap.data()?.requestId === request.requestId
        ) {
          batch.delete(lockRef);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, lockPath);
      }
    }
  }

  const path = `payment_requests/${request.requestId}`;
  try {
    await batch.commit();
    return { status: decision, receiptId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

