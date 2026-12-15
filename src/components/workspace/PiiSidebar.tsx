// RedactZero 右側個資偵測與脫敏輸出控制側邊欄
import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Download,
  FileCheck2,
  Loader2,
  Lock,
  ScanSearch,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AuditReport,
  PiiCategory,
  PiiMatch,
  RedactionDpi,
  RedactionMode,
  RedactionOptions,
} from '../../core/pdf/types';

export interface PiiSidebarProps {
  /** 是否為 Pro 授權 */
  isPro: boolean;
  /** 目前是否正在執行 Auto-PII 掃描 */
  isScanningPii: boolean;
  /** 目前是否正在執行真塗黑與安全自檢 */
  isRedacting: boolean;
  /** Auto-PII 掃描結果清單 */
  piiMatches: PiiMatch[];
  /** 已套用的遮蔽框總數 */
  totalBoxesCount: number;
  /** 目前檔案是否為多檔批次模式 */
  isBatchMode: boolean;
  batchFileCount: number;
  /** 脫敏輸出選項 */
  options: RedactionOptions;
  /** 脫敏完成後的本地端安全自檢報告 */
  auditReport: AuditReport | null;
  /** 對應 SEO 落地頁的預設個資焦點（如 ssn / credit_card / email / metadata） */
  defaultPiiFocus?: string;
  onOptionsChange: (next: Partial<RedactionOptions>) => void;
  onScanCustomKeywords: (keywords: string[]) => void;
  onApplyAllPii: () => void;
  onJumpToPage: (pageIndex: number) => void;
  onExecuteRedaction: () => void;
  onDownloadAuditReport: () => void;
  onRequirePro: (reason: string) => void;
}

const CATEGORY_LABELS: Record<PiiCategory, string> = {
  ssn: 'SSN',
  credit_card: 'Credit Card',
  email: 'Email',
  phone: 'Phone',
  iban: 'IBAN / Account',
  date: 'Date',
  custom: 'Custom Keyword',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PiiSidebar: React.FC<PiiSidebarProps> = ({
  isPro,
  isScanningPii,
  isRedacting,
  piiMatches,
  totalBoxesCount,
  isBatchMode,
  batchFileCount,
  options,
  auditReport,
  defaultPiiFocus,
  onOptionsChange,
  onScanCustomKeywords,
  onApplyAllPii,
  onJumpToPage,
  onExecuteRedaction,
  onDownloadAuditReport,
  onRequirePro,
}) => {
  const [keywordInput, setKeywordInput] = useState('');

  const unappliedCount = piiMatches.filter((m) => !m.applied).length;

  // 依分類統計偵測數量
  const categoryCounts = piiMatches.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] || 0) + 1;
    return acc;
  }, {});

  const handleKeywordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = keywordInput
      .split(/[\n,]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    onScanCustomKeywords(parsed);
  };

  const handleModeSelect = (mode: RedactionMode) => {
    if (mode === 'full_flatten' && !isPro) {
      onRequirePro('Full-document flatten mode requires RedactZero Pro.');
      return;
    }
    onOptionsChange({ mode });
  };

  const handleDpiSelect = (dpi: RedactionDpi) => {
    if (dpi > 150 && !isPro) {
      onRequirePro('Free plan exports at 150 DPI. Upgrade to Pro for crisp 200/300 DPI output.');
      return;
    }
    onOptionsChange({ dpi });
  };

  const handleLabelToggle = (checked: boolean) => {
    if (checked && !isPro) {
      onRequirePro('Custom redaction overlay labels require RedactZero Pro.');
      return;
    }
    onOptionsChange({ showLabel: checked });
  };

  const canExecute = totalBoxesCount > 0 || options.stripMetadata || isBatchMode;

  return (
    <aside className="flex flex-col gap-4">
      {/* 1. Auto-PII 自動偵測與一鍵塗黑區塊 */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScanSearch className="h-4 w-4 text-[#0F172A]" />
            <h3 className="text-sm font-bold text-slate-900">Auto-PII Local Scanner</h3>
          </div>
          {isScanningPii ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
              Scanning...
            </span>
          ) : (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                piiMatches.length > 0
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              Found {piiMatches.length} sensitive {piiMatches.length === 1 ? 'item' : 'items'}
            </span>
          )}
        </div>

        {/* 對應 SEO 焦點提示 */}
        {defaultPiiFocus && defaultPiiFocus !== 'metadata' && (
          <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
            Focus active:{' '}
            <span className="font-semibold text-slate-900">
              {CATEGORY_LABELS[defaultPiiFocus as PiiCategory] || defaultPiiFocus.toUpperCase()}
            </span>{' '}
            patterns are highlighted in yellow dashed boxes on the canvas.
          </p>
        )}

        {/* 分類摘要標籤 */}
        {piiMatches.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.entries(categoryCounts).map(([cat, count]) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              >
                <span>{CATEGORY_LABELS[cat as PiiCategory] || cat}</span>
                <span className="font-mono font-bold text-slate-900">{count}</span>
              </span>
            ))}
          </div>
        )}

        {/* 命中清單預覽（可點擊跳頁） */}
        {piiMatches.length > 0 && (
          <div className="mt-3 max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {piiMatches.map((match) => (
              <button
                key={match.id}
                type="button"
                onClick={() => onJumpToPage(match.pageIndex)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                  match.applied
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/40'
                }`}
              >
                <div className="min-w-0">
                  <span className="mr-1.5 inline-block rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {CATEGORY_LABELS[match.category] || match.category}
                  </span>
                  <span className="truncate font-mono text-xs">{match.maskedPreview}</span>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-slate-500">
                  {match.applied ? 'Applied' : `P.${match.pageIndex + 1}`}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* 一鍵套用所有 Auto-PII（最強 Pro 轉換鉤子） */}
        <button
          type="button"
          onClick={() => {
            if (!isPro) {
              onRequirePro(
                `Found ${piiMatches.length} sensitive item(s). One-click Auto-PII redaction is a Pro feature—or you can draw boxes manually for free.`,
              );
              return;
            }
            onApplyAllPii();
          }}
          disabled={piiMatches.length === 0 || (isPro && unappliedCount === 0)}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isPro ? (
            <Sparkles className="h-4 w-4 text-[#10B981]" />
          ) : (
            <Crown className="h-4 w-4 text-amber-400" />
          )}
          <span>
            {isPro
              ? unappliedCount > 0
                ? `Apply All Auto-PII (${unappliedCount})`
                : 'All Auto-PII Applied'
              : `Apply All Auto-PII (${piiMatches.length}) · Pro`}
          </span>
        </button>

        {/* 自訂關鍵字掃描 */}
        <form onSubmit={handleKeywordSubmit} className="mt-3 border-t border-slate-100 pt-3">
          <label
            htmlFor="custom-keywords-input"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500"
          >
            Custom Keywords (comma-separated)
          </label>
          <div className="mt-1.5 flex gap-1.5">
            <input
              id="custom-keywords-input"
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Account #, Name, Address..."
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isScanningPii}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Scan</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. 輸出安全選項 */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900">Sanitization & Output</h3>

        {/* 模式選擇：Hybrid vs Full Flatten */}
        <div className="mt-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Redaction Mode
          </span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleModeSelect('hybrid')}
              className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                options.mode === 'hybrid'
                  ? 'border-[#0F172A] bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <p className="font-semibold">Hybrid Mode</p>
              <p className="mt-0.5 text-[10px] opacity-80">Rasterize redacted pages</p>
            </button>
            <button
              type="button"
              onClick={() => handleModeSelect('full_flatten')}
              className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                options.mode === 'full_flatten'
                  ? 'border-[#0F172A] bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <p className="flex items-center gap-1 font-semibold">
                <span>Full Flatten</span>
                {!isPro && <Lock className="h-3 w-3 text-amber-500" />}
              </p>
              <p className="mt-0.5 text-[10px] opacity-80">Flatten every page</p>
            </button>
          </div>
        </div>

        {/* DPI 解析度 */}
        <div className="mt-3.5">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Output Resolution (DPI)
          </span>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {([150, 200, 300] as RedactionDpi[]).map((dpiVal) => {
              const locked = dpiVal > 150 && !isPro;
              const active = options.dpi === dpiVal;
              return (
                <button
                  key={dpiVal}
                  type="button"
                  onClick={() => handleDpiSelect(dpiVal)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{dpiVal}</span>
                  {locked && <Lock className="h-3 w-3 text-amber-500" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 自訂遮蔽標籤（Pro） */}
        <div className="mt-3.5 border-t border-slate-100 pt-3">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <span>Overlay Label (e.g. REDACTED)</span>
              {!isPro && <Lock className="h-3 w-3 text-amber-500" />}
            </span>
            <input
              type="checkbox"
              checked={options.showLabel}
              onChange={(e) => handleLabelToggle(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
          </label>
          {options.showLabel && (
            <input
              type="text"
              value={options.labelText}
              onChange={(e) => onOptionsChange({ labelText: e.target.value })}
              maxLength={24}
              placeholder="REDACTED"
              className="mt-2 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          )}
        </div>

        {/* Metadata 強制清除開關 */}
        <div className="mt-3 border-t border-slate-100 pt-3">
          <label className="flex cursor-pointer items-start justify-between gap-2 text-xs text-slate-800">
            <div>
              <p className="font-semibold text-slate-900">Strip All PDF Metadata</p>
              <p className="text-[11px] text-slate-500">
                Wipes Author, Creator, Producer, Keywords & Timestamps
              </p>
            </div>
            <input
              type="checkbox"
              checked={options.stripMetadata}
              onChange={(e) => onOptionsChange({ stripMetadata: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
          </label>
        </div>

        {/* 主要執行按鈕 */}
        <button
          type="button"
          onClick={onExecuteRedaction}
          disabled={isRedacting || !canExecute}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isRedacting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Destroying Text & Verifying...</span>
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              <span>
                {isBatchMode
                  ? `Redact ${batchFileCount} PDFs & Download ZIP`
                  : 'Permanently Redact & Download'}
              </span>
            </>
          )}
        </button>

        {totalBoxesCount === 0 && !isBatchMode && (
          <p className="mt-2 text-center text-[11px] text-slate-500">
            {options.stripMetadata
              ? 'No black-out boxes drawn — will export a clean metadata-free PDF.'
              : 'Draw at least one redaction box or enable metadata scrubbing.'}
          </p>
        )}
      </section>

      {/* 3. 本地端安全自檢稽核報告卡片 */}
      {auditReport && (
        <section
          className={`rounded-xl border p-4 shadow-sm ${
            auditReport.passed
              ? 'border-emerald-300 bg-emerald-50/90'
              : 'border-rose-300 bg-rose-50/90'
          }`}
          role="status"
        >
          <div className="flex items-start gap-2.5">
            {auditReport.passed ? (
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            )}
            <div className="min-w-0 flex-1">
              <h4
                className={`text-sm font-bold ${
                  auditReport.passed ? 'text-emerald-950' : 'text-rose-950'
                }`}
              >
                {auditReport.passed
                  ? 'Security Audit Passed'
                  : 'Security Audit Warning'}
              </h4>
              <p
                className={`mt-0.5 text-xs font-semibold ${
                  auditReport.passed ? 'text-emerald-800' : 'text-rose-800'
                }`}
              >
                {auditReport.leakedTextCount} Leaked Terms ·{' '}
                {auditReport.metadataCleared ? 'Metadata Cleared' : 'Metadata Present'}
              </p>
            </div>
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/80 p-2.5 text-[11px] text-slate-600">
            <div>
              <dt className="text-slate-400">Redacted Pages</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {auditReport.redactedPagesCount} / {auditReport.totalPages}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Boxes Applied</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {auditReport.redactionBoxesCount}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Resolution</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {auditReport.dpiUsed} DPI
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Output Size</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {formatBytes(auditReport.outputSizeBytes)}
              </dd>
            </div>
          </dl>

          {!auditReport.passed && auditReport.leakedTerms.length > 0 && (
            <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-rose-100 px-2.5 py-2 text-[11px] text-rose-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Residual text detected on unredacted pages. Consider switching to Full Flatten mode.
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                onRequirePro('Downloadable JSON Security Audit Reports require RedactZero Pro.');
                return;
              }
              onDownloadAuditReport();
            }}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100/70"
          >
            {isPro ? (
              <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-amber-500" />
            )}
            <span>{isPro ? 'Download Audit Report (JSON)' : 'Download Audit Report · Pro'}</span>
          </button>

          {auditReport.passed && (
            <p className="mt-2 flex items-center justify-center gap-1 text-[10px] font-medium text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              Verified locally by re-parsing exported PDF bytes
            </p>
          )}
        </section>
      )}
    </aside>
  );
};
