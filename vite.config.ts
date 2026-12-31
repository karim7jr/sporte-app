import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

const pwaManifest = {
  id: '/',
  name: 'Strength and fitness',
  short_name: 'Strength and fitness',
  description:
    'Bilingual fitness & nutrition app with progressive overload, 1-month Pro trials, free access codes, direct support center, home workouts, healthy recipes, smartwatch & GPS run tracking, and Smart AI Assistant.',
  theme_color: '#090d14',
  background_color: '#090d14',
  display: 'standalone' as const,
  orientation: 'portrait' as const,
  categories: ['health', 'fitness', 'lifestyle'],
  start_url: '/',
  scope: '/',
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'app-logo.png',
          'app-logo.webp',
          'app-logo-thumb.webp',
          'app-logo-xs.webp',
          'hero-cover.webp',
          'hero-cover-sm.webp',
          'seated-forward-fold-3d.jpg',
          'og-cover.jpg',
          'play-store-feature.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'robots.txt',
          'sitemap.xml',
          '.well-known/assetlinks.json',
        ],
        manifest: pwaManifest,
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          globPatterns: ['**/*.{css,html,ico,webp,svg,woff2}'],
          globIgnores: [
            '**/dev-sw.js',
            'downloads/**',
            'og-cover.jpg',
            'play-store-feature.png',
            'app-logo.png',
            'assets/aistudio/**',
            'google*.html',
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/__/,
            /^\/api/,
            /^\/downloads\//,
            /\.apk$/i,
            /^\/robots\.txt$/i,
            /^\/sitemap\.xml$/i,
            /^\/\.well-known\//,
          ],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/.*\.(?:js|css)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'strength-fitness-hashed-assets',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:webp|png|jpg|jpeg|svg|woff2)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'strength-fitness-static-media',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/offline-api\/catalog(\.json)?$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'strength-fitness-catalog-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/offline-api\/history(\.json)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'strength-fitness-history-cache',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        // Use /dev-sw.js in dev mode instead of vite-plugin-pwa's HMR-dependent
        // dev loader, which throws when Vite HMR is disabled.
        devOptions: {
          enabled: false,
        },
      }),
      // Serve manifest.webmanifest (and a safe no-op for any cached dev SW import) in dev mode
      {
        name: 'serve-dev-pwa',
        apply: 'serve',
        transformIndexHtml(html) {
          if (html.includes('rel="manifest"')) {
            return html;
          }
          return html.replace(
            '</head>',
            '    <link rel="manifest" href="/manifest.webmanifest" />\n  </head>',
          );
        },
        configureServer(server) {
          server.middlewares.use('/manifest.webmanifest', (_req, res) => {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.end(JSON.stringify(pwaManifest));
          });
          server.middlewares.use('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req, res) => {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.end('export default function registerDevSW() {}');
          });
          const serveApk = (
            _req: unknown,
            res: {
              statusCode: number;
              setHeader: (k: string, v: string) => void;
              end: (body?: string) => void;
            }
          ) => {
            const apkPath = path.resolve(
              rootDir,
              'public/downloads/Strength-and-fitness.apk'
            );
            if (!fs.existsSync(apkPath)) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'text/plain; charset=utf-8');
              res.end('APK package not found.');
              return;
            }
            const stat = fs.statSync(apkPath);
            res.setHeader('Content-Type', 'application/vnd.android.package-archive');
            res.setHeader('Content-Length', String(stat.size));
            res.setHeader('Content-Disposition', 'attachment; filename="Strength-and-fitness.apk"');
            fs.createReadStream(apkPath).pipe(res as unknown as NodeJS.WritableStream);
          };
          server.middlewares.use('/downloads/Strength-and-fitness.apk', serveApk);
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const distDevSw = path.resolve(distDir, 'dev-sw.js');
          if (fs.existsSync(distDevSw)) {
            fs.rmSync(distDevSw, { force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    },
    optimizeDeps: {
      noDiscovery: true,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'recharts',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'three',
        'three/examples/jsm/controls/OrbitControls.js',
        'three/examples/jsm/environments/RoomEnvironment.js',
      ],
    },
    build: {
      sourcemap: false,
      manifest: true,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'firebase-auth',
                test: /[\\/]node_modules[\\/](@firebase[\\/]auth|firebase[\\/]auth)[\\/]/,
                priority: 28,
              },
              {
                name: 'firebase-firestore',
                test: /[\\/]node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)[\\/]/,
                priority: 27,
              },
              {
                name: 'firebase-vendor',
                test: /[\\/]node_modules[\\/](firebase|@firebase)[\\/]/,
                priority: 25,
              },
              {
                name: 'charts-vendor',
                test: /[\\/]node_modules[\\/](recharts|d3-.*|victory-vendor)[\\/]/,
                priority: 20,
              },
              {
                name: 'three-vendor',
                test: /[\\/]node_modules[\\/]three[\\/]/,
                priority: 18,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
