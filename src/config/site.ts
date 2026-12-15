// RedactZero 品牌、網域、定價與免費額度集中設定檔
// 未來若需更換品牌名稱、網域、定價或 Creem 結帳連結，僅需修改此檔案。

const resolvedSiteUrl = (
  (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_SITE_URL) ||
  'https://redactzero.com'
).replace(/\/+$/, '');

export const SITE_CONFIG = {
  /** 品牌顯示名稱 */
  name: 'RedactZero',
  /** 產品短標語 */
  tagline: '100% Offline Permanent PDF Redaction',
  /** 正式網站網址（優先讀取 PUBLIC_SITE_URL，無結尾斜線） */
  siteUrl: resolvedSiteUrl,
  /** 正式網域（與 siteUrl 同步，供現有 SEO Meta 與 Canonical 共用） */
  domain: resolvedSiteUrl,
  /** 聯絡與客服信箱 */
  supportEmail: 'support@redactzero.com',
  /** 預設 SEO 標題 */
  defaultTitle: 'RedactZero — 100% Offline Permanent PDF Redaction Tool',
  /** 預設 SEO 描述 */
  defaultDescription:
    'Permanently black out SSNs, bank statements, and sensitive text in PDFs directly in your browser. Zero uploads, 100% local processing, and cryptographic metadata removal.',
  /** 開發與本機驗收用測試序號 */
  devTestLicenseKey: 'REDACT-PRO-DEV-2026',
} as const;

/** 免費版與 Pro 版功能額度常數 */
export const PLAN_LIMITS = {
  /** 免費版單次可處理的最大頁數 */
  FREE_MAX_PAGES: 3,
  /** 免費版單次最多載入檔案數 */
  FREE_MAX_FILES: 1,
  /** 免費版最高輸出解析度（DPI） */
  FREE_MAX_DPI: 150,
  /** Pro 版單次批次最大檔案數 */
  PRO_MAX_FILES: 50,
  /** Pro 版最高輸出解析度（DPI） */
  PRO_MAX_DPI: 300,
} as const;

export const FREE_MAX_PAGES = PLAN_LIMITS.FREE_MAX_PAGES;

/** 定價方案與 Creem（MoR）結帳連結佔位 */
export const PRICING_PLANS = {
  lifetime: {
    id: 'pro_lifetime',
    name: 'Lifetime Pass',
    price: 19,
    currency: 'USD',
    displayPrice: '$19',
    billingPeriod: 'one-time payment',
    badge: 'Best Value · Save 92% vs Adobe',
    description: 'Pay once, own forever. Unlimited local redactions with zero recurring fees.',
    // 上線前於 Cloudflare Pages 環境變數設定 PUBLIC_CREEM_LIFETIME_URL 即可替換
    checkoutUrl:
      (typeof import.meta !== 'undefined' &&
        import.meta.env?.PUBLIC_CREEM_LIFETIME_URL) ||
      'https://www.creem.io/checkout/redactzero-lifetime-placeholder',
    features: [
      'Unlimited PDF pages per document',
      'One-click Auto-PII Apply All (SSN, Credit Cards, Email, Phone)',
      'Batch multi-file redaction with ZIP download',
      'Ultra-sharp 300 DPI print-ready output',
      'Full-document flatten & custom redaction labels',
      '100% offline forever — works without internet',
    ],
  },
  monthly: {
    id: 'pro_monthly',
    name: 'Monthly Pro',
    price: 9,
    currency: 'USD',
    displayPrice: '$9',
    billingPeriod: 'per month',
    badge: 'Flexible',
    description: 'Full Pro power for short-term compliance or legal projects. Cancel anytime.',
    checkoutUrl:
      (typeof import.meta !== 'undefined' &&
        import.meta.env?.PUBLIC_CREEM_MONTHLY_URL) ||
      'https://www.creem.io/checkout/redactzero-monthly-placeholder',
    features: [
      'All Lifetime Pass features included',
      'Unlimited pages & batch processing',
      'One-click Auto-PII redaction',
      '300 DPI high-resolution rendering',
      'Cancel anytime with one click',
    ],
  },
} as const;
