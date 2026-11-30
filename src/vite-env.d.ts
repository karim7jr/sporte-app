/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT?: string;
  readonly VITE_STRIPE_MONTHLY_URL?: string;
  readonly VITE_STRIPE_ANNUAL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
