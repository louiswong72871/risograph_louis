# 手機 App

這是孔版印務社的獨立 Expo 顧客端，不是網站的手機版畫面。完整步驟也在專案根目錄的 `README.md`。

示範模式不必設定 Supabase 服務金鑰。先啟動網頁後端；若 `http://127.0.0.1:43123` 已經在跑 `apps/web`，不要再開第二個開發伺服器。然後把 API 網址設成手機打得開的位址：

- 只在這台電腦上預覽時，可以用 `http://127.0.0.1:43123`
- 實體手機不能用 `localhost` 或 `127.0.0.1`（那是手機自己）。請填電腦的區網 IP，並加上現有的網頁埠，例如 `http://192.168.1.20:43123`。手機與電腦要在同一個網路。

```bash
cp .env.example .env
# 把 EXPO_PUBLIC_API_URL 改成上面這種打得開的位址
npm install
npm run start
```

改完 `.env` 要停掉 Expo 再啟動。App 會讀公開的 `/api/content` 與 `/api/config`；後端連得上時，店務在網頁改的工作室名稱、標語與首頁介紹會出現在 App，不必重建。連不到時使用程式預設（孔版印務社）。

付款會在系統瀏覽器打開後端回傳的結帳網址（Stripe Hosted Checkout，或已設定時的 PayMe）。App 裡沒有收款連結或密鑰。

店務看板、油墨與紙張庫存在網頁，不在這個 App。這一版沒有上架 App Store 或 Google Play。
