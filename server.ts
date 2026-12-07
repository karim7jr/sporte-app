import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createCheckoutSessionPayload,
  createSupportTicketPayload,
  generateAssistantChatPayload,
  getApkStatusPayload,
  getAppVersionPayload,
  getPaymentsConfigPayload,
  resolveSafeBaseUrl,
  validatePromoPayload,
  verifyStripeSessionPayload,
} from './api/_lib/backendCore.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function resolveListenPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  for (const arg of process.argv) {
    if (arg.startsWith('--port=')) {
      const cliPort = Number(arg.slice('--port='.length));
      if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
    }
  }
  const envPort = Number(process.env.PORT);
  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}
const PORT = resolveListenPort();
const distDir = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const isExplicitDev =
  process.env.npm_lifecycle_event === 'dev' ||
  process.env.NODE_ENV === 'development' ||
  process.execArgv.some((arg) => arg.includes('tsx'));
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (!isExplicitDev &&
    (Boolean(process.env.K_SERVICE) ||
      Boolean(process.env.K_REVISION) ||
      fs.existsSync(distIndexPath)));

function readFirebaseAuthDomain(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        authDomain?: string;
      };
      if (parsed.authDomain && /^[a-z0-9.-]+$/i.test(parsed.authDomain)) {
        return parsed.authDomain;
      }
    }
  } catch {
    // Fallback below
  }
  return 'serious-ability-5drm3.firebaseapp.com';
}

async function startServer() {
  const app = express();
  const firebaseAuthDomain = readFirebaseAuthDomain();

  // Reverse-proxy Firebase Auth helper endpoints on the same origin so
  // signInWithRedirect & auth iframes work under 3rd-party storage partitioning
  // (Chrome Android WebAPK, mobile browsers, and Safari).
  app.use(['/__/auth', '/__/firebase'], async (req, res) => {
    try {
      const targetUrl = `https://${firebaseAuthDomain}${req.originalUrl}`;
      const forwardHeaders = new Headers();
      for (const headerName of [
        'accept',
        'accept-language',
        'content-type',
        'cookie',
        'user-agent',
      ]) {
        const val = req.headers[headerName];
        if (typeof val === 'string' && val.length > 0) {
          forwardHeaders.set(headerName, val);
        }
      }
      forwardHeaders.set('host', firebaseAuthDomain);

      let bodyBuffer: Buffer | undefined;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        if (chunks.length > 0) {
          bodyBuffer = Buffer.concat(chunks);
        }
      }

      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers: forwardHeaders,
        body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
        redirect: 'manual',
      });

      const reqHost = req.get('host');
      const reqProto =
        (typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto'].split(',')[0].trim()
          : req.protocol) || 'https';

      upstream.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (
          lower === 'content-encoding' ||
          lower === 'content-length' ||
          lower === 'transfer-encoding' ||
          lower === 'connection' ||
          lower === 'set-cookie' ||
          lower === 'alt-svc'
        ) {
          return;
        }
        if (
          lower === 'location' &&
          reqHost &&
          value.startsWith(`https://${firebaseAuthDomain}/__/`)
        ) {
          const rewritten = value.replace(
            `https://${firebaseAuthDomain}`,
            `${reqProto}://${reqHost}`
          );
          res.setHeader('location', rewritten);
          return;
        }
        res.setHeader(key, value);
      });

      const getSetCookie = (
        upstream.headers as unknown as { getSetCookie?: () => string[] }
      ).getSetCookie;
      if (typeof getSetCookie === 'function') {
        const cookies = getSetCookie
          .call(upstream.headers)
          .map((c) => c.replace(/;\s*Domain=[^;]+/gi, ''));
        if (cookies.length > 0) {
          res.setHeader('set-cookie', cookies);
        }
      }

      res.status(upstream.status);
      const payload = Buffer.from(await upstream.arrayBuffer());
      res.send(payload);
    } catch {
      res.status(502).type('text/plain').send('Auth proxy unavailable.');
    }
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const assetLinksPath = path.resolve(
      __dirname,
      'public/.well-known/assetlinks.json'
    );
    type AssetLinkStatement = {
      relation?: string[];
      target?: {
        namespace?: string;
        package_name?: string;
        sha256_cert_fingerprints?: string[];
      };
    };

    let statements: AssetLinkStatement[] = [];
    try {
      if (fs.existsSync(assetLinksPath)) {
        const parsed = JSON.parse(fs.readFileSync(assetLinksPath, 'utf8'));
        if (Array.isArray(parsed)) {
          statements = parsed as AssetLinkStatement[];
        }
      }
    } catch {
      statements = [];
    }

    const extraFingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS ?? '')
      .split(/[\s,;]+/)
      .map((fp) => fp.trim().toUpperCase())
      .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));

    if (extraFingerprints.length > 0) {
      let matchedPrimary = false;
      statements = statements.map((entry) => {
        if (entry?.target?.package_name === 'com.strengthandfitness.app') {
          matchedPrimary = true;
          const merged = Array.from(
            new Set([
              ...(entry.target.sha256_cert_fingerprints ?? []),
              ...extraFingerprints,
            ])
          );
          return {
            ...entry,
            target: {
              ...entry.target,
              sha256_cert_fingerprints: merged,
            },
          };
        }
        return entry;
      });
      if (!matchedPrimary) {
        statements.unshift({
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'com.strengthandfitness.app',
            sha256_cert_fingerprints: extraFingerprints,
          },
        });
      }
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(statements);
  });

  app.get('/api/health', (_req, res) => {
    try {
      const geminiConfigured = Boolean(
        process.env.GEMINI_API_KEY?.trim() &&
          process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      );
      const stripeConfigured = Boolean(
        process.env.STRIPE_SECRET_KEY?.trim().startsWith('sk_')
      );
      res.json({
        ok: true,
        env: {
          GEMINI_API_KEY: geminiConfigured,
          STRIPE_SECRET_KEY: stripeConfigured,
        },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        errorCode: 'INTERNAL_ERROR',
        error: err instanceof Error ? err.message : 'Health check failed.',
      });
    }
  });

  app.get('/api/apk-status', (_req, res) => {
    try {
      res.json(getApkStatusPayload(__dirname));
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: err instanceof Error ? err.message : 'Unable to check APK status.',
      });
    }
  });

  app.get('/api/app-version', (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json(getAppVersionPayload(__dirname));
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error ? err.message : 'Unable to retrieve app version.',
      });
    }
  });

  app.get('/api/payments/config', (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json(getPaymentsConfigPayload());
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to load payment configuration.',
      });
    }
  });

  app.post('/api/payments/validate-promo', (req, res) => {
    try {
      const result = validatePromoPayload(req.body);
      res.status(result.status).json(result.body);
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error ? err.message : 'Unable to validate promo code.',
      });
    }
  });

  app.post('/api/payments/create-checkout-session', async (req, res) => {
    try {
      const protoHeader = req.headers['x-forwarded-proto'];
      const baseUrl = resolveSafeBaseUrl(
        req.get('host'),
        typeof protoHeader === 'string' ? protoHeader : req.protocol,
        PORT
      );
      const result = await createCheckoutSessionPayload(req.body, baseUrl);
      res.status(result.status).json(result.body);
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to create checkout session.',
      });
    }
  });

  app.post('/api/support/ticket', (req, res) => {
    try {
      const result = createSupportTicketPayload(req.body);
      res.status(result.status).json(result.body);
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error ? err.message : 'Unable to create support ticket.',
      });
    }
  });

  app.post('/api/payments/verify-session', async (req, res) => {
    try {
      const result = await verifyStripeSessionPayload(req.body);
      res.status(result.status).json(result.body);
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unable to verify payment session.',
      });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const result = await generateAssistantChatPayload(req.body);
      res.status(result.status).json(result.body);
    } catch (err) {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'Unexpected server error while contacting Smart Assistant.',
      });
    }
  });

  // Catch-all for unmatched /api/* routes so Express/Vite never return HTML on API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // JSON error handler for malformed JSON bodies or unexpected errors on /api/*
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!req.path.startsWith('/api')) {
        next(err);
        return;
      }
      if (res.headersSent) {
        next(err);
        return;
      }
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const safeStatus = status >= 400 && status < 600 ? status : 500;
      const message =
        safeStatus === 400 || err instanceof SyntaxError
          ? 'Invalid JSON request payload.'
          : 'Unexpected server error while processing API request.';
      res.status(safeStatus).json({ error: message });
    }
  );

  // Always serve signed APK download with proper filename header, or 404 if absent
  app.get(
    ['/downloads/Strength-and-fitness.apk', '/downloads/AzmFit.apk'],
    (_req, res) => {
      const candidates = [
        path.resolve(__dirname, 'public/downloads/Strength-and-fitness.apk'),
        path.resolve(__dirname, 'dist/downloads/Strength-and-fitness.apk'),
      ];
      const targetPath = candidates.find((p) => fs.existsSync(p)) ?? null;

      if (!targetPath) {
        res.status(404).type('text/plain').send('APK package not found.');
        return;
      }

      const stat = fs.statSync(targetPath);
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Strength-and-fitness.apk"'
      );
      fs.createReadStream(targetPath).pipe(res);
    }
  );

  let useViteDev = !IS_PROD;
  if (useViteDev) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      useViteDev = false;
    }
  }

  if (!useViteDev) {
    app.use(
      express.static(distDir, {
        index: false,
        dotfiles: 'allow',
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/') && !normalized.includes('/assets/aistudio/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(webp|png|jpg|jpeg|svg|ico|woff2)$/i.test(normalized)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=2592000, stale-while-revalidate=86400'
            );
          } else if (/(sw\.js|manifest\.webmanifest|\.html)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (/(sitemap\.xml|robots\.txt)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
    let cachedIndexHtml: string | null = null;
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (!fs.existsSync(distIndexPath)) {
        res.status(503).type('text/plain').send('Application build not ready.');
        return;
      }
      if (!cachedIndexHtml) {
        cachedIndexHtml = fs.readFileSync(distIndexPath, 'utf8');
      }
      const protoHeader = req.headers['x-forwarded-proto'];
      const baseUrl = resolveSafeBaseUrl(
        req.get('host'),
        typeof protoHeader === 'string' ? protoHeader : req.protocol,
        PORT
      );
      const safePath = req.path.replace(/[^a-zA-Z0-9/._-]/g, '') || '/';
      const pageUrl = `${baseUrl}${safePath.startsWith('/') ? safePath : `/${safePath}`}`;
      const defaultOrigin =
        'https://ais-pre-7e2sgssjjkgmcy7cowr4ne-708842245069.europe-west3.run.app';
      const htmlWithAbsMeta = cachedIndexHtml
        .replace(`<link rel="canonical" href="${defaultOrigin}/"`, `<link rel="canonical" href="${pageUrl}"`)
        .replace(`property="og:url" content="${defaultOrigin}/"`, `property="og:url" content="${pageUrl}"`)
        .replace(`name="twitter:url" content="${defaultOrigin}/"`, `name="twitter:url" content="${pageUrl}"`)
        .replaceAll(defaultOrigin, baseUrl);
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.type('text/html; charset=utf-8').send(htmlWithAbsMeta);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Server listening on http://0.0.0.0:${PORT} (${useViteDev ? 'vite-dev' : 'production'})`
    );
  });

  server.on('error', (err) => {
    console.error('HTTP server failed to bind:', err);
    process.exit(1);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 4000).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
