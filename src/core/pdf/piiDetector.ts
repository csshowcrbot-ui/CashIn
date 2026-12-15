// RedactZero 本地端 Auto-PII 敏感資訊偵測器
// 透過 pdf.js 抽取每頁文字與幾何矩陣座標，精準比對 SSN、信用卡號（Luhn 校驗）、Email、電話、IBAN 與自訂關鍵字，
// 並轉換為與解析度無關的 NormalizedRect（0~1 左上角原點）。

import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { loadPdfDocument } from './pdfjsSetup';
import type { NormalizedRect, PiiCategory, PiiMatch } from './types';

/** 單筆純文字 PII 偵測結果 */
export interface TextPiiHit {
  category: PiiCategory;
  value: string;
  index: number;
  length: number;
}

/** 規則比對優先權（數值越小優先權越高，用於排除重疊命中） */
const CATEGORY_PRIORITY: Record<PiiCategory, number> = {
  custom: 0,
  credit_card: 1,
  ssn: 2,
  email: 3,
  iban: 4,
  phone: 5,
  date: 6,
};

/** 規則信心程度對照 */
const CATEGORY_CONFIDENCE: Record<PiiCategory, 'high' | 'medium'> = {
  ssn: 'high',
  credit_card: 'high',
  email: 'high',
  iban: 'high',
  custom: 'high',
  phone: 'medium',
  date: 'medium',
};

/**
 * Luhn 演算法（Mod 10）信用卡號校驗
 * 可接受含空白或連字號的字串；僅接受 13~19 位有效數字且不得全為 0。
 */
export function isValidLuhn(digits: string): boolean {
  const cleaned = digits.replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(cleaned)) {
    return false;
  }
  // 排除全 0 無效卡號
  if (/^0+$/.test(cleaned)) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = cleaned.length - 1; i >= 0; i -= 1) {
    let digit = cleaned.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

/**
 * ISO 7064 Mod 97-10 IBAN 國際銀行帳戶號碼校驗
 */
function isValidIban(raw: string): boolean {
  const compact = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) {
    return false;
  }

  // 將前 4 碼移至尾端並將字母轉為數字（A=10 ... Z=35），逐段計算 mod 97 避免整數溢位
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let remainder = 0;

  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      const numeric = code - 55; // A(65) -> 10
      remainder = (remainder * 100 + numeric) % 97;
    } else {
      return false;
    }
  }

  return remainder === 1;
}

/** 跳脫正規表示式特殊字元 */
function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 產生供 UI 側邊欄安全顯示的遮罩預覽文字 */
function buildMaskedPreview(category: PiiCategory, value: string): string {
  const trimmed = value.trim();
  switch (category) {
    case 'ssn': {
      const digits = trimmed.replace(/\D/g, '');
      return digits.length >= 4 ? `***-**-${digits.slice(-4)}` : '***-**-****';
    }
    case 'credit_card': {
      const digits = trimmed.replace(/\D/g, '');
      return digits.length >= 4 ? `**** **** **** ${digits.slice(-4)}` : '**** **** **** ****';
    }
    case 'email': {
      const atIdx = trimmed.indexOf('@');
      if (atIdx <= 0) return '***@***';
      const local = trimmed.slice(0, atIdx);
      const domain = trimmed.slice(atIdx);
      return `${local[0]}***${domain}`;
    }
    case 'iban': {
      const compact = trimmed.replace(/\s+/g, '');
      if (compact.length <= 8) return `${compact.slice(0, 4)} ****`;
      return `${compact.slice(0, 4)} **** **** ${compact.slice(-4)}`;
    }
    case 'phone': {
      const digits = trimmed.replace(/\D/g, '');
      return digits.length >= 4 ? `***-***-${digits.slice(-4)}` : '***-***-****';
    }
    case 'custom': {
      if (trimmed.length <= 2) return '**';
      return `${trimmed[0]}${'*'.repeat(Math.min(6, trimmed.length - 2))}${trimmed[trimmed.length - 1]}`;
    }
    default:
      return '****';
  }
}

/**
 * 在純文字中偵測所有敏感個資與自訂關鍵字
 * 支援：美國 SSN、信用卡號（13~19 碼且通過 Luhn 校驗）、Email、美加/國際電話、IBAN、自訂關鍵字（不區分大小寫）。
 */
export function detectPiiInText(text: string, customKeywords?: string[]): TextPiiHit[] {
  if (!text) {
    return [];
  }

  const candidates: TextPiiHit[] = [];

  // 1. 美國 SSN（XXX-XX-XXXX 或 XXX XX XXXX，排除 000/666/9xx 區段與全 0 群組）
  const ssnRegex = /(?<!\d)(?!000|666|9\d{2})\d{3}[-\s](?!00)\d{2}[-\s](?!0000)\d{4}(?!\d)/g;
  for (const match of text.matchAll(ssnRegex)) {
    if (match.index !== undefined) {
      candidates.push({
        category: 'ssn',
        value: match[0],
        index: match.index,
        length: match[0].length,
      });
    }
  }

  // 2. 信用卡號（13~19 位數字，支援空白或連字號分組，必須通過 Luhn 校驗）
  const cardRegex = /(?<!\d)(?:\d{4}[-\s]?){3}\d{1,7}(?!\d)|(?<!\d)\d{4}[-\s]?\d{6}[-\s]?\d{5}(?!\d)|(?<!\d)\d{13,19}(?!\d)/g;
  for (const match of text.matchAll(cardRegex)) {
    if (match.index !== undefined) {
      const raw = match[0].trim();
      const digits = raw.replace(/\D/g, '');
      if (digits.length >= 13 && digits.length <= 19 && isValidLuhn(digits)) {
        candidates.push({
          category: 'credit_card',
          value: raw,
          index: match.index,
          length: raw.length,
        });
      }
    }
  }

  // 3. 電子郵件（Email）
  const emailRegex = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?![A-Za-z0-9._%+-])/g;
  for (const match of text.matchAll(emailRegex)) {
    if (match.index !== undefined) {
      candidates.push({
        category: 'email',
        value: match[0],
        index: match.index,
        length: match[0].length,
      });
    }
  }

  // 4. IBAN 國際銀行帳戶號碼（通過 ISO 7064 Mod 97-10 校驗）
  const ibanRegex = /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?(?![A-Za-z0-9])/g;
  for (const match of text.matchAll(ibanRegex)) {
    if (match.index !== undefined) {
      const raw = match[0].trim();
      if (isValidIban(raw)) {
        candidates.push({
          category: 'iban',
          value: raw,
          index: match.index,
          length: raw.length,
        });
      }
    }
  }

  // 5. 美加與國際電話號碼（支援 +國碼國際格式，或標準美加 3-3-4 / 1-3-3-4 格式；左右邊界排除英數字避免誤抓 IBAN/序號）
  const phoneRegex =
    /(?<![A-Za-z0-9+])(?:\+\d{1,3}[\s.-](?:\(\d{1,4}\)[\s.-]?)?\d{1,4}(?:[\s.-]\d{2,4}){1,3}|(?:1[\s.-])?\(\d{3}\)[\s.-]?\d{3}[\s.-]\d{4}|(?:1[-.])?\d{3}[-.]\d{3}[-.]\d{4})(?![A-Za-z0-9])/g;
  for (const match of text.matchAll(phoneRegex)) {
    if (match.index !== undefined) {
      const raw = match[0].trim();
      const digits = raw.replace(/\D/g, '');
      // 電話號碼總位數須介於 10~15 碼，避免與 9 碼 SSN 或短編號混淆
      if (digits.length >= 10 && digits.length <= 15) {
        candidates.push({
          category: 'phone',
          value: raw,
          index: match.index,
          length: raw.length,
        });
      }
    }
  }

  // 6. 自訂關鍵字（不區分大小寫）
  if (customKeywords && customKeywords.length > 0) {
    const normalizedKeywords = Array.from(
      new Set(customKeywords.map((kw) => kw.trim()).filter((kw) => kw.length > 0)),
    );

    for (const keyword of normalizedKeywords) {
      const kwRegex = new RegExp(escapeRegExp(keyword), 'gi');
      for (const match of text.matchAll(kwRegex)) {
        if (match.index !== undefined && match[0].length > 0) {
          candidates.push({
            category: 'custom',
            value: match[0],
            index: match.index,
            length: match[0].length,
          });
        }
      }
    }
  }

  // 依據優先權與長度排序，排除重疊區間
  candidates.sort((a, b) => {
    const priorityDiff = CATEGORY_PRIORITY[a.category] - CATEGORY_PRIORITY[b.category];
    if (priorityDiff !== 0) return priorityDiff;
    if (b.length !== a.length) return b.length - a.length;
    return a.index - b.index;
  });

  const accepted: TextPiiHit[] = [];
  for (const candidate of candidates) {
    const start = candidate.index;
    const end = candidate.index + candidate.length;
    const overlaps = accepted.some((existing) => {
      const existingStart = existing.index;
      const existingEnd = existing.index + existing.length;
      return start < existingEnd && end > existingStart;
    });

    if (!overlaps) {
      accepted.push(candidate);
    }
  }

  // 依出現位置由前至後排序
  accepted.sort((a, b) => a.index - b.index);
  return accepted;
}

/** 6 元素 2D 仿射矩陣相乘（與 pdf.js Util.transform 等價） */
function multiplyTransform(m1: number[], m2: number[]): [number, number, number, number, number, number] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

interface PositionedTextRun {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baselineY: number;
}

interface LineSegment {
  run: PositionedTextRun;
  charStart: number;
  charEnd: number;
}

/** 將單一數值夾限於 [0, 1] 範圍內 */
function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** 判斷是否為 pdf.js TextItem（排除 TextMarkedContent） */
function isTextItem(item: unknown): item is TextItem {
  return (
    typeof item === 'object' &&
    item !== null &&
    'str' in item &&
    typeof (item as TextItem).str === 'string' &&
    'transform' in item &&
    Array.isArray((item as TextItem).transform)
  );
}

/**
 * 計算命中文字區間 [hitStart, hitEnd) 對應的正規化邊界框（0~1 左上角原點）
 */
function computeNormalizedRectForHit(
  segments: LineSegment[],
  hitStart: number,
  hitEnd: number,
  pageWidth: number,
  pageHeight: number,
): NormalizedRect {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const seg of segments) {
    if (seg.charEnd <= hitStart || seg.charStart >= hitEnd) {
      continue;
    }

    const totalLen = Math.max(1, seg.run.str.length);
    const localStart = Math.max(0, hitStart - seg.charStart);
    const localEnd = Math.min(totalLen, hitEnd - seg.charStart);

    const startRatio = localStart / totalLen;
    const endRatio = localEnd / totalLen;

    const segMinX = seg.run.x + seg.run.width * startRatio;
    const segMaxX = seg.run.x + seg.run.width * endRatio;
    const segMinY = seg.run.y;
    const segMaxY = seg.run.y + seg.run.height;

    if (segMinX < minX) minX = segMinX;
    if (segMinY < minY) minY = segMinY;
    if (segMaxX > maxX) maxX = segMaxX;
    if (segMaxY > maxY) maxY = segMaxY;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  // 加入微幅安全邊距，確保塗黑時完全覆蓋字元筆畫與抗鋸齒邊緣
  const padX = 0.003;
  const padY = 0.002;

  const normX = clamp01(minX / pageWidth - padX);
  const normY = clamp01(minY / pageHeight - padY);
  const normMaxX = clamp01(maxX / pageWidth + padX);
  const normMaxY = clamp01(maxY / pageHeight + padY);

  return {
    x: normX,
    y: normY,
    width: Math.max(0.005, normMaxX - normX),
    height: Math.max(0.005, normMaxY - normY),
  };
}

/**
 * 掃描整份 PDF 檔案的每一頁，偵測敏感個資並回傳帶有精確 NormalizedRect 座標的 PiiMatch 清單
 */
export async function scanPdfForPii(
  pdfBytes: Uint8Array,
  customKeywords?: string[],
): Promise<{ matches: PiiMatch[]; pageCount: number }> {
  const pdfDoc = await loadPdfDocument(pdfBytes);
  const pageCount = pdfDoc.numPages;
  const matches: PiiMatch[] = [];
  let matchCounter = 0;

  try {
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
      const page = await pdfDoc.getPage(pageIndex + 1);
      const viewport = page.getViewport({ scale: 1 });
      const pageWidth = viewport.width || 1;
      const pageHeight = viewport.height || 1;
      const textContent = await page.getTextContent();

      // 1. 將每個 TextItem 轉換為左上角原點的 viewport 幾何框
      const runs: PositionedTextRun[] = [];
      for (const rawItem of textContent.items) {
        if (!isTextItem(rawItem) || rawItem.str.length === 0) {
          continue;
        }

        const tx = multiplyTransform(viewport.transform, rawItem.transform);
        const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12;
        const x = tx[4];
        const baselineY = tx[5];
        const height = fontHeight * 1.18;
        const y = baselineY - fontHeight * 0.88;
        const width =
          rawItem.width > 0 ? rawItem.width : Math.max(fontHeight * 0.5, fontHeight * 0.55 * rawItem.str.length);

        runs.push({
          str: rawItem.str,
          x,
          y,
          width,
          height,
          baselineY,
        });
      }

      // 2. 依基線 Y 座標分群成行（容許半個字高內的細微偏移）
      runs.sort((a, b) => a.baselineY - b.baselineY || a.x - b.x);
      const lines: PositionedTextRun[][] = [];

      for (const run of runs) {
        const lastLine = lines[lines.length - 1];
        if (!lastLine) {
          lines.push([run]);
          continue;
        }
        const refRun = lastLine[0];
        const lineTolerance = Math.max(3, Math.min(refRun.height, run.height) * 0.55);
        if (Math.abs(run.baselineY - refRun.baselineY) <= lineTolerance) {
          lastLine.push(run);
        } else {
          lines.push([run]);
        }
      }

      // 3. 逐行組裝文字並記錄字元偏移對應表，執行 PII 偵測與座標回推
      for (const lineRuns of lines) {
        lineRuns.sort((a, b) => a.x - b.x);

        let lineText = '';
        const segments: LineSegment[] = [];

        for (let i = 0; i < lineRuns.length; i += 1) {
          const run = lineRuns[i];
          if (i > 0) {
            const prev = lineRuns[i - 1];
            const gap = run.x - (prev.x + prev.width);
            const spaceThreshold = Math.max(1.5, prev.height * 0.18);
            if (gap > spaceThreshold && !lineText.endsWith(' ') && !run.str.startsWith(' ')) {
              lineText += ' ';
            }
          }

          const charStart = lineText.length;
          lineText += run.str;
          const charEnd = lineText.length;
          segments.push({ run, charStart, charEnd });
        }

        const hits = detectPiiInText(lineText, customKeywords);
        for (const hit of hits) {
          const rect = computeNormalizedRectForHit(
            segments,
            hit.index,
            hit.index + hit.length,
            pageWidth,
            pageHeight,
          );

          matchCounter += 1;
          matches.push({
            id: `pii-${pageIndex}-${matchCounter}`,
            pageIndex,
            category: hit.category,
            text: hit.value,
            maskedPreview: buildMaskedPreview(hit.category, hit.value),
            confidence: CATEGORY_CONFIDENCE[hit.category],
            applied: false,
            ...rect,
          });
        }
      }
    }
  } finally {
    await pdfDoc.destroy();
  }

  return { matches, pageCount };
}
