import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const SAME_ORIGIN_AUTH_HOST_PATTERNS = [
  /^ais-(dev|pre|mob)-7e2sgssjjkgmcy7cowr4ne-708842245069\.europe-west3\.run\.app$/i,
  /^qowafit-smart-fitness-nutrition(?:-202368938582\.europe-west1\.run\.app|\.ai\.studio)$/i,
  /^strength-and-fitness-smart-fitness-nutrition(?:-202368938582\.europe-west1\.run\.app|\.ai\.studio)$/i,
];

function resolveAuthDomain(): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    const hostname = window.location.hostname;
    if (
      SAME_ORIGIN_AUTH_HOST_PATTERNS.some((pattern) => pattern.test(hostname))
    ) {
      return window.location.host;
    }
  }
  return firebaseConfig.authDomain;
}

const app = initializeApp({
  ...firebaseConfig,
  authDomain: resolveAuthDomain(),
});

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 15 },
        ignoreUndefinedProperties: true,
        localCache: memoryLocalCache(),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isOfflineOrNetworkError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return (
    (typeof navigator !== 'undefined' && !navigator.onLine) ||
    message.includes('client is offline') ||
    message.includes("backend didn't respond") ||
    message.includes('unavailable') ||
    message.includes('deadline-exceeded') ||
    message.includes('network-request-failed') ||
    message.includes('failed to fetch') ||
    message.includes('network error')
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function verifyFirestoreConfigViaRest(): Promise<'valid' | 'invalid' | 'unreachable'> {
  if (typeof fetch !== 'function') return 'unreachable';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
    const projectId = encodeURIComponent(firebaseConfig.projectId);
    const key = encodeURIComponent(firebaseConfig.apiKey);
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/test/connection?key=${key}`,
      {
        method: 'GET',
        signal: controller?.signal,
      }
    );
    if (res.status === 200 || res.status === 403) {
      return 'valid';
    }
    if (res.status === 400 || res.status === 404) {
      return 'invalid';
    }
    return 'unreachable';
  } catch {
    return 'unreachable';
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      const restStatus = await verifyFirestoreConfigViaRest();
      if (restStatus === 'invalid') {
        console.error('Please check your Firebase configuration.');
        return;
      }
      if (restStatus === 'valid') {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        try {
          await getDocFromServer(doc(db, 'test', 'connection'));
        } catch {
          // Transient WebChannel stall while REST endpoint is healthy; will reconnect automatically.
        }
      }
    }
  }
}

void testConnection();
