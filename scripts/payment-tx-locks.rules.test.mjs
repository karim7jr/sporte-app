import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const rulesUnitTestingPath = require.resolve('@firebase/rules-unit-testing');
const rulesRequire = createRequire(rulesUnitTestingPath);
const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} = require(rulesUnitTestingPath);
const {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
  writeBatch,
} = rulesRequire('firebase/firestore');

const PROJECT_ID = 'demo-payment-tx-locks';
const RULES_PATH = path.resolve(__dirname, '../firestore.rules');
const ADMIN_UID = 'admin-uid-001';
const ADMIN_EMAIL = 'abdulkarimkhatib042@gmail.com';
const USER_A_UID = 'user-a-uid-001';
const USER_A_EMAIL = 'user-a@example.com';
const USER_B_UID = 'user-b-uid-002';
const USER_B_EMAIL = 'user-b@example.com';

function normalizeTxRefKey(raw) {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function makeRequestAndLockData({
  requestId,
  uid,
  email,
  displayName = 'Test Athlete',
  method = 'binance',
  txReference = 'AB-12 CD-34',
  planTier = 'pro_monthly',
  amountUsd = 2.99,
}) {
  const txReferenceKey = normalizeTxRefKey(txReference);
  const txLockId = `${method}_${txReferenceKey}`;
  return {
    txReferenceKey,
    txLockId,
    requestData: {
      requestId,
      uid,
      userDisplayName: displayName,
      userEmail: email,
      planTier,
      method,
      amountUsd,
      promoCode: '',
      txReference,
      txLockId,
      senderContact: '@test_sender',
      note: 'test transfer',
      status: 'pending',
      adminNote: '',
      receiptId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    lockData: {
      lockId: txLockId,
      method,
      txReferenceKey,
      requestId,
      uid,
      createdAt: serverTimestamp(),
    },
  };
}

function commitCreateRequestWithLock(db, opts) {
  const { txLockId, requestData, lockData } = makeRequestAndLockData(opts);
  const batch = writeBatch(db);
  batch.set(doc(db, 'payment_requests', opts.requestId), requestData);
  batch.set(doc(db, 'payment_tx_locks', txLockId), lockData);
  return { txLockId, promise: batch.commit() };
}

/** @type {import('@firebase/rules-unit-testing').RulesTestEnvironment} */
let testEnv;

function userDb(uid, email, emailVerified = true) {
  return testEnv
    .authenticatedContext(uid, { email, email_verified: emailVerified })
    .firestore();
}

function adminDb() {
  return userDb(ADMIN_UID, ADMIN_EMAIL, true);
}

async function lockExists(lockId) {
  let exists = false;
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const snap = await getDoc(doc(ctx.firestore(), 'payment_tx_locks', lockId));
    exists = snap.exists();
  });
  return exists;
}

async function requestStatus(requestId) {
  let status = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const snap = await getDoc(
      doc(ctx.firestore(), 'payment_requests', requestId)
    );
    status = snap.exists() ? snap.data()?.status ?? null : null;
  });
  return status;
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

describe('Firestore payment_tx_locks security rules', () => {
  it('1. Rejects a second request with the same method and reference (exact, casing, spaces, dashes)', async () => {
    const dbA = userDb(USER_A_UID, USER_A_EMAIL);
    const dbB = userDb(USER_B_UID, USER_B_EMAIL);

    const first = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_REQ_1',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'binance',
      txReference: 'AB-12 CD-34',
    });
    await assertSucceeds(first.promise);
    assert.equal(first.txLockId, 'binance_AB12CD34');
    assert.equal(await lockExists(first.txLockId), true);

    // 1a. Exact duplicate (same user)
    await assertFails(
      commitCreateRequestWithLock(dbA, {
        requestId: 'PAY_REQ_DUP_EXACT',
        uid: USER_A_UID,
        email: USER_A_EMAIL,
        method: 'binance',
        txReference: 'AB-12 CD-34',
      }).promise
    );

    // 1b. Different casing
    await assertFails(
      commitCreateRequestWithLock(dbA, {
        requestId: 'PAY_REQ_DUP_CASE',
        uid: USER_A_UID,
        email: USER_A_EMAIL,
        method: 'binance',
        txReference: 'ab-12 cd-34',
      }).promise
    );

    // 1c. Different spaces
    await assertFails(
      commitCreateRequestWithLock(dbA, {
        requestId: 'PAY_REQ_DUP_SPACES',
        uid: USER_A_UID,
        email: USER_A_EMAIL,
        method: 'binance',
        txReference: '   AB   12   CD   34   ',
      }).promise
    );

    // 1d. Different dashes
    await assertFails(
      commitCreateRequestWithLock(dbA, {
        requestId: 'PAY_REQ_DUP_DASHES',
        uid: USER_A_UID,
        email: USER_A_EMAIL,
        method: 'binance',
        txReference: 'a-b-1-2-c-d-3-4',
      }).promise
    );

    // 1e. Combined casing + spaces + dashes by another user
    await assertFails(
      commitCreateRequestWithLock(dbB, {
        requestId: 'PAY_REQ_DUP_OTHER_USER',
        uid: USER_B_UID,
        email: USER_B_EMAIL,
        method: 'binance',
        txReference: ' a-b 1-2 c-d 3-4 ',
      }).promise
    );

    // 1f. Same normalized reference on a DIFFERENT payment method is allowed
    const otherMethod = commitCreateRequestWithLock(dbB, {
      requestId: 'PAY_REQ_OTHER_METHOD',
      uid: USER_B_UID,
      email: USER_B_EMAIL,
      method: 'shamcash',
      txReference: 'ab-12 cd-34',
    });
    await assertSucceeds(otherMethod.promise);
    assert.equal(otherMethod.txLockId, 'shamcash_AB12CD34');
  });

  it('2. Cancelling a pending request releases the lock and prevents orphaned locks or requests', async () => {
    const dbA = userDb(USER_A_UID, USER_A_EMAIL);
    const created = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_CANCEL_1',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'binance',
      txReference: 'TX-9001-ZZ',
    });
    await assertSucceeds(created.promise);
    assert.equal(await lockExists(created.txLockId), true);

    // Cannot delete only the request while leaving the lock behind
    await assertFails(deleteDoc(doc(dbA, 'payment_requests', 'PAY_CANCEL_1')));

    // Cannot delete only the lock while keeping the pending request
    await assertFails(
      deleteDoc(doc(dbA, 'payment_tx_locks', created.txLockId))
    );

    // Batched cancel (request + lock) succeeds and releases the lock
    const cancelBatch = writeBatch(dbA);
    cancelBatch.delete(doc(dbA, 'payment_requests', 'PAY_CANCEL_1'));
    cancelBatch.delete(doc(dbA, 'payment_tx_locks', created.txLockId));
    await assertSucceeds(cancelBatch.commit());

    assert.equal(await requestStatus('PAY_CANCEL_1'), null);
    assert.equal(await lockExists(created.txLockId), false);

    // Reference can be reused after cancellation
    const reused = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_CANCEL_REUSED',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'binance',
      txReference: 'tx 9001 zz',
    });
    await assertSucceeds(reused.promise);
    assert.equal(await lockExists(created.txLockId), true);
  });

  it('3. Admin rejection releases the lock (in batch) and the reference can be used again', async () => {
    const dbA = userDb(USER_A_UID, USER_A_EMAIL);
    const dbAdmin = adminDb();

    const created = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_REJ_1',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'shamcash',
      txReference: 'SC-7788-AB',
    });
    await assertSucceeds(created.promise);
    assert.equal(await lockExists(created.txLockId), true);

    // Mirrors reviewAdminPaymentRequest(..., 'rejected') in supportAndGiftsService.ts
    const rejectBatch = writeBatch(dbAdmin);
    rejectBatch.update(doc(dbAdmin, 'payment_requests', 'PAY_REJ_1'), {
      status: 'rejected',
      adminNote: 'Transfer not found',
      receiptId: '',
      updatedAt: serverTimestamp(),
    });
    rejectBatch.delete(doc(dbAdmin, 'payment_tx_locks', created.txLockId));
    await assertSucceeds(rejectBatch.commit());

    assert.equal(await requestStatus('PAY_REJ_1'), 'rejected');
    assert.equal(await lockExists(created.txLockId), false);

    // Same reference (different casing/spaces/dashes) can be used again
    const reused = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_REJ_REUSED',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'shamcash',
      txReference: ' sc 7788 a-b ',
    });
    await assertSucceeds(reused.promise);
    assert.equal(await lockExists(created.txLockId), true);
  });

  it('3b. Checks whether firestore.rules enforces lock deletion on admin reject without batch delete', async () => {
    const dbA = userDb(USER_A_UID, USER_A_EMAIL);
    const dbAdmin = adminDb();

    const created = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_REJ_NO_DEL',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'binance',
      txReference: 'BN-5544-XY',
    });
    await assertSucceeds(created.promise);

    // Rejecting request status ONLY (without deleting the lock in the batch)
    await assertFails(
      updateDoc(doc(dbAdmin, 'payment_requests', 'PAY_REJ_NO_DEL'), {
        status: 'rejected',
        adminNote: 'Missing lock delete',
        receiptId: '',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('4. A normal user cannot read, modify, or delete another user lock (and nobody can update locks)', async () => {
    const dbA = userDb(USER_A_UID, USER_A_EMAIL);
    const dbB = userDb(USER_B_UID, USER_B_EMAIL);
    const dbAdmin = adminDb();

    const created = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_OWN_1',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'binance',
      txReference: 'LOCK-PRIV-12',
    });
    await assertSucceeds(created.promise);
    const lockId = created.txLockId;

    // Another user cannot get or list locks
    await assertFails(getDoc(doc(dbB, 'payment_tx_locks', lockId)));
    await assertFails(getDocs(collection(dbB, 'payment_tx_locks')));

    // Another user cannot update the lock
    await assertFails(
      updateDoc(doc(dbB, 'payment_tx_locks', lockId), {
        uid: USER_B_UID,
        requestId: 'FAKE_REQ',
      })
    );

    // Another user cannot delete the lock directly
    await assertFails(deleteDoc(doc(dbB, 'payment_tx_locks', lockId)));

    // Another user cannot delete victim request + lock in a batch
    const stealBatch = writeBatch(dbB);
    stealBatch.delete(doc(dbB, 'payment_requests', 'PAY_OWN_1'));
    stealBatch.delete(doc(dbB, 'payment_tx_locks', lockId));
    await assertFails(stealBatch.commit());

    // Owner cannot update their own lock
    await assertFails(
      updateDoc(doc(dbA, 'payment_tx_locks', lockId), {
        requestId: 'OTHER_REQ',
      })
    );

    // Even admin cannot update a lock (allow update: if false)
    await assertFails(
      updateDoc(doc(dbAdmin, 'payment_tx_locks', lockId), {
        requestId: 'OTHER_REQ',
      })
    );

    assert.equal(await lockExists(lockId), true);
  });

  it('5. An approved request keeps its lock and blocks deletion or reuse', async () => {
    const dbA = userDb(USER_A_UID, USER_A_EMAIL);
    const dbB = userDb(USER_B_UID, USER_B_EMAIL);
    const dbAdmin = adminDb();

    const created = commitCreateRequestWithLock(dbA, {
      requestId: 'PAY_APP_1',
      uid: USER_A_UID,
      email: USER_A_EMAIL,
      method: 'binance',
      txReference: 'APPR-2026-99',
    });
    await assertSucceeds(created.promise);
    const lockId = created.txLockId;

    // Admin approves request (does not delete lock)
    await assertSucceeds(
      updateDoc(doc(dbAdmin, 'payment_requests', 'PAY_APP_1'), {
        status: 'approved',
        adminNote: 'Verified',
        receiptId: 'BN-PAYAPP1',
        updatedAt: serverTimestamp(),
      })
    );
    assert.equal(await requestStatus('PAY_APP_1'), 'approved');
    assert.equal(await lockExists(lockId), true);

    // Owner cannot delete the lock alone
    await assertFails(deleteDoc(doc(dbA, 'payment_tx_locks', lockId)));

    // Owner cannot delete the approved request alone
    await assertFails(deleteDoc(doc(dbA, 'payment_requests', 'PAY_APP_1')));

    // Owner cannot delete the approved request + lock in a batch
    const cancelApprovedBatch = writeBatch(dbA);
    cancelApprovedBatch.delete(doc(dbA, 'payment_requests', 'PAY_APP_1'));
    cancelApprovedBatch.delete(doc(dbA, 'payment_tx_locks', lockId));
    await assertFails(cancelApprovedBatch.commit());

    // Reference remains locked against reuse by owner or another user
    await assertFails(
      commitCreateRequestWithLock(dbA, {
        requestId: 'PAY_APP_DUP_A',
        uid: USER_A_UID,
        email: USER_A_EMAIL,
        method: 'binance',
        txReference: 'appr 2026 99',
      }).promise
    );
    await assertFails(
      commitCreateRequestWithLock(dbB, {
        requestId: 'PAY_APP_DUP_B',
        uid: USER_B_UID,
        email: USER_B_EMAIL,
        method: 'binance',
        txReference: 'a-p-p-r-2026-99',
      }).promise
    );

    assert.equal(await lockExists(lockId), true);
  });
});
