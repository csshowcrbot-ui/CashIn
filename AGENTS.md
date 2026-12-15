# AGENTS.md — Antigravity Swarm 協作與 AI 導入總綱

本文件定義 `Antigravity_Swarm_架構範本庫` 中各角色與治理文件的協作順序，確保在導入 **LLM 與 AI Agent** 時兼具開發效率、系統穩定性與資安可控性。

---

## 1. 角色與治理文件地圖

- **角色設定（`.agents/roles/`）**：
  - `pm.md`：釐清需求、業務目標、驗收條件與 AI 功能的價值/風險邊界。
  - `architect.md`：設計系統與 Agent 工作流、模型與 RAG 策略、Tool 契約與降級方案。
  - `coder.md`：實作業務邏輯、Prompt/Schema 載入、工具呼叫、重試/降級與安全防護。
  - `qa.md`：建立 Golden Dataset，執行功能測試、AI 評估、邊界與對抗安全測試。
  - `reviewer.md`：審查程式品質、權限與 HITL 邊界、Prompt Injection 防禦與成本/迴圈風險。
- **提示詞與能力資產（`.agents/prompts/`）**：集中管理 System Prompts、Schema 與工具能力說明。
- **規格治理文件（`docs/`）**：
  - `docs/SDD_AI.md`：AI 自主權限分級、模型治理、RAG、工具迴圈控制、輸出驗證與評估規範。
  - `docs/SDD_SECURITY.md`：Prompt Injection 防禦、PII 與機密保護、最小權限與稽核軌跡規範。
- **決策紀錄（`ADR.md`）**：留存重大架構與 AI 決策脈絡。

---

## 2. AI 功能導入標準工作流（依序執行）

1. **需求與邊界對齊（`pm` + `architect`）**：
   - 確認業務場景、預期效果與可容忍錯誤率，並對照 `docs/SDD_AI.md` 與 `docs/SDD_SECURITY.md` 劃定 Tier 0 / Tier 1 / Tier 2 權限與 HITL 節點。
2. **架構設計與決策留存（`architect`）**：
   - 完成工作流、模型選型與版本鎖定、RAG 檢索/權限過濾、Tool 契約與 Fallback 設計；重大選型寫入 `ADR.md`。
3. **提示詞與契約建立（`architect` / `coder`）**：
   - 在 `.agents/prompts/` 建立或更新版本化 Prompt、輸出 Schema 與工具說明，確保指令與不可信外部資料清楚分離。
4. **實作與防呆落地（`coder`）**：
   - 完成程式碼與工具實作，落實 Schema 驗證、Max Steps/Timeout/重試、冪等性、敏感資料遮罩與 Fallback 降級。
5. **評估與測試驗證（`qa`）**：
   - 依 Golden Dataset 執行功能與 AI 評估，並驗證 Prompt Injection 防禦、越權防護與降級流程是否通過門檻。
6. **審查與放行（`reviewer`）**：
   - 依 `SDD_AI.md` 與 `SDD_SECURITY.md` 進行最終審查，確認無高風險安全缺口、未受控迴圈或缺少必要人工確認後再放行。

---

## 3. 全域硬性原則

- **安全與權限優先於便利性**：任何涉及外部影響、敏感資料或高風險寫入的 Agent 行為，不得為了追求自動化而省略驗證或人工確認。
- **輸出皆須驗證**：不信任 LLM 的原始輸出，所有結構化結果與工具參數都必須經過驗證與例外處理。
- **變更可追溯**：Prompt、模型參數、工具契約與重大架構調整，皆應有清楚紀錄與對應驗證。