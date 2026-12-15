# ADR（Architecture Decision Records）— 架構決策紀錄

本文件記錄專案中具重大影響的架構決策，包含既有系統架構與 **AI Agent / LLM 導入相關決策**。每筆紀錄應清楚說明「為何這樣選」以及「犧牲了什麼」。

---

## 紀錄格式範本

### ADR-XXXX：[決策標題]
- **日期**：YYYY-MM-DD
- **狀態**：Proposed / Accepted / Superseded / Deprecated
- **決策者 / 相關角色**：`architect`、`coder`、`reviewer`、`qa`、`pm`
- **背景與問題**：說明目前面臨的技術、業務、安全或成本限制。
- **候選方案**：列出評估過的 2～3 個可行方案。
- **最終決策與理由**：說明選擇哪個方案及核心考量。
- **權衡與影響（Trade-offs）**：說明潛在風險、維運成本、延遲或安全影響，以及對應的緩解措施。

---

## AI 導入建議優先記錄的決策項目

1. **模型供應商與部署模式**：雲端 API、託管服務或地端模型，以及版本鎖定與路由策略。
2. **Agent 自主權限與 HITL 門檻**：哪些操作允許自動執行（Tier 0 / Tier 1），哪些必須人工核准（Tier 2）。
3. **知識檢索（RAG）與記憶架構**：向量/混合檢索方案、切分與權限過濾方式、對話記憶留存策略。
4. **工具與外部整合（Tools / MCP）**：工具邊界、逾時/重試/冪等規範與沙箱/網路隔離策略。
5. **評估與降級機制**：Golden Dataset 驗收門檻與模型/外部依賴異常時的 Fallback 策略。

---

## 已記錄之架構決策

### ADR-0001：採用 Astro 5 靜態架構與 100% Client-Side PDF 處理引擎
- **日期**：2026-12-15
- **狀態**：Accepted
- **決策者 / 相關角色**：`architect`、`pm`、`coder`
- **背景與問題**：RedactZero 鎖定海外高隱私敏感度的 PDF 個資脫敏需求（如 SSN、銀行對帳單、法律合約）。若將使用者文件上傳至後端伺服器處理，不僅會產生高額伺服器與頻寬成本，更會引發嚴重的資安信任阻力與 GDPR/CCPA 資料合規風險；同時產品高度仰賴海外英文長尾關鍵字的程式化 SEO 獲取自然流量，需要極致載入速度與零客戶端水合負擔的靜態頁面。
- **候選方案**：
  1. **Next.js / Nuxt 全端 SSR + 雲端伺服器處理 PDF**：開發整合快，但需負擔伺服器費用、檔案暫存清理與高資安合規成本，且難以向用戶證明「零上傳」。
  2. **純 SPA（Vite + React）**：可達成純前端離線處理，但多頁程式化 SEO 與初始 HTML 檢索表現不如靜態優先框架。
  3. **Astro 5（靜態輸出至 Cloudflare Pages）+ React 19 Islands + 瀏覽器本地 PDF 引擎**：SEO 頁面輸出純靜態 HTML（0 KB 不必要 JS），工作台以 React Island 載入並 100% 在瀏覽器本地端執行。
- **最終決策與理由**：選擇方案 3（Astro 5 + React 19 Islands + Client-Side PDF Engine）。
  - 可讓使用者在瀏覽器 DevTools Network 面板眼見為憑驗證「0 Bytes Uploaded」，建立最強的隱私差異化賣點。
  - 部署於 Cloudflare Pages 靜態託管月費為 $0，且支援全球邊緣節點極速載入。
  - 靜態程式化 SEO 落地頁（如 `/redact-ssn-from-pdf`）具備滿分 Core Web Vitals 與結構化 JSON-LD 優勢。
- **權衡與影響（Trade-offs）**：
  - 受限於瀏覽器記憶體與主執行緒效能，超大頁數（數百頁）或高解析度批次處理可能造成短暫卡頓。
  - 緩解措施：採用逐頁串流處理並主動釋放離屏 Canvas 記憶體，提供 Hybrid Mode 僅光柵化受遮蔽頁以降低記憶體與檔案體積壓力。

---

### ADR-0002：採用 Hybrid 光柵化真塗黑策略與 Creem（MoR）海外收款授權架構
- **日期**：2026-12-15
- **狀態**：Accepted
- **決策者 / 相關角色**：`architect`、`pm`、`reviewer`
- **背景與問題**：市面多數免費 PDF 工具僅在原文件上層疊加黑色矩形註解（Fake Redaction），底層文字仍可被反白複製或透過程式抽取，導致嚴重個資外洩。另一方面，本專案需面向全球收美金，並支援「$19 買斷 / $9 月訂」的 Freemium 商業模式，且開發團隊位於海外，需避免自行處理美國各州銷售稅與歐盟 VAT 申報。
- **候選方案**：
  1. **純向量字元刪除（解析 PDF Content Stream 移除字元指令）**：保留向量銳利度，但 PDF 字型編碼（CID/CMap、子集字型、複合圖形與內嵌影像文字）極度複雜，邊界情況極易漏刪或損毀版面。
  2. **Hybrid Destructive Redaction（高解析光柵化塗黑 + Metadata 清除 + 本地二次抽字自檢）**：將含有遮蔽框的頁面透過 `pdf.js` 以 150/200/300 DPI 渲染至離屏 Canvas 並繪製實心遮蔽塊，再以 `pdf-lib` 重組為新 PDF 並清空所有 Metadata；未遮蔽頁可選擇保留原向量文字（Hybrid）或全頁扁平化（Full Flatten）。
  3. **金流方案對比**：Stripe（需自行處理全球稅務與公司主體門檻較高）vs **Creem（Merchant of Record, MoR）**（自動代收代繳全球稅金，原生提供 License Key 驗證 API）。
- **最終決策與理由**：
  - **脫敏引擎**：採用 Hybrid Destructive Redaction，並強制於輸出後執行本地端 `securityVerifier` 二次抽取文字與 Metadata，以可驗證的 `AuditReport`（`leakedTextCount === 0`）確保 100% 物理銷毀敏感文字。
  - **金流與授權**：採用 **Creem（MoR）** 搭配 Cloudflare Pages Function（`/api/verify-license`）代理驗證 License Key，前端僅於 localStorage 儲存驗證狀態，API Key 嚴格隔離於伺服器環境變數中。
- **權衡與影響（Trade-offs）**：
  - 受遮蔽頁面轉為影像後，該頁文字將無法再被選取搜尋，且檔案體積會略微增加；但這正是「物理不可逆真塗黑」的必要安全代價，且透過 Hybrid Mode 與可調 DPI（150/200/300 DPI）已大幅平衡清晰度與檔案大小。
  - 本機 `localStorage` 授權檢查屬輕量級防護，無法完全防堵進階使用者修改本地端程式碼；但針對純離線隱私工具而言，這是兼顧「離線可用性」與「零伺服器維護成本」的最佳商業平衡點。

---

### ADR-0003：改採 Railway 與 `@astrojs/node` Standalone 一鍵部署架構
- **日期**：2026-12-15
- **狀態**：Accepted
- **決策者 / 相關角色**：`architect`、`coder`
- **背景與問題**：專案同時包含 6 個高商業意圖的靜態 SEO 頁面與輕量級後端授權驗證 API（`/api/verify-license`），原先假設部署於 Cloudflare Pages 搭配 Pages Functions。為了提供更簡便的一鍵容器部署體驗、統一 Node.js 執行環境與標準 `process.env` 機密管理，並避免 Cloudflare Pages Functions 特有執行時與本地開發不一致的問題，需要評估更直覺的託管平台。
- **候選方案**：
  1. **Cloudflare Pages + Pages Functions**：靜態託管免費，但需維護獨立 `functions/` 目錄與專屬 Workers 型別，本機測試與建置流程和 Astro 原生 API 路由分離。
  2. **Railway + `@astrojs/node`（Standalone 模式）**：維持 `output: 'static'`，將所有 SEO 頁面於建置期靜態預渲染，僅 `/api/verify-license` 與 `/api/health` 透過 `export const prerender = false` 走 Node.js SSR，由單一 `node ./dist/server/entry.mjs` 行程提供完整服務與健康檢查。
- **最終決策與理由**：選擇方案 2（Railway + `@astrojs/node` Standalone）。
  - 透過 `railway.json` 與 Nixpacks 即可做到 GitHub 連線後一鍵建置、自動注入 `PORT` 並以 `/api/health` 進行健康檢查。
  - 所有 API 路由統一收斂至 Astro 原生 `src/pages/api/`，直接使用標準 `process.env.CREEM_API_KEY`，無需維護雙套執行時結構。
  - 所有 PDF 脫敏與 Auto-PII 運算仍維持 100% 瀏覽器本地端離線執行（0 Bytes Uploaded），隱私保證完全不變。
- **權衡與影響（Trade-offs）**：
  - 需負擔 Railway 輕量 Node.js 執行個體配額（而非純靜態 $0 託管），但因 PDF 運算完全在用戶瀏覽器進行，伺服器僅處理靜態檔案與極低頻率的 License 驗證請求，資源消耗極低。
  - 緩解措施：於 `railway.json` 設定 `HOST=0.0.0.0`、`healthcheckPath: "/api/health"` 與失敗自動重啟策略，並於 `.env.example` 明確列出所有必要環境變數。

