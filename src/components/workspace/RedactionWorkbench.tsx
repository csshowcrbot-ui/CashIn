// RedactZero 互動式離線 PDF 脫敏主工作台：整合拖曳上傳、批次多檔、頁碼導覽、畫布編輯、Auto-PII 側邊欄與 Pro 升級流程
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Crown,
  FileText,
  Files,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import { FREE_MAX_PAGES, PLAN_LIMITS } from '../../config/site';
import {
  checkFeatureAccess,
  getLicenseState,
  subscribeLicenseChange,
  type LicenseState,
} from '../../core/license/licenseStore';
import { loadPdfDocument } from '../../core/pdf/pdfjsSetup';
import { scanPdfForPii } from '../../core/pdf/piiDetector';
import { redactBatchToZip, redactPdf } from '../../core/pdf/redactionEngine';
import { verifyRedactedPdf } from '../../core/pdf/securityVerifier';
import {
  DEFAULT_REDACTION_OPTIONS,
  type AuditReport,
  type NormalizedRect,
  type PiiMatch,
  type RedactionBox,
  type RedactionOptions,
} from '../../core/pdf/types';
import { PdfCanvasEditor } from './PdfCanvasEditor';
import { PiiSidebar } from './PiiSidebar';
import { UpgradeModal } from './UpgradeModal';

export interface RedactionWorkbenchProps {
  /** 給程式化 SEO 落地頁傳入的預設個資焦點（ssn / credit_card / email / metadata） */
  defaultPiiFocus?: string;
}

interface WorkspaceFile {
  id: string;
  name: string;
  bytes: Uint8Array;
  pdfDoc: any;
  pageCount: number;
  boxes: RedactionBox[];
  piiMatches: PiiMatch[];
  auditReport: AuditReport | null;
}

function createUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function buildRedactedFilename(originalName: string): string {
  const base = originalName.replace(/\.pdf$/i, '');
  return `${base}_redacted.pdf`;
}

export const RedactionWorkbench: React.FC<RedactionWorkbenchProps> = ({
  defaultPiiFocus,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [licenseState, setLicenseState] = useState<LicenseState>(() => getLicenseState());
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(0);

  const [options, setOptions] = useState<RedactionOptions>(() => ({
    ...DEFAULT_REDACTION_OPTIONS,
    stripMetadata: true,
  }));

  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isScanningPii, setIsScanningPii] = useState(false);
  const [isRedacting, setIsRedacting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | undefined>(undefined);

  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0] ?? null;
  const isBatchMode = files.length > 1;

  // 訂閱本機授權狀態變更，以及來自 BaseLayout 頂部導覽列的升級按鈕事件
  useEffect(() => {
    const unsubscribe = subscribeLicenseChange((nextState) => {
      setLicenseState(nextState);
    });

    const handleGlobalUpgrade = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: string }>).detail;
      setUpgradeReason(detail?.reason);
      setUpgradeModalOpen(true);
    };

    window.addEventListener('redactzero:open-upgrade', handleGlobalUpgrade);
    return () => {
      unsubscribe();
      window.removeEventListener('redactzero:open-upgrade', handleGlobalUpgrade);
    };
  }, []);

  const openUpgradeModal = useCallback((reason?: string) => {
    setUpgradeReason(reason);
    setUpgradeModalOpen(true);
  }, []);

  /** 更新目前作用中檔案的狀態 */
  const updateActiveFile = useCallback(
    (updater: (file: WorkspaceFile) => WorkspaceFile) => {
      if (!activeFile) return;
      const targetId = activeFile.id;
      setFiles((prev) => prev.map((f) => (f.id === targetId ? updater(f) : f)));
    },
    [activeFile],
  );

  /** 載入一或多個本機 PDF 檔案，並立即於本機執行 Auto-PII 掃描 */
  const handleLoadFiles = useCallback(
    async (incomingList: FileList | File[]) => {
      setErrorBanner(null);
      const pdfFiles = Array.from(incomingList).filter(
        (file) =>
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'),
      );

      if (pdfFiles.length === 0) {
        setErrorBanner('Please select valid PDF files (.pdf).');
        return;
      }

      // 檢查多檔批次權限
      const totalCountAfterAdd = files.length + pdfFiles.length;
      if (totalCountAfterAdd > PLAN_LIMITS.FREE_MAX_FILES && !licenseState.isPro) {
        if (pdfFiles.length > 1 || files.length >= 1) {
          // 若使用者一次選多檔或想追加批次檔，免費版僅載入第一檔並提示批次需 Pro
          openUpgradeModal(
            'Batch multi-file PDF redaction with ZIP export requires RedactZero Pro. Loading the first PDF for single-file editing.',
          );
        }
      }

      const filesToProcess = licenseState.isPro
        ? pdfFiles.slice(0, PLAN_LIMITS.PRO_MAX_FILES - files.length)
        : [pdfFiles[0]];

      if (filesToProcess.length === 0) {
        setErrorBanner(
          `Maximum batch limit of ${PLAN_LIMITS.PRO_MAX_FILES} PDFs reached.`,
        );
        return;
      }

      setIsLoadingFiles(true);
      try {
        const loadedEntries: WorkspaceFile[] = [];

        for (const file of filesToProcess) {
          const arrayBuffer = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuffer);
          // 傳入 .slice() 防止 pdfjs worker 轉移 ArrayBuffer 導致原始位元組失效
          const pdfDoc = await loadPdfDocument(rawBytes.slice());
          const pageCount: number = pdfDoc?.numPages ?? 1;

          loadedEntries.push({
            id: createUid('pdf'),
            name: file.name,
            bytes: rawBytes,
            pdfDoc,
            pageCount,
            boxes: [],
            piiMatches: [],
            auditReport: null,
          });
        }

        const nextFiles = licenseState.isPro
          ? [...files, ...loadedEntries]
          : loadedEntries;

        setFiles(nextFiles);
        const firstNew = loadedEntries[0];
        setActiveFileId(firstNew.id);
        setCurrentPageIndex(0);

        // 背景於本機執行 Auto-PII 掃描（0 bytes 上傳）
        setIsScanningPii(true);
        for (const entry of loadedEntries) {
          try {
            const scanResult = await scanPdfForPii(entry.bytes.slice());
            setFiles((prev) =>
              prev.map((f) =>
                f.id === entry.id
                  ? { ...f, piiMatches: scanResult.matches }
                  : f,
              ),
            );
          } catch {
            // 若為純掃描影像 PDF 導致文字抽取為空，不阻斷手動塗黑流程
          }
        }
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? `Unable to open PDF: ${err.message}`
            : 'Unable to open PDF. The file may be encrypted or corrupted.',
        );
      } finally {
        setIsLoadingFiles(false);
        setIsScanningPii(false);
      }
    },
    [files, licenseState.isPro, openUpgradeModal],
  );

  /** 自訂關鍵字重新掃描 */
  const handleScanCustomKeywords = async (keywords: string[]) => {
    if (!activeFile) return;
    setIsScanningPii(true);
    setErrorBanner(null);
    try {
      const scanResult = await scanPdfForPii(activeFile.bytes.slice(), keywords);
      // 保留先前已套用過的狀態比對
      const existingBoxKeys = new Set(
        activeFile.boxes.map(
          (b) => `${b.pageIndex}:${b.x.toFixed(3)}:${b.y.toFixed(3)}`,
        ),
      );
      const mergedMatches = scanResult.matches.map((m) => ({
        ...m,
        applied: existingBoxKeys.has(
          `${m.pageIndex}:${m.x.toFixed(3)}:${m.y.toFixed(3)}`,
        ),
      }));
      updateActiveFile((f) => ({ ...f, piiMatches: mergedMatches }));
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Custom keyword scan failed.',
      );
    } finally {
      setIsScanningPii(false);
    }
  };

  /** 手動拖曳新增遮蔽框 */
  const handleAddBox = (rect: NormalizedRect) => {
    const newBox: RedactionBox = {
      id: createUid('box'),
      pageIndex: currentPageIndex,
      source: 'manual',
      fillColor: options.fillColor,
      ...rect,
    };
    updateActiveFile((f) => ({
      ...f,
      boxes: [...f.boxes, newBox],
      auditReport: null,
    }));
  };

  /** 移除單一遮蔽框 */
  const handleRemoveBox = (boxId: string) => {
    updateActiveFile((f) => {
      const removed = f.boxes.find((b) => b.id === boxId);
      const nextBoxes = f.boxes.filter((b) => b.id !== boxId);
      // 若該框來自 Auto-PII，回復對應建議框為未套用狀態
      const nextMatches = removed
        ? f.piiMatches.map((m) =>
            m.pageIndex === removed.pageIndex &&
            Math.abs(m.x - removed.x) < 0.002 &&
            Math.abs(m.y - removed.y) < 0.002
              ? { ...m, applied: false }
              : m,
          )
        : f.piiMatches;
      return {
        ...f,
        boxes: nextBoxes,
        piiMatches: nextMatches,
        auditReport: null,
      };
    });
  };

  /** 清除目前頁所有遮蔽框 */
  const handleClearPageBoxes = (pageIndex: number) => {
    updateActiveFile((f) => ({
      ...f,
      boxes: f.boxes.filter((b) => b.pageIndex !== pageIndex),
      piiMatches: f.piiMatches.map((m) =>
        m.pageIndex === pageIndex ? { ...m, applied: false } : m,
      ),
      auditReport: null,
    }));
  };

  /** 點擊畫布上的單一 Auto-PII 黃色建議框 */
  const handleClickPiiSuggestion = (match: PiiMatch) => {
    const access = checkFeatureAccess('auto_pii_apply_all');
    if (!access.allowed) {
      openUpgradeModal(
        access.reason ||
          'One-click Auto-PII redaction is a Pro feature. You can still draw manual boxes for free.',
      );
      return;
    }

    const box: RedactionBox = {
      id: createUid('pii'),
      pageIndex: match.pageIndex,
      x: match.x,
      y: match.y,
      width: match.width,
      height: match.height,
      source: match.category === 'custom' ? 'custom_keyword' : 'auto_pii',
      category: match.category,
      matchedText: match.text,
      fillColor: options.fillColor,
    };

    updateActiveFile((f) => ({
      ...f,
      boxes: [...f.boxes, box],
      piiMatches: f.piiMatches.map((m) =>
        m.id === match.id ? { ...m, applied: true } : m,
      ),
      auditReport: null,
    }));
  };

  /** 一鍵套用所有 Auto-PII 建議框（Pro 專屬） */
  const handleApplyAllPii = () => {
    if (!activeFile) return;
    const access = checkFeatureAccess('auto_pii_apply_all');
    if (!access.allowed) {
      openUpgradeModal(access.reason);
      return;
    }

    const unapplied = activeFile.piiMatches.filter((m) => !m.applied);
    if (unapplied.length === 0) return;

    const newBoxes: RedactionBox[] = unapplied.map((m) => ({
      id: createUid('pii'),
      pageIndex: m.pageIndex,
      x: m.x,
      y: m.y,
      width: m.width,
      height: m.height,
      source: m.category === 'custom' ? 'custom_keyword' : 'auto_pii',
      category: m.category,
      matchedText: m.text,
      fillColor: options.fillColor,
    }));

    updateActiveFile((f) => ({
      ...f,
      boxes: [...f.boxes, ...newBoxes],
      piiMatches: f.piiMatches.map((m) => ({ ...m, applied: true })),
      auditReport: null,
    }));
  };

  /** 執行永久真塗黑、本地安全自檢並下載 */
  const handleExecuteRedaction = async () => {
    if (!activeFile) return;
    setErrorBanner(null);

    // 檢查頁數上限（免費版 3 頁）
    for (const file of files) {
      const pageAccess = checkFeatureAccess('unlimited_pages', {
        pageCount: file.pageCount,
      });
      if (!pageAccess.allowed) {
        openUpgradeModal(
          `"${file.name}" has ${file.pageCount} pages. Free plan supports up to ${FREE_MAX_PAGES} pages per PDF. Upgrade to Pro for unlimited pages.`,
        );
        return;
      }
    }

    // 檢查多檔批次權限
    if (files.length > 1) {
      const batchAccess = checkFeatureAccess('batch_processing', {
        fileCount: files.length,
      });
      if (!batchAccess.allowed) {
        openUpgradeModal(batchAccess.reason);
        return;
      }
    }

    setIsRedacting(true);
    try {
      if (files.length > 1) {
        // Pro 批次模式：多檔真塗黑並打包 ZIP 下載
        const zipBlob = await redactBatchToZip(
          files.map((f) => ({
            name: f.name,
            bytes: f.bytes.slice(),
            boxes: f.boxes,
          })),
          options,
        );
        triggerBlobDownload(zipBlob, `redactzero-batch-${Date.now()}.zip`);
      } else {
        // 單檔模式：執行真塗黑 + 二次文字/Metadata 安全自檢
        const result = await redactPdf(
          activeFile.bytes.slice(),
          activeFile.boxes,
          options,
        );

        const redactedTerms = activeFile.boxes
          .map((b) => b.matchedText)
          .filter((t): t is string => Boolean(t && t.trim().length > 0));

        const report = await verifyRedactedPdf(
          result.pdfBytes.slice(),
          redactedTerms,
          result.redactedPageIndices,
        );

        const enrichedReport: AuditReport = {
          ...report,
          redactionBoxesCount: activeFile.boxes.length,
          dpiUsed: options.dpi,
          modeUsed: options.mode,
          originalSizeBytes: activeFile.bytes.byteLength,
          outputSizeBytes: result.pdfBytes.byteLength,
        };

        updateActiveFile((f) => ({
          ...f,
          auditReport: enrichedReport,
        }));

        const pdfBlob = new Blob([result.pdfBytes.slice().buffer], {
          type: 'application/pdf',
        });
        triggerBlobDownload(pdfBlob, buildRedactedFilename(activeFile.name));
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? `Redaction failed: ${err.message}`
          : 'An unexpected error occurred during local PDF redaction.',
      );
    } finally {
      setIsRedacting(false);
    }
  };

  /** 下載 JSON 安全自檢稽核報告（Pro） */
  const handleDownloadAuditReport = () => {
    if (!activeFile?.auditReport) return;
    const payload = {
      tool: 'RedactZero (100% Offline Client-Side Redaction)',
      fileName: activeFile.name,
      ...activeFile.auditReport,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const base = activeFile.name.replace(/\.pdf$/i, '');
    triggerBlobDownload(blob, `${base}_security_audit.json`);
  };

  /** 移除工作台中的某個檔案 */
  const handleRemoveFile = (id: string) => {
    const remaining = files.filter((f) => f.id !== id);
    setFiles(remaining);
    if (activeFileId === id) {
      setActiveFileId(remaining[0]?.id ?? null);
      setCurrentPageIndex(0);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleLoadFiles(e.dataTransfer.files);
    }
  };

  const exceedsFreeLimit =
    Boolean(activeFile) &&
    !licenseState.isPro &&
    (activeFile?.pageCount ?? 0) > FREE_MAX_PAGES;

  return (
    <div id="workbench" className="w-full">
      {/* 隱藏的檔案輸入框 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple={licenseState.isPro}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleLoadFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* 錯誤通知條 */}
      {errorBanner && (
        <div
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          role="alert"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="rounded p-1 hover:bg-rose-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 尚未載入 PDF：顯示高信任感拖曳上傳區 */}
      {!activeFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={handleDrop}
          className={`relative rounded-2xl border-2 border-dashed p-8 text-center transition sm:p-12 ${
            isDraggingOver
              ? 'border-[#10B981] bg-emerald-50/70'
              : 'border-slate-300 bg-white shadow-xl shadow-slate-900/5 hover:border-slate-400'
          }`}
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0F172A] text-[#10B981] shadow-md">
            <UploadCloud className="h-8 w-8" />
          </div>

          <h2 className="mt-5 text-xl font-bold text-slate-900 sm:text-2xl">
            Drop Your PDF Here to Redact Locally
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
            Your file never leaves your computer. All text destruction, Auto-PII scanning, and metadata scrubbing happen strictly inside your browser memory.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoadingFiles}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-slate-800 disabled:opacity-60"
            >
              <FileText className="h-4 w-4 text-[#10B981]" />
              <span>{isLoadingFiles ? 'Opening PDF locally...' : 'Select PDF File'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!licenseState.isPro) {
                  openUpgradeModal(
                    'Batch multi-file PDF redaction with ZIP export is available in RedactZero Pro ($19 Lifetime).',
                  );
                  return;
                }
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Files className="h-4 w-4 text-slate-500" />
              <span>Batch Mode</span>
              {!licenseState.isPro && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  PRO
                </span>
              )}
            </button>
          </div>

          {/* 底部信任指標列 */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-100 pt-5 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 text-[#10B981]" />
              Works in Airplane Mode
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
              True Destructive Rasterization (No Fake Boxes)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[#10B981]" />
              Free up to {FREE_MAX_PAGES} pages · No watermarks
            </span>
          </div>
        </div>
      ) : (
        /* 已載入 PDF：三欄互動工作台 */
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-900/5 sm:p-4">
          {/* 工作台頂部檔案資訊與批次列 */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {files.map((f) => {
                const isSelected = f.id === activeFile.id;
                return (
                  <div
                    key={f.id}
                    className={`inline-flex max-w-[240px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      isSelected
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFileId(f.id);
                        setCurrentPageIndex(0);
                      }}
                      className="flex min-w-0 items-center gap-1.5 truncate"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                      <span className="truncate">{f.name}</span>
                      <span className="shrink-0 opacity-75">({f.pageCount}p)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(f.id)}
                      aria-label={`Remove ${f.name}`}
                      className="rounded p-0.5 opacity-70 hover:bg-white/20 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  if (!licenseState.isPro) {
                    openUpgradeModal(
                      'Adding multiple PDFs for batch ZIP export requires RedactZero Pro.',
                    );
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-400 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add PDF</span>
                {!licenseState.isPro && <Crown className="h-3 w-3 text-amber-500" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setFiles([]);
                setActiveFileId(null);
                setCurrentPageIndex(0);
                setErrorBanner(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Close All</span>
            </button>
          </div>

          {/* 免費版超過 3 頁提示橫幅 */}
          {exceedsFreeLimit && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  This PDF has <strong>{activeFile.pageCount} pages</strong>. Free plan exports up to{' '}
                  <strong>{FREE_MAX_PAGES} pages</strong>. You can preview & mark boxes now, then unlock Pro ($19 once) to export all pages.
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  openUpgradeModal(
                    `Unlock unlimited pages to export all ${activeFile.pageCount} pages of "${activeFile.name}".`,
                  )
                }
                className="shrink-0 rounded-lg bg-[#0F172A] px-3 py-1.5 font-semibold text-white transition hover:bg-slate-800"
              >
                Unlock Unlimited Pages
              </button>
            </div>
          )}

          {/* 主體三欄排版：左頁碼欄 + 中央畫布 + 右側 PII 與輸出面板 */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* 左側頁碼列表 */}
            <div className="lg:col-span-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Pages ({activeFile.pageCount})
                </p>
                <div className="flex gap-1.5 overflow-x-auto pb-1 lg:max-h-[640px] lg:flex-col lg:overflow-y-auto lg:pb-0">
                  {Array.from({ length: activeFile.pageCount }, (_, idx) => {
                    const boxCount = activeFile.boxes.filter(
                      (b) => b.pageIndex === idx,
                    ).length;
                    const piiCount = activeFile.piiMatches.filter(
                      (m) => m.pageIndex === idx && !m.applied,
                    ).length;
                    const isActive = idx === currentPageIndex;
                    const lockedForFree = !licenseState.isPro && idx >= FREE_MAX_PAGES;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCurrentPageIndex(idx)}
                        className={`flex shrink-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition lg:w-full ${
                          isActive
                            ? 'border-[#0F172A] bg-[#0F172A] font-semibold text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span>Page {idx + 1}</span>
                          {lockedForFree && (
                            <Lock
                              className={`h-3 w-3 ${
                                isActive ? 'text-amber-300' : 'text-amber-500'
                              }`}
                            />
                          )}
                        </span>
                        <span className="flex items-center gap-1">
                          {boxCount > 0 && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                isActive
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-slate-900 text-white'
                              }`}
                              title={`${boxCount} applied redaction box(es)`}
                            >
                              {boxCount}
                            </span>
                          )}
                          {piiCount > 0 && (
                            <span
                              className="rounded bg-amber-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-950"
                              title={`${piiCount} unapplied Auto-PII match(es)`}
                            >
                              {piiCount}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 中央 PDF 畫布編輯器 */}
            <div className="min-h-[540px] lg:col-span-6 xl:col-span-7">
              <PdfCanvasEditor
                pdfDoc={activeFile.pdfDoc}
                currentPageIndex={currentPageIndex}
                pageCount={activeFile.pageCount}
                boxes={activeFile.boxes}
                piiMatches={activeFile.piiMatches}
                options={options}
                isPageLockedForFree={
                  !licenseState.isPro && currentPageIndex >= FREE_MAX_PAGES
                }
                onPageChange={setCurrentPageIndex}
                onAddBox={handleAddBox}
                onRemoveBox={handleRemoveBox}
                onClearPageBoxes={handleClearPageBoxes}
                onClickPiiSuggestion={handleClickPiiSuggestion}
              />
            </div>

            {/* 右側 Auto-PII 與輸出控制面板 */}
            <div className="lg:col-span-4 xl:col-span-3">
              <PiiSidebar
                isPro={licenseState.isPro}
                isScanningPii={isScanningPii}
                isRedacting={isRedacting}
                piiMatches={activeFile.piiMatches}
                totalBoxesCount={activeFile.boxes.length}
                isBatchMode={isBatchMode}
                batchFileCount={files.length}
                options={options}
                auditReport={activeFile.auditReport}
                defaultPiiFocus={defaultPiiFocus}
                onOptionsChange={(partial) =>
                  setOptions((prev) => ({ ...prev, ...partial }))
                }
                onScanCustomKeywords={handleScanCustomKeywords}
                onApplyAllPii={handleApplyAllPii}
                onJumpToPage={(pageIdx) => setCurrentPageIndex(pageIdx)}
                onExecuteRedaction={handleExecuteRedaction}
                onDownloadAuditReport={handleDownloadAuditReport}
                onRequirePro={(reason) => openUpgradeModal(reason)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Pro 升級與 License 啟用彈窗 */}
      <UpgradeModal
        isOpen={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        triggerReason={upgradeReason}
        licenseState={licenseState}
        onLicenseActivated={(nextState) => setLicenseState(nextState)}
      />
    </div>
  );
};
