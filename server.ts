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
const PORT = Number(process.env.PORT) || 3000;
const distDir = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const isDevLifecycle =
  process.env.npm_lifecycle_event === 'dev' ||
  process.execArgv.some((arg) => arg.includes('tsx'));
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  Boolean(process.env.K_SERVICE) ||
  Boolean(process.env.K_REVISION) ||
  (!isDevLifecycle && fs.existsSync(distIndexPath));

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
    res.json({ ok: true });
  });

  app.get('/api/apk-status', (_req, res) => {
    res.json(getApkStatusPayload(__dirname));
  });

  app.get('/api/app-version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAppVersionPayload(__dirname));
  });

  app.get('/api/payments/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getPaymentsConfigPayload());
  });

  app.post('/api/payments/validate-promo', (req, res) => {
    const result = validatePromoPayload(req.body);
    res.status(result.status).json(result.body);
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
    } catch {
      res.status(500).json({ error: 'Unable to create checkout session.' });
    }
  });

  app.post('/api/support/ticket', (req, res) => {
    const result = createSupportTicketPayload(req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/verify-session', async (req, res) => {
    try {
      const result = await verifyStripeSessionPayload(req.body);
      res.status(result.status).json(result.body);
    } catch {
      res.status(500).json({ error: 'Unable to verify payment session.' });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const result = await generateAssistantChatPayload(req.body);
      res.status(result.status).json(result.body);
    } catch {
      res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: 'Unexpected server error while contacting Smart Assistant.',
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
    app.use(express.static(distDir, { index: false, dotfiles: 'allow' }));
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (!fs.existsSync(distIndexPath)) {
        res.status(503).type('text/plain').send('Application build not ready.');
        return;
      }
      res.sendFile(distIndexPath);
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
