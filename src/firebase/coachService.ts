import { reauthenticateWithPopup, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  Query,
  query,
  QueryDocumentSnapshot,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { SavedWorkoutSession } from '../domain/types';
import {
  getCached,
  invalidateCache,
  invalidateCachePrefix,
  setCached,
} from '../storage/smartCache';
import { db, googleProvider, handleFirestoreError, OperationType } from './firebase';

export const FIRESTORE_PAGE_LIMIT = 20;
const ACCOUNT_CACHE_TTL_MS = 5 * 60 * 1000;
const COACH_CODE_CACHE_TTL_MS = 10 * 60 * 1000;

export type AccountType = 'trainee' | 'coach';

export interface UserAccount {
  uid: string;
  displayName: string;
  accountType: AccountType;
  coachCode: string;
  coachId: string;
}

export interface CoachInfo {
  code: string;
  coachId: string;
  coachName: string;
}

export interface TraineeProgressDoc {
  traineeId: string;
  coachId: string;
  displayName: string;
  weeklyWorkoutGoal: number;
  completedWorkoutsThisWeek: number;
  totalWorkouts: number;
  deloadSuggested: boolean;
  lastWorkoutTitle: string;
  lastWorkoutVolumeKg: number;
  lastWorkoutAt: number;
  targetKcal: number;
  todayConsumedKcal: number;
  todayEpochDay: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  latestWeightKg: number;
}

export interface TraineeSessionDoc {
  sessionId: string;
  traineeId: string;
  coachId: string;
  titleAr: string;
  titleEn: string;
  startedAt: number;
  finishedAt: number;
  totalVolumeKg: number;
  exerciseCount: number;
  setCount: number;
  deloadActive: boolean;
}

export interface CoachNoteDoc {
  noteId: string;
  traineeId: string;
  coachId: string;
  coachName: string;
  message: string;
  createdAtMs: number;
}

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export function getCachedUserAccount(uid: string): UserAccount | null {
  return getCached<UserAccount>(`user_account:${uid}`);
}

export function clearAccountCaches(uid?: string): void {
  if (uid) {
    invalidateCache(`user_account:${uid}`);
  } else {
    invalidateCachePrefix('user_account:');
  }
  invalidateCachePrefix('coach_code:');
}

function generateCoachCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return result;
}

function clampStr(value: string, maxLen: number, fallback = ''): string {
  const clean = value.trim();
  if (!clean) return fallback;
  return clean.slice(0, maxLen);
}

function safeInt(value: unknown, min: number, max: number, fallback = min): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function safeNum(value: unknown, min: number, max: number, fallback = min): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function buildTraineeProgressFields(
  traineeUid: string,
  coachId: string,
  displayName: string,
  snapshot: Omit<TraineeProgressDoc, 'traineeId' | 'coachId' | 'displayName'>
) {
  return {
    traineeId: traineeUid,
    coachId,
    displayName: clampStr(displayName, 80, 'Athlete'),
    weeklyWorkoutGoal: safeInt(snapshot.weeklyWorkoutGoal, 1, 7, 4),
    completedWorkoutsThisWeek: safeInt(snapshot.completedWorkoutsThisWeek, 0, 100, 0),
    totalWorkouts: safeInt(snapshot.totalWorkouts, 0, 100000, 0),
    deloadSuggested: Boolean(snapshot.deloadSuggested),
    lastWorkoutTitle: clampStr(snapshot.lastWorkoutTitle || '', 120),
    lastWorkoutVolumeKg: safeNum(snapshot.lastWorkoutVolumeKg, 0, 10_000_000, 0),
    lastWorkoutAt: safeInt(snapshot.lastWorkoutAt, 0, Number.MAX_SAFE_INTEGER, 0),
    targetKcal: safeInt(snapshot.targetKcal, 0, 20000, 0),
    todayConsumedKcal: safeInt(snapshot.todayConsumedKcal, 0, 50000, 0),
    todayEpochDay: safeInt(snapshot.todayEpochDay, 0, Number.MAX_SAFE_INTEGER, 0),
    proteinG: safeInt(snapshot.proteinG, 0, 1000, 0),
    carbsG: safeInt(snapshot.carbsG, 0, 2000, 0),
    fatG: safeInt(snapshot.fatG, 0, 1000, 0),
    latestWeightKg: safeNum(snapshot.latestWeightKg, 0, 400, 0),
    updatedAt: serverTimestamp(),
  };
}

function mapCoachNoteDoc(d: QueryDocumentSnapshot<DocumentData>): CoachNoteDoc {
  const dData = d.data();
  const ts = dData.createdAt;
  const createdAtMs =
    ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
  return {
    noteId: String(dData.noteId),
    traineeId: String(dData.traineeId),
    coachId: String(dData.coachId),
    coachName: String(dData.coachName),
    message: String(dData.message),
    createdAtMs,
  };
}

export async function fetchUserAccount(uid: string): Promise<UserAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      invalidateCache(`user_account:${uid}`);
      return null;
    }
    const d = snap.data();
    const acc: UserAccount = {
      uid: String(d.uid ?? uid),
      displayName: String(d.displayName ?? ''),
      accountType: d.accountType === 'coach' ? 'coach' : 'trainee',
      coachCode: String(d.coachCode ?? ''),
      coachId: String(d.coachId ?? ''),
    };
    setCached(`user_account:${uid}`, acc, ACCOUNT_CACHE_TTL_MS);
    return acc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createAccount(
  user: User,
  accountType: AccountType,
  rawDisplayName: string,
  initialSnapshot: Omit<TraineeProgressDoc, 'traineeId' | 'coachId' | 'displayName'>
): Promise<UserAccount> {
  const displayName = clampStr(rawDisplayName || user.displayName || 'Athlete', 80, 'Athlete');
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  // If the account document already exists on the server, recover it cleanly
  // instead of attempting a duplicate create that security rules would reject.
  try {
    const existingUserSnap = await getDoc(userRef);
    if (existingUserSnap.exists()) {
      const d = existingUserSnap.data();
      const existingAcc: UserAccount = {
        uid: String(d.uid ?? user.uid),
        displayName: String(d.displayName ?? displayName),
        accountType: d.accountType === 'coach' ? 'coach' : 'trainee',
        coachCode: String(d.coachCode ?? ''),
        coachId: String(d.coachId ?? ''),
      };

      if (existingAcc.accountType === 'coach' && existingAcc.coachCode) {
        const codeSnap = await getDoc(doc(db, 'coach_codes', existingAcc.coachCode));
        if (!codeSnap.exists()) {
          await setDoc(doc(db, 'coach_codes', existingAcc.coachCode), {
            code: existingAcc.coachCode,
            coachId: existingAcc.uid,
            coachName: clampStr(existingAcc.displayName, 80, 'Coach'),
            createdAt: serverTimestamp(),
          });
        }
      } else if (existingAcc.accountType === 'trainee') {
        const progSnap = await getDoc(doc(db, 'trainee_progress', existingAcc.uid));
        if (!progSnap.exists()) {
          await setDoc(
            doc(db, 'trainee_progress', existingAcc.uid),
            buildTraineeProgressFields(
              existingAcc.uid,
              existingAcc.coachId,
              existingAcc.displayName,
              initialSnapshot
            )
          );
        }
      }

      setCached(`user_account:${user.uid}`, existingAcc, ACCOUNT_CACHE_TTL_MS);
      return existingAcc;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  let coachCode = '';
  if (accountType === 'coach') {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateCoachCode();
      try {
        const existing = await getDoc(doc(db, 'coach_codes', candidate));
        if (!existing.exists()) {
          coachCode = candidate;
          break;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `coach_codes/${candidate}`);
      }
    }
    if (!coachCode) {
      coachCode = `${generateCoachCode()}${user.uid.slice(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;
    }
  }

  const batch = writeBatch(db);

  batch.set(userRef, {
    uid: user.uid,
    displayName,
    accountType,
    coachCode,
    coachId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(privateRef, {
    uid: user.uid,
    email: clampStr(user.email || '', 254, 'unknown@example.com'),
    updatedAt: serverTimestamp(),
  });

  if (accountType === 'coach') {
    const codeRef = doc(db, 'coach_codes', coachCode);
    batch.set(codeRef, {
      code: coachCode,
      coachId: user.uid,
      coachName: displayName,
      createdAt: serverTimestamp(),
    });
  } else {
    const progressRef = doc(db, 'trainee_progress', user.uid);
    batch.set(
      progressRef,
      buildTraineeProgressFields(user.uid, '', displayName, initialSnapshot)
    );
  }

  try {
    await batch.commit();
    const createdAccount: UserAccount = {
      uid: user.uid,
      displayName,
      accountType,
      coachCode,
      coachId: '',
    };
    setCached(`user_account:${user.uid}`, createdAccount, ACCOUNT_CACHE_TTL_MS);
    return createdAccount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function lookupCoachByCode(rawCode: string): Promise<CoachInfo | null> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(code)) return null;

  const cacheKey = `coach_code:${code}`;
  const cached = getCached<CoachInfo>(cacheKey);
  if (cached) return cached;

  const path = `coach_codes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'coach_codes', code));
    if (!snap.exists()) return null;
    const d = snap.data();
    const info: CoachInfo = {
      code: String(d.code),
      coachId: String(d.coachId),
      coachName: String(d.coachName),
    };
    setCached(cacheKey, info, COACH_CODE_CACHE_TTL_MS);
    return info;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function updateSessionsCoachIdPaginated(
  traineeUid: string,
  nextCoachId: string
): Promise<void> {
  const sessionsCol = collection(db, 'trainee_progress', traineeUid, 'sessions');
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let updatedAccountDocs = false;

  while (true) {
    const pageQuery: Query<DocumentData> = cursor
      ? query(
          sessionsCol,
          where('traineeId', '==', traineeUid),
          orderBy('startedAt', 'desc'),
          startAfter(cursor),
          limit(FIRESTORE_PAGE_LIMIT)
        )
      : query(
          sessionsCol,
          where('traineeId', '==', traineeUid),
          orderBy('startedAt', 'desc'),
          limit(FIRESTORE_PAGE_LIMIT)
        );

    const snap: QuerySnapshot<DocumentData> = await getDocs(pageQuery);
    const batch = writeBatch(db);

    if (!updatedAccountDocs) {
      batch.update(doc(db, 'users', traineeUid), {
        coachId: nextCoachId,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'trainee_progress', traineeUid), {
        coachId: nextCoachId,
        updatedAt: serverTimestamp(),
      });
      updatedAccountDocs = true;
    }

    snap.docs.forEach((sDoc) => {
      batch.update(sDoc.ref, { coachId: nextCoachId });
    });

    await batch.commit();

    if (snap.docs.length < FIRESTORE_PAGE_LIMIT) {
      break;
    }
    cursor = snap.docs[snap.docs.length - 1];
  }
}

export async function linkTraineeToCoach(
  traineeUid: string,
  rawCode: string
): Promise<CoachInfo | null> {
  const coach = await lookupCoachByCode(rawCode);
  if (!coach) return null;

  try {
    await updateSessionsCoachIdPaginated(traineeUid, coach.coachId);
    invalidateCache(`user_account:${traineeUid}`);
    return coach;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trainee_progress/${traineeUid}`);
  }
}

export async function unlinkTraineeFromCoach(traineeUid: string): Promise<void> {
  try {
    await updateSessionsCoachIdPaginated(traineeUid, '');
    invalidateCache(`user_account:${traineeUid}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trainee_progress/${traineeUid}`);
  }
}

export async function syncTraineeProgress(
  traineeUid: string,
  coachId: string,
  displayName: string,
  payload: Omit<TraineeProgressDoc, 'traineeId' | 'coachId' | 'displayName'>
): Promise<void> {
  const path = `trainee_progress/${traineeUid}`;
  const progRef = doc(db, 'trainee_progress', traineeUid);
  const fields = buildTraineeProgressFields(traineeUid, coachId, displayName, payload);
  try {
    const { traineeId: _tid, ...updateFields } = fields;
    void _tid;
    await updateDoc(progRef, updateFields);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'not-found' || code === 'permission-denied') {
      try {
        const snap = await getDoc(progRef);
        if (!snap.exists()) {
          await setDoc(progRef, fields);
          return;
        }
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncCompletedSession(
  traineeUid: string,
  coachId: string,
  session: SavedWorkoutSession
): Promise<void> {
  const safeId = session.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `trainee_progress/${traineeUid}/sessions/${safeId}`;
  const setCount = Math.max(
    1,
    session.exercises.reduce((sum, e) => sum + e.sets.length, 0)
  );
  const startedAt = safeInt(session.startedAt, 0, Number.MAX_SAFE_INTEGER, Date.now());
  const finishedAt = Math.max(
    startedAt,
    safeInt(session.finishedAt, startedAt, Number.MAX_SAFE_INTEGER, startedAt)
  );
  try {
    await setDoc(doc(db, 'trainee_progress', traineeUid, 'sessions', safeId), {
      sessionId: safeId,
      traineeId: traineeUid,
      coachId,
      titleAr: clampStr(session.title.ar, 120, 'جلسة تمرين'),
      titleEn: clampStr(session.title.en, 120, 'Workout Session'),
      startedAt,
      finishedAt,
      totalVolumeKg: safeNum(session.totalVolumeKg, 0, 10_000_000, 0),
      exerciseCount: safeInt(session.exercises.length, 1, 50, 1),
      setCount: safeInt(setCount, 1, 300, 1),
      deloadActive: Boolean(session.deloadActive),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTraineeWeeklyGoalByCoach(
  traineeId: string,
  weeklyWorkoutGoal: number
): Promise<void> {
  const path = `trainee_progress/${traineeId}`;
  try {
    await updateDoc(doc(db, 'trainee_progress', traineeId), {
      weeklyWorkoutGoal: safeInt(weeklyWorkoutGoal, 1, 7, 4),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendCoachNote(
  coachId: string,
  coachName: string,
  traineeId: string,
  rawMessage: string
): Promise<CoachNoteDoc | null> {
  const message = clampStr(rawMessage, 500);
  if (!message) return null;
  const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanCoachName = clampStr(coachName, 80, 'Coach');
  const path = `trainee_progress/${traineeId}/coach_notes/${noteId}`;
  try {
    await setDoc(doc(db, 'trainee_progress', traineeId, 'coach_notes', noteId), {
      noteId,
      traineeId,
      coachId,
      coachName: cleanCoachName,
      message,
      createdAt: serverTimestamp(),
    });
    return {
      noteId,
      traineeId,
      coachId,
      coachName: cleanCoachName,
      message,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCoachNote(traineeId: string, noteId: string): Promise<void> {
  if (
    !/^[a-zA-Z0-9_-]{1,128}$/.test(traineeId) ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(noteId)
  ) {
    throw new Error('Invalid coach note identifier.');
  }
  const path = `trainee_progress/${traineeId}/coach_notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'trainee_progress', traineeId, 'coach_notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserAccount(
  uid: string,
  onData: (account: UserAccount | null) => void,
  onError: (err: unknown) => void
) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        invalidateCache(`user_account:${uid}`);
        onData(null);
        return;
      }
      const d = snap.data();
      const acc: UserAccount = {
        uid: String(d.uid ?? uid),
        displayName: String(d.displayName ?? ''),
        accountType: d.accountType === 'coach' ? 'coach' : 'trainee',
        coachCode: String(d.coachCode ?? ''),
        coachId: String(d.coachId ?? ''),
      };
      setCached(`user_account:${uid}`, acc, ACCOUNT_CACHE_TTL_MS);
      onData(acc);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeTraineeSelfProgress(
  traineeUid: string,
  onData: (prog: TraineeProgressDoc | null) => void,
  onError: (err: unknown) => void
) {
  const path = `trainee_progress/${traineeUid}`;
  return onSnapshot(
    doc(db, 'trainee_progress', traineeUid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as TraineeProgressDoc);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

/**
 * Requires Firestore Composite Index on `trainee_progress`:
 *   coachId ASC, updatedAt DESC
 */
export function subscribeCoachTrainees(
  coachUid: string,
  onData: (page: PaginatedResult<TraineeProgressDoc>) => void,
  onError: (err: unknown) => void
) {
  const path = 'trainee_progress';
  const q = query(
    collection(db, 'trainee_progress'),
    where('coachId', '==', coachUid),
    orderBy('updatedAt', 'desc'),
    limit(FIRESTORE_PAGE_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as TraineeProgressDoc);
      const lastDoc =
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onData({
        items,
        lastDoc,
        hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function fetchMoreCoachTrainees(
  coachUid: string,
  cursorDoc: QueryDocumentSnapshot<DocumentData>
): Promise<PaginatedResult<TraineeProgressDoc>> {
  const path = 'trainee_progress';
  try {
    const q = query(
      collection(db, 'trainee_progress'),
      where('coachId', '==', coachUid),
      orderBy('updatedAt', 'desc'),
      startAfter(cursorDoc),
      limit(FIRESTORE_PAGE_LIMIT)
    );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as TraineeProgressDoc),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Requires Firestore Composite Indexes on `trainee_progress/{traineeId}/sessions`:
 *   (coachId ASC, startedAt DESC) and (traineeId ASC, startedAt DESC)
 */
export function subscribeTraineeSessions(
  traineeId: string,
  viewerUid: string,
  viewerIsCoach: boolean,
  onData: (page: PaginatedResult<TraineeSessionDoc>) => void,
  onError: (err: unknown) => void
) {
  const path = `trainee_progress/${traineeId}/sessions`;
  const q = query(
    collection(db, 'trainee_progress', traineeId, 'sessions'),
    where(viewerIsCoach ? 'coachId' : 'traineeId', '==', viewerUid),
    orderBy('startedAt', 'desc'),
    limit(FIRESTORE_PAGE_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as TraineeSessionDoc);
      const lastDoc =
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onData({
        items,
        lastDoc,
        hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function fetchMoreTraineeSessions(
  traineeId: string,
  viewerUid: string,
  viewerIsCoach: boolean,
  cursorDoc: QueryDocumentSnapshot<DocumentData>
): Promise<PaginatedResult<TraineeSessionDoc>> {
  const path = `trainee_progress/${traineeId}/sessions`;
  try {
    const q = query(
      collection(db, 'trainee_progress', traineeId, 'sessions'),
      where(viewerIsCoach ? 'coachId' : 'traineeId', '==', viewerUid),
      orderBy('startedAt', 'desc'),
      startAfter(cursorDoc),
      limit(FIRESTORE_PAGE_LIMIT)
    );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as TraineeSessionDoc),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Requires Firestore Composite Indexes on `trainee_progress/{traineeId}/coach_notes`:
 *   (coachId ASC, createdAt DESC) and (traineeId ASC, createdAt DESC)
 */
export function subscribeCoachNotes(
  traineeId: string,
  viewerUid: string,
  viewerIsCoach: boolean,
  onData: (page: PaginatedResult<CoachNoteDoc>) => void,
  onError: (err: unknown) => void
) {
  const path = `trainee_progress/${traineeId}/coach_notes`;
  const q = query(
    collection(db, 'trainee_progress', traineeId, 'coach_notes'),
    where(viewerIsCoach ? 'coachId' : 'traineeId', '==', viewerUid),
    orderBy('createdAt', 'desc'),
    limit(FIRESTORE_PAGE_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(mapCoachNoteDoc);
      const lastDoc =
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onData({
        items,
        lastDoc,
        hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function fetchMoreCoachNotes(
  traineeId: string,
  viewerUid: string,
  viewerIsCoach: boolean,
  cursorDoc: QueryDocumentSnapshot<DocumentData>
): Promise<PaginatedResult<CoachNoteDoc>> {
  const path = `trainee_progress/${traineeId}/coach_notes`;
  try {
    const q = query(
      collection(db, 'trainee_progress', traineeId, 'coach_notes'),
      where(viewerIsCoach ? 'coachId' : 'traineeId', '==', viewerUid),
      orderBy('createdAt', 'desc'),
      startAfter(cursorDoc),
      limit(FIRESTORE_PAGE_LIMIT)
    );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map(mapCoachNoteDoc),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === FIRESTORE_PAGE_LIMIT,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function deleteTraineeSubcollectionPaginated(
  traineeUid: string,
  subcollectionName: 'sessions' | 'coach_notes'
): Promise<void> {
  const colRef = collection(db, 'trainee_progress', traineeUid, subcollectionName);
  while (true) {
    const snap = await getDocs(
      query(
        colRef,
        where('traineeId', '==', traineeUid),
        limit(FIRESTORE_PAGE_LIMIT)
      )
    );
    if (snap.empty) {
      break;
    }
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
    if (snap.docs.length < FIRESTORE_PAGE_LIMIT) {
      break;
    }
  }
}

async function deleteUserOwnedRootCollectionPaginated(
  uid: string,
  collectionName: 'support_tickets'
): Promise<void> {
  const colRef = collection(db, collectionName);
  while (true) {
    const snap = await getDocs(
      query(colRef, where('uid', '==', uid), limit(FIRESTORE_PAGE_LIMIT))
    );
    if (snap.empty) {
      break;
    }
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
    if (snap.docs.length < FIRESTORE_PAGE_LIMIT) {
      break;
    }
  }
}

async function deleteUserPendingPaymentRequests(uid: string): Promise<void> {
  const colRef = collection(db, 'payment_requests');
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  while (true) {
    const q: Query<DocumentData> = cursor
      ? query(
          colRef,
          where('uid', '==', uid),
          startAfter(cursor),
          limit(FIRESTORE_PAGE_LIMIT)
        )
      : query(colRef, where('uid', '==', uid), limit(FIRESTORE_PAGE_LIMIT));
    const snap: QuerySnapshot<DocumentData> = await getDocs(q);
    if (snap.empty) {
      break;
    }
    const pendingDocs = snap.docs.filter(
      (docSnap) => docSnap.data().status === 'pending'
    );
    if (pendingDocs.length > 0) {
      const batch = writeBatch(db);
      pendingDocs.forEach((docSnap) => {
        batch.delete(docSnap.ref);
        const txLockId = docSnap.data()?.txLockId;
        if (
          typeof txLockId === 'string' &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(txLockId)
        ) {
          batch.delete(doc(db, 'payment_tx_locks', txLockId));
        }
      });
      await batch.commit();
    }
    if (snap.docs.length < FIRESTORE_PAGE_LIMIT) {
      break;
    }
    cursor = snap.docs[snap.docs.length - 1];
  }
}

export const ACCOUNT_SERVER_CLEANUP_FAILED_CODE =
  'account/server-cleanup-failed';

export class AccountServerCleanupError extends Error {
  readonly code = ACCOUNT_SERVER_CLEANUP_FAILED_CODE;
  readonly attempts: number;
  readonly causeError: unknown;

  constructor(attempts: number, causeError: unknown) {
    const causeMsg =
      causeError instanceof Error ? causeError.message : String(causeError);
    super(
      `Server account cleanup failed after ${attempts} attempts: ${causeMsg}`
    );
    this.name = 'AccountServerCleanupError';
    this.attempts = attempts;
    this.causeError = causeError;
  }
}

export function isAccountServerCleanupError(
  err: unknown
): err is AccountServerCleanupError {
  return (
    err instanceof AccountServerCleanupError ||
    (typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === ACCOUNT_SERVER_CLEANUP_FAILED_CODE)
  );
}

function isRetryableServerCleanupError(err: unknown): boolean {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const status = Number((err as { status?: unknown }).status);
    if (status === 400 || status === 403 || status === 404) {
      return false;
    }
  }
  return true;
}

export async function runCleanupAccountServerDocsWithRetry(
  cleanupFn: () => Promise<void>,
  options?: { maxAttempts?: number; retryDelaysMs?: number[] }
): Promise<void> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 3);
  const retryDelaysMs = options?.retryDelaysMs ?? [500, 1200];
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await cleanupFn();
      return;
    } catch (err) {
      lastError = err;
      console.error(
        `[coachService] cleanupAccountServerDocs failed (attempt ${attempt}/${maxAttempts}):`,
        err
      );
      if (attempt >= maxAttempts || !isRetryableServerCleanupError(err)) {
        break;
      }
      const delayMs =
        retryDelaysMs[attempt - 1] ??
        retryDelaysMs[retryDelaysMs.length - 1] ??
        500;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  console.error(
    '[coachService] Account deletion aborted: server cleanup failed before auth user deletion.',
    lastError
  );
  throw new AccountServerCleanupError(maxAttempts, lastError);
}

export async function deleteOwnAccountAndCloudData(
  user: User,
  knownAccount: UserAccount | null = null
): Promise<void> {
  // Ensure fresh authentication BEFORE removing Firestore documents or auth user
  // so that if reauthentication is blocked or cancelled, cloud data remains intact.
  const lastSignInMs = user.metadata.lastSignInTime
    ? Date.parse(user.metadata.lastSignInTime)
    : 0;
  const isFreshLogin =
    Number.isFinite(lastSignInMs) &&
    lastSignInMs > 0 &&
    Date.now() - lastSignInMs < 4 * 60 * 1000;

  if (!isFreshLogin) {
    await reauthenticateWithPopup(user, googleProvider);
  }

  // Run privileged server cleanup (with logging & retries) BEFORE deleting any
  // client-owned Firestore docs, local caches, or the Firebase Auth user.
  const { cleanupAccountServerDocs } = await import('../domain/monetization');
  await runCleanupAccountServerDocsWithRetry(() =>
    cleanupAccountServerDocs({ requireAuthToken: true })
  );

  let resolvedAccount = knownAccount;
  if (!resolvedAccount) {
    try {
      resolvedAccount = await fetchUserAccount(user.uid);
    } catch {
      resolvedAccount = null;
    }
  }

  try {
    if (resolvedAccount?.accountType !== 'coach') {
      await deleteTraineeSubcollectionPaginated(user.uid, 'sessions');
      await deleteTraineeSubcollectionPaginated(user.uid, 'coach_notes');
    }
    await deleteUserOwnedRootCollectionPaginated(user.uid, 'support_tickets');
    await deleteUserPendingPaymentRequests(user.uid);

    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', user.uid, 'private', 'info'));
    batch.delete(doc(db, 'users', user.uid));

    if (resolvedAccount?.accountType === 'coach' && resolvedAccount.coachCode) {
      const codeRef = doc(db, 'coach_codes', resolvedAccount.coachCode);
      const codeSnap = await getDoc(codeRef);
      if (codeSnap.exists()) {
        batch.delete(codeRef);
      }
    } else {
      batch.delete(doc(db, 'trainee_progress', user.uid));
    }

    await batch.commit();
  } catch (error) {
    if (isAccountServerCleanupError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}`);
  }

  clearAccountCaches(user.uid);

  try {
    await user.delete();
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, googleProvider);
      await user.delete();
      return;
    }
    throw error;
  }
}
