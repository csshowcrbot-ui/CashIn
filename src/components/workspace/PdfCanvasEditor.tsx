// RedactZero 互動式 PDF 畫布編輯器：渲染頁面、滑鼠拖曳建立正規化遮蔽框、點擊刪除、Auto-PII 黃色虛線預覽與縮放控制
import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Loader2,
  MousePointerClick,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { renderPageToCanvas } from '../../core/pdf/pdfjsSetup';
import type {
  NormalizedRect,
  PiiMatch,
  RedactionBox,
  RedactionOptions,
} from '../../core/pdf/types';

export interface PdfCanvasEditorProps {
  /** pdfjs-dist 載入後的 PDFDocumentProxy 實例 */
  pdfDoc: any;
  /** 目前檢視頁碼（0-based） */
  currentPageIndex: number;
  /** 總頁數 */
  pageCount: number;
  /** 本文件所有已套用的遮蔽框 */
  boxes: RedactionBox[];
  /** Auto-PII 掃描出的命中項目 */
  piiMatches: PiiMatch[];
  /** 目前輸出選項（用來預覽填色與自訂標籤） */
  options: RedactionOptions;
  /** 是否為免費版且超出頁數上限的檢視提示 */
  isPageLockedForFree?: boolean;
  onPageChange: (pageIndex: number) => void;
  onAddBox: (rect: NormalizedRect) => void;
  onRemoveBox: (boxId: string) => void;
  onClearPageBoxes: (pageIndex: number) => void;
  onClickPiiSuggestion: (match: PiiMatch) => void;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.2;
const ZOOM_STEP = 0.2;
const MIN_BOX_SIZE = 0.008;

/** 將數值限制於 0 ~ 1 區間 */
function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export const PdfCanvasEditor: React.FC<PdfCanvasEditorProps> = ({
  pdfDoc,
  currentPageIndex,
  pageCount,
  boxes,
  piiMatches,
  options,
  isPageLockedForFree = false,
  onPageChange,
  onAddBox,
  onRemoveBox,
  onClearPageBoxes,
  onClickPiiSuggestion,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState<number>(1.2);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  // 滑鼠拖曳建立遮蔽框狀態
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // 篩選目前頁面的遮蔽框與未套用的 PII 建議框
  const pageBoxes = boxes.filter((b) => b.pageIndex === currentPageIndex);
  const pageSuggestions = piiMatches.filter(
    (m) => m.pageIndex === currentPageIndex && !m.applied,
  );

  // 渲染 PDF 頁面至 Canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;

    let cancelled = false;
    setIsRendering(true);
    setRenderError(null);

    renderPageToCanvas(pdfDoc, currentPageIndex + 1, canvasRef.current, zoom)
      .then((size) => {
        if (!cancelled) {
          setCanvasSize(size);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderError(
            err instanceof Error ? err.message : 'Failed to render PDF page.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPageIndex, zoom]);

  /** 計算滑鼠指標相對於覆蓋層的正規化座標（0 ~ 1） */
  const getNormalizedPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = overlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // 僅接受主按鍵，且避免在現有框上觸發拖曳
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-box-interactive="true"]')) return;

    const pt = getNormalizedPoint(e);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    setDragCurrent(pt);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart || !dragCurrent) {
      setDragStart(null);
      setDragCurrent(null);
      return;
    }

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const x = Math.min(dragStart.x, dragCurrent.x);
    const y = Math.min(dragStart.y, dragCurrent.y);
    const width = Math.abs(dragCurrent.x - dragStart.x);
    const height = Math.abs(dragCurrent.y - dragStart.y);

    if (width >= MIN_BOX_SIZE && height >= MIN_BOX_SIZE) {
      onAddBox({ x, y, width, height });
    }

    setDragStart(null);
    setDragCurrent(null);
  };

  const draftRect: NormalizedRect | null =
    dragStart && dragCurrent
      ? {
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          width: Math.abs(dragCurrent.x - dragStart.x),
          height: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-100/80">
      {/* 頂部編輯工具列 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        {/* 頁碼導覽 */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(0, currentPageIndex - 1))}
            disabled={currentPageIndex <= 0}
            aria-label="Previous page"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[84px] text-center text-xs font-semibold text-slate-700">
            Page {currentPageIndex + 1} / {pageCount}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(pageCount - 1, currentPageIndex + 1))}
            disabled={currentPageIndex >= pageCount - 1}
            aria-label="Next page"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* 操作提示 */}
        <div className="hidden items-center gap-1.5 text-xs text-slate-500 xl:flex">
          <MousePointerClick className="h-3.5 w-3.5 text-slate-400" />
          <span>Drag to draw black-out box · Click any black box to remove</span>
        </div>

        {/* 縮放與清除目前頁 */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1.2)}
            className="min-w-[50px] rounded-lg border border-slate-200 px-2 py-1 text-center font-mono text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          {pageBoxes.length > 0 && (
            <button
              type="button"
              onClick={() => onClearPageBoxes(currentPageIndex)}
              className="ml-1 inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
              title="Remove all redaction boxes on this page"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Clear Page ({pageBoxes.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* 超過免費 3 頁的檢視提醒列 */}
      {isPageLockedForFree && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <span>
            You are previewing Page {currentPageIndex + 1}. Exporting PDFs with more than 3 pages requires RedactZero Pro.
          </span>
        </div>
      )}

      {/* 畫布捲動視窗 */}
      <div className="relative flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto flex min-h-[420px] items-start justify-center">
          <div
            className="relative inline-block select-none bg-white shadow-lg ring-1 ring-slate-300/80"
            style={{
              width: canvasSize.width > 0 ? `${canvasSize.width}px` : undefined,
              height: canvasSize.height > 0 ? `${canvasSize.height}px` : undefined,
            }}
          >
            {/* PDF 渲染畫布 */}
            <canvas ref={canvasRef} className="block" />

            {/* 互動覆蓋層（拖曳畫框 + 建議框 + 已套用黑框） */}
            <div
              ref={overlayRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="absolute inset-0 cursor-crosshair touch-none"
              aria-label="PDF redaction canvas overlay"
            >
              {/* Auto-PII 黃色虛線建議框 */}
              {pageSuggestions.map((match) => (
                <button
                  key={match.id}
                  type="button"
                  data-box-interactive="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClickPiiSuggestion(match);
                  }}
                  title={`Auto-PII (${match.category.toUpperCase()}): ${match.maskedPreview} — Click to redact`}
                  style={{
                    left: `${match.x * 100}%`,
                    top: `${match.y * 100}%`,
                    width: `${match.width * 100}%`,
                    height: `${match.height * 100}%`,
                  }}
                  className="group absolute rounded-[2px] border-2 border-dashed border-amber-500 bg-amber-300/25 transition hover:bg-amber-400/40 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <span className="pointer-events-none absolute -top-6 left-0 z-10 hidden whitespace-nowrap rounded bg-amber-950 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-100 shadow group-hover:block">
                    {match.category.toUpperCase()}: {match.maskedPreview}
                  </span>
                </button>
              ))}

              {/* 已套用的實心黑框（點擊即可移除） */}
              {pageBoxes.map((box) => (
                <button
                  key={box.id}
                  type="button"
                  data-box-interactive="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveBox(box.id);
                  }}
                  title="Click to remove this redaction box"
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.width * 100}%`,
                    height: `${box.height * 100}%`,
                    backgroundColor: box.fillColor || options.fillColor || '#000000',
                  }}
                  className="group absolute flex items-center justify-center overflow-hidden border border-slate-900/60 transition hover:ring-2 hover:ring-rose-500"
                >
                  {options.showLabel && (
                    <span className="pointer-events-none truncate px-1 font-mono text-[10px] font-bold tracking-wider text-white">
                      {box.label || options.labelText || 'REDACTED'}
                    </span>
                  )}
                  <span className="pointer-events-none absolute right-0.5 top-0.5 hidden rounded bg-rose-600 p-0.5 text-white shadow group-hover:flex">
                    <Trash2 className="h-2.5 w-2.5" />
                  </span>
                </button>
              ))}

              {/* 正在拖曳繪製中的暫時框 */}
              {draftRect && (
                <div
                  style={{
                    left: `${draftRect.x * 100}%`,
                    top: `${draftRect.y * 100}%`,
                    width: `${draftRect.width * 100}%`,
                    height: `${draftRect.height * 100}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-emerald-400 bg-slate-950/75"
                />
              )}
            </div>

            {/* 渲染中遮罩 */}
            {isRendering && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
                <div className="flex items-center gap-2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-medium text-white shadow">
                  <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" />
                  <span>Rendering page locally...</span>
                </div>
              </div>
            )}

            {/* 渲染錯誤提示 */}
            {renderError && (
              <div className="absolute inset-0 flex items-center justify-center bg-rose-50/95 p-6 text-center">
                <p className="text-sm font-medium text-rose-700">{renderError}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 底部圖例列 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-500">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-black" />
            Applied Redaction ({pageBoxes.length})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-amber-500 bg-amber-300/40" />
            Auto-PII Preview ({pageSuggestions.length})
          </span>
        </div>
        <span className="font-mono text-slate-400">100% Client-Side Canvas</span>
      </div>
    </div>
  );
};
