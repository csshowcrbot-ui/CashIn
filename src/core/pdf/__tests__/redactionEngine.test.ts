// RedactZero 真塗黑引擎與安全自檢端到端自動化測試
// 動態建立含真實假個資與 Metadata 的測試 PDF，驗證脫敏後底層文字流徹底銷毀且 Metadata 全空。

import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { loadPdfDocument } from '../pdfjsSetup';
import { scanPdfForPii } from '../piiDetector';
import { redactBatchToZip, redactPdf, type PageRasterizer } from '../redactionEngine';
import { verifyRedactedPdf } from '../securityVerifier';
import type { RedactionBox } from '../types';

/** 輔助函式：動態建立含敏感個資與完整 Metadata 的多頁測試 PDF */
async function createSensitiveTestPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  // 寫入完整 Metadata 以驗證後續是否徹底淨空
  doc.setTitle('Confidential Tax Return 2026');
  doc.setAuthor('John Doe');
  doc.setSubject('SSN & Financial Disclosure');
  doc.setKeywords(['confidential', 'ssn', 'tax']);
  doc.setCreator('Acme Payroll System');
  doc.setProducer('Acme PDF Generator');
  doc.setCreationDate(new Date('2026-01-15T08:00:00Z'));
  doc.setModificationDate(new Date('2026-02-20T10:30:00Z'));

  // 第 1 頁：含高度敏感個資
  const page1 = doc.addPage([612, 792]);
  page1.drawText('Taxpayer SSN: 123-45-6789', { x: 72, y: 700, size: 14, font });
  page1.drawText('Contact Email: secret@example.com', { x: 72, y: 660, size: 14, font });
  page1.drawText('Prepared for John Doe', { x: 72, y: 620, size: 12, font });

  // 第 2 頁：不含敏感個資的公開附錄（用於驗證 Hybrid 模式保留向量文字）
  const page2 = doc.addPage([612, 792]);
  page2.drawText('Public Appendix Information', { x: 72, y: 700, size: 14, font });

  return doc.save();
}

/** 輔助函式：透過 pdf.js 獨立抽取 PDF 全部文字 */
async function extractAllText(pdfBytes: Uint8Array): Promise<string> {
  const pdfDoc = await loadPdfDocument(pdfBytes);
  const chunks: string[] = [];
  try {
    for (let i = 1; i <= pdfDoc.numPages; i += 1) {
      const page = await pdfDoc.getPage(i);
      const content = await page.getTextContent();
      const text = content.items
        .filter((item): item is TextItem => 'str' in item && typeof item.str === 'string')
        .map((item) => item.str)
        .join(' ');
      chunks.push(text);
    }
  } finally {
    await pdfDoc.destroy();
  }
  return chunks.join('\n');
}

describe('redactPdf 真塗黑引擎與 verifyRedactedPdf 安全自檢', () => {
  it('未脫敏原始 PDF 執行 verifyRedactedPdf 應明確偵測到敏感詞殘留與 Metadata 未清除', async () => {
    const rawPdf = await createSensitiveTestPdf();
    const report = await verifyRedactedPdf(rawPdf, ['123-45-6789', 'secret@example.com'], []);

    expect(report.passed).toBe(false);
    expect(report.leakedTextCount).toBe(2);
    expect(report.leakedTerms).toEqual(expect.arrayContaining(['123-45-6789', 'secret@example.com']));
    expect(report.metadataCleared).toBe(false);
    expect(report.remainingMetadata.author).toBe('John Doe');
    expect(report.remainingMetadata.title).toBe('Confidential Tax Return 2026');
  });

  it('Hybrid 模式應徹底銷毀遮蔽頁底層敏感文字與所有 Metadata，並保留未遮蔽頁向量文字', async () => {
    const rawPdf = await createSensitiveTestPdf();

    // 先透過 Auto-PII 掃描取得真實座標並轉換為 RedactionBox
    const { matches } = await scanPdfForPii(rawPdf);
    expect(matches.length).toBeGreaterThanOrEqual(2);

    const boxes: RedactionBox[] = matches.map((m) => ({
      id: `box-${m.id}`,
      pageIndex: m.pageIndex,
      x: m.x,
      y: m.y,
      width: m.width,
      height: m.height,
      source: 'auto_pii',
      category: m.category,
      matchedText: m.text,
      label: 'REDACTED',
      fillColor: '#000000',
    }));

    const result = await redactPdf(rawPdf, boxes, {
      mode: 'hybrid',
      dpi: 200,
      stripMetadata: true,
      showLabel: true,
    });

    expect(result.redactedPageIndices).toEqual([0]);
    expect(result.auditReport).toBeDefined();
    expect(result.auditReport?.passed).toBe(true);
    expect(result.auditReport?.leakedTextCount).toBe(0);
    expect(result.auditReport?.metadataCleared).toBe(true);
    expect(result.auditReport?.remainingMetadata).toEqual({});

    // 獨立呼叫 verifyRedactedPdf 進行二次嚴格斷言
    const independentReport = await verifyRedactedPdf(
      result.pdfBytes,
      ['123-45-6789', 'secret@example.com', 'John Doe'],
      result.redactedPageIndices,
    );
    expect(independentReport.passed).toBe(true);
    expect(independentReport.leakedTextCount).toBe(0);
    expect(independentReport.leakedTerms).toEqual([]);
    expect(independentReport.metadataCleared).toBe(true);
    expect(independentReport.remainingMetadata).toEqual({});
    expect(independentReport.totalPages).toBe(2);

    // 實際抽取輸出 PDF 全文：第 1 頁敏感字詞必須 100% 消失，第 2 頁公開附錄仍完整保留
    const extracted = await extractAllText(result.pdfBytes);
    expect(extracted).not.toContain('123-45-6789');
    expect(extracted).not.toContain('secret@example.com');
    expect(extracted).not.toContain('John Doe');
    expect(extracted).toContain('Public Appendix Information');
  });

  it('Full Flatten 模式應將所有頁面全部光柵化，徹底移除整份文件所有底層文字流', async () => {
    const rawPdf = await createSensitiveTestPdf();
    const boxes: RedactionBox[] = [
      {
        id: 'manual-1',
        pageIndex: 0,
        x: 0.1,
        y: 0.1,
        width: 0.5,
        height: 0.05,
        source: 'manual',
        matchedText: '123-45-6789',
      },
    ];

    const result = await redactPdf(rawPdf, boxes, {
      mode: 'full_flatten',
      dpi: 300,
      stripMetadata: true,
    });

    expect(result.redactedPageIndices).toEqual([0, 1]);
    expect(result.auditReport?.passed).toBe(true);
    expect(result.auditReport?.metadataCleared).toBe(true);

    const extracted = await extractAllText(result.pdfBytes);
    expect(extracted.trim()).toBe('');
  });

  it('應支援注入自訂 pageRenderer 以供無 DOM 環境客製化光柵化渲染與參數驗證', async () => {
    const rawPdf = await createSensitiveTestPdf();
    // 1x1 合法純黑 PNG（使用標準 atob 解碼，不依賴 Node Buffer 型別）
    const base64Png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const binary = atob(base64Png);
    const tinyBlackPng = Uint8Array.from(binary, (char) => char.charCodeAt(0));

    const mockRenderer = vi.fn<PageRasterizer>(async () => ({
      bytes: tinyBlackPng,
      format: 'png',
    }));

    const boxes: RedactionBox[] = [
      {
        id: 'box-custom',
        pageIndex: 0,
        x: 0.1,
        y: 0.1,
        width: 0.4,
        height: 0.04,
        source: 'manual',
        matchedText: '123-45-6789',
      },
    ];

    const result = await redactPdf(rawPdf, boxes, {
      dpi: 300,
      mode: 'hybrid',
      pageRenderer: mockRenderer,
    });

    expect(mockRenderer).toHaveBeenCalledTimes(1);
    expect(mockRenderer).toHaveBeenCalledWith(
      expect.objectContaining({
        pageIndex: 0,
        dpi: 300,
        boxes,
      }),
    );
    expect(result.auditReport?.passed).toBe(true);
    expect(result.auditReport?.leakedTextCount).toBe(0);
  });

  it('redactBatchToZip 應批次脫敏多份 PDF 並打包為有效 ZIP 檔案', async () => {
    const rawPdf = await createSensitiveTestPdf();
    const box: RedactionBox = {
      id: 'b1',
      pageIndex: 0,
      x: 0.1,
      y: 0.1,
      width: 0.6,
      height: 0.15,
      source: 'manual',
      matchedText: '123-45-6789',
    };

    const zipBlob = await redactBatchToZip(
      [
        { name: 'tax_2026.pdf', bytes: rawPdf, boxes: [box] },
        { name: 'tax_2026.pdf', bytes: rawPdf, boxes: [box] },
      ],
      { mode: 'hybrid', dpi: 150, stripMetadata: true },
    );

    expect(zipBlob.size).toBeGreaterThan(0);

    const zipBuffer = await zipBlob.arrayBuffer();
    const loadedZip = await JSZip.loadAsync(zipBuffer);
    const fileNames = Object.keys(loadedZip.files);

    expect(fileNames).toEqual(['tax_2026_redacted.pdf', 'tax_2026_redacted_2.pdf']);

    for (const fileName of fileNames) {
      const pdfBytes = await loadedZip.files[fileName].async('uint8array');
      const report = await verifyRedactedPdf(pdfBytes, ['123-45-6789', 'secret@example.com'], [0]);
      expect(report.passed).toBe(true);
      expect(report.metadataCleared).toBe(true);
    }
  });
});
