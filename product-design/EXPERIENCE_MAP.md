# Experience Map

更新日期 2026-12-10。整站重整以現有 Web 顧客旅程為主，店務入口仍受原本角色限制。

## Sitemap

```text
首頁 /
  ├─ 專色、紙張、小量印刷（同頁滿版介紹）
  ├─ 下單 /orders/new
  │    ├─ 1. 選規格（紙張、墨色、印量）
  │    └─ 2. 交稿與付款（稿件、會員身分、付款方式）
  │         └─ Stripe Checkout → /orders/[id]
  ├─ 登入 /login（Google、email、註冊、忘記密碼）
  │    └─ /reset-password
  └─ 會員 /member
       └─ 印單明細 /orders/[id]
             ├─ 查詢付款狀態／繼續付款
             └─ 印製進度／下載稿件
店務 /admin（管理員）
  ├─ /admin/orders
  └─ /admin/customers → /admin/customers/[id]
```

舊入口 /about 導回首頁、/guide 導向下單、/orders 導向會員。已知聯絡資料由品牌設定統一顯示於頁尾，目前尚未設定。

## Core Tasks

| Task | Path | Navigation depth |
| --- | --- | --- |
| 開始下單 | 首頁 → 下單 | 1 |
| 登入 | 首頁 → 登入 | 1 |
| 忘記密碼 | 首頁 → 登入 → 忘記密碼 | 2 |
| 查印單 | 首頁 → 會員 → 印單明細 | 2 |
| 取消付款後恢復 | 會員 → 印單明細 → 繼續付款 | 由印單明細執行原訂單付款 |

## Flow

選規格時更新紙張、墨色、印量與開版費摘要。第二階段選稿件及登入會員，已登入者直接確認付款方式。使用現有後端建立訂單並前往 Checkout。返回後顯示實際後端付款狀態，未付款可安全地沿用現有 Checkout reuse 流程，付款確認可重新查詢。會員集中顯示印單與進度。

## Verification

路徑依實作確認。實際瀏覽器登入、選檔與 Stripe 付款尚待操作驗收。
