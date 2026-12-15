// Astro 原生 API 路由：代理驗證 Creem License Key（供 Railway Node Standalone 執行）
// 端點路徑：POST /api/verify-license
// 資安設計：CREEM_API_KEY 僅存於伺服器環境變數（process.env），前端無法接觸。

import type { APIRoute } from 'astro';

export const prerender = false;

interface VerifyRequestBody {
  licenseKey?: unknown;
  instanceName?: unknown;
}

interface CreemValidateResponse {
  status?: string;
  key?: string;
  expires_at?: string | null;
  customer?: {
    email?: string;
  };
  product?: {
    billing_type?: string;
    name?: string;
  };
  message?: string;
}

const DEV_TEST_KEY = 'REDACT-PRO-DEV-2026';
const DEFAULT_CREEM_API_BASE = 'https://api.creem.io/v1';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

/** 處理 CORS 預檢請求 */
export const OPTIONS: APIRoute = async () => {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
};

/** 驗證使用者輸入的 Creem License Key */
export const POST: APIRoute = async ({ request }) => {
  let payload: VerifyRequestBody;
  try {
    payload = (await request.json()) as VerifyRequestBody;
  } catch {
    return jsonResponse({ valid: false, error: 'Invalid JSON request body.' }, 400);
  }

  const licenseKey = typeof payload.licenseKey === 'string' ? payload.licenseKey.trim() : '';
  const instanceName =
    typeof payload.instanceName === 'string' && payload.instanceName.trim().length > 0
      ? payload.instanceName.trim().slice(0, 64)
      : 'redactzero-web';

  // 基本格式與長度防呆，避免惡意超大輸入
  if (!licenseKey || licenseKey.length < 6 || licenseKey.length > 128) {
    return jsonResponse({ valid: false, error: 'Invalid license key format.' }, 400);
  }

  const creemApiKey = process.env.CREEM_API_KEY?.trim();
  const allowDevLicense = process.env.ALLOW_DEV_LICENSE === 'true';

  // 若尚未設定正式 CREEM_API_KEY 或顯式允許測試模式，接受本機測試序號
  if (licenseKey.toUpperCase() === DEV_TEST_KEY && (!creemApiKey || allowDevLicense)) {
    return jsonResponse({
      valid: true,
      plan: 'pro_dev',
      expiresAt: null,
    });
  }

  if (!creemApiKey) {
    return jsonResponse(
      {
        valid: false,
        error: 'License verification service is not configured yet. Please contact support.',
      },
      503,
    );
  }

  const baseUrl = (process.env.CREEM_API_BASE_URL || DEFAULT_CREEM_API_BASE).replace(/\/+$/, '');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const creemResponse = await fetch(`${baseUrl}/licenses/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': creemApiKey,
      },
      body: JSON.stringify({
        key: licenseKey,
        instance_name: instanceName,
      }),
      signal: controller.signal,
    });

    const data = (await creemResponse.json().catch(() => ({}))) as CreemValidateResponse;

    if (!creemResponse.ok) {
      return jsonResponse(
        {
          valid: false,
          error: data.message || 'License key could not be validated.',
        },
        creemResponse.status >= 400 && creemResponse.status < 500 ? 401 : 502,
      );
    }

    const isActive = data.status === 'active';
    if (!isActive) {
      return jsonResponse(
        {
          valid: false,
          error: `License key status is "${data.status ?? 'inactive'}".`,
        },
        403,
      );
    }

    const isRecurring =
      data.product?.billing_type === 'recurring' || Boolean(data.expires_at);

    return jsonResponse({
      valid: true,
      plan: isRecurring ? 'pro_monthly' : 'pro_lifetime',
      expiresAt: data.expires_at ?? null,
      customerEmail: data.customer?.email,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return jsonResponse(
      {
        valid: false,
        error: isTimeout
          ? 'License verification timed out. Please try again.'
          : 'Failed to contact license provider. Please try again later.',
      },
      504,
    );
  } finally {
    clearTimeout(timeoutId);
  }
};
