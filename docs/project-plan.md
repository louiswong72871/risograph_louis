# 孔版印務社 — 專案計畫（V1）

## 核准的想法

做一個給學生看的起步專案：顧客用網頁或手機下孔版印刷訂單，店務用網頁看顧客、訂單、檔案連結，並記錄每一張單的營收與墨水成本，算出毛利。

工作室名稱在程式裡叫「孔版印務社」。技術名稱保留英文：Risograph、Supabase、Stripe、Cloudflare R2、n8n。

## 這一版做什麼

顧客（網頁與手機）：

- 用 Supabase OAuth 登入。環境變數還沒填時，進入明確標示的示範／待設定模式，不假裝已經接通。
- 選紙張（A3 / A4 / A5 / A6 / 自訂）、墨色數（1–3）、印量（10–500）。自訂要填寬與高（毫米）。已經用 B4 或 B5 下的單仍可讀。
- 上傳 PDF、PNG 或 JPG。正式環境由後端簽發短時效的 R2 上傳網址。
- 用 Stripe Hosted Checkout（測試模式）付款。
- 看自己的訂單與印製狀態：待印 `pending`、印製中 `printing`、完成 `completed`。

店務（網頁）：

- 看顧客與全部訂單、印刷規格、授權的 R2 下載連結。
- 更新印製狀態。
- 記錄並修改每張單的 `ink_cost_cents`、紙張成本、其他成本，以及 `revenue_cents`。
- 顯示每張單的毛利，以及看板上的合計。毛利 = 營收 − 墨水成本 − 紙張成本 − 其他成本。

自動化：

- 訂單入帳，或印製狀態真的改變時，後端對私人的 n8n webhook 送事件。
- `automation/order-status-notification.json` 可以匯入，預設停用，沒有真實密鑰或收件人。

## 這一版不做

紙張與墨水庫存扣帳、多台印刷機排程、電子發票與會計、線上拼版預覽、自訂網域與 DNS。

## 技術選擇

| 部分 | 選擇 |
| --- | --- |
| 信任邊界 | 只有 `apps/web` 的 Route Handler 持有秘密 |
| 網頁 | Next.js App Router、TypeScript、Tailwind、shadcn/ui 元件 |
| 手機 | Expo SDK 58、expo-router、TypeScript。打到 `apps/web` |
| 資料 | Supabase Postgres。SQL 在 `supabase/migrations/` |
| 檔案 | Cloudflare R2，私人桶，預簽網址 |
| 付款 | Stripe Checkout Sessions，測試模式。履行只看簽過名的 webhook。PayMe 是另一個選項，個人收款連結只從伺服器的 `PAYME_PAYMENT_URL` 導向，訂單停在 `awaiting_payme` |
| 通知 | n8n webhook，標頭密鑰，最多重試 3 次 |
| 套件 | `apps/web` 與 `apps/mobile` 各自 `package.json` 與 lockfile。沒有 monorepo 框架 |

本機開發與 `next build` 跑在 Node。Workers 部署方式寫在 `apps/web/CLOUDFLARE.md`，這一版不部署。建議以後用 vinext，不用 OpenNext。

## 資料怎麼走

1. 手機或網頁先向 `POST /api/uploads/presign` 報檔名、類型與大小。後端確認登入、類型（PDF/PNG/JPG）與 20 MB 上限，才簽 120 秒的上傳網址。物件鍵一定是 `orders/{userId}/...`。
2. 瀏覽器或 App 直接 `PUT` 到 R2。秘密金鑰不出後端。
3. `POST /api/orders` 再用 R2 的 HeadObject 核對類型與大小，並用伺服器價目表寫入 `revenue_cents` 與建議成本。客戶端改不了售價。
4. `POST /api/checkout` 用訂單上的金額建立 Stripe Checkout。成功頁重新導向不算付款成功。選擇 PayMe 時，同一支結帳把訂單改成 `awaiting_payme`，再由伺服器導向 `PAYME_PAYMENT_URL`。個人收款連結沒有可核對的通知，所以不會自動入帳；金額記在訂單上，付款頁可能要再輸入一次。變數留空時維持待設定，不標成已付款。
5. `POST /api/webhooks/stripe` 用原始 body 驗簽。只處理 `checkout.session.completed` 與 `checkout.session.async_payment_succeeded`，而且 `payment_status` 必須是 `paid`，金額必須等於 `revenue_cents`。同一事件或已經入帳的訂單不會再改一次，也不會再通知 n8n。
6. 店務改狀態時，若狀態有變，後端再送 `order.status_changed`。

共用的 Supabase 專案是 **louiswong72871's Project**。那裡已經有未加前綴的 `public.profiles`、`public.orders`，以及 `on_auth_user_created`、`on_auth_user_created_c34`。這個 App 不使用那些物件。已套用的是 `supabase/migrations/20261128140000_init_rs_risograph.sql`：資料表 `rs_profiles`、`rs_orders`、`rs_stripe_events`，函式 `public.rs_is_admin()`，註冊觸發 `on_auth_user_created_rs` → `private.rs_handle_new_user()`，訂單觸發 `rs_orders_enforce_insert`、`rs_orders_protect_update`。不要再執行那份 migration，也不要改未加前綴的表或那兩個既有觸發。`20261127140000_init_risograph.sql` 只留作獨立專案的原稿。

RLS 讓顧客只能讀寫自己的 `rs_orders`，不能改成本或狀態。管理員可以讀全部、更新狀態與金額欄位。`rs_stripe_events` 有開 RLS、沒有 policy，只有握有 service role 的 Next.js 後端能寫。角色放在 `rs_profiles.role`，不放在使用者可改的 `user_metadata`。既有帳號不會被新的註冊觸發補上 `rs_profiles`；第一次成功登入這個 App 時，後端會 `upsert` 一筆 `role = 'customer'`（`on conflict (id) do nothing`），再讀取。`ADMIN_EMAILS` 只會把 `rs_profiles.role` 升成 `admin`。

示範模式不碰這些雲端服務。訂單寫在 `apps/web/.data/demo-db.json`，付款狀態是 `demo`，檔案只有物件鍵，沒有位元組。

## 假設

- 賣的是實體印刷品。依 Apple App Store 審核指南 3.1.3(e)，這類實體商品可以在 App 裡導到 Stripe 結帳，不必用 In-App Purchase。網頁與手機都走 Stripe。
- 金額用港幣的「分」存成整數（1 元 = 100）。Stripe 對 HKD 收款使用兩位小數。手動 payout 另有「金額必須是 100 的倍數」的規則，這一版沒有做撥款。
- 價目表同時寫在 `apps/web/src/lib/pricing.ts` 與已套用的 `rs_enforce_order_insert()`。改一邊就要改另一邊。未加前綴的 `enforce_order_insert()` 不在這個共用專案上。
- 第一個管理員：在 SQL 把 `rs_profiles.role` 改成 `admin`，或把 email 放進伺服器的 `ADMIN_EMAILS`。後者只影響後端，登入時會寫入 `rs_profiles.role`。
- Supabase 與 Cloudflare 免費額度夠做課堂練習，但不保證流量、檔案大小或 webhook 延遲。R2 免費額度用完會停止或開始計費，要看當時的方案。Supabase 免費專案閒置可能暫停。不要把正式客戶資料放進沒有備份的練習專案。
- CORS 不是登入。API 會檢查 Supabase 的使用者權杖，或在示範模式檢查示範 cookie / `x-demo-role`。

## 還要你自己完成的設定

這些步驟需要你的帳號，這一版沒有代你建立：

- Supabase：前綴 migration 已經套在 louiswong72871's Project，不要重跑。接著打開 Email（電郵密碼）與 Google 登入，用顧客與管理員兩個帳號確認顧客看不到別人的 `rs_orders`。既有使用者要先登入一次，後端才會補上 `rs_profiles`。
- Cloudflare R2 桶、API token、CORS，然後真的上傳一個 PDF。
- Stripe 測試模式（或獨立 sandbox）與 Stripe CLI 轉發 webhook。
- 把 n8n 流程匯入並保持停用，直到 Header Auth 建好。
- 用實體手機開 Expo Go，把 `EXPO_PUBLIC_API_URL` 設成電腦的區網 IP。
