# Claude / Codex 訂閱制登入（dsh-subscription-login）

在 DeepSeek Harness 的**設定 → 模型**頁面，為兩個供應商各加一張訂閱制登入卡片：

- **Claude** — 使用 Claude Pro / Max 訂閱登入（模型路由 `anthropic`）
- **Codex** — 使用 ChatGPT Plus / Pro 訂閱登入（模型路由 `openai-codex`）

免貼 API 金鑰。登入走供應商自己的 OAuth 流程，授權由 DSH 內建的 pi-ai 介面存進憑證儲存區並自動更新；登入成功後，該供應商的模型就會出現在模型選擇器。

## 使用方式

1. 開啟**設定 → 模型**。
2. 在「Claude」或「Codex」卡片上，按**使用 Claude 登入**／**使用 ChatGPT 登入**。
3. 依卡片上的提示選擇登入方式：
   - 在瀏覽器中開啟登入頁並完成登入；或
   - 改為貼上授權碼／完整的重新導向網址；Codex 另提供裝置驗證碼流程。
4. 卡片顯示**已連結**後即可在模型選擇器選用該供應商的模型。
5. 需要中斷流程時按**取消登入**；要移除本機授權時按**登出**。

## 它做了什麼

- 在 profile 的組合層插入兩個 `@deepseek-ai/dsh-llm-pi-ai/provider` 路由：`anthropic`（顯示名稱「Claude」）與 `openai-codex`（顯示名稱「Codex」）。端點、通訊協定與模型目錄都沿用安裝版本中 pi-ai 的內建目錄。
- 插入一個 Host 插件，透過共用的 Connection 服務在 `/api/subscription-login` 提供登入狀態、開始、回答提示、取消與登出五個操作。它只是把 Model 設定卡片接上 `ctx.authorization` 既有的 pi-ai 授權流程（憑證記錄為 `llm-pi-ai/anthropic` 與 `llm-pi-ai/openai-codex`），不會看到也不傳遞任何權杖內容。
- Client 端在 `settings.models.provider-card` 這個既有擴充位置（key 為 `llm-pi-ai`）註冊元件，只在這兩張卡片上顯示登入面板。

## 限制與注意事項

- 需要有效的 Claude Pro/Max 或 ChatGPT Plus/Pro 訂閱方案；方案可用性與額度由供應商決定。
- 登入使用的是 pi-ai 內建的供應商 OAuth 用戶端，使用時仍受各供應商的服務條款約束。
- 登入只在目前的 Host 行程中有效；登入途中重新整理頁面會讓流程夭折，需要重新開始。
- 選用瀏覽器登入時，pi-ai 會嘗試在本機迴圈位址開啟回呼監聽（Claude 53692、Codex 1455）。埠被占用或無法監聽時仍可改貼授權碼／重新導向網址完成登入。
- 登出只會刪除本機儲存的授權記錄，不會通知供應商撤銷權杖，也不會取消訂閱。
- 每個供應商同一時間只能進行一個登入流程。
- 本插件不包含任何供應商商標；圖示是原創的鑰匙圖形。
- 僅支援 DSH `^0.3.0-rc.2`。

## 檔案

- `index.js`、`host/service.js` — Host 端 RPC 與登入狀態機
- `src/client.jsx`、`lib/client.js` — 設定頁卡片（`node build.mjs` 由原始碼建置）
- `cordis.patch.yml` — 插入兩個 pi-ai provider row 與 Host row
- `locale/*.json` — 外掛管理頁的標題與說明
