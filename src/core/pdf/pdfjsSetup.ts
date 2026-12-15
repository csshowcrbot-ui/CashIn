// RedactZero 統一 pdf.js 離線載入與 Canvas 渲染封裝
// 瀏覽器環境透過 Vite ?url 載入本地 Worker（零外連 CDN）；Node/Vitest 環境自動相容執行。

import type { PDFDocumentProxy } from 'pdfjs-dist';

type PdfJsModule = typeof import('pdfjs-dist');

let cachedPdfJsPromise: Promise<PdfJsModule> | null = null;

/** 判斷目前是否處於瀏覽器 DOM 環境 */
export function isBrowserEnvironment(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/**
 * 取得已妥善初始化 Worker 設定的 pdfjs-dist 模組（單例快取）
 * - 瀏覽器環境：透過 Vite `?url` 匯入本地打包的 `pdf.worker.min.mjs`，確保 100% 離線可用。
 * - Node / Vitest 環境：載入 `pdfjs-dist/legacy/build/pdf.mjs` 並預載本機 Worker 模組，避免 DOM API 缺失錯誤。
 */
export async function getPdfJs(): Promise<PdfJsModule> {
  if (cachedPdfJsPromise) {
    return cachedPdfJsPromise;
  }

  cachedPdfJsPromise = (async () => {
    if (isBrowserEnvironment()) {
      const pdfjsLib = await import('pdfjs-dist');
      const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      return pdfjsLib;
    }

    // Node / Vitest 測試環境：預先掛載 legacy worker 至全域，使 pdf.js 以內建假 Worker 安全離線運作
    const globalRef = globalThis as Record<string, unknown>;
    if (!globalRef.pdfjsWorker) {
      // @ts-expect-error pdfjs-dist legacy worker 模組未隨附 .d.ts 型別宣告
      const workerModule: unknown = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
      globalRef.pdfjsWorker = workerModule;
    }

    const legacyPdfJs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfJsModule;
    return legacyPdfJs;
  })();

  return cachedPdfJsPromise;
}

/**
 * 載入 PDF 位元組並回傳 PDFDocumentProxy
 * 會自動複製一份 Uint8Array，避免 pdf.js Worker 轉移 ArrayBuffer 導致呼叫方原始資料失效。
 */
export async function loadPdfDocument(pdfBytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjsLib = await getPdfJs();
  const safeCopy = pdfBytes.slice();

  const loadingTask = pdfjsLib.getDocument({
    data: safeCopy,
    // 100% 離線安全防護：停用外部字型/eval 動態執行並降低測試環境雜訊輸出
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: 0,
  });

  return loadingTask.promise;
}

/**
 * 將指定頁碼（1-based）的 PDF 頁面以指定縮放倍率渲染至 HTMLCanvasElement
 * 繪製前會先鋪設純白底色，確保透明背景頁面輸出為 JPEG/PNG 時不會出現黑底。
 */
export async function renderPageToCanvas(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
): Promise<{ width: number; height: number }> {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });

  const width = Math.max(1, Math.ceil(viewport.width));
  const height = Math.max(1, Math.ceil(viewport.height));

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('無法取得 Canvas 2D 繪圖環境（CanvasRenderingContext2D）');
  }

  // 先填滿白底，避免含透明圖層的 PDF 光柵化後底色變黑
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const renderTask = page.render({
    canvasContext: ctx,
    viewport,
  });

  await renderTask.promise;

  return { width, height };
}
