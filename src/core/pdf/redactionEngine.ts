// RedactZero 核心本地端 PDF 真塗黑引擎（True Destructive Redaction）
// 將含有遮蔽框的頁面（或 Full Flatten 全部頁面）高解析光柵化並繪製實心遮蔽塊後重組為新 PDF，
// 物理性徹底銷毀底層隱藏文字流，並強制清除所有 PDF Metadata。

import JSZip from 'jszip';
import { PDFDocument, PDFName } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { isBrowserEnvironment, loadPdfDocument, renderPageToCanvas } from './pdfjsSetup';
import { verifyRedactedPdf } from './securityVerifier';
import {
  DEFAULT_REDACTION_OPTIONS,
  type RedactionBox,
  type RedactionDpi,
  type RedactionOptions,
  type RedactionResult,
} from './types';

/** 單頁光柵化請求參數（供自訂 pageRenderer 依賴注入使用） */
export interface PageRasterizeRequest {
  /** 頁碼索引（0-based） */
  pageIndex: number;
  /** 原始頁面寬度（PDF 點數 pt） */
  pageWidthPt: number;
  /** 原始頁面高度（PDF 點數 pt） */
  pageHeightPt: number;
  /** 目標輸出 DPI */
  dpi: RedactionDpi;
  /** 套用於該頁的遮蔽框清單 */
  boxes: RedactionBox[];
  /** 完整合併後的執行選項 */
  options: RedactionOptions;
}

/** 光柵化後的影像資料 */
export interface RasterizedPageImage {
  bytes: Uint8Array;
  format: 'png' | 'jpeg';
}

/** 可注入的單頁光柵化渲染器介面（讓無 DOM 的 Node 單元測試亦可完整驗證真塗黑流程） */
export type PageRasterizer = (request: PageRasterizeRequest) => Promise<RasterizedPageImage>;

/** 真塗黑執行選項（擴充 Partial<RedactionOptions>，支援可選依賴注入） */
export interface RedactionExecutionOptions extends Partial<RedactionOptions> {
  /** 自訂頁面光柵化函式（未提供時於瀏覽器自動使用 Canvas，於 Node 環境使用內建純 JS PNG 光柵化器） */
  pageRenderer?: PageRasterizer;
  /** 額外要納入安全自檢比對的敏感詞清單（會與 boxes.matchedText 自動合併去重） */
  extraAuditTerms?: string[];
  /** 是否在脫敏完成後自動執行本地端安全自檢（預設 true） */
  runAudit?: boolean;
}

/** 批次脫敏輸入項目 */
export interface BatchRedactionInput {
  name: string;
  bytes: Uint8Array;
  boxes: RedactionBox[];
}

/** 解析 Hex 色碼為 RGB 數值（無效色碼預設回傳純黑 #000000） */
function parseHexColor(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      Number.parseInt(cleaned.slice(0, 2), 16),
      Number.parseInt(cleaned.slice(2, 4), 16),
      Number.parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      Number.parseInt(cleaned[0] + cleaned[0], 16),
      Number.parseInt(cleaned[1] + cleaned[1], 16),
      Number.parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  return [0, 0, 0];
}

/** 依據背景色亮度決定高對比標籤文字顏色 */
function getContrastTextColor(hexColor: string): string {
  const [r, g, b] = parseHexColor(hexColor);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? '#000000' : '#ffffff';
}

/** 將瀏覽器 Canvas 匯出為指定格式的影像 Uint8Array */
async function canvasToImageBytes(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpeg',
  jpegQuality: number,
): Promise<Uint8Array> {
  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';

  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, mimeType, format === 'jpeg' ? jpegQuality : undefined);
    });
    if (blob) {
      const buffer = await blob.arrayBuffer();
      return new Uint8Array(buffer);
    }
  }

  // Fallback：改以 dataURL 解碼
  const dataUrl = canvas.toDataURL(mimeType, format === 'jpeg' ? jpegQuality : undefined);
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 瀏覽器環境：透過 pdf.js 渲染頁面至離屏 Canvas 並覆寫實心遮蔽塊與標籤 */
async function rasterizePageInBrowser(
  pdfJsDoc: PDFDocumentProxy,
  request: PageRasterizeRequest,
): Promise<RasterizedPageImage> {
  const { pageIndex, dpi, boxes, options } = request;
  const scale = dpi / 72;
  const canvas = document.createElement('canvas');

  try {
    const { width, height } = await renderPageToCanvas(pdfJsDoc, pageIndex + 1, canvas, scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('無法取得瀏覽器 Canvas 2D 環境進行真塗黑繪製');
    }

    // 在光柵化後的畫布上以不透明實心色塊覆蓋所有遮蔽區域
    for (const box of boxes) {
      const fillColor = box.fillColor || options.fillColor || '#000000';
      const rx = Math.max(0, Math.floor(box.x * width));
      const ry = Math.max(0, Math.floor(box.y * height));
      const rw = Math.max(1, Math.ceil(box.width * width));
      const rh = Math.max(1, Math.ceil(box.height * height));

      ctx.save();
      ctx.fillStyle = fillColor;
      ctx.fillRect(rx, ry, rw, rh);

      const labelToDraw = box.label ?? (options.showLabel ? options.labelText : undefined);
      if (labelToDraw && labelToDraw.trim().length > 0 && rw >= 16 && rh >= 10) {
        const text = labelToDraw.trim();
        let fontSize = Math.max(8, Math.floor(rh * 0.58));
        ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
        const measuredWidth = ctx.measureText(text).width;
        if (measuredWidth > rw * 0.88 && measuredWidth > 0) {
          fontSize = Math.max(7, Math.floor(fontSize * ((rw * 0.88) / measuredWidth)));
          ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
        }
        ctx.fillStyle = getContrastTextColor(fillColor);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, rx + rw / 2, ry + rh / 2, rw * 0.92);
      }

      ctx.restore();
    }

    const format = options.imageFormat === 'jpeg' ? 'jpeg' : 'png';
    const quality = options.jpegQuality ?? 0.92;
    const bytes = await canvasToImageBytes(canvas, format, quality);
    return { bytes, format };
  } finally {
    // 釋放離屏 Canvas 記憶體
    canvas.width = 0;
    canvas.height = 0;
  }
}

// ---------- 純 TypeScript 零依賴 PNG 編碼器（供無 DOM 的 Node 測試環境預設光柵化使用） ----------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    c = CRC32_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < data.length; i += 1) {
    a = (a + data[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeUint32BE(chunk, 0, data.length);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeUint32BE(chunk, 8 + data.length, crc);
  return chunk;
}

/** 將未壓縮資料封裝為合法 RFC 1950 zlib 資料流（stored blocks） */
function wrapZlibStored(raw: Uint8Array): Uint8Array {
  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  let pos = 0;
  // zlib header（CMF=0x78, FLG=0x01）
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let b = 0; b < blockCount; b += 1) {
    const len = Math.min(MAX_BLOCK, raw.length - offset);
    const isFinal = b === blockCount - 1 ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }

  writeUint32BE(out, pos, adler32(raw));
  return out;
}

/** 在無瀏覽器 DOM 環境下，產生白底加上實心遮蔽色塊的標準 RGB PNG 影像 */
function rasterizePageFallbackNode(request: PageRasterizeRequest): RasterizedPageImage {
  const { pageWidthPt, pageHeightPt, boxes, options } = request;
  const maxDim = 256;
  const aspect = pageWidthPt > 0 && pageHeightPt > 0 ? pageWidthPt / pageHeightPt : 0.77;
  const width = aspect >= 1 ? maxDim : Math.max(16, Math.round(maxDim * aspect));
  const height = aspect >= 1 ? Math.max(16, Math.round(maxDim / aspect)) : maxDim;

  // 每列開頭 1 byte filter type (0) + width * 3 bytes RGB
  const stride = 1 + width * 3;
  const raw = new Uint8Array(stride * height);

  // 初始化白底（255, 255, 255），每列第 0 位元組為 PNG filter=0
  raw.fill(255);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
  }

  // 繪製不透明實心遮蔽色塊
  for (const box of boxes) {
    const [r, g, b] = parseHexColor(box.fillColor || options.fillColor || '#000000');
    const x0 = Math.max(0, Math.floor(box.x * width));
    const y0 = Math.max(0, Math.floor(box.y * height));
    const x1 = Math.min(width, Math.ceil((box.x + box.width) * width));
    const y1 = Math.min(height, Math.ceil((box.y + box.height) * height));

    for (let y = y0; y < y1; y += 1) {
      const rowStart = y * stride + 1;
      for (let x = x0; x < x1; x += 1) {
        const px = rowStart + x * 3;
        raw[px] = r;
        raw[px + 1] = g;
        raw[px + 2] = b;
      }
    }
  }

  const ihdr = new Uint8Array(13);
  writeUint32BE(ihdr, 0, width);
  writeUint32BE(ihdr, 4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', wrapZlibStored(raw));
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let cursor = 0;
  png.set(signature, cursor);
  cursor += signature.length;
  png.set(ihdrChunk, cursor);
  cursor += ihdrChunk.length;
  png.set(idatChunk, cursor);
  cursor += idatChunk.length;
  png.set(iendChunk, cursor);

  return { bytes: png, format: 'png' };
}

/**
 * 強制徹底清空 PDF 的所有 Metadata（包含 Info Dictionary 與 XMP Metadata Stream）
 * 直接從 PDF Trailer 移除 Info 參照與 Catalog 的 Metadata 鍵，防止 pdf-lib 預設寫入 Producer/Creator/日期。
 */
function stripAllMetadata(pdfDoc: PDFDocument): void {
  pdfDoc.setTitle('');
  pdfDoc.setAuthor('');
  pdfDoc.setSubject('');
  pdfDoc.setKeywords([]);
  pdfDoc.setCreator('');
  pdfDoc.setProducer('');

  // 移除 Catalog 內的 XMP Metadata 串流（若存在）
  const catalog = pdfDoc.catalog;
  if (catalog.has(PDFName.of('Metadata'))) {
    catalog.delete(PDFName.of('Metadata'));
  }

  // 直接從 Trailer 移除 Info Dictionary 參照，確保輸出檔案 100% 不含任何 Metadata 鍵值
  const trailerInfo = pdfDoc.context.trailerInfo;
  if (trailerInfo.Info) {
    delete trailerInfo.Info;
  }
}

/**
 * 執行 True Destructive Redaction（真永久塗黑）：
 * - Hybrid Mode：僅將含有遮蔽框的頁面光柵化重建（徹底銷毀底層隱藏文字流），未遮蔽頁以 pdf-lib 原樣拷貝保留向量品質。
 * - Full Flatten Mode：將整份 PDF 所有頁面全部光柵化重建。
 * - 強制淨空所有 PDF Metadata（當 stripMetadata 為 true）。
 * - 預設自動呼叫 verifyRedactedPdf 產出安全自檢 AuditReport。
 */
export async function redactPdf(
  pdfBytes: Uint8Array,
  boxes: RedactionBox[],
  options?: RedactionExecutionOptions,
): Promise<RedactionResult> {
  const mergedOptions: RedactionOptions = {
    ...DEFAULT_REDACTION_OPTIONS,
    ...options,
  };

  const sourceDoc = await PDFDocument.load(pdfBytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  });
  const totalPages = sourceDoc.getPageCount();
  const outputDoc = await PDFDocument.create();

  // 依頁碼分組遮蔽框
  const boxesByPage = new Map<number, RedactionBox[]>();
  for (const box of boxes) {
    if (box.pageIndex < 0 || box.pageIndex >= totalPages) {
      continue;
    }
    const list = boxesByPage.get(box.pageIndex) ?? [];
    list.push(box);
    boxesByPage.set(box.pageIndex, list);
  }

  // 決定哪些頁面需要執行光柵化真塗黑
  const pagesToRasterize = new Set<number>();
  if (mergedOptions.mode === 'full_flatten') {
    for (let i = 0; i < totalPages; i += 1) {
      pagesToRasterize.add(i);
    }
  } else {
    for (const pageIndex of boxesByPage.keys()) {
      pagesToRasterize.add(pageIndex);
    }
  }

  // 僅在需要瀏覽器預設光柵化時才載入 pdf.js 文件
  let pdfJsDoc: PDFDocumentProxy | null = null;
  const needBrowserPdfJs = pagesToRasterize.size > 0 && !options?.pageRenderer && isBrowserEnvironment();

  try {
    if (needBrowserPdfJs) {
      pdfJsDoc = await loadPdfDocument(pdfBytes);
    }

    const redactedPageIndices: number[] = [];

    for (let pageIndex = 0; pageIndex < totalPages; pageIndex += 1) {
      if (!pagesToRasterize.has(pageIndex)) {
        // Hybrid Mode 未遮蔽頁面：原樣拷貝以保留向量文字清晰度與較小體積
        const [copiedPage] = await outputDoc.copyPages(sourceDoc, [pageIndex]);
        outputDoc.addPage(copiedPage);
        continue;
      }

      const sourcePage = sourceDoc.getPage(pageIndex);
      const { width: pageWidthPt, height: pageHeightPt } = sourcePage.getSize();
      const pageBoxes = boxesByPage.get(pageIndex) ?? [];

      const rasterRequest: PageRasterizeRequest = {
        pageIndex,
        pageWidthPt,
        pageHeightPt,
        dpi: mergedOptions.dpi,
        boxes: pageBoxes,
        options: mergedOptions,
      };

      let rasterized: RasterizedPageImage;
      if (options?.pageRenderer) {
        rasterized = await options.pageRenderer(rasterRequest);
      } else if (pdfJsDoc) {
        rasterized = await rasterizePageInBrowser(pdfJsDoc, rasterRequest);
      } else {
        rasterized = rasterizePageFallbackNode(rasterRequest);
      }

      // 建立空白新頁面並將光柵化影像滿版嵌入，原始文字流完全不復存在
      const embeddedImage =
        rasterized.format === 'jpeg'
          ? await outputDoc.embedJpg(rasterized.bytes)
          : await outputDoc.embedPng(rasterized.bytes);

      const newPage = outputDoc.addPage([pageWidthPt, pageHeightPt]);
      newPage.drawImage(embeddedImage, {
        x: 0,
        y: 0,
        width: pageWidthPt,
        height: pageHeightPt,
      });

      redactedPageIndices.push(pageIndex);
    }

    if (mergedOptions.stripMetadata) {
      stripAllMetadata(outputDoc);
    }

    const outputBytes = await outputDoc.save({
      useObjectStreams: true,
    });

    const shouldAudit = options?.runAudit !== false;
    let auditReport: RedactionResult['auditReport'];

    if (shouldAudit) {
      const termsToCheck: string[] = [];
      for (const box of boxes) {
        if (box.matchedText && box.matchedText.trim().length > 0) {
          termsToCheck.push(box.matchedText.trim());
        }
      }
      if (options?.extraAuditTerms) {
        for (const term of options.extraAuditTerms) {
          if (term.trim().length > 0) {
            termsToCheck.push(term.trim());
          }
        }
      }

      auditReport = await verifyRedactedPdf(outputBytes, termsToCheck, redactedPageIndices, {
        redactionBoxesCount: boxes.length,
        dpiUsed: mergedOptions.dpi,
        modeUsed: mergedOptions.mode,
        originalSizeBytes: pdfBytes.byteLength,
      });
    }

    return {
      pdfBytes: outputBytes,
      redactedPageIndices,
      auditReport,
    };
  } finally {
    if (pdfJsDoc) {
      await pdfJsDoc.destroy();
    }
  }
}

/** 清理輸出檔名並確保帶有 _redacted.pdf 後綴且不與同批次重名 */
function buildUniqueRedactedFileName(originalName: string, usedNames: Set<string>): string {
  const sanitized = originalName.replace(/[\\/:*?"<>|]/g, '_').trim() || 'document.pdf';
  const baseName = sanitized.replace(/\.pdf$/i, '');
  let candidate = `${baseName}_redacted.pdf`;
  let counter = 2;

  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${baseName}_redacted_${counter}.pdf`;
    counter += 1;
  }

  usedNames.add(candidate.toLowerCase());
  return candidate;
}

/**
 * 批次脫敏多份 PDF 檔案並打包為單一 ZIP Blob 下載
 */
export async function redactBatchToZip(
  files: BatchRedactionInput[],
  options?: RedactionExecutionOptions,
): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const file of files) {
    const result = await redactPdf(file.bytes, file.boxes, options);
    const outName = buildUniqueRedactedFileName(file.name, usedNames);
    zip.file(outName, result.pdfBytes);
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
