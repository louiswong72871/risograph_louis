# 核准的設定說明

下面這段是這一版的範圍說明。實作時以此為準，並把每張訂單的墨水成本、營收與毛利算進店務流程。

## 產品

做一個可執行的學生起步專案：孔版印刷（Risograph）工作室的下單，加上輕量 ERP/CRM。介面與文件使用繁體中文，技術名稱保留英文。

## 顧客流程（網頁與手機）

- 使用 Supabase OAuth 登入。Supabase 環境變數還沒設定時，進入示範／待設定模式，並清楚標示，不要把假資料說成已經接通的服務。
- 建立印單：選擇紙張尺寸、墨色數、印量。
- 上傳 PDF 或圖片。後端先檢查身分、擁有者、檔案類型與大小，再發出短時效的 Cloudflare R2 預簽上傳網址。桶子保持私人。
- 使用 Stripe Hosted Checkout 的測試模式付款。售價由伺服器計算。PayMe 是另一個選項：個人收款連結由伺服器的 `PAYME_PAYMENT_URL` 導向，訂單停在待確認，不會自動入帳。真實連結只放在 `apps/web/.env.local`。
- 查看自己的訂單與印製狀態：待印 `pending`、印製中 `printing`、完成 `completed`。

## 店務流程（網頁）

- 查看顧客與全部訂單、印刷規格，以及授權的 R2 下載連結。
- 更新印製狀態。
- 每張訂單記錄並可修改墨水成本 `ink_cost_cents`，以及選用的紙張／其他成本，並一併保留訂單營收 `revenue_cents`。
- 顯示每一張單的毛利，以及看板上的合計。毛利 = `revenue_cents - ink_cost_cents - paper_cost_cents - other_cost_cents`。

## 自動化

訂單入帳或印製狀態改變時，由受信任的後端呼叫有驗證的 n8n webhook。在 `automation/` 放一份可匯入、預設停用的流程，含假資料、標頭認證佔位、有上限的重試說明與去重說明。不要放真實密鑰或真實收件人。

## 目錄

- `apps/web`：Next.js App Router + TypeScript，獨立的 npm lockfile。目標是之後可放到 Cloudflare Workers，但這一版只寫清楚設定、不部署。
- `apps/mobile`：Expo + React Native + TypeScript，做顧客流程，後端只有 `apps/web`。`EXPO_PUBLIC_API_URL` 要寫區網 IP，給實體手機用，不要寫 localhost。
- `supabase/migrations/`：共用的 louiswong72871's Project 已套用前綴版 `20261128140000_init_rs_risograph.sql`（`rs_profiles`、`rs_orders`、`rs_stripe_events`、`rs_is_admin()`）。不要重跑，也不要動未加前綴的 `profiles` / `orders` 或既有的 `on_auth_user_created`、`on_auth_user_created_c34`。`20261127140000_init_risograph.sql` 只留作原稿。
- `automation/`：停用的 n8n JSON 與短說明。
- `docs/project-plan.md`：範圍、技術、R2 與 Supabase 的資料流、Apple 3.1.3(e) 與免費額度假設、尚未完成的外部設定。
- 根目錄 `README.md`：繁體中文交接說明。

## 安全

- 秘密只放在 `apps/web`。不要放進客戶端 bundle，也不要放進 `NEXT_PUBLIC_` 或 `EXPO_PUBLIC_`。Supabase anon key 是公開用戶端金鑰，service role 不是。
- 受保護的 API 要驗證 Supabase 使用者權杖。CORS 不是登入。
- Stripe webhook 必須用原始 body 驗簽，入帳要能重複收到而不做第二次。不要相信重新導向或客戶端旗標。
- `.gitignore` 忽略 `.env`、`.env.*`、`.dev.vars`、`.dev.vars.*`，但保留 `.env.example` 與 `.dev.vars.example`。範例檔只有空白值。

## 不做

庫存扣帳、多機排程、電子發票、線上拼版預覽、自訂網域。不要部署，不要建立遠端雲端資源。
