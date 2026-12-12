# 孔版印務社 — 代理守則

以 [專案計畫](docs/project-plan.md)與[實作順序](docs/setup-prompt.md)為準。一次只做目前步驟，完成並經使用者確認後再進下一步。

## 回覆

一律用繁體中文回覆。技術名稱保留英文，包括 Risograph、Supabase、Vercel、Cloudflare R2、Resend、PayMe、Stripe、n8n、Next.js、Expo。

## 2026-12-11 的範圍

- 目前先整理網站結構與介面規格。顧客可先選印刷規格，再註冊或登入，會員才可上傳正式稿件及建立訂單。Google 與電郵密碼登入均保留。
- 主選單前後一致，登出放在會員頁。目前頁只用粉紅文字標示。全站移除黃色橫幅，示範資訊在相關頁內用文字顯示。
- 登入頁在桌面右側顯示電郵密碼、Google 登入、註冊和忘記密碼。密碼重設由 Supabase Auth 發連結，寄送目標為 Resend SMTP。店務從 `/admin` 直接開啟，顧客頁不顯示店務入口。
- 店務 CMS 管理會員、訂單、印刷素材。素材預留參考圖，稿件下載要驗證權限。
- Web 的主機目標為 Vercel。會員與業務資料沿用 Supabase，檔案用 Cloudflare R2，建立訂單後由 Resend 寄確認信，PayMe 收款連結只作導向。
- 本機沿用既有的 Supabase 設定。登入、R2 及 Stripe 測試設定要在本機與 Vercel 各自驗收。共用 Supabase Auth 設定仍以實際狀態為準。

## 專案限制

- 不要重跑 `supabase/migrations/20261128140000_init_rs_risograph.sql`。不要改未加前綴的 `public.profiles`、`public.orders` 或 `on_auth_user_created`、`on_auth_user_created_c34`。`20261127140000_init_risograph.sql` 只是原稿。
- 秘密只放在 `apps/web` 的伺服器環境。不要放進客戶端、`NEXT_PUBLIC_`、`EXPO_PUBLIC_`、回覆或 git。Supabase anon key 可以公開。
- 改價目必須同時改 `apps/web/src/lib/pricing.ts` 與已套用的 `rs_enforce_order_insert()`。
- 依賴安裝成功後才跑 `npm run dev`。`43123` 埠已有開發伺服器時沿用它。本機網址為 `http://127.0.0.1:43123`。
- Google 維持 Testing，將使用的 Gmail 加進測試使用者，沿用 `http://127.0.0.1:43123/auth/callback`。會員頁在 `/member`。
- 這輪不加庫存扣帳、多機排程、電子發票、會計、線上拼版預覽、自訂網域或 DNS。
- 沒有使用者要求時，不 commit、不部署、不建立雲端專案或資料表。
