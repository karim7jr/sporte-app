import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  APP_BUILD_CODE,
  APP_RELEASE_DATE,
  APP_RELEASE_HIGHLIGHTS,
  APP_VERSION,
} from './src/domain/appVersion.ts';

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

interface AssistantRequestBody {
  messages?: unknown;
  lang?: unknown;
  useWebSearch?: unknown;
}

interface GroundingSource {
  title: string;
  uri: string;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeMessages(raw: unknown): ChatTurnInput[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ChatTurnInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if (
      (role === 'user' || role === 'model') &&
      typeof text === 'string' &&
      text.trim().length > 0
    ) {
      cleaned.push({
        role,
        text: text.trim().slice(0, 4000),
      });
    }
  }
  return cleaned.slice(-16);
}

function extractGroundingSources(
  response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>
): GroundingSource[] {
  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of chunks) {
    const web = (chunk as { web?: { uri?: string; title?: string } }).web;
    if (!web?.uri || !web.uri.startsWith('http')) continue;
    if (seen.has(web.uri)) continue;
    seen.add(web.uri);
    sources.push({
      title: (web.title || web.uri).trim(),
      uri: web.uri,
    });
    if (sources.length >= 6) break;
  }
  return sources;
}

function isTransientGeminiError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(err: unknown): {
  status: number;
  errorCode: string;
  message: string;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      errorCode: 'API_KEY_INVALID',
      message: 'Gemini API key is invalid or unauthorized.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      errorCode: 'RATE_LIMITED',
      message: 'Assistant quota temporarily reached. Please try again shortly.',
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return {
      status: 503,
      errorCode: 'SERVICE_UNAVAILABLE',
      message:
        'Smart Assistant is experiencing high demand right now. Please try again shortly.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      errorCode: 'MODEL_NOT_FOUND',
      message: 'Requested Gemini model is unavailable.',
    };
  }
  return {
    status: 502,
    errorCode: 'UPSTREAM_ERROR',
    message: 'Failed to generate assistant response. Please try again.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/apk-status', (_req, res) => {
    const envApkUrl = (process.env.VITE_ANDROID_APK_URL ?? '').trim();
    const candidates = [
      path.resolve(__dirname, 'public/downloads/Strength-and-fitness.apk'),
      path.resolve(__dirname, 'dist/downloads/Strength-and-fitness.apk'),
    ];
    const targetPath = candidates.find((p) => fs.existsSync(p)) ?? null;
    const sizeBytes = targetPath ? fs.statSync(targetPath).size : null;
    const available = Boolean(envApkUrl || targetPath);
    res.json({
      available,
      url: envApkUrl || (targetPath ? '/downloads/Strength-and-fitness.apk' : null),
      sizeBytes,
    });
  });

  app.get('/api/app-version', (_req, res) => {
    const envApkUrl = (process.env.VITE_ANDROID_APK_URL ?? '').trim();
    const candidates = [
      path.resolve(__dirname, 'public/downloads/Strength-and-fitness.apk'),
      path.resolve(__dirname, 'dist/downloads/Strength-and-fitness.apk'),
    ];
    const targetPath = candidates.find((p) => fs.existsSync(p)) ?? null;
    const apkSizeBytes = targetPath ? fs.statSync(targetPath).size : null;
    const apkAvailable = Boolean(envApkUrl || targetPath);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      version: APP_VERSION,
      buildCode: APP_BUILD_CODE,
      releasedAt: APP_RELEASE_DATE,
      appName: 'Strength and fitness',
      apkAvailable,
      apkUrl: envApkUrl || (targetPath ? '/downloads/Strength-and-fitness.apk' : null),
      apkVersion: apkAvailable ? APP_VERSION : null,
      apkSizeBytes,
      highlights: APP_RELEASE_HIGHLIGHTS,
    });
  });

  app.post('/api/assistant/chat', async (req, res) => {
    const body = (req.body ?? {}) as AssistantRequestBody;
    const messages = sanitizeMessages(body.messages);
    if (messages.length === 0 || messages[messages.length - 1]?.role !== 'user') {
      res.status(400).json({
        errorCode: 'INVALID_REQUEST',
        error: 'A non-empty user message is required.',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        errorCode: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const lang = body.lang === 'en' ? 'en' : 'ar';
    const useWebSearch = body.useWebSearch === true;

    const systemInstruction =
      lang === 'ar'
        ? [
            'أنت المساعد الذكي الشامل لتطبيق "Strength and fitness".',
            'تساعد المستخدمين في كل ما يحتاجونه داخل التطبيق (التمارين، التغذية، الوصفات، الساعة الذكية والركض) وكذلك في أي شيء يحتاجونه خارج التطبيق (أسئلة يومية، معرفة عامة، نصائح تقنية، ترجمة، تسوق أدوات، تخطيط يومي، مطاعم صحية، أو معلومات حديثة).',
            'أجب بلغة المستخدم نفسها (العربية افتراضياً ما لم يكتب بالإنجليزية)، وبأسلوب عملي واضح ومباشر بنقاط منظمة دون حشو.',
            'إذا سألك المستخدم عن حالة طبية طارئة أو تشخيص طبي دقيق، قدّم إرشاداً آمناً وانصحه بمراجعة طبيب مختص.',
          ].join(' ')
        : [
            'You are the all-purpose Smart Assistant for the "Strength and fitness" app.',
            'Help users with anything inside the app (workouts, nutrition, recipes, smartwatch & running) AND anything they need outside the app (everyday tasks, general knowledge, tech help, translation, gear shopping, daily planning, healthy dining, or general information).',
            'Reply in the same language the user writes in, concisely and practically with clear bullet points when useful.',
            'For urgent medical or clinical questions, give safe general guidance and advise consulting a qualified healthcare professional.',
          ].join(' ');

    try {
      const contents = messages.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const invokeModel = async (
        model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
        withSearch: boolean,
        maxRetries: number
      ) => {
        const retryDelays = [350, 800].slice(0, maxRetries);
        let lastErr: unknown = null;
        for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
          try {
            return await ai.models.generateContent({
              model,
              contents,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                ...(withSearch ? { tools: [{ googleSearch: {} }] } : {}),
              },
            });
          } catch (err) {
            lastErr = err;
            if (attempt < retryDelays.length && isTransientGeminiError(err)) {
              await sleep(retryDelays[attempt]);
              continue;
            }
            throw err;
          }
        }
        throw lastErr ?? new Error('Assistant generation failed.');
      };

      const callGeminiWithFallback = async (withSearch: boolean) => {
        try {
          return await invokeModel(
            'gemini-4-hydrogen',
            withSearch,
            withSearch ? 0 : 1
          );
        } catch (primaryErr) {
          const classified = classifyGeminiError(primaryErr);
          if (classified.errorCode === 'API_KEY_INVALID') {
            throw primaryErr;
          }
          if (
            classified.errorCode === 'SERVICE_UNAVAILABLE' ||
            classified.errorCode === 'RATE_LIMITED'
          ) {
            return await invokeModel('gemini-3.1-flash-lite', withSearch, 1);
          }
          throw primaryErr;
        }
      };

      let response: Awaited<
        ReturnType<GoogleGenAI['models']['generateContent']>
      >;
      let usedWebSearch = useWebSearch;
      let webSearchFallback = false;

      if (useWebSearch) {
        try {
          response = await callGeminiWithFallback(true);
        } catch (searchErr) {
          const classified = classifyGeminiError(searchErr);
          if (classified.errorCode === 'API_KEY_INVALID') {
            throw searchErr;
          }
          // Retry with direct Gemini generation when Search Grounding quota/tool is unavailable
          usedWebSearch = false;
          webSearchFallback = true;
          response = await callGeminiWithFallback(false);
        }
      } else {
        response = await callGeminiWithFallback(false);
      }

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          errorCode: 'EMPTY_RESPONSE',
          error: 'Assistant returned an empty response.',
        });
        return;
      }

      const sources = usedWebSearch ? extractGroundingSources(response) : [];
      res.json({
        reply,
        sources,
        ...(webSearchFallback ? { webSearchFallback: true } : {}),
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({
        errorCode: classified.errorCode,
        error: classified.message,
      });
    }
  });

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
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false, dotfiles: 'allow' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
