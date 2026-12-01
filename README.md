# 孔版印務社

這是一個給學生看的起步專案。顧客可以在網頁或手機建立孔版印刷訂單；店務可以在網頁看訂單、改印製狀態，並記錄每一張單的營收與墨水成本，算出毛利。

還沒申請 Supabase、Stripe、Cloudflare R2 或 n8n 也可以把兩個 App 跑起來。畫面上會寫 **示範／待設定模式（Demo / Setup mode）**。那種狀態不會真的收款，也不會把檔案傳到雲端。

## 資料夾

```text
apps/web          網頁與唯一的後端（Next.js）
apps/mobile       顧客用的 Expo App
supabase/migrations   資料表與 RLS
automation        預設停用的 n8n 流程
docs              專案計畫與核准範圍
```

`apps/web` 和 `apps/mobile` 各有自己的 `package.json` 與 `package-lock.json`。不要在根目錄用 npm workspaces 把它們捆在一起。

## 需要先裝好的東西

- Node.js 22 或更新的版本
- npm
- 看手機時：手機上的 Expo Go，或模擬器。電腦與手機要在同一個 Wi-Fi

## 啟動網頁

在專案根目錄：

```bash
cd apps/web
npm install
npm run dev
```

瀏覽器打開 [http://127.0.0.1:43123](http://127.0.0.1:43123)。請用這個位址。開發模式預設只信任 `localhost` 與 `127.0.0.1`；用別的主機名稱開頁時，Next 會擋住開發用的腳本，黃條和登入按鈕就不會動。手機打 API 不受這條限制。

1. 首頁會看到工作室介紹，上方有黃色的示範模式提示。
2. 到「登入」，選「以顧客身分繼續」，建立一張印單。示範模式不會打開 Stripe，訂單會標成「示範入帳」。
3. 登出後改選「以店務管理員身分繼續」，打開「店務」。你會看到營收、墨水成本與毛利。改成本後再儲存，毛利會重算。店務裡的「網站內容」可以改首頁與印刷說明的公開文案；儲存後重新整理公開頁就會看到。還沒設定或讀取失敗時，會回到程式裡的預設文案。

網頁聽在 `0.0.0.0:43123`，所以區網裡的手機連得到這台電腦。

## 啟動手機

要用 Expo Go 看正式網站時，不必啟動本機 `apps/web`。把 API 指到已部署的 Worker，再用與網頁相同的真實帳號登入。不是 EAS，也不上架 App Store。

另開一個終端機：

```bash
git pull origin main
cd apps/mobile
cp .env.example .env
npm install
npm run start
```

`apps/mobile/.env` 請這樣填（這個檔已被 git 忽略，不要提交）：

- `EXPO_PUBLIC_API_URL=https://risograph-studio.louis72871.workers.dev`
- `EXPO_PUBLIC_SUPABASE_URL` 與 `EXPO_PUBLIC_SUPABASE_ANON_KEY`：填與網頁相同、可公開的專案網址和 anon key。若你已經有這兩個值，沿用即可。**不要**放 service role。

若要改連本機 `apps/web`，才把 API 改成電腦的區網 IP，例如 `http://192.168.1.20:43123`。不要寫 `localhost`：手機上的 localhost 是手機自己。看 IP 的方式：

- macOS：系統設定 → 網路，或在終端機跑 `ipconfig getifaddr en0`
- Windows：`ipconfig`，看無線網路的 IPv4
- Linux：`ip addr`

預覽方式：

- **Expo Go**：終端機的 QR code 用手機相機或 Expo Go 掃描，再用真實帳號（與網頁相同的 Google 登入）登入。
- **模擬器**：在 Expo 終端機按 `i`（iOS，需要 Mac）或 `a`（Android 模擬器）。
- 改完 `.env` 要停掉 Expo 再啟動。公開的 `EXPO_PUBLIC_` 變數是在啟動時讀的。

Google 登入要在 Supabase Authentication 的 Redirect URLs 加上 App 的回跳網址。Expo Go 通常是 `exp://<電腦區網IP>:8081/--/auth/callback`（以 Expo 啟動時顯示的位址為準），另外也可加上 `risograph://auth/callback`。

手機這一版只有顧客流程，與網站的手機版畫面不是同一件事。店務看板、油墨與紙張庫存在網頁。連正式 Worker 時不必再開本機網頁開發伺服器；若你改連本機且 `43123` 埠已在跑，不要開第二個。

App 會讀公開的 `/api/content` 與 `/api/config`。後端連得上時，店務在網頁改的工作室名稱與標語會出現在 App，不必為改文案而重建。付款會在系統瀏覽器打開後端回傳的結帳網址；App 不會存放 PayMe 連結或 Stripe 密鑰。稿件上傳與下載走已登入的 Worker 代傳，不會使用公開或預簽的檔案網址。

Expo Go（手機上的原生 App）呼叫 API 不走瀏覽器 CORS，所以公開 Worker 不必為 Expo Go 設定 `CORS_ORIGINS`。只有在瀏覽器跑 Expo web 時，才可能需要把例如 `http://localhost:8081` 加進 Worker 的 `CORS_ORIGINS`。

## 環境變數放哪裡

| 檔案 | 你要做的事 |
| --- | --- |
| `apps/web/.env.example` | 複製成 `apps/web/.env.local`，再填值 |
| `apps/mobile/.env.example` | 複製成 `apps/mobile/.env`，填 Worker API 網址，以及可公開的 Supabase URL 與 anon key |
| `apps/web/.dev.vars.example` | 以後部署 Workers 才用，現在保持空白 |

這些複製出來的檔案已經被 git 忽略。範例檔裡沒有真實金鑰。

可以放進 `NEXT_PUBLIC_` / `EXPO_PUBLIC_` 的只有 Supabase 的網址與 anon key。anon key 設計上就是給瀏覽器的，真正擋住資料的是 RLS。**service role、Stripe 密鑰、n8n 密鑰、webhook 密鑰，以及 PayMe 收款連結，只能留在 `apps/web` 的伺服器環境。** 稿件用 Worker 的 R2 綁定存取，不要再放 R2 的 S3 API 金鑰。PayMe 連結只寫在 `apps/web/.env.local` 的 `PAYME_PAYMENT_URL`。範例檔留空，不要提交真實連結。

改了 `NEXT_PUBLIC_` 之後要重新啟動 `npm run dev`。正式 `npm run build` 會把公開變數包進前端，所以 build 之前就要填好。

共用專案 **louiswong72871's Project** 已經有別的 `public.profiles` 與 `public.orders`。這個 App 只用已套用的 `supabase/migrations/20261128140000_init_rs_risograph.sql`（`rs_profiles`、`rs_orders`、`rs_stripe_events`）。不要再執行它，也不要執行未加前綴的 `20261127140000_init_risograph.sql`。

第一個店務管理員：在 Supabase SQL 執行

```sql
update public.rs_profiles set role = 'admin' where email = 'you@example.com';
```

或在 `.env.local` 設定 `ADMIN_EMAILS=you@example.com`。那個人登入後，後端會把資料庫角色升成 admin。

## 已經檢查過的事

在這個專案寫成的當下，於本機跑過：

- `apps/web`：`npm test`、`npm run lint`、`npm run typecheck`、`npm run build`
- 用本機伺服器點過首頁、示範下單、店務看板的毛利
- `apps/mobile`：`npm run typecheck`，以及當時環境允許的 Expo doctor / export

單元測試涵蓋售價與毛利、R2 上傳前的檔案檢查、Stripe webhook 驗簽與重複入帳。

## 還沒做、需要你的帳號或裝置

- Supabase：前綴資料表已經在共用專案上。打開 Google 登入，用顧客與管理員兩個帳號確認顧客讀不到別人的 `rs_orders`。舊帳號要登入一次，才會出現 `rs_profiles`。
- Cloudflare R2：在 Worker `risograph-studio` 綁定私人桶 `risograph-prints`（綁定名稱 `R2_DOCUMENTS`）。瀏覽器與 App 只對已登入的 Worker 上傳或下載，不要填 S3 API token，也不要把桶設成公開。
- Stripe：用測試模式建立 Checkout，並用 Stripe CLI 把 webhook 轉到 `/api/webhooks/stripe`。回到成功頁不算付款完成。
- PayMe：在共用專案執行 `supabase/migrations/20261128180000_rs_orders_awaiting_payme.sql`，讓 `rs_orders.payment_status` 可以是 `awaiting_payme`。收款連結只放在 `apps/web/.env.local` 的 `PAYME_PAYMENT_URL`。留空時按鈕是待設定，不會把訂單標成已付款。個人收款連結不會自動入帳。
- 紙張：在共用專案執行 `supabase/migrations/20261129120000_rs_orders_paper_sizes.sql` 一次，才接受 A5、A6、自訂，並寫入 `width_mm` / `height_mm`。這次的網頁會讀這兩個欄位，套用前不要部署。已經用 B4 或 B5 下的單仍可讀。新表單不再提供 B4、B5。
- 網站內容：在共用專案執行 `supabase/migrations/20261130190000_rs_site_content.sql` 一次，正式環境的公開文案才會存進 `rs_site_content`。尚未套用前，示範模式仍可把文案寫在本機 `apps/web/.data/site-content.json`；讀取失敗時公開頁會使用程式預設。這次還沒有在共用專案套用此 migration。
- n8n：匯入 `automation/order-status-notification.json`，保持停用，直到你在 n8n 裡建好 Header Auth。
- 手機：用實體裝置與區網 IP 走一次下單。這台開發環境沒有你的手機。

不要把練習用的免費專案直接拿去收真實客戶的錢。Supabase 免費專案可能因閒置暫停，R2 免費額度也有上限。細節在 `docs/project-plan.md`。

## 第一個練習

公開頁的工作室名稱、標語與介紹，現在可以在網頁店務的「網站內容」改，不必改程式發版。`apps/web/src/lib/brand.ts` 與 `apps/web/src/lib/site-copy.ts` 仍是尚未設定或讀取失敗時的預設文案。

1. 用示範店務登入，打開 `/admin/content`。
2. 改「工作室名稱」，按儲存，再重新整理首頁。
3. 按「還原預設」，該欄會回到程式裡的預設文字。
4. 手機 App 在 API 連得上時，會讀同一套公開內容。若要確認，改完名稱後重新打開或回到 App 首頁。連不到後端時，仍使用 `apps/mobile/src/lib/brand.ts` 的預設文案。

改價目要同時改 `apps/web/src/lib/pricing.ts` 和已套用的 `rs_enforce_order_insert()`。最新函式在 `supabase/migrations/20261129120000_rs_orders_paper_sizes.sql`。不要改、也不要重跑 `20261128140000_init_rs_risograph.sql`。不要去改共用專案上未加前綴的表。

## 常用指令

在 `apps/web`：

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm run start
```

在 `apps/mobile`：

```bash
npm run typecheck
npx expo-doctor
npx expo export --platform web --output-dir dist
```

Workers 的部署筆記在 `apps/web/CLOUDFLARE.md`。這一版沒有部署。
