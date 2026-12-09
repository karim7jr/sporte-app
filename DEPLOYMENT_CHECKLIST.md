# Production Launch Checklist & Incident Rollback Runbook

## 1. Environment Separation & Secrets Management
- Keep all private credentials exclusively in server-side environment variables (Vercel Environment Variables / Cloud Run Secrets) and **never** prefix secrets with `VITE_`.
- Required / optional variables are documented in `.env.example`:
  - Server-only secrets: `GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `FREE_SUBSCRIPTION_CODES`, `STRIPE_PRICE_*`
  - Public client config: `VITE_STRIPE_*`, `VITE_ADSENSE_*`, `VITE_ANDROID_APK_URL`, `VITE_SUPPORT_*`
  - Security & runtime: `NODE_ENV=production`, `APP_URL`, `ALLOWED_ORIGINS` (exact production origins, no wildcards)
- Verify no private keys exist in source before release via `npm run preflight`.

## 2. Production Mode, CSP & HTTPS Enforcement
- `vite.config.ts` sets `build.sourcemap = false` so source maps are never exposed publicly.
- `server.ts` enforces:
  - `app.disable('x-powered-by')` and `app.set('trust proxy', 1)`
  - Automatic HTTP -> HTTPS `308` redirect on non-local production hosts
  - Security headers (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`)
  - Production error masking (`publicErrorMessage`) so internal stack traces never reach clients.
- `vercel.json` enforces HSTS, `Content-Security-Policy` (hash-verified pre-paint script, no `unsafe-inline` script execution), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on `/api/*`.

## 3. Authentication, Authorization & Server Validation
- **Firestore Security Rules (`firestore.rules`)**: Enforces verified Google Sign-In (`isSignedIn() && isEmailVerified()`), owner isolation (`/users/{uid}/private/info`), read-only server-written `/users/{uid}/subscription/current` & `/users/{uid}/usage/*`, 10-char minimum gift/free codes, immutable `accountType`, strict field allowlists (`hasAll`/`hasOnly`/`affectedKeys().hasOnly()`), and admin gating. Always lint (`npm run lint:rules`) before deploying rules.
- **API Endpoints (`api/*` & `server.ts`)**:
  - Firebase ID Token Bearer verification via `firebase-admin` on all `/api/payments/*` (except signature-verified `/api/payments/webhook`), `/api/assistant/chat`, and `/api/account/cleanup`.
  - Exact origin allowlist CORS (no wildcard `*.vercel.app` / `*.run.app`) and missing-Origin rejection on unauthenticated state-changing requests.
  - Stripe webhook signature verification (`STRIPE_WEBHOOK_SECRET`) handling `checkout.session.completed`, `invoice.paid`, and `customer.subscription.deleted`.
  - Distributed sliding-window rate limiting via Upstash Redis (`@upstash/ratelimit`) with 15-min lockout after repeated invalid promo codes and per-UID daily AI quotas (`30/day` Free, `200/day` Pro).

## 4. Database & Client Storage Backups Before Migrations
### A. Cloud Firestore Backup (Run BEFORE any schema or rules migration)
```bash
# Export entire database to GCS backup bucket before deploying schema/rules changes
gcloud firestore export "gs://serious-ability-5drm3-backups/pre-migration-$(date -u +%Y%m%dT%H%M%SZ)" \
  --project=serious-ability-5drm3 \
  --database=ai-studio-qowafitsmartfitn-35b73b85-404f-4ddb-b24d-08cab6be018c
```
Enable Firestore Point-in-Time Recovery (PITR) on the database for 7-day per-minute restore capability.

### B. Client Storage Pre-Migration Snapshot
- `src/storage/fitnessStore.ts` tracks `schemaVersion` (`CURRENT_SCHEMA_VERSION = 2`) and automatically writes an immutable pre-migration snapshot (`strength_fitness_app_data_backup_pre_migration`) before upgrading stored local data, with `restorePreMigrationBackup()` and `exportStorageBackupJson()` recovery helpers.

## 5. Error Logging & Health Monitoring
- **Health Check Endpoint**: `GET /api/health` returns service readiness (`status`, `version`, `environment`, `uptimeSec`, `checks.distReady`, `checks.firebaseConfigValid`, `checks.geminiConfigured`, `checks.stripeConfigured`). Point UptimeRobot / Vercel Monitoring here (every 1-5 min).
- **Client & Server Telemetry**:
  - `api/_lib/logger.ts` emits structured JSON logs (`INFO`/`WARNING`/`ERROR`) with automatic redaction of tokens, emails, promo codes, and API keys.
  - `ErrorBoundary` and deferred `src/utils/errorReporter.ts` report runtime crashes and unhandled rejections to `POST /api/monitoring/error` (rate-limited and deduplicated).

## 6. Instant Rollback Plan
1. **Vercel Instant Rollback (Frontend + Serverless APIs, < 30s)**:
   ```bash
   vercel ls --prod
   vercel rollback <previous-deployment-url>
   ```
   Or promote the previous healthy deployment in Vercel Dashboard -> Deployments -> Instant Rollback.
2. **Cloud Run Traffic Rollback (Express Container)**:
   ```bash
   gcloud run revisions list --service=<service-name> --region=europe-west3
   gcloud run services update-traffic <service-name> --region=europe-west3 --to-revisions=<previous-healthy-revision>=100
   ```
3. **Git + Firestore Rules Rollback**:
   ```bash
   git revert <bad-commit-sha> --no-edit && git push origin main
   firebase deploy --only firestore:rules
   ```
4. **Firestore Data Restore (from Pre-Migration Export)**:
   ```bash
   gcloud firestore import "gs://serious-ability-5drm3-backups/<pre-migration-folder>" \
     --project=serious-ability-5drm3 \
     --database=ai-studio-qowafitsmartfitn-35b73b85-404f-4ddb-b24d-08cab6be018c
   ```
