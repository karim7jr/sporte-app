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
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  let coachCode = '';
  if (accountType === 'coach') {
    // Pick an unused coach code
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateCoachCode();
      const existing = await getDoc(doc(db, 'coach_codes', candidate));
      if (!existing.exists()) {
        coachCode = candidate;
        break;
      }
    }
    if (!coachCode) {
      coachCode = `${generateCoachCode()}${user.uid.slice(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;
    }
  }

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
    batch.set(progressRef, {
      traineeId: user.uid,
      coachId: '',
      displayName,
      weeklyWorkoutGoal: Math.min(7, Math.max(1, Math.round(initialSnapshot.weeklyWorkoutGoal))),
      completedWorkoutsThisWeek: Math.min(100, Math.max(0, Math.round(initialSnapshot.completedWorkoutsThisWeek))),
      totalWorkouts: Math.min(100000, Math.max(0, Math.round(initialSnapshot.totalWorkouts))),
      deloadSuggested: Boolean(initialSnapshot.deloadSuggested),
      lastWorkoutTitle: clampStr(initialSnapshot.lastWorkoutTitle, 120),
      lastWorkoutVolumeKg: Math.max(0, Number(initialSnapshot.lastWorkoutVolumeKg) || 0),
      lastWorkoutAt: Math.max(0, Math.round(initialSnapshot.lastWorkoutAt)),
      targetKcal: Math.min(20000, Math.max(0, Math.round(initialSnapshot.targetKcal))),
      todayConsumedKcal: Math.min(50000, Math.max(0, Math.round(initialSnapshot.todayConsumedKcal))),
      todayEpochDay: Math.max(0, Math.round(initialSnapshot.todayEpochDay)),
      proteinG: Math.min(1000, Math.max(0, Math.round(initialSnapshot.proteinG))),
      carbsG: Math.min(2000, Math.max(0, Math.round(initialSnapshot.carbsG))),
      fatG: Math.min(1000, Math.max(0, Math.round(initialSnapshot.fatG))),
      latestWeightKg: Math.min(400, Math.max(0, Number(initialSnapshot.latestWeightKg) || 0)),
      updatedAt: serverTimestamp(),
    });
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

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', traineeUid), {
    coachId: coach.coachId,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'trainee_progress', traineeUid), {
    coachId: coach.coachId,
    updatedAt: serverTimestamp(),
  });

  try {
    const sessionsSnap = await getDocs(
      query(
        collection(db, 'trainee_progress', traineeUid, 'sessions'),
        where('traineeId', '==', traineeUid)
      )
    );
    sessionsSnap.forEach((sDoc) => {
      batch.update(sDoc.ref, { coachId: coach.coachId });
    });

    await batch.commit();
    return coach;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trainee_progress/${traineeUid}`);
  }
}

export async function unlinkTraineeFromCoach(traineeUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', traineeUid), {
    coachId: '',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'trainee_progress', traineeUid), {
    coachId: '',
    updatedAt: serverTimestamp(),
  });

  try {
    const sessionsSnap = await getDocs(
      query(
        collection(db, 'trainee_progress', traineeUid, 'sessions'),
        where('traineeId', '==', traineeUid)
      )
    );
    sessionsSnap.forEach((sDoc) => {
      batch.update(sDoc.ref, { coachId: '' });
    });

    await batch.commit();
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
  try {
    await updateDoc(doc(db, 'trainee_progress', traineeUid), {
      coachId,
      displayName: clampStr(displayName, 80, 'Athlete'),
      weeklyWorkoutGoal: Math.min(7, Math.max(1, Math.round(payload.weeklyWorkoutGoal))),
      completedWorkoutsThisWeek: Math.min(100, Math.max(0, Math.round(payload.completedWorkoutsThisWeek))),
      totalWorkouts: Math.min(100000, Math.max(0, Math.round(payload.totalWorkouts))),
      deloadSuggested: Boolean(payload.deloadSuggested),
      lastWorkoutTitle: clampStr(payload.lastWorkoutTitle, 120),
      lastWorkoutVolumeKg: Math.max(0, Number(payload.lastWorkoutVolumeKg) || 0),
      lastWorkoutAt: Math.max(0, Math.round(payload.lastWorkoutAt)),
      targetKcal: Math.min(20000, Math.max(0, Math.round(payload.targetKcal))),
      todayConsumedKcal: Math.min(50000, Math.max(0, Math.round(payload.todayConsumedKcal))),
      todayEpochDay: Math.max(0, Math.round(payload.todayEpochDay)),
      proteinG: Math.min(1000, Math.max(0, Math.round(payload.proteinG))),
      carbsG: Math.min(2000, Math.max(0, Math.round(payload.carbsG))),
      fatG: Math.min(1000, Math.max(0, Math.round(payload.fatG))),
      latestWeightKg: Math.min(400, Math.max(0, Number(payload.latestWeightKg) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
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
  try {
    await setDoc(doc(db, 'trainee_progress', traineeUid, 'sessions', safeId), {
      sessionId: safeId,
      traineeId: traineeUid,
      coachId,
      titleAr: clampStr(session.title.ar, 120, 'جلسة تمرين'),
      titleEn: clampStr(session.title.en, 120, 'Workout Session'),
      startedAt: Math.max(0, Math.round(session.startedAt)),
      finishedAt: Math.max(Math.round(session.startedAt), Math.round(session.finishedAt)),
      totalVolumeKg: Math.max(0, Number(session.totalVolumeKg) || 0),
      exerciseCount: Math.min(50, Math.max(1, session.exercises.length)),
      setCount: Math.min(300, setCount),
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
      weeklyWorkoutGoal: Math.min(7, Math.max(1, Math.round(weeklyWorkoutGoal))),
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
