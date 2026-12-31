/**
 * One-time admin script: backfill missing `payment_tx_locks` documents for
 * legacy `pending` and `approved` documents in `payment_requests`.
 *
 * Dry-run by default. Nothing is written unless `--apply` is passed.
 *
 * Usage:
 *   npx tsx scripts/backfill-payment-tx-locks.ts          # dry-run report only
 *   npx tsx scripts/backfill-payment-tx-locks.ts --apply  # create missing locks
 *
 * Credentials:
 *   Uses Application Default Credentials by default, or FIREBASE_SERVICE_ACCOUNT
 *   (raw JSON or base64-encoded JSON) if set in the environment.
 *   Project ID and Firestore Database ID default to firebase-applet-config.json
 *   and can be overridden with FIREBASE_PROJECT_ID / FIREBASE_DATABASE_ID.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type ServiceAccount,
} from 'firebase-admin/app';
import {
  FieldPath,
  getFirestore,
  Timestamp,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore';

type TransferPaymentMethod = 'binance' | 'shamcash';

interface AppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

interface CandidateRequest {
  requestId: string;
  uid: string;
  method: TransferPaymentMethod;
  txReference: string;
  txReferenceKey: string;
  lockId: string;
  status: 'pending' | 'approved';
  createdAt: Timestamp;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_REF_KEY_RE = /^[A-Z0-9]{4,80}$/;
const PAGE_SIZE = 200;
const BATCH_WRITE_LIMIT = 400;

function normalizeDigits(value: string): string {
  if (!value) return '';
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x0660 && code <= 0x0669) {
      out += String(code - 0x0660);
    } else if (code >= 0x06f0 && code <= 0x06f9) {
      out += String(code - 0x06f0);
    } else {
      out += value[i];
    }
  }
  return out;
}

function normalizeTxReferenceKey(raw: string): string {
  return normalizeDigits(raw)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function readAppletConfig(): AppletConfig {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as AppletConfig;
  } catch {
    return {};
  }
}

function parseServiceAccountEnv(): ServiceAccount | null {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT ?? '').trim();
  if (!raw) return null;
  const cleaned =
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
      ? raw.slice(1, -1).trim()
      : raw;
  const candidates = cleaned.startsWith('{')
    ? [cleaned]
    : [
        Buffer.from(
          cleaned.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'),
          'base64'
        )
          .toString('utf8')
          .trim(),
        cleaned,
      ];

  for (const candidate of candidates) {
    if (!candidate.startsWith('{')) continue;
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      const projectId =
        typeof parsed.project_id === 'string'
          ? parsed.project_id
          : typeof parsed.projectId === 'string'
          ? parsed.projectId
          : '';
      const clientEmail =
        typeof parsed.client_email === 'string'
          ? parsed.client_email
          : typeof parsed.clientEmail === 'string'
          ? parsed.clientEmail
          : '';
      const privateKey =
        typeof parsed.private_key === 'string'
          ? parsed.private_key.replace(/\\n/g, '\n')
          : typeof parsed.privateKey === 'string'
          ? parsed.privateKey.replace(/\\n/g, '\n')
          : '';
      if (projectId && clientEmail && privateKey) {
        return { projectId, clientEmail, privateKey };
      }
    } catch {
      // Try next candidate
    }
  }
  throw new Error('FIREBASE_SERVICE_ACCOUNT is set but could not be parsed.');
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const appletConfig = readAppletConfig();
  const serviceAccount = parseServiceAccountEnv();

  const projectId =
    (process.env.FIREBASE_PROJECT_ID ?? '').trim() ||
    (serviceAccount?.projectId ?? '').trim() ||
    (appletConfig.projectId ?? '').trim();
  const databaseId =
    (process.env.FIREBASE_DATABASE_ID ?? '').trim() ||
    (appletConfig.firestoreDatabaseId ?? '').trim();

  if (!projectId) {
    throw new Error(
      'Missing Firebase project ID. Set FIREBASE_PROJECT_ID or provide firebase-applet-config.json.'
    );
  }

  const app = getApps().length
    ? getApp()
    : initializeApp({
        credential: serviceAccount
          ? cert(serviceAccount)
          : applicationDefault(),
        projectId,
      });

  const db =
    databaseId && databaseId !== '(default)'
      ? getFirestore(app, databaseId)
      : getFirestore(app);

  console.log(
    `Mode: ${apply ? 'APPLY (writes enabled)' : 'DRY-RUN (no writes)'}`
  );
  console.log(`Project: ${projectId} | Database: ${databaseId || '(default)'}`);

  const invalid: Array<{ docId: string; reason: string }> = [];
  const grouped = new Map<string, CandidateRequest[]>();
  let totalScanned = 0;
  let lastDoc: QueryDocumentSnapshot | null = null;

  while (true) {
    let q = db
      .collection('payment_requests')
      .orderBy(FieldPath.documentId())
      .limit(PAGE_SIZE);

    if (lastDoc) {
      q = q.startAfter(lastDoc);
    }

    const snap = await q.get();
    if (snap.empty) break;

    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      const status = d.status;
      if (status !== 'pending' && status !== 'approved') {
        continue;
      }

      totalScanned += 1;
      const requestId =
        typeof d.requestId === 'string' && d.requestId.trim()
          ? d.requestId.trim()
          : docSnap.id;
      const uid = typeof d.uid === 'string' ? d.uid.trim() : '';
      const method = d.method;
      const txReference =
        typeof d.txReference === 'string' ? d.txReference : '';

      if (!VALID_ID_RE.test(requestId)) {
        invalid.push({ docId: docSnap.id, reason: 'invalid requestId' });
        continue;
      }
      if (!VALID_ID_RE.test(uid)) {
        invalid.push({ docId: docSnap.id, reason: 'invalid uid' });
        continue;
      }
      if (method !== 'binance' && method !== 'shamcash') {
        invalid.push({ docId: docSnap.id, reason: `invalid method: ${String(method)}` });
        continue;
      }

      const txReferenceKey = normalizeTxReferenceKey(txReference);
      if (!VALID_REF_KEY_RE.test(txReferenceKey)) {
        invalid.push({
          docId: docSnap.id,
          reason: `normalized txReference invalid (length=${txReferenceKey.length})`,
        });
        continue;
      }

      const lockId = `${method}_${txReferenceKey}`;
      if (!VALID_ID_RE.test(lockId)) {
        invalid.push({ docId: docSnap.id, reason: 'computed lockId invalid' });
        continue;
      }

      const createdAt =
        d.createdAt instanceof Timestamp ? d.createdAt : Timestamp.now();

      const entry: CandidateRequest = {
        requestId,
        uid,
        method,
        txReference,
        txReferenceKey,
        lockId,
        status,
        createdAt,
      };
      const list = grouped.get(lockId);
      if (list) {
        list.push(entry);
      } else {
        grouped.set(lockId, [entry]);
      }
    }

    lastDoc = snap.docs[snap.docs.length - 1];
    if (snap.docs.length < PAGE_SIZE) break;
  }

  const lockIds = [...grouped.keys()];
  const existingLocks = new Map<string, string>();
  for (let i = 0; i < lockIds.length; i += 200) {
    const chunk = lockIds.slice(i, i + 200);
    const refs = chunk.map((id) => db.collection('payment_tx_locks').doc(id));
    const snaps = refs.length > 0 ? await db.getAll(...refs) : [];
    for (const s of snaps) {
      if (s.exists) {
        existingLocks.set(s.id, String(s.data()?.requestId ?? ''));
      }
    }
  }

  const alreadyLocked: Array<{ lockId: string; requestId: string }> = [];
  const lockConflicts: Array<{
    lockId: string;
    existingRequestId: string;
    conflictingRequests: Array<{ requestId: string; status: string; uid: string }>;
  }> = [];
  const duplicateGroups: Array<{
    lockId: string;
    requests: Array<{ requestId: string; status: string; uid: string; txReference: string }>;
  }> = [];
  const toCreate: CandidateRequest[] = [];

  for (const [lockId, entries] of grouped.entries()) {
    const ownerRequestId = existingLocks.get(lockId);
    if (ownerRequestId !== undefined) {
      const matching = entries.filter((e) => e.requestId === ownerRequestId);
      const conflicting = entries.filter((e) => e.requestId !== ownerRequestId);
      for (const m of matching) {
        alreadyLocked.push({ lockId, requestId: m.requestId });
      }
      if (conflicting.length > 0) {
        lockConflicts.push({
          lockId,
          existingRequestId: ownerRequestId,
          conflictingRequests: conflicting.map((c) => ({
            requestId: c.requestId,
            status: c.status,
            uid: c.uid,
          })),
        });
      }
      continue;
    }

    if (entries.length > 1) {
      duplicateGroups.push({
        lockId,
        requests: entries.map((e) => ({
          requestId: e.requestId,
          status: e.status,
          uid: e.uid,
          txReference: e.txReference,
        })),
      });
      continue;
    }

    toCreate.push(entries[0]);
  }

  console.log('\n=== Backfill Summary ===');
  console.log(`Scanned (pending + approved): ${totalScanned}`);
  console.log(`Already locked (matching requestId): ${alreadyLocked.length}`);
  console.log(`Locks to create: ${toCreate.length}`);
  console.log(`Invalid / skipped requests: ${invalid.length}`);
  console.log(`Duplicate groups (skipped, manual review): ${duplicateGroups.length}`);
  console.log(`Existing lock conflicts (skipped, manual review): ${lockConflicts.length}`);

  if (invalid.length > 0) {
    console.log('\n--- Invalid Requests ---');
    for (const item of invalid) {
      console.log(`  - ${item.docId}: ${item.reason}`);
    }
  }

  if (duplicateGroups.length > 0) {
    console.log('\n--- Duplicate Groups (no lock created) ---');
    for (const group of duplicateGroups) {
      console.log(`  - ${group.lockId}:`);
      for (const r of group.requests) {
        console.log(`      * ${r.requestId} (status=${r.status}, uid=${r.uid}, txReference=${JSON.stringify(r.txReference)})`);
      }
    }
  }

  if (lockConflicts.length > 0) {
    console.log('\n--- Conflicts With Existing Locks ---');
    for (const conflict of lockConflicts) {
      console.log(`  - ${conflict.lockId} (existing owner=${conflict.existingRequestId}):`);
      for (const r of conflict.conflictingRequests) {
        console.log(`      * ${r.requestId} (status=${r.status}, uid=${r.uid})`);
      }
    }
  }

  if (!apply) {
    console.log('\nDry-run complete. Re-run with --apply to create the non-conflicting locks above.');
    return;
  }

  let createdCount = 0;
  for (let i = 0; i < toCreate.length; i += BATCH_WRITE_LIMIT) {
    const chunk = toCreate.slice(i, i + BATCH_WRITE_LIMIT);
    const batch = db.batch();
    for (const item of chunk) {
      const ref = db.collection('payment_tx_locks').doc(item.lockId);
      batch.create(ref, {
        lockId: item.lockId,
        method: item.method,
        txReferenceKey: item.txReferenceKey,
        requestId: item.requestId,
        uid: item.uid,
        createdAt: item.createdAt,
      });
    }
    await batch.commit();
    createdCount += chunk.length;
  }

  console.log(`\nCreated ${createdCount} lock document(s) in payment_tx_locks.`);
}

main().catch((err) => {
  console.error('[backfill-payment-tx-locks] Failed:', err);
  process.exitCode = 1;
});
