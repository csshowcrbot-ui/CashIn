// RedactZero 核心 PDF 脫敏與安全驗證型別契約
// 所有 PDF 解析、Auto-PII 偵測、真塗黑引擎與 UI 元件皆依循此介面。

/** 支援的敏感資訊（PII）分類 */
export type PiiCategory =
  | 'ssn'
  | 'credit_card'
  | 'email'
  | 'phone'
  | 'iban'
  | 'date'
  | 'custom';

/** 遮蔽框的建立來源 */
export type RedactionSource = 'manual' | 'auto_pii' | 'custom_keyword';

/** 輸出解析度（DPI） */
export type RedactionDpi = 150 | 200 | 300;

/**
 * 真塗黑輸出模式：
 * - hybrid：僅將含有遮蔽框的頁面高解析光柵化（物理摧毀底層文字），未遮蔽頁保留原向量文字以縮小檔案體積
 * - full_flatten：將整份文件所有頁面全部光柵化，達到最高防護等級
 */
export type RedactionMode = 'hybrid' | 'full_flatten';

/**
 * 相對於單頁左上角的正規化矩形座標（數值範圍 0 ~ 1）
 * 使用比例座標可確保不同縮放倍率預覽與 150/200/300 DPI 光柵化輸出完全對齊。
 */
export interface NormalizedRect {
  /** 左上角 X 比例（0 ~ 1） */
  x: number;
  /** 左上角 Y 比例（0 ~ 1） */
  y: number;
  /** 寬度比例（0 ~ 1） */
  width: number;
  /** 高度比例（0 ~ 1） */
  height: number;
}

/** 單一遮蔽區域定義 */
export interface RedactionBox extends NormalizedRect {
  /** 唯一識別碼 */
  id: string;
  /** 目標頁碼（從 0 開始計算） */
  pageIndex: number;
  /** 建立來源：手動拉框、Auto-PII 偵測或自訂關鍵字 */
  source: RedactionSource;
  /** 若由 PII 偵測或關鍵字產生，標示對應分類 */
  category?: PiiCategory;
  /** 原始命中的文字（僅暫存於本機記憶體，供脫敏後安全自檢使用，絕不上傳） */
  matchedText?: string;
  /** 選配遮蔽覆蓋標籤文字（例如 "REDACTED" 或 "SSN"） */
  label?: string;
  /** 遮蔽塊填滿色碼（預設 "#000000"） */
  fillColor?: string;
}

/** Auto-PII 規則引擎偵測到的單筆敏感資訊命中結果 */
export interface PiiMatch extends NormalizedRect {
  /** 唯一識別碼 */
  id: string;
  /** 所在頁碼（從 0 開始計算） */
  pageIndex: number;
  /** 個資分類 */
  category: PiiCategory;
  /** 原始命中文字 */
  text: string;
  /** 供 UI 側邊欄安全預覽的遮罩文字（例如 "***-**-6789"） */
  maskedPreview: string;
  /** 規則信心程度 */
  confidence: 'high' | 'medium';
  /** 是否已被使用者套用為遮蔽框 */
  applied?: boolean;
}

/** 真塗黑執行選項 */
export interface RedactionOptions {
  /** 光柵化解析度（免費版上限 150 DPI，Pro 版支援 300 DPI） */
  dpi: RedactionDpi;
  /** 輸出模式：hybrid 或 full_flatten */
  mode: RedactionMode;
  /** 是否強制清空 PDF 所有 Metadata（預設 true） */
  stripMetadata: boolean;
  /** 預設遮蔽填滿色碼（預設 "#000000"） */
  fillColor: string;
  /** 是否在遮蔽塊中央繪製標籤文字 */
  showLabel: boolean;
  /** 遮蔽標籤文字（預設 "REDACTED"） */
  labelText: string;
  /** 光柵化影像格式（預設 "png"，或 "jpeg" 縮小檔案） */
  imageFormat?: 'png' | 'jpeg';
  /** JPEG 壓縮品質（0 ~ 1，預設 0.92） */
  jpegQuality?: number;
}

/** PDF Metadata 摘要（用於安全自檢回報） */
export interface MetadataSummary {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: string;
  modificationDate?: string;
}

/** 脫敏完成後的本地端安全自檢稽核報告 */
export interface AuditReport {
  /** 是否完全通過安全自檢（leakedTextCount === 0 且 metadataCleared === true） */
  passed: boolean;
  /** 二次抽取輸出 PDF 文字後，仍殘留的敏感詞數量（合格標準必為 0） */
  leakedTextCount: number;
  /** 若檢測到殘留詞，列出對應清單以便警告使用者 */
  leakedTerms: string[];
  /** 本次參與比對檢查的敏感詞總數 */
  checkedTermsCount: number;
  /** 所有關鍵 Metadata 欄位是否已徹底清空 */
  metadataCleared: boolean;
  /** 檢查後仍殘留的 Metadata 摘要 */
  remainingMetadata: MetadataSummary;
  /** 文件總頁數 */
  totalPages: number;
  /** 本次經過光柵化銷毀文字層的頁數 */
  redactedPagesCount: number;
  /** 套用的遮蔽框總數 */
  redactionBoxesCount: number;
  /** 使用的光柵化 DPI */
  dpiUsed: RedactionDpi;
  /** 使用的脫敏模式 */
  modeUsed: RedactionMode;
  /** 原始檔案大小（位元組） */
  originalSizeBytes: number;
  /** 脫敏後輸出檔案大小（位元組） */
  outputSizeBytes: number;
  /** 稽核完成時間（ISO 8601） */
  timestamp: string;
}

/** 單檔執行脫敏後的回傳結果 */
export interface RedactionResult {
  /** 脫敏完成的新 PDF 位元組資料 */
  pdfBytes: Uint8Array;
  /** 被光柵化處理的頁碼索引清單（0-based） */
  redactedPageIndices: number[];
  /** 選配的安全自檢報告 */
  auditReport?: AuditReport;
}

/** 預設真塗黑選項 */
export const DEFAULT_REDACTION_OPTIONS: RedactionOptions = {
  dpi: 150,
  mode: 'hybrid',
  stripMetadata: true,
  fillColor: '#000000',
  showLabel: false,
  labelText: 'REDACTED',
  imageFormat: 'png',
  jpegQuality: 0.92,
};
