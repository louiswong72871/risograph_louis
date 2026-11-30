# Cloudflare Workers

本機開發仍用 Node 跑 Next.js：`npm run dev`、`npm run build`、`npm run start`。公開示範網站改用 Cloudflare 的 [vinext](https://github.com/cloudflare/vinext) 部署到 Workers，不要用 OpenNext。

## 示範網站

Worker 名稱是 `risograph-studio`，帳號是 Louis72871@gmail.com 的帳戶，公開網址是 `https://risograph-studio.louis72871.workers.dev`。這是示範／待設定模式：不要接正式 Supabase，也不要放 Stripe、PayMe、R2、n8n 或 `ADMIN_EMAILS` 等秘密。

示範訂單寫在 Workers KV 綁定 `DEMO_STORE`。vinext 資料快取寫在獨立的 `VINEXT_KV_CACHE` 綁定（命名空間 `risograph-studio-vinext-cache`），不與訂單資料共用。本機 Node 沒有這個綁定時，仍寫到已被 git 忽略的 `apps/web/.data/`。

請不要改動已存在的 `risograph-studio-media` Worker。

## 設定

- 真正的部署設定在 `cloudflare.config.ts`。`wrangler.example.jsonc` 只是早期範本。
- `compatibility_date` 用 `2026-11-29`。`observability.enabled` 與 `observability.traces.enabled` 都要打開。
- Vite 建置讀 `apps/web/env-demo/`，不會讀 `.env.local`。不要把秘密放到 `env-demo`。
- 遷移時用的 vinext 選項是：`--cdn-cache=none --data-cache=none --image-optimization=none --no-prerender`。公開圖檔已在 `public/`，示範站不另開快取或影像最佳化。

## 指令

在 `apps/web`：

```bash
npm run dev:vinext
npm run build:vinext
npm run start:vinext
npm run deploy:vinext
```

`npm run dev` 仍然是本機 Next.js。秘密若要給正式站，只能放 Wrangler / `cf` secrets 或 `.dev.vars`，不要寫進 git。這個示範站不要上傳那些值。
