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
import { type PaidPlanTier, PLAN_CATALOG } from '../domain/planCatalog';
import type { SubscriptionRecord } from '../domain/types';
import { FIRESTORE_PAGE_LIMIT, type PaginatedResult } from './coachService';
import { getCached, invalidateCache, setCached } from '../storage/smartCache';
import { db, handleFirestoreError, OperationType } from './firebase';

export const DEVELOPER_ADMIN_EMAIL = 'abdulkarimkhatib042@gmail.com';
const APP_RELEASE_CACHE_KEY = 'app_release_config';
const APP_RELEASE_TTL_MS = 5 * 60 * 1000;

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

export async function lookupGiftAccessCode(
  rawCode: string
): Promise<GiftAccessCodeDoc | null> {
  const code = normalizeGiftCodeInput(rawCode);
  if (!/^[A-Z0-9_-]{4,24}$/.test(code)) return null;

  const path = `gift_codes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'gift_codes', code));
    if (!snap.exists()) return null;
    return mapGiftCodeDoc(snap);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function hasUserRedeemedGiftCode(
  uid: string,
  rawCode: string
): Promise<boolean> {
  const code = normalizeGiftCodeInput(rawCode);
  if (!/^[A-Z0-9_-]{4,24}$/.test(code) || !uid) return false;
  const redemptionId = `${code}_${uid}`;
  const path = `gift_redemptions/${redemptionId}`;
  try {
    const snap = await getDoc(doc(db, 'gift_redemptions', redemptionId));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export type GiftRedeemFailureReason =
  | 'INVALID_FORMAT'
  | 'NOT_FOUND'
  | 'INACTIVE'
  | 'EXHAUSTED'
  | 'WRONG_PLAN_SCOPE'
  | 'ALREADY_REDEEMED';

export class GiftCodeError extends Error {
  readonly reason: GiftRedeemFailureReason;
  constructor(reason: GiftRedeemFailureReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

export async function redeemGiftAccessCode(
  user: User,
  rawCode: string,
  planTier: PaidPlanTier
): Promise<SubscriptionRecord> {
  const code = normalizeGiftCodeInput(rawCode);
  if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
    throw new GiftCodeError('INVALID_FORMAT', 'Invalid access code format.');
  }

  const codeDoc = await lookupGiftAccessCode(code);
  if (!codeDoc) {
    throw new GiftCodeError('NOT_FOUND', 'Access code was not found.');
  }
  if (!codeDoc.active) {
    throw new GiftCodeError('INACTIVE', 'Access code is no longer active.');
  }
  if (codeDoc.usedCount >= codeDoc.maxUses) {
    throw new GiftCodeError('EXHAUSTED', 'Access code has reached its usage limit.');
  }
  if (!isGiftCodeMatchingPlan(codeDoc.scope, planTier)) {
    throw new GiftCodeError(
      'WRONG_PLAN_SCOPE',
      'This access code is scoped to a different plan tier.'
    );
  }

  const alreadyRedeemed = await hasUserRedeemedGiftCode(user.uid, code);
  if (alreadyRedeemed) {
    throw new GiftCodeError(
      'ALREADY_REDEEMED',
      'You have already redeemed this access code.'
    );
  }

  const redemptionId = `${code}_${user.uid}`;
  const codeRef = doc(db, 'gift_codes', code);
  const redemptionRef = doc(db, 'gift_redemptions', redemptionId);
  const batch = writeBatch(db);

  batch.set(redemptionRef, {
    redemptionId,
    code,
    uid: user.uid,
    planTier,
    createdAt: serverTimestamp(),
  });
  batch.update(codeRef, {
    usedCount: codeDoc.usedCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `gift_codes/${code}`);
  }

  const spec = PLAN_CATALOG[planTier];
  const now = Date.now();
  return {
    tier: planTier,
    status: 'active',
    billingCycle: spec.billingCycle,
    activatedAt: now,
    nextBillingAt: now + spec.intervalDays * 86_400_000,
    amountPaidUsd: 0,
    currency: 'USD',
    paymentMethodLabel: 'Access Code (100% Free)',
    receiptId: `GIFT-${code.slice(0, 6)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    promoCode: code,
    ...(user.email ? { billingEmail: user.email } : {}),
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
  if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
    throw new Error('Code must be 4-24 English letters, numbers, - or _.');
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
  const path = 'app_config/release';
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

