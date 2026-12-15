// RedactZero Auto-PII 偵測器單元與整合測試
// 涵蓋 SSN、合法/非法 Luhn 信用卡號、Email、美加與國際電話、IBAN、自訂關鍵字及 PDF 座標抽取。

import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { detectPiiInText, isValidLuhn, scanPdfForPii } from '../piiDetector';

describe('isValidLuhn 信用卡號 Luhn 校驗', () => {
  it('應接受合法的 Visa、Mastercard 與 Amex 測試卡號', () => {
    expect(isValidLuhn('4532015112830366')).toBe(true);
    expect(isValidLuhn('4532-0151-1283-0366')).toBe(true);
    expect(isValidLuhn('5425 2334 3010 9903')).toBe(true);
    expect(isValidLuhn('378282246310005')).toBe(true); // 15 碼 Amex
  });

  it('應拒絕校驗碼錯誤、長度不符或全為 0 的卡號', () => {
    expect(isValidLuhn('4532015112830367')).toBe(false); // 末碼錯誤
    expect(isValidLuhn('1234567890123456')).toBe(false); // 非法 Luhn
    expect(isValidLuhn('453201511283')).toBe(false); // 少於 13 碼
    expect(isValidLuhn('0000000000000000')).toBe(false); // 全 0
    expect(isValidLuhn('4532-ABCD-1283-0366')).toBe(false); // 含字母
  });
});

describe('detectPiiInText 純文字個資偵測', () => {
  it('應精準偵測美國 SSN 並排除無效區段', () => {
    const text = 'Primary SSN: 123-45-6789, Invalid: 000-12-3456, 666-12-3456, 901-12-3456.';
    const hits = detectPiiInText(text);
    const ssnHits = hits.filter((h) => h.category === 'ssn');

    expect(ssnHits).toHaveLength(1);
    expect(ssnHits[0].value).toBe('123-45-6789');
  });

  it('應只回報通過 Luhn 校驗的信用卡號，並過濾一般 16 碼編號誤報', () => {
    const text = 'Card: 4532-0151-1283-0366 | Order ID: 1234-5678-9012-3456';
    const hits = detectPiiInText(text);
    const cardHits = hits.filter((h) => h.category === 'credit_card');

    expect(cardHits).toHaveLength(1);
    expect(cardHits[0].value).toBe('4532-0151-1283-0366');
  });

  it('應偵測 Email、美加與國際電話、以及合法 IBAN', () => {
    const text = [
      'Contact: secret@example.com or alice.smith+tax@corp.co.uk',
      'US Phone: (415) 555-0199 | Intl: +44 20 7946 0958',
      'IBAN: DE89 3704 0044 0532 0130 00 | Invalid IBAN: DE00 3704 0044 0532 0130 00',
    ].join('\n');

    const hits = detectPiiInText(text);

    expect(hits.filter((h) => h.category === 'email').map((h) => h.value)).toEqual([
      'secret@example.com',
      'alice.smith+tax@corp.co.uk',
    ]);
    expect(hits.filter((h) => h.category === 'phone').map((h) => h.value)).toEqual([
      '(415) 555-0199',
      '+44 20 7946 0958',
    ]);
    expect(hits.filter((h) => h.category === 'iban').map((h) => h.value)).toEqual([
      'DE89 3704 0044 0532 0130 00',
    ]);
  });

  it('應支援自訂關鍵字（不區分大小寫）', () => {
    const text = 'Confidential codename: Project Phoenix (also known as PROJECT PHOENIX).';
    const hits = detectPiiInText(text, ['project phoenix']);
    const customHits = hits.filter((h) => h.category === 'custom');

    expect(customHits).toHaveLength(2);
    expect(customHits[0].value).toBe('Project Phoenix');
    expect(customHits[1].value).toBe('PROJECT PHOENIX');
  });
});

describe('scanPdfForPii PDF 掃描與正規化座標換算', () => {
  it('應從真實 PDF 中精準抽取 SSN、Email 與自訂關鍵字並換算為合法 NormalizedRect', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([612, 792]);

    page.drawText('Employee SSN: 123-45-6789', { x: 72, y: 700, size: 12, font });
    page.drawText('Email Address: secret@example.com', { x: 72, y: 660, size: 12, font });
    page.drawText('Internal Code: ACME-TOP-SECRET', { x: 72, y: 620, size: 12, font });

    const pdfBytes = await doc.save();
    const { matches, pageCount } = await scanPdfForPii(pdfBytes, ['acme-top-secret']);

    expect(pageCount).toBe(1);
    expect(matches.map((m) => m.category)).toEqual(['ssn', 'email', 'custom']);
    expect(matches[0].text).toBe('123-45-6789');
    expect(matches[0].maskedPreview).toBe('***-**-6789');
    expect(matches[1].text).toBe('secret@example.com');
    expect(matches[2].text).toBe('ACME-TOP-SECRET');

    for (const match of matches) {
      expect(match.pageIndex).toBe(0);
      expect(match.x).toBeGreaterThanOrEqual(0);
      expect(match.x).toBeLessThan(1);
      expect(match.y).toBeGreaterThanOrEqual(0);
      expect(match.y).toBeLessThan(1);
      expect(match.width).toBeGreaterThan(0);
      expect(match.height).toBeGreaterThan(0);
      expect(match.x + match.width).toBeLessThanOrEqual(1);
      expect(match.y + match.height).toBeLessThanOrEqual(1);
    }

    // 第一行（y=700）在左上角座標系應比第二行（y=660）更靠上方（y 值較小）
    expect(matches[0].y).toBeLessThan(matches[1].y);
    expect(matches[1].y).toBeLessThan(matches[2].y);
  });
});
