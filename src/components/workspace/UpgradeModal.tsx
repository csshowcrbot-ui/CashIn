// RedactZero Pro 升級彈窗：定價錨定（對比 $240/yr Adobe Acrobat Pro）、Creem 結帳導流與 License Key 啟用驗證
import React, { useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { PRICING_PLANS, SITE_CONFIG } from '../../config/site';
import {
  clearLicenseState,
  verifyAndActivateLicense,
  type LicenseState,
} from '../../core/license/licenseStore';

export interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 觸發升級彈窗的原因（例如超過 3 頁或點擊 Auto-PII 一鍵塗黑） */
  triggerReason?: string;
  licenseState: LicenseState;
  onLicenseActivated: (state: LicenseState) => void;
}

const FREE_HIGHLIGHTS = [
  'Up to 3 pages per PDF',
  'Manual black-out box drawing',
  '150 DPI true destructive rasterization',
  'Automatic PDF metadata removal',
  'Local Auto-PII preview (count & locations)',
];

const PRO_HIGHLIGHTS = [
  'Unlimited PDF pages per document',
  'One-click Apply All Auto-PII (SSN, Card, Email, Phone)',
  'Batch multi-file redaction with ZIP export',
  'Ultra-sharp 200 / 300 DPI print-ready output',
  'Full-document flatten & custom overlay labels',
  'Downloadable JSON Security Audit Report',
];

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  triggerReason,
  licenseState,
  onLicenseActivated,
}) => {
  const [licenseKey, setLicenseKey] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!licenseKey.trim()) {
      setErrorMsg('Please enter your license key.');
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyAndActivateLicense(licenseKey);
      if (result.ok && result.state) {
        setSuccessMsg('License verified! All Pro features are now unlocked on this browser.');
        onLicenseActivated(result.state);
        setLicenseKey('');
      } else {
        setErrorMsg(result.error || 'License verification failed. Please check your key.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDeactivate = () => {
    clearLicenseState();
    onLicenseActivated({ isPro: false, plan: 'free' });
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* 頂部深石板藍灰標頭 */}
        <div className="relative bg-[#0F172A] px-6 py-6 text-white sm:px-8">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Save 92% vs. Adobe Acrobat Pro ($239.88/yr)</span>
          </div>

          <h2 id="upgrade-modal-title" className="mt-3 text-2xl font-bold tracking-tight">
            {licenseState.isPro
              ? 'RedactZero Pro is Active'
              : 'Unlock Unlimited Offline Redaction'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            Pay once, redact privately forever. Zero cloud uploads, zero bloated installers, zero recurring traps.
          </p>

          {triggerReason && !licenseState.isPro && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>{triggerReason}</span>
            </div>
          )}
        </div>

        <div className="p-6 sm:p-8">
          {/* 若已啟用 Pro，顯示目前授權資訊 */}
          {licenseState.isPro ? (
            <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-emerald-950">
                      Pro License Active ({licenseState.plan.replace('_', ' ').toUpperCase()})
                    </p>
                    <p className="text-xs text-emerald-800">
                      Key: <code className="font-mono font-semibold">{licenseState.licenseKey}</code>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDeactivate}
                  className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
                >
                  Deactivate on this browser
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 雙方案卡片：Lifetime Pass 主推 vs Monthly Pro */}
              <div className="grid gap-4 md:grid-cols-2">
                {/* Lifetime Pass */}
                <div className="relative flex flex-col justify-between rounded-xl border-2 border-[#10B981] bg-emerald-50/30 p-5 shadow-sm">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
                        <Crown className="h-4 w-4 text-[#10B981]" />
                        {PRICING_PLANS.lifetime.name}
                      </span>
                      <span className="rounded-full bg-[#10B981] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Most Popular
                      </span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900">
                        {PRICING_PLANS.lifetime.displayPrice}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {PRICING_PLANS.lifetime.billingPeriod}
                      </span>
                      <span className="ml-auto text-xs text-slate-400 line-through">$240/yr Adobe</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {PRICING_PLANS.lifetime.description}
                    </p>
                  </div>

                  <a
                    href={PRICING_PLANS.lifetime.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
                  >
                    <span>Get Lifetime Pass · {PRICING_PLANS.lifetime.displayPrice}</span>
                    <ExternalLink className="h-4 w-4 text-[#10B981]" />
                  </a>
                </div>

                {/* Monthly Pro */}
                <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {PRICING_PLANS.monthly.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        {PRICING_PLANS.monthly.badge}
                      </span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900">
                        {PRICING_PLANS.monthly.displayPrice}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {PRICING_PLANS.monthly.billingPeriod}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {PRICING_PLANS.monthly.description}
                    </p>
                  </div>

                  <a
                    href={PRICING_PLANS.monthly.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
                  >
                    <span>Start Monthly Pro · {PRICING_PLANS.monthly.displayPrice}</span>
                    <ExternalLink className="h-4 w-4 text-slate-500" />
                  </a>
                </div>
              </div>

              {/* Free vs Pro 精簡對比清單 */}
              <div className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Free Tier
                  </h3>
                  <ul className="mt-2.5 space-y-2 text-xs text-slate-600">
                    {FREE_HIGHLIGHTS.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Pro Unlocked
                  </h3>
                  <ul className="mt-2.5 space-y-2 text-xs font-medium text-slate-800">
                    {PRO_HIGHLIGHTS.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}

          {/* License Key 啟用表單 */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-slate-500" />
              <span>Already have a License Key?</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Enter your Creem license key below to activate Pro locally in this browser. Your PDFs still never leave your device.
            </p>

            <form onSubmit={handleActivate} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="e.g. RZ-PRO-XXXX-XXXX"
                aria-label="License key"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="submit"
                disabled={isVerifying}
                className="inline-flex items-center justify-center rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-60"
              >
                {isVerifying ? 'Verifying...' : 'Activate Key'}
              </button>
            </form>

            {errorMsg && (
              <p className="mt-2 text-xs font-medium text-red-600" role="alert">
                {errorMsg}
              </p>
            )}
            {successMsg && (
              <p className="mt-2 text-xs font-medium text-emerald-700" role="status">
                {successMsg}
              </p>
            )}

            <p className="mt-2.5 text-[11px] text-slate-400">
              Need help with your order? Email{' '}
              <a
                href={`mailto:${SITE_CONFIG.supportEmail}`}
                className="underline hover:text-slate-600"
              >
                {SITE_CONFIG.supportEmail}
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
