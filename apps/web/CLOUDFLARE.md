# Cloudflare Workers（先不要部署）

這個起步專案在本機用 Node 跑 Next.js。`npm run build` 與 `npm run start` 是已經驗證過的路徑。

之後若要放到 Cloudflare Workers，請用 Cloudflare 的 [vinext](https://github.com/cloudflare/vinext)，不要用 OpenNext。vinext 是現在官方建議的 Next.js on Workers 做法。這份專案還沒接上 vinext，也沒有建立任何遠端資源。

## 為什麼現在先用 Node

- Stripe SDK 與 R2 的 S3 預簽網址在 Node 上可以直接跑。
- 還沒設定 Supabase 時，示範訂單寫在 `apps/web/.data/`（已被 git 忽略）。Workers 沒有這個本機磁碟。
- 學生可以先把下單、毛利與 webhook 邏輯跑通，再處理部署。

## 準備好再部署時

1. 讀 vinext 的新專案或遷移說明，目標選 Cloudflare。
2. 把 `wrangler.example.jsonc` 的 `compatibility_date` 與 observability 設定帶進真正的設定。日期寫的是 2026-11-27。
3. 秘密放在 Wrangler secrets 或 `.dev.vars`（範本是 `.dev.vars.example`）。不要寫進 git。
4. R2 用 binding，不要把 access key 放進前端。桶子維持私人，CORS 範例在 `r2-cors.example.json`。瀏覽器上傳時，把你的網站來源加進去。React Native 直接 `PUT` 通常不走 CORS。
5. 部署前再跑一次 lint、typecheck、test 與 production build。

`observability.enabled` 與 `observability.traces.enabled` 都要打開，Workers 才會同時留下 logs 與 traces。

## 工作室圖片的公開連結

顧客訂單仍在 `orders/`，這個 Worker 不讀那些物件。只公開 `studio/` 底下的 png、webp、jpg。

1. 把圖放進 `apps/web/public/studio`。檔名只用英文、數字、底線。
2. 在 `apps/web` 執行 `node scripts/upload-studio-media.mjs`。它用現有的 R2 金鑰上傳，金鑰不會印出來。
3. 在 `workers/media` 部署 `risograph-studio-media`。它綁同一個桶 `risograph-prints`，網址像 `https://risograph-studio-media.<account>.workers.dev/studio/檔名.png`。
4. 把那個網址（不要加 `/studio`）寫進 `NEXT_PUBLIC_MEDIA_BASE_URL`，再重啟開發伺服器。空白時，網站改讀本機 `public/studio`。
