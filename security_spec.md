# Security Specification — Coach & Trainee RBAC

## 1. Data Invariants
1. A user account (`/users/{userId}`) can only be created by the authenticated owner (`request.auth.uid == userId`) with verified email, and `accountType` (`"trainee"` | `"coach"`) is immutable after creation.
2. PII (`email`) is strictly isolated under `/users/{userId}/private/info` and is never readable by anyone except `userId == request.auth.uid`.
3. A coach can read `/trainee_progress/{traineeId}`, `/trainee_progress/{traineeId}/sessions/{sessionId}`, and write `/trainee_progress/{traineeId}/coach_notes/{noteId}` ONLY if the trainee's `/trainee_progress/{traineeId}.coachId == request.auth.uid`.
4. Coach-initiated updates to `/trainee_progress/{traineeId}` are strictly limited via `affectedKeys().hasOnly(['weeklyWorkoutGoal', 'updatedAt'])`.
5. All timestamps (`createdAt`, `updatedAt`) are strictly validated against `request.time` (serverTimestamp).
6. List queries on `/coach_codes` are disabled (`allow list: if false`) to prevent scraping coach codes; trainees resolve codes via single-document `get`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write on `/users/{uid}` -> DENIED.
2. Unverified email (`email_verified: false`) creating `/users/{uid}` -> DENIED.
3. Role escalation: trainee updating `/users/{uid}` to change `accountType: "coach"` -> DENIED.
4. Ghost/shadow field injection: adding `isAdmin: true` on `/users/{uid}` -> DENIED by `hasOnly`.
5. PII access: coach attempting `get` on linked trainee's `/users/{traineeId}/private/info` -> DENIED.
6. Snooping coach: unlinked coach reading `/trainee_progress/{otherTraineeId}` -> DENIED.
7. List scraping: `list` on `/coach_codes` -> DENIED.
8. List scraping: `list` on `/trainee_progress` without matching `coachId == auth.uid` or `traineeId == auth.uid` -> DENIED.
9. Poisoned document ID: creating `/trainee_progress/../../evil` or 1500-char ID -> DENIED by `isValidId`.
10. Client-forged timestamp: setting `createdAt` to past/future client time instead of `request.time` -> DENIED.
11. Coach tampering with trainee calories: linked coach updating `todayConsumedKcal` on `/trainee_progress/{traineeId}` -> DENIED by `affectedKeys().hasOnly(['weeklyWorkoutGoal', 'updatedAt'])`.
12. Trainee forging coach note: trainee creating doc in `/trainee_progress/{traineeId}/coach_notes/{noteId}` with `coachId != auth.uid` -> DENIED.
