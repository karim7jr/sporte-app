# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Open Wildcard CORS & Unbounded Requests | `api/_lib/http.ts`, `server.ts` | 1 | All `/api/*` endpoints returned `Access-Control-Allow-Origin: *`, lacked rate limiting, and parsed unlimited JSON text on serverless routes. | High | Fixed | Replaced `*` with validated trusted-origin CORS, enforced 128 KB JSON cap, prototype/operator key stripping, and per-IP sliding-window rate limits. |
| Missing HTTPS Redirect & Security Headers | `server.ts`, `vercel.json` | 1 | Production responses lacked HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, and HTTP-to-HTTPS redirect enforcement. | High | Fixed | Added Express `trust proxy`, `x-powered-by` removal, `308` HTTPS enforcement in production, and global security headers in both `server.ts` and `vercel.json`. |
| Hardcoded CI Keystore Fallback Password | `.github/workflows/build-android-apk.yml` | 44 | Workflow contained literal fallback passwords (`strengthfit2026`) for Android release signing. | Medium | Fixed | Required GitHub Secrets whenever `ANDROID_KEYSTORE_BASE64` is set and generated masked ephemeral random passwords for non-secret test builds. |
| Raw Internal Error & Stack Exposure | `api/*.ts`, `server.ts`, `src/components/ErrorBoundary.tsx` | 1 | `500` responses returned raw `err.message` strings and `ErrorBoundary` printed raw errors in production UI. | Medium | Fixed | Masked internal errors behind `publicErrorMessage` in production, enabled `build.sourcemap = false`, and logged structured JSON diagnostics server-side. |
| Promo Code Timing Comparison & Base URL Spoofing | `api/_lib/backendCore.ts` | 420 | Promo comparison used direct `Set.has()` lookup and `resolveSafeBaseUrl` honored forwarded `http` schemes on non-local hosts. | Medium | Fixed | Added `crypto.timingSafeEqual` promo verification, CRLF/control-char stripping on support tickets, and forced `https://` on non-localhost checkout redirects. |
| Client Error Monitoring & Pre-Migration Backups | `api/monitoring/error.ts`, `src/utils/errorReporter.ts`, `src/storage/fitnessStore.ts` | 1 | No centralized runtime crash reporting or automatic pre-migration snapshot backup existed before schema upgrades. | Medium | Fixed | Added sanitized `/api/monitoring/error` intake, global `ErrorBoundary` + idle crash telemetry, and automatic pre-migration storage snapshots. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Secrets Separation | `.env.example`, `.gitignore`, `api/_lib/backendCore.ts` | Private API keys (`GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, `FREE_SUBSCRIPTION_CODES`) exist solely in server `process.env` and are ignored from Git. |
| Firestore Access Control | `firestore.rules`, `firebase-blueprint.json` | Verified email authentication, isolated PII (`/users/{uid}/private/info`), strict schema/type validation, and ESLint security rules check pass with 0 findings. |
| Health & Readiness | `api/health.ts`, `server.ts` | `/api/health` exposes non-sensitive runtime readiness checks without leaking secrets or keys. |

## PoC Verification

### Untrusted Cross-Origin Request & Oversized Payload on API
| Field | Value |
|---|---|
| Issue Type | Permissive CORS / Unbounded Request Body |
| Impact | High |
| Affected File | `api/_lib/http.ts` |
| Test Scenario | `POST /api/assistant/chat` sent with `Origin: https://evil.example` and/or a 250 KB JSON body containing `__proto__` / `$gt` keys |

#### How It Was Fixed
Every `/api/*` endpoint now runs `enforceApiSecurity` and `readJsonBody` before executing business logic.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `/api/assistant/chat` `POST` handler | Calls `enforceApiSecurity(request, 'assistant_chat', 20)` |
| 2 | `isTrustedOrigin('https://evil.example', host)` evaluates host, `APP_URL`, `ALLOWED_ORIGINS`, and `.run.app`/`.vercel.app` allowlists | Returns `403 ORIGIN_NOT_ALLOWED` |
| 3 | For trusted origins sending >128 KB JSON, `readJsonBody` checks byte length (`MAX_JSON_BODY_BYTES`) | Returns `413 PAYLOAD_TOO_LARGE` |
| 4 | Valid-sized JSON passes through `sanitizePlainJsonObject` removing `__proto__`, `constructor`, `prototype`, and `$*` keys | **Handled Safely** |

### Production HTTP Downgrade & Error Stack Leakage
| Field | Value |
|---|---|
| Issue Type | Missing HTTPS Redirect & Internal Error Exposure |
| Impact | High |
| Affected File | `server.ts`, `vercel.json` |
| Test Scenario | Production HTTP request (`X-Forwarded-Proto: http`, `Host: app.example.com`) and unexpected `500` server error |

#### How It Was Fixed
Added Express production HTTPS redirect middleware, global HSTS headers, and `publicErrorMessage()` masking.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-local `http` request hits `server.ts` security middleware when `IS_PROD` is true | Redirects `308` to `https://app.example.com/...` |
| 2 | Responses include `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy` | HTTPS & MIME hardening enforced |
| 3 | Unhandled server exception enters `logError` + `publicErrorMessage` | Internal error logged server-side; client receives safe generic message (`500`) | **Handled Safely** |
