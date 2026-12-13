# 店面計畫

顧客在網站裡看到現成印件，每件顯示一張既有圖片和由 `quoteOrder()` 算出的港幣價格。顧客把印件放進購物車，再沿用現有 PayMe 付款。

這一輪不新增第二套價目，不新增商品資料表，也不把多件不同規格收成一筆 `rs_orders`。資料庫的 `rs_enforce_order_insert()` 只接受單一規格的金額。多件合併成一次收款要等另一次明確同意，再同時改 `apps/web/src/lib/pricing.ts` 與該函式。

圖片沿用 `apps/web/public/studio/` 與 `apps/web/public/paper-sizes/` 的 webp。`studioImage()` 已接受 png，這次不另做一組圖。

現成印件的圖就是商品本身。顧客不用再上傳稿件。結帳時伺服器把該圖當成這一單的印版，金額仍由 `quoteOrder()` 重算。

## 落地順序

```text
shop-1 店面與價格
  └── shop-2 購物車
        └── shop-3 單件付款     ← 改到付款互動，合併前要你看過
              └── shop-4 多件一次付款   ← 停在這裡，等你同意改資料表與計價函式
```

`shop-1` 從目前的 `main` 分支出來。後面每個 PR 接在前一個之上。

## shop-1 店面與價格

依賴：無。

可改的檔：

- `apps/web/src/lib/shop-catalog.ts`（新）
- `apps/web/src/lib/shop-catalog.test.ts`（新）
- `apps/web/src/app/shop/page.tsx`（新）
- `apps/web/src/lib/site-nav.ts`

做一件事。目錄裡每件印件有固定的紙張、色數、張數，以及一張既有圖片。頁面用 `quoteOrder()` 顯示港幣價格。

你會看到 `/shop` 列出印件。每件有圖和合計。主選單有「店面」。

驗證：

- [ ] 單元。每個目錄項目的合計等於同一組規格呼叫 `quoteOrder()` 的 `revenueCents`。
- [ ] 實機。開啟 `http://127.0.0.1:43123/shop`。畫面上的金額與測試裡的港幣金額相同，圖片來自既有的 `/studio/` 或 `/paper-sizes/` 路徑。
- [ ] 效能。先量目前首頁 `GET /` 的伺服器時間，再量 `GET /shop`。`/shop` 的中位數不得高於首頁中位數加 100 毫秒。各打 20 次，去掉最高和最低。

## shop-2 購物車

依賴：`shop-1` 已通過上面三項。

可改的檔：

- `apps/web/src/lib/shop-cart.ts`（新）
- `apps/web/src/lib/shop-cart.test.ts`（新）
- `apps/web/src/app/shop/cart/page.tsx`（新）
- `apps/web/src/app/shop/page.tsx`

做一件事。同一瀏覽器可以加入、更改張數、移除。合計是各列 `quoteOrder()` 的和。張數仍受 `MIN_COPIES` 與 `MAX_COPIES` 限制。重新整理後購物車還在。

你會看到兩件印件放在一起，合計是兩筆金額相加。關掉分頁再打開，項目還在。

驗證：

- [ ] 單元。兩件不同規格的合計等於兩次 `quoteOrder()` 相加。張數低於 10 或高於 500 時不寫入購物車。
- [ ] 實機。在 `/shop` 各加一件，打開 `/shop/cart`，合計與單元測試相同。重新整理後兩件仍在。
- [ ] 效能。購物車只讀本機儲存。`GET /shop/cart` 的中位數不得高於 `shop-1` 量到的 `GET /shop` 中位數加 50 毫秒。打法與 `shop-1` 相同。

## shop-3 單件付款

依賴：`shop-2` 已通過上面三項。合併前要你看過這個付款流程。

可改的檔：

- `apps/web/src/lib/orders-service.ts`
- `apps/web/src/app/shop/cart/page.tsx`
- 既有 PayMe 結帳路由，只在購物車要呼叫它時改呼叫端

做一件事。購物車裡只留一件時，建立一張訂單。金額由伺服器重算。印版使用該商品的既有圖片。顧客接著走現有的「前往 PayMe」。購物車裡超過一件時，這個 PR 不建立訂單，並說明要先留一件，或多件一次付款尚未開放。

你會看到一筆待付款訂單，金額與購物車那一件相同，並能打開 PayMe 連結。

驗證：

- [ ] 單元。目錄規格送進建單後，`revenueCents` 等於 `quoteOrder()`。兩件同時送出時拒絕建立訂單。
- [ ] 實機。以會員從 `/shop/cart` 只結一件。訂單頁顯示相同金額，PayMe 按鈕導向既有收款連結。第二件留在購物車時，結帳停住並顯示原因。
- [ ] 效能。沿用 `shop-2` 的購物車頁門檻。這一步不另設付款延遲門檻。PayMe 是導向，不在本機計時。

## shop-4 多件一次付款

依賴：`shop-3` 已合併，而且你另外同意新增訂單明細與計價約束。

這一步不在目前的執行範圍。多件不同規格不能塞進現有的一列 `rs_orders`。

## 這份計畫還不能證明的事

- 正式網站還沒有店面。這些 PR 都還沒開始。
- 多件印件合成一次 PayMe 收款還沒有做法。
- 現成印件以工作室圖片當印版。若你要顧客仍上傳自己的稿，`shop-3` 要改成把購物車規格帶回 `/orders/new`，而不是直接建單。
