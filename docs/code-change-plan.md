# 程式修改計畫

這份是操作清單。每一段做完並看到該段的結果後，才做下一段。沒有明確指示開始之前，不要改程式。

## 會改什麼

六個改動，依落地順序：

1. `pr-webhook-ack`。沒有訂單編號的 Stripe 事件回 200，讓 Stripe 停止重送。
2. `pr-webhook-wait`。顧客從 Stripe 回到訂單頁後，頁面等到 webhook 入帳才顯示「已付款」。
3. `pr-checkout-reuse`。同一張未付款訂單若已有 open 的 Checkout，沿用該網址。
4. `pr-retry-same-order`。建單已成功、結帳失敗時，再按一次沿用那張訂單。
5. `pr-login-next`。Google 登入完成後，`next` 只能回到這個網站。
6. `pr-download-key`。下載網址只簽給訂單擁有者自己的物件鍵。

## 依存

`pr-webhook-ack`、`pr-webhook-wait`、`pr-checkout-reuse`、`pr-login-next`、`pr-download-key` 都從目前主幹開分支。

`pr-webhook-wait` 不依賴 `pr-webhook-ack` 才能入帳。先做 `pr-webhook-ack`，是為了讓 Stripe CLI 的紀錄不會被 500 重試蓋過。

`pr-retry-same-order` 等 `pr-checkout-reuse` 合併後再做。否則失敗後的再試會對同一張訂單再開一筆 Checkout。

`pr-webhook-wait`、`pr-retry-same-order`、`pr-login-next` 改到使用者會看到的流程，合併前要先給人看過。

## 前提

「使用者會在現有畫面上對同一張訂單付兩次」這個前提不成立。網頁只有 `apps/web/src/app/orders/new/page.tsx` 會呼叫 `/api/checkout`，而且是在 `POST /api/orders` 成功之後呼叫一次。按鈕在 `submitting` 時停用。訂單頁沒有再付款按鈕。

失敗後再按，會再上傳並再建一張訂單。那是另一個缺陷，對應 `pr-retry-same-order`。`pr-checkout-reuse` 只讓第二次 `POST /api/checkout` 安全，不解決重複建單。

## pr-webhook-ack

- [ ] 依存。無。從主幹開分支。
- [ ] 可改的檔案。`apps/web/src/lib/fulfillment.ts`、`apps/web/src/lib/fulfillment.test.ts`。
- [ ] 這一段只做一件事。`missing_order` 回 200。`order_id` 不是 uuid 時不要查資料庫。
- [ ] 看得到的結果。`stripe trigger checkout.session.completed` 轉到本機時，CLI 顯示 200，而且不會一直重送。帶有真實 `metadata.order_id` 的付款仍照舊入帳。

驗證：

- [ ] 單元。新增「沒有 metadata 的 `checkout.session.completed` 回 200」測試。`npm test` 在 `apps/web` 通過。既有的金額不符、未付款、已入帳測試仍通過。
- [ ] 實機。Stripe CLI 維持轉送到 `http://127.0.0.1:43123/api/webhooks/stripe`。執行 `stripe trigger checkout.session.completed`。通過條件是轉送結果為 200。接著用測試卡付一張真實訂單。通過條件是該訂單變成已付款，而且只入帳一次。
- [ ] 效能。指標是 webhook 處理一筆沒有訂單編號的事件的中位數時間。探針是改碼前先對主幹送 5 次同樣的事件，記下中位數。失敗線是改碼後 5 次的中位數超過主幹的兩倍。
- [ ] 這一節不改畫面。實機的 200 與真實入帳都看到後才合併。

## pr-webhook-wait

- [ ] 依存。無。實機時若 `pr-webhook-ack` 已合併，CLI 紀錄會比較乾淨。
- [ ] 可改的檔案。`apps/web/src/app/orders/[id]/page.tsx`。不改版面，不改徽章文案。
- [ ] 這一段只做一件事。網址帶 `checkout=success`、訂單仍是未付款時，頁面顯示正在等待入帳，並每隔至少 2 秒重讀 `GET /api/orders/:id`。讀到 `paid` 就停。30 秒後仍是未付款也停，徽章維持「未付款」。`checkout=cancel` 仍只顯示「未付款」，不輪詢。
- [ ] 看得到的結果。付款完成回到訂單頁後，不用手動重新整理，徽章會從「未付款」變成「已付款」。webhook 沒到之前，徽章不會先變成「已付款」。

驗證：

- [ ] 單元。`apps/web` 的 `npm test` 維持通過。輪詢的停止條件若抽成純函式，測試要涵蓋「已付款就停」與「滿 30 秒就停」。
- [ ] 實機。用 Stripe 測試卡付一張新訂單。通過條件是回到 `?checkout=success` 後，徽章在 webhook 入帳後變成「已付款」，而且這次沒有按重新整理。另開一張訂單，在 Stripe 按取消。通過條件是頁面顯示「未付款」，網路紀錄裡沒有重複的訂單讀取。
- [ ] 效能。指標是 `checkout=success` 且尚未入帳時，`GET /api/orders/:id` 的次數。探針是瀏覽器網路紀錄，觀察 35 秒。主幹基準是 1 次。失敗線是超過 15 次、任兩次間隔少於 2 秒、或徽章已經是「已付款」之後還有讀取。
- [ ] 人看過再合併。

## pr-checkout-reuse

- [ ] 依存。無。從主幹開分支。它不修重複建單。
- [ ] 可改的檔案。`apps/web/src/lib/orders-service.ts`，以及「沿用、重建、或停止」這個純函式的單元測試。
- [ ] 這一段只做一件事。未付款而且已經有 `stripeSessionId` 時，先讀那一筆 Checkout。狀態仍是 open 就回傳原來的網址。過期才建立新的一筆，並寫回新的 `stripeSessionId`。已付款的提前返回維持不變。
- [ ] 看得到的結果。對同一張未付款訂單送兩次 `POST /api/checkout`，Stripe 裡只有一筆 open 的 Checkout。

驗證：

- [ ] 單元。純函式的測試裡，open 狀態得到沿用，過期得到重建，已付款得到停止。`npm test` 在 `apps/web` 通過。
- [ ] 實機。建立一張訂單後，對同一個 `orderId` 送兩次結帳。通過條件是兩次回應的 Checkout 網址相同，Stripe 後台只有一個 Session。
- [ ] 效能。指標是「已有 open session 時，`POST /api/checkout` 的中位數時間」。探針是改碼前先對主幹打 5 次，記下中位數。失敗線是改碼後 5 次的中位數超過主幹的兩倍。
- [ ] 這一節不改畫面。兩次結帳的網址相同之後才合併。

## pr-retry-same-order

- [ ] 依存。`pr-checkout-reuse` 已合併。
- [ ] 可改的檔案。`apps/web/src/app/orders/new/page.tsx`。
- [ ] 這一段只做一件事。同一次送出裡，訂單已經建立之後若結帳失敗，保留該訂單編號。再按一次時只呼叫結帳，不再上傳、不再建單。
- [ ] 看得到的結果。結帳失敗後再按一次，訂單列表只有原來那一張，並且打開原來的 Checkout。

驗證：

- [ ] 單元。`npm test` 在 `apps/web` 維持通過。
- [ ] 實機。讓第一次 `POST /api/checkout` 失敗，或在建立訂單後、跳轉前中斷。再按一次付款。通過條件是只多出一張訂單，而且瀏覽器打開的是同一個 Checkout 網址。
- [ ] 效能。指標是再試一次時的請求數。探針是瀏覽器網路紀錄。主幹基準是再試時又有一次 presign、一次上傳、一次建單、一次結帳。失敗線是再試時出現第二次 `POST /api/orders`。
- [ ] 人看過再合併。

## pr-login-next

- [ ] 依存。無。
- [ ] 可改的檔案。`apps/web/src/app/login/page.tsx`、`apps/web/src/app/auth/callback/route.ts`，以及一個共用的路徑檢查與它的單元測試。兩邊用同一個檢查。
- [ ] 這一段只做一件事。`next` 解析後的來源必須等於這個 App 的來源。不符合就改去 `/member`。
- [ ] 看得到的結果。Google 登入完成後，瀏覽器留在 `http://127.0.0.1:43123`。`next` 為 `/\evil.com` 時不會到 `evil.com`。

驗證：

- [ ] 單元。路徑檢查的測試包含 `/\evil.com`、`/\\evil.com`、`//evil.com`、`https://evil.com` 與 `/orders/abc`。前四個得到 `/member`。最後一個保持 `/orders/abc`。依據是 `new URL("/\\evil.com", "http://127.0.0.1:43123")` 目前會得到 `http://evil.com/`。
- [ ] 實機。開 `/login?next=/\evil.com`，用 Google 登入。通過條件是登入後的網址主機仍是 `127.0.0.1`。合法的 `/login?next=/orders` 仍進訂單列表。
- [ ] 效能。指標是 `GET /auth/callback?error=google` 的中位數時間。探針是改碼前對主幹打 5 次。失敗線是改碼後的中位數超過主幹的兩倍。這段檢查只做本機 URL 解析，不加外送請求。
- [ ] 人看過再合併。

## pr-download-key

- [ ] 依存。無。不改 SQL，不重跑 migration。
- [ ] 可改的檔案。`apps/web/src/lib/orders-service.ts` 的 `downloadFor`，以及對應測試。
- [ ] 這一段只做一件事。簽下載網址前，物件鍵必須通過 `objectKeyBelongsToUser(order.r2ObjectKey, order.userId)`。不符合回 404。
- [ ] 看得到的結果。訂單列指向別的使用者的物件鍵時，下載 API 不簽網址。`POST /api/orders` 既有的擁有者檢查維持不變。

驗證：

- [ ] 單元。物件鍵前綴與 `userId` 不同時，下載結果是 404。前綴相符時仍簽網址。`npm test` 在 `apps/web` 通過。
- [ ] 實機。用顧客身分呼叫自己的 `/api/orders/:id/file`。通過條件是仍取得自己的下載網址。另用一筆物件鍵前綴不符的訂單呼叫同一個 API。通過條件是 404，而且回應裡沒有下載網址。
- [ ] 效能。指標是 `GET /api/orders/:id/file` 的中位數時間。探針是改碼前對一張自己的訂單打 5 次。失敗線是改碼後的中位數超過主幹的兩倍。
- [ ] 這一節不改畫面。兩種下載結果都看到後才合併。

## 審查看過、這份不排程的項目

- `apps/web/src/lib/auth.ts` 讀 cookie 時沒有把更新後的 session 寫回去。這是推論，還沒有用超過 access token 壽命的真實登入觀察過。
- 店務在 Checkout 已建立後修改 `revenueCents`，webhook 會因金額不符而略過入帳。店務與 `ADMIN_EMAILS` 仍先放下。
- `markPaidIfUnpaid` 成功後若 `recordStripeEvent` 失敗，重送會當成已入帳而不再通知 n8n。n8n 尚未設定。
- 顧客的 `GET /api/orders/:id` 會帶回成本欄位。核准的資料模型允許顧客讀自己的 `rs_orders`。畫面只在管理員時顯示毛利。
- 手機付款後導回 `appUrl`。手機那一步還沒開始。開發伺服器的 `dev` script 已經綁 `0.0.0.0`。
- 訂單編號不是 uuid 時，`GET /api/orders/:id` 可能回 500。一般畫面不會產生這種網址。
- Google 登入失敗一律顯示用戶端密碼錯誤。照守則用 `http://127.0.0.1:43123` 登入即可避開 `localhost` 與 `127.0.0.1` 的 cookie 落差。這兩項先留在畫面上，不單開改動。
