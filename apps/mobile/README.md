# 手機 App

這是孔版印務社的獨立 Expo 顧客端，不是網站的手機版畫面。完整步驟也在專案根目錄的 `README.md`。這一版用 Expo Go 預覽，不是 EAS，也不上架 App Store。

## 連正式網站

把 API 指到已部署的 Worker，不必啟動本機 `apps/web`：

```bash
git pull origin main
cp .env.example .env
```

在 `apps/mobile/.env`（已被 git 忽略，不要提交）填：

```
EXPO_PUBLIC_API_URL=https://risograph-studio.louis72871.workers.dev
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```

後兩個填與網頁相同、可公開的專案網址和 anon key；若你已經有，沿用即可。**不要**放 service role、Stripe、PayMe 或 R2 密鑰。

```bash
npm install
npm run start
```

用手機相機或 Expo Go 掃描終端機的 QR code，再用與網頁相同的真實帳號（Google 登入）登入。改完 `.env` 要停掉 Expo 再啟動。

Google 登入要在 Supabase Authentication 的 Redirect URLs 加上 App 的回跳網址。Expo Go 通常是 `exp://<電腦區網IP>:8081/--/auth/callback`（以 Expo 啟動時顯示的位址為準），另外也可加上 `risograph://auth/callback`。

Expo Go 在手機上呼叫 API 不走瀏覽器 CORS，公開 Worker 不必為它設定 `CORS_ORIGINS`。只有在瀏覽器跑 Expo web 時，才可能需要把例如 `http://localhost:8081` 加進那個變數。

## 改連本機後端

若要連這台電腦上的 `apps/web`：

- 只在這台電腦上預覽時，可以用 `http://127.0.0.1:43123`
- 實體手機不能用 `localhost` 或 `127.0.0.1`（那是手機自己）。請填電腦的區網 IP，並加上現有的網頁埠，例如 `http://192.168.1.20:43123`。手機與電腦要在同一個網路。
- 若 `http://127.0.0.1:43123` 已經在跑 `apps/web`，不要再開第二個開發伺服器。

示範模式不必設定 Supabase 服務金鑰；連正式 Worker 時 `demoMode` 是關閉的，請用真實帳號。

App 會讀公開的 `/api/content` 與 `/api/config`；後端連得上時，店務在網頁改的工作室名稱、標語與首頁介紹會出現在 App，不必重建。連不到時使用程式預設（孔版印務社）。

付款會在系統瀏覽器打開後端回傳的結帳網址（Stripe Hosted Checkout，或已設定時的 PayMe）。App 裡沒有收款連結或密鑰。

已登入的顧客可以在訂單畫面查看或下載／分享自己上傳的稿件。上傳與下載都走已登入的 Worker 代傳。示範模式下，若下單時有把檔案傳到後端，才能真正打開；只有檔名、沒有檔案內容時，畫面會說明無法開啟，不會假裝下載。

店務看板、油墨與紙張庫存在網頁，不在這個 App。
