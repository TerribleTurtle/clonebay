/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly NEXT_PUBLIC_EVE_CLIENT_ID: string | undefined;
  readonly NEXT_PUBLIC_EVE_CALLBACK_URL?: string | undefined;
  readonly MODE: string;
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly SSR: boolean;
  readonly BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
