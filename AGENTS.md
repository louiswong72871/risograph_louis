# 孔版印務社 — 代理守則

範圍以 `docs/project-plan.md` 與 `docs/setup-prompt.md` 為準。使用者沒有明確改範圍之前，只做當前那一步。

## 回覆

一律用繁體中文回覆。技術名稱保留英文：Risograph、Supabase、Stripe、Cloudflare R2、n8n、Next.js、Expo。

## 開發順序

一次只做尚未完成的那一步。做完並經使用者確認後，才進下一步。

1. Supabase Google 登入。重新導向設成 `http://127.0.0.1:43123/auth/callback`。用顧客與管理員各登入一次，確認顧客看不到別人的 `rs_orders`。成員用 Gmail，維持 Google 的 Testing，並把成員信箱加進測試使用者。不要改成 GitHub 或 Facebook。
2. 在 `apps/web/.env.local` 設定 `ADMIN_EMAILS`，重啟開發伺服器後再登入，才進得了店務。
3. 填 R2 Access Key、套用 CORS，再上傳一個 PDF。
4. 填 Stripe 測試金鑰，用 Stripe CLI 把 webhook 轉到 `/api/webhooks/stripe`。成功頁重新導向不算付款成功。
5. 匯入 `automation/order-status-notification.json`，保持停用，直到 Header Auth 建好。
6. 啟動 `apps/mobile`。`EXPO_PUBLIC_API_URL` 用電腦的區網 IP，不要寫 localhost。

店務與 `ADMIN_EMAILS` 先放下。介面先不要改。Google 登入已成功，會員頁在 `/member`。R2 已接通。目前做 Stripe 測試付款。CLI 與 `.env.local` 都已對到 risograph-prints 沙盒 `acct_1Ugf69GUOor4gpgS`，webhook 密鑰已寫入，開發伺服器已重啟，`/api/config` 的 `stripe` 為 true。成功頁重新導向不算付款成功，要等 webhook。n8n 仍未設定。

## 不要做

這一版不做：紙張與墨水庫存扣帳、多台印刷機排程、電子發票與會計、線上拼版預覽、自訂網域與 DNS、部署到 Cloudflare Workers。不要新建雲端專案或資料表。

## 會弄壞專案的動作

這些是已經發生過、或會碰到共用 Supabase 專案的動作。以後不要再做。

- 不要再執行 `supabase/migrations/20261128140000_init_rs_risograph.sql`。不要改未加前綴的 `public.profiles`、`public.orders`，也不要改 `on_auth_user_created`、`on_auth_user_created_c34`。`20261127140000_init_risograph.sql` 只是原稿。
- 秘密只放在 `apps/web` 的伺服器環境。不要放進客戶端、`NEXT_PUBLIC_`、`EXPO_PUBLIC_`、回覆或 git。anon key 可以公開；service role 不可以。
- 改價目必須同時改 `apps/web/src/lib/pricing.ts` 與已套用的 `rs_enforce_order_insert()`。
- `npm install` 還沒成功（要看到套件已裝上）之前，不要跑 `npm run dev`。先前網路中斷會留下空的 `node_modules`，接著出現 `next: command not found`。
- 埠 `43123` 已經有開發伺服器時，沿用它。不要再起第二個，否則會 `EADDRINUSE`。網站用 `http://127.0.0.1:43123`。
- 沒有使用者要求時，不要 commit，也不要部署。

## 2026-12-10 使用者更新的會員與介面要求

後續確認：Google 登入與 email／密碼登入兩種方式都要保留，不應用後者取代前者。

此段取代先前僅 Google 登入與訪客結帳的規劃：Web 會員改用 email／密碼登入，提供註冊、忘記密碼及重設密碼。下單必須屬於會員，可先登入或先選規格與稿件，在付款前原地登入；不可未登入就建立正式訂單，不自動付款。會員頁集中訂單紀錄，/orders 導向 /member，導覽只有「下單」入口。選單目前頁面用粉紅文字，不用底色。黃色提示僅限真正示範模式，不因 n8n／PayMe 未設定而顯示。尚待實際信箱驗收 email 註冊與密碼重設；不表示已調整共用 Supabase 專案的 Auth 設定。
