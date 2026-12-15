// RedactZero 脫敏後本地端安全自檢驗證器
// 重新解析輸出 PDF 的底層文字流與 Metadata，以零信任原則驗證敏感詞殘留數為 0 且 Metadata 全數清空。

import { PDFDocument } from 'pdf-lib';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { loadPdfDocument } from './pdfjsSetup';
import {
  DEFAULT_REDACTION_OPTIONS,
  type AuditReport,
  type MetadataSummary,
  type RedactionDpi,
  type RedactionMode,
} from './types';

/** 安全自檢選配的補充上下文資訊（由引擎呼叫時填入） */
export interface VerifyContext {
  redactionBoxesCount?: number;
  dpiUsed?: RedactionDpi;
  modeUsed?: RedactionMode;
  originalSizeBytes?: number;
}

/** 判斷是否為 pdf.js TextItem */
function isTextItem(item: unknown): item is TextItem {
  return (
    typeof item === 'object' &&
    item !== null &&
    'str' in item &&
    typeof (item as TextItem).str === 'string'
  );
}

/** 讀取並彙整 PDF 內建 Info Dictionary Metadata 中仍殘留的非空欄位 */
function extractRemainingMetadata(pdfDoc: PDFDocument): MetadataSummary {
  const remaining: MetadataSummary = {};

  const title = pdfDoc.getTitle()?.trim();
  if (title) remaining.title = title;

  const author = pdfDoc.getAuthor()?.trim();
  if (author) remaining.author = author;

  const subject = pdfDoc.getSubject()?.trim();
  if (subject) remaining.subject = subject;

  const keywords = pdfDoc.getKeywords()?.trim();
  if (keywords) remaining.keywords = keywords;

  const creator = pdfDoc.getCreator()?.trim();
  if (creator) remaining.creator = creator;

  const producer = pdfDoc.getProducer()?.trim();
  if (producer) remaining.producer = producer;

  const creationDate = pdfDoc.getCreationDate();
  if (creationDate && !Number.isNaN(creationDate.getTime())) {
    remaining.creationDate = creationDate.toISOString();
  }

  const modificationDate = pdfDoc.getModificationDate();
  if (modificationDate && !Number.isNaN(modificationDate.getTime())) {
    remaining.modificationDate = modificationDate.toISOString();
  }

  return remaining;
}

/** 將字串進行空白正規化與小寫化，避免換行或多重空白造成漏檢 */
function normalizeForComparison(input: string): string {
  return input.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * 針對脫敏後的 PDF 位元組執行完整安全自檢：
 * 1. 使用 pdf-lib 檢查所有關鍵 Metadata 欄位是否已徹底清空。
 * 2. 使用 pdf.js 重新抽取整份 PDF 全部文字層，核對每個被遮蔽敏感詞是否完全不存在。
 */
export async function verifyRedactedPdf(
  pdfBytes: Uint8Array,
  redactedTerms: string[],
  redactedPageIndices: number[],
  context?: VerifyContext,
): Promise<AuditReport> {
  // 1. 透過 pdf-lib 檢查殘留 Metadata（updateMetadata: false 確保不主動寫入新時間戳）
  const libDoc = await PDFDocument.load(pdfBytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  });
  const remainingMetadata = extractRemainingMetadata(libDoc);
  const metadataCleared = Object.keys(remainingMetadata).length === 0;

  // 2. 透過 pdf.js 重新抽取所有頁面的文字流
  const pdfJsDoc = await loadPdfDocument(pdfBytes);
  const totalPages = pdfJsDoc.numPages;
  const pageTexts: string[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const page = await pdfJsDoc.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = textContent.items
        .filter(isTextItem)
        .map((item) => item.str)
        .join(' ');
      pageTexts.push(text);
    }
  } finally {
    await pdfJsDoc.destroy();
  }

  const combinedText = pageTexts.join('\n');
  const normalizedFullText = normalizeForComparison(combinedText);
  const compactFullText = normalizedFullText.replace(/\s+/g, '');

  // 3. 比對敏感詞清單（去重、不區分大小寫）
  const uniqueTerms = Array.from(
    new Set(redactedTerms.map((term) => term.trim()).filter((term) => term.length > 0)),
  );

  const leakedTerms: string[] = [];
  for (const term of uniqueTerms) {
    const normalizedTerm = normalizeForComparison(term);
    const compactTerm = normalizedTerm.replace(/\s+/g, '');

    if (
      (normalizedTerm.length > 0 && normalizedFullText.includes(normalizedTerm)) ||
      (compactTerm.length >= 4 && compactFullText.includes(compactTerm))
    ) {
      leakedTerms.push(term);
    }
  }

  const leakedTextCount = leakedTerms.length;
  const uniqueRedactedPages = Array.from(new Set(redactedPageIndices));

  return {
    passed: leakedTextCount === 0 && metadataCleared,
    leakedTextCount,
    leakedTerms,
    checkedTermsCount: uniqueTerms.length,
    metadataCleared,
    remainingMetadata,
    totalPages,
    redactedPagesCount: uniqueRedactedPages.length,
    redactionBoxesCount: context?.redactionBoxesCount ?? 0,
    dpiUsed: context?.dpiUsed ?? DEFAULT_REDACTION_OPTIONS.dpi,
    modeUsed: context?.modeUsed ?? DEFAULT_REDACTION_OPTIONS.mode,
    originalSizeBytes: context?.originalSizeBytes ?? pdfBytes.byteLength,
    outputSizeBytes: pdfBytes.byteLength,
    timestamp: new Date().toISOString(),
  };
}
