import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { SavedWorkoutSession } from '../domain/types';
import { db, handleFirestoreError, OperationType } from './firebase';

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

export async function fetchUserAccount(uid: string): Promise<UserAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid ?? uid),
      displayName: String(d.displayName ?? ''),
      accountType: d.accountType === 'coach' ? 'coach' : 'trainee',
      coachCode: String(d.coachCode ?? ''),
      coachId: String(d.coachId ?? ''),
    };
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
    return {
      uid: user.uid,
      displayName,
      accountType,
      coachCode,
      coachId: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function lookupCoachByCode(rawCode: string): Promise<CoachInfo | null> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(code)) return null;
  const path = `coach_codes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'coach_codes', code));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      code: String(d.code),
      coachId: String(d.coachId),
      coachName: String(d.coachName),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function linkTraineeToCoach(traineeUid: string, rawCode: string): Promise<CoachInfo | null> {
  const coach = await lookupCoachByCode(rawCode);
  if (!coach) return null;

  try {
    const sessionsSnap = await getDocs(
      query(
        collection(db, 'trainee_progress', traineeUid, 'sessions'),
        where('traineeId', '==', traineeUid)
      )
    );

    const primaryBatch = writeBatch(db);
    primaryBatch.update(doc(db, 'users', traineeUid), {
      coachId: coach.coachId,
      updatedAt: serverTimestamp(),
    });
    primaryBatch.update(doc(db, 'trainee_progress', traineeUid), {
      coachId: coach.coachId,
      updatedAt: serverTimestamp(),
    });

    const sessionDocs = sessionsSnap.docs;
    const firstSlice = sessionDocs.slice(0, 450);
    firstSlice.forEach((sDoc) => {
      primaryBatch.update(sDoc.ref, { coachId: coach.coachId });
    });
    await primaryBatch.commit();

    for (let i = 450; i < sessionDocs.length; i += 450) {
      const followBatch = writeBatch(db);
      sessionDocs.slice(i, i + 450).forEach((sDoc) => {
        followBatch.update(sDoc.ref, { coachId: coach.coachId });
      });
      await followBatch.commit();
    }

    return coach;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trainee_progress/${traineeUid}`);
  }
}

export async function unlinkTraineeFromCoach(traineeUid: string): Promise<void> {
  try {
    const sessionsSnap = await getDocs(
      query(
        collection(db, 'trainee_progress', traineeUid, 'sessions'),
        where('traineeId', '==', traineeUid)
      )
    );

    const primaryBatch = writeBatch(db);
    primaryBatch.update(doc(db, 'users', traineeUid), {
      coachId: '',
      updatedAt: serverTimestamp(),
    });
    primaryBatch.update(doc(db, 'trainee_progress', traineeUid), {
      coachId: '',
      updatedAt: serverTimestamp(),
    });

    const sessionDocs = sessionsSnap.docs;
    sessionDocs.slice(0, 450).forEach((sDoc) => {
      primaryBatch.update(sDoc.ref, { coachId: '' });
    });
    await primaryBatch.commit();

    for (let i = 450; i < sessionDocs.length; i += 450) {
      const followBatch = writeBatch(db);
      sessionDocs.slice(i, i + 450).forEach((sDoc) => {
        followBatch.update(sDoc.ref, { coachId: '' });
      });
      await followBatch.commit();
    }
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
  const finishedAt = Math.max(startedAt, safeInt(session.finishedAt, startedAt, Number.MAX_SAFE_INTEGER, startedAt));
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
): Promise<void> {
  const message = clampStr(rawMessage, 500);
  if (!message) return;
  const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `trainee_progress/${traineeId}/coach_notes/${noteId}`;
  try {
    await setDoc(doc(db, 'trainee_progress', traineeId, 'coach_notes', noteId), {
      noteId,
      traineeId,
      coachId,
      coachName: clampStr(coachName, 80, 'Coach'),
      message,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCoachNote(traineeId: string, noteId: string): Promise<void> {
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
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid ?? uid),
        displayName: String(d.displayName ?? ''),
        accountType: d.accountType === 'coach' ? 'coach' : 'trainee',
        coachCode: String(d.coachCode ?? ''),
        coachId: String(d.coachId ?? ''),
      });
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

export function subscribeCoachTrainees(
  coachUid: string,
  onData: (trainees: TraineeProgressDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = 'trainee_progress';
  const q = query(collection(db, 'trainee_progress'), where('coachId', '==', coachUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as TraineeProgressDoc);
      onData(list);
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

export function subscribeTraineeSessions(
  traineeId: string,
  viewerUid: string,
  viewerIsCoach: boolean,
  onData: (sessions: TraineeSessionDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = `trainee_progress/${traineeId}/sessions`;
  const q = query(
    collection(db, 'trainee_progress', traineeId, 'sessions'),
    where(viewerIsCoach ? 'coachId' : 'traineeId', '==', viewerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as TraineeSessionDoc)
        .sort((a, b) => b.startedAt - a.startedAt);
      onData(list);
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

export function subscribeCoachNotes(
  traineeId: string,
  viewerUid: string,
  viewerIsCoach: boolean,
  onData: (notes: CoachNoteDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = `trainee_progress/${traineeId}/coach_notes`;
  const q = query(
    collection(db, 'trainee_progress', traineeId, 'coach_notes'),
    where(viewerIsCoach ? 'coachId' : 'traineeId', '==', viewerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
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
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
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
