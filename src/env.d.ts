/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SITE_URL?: string;
  readonly PUBLIC_CREEM_LIFETIME_URL?: string;
  readonly PUBLIC_CREEM_MONTHLY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Node.js 伺服器端環境變數型別（供 Astro API 路由讀取 process.env） */
declare const process: {
  readonly env: Record<string, string | undefined>;
};
