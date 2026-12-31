import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { app, auth, googleProvider } from './firebaseAuth';

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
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
export { app, auth, googleProvider };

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
  authInfo?: {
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
  const isProd = typeof import.meta !== 'undefined' && Boolean(import.meta.env?.PROD);
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    ...(isProd
      ? {}
      : {
          authInfo: {
            userId: auth.currentUser?.uid,
            emailVerified: auth.currentUser?.emailVerified,
            isAnonymous: auth.currentUser?.isAnonymous,
          },
        }),
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  const connectionDoc = doc(db, 'test', 'connection');
  try {
    await getDocFromServer(connectionDoc);
  } catch (firstError) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    const firstMsg =
      firstError instanceof Error ? firstError.message.toLowerCase() : '';
    if (firstMsg.includes('client is offline') || firstMsg.includes('unavailable')) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return;
      }
      try {
        await getDocFromServer(connectionDoc);
        return;
      } catch (retryError) {
        if (
          !import.meta.env.PROD &&
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          console.error('Please check your Firebase configuration.');
        }
        return;
      }
    }
    if (
      !import.meta.env.PROD &&
      firstError instanceof Error &&
      firstError.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
