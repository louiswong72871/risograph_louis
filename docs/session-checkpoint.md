# 工作階段 Checkpoint

更新日期：2026-12-12

## Git 狀態

- 分支：`codex/restore-web-baseline`
- 基礎提交：`84f94d1`（`Add S3-compatible Cloudflare R2 storage for Node`）
- 開始 checkpoint 時工作目錄乾淨，分支與 `origin` 同步。

## Google OAuth

- Google Cloud 專案沿用 `louiswongwork`。
- 使用者已建立新的 Web OAuth 用戶端。
- Supabase URL Configuration 已包含本機、Vercel 正式網址及 Vercel 預覽網址的 callback allowlist。
- 新用戶端的 Client ID 和對應 Client Secret 尚未確認已填入 Supabase Google provider。
- 新用戶端尚未完成登入驗收。先前出現的 Google `401 invalid_client` 發生在建立新用戶端之前。
- 下次先在 Supabase Authentication → Sign In / Providers → Google 填入新用戶端的 ID 和配對密碼，再從本機登入頁測試。
- 不要把 OAuth Client Secret 放進 Git、`NEXT_PUBLIC_` 或聊天室。

## Vercel 與本機

- Vercel 專案 `risograph-louis` 的 `risograph-louis.vercel.app` 尚無成功的正式部署。正式網址目前回傳 404，預覽部署可用。
- 本機 `apps/web` 依賴已安裝。Next.js 開發伺服器曾啟動於 `43123`，但工具環境無法從一般 shell 驗證本機瀏覽器連線。重開後先檢查該埠，再執行 `npm run dev`。

## Stripe

- 使用者選擇連接正式 Stripe 帳戶。
- Stripe MCP 目前只列出 `risograph-prints 沙盒`，`livemode=false`。正式帳戶尚未授權到目前工作階段。
- Stripe 授權流程曾列出 `helloboss` 和 `risograph-prints`。使用者看到沙盒選項且「授權」按鈕停用，正式帳戶名稱尚待確認。
- 恢復時先在 Stripe Dashboard 確認哪個帳戶處於 Live mode，再由授權流程加入該帳戶。不要把沙盒當成正式帳戶。
- 專案目前的 Web 下單付款路徑以 PayMe 為主，Stripe 保留既有相容路徑。本次先驗收既有 Stripe 設定。

## 恢復順序

1. 確認 Stripe Dashboard 中 `helloboss` 或 `risograph-prints` 哪個是正式帳戶，完成其授權。
2. 將新 Google OAuth Web 用戶端的 ID 和配對密碼填入 Supabase Google provider。
3. 以 `http://127.0.0.1:43123/login` 重新測試 Google 登入。
4. Vercel 正式部署恢復後，再驗收正式網址登入。
