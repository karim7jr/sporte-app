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

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 8 },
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
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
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
    if (res.status === 400) {
      return 'invalid';
    }
    if (res.status === 404) {
      const bodyText = (await res.text().catch(() => '')).toLowerCase();
      if (bodyText.includes('database') || bodyText.includes('project')) {
        return 'invalid';
      }
      return 'valid';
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
  const restStatus = await verifyFirestoreConfigViaRest();
  if (restStatus === 'invalid') {
    console.error('Please check your Firebase configuration.');
    return;
  }
  if (restStatus === 'unreachable') {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn(
        'Firestore real-time stream is currently delayed; operating in local mode until connection recovers.'
      );
    }
  }
}

void testConnection();
