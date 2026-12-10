# Cloudflare Workers

本機開發仍用 Node 跑 Next.js：`npm run dev`、`npm run build`、`npm run start`。公開網站用 Cloudflare 的 [vinext](https://github.com/cloudflare/vinext) 部署到 Workers，不要用 OpenNext。

## 網站

Worker 名稱是 `risograph-studio`，帳號是 Louis72871@gmail.com 的帳戶，公開網址是 `https://risograph-studio.louis72871.workers.dev`。請不要改動已存在的 `risograph-studio-media` Worker。

示範訂單寫在 Workers KV 綁定 `DEMO_STORE`。vinext 資料快取寫在獨立的 `VINEXT_KV_CACHE` 綁定（命名空間 `risograph-studio-vinext-cache`），不與訂單資料共用。本機 Node 沒有這個綁定時，仍寫到已被 git 忽略的 `apps/web/.data/`。

若要離開示範模式、改用共用 Supabase，只能把下列變數設成 Worker 的伺服器端密鑰（secret），不要寫進 git，也不要放進 `env-demo/` 或 `cloudflare.config.ts`：

- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`（可公開的 anon key）

<<<<<<< HEAD
`observability.enabled` 與 `observability.traces.enabled` 都要打開，Workers 才會同時留下 logs 與 traces。

## 工作室圖片的公開連結

顧客訂單仍在 `orders/`，這個 Worker 不讀那些物件。只公開 `studio/` 底下的 png、webp、jpg。

1. 把圖放進 `apps/web/public/studio`。檔名只用英文、數字、底線。
2. 在 `apps/web` 執行 `node scripts/upload-studio-media.mjs`。它用現有的 R2 金鑰上傳，金鑰不會印出來。
3. 在 `workers/media` 部署 `risograph-studio-media`。它綁同一個桶 `risograph-prints`，網址像 `https://risograph-studio-media.<account>.workers.dev/studio/檔名.png`。
4. 把那個網址（不要加 `/studio`）寫進 `NEXT_PUBLIC_MEDIA_BASE_URL`，再重啟開發伺服器。空白時，網站改讀本機 `public/studio`。
=======
前端登入需要後兩個變數在建置時可用。把它們放在已被 git 忽略的 `env-demo/.env.local`，再跑 `npm run build:vinext` 或 `npm run deploy:vinext`。不要把 service role、PayMe、Stripe、R2 的 S3 API 金鑰、n8n 或 `ADMIN_EMAILS` 寫進那個檔案，也不要把那些值放到這個 Worker。

稿件本體存在私人 R2 桶 `risograph-prints`，透過 Worker 綁定 `R2_DOCUMENTS` 讀寫。訂單紀錄和物件路徑（`orders/{userId}/...`）留在 Supabase。上傳與下載都由已登入的 Worker 代傳（`PUT /api/uploads`、`GET /api/orders/:id/file/content`），不使用預簽 S3 網址，也不要把桶設成公開。本機 `npm run dev` 沒有這個綁定，檔案上傳要在已部署的 Worker 或 `npm run dev:vinext` 測試。請不要改動 `risograph-studio-media`。

## 設定

- 真正的部署設定在 `cloudflare.config.ts`。`wrangler.example.jsonc` 只是範本。
- Worker entry 是 `worker/index.ts`（轉呼叫 vinext，並處理每 5 分鐘的未付款逾期取消）。`triggers.scheduled` 也寫在同一個設定檔。
- `compatibility_date` 用 `2026-11-29`。`observability.enabled` 與 `observability.traces.enabled` 都要打開。
- Vite 建置預設讀 `apps/web/env-demo/`，不會讀 `.env.local`。
- 遷移時用的 vinext 選項是：`--cdn-cache=none --data-cache=none --image-optimization=none --no-prerender`。公開圖檔已在 `public/`。

## 指令

在 `apps/web`：

```bash
npm run dev:vinext
npm run build:vinext
npm run start:vinext
npm run deploy:vinext
```

`npm run dev` 仍然是本機 Next.js。
>>>>>>> origin/main
