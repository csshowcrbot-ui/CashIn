// RedactZero 本機授權狀態管理與功能權限檢查
// 僅在驗證 Pro License Key 時呼叫 /api/verify-license，其餘 PDF 處理皆為 100% 離線本機運算。

import { PLAN_LIMITS, SITE_CONFIG } from '../../config/site';

/** 受 Pro 權限管控的功能識別碼 */
export type ProFeature =
  | 'unlimited_pages'
  | 'auto_pii_apply_all'
  | 'batch_processing'
  | 'high_dpi_300'
  | 'custom_label'
  | 'full_flatten';

/** 授權方案類型 */
export type LicensePlan = 'free' | 'pro_monthly' | 'pro_lifetime' | 'pro_dev';

/** 儲存於 localStorage 的授權狀態 */
export interface LicenseState {
  isPro: boolean;
  plan: LicensePlan;
  licenseKey?: string;
  activatedAt?: string;
  expiresAt?: string | null;
  customerEmail?: string;
  source?: 'creem' | 'dev_local';
}

/** 功能權限檢查結果 */
export interface FeatureAccessResult {
  allowed: boolean;
  upgradeRequired: boolean;
  reason?: string;
}

/** 呼叫驗證 API 後的結果 */
export interface VerifyLicenseResult {
  ok: boolean;
  state?: LicenseState;
  error?: string;
}

/** 權限檢查時的額外上下文參數 */
export interface FeatureCheckContext {
  pageCount?: number;
  fileCount?: number;
  dpi?: number;
}

const STORAGE_KEY = 'redactzero_license_state_v1';
const LICENSE_CHANGE_EVENT = 'redactzero:license-changed';

const DEFAULT_FREE_STATE: LicenseState = {
  isPro: false,
  plan: 'free',
};

/** 判斷目前是否處於瀏覽器環境 */
function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

/** 讀取目前的授權狀態（若過期會自動降級回免費版） */
export function getLicenseState(): LicenseState {
  if (!isBrowser()) {
    return DEFAULT_FREE_STATE;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_FREE_STATE;
    }

    const parsed = JSON.parse(raw) as Partial<LicenseState>;
    if (!parsed || typeof parsed.isPro !== 'boolean') {
      return DEFAULT_FREE_STATE;
    }

    // 若為訂閱型方案且已過期，自動降級為免費版
    if (parsed.isPro && parsed.expiresAt) {
      const expiresMs = Date.parse(parsed.expiresAt);
      if (!Number.isNaN(expiresMs) && Date.now() > expiresMs) {
        clearLicenseState();
        return DEFAULT_FREE_STATE;
      }
    }

    return {
      isPro: parsed.isPro,
      plan: parsed.plan ?? (parsed.isPro ? 'pro_lifetime' : 'free'),
      licenseKey: parsed.licenseKey,
      activatedAt: parsed.activatedAt,
      expiresAt: parsed.expiresAt ?? null,
      customerEmail: parsed.customerEmail,
      source: parsed.source,
    };
  } catch {
    return DEFAULT_FREE_STATE;
  }
}

/** 寫入授權狀態並通知所有訂閱元件 */
export function saveLicenseState(state: LicenseState): void {
  if (!isBrowser()) return;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent<LicenseState>(LICENSE_CHANGE_EVENT, { detail: state }));
  } catch {
    // 忽略無痕模式或配額不足造成的 localStorage 寫入失敗
  }
}

/** 清除本機授權狀態，回復為免費版 */
export function clearLicenseState(): void {
  if (!isBrowser()) return;

  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(
      new CustomEvent<LicenseState>(LICENSE_CHANGE_EVENT, { detail: DEFAULT_FREE_STATE }),
    );
  } catch {
    // 忽略例外
  }
}

/** 訂閱授權狀態變更（支援同分頁自訂事件與跨分頁 storage 事件） */
export function subscribeLicenseChange(listener: (state: LicenseState) => void): () => void {
  if (!isBrowser()) {
    return () => {};
  }

  const handleCustom = (event: Event) => {
    const customEvent = event as CustomEvent<LicenseState>;
    listener(customEvent.detail ?? getLicenseState());
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      listener(getLicenseState());
    }
  };

  window.addEventListener(LICENSE_CHANGE_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(LICENSE_CHANGE_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

/**
 * 統一權限閘門：檢查指定功能在目前授權狀態下是否允許執行
 */
export function checkFeatureAccess(
  feature: ProFeature,
  context: FeatureCheckContext = {},
): FeatureAccessResult {
  const state = getLicenseState();

  if (state.isPro) {
    return { allowed: true, upgradeRequired: false };
  }

  switch (feature) {
    case 'unlimited_pages': {
      const pageCount = context.pageCount ?? PLAN_LIMITS.FREE_MAX_PAGES + 1;
      if (pageCount <= PLAN_LIMITS.FREE_MAX_PAGES) {
        return { allowed: true, upgradeRequired: false };
      }
      return {
        allowed: false,
        upgradeRequired: true,
        reason: `Free plan supports up to ${PLAN_LIMITS.FREE_MAX_PAGES} pages per PDF. Upgrade to Pro for unlimited pages.`,
      };
    }

    case 'auto_pii_apply_all':
      return {
        allowed: false,
        upgradeRequired: true,
        reason: 'One-click Auto-PII redaction is a Pro feature. You can still draw boxes manually for free.',
      };

    case 'batch_processing': {
      const fileCount = context.fileCount ?? 2;
      if (fileCount <= PLAN_LIMITS.FREE_MAX_FILES) {
        return { allowed: true, upgradeRequired: false };
      }
      return {
        allowed: false,
        upgradeRequired: true,
        reason: 'Batch multi-file PDF redaction with ZIP export requires Pro.',
      };
    }

    case 'high_dpi_300': {
      const dpi = context.dpi ?? 300;
      if (dpi <= PLAN_LIMITS.FREE_MAX_DPI) {
        return { allowed: true, upgradeRequired: false };
      }
      return {
        allowed: false,
        upgradeRequired: true,
        reason: `Free plan exports at ${PLAN_LIMITS.FREE_MAX_DPI} DPI. Upgrade to Pro for crisp 200/300 DPI output.`,
      };
    }

    case 'custom_label':
      return {
        allowed: false,
        upgradeRequired: true,
        reason: 'Custom redaction overlay labels require Pro.',
      };

    case 'full_flatten':
      return {
        allowed: false,
        upgradeRequired: true,
        reason: 'Full-document flatten mode requires Pro.',
      };

    default:
      return { allowed: false, upgradeRequired: true, reason: 'This feature requires Pro.' };
  }
}

interface VerifyApiResponse {
  valid?: boolean;
  plan?: LicensePlan;
  expiresAt?: string | null;
  customerEmail?: string;
  error?: string;
}

/**
 * 驗證並啟用 License Key
 * - 內建本機測試序號 `REDACT-PRO-DEV-2026`，無需網路即可驗收所有 Pro 功能
 * - 正式序號將呼叫 Cloudflare Pages Function `/api/verify-license` 串接 Creem API
 */
export async function verifyAndActivateLicense(rawKey: string): Promise<VerifyLicenseResult> {
  const normalizedKey = rawKey.trim();
  if (!normalizedKey) {
    return { ok: false, error: 'Please enter a valid license key.' };
  }

  // 本機開發與驗收專用測試序號（無需外部 API 金鑰）
  if (normalizedKey.toUpperCase() === SITE_CONFIG.devTestLicenseKey) {
    const devState: LicenseState = {
      isPro: true,
      plan: 'pro_dev',
      licenseKey: SITE_CONFIG.devTestLicenseKey,
      activatedAt: new Date().toISOString(),
      expiresAt: null,
      source: 'dev_local',
    };
    saveLicenseState(devState);
    return { ok: true, state: devState };
  }

  try {
    const response = await fetch('/api/verify-license', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ licenseKey: normalizedKey }),
    });

    const data = (await response.json().catch(() => ({}))) as VerifyApiResponse;

    if (!response.ok || !data.valid) {
      return {
        ok: false,
        error: data.error || 'Invalid or inactive license key. Please double-check and try again.',
      };
    }

    const proState: LicenseState = {
      isPro: true,
      plan: data.plan ?? 'pro_lifetime',
      licenseKey: normalizedKey,
      activatedAt: new Date().toISOString(),
      expiresAt: data.expiresAt ?? null,
      customerEmail: data.customerEmail,
      source: 'creem',
    };

    saveLicenseState(proState);
    return { ok: true, state: proState };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach license verification server. Please check your internet connection.',
    };
  }
}
