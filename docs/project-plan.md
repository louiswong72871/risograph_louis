# 孔版印務社專案計畫

2026-12-11 更新。這份文件定義 Web 的目標結構。[設定說明](setup-prompt.md)記錄實作順序，[顧客與店務路徑](../product-design/EXPERIENCE_MAP.md)定義操作與頁面。

## 顧客下單

以 [顧客端開發與驗收計畫](customer-acceptance.md) 分別追蹤 Web 與 Expo Go 的訪客和會員流程。

[流程審查](customer-workflow-review.md) 記錄缺口及決策，[分階段修改計畫](customer-change-plan.md) 列出修改位置及驗收順序。

1. 顧客可先瀏覽紙張與墨色參考圖，選尺寸、墨色、印量並看試算。現有價目、交件方式及每色交稿規則沿用。
2. 選完規格按「下一步」後，已登入會員繼續。訪客在下單流程內選擇註冊或登入。沿用 Google、電郵密碼、忘記密碼和重設密碼。若註冊需要確認電郵，從信內連結回到下單草稿。
3. 規格草稿留在同一瀏覽器。回程如未能保留本機檔案選擇，清楚要求重新選檔。正式稿件上傳和建立訂單均要求有效會員身分。
4. 顧客確認規格、稿件、交件方式及金額，再按「建立訂單」。伺服器重算金額，核對稿件擁有者、格式與大小，並用穩定的提交識別碼處理重試。
5. 成單後顯示訂單編號與待付款狀態，Resend 寄出「已收到訂單」確認信。顧客自行按「前往 PayMe」開啟工作室的官方收款連結。使用真實連結在手機驗收是否能開啟 PayMe App。店務核對到帳後才確認付款。
6. 會員頁集中顯示自己的訂單、付款和印製進度、稿件下載及登出。桌面和手機主選單共用固定項目與順序。

## 店務 CMS

| 功能 | 工作內容 | 既有入口 |
| --- | --- | --- |
| 會員名單 | 搜尋會員、查看聯絡資料與訂單 | `/admin/customers` |
| 訂單列表 | 按付款及印製狀態篩選，查看印刷規格與稿件，對帳及更新進度。沿用既有訂單成本欄位 | `/admin/orders` |
| 印刷素材 | 管理紙張及墨色資料，為每個項目預留參考圖與替代文字，店務可預覽、更換或清除圖片 | `/admin/paper`、`/admin/ink` |

店務由管理員直接開啟 `/admin`，顧客頁不顯示入口。店務頁和 API 都驗證管理員身分。公開頁面只讀取上架的素材名稱、規格與參考圖。會員資料、訂單稿件和店務成本依角色授權。參考圖用於選材，紙張與墨色實際印製結果以實物為準。

## 服務與資料

| 部分 | 目標 |
| --- | --- |
| 網站 | Vercel 執行 `apps/web` 的 Next.js App Router 與 Route Handlers |
| 會員與資料 | Supabase Auth 處理 Google 及電郵密碼。既有 `rs_profiles` 與 `rs_orders` 保存角色和訂單歸屬，RLS 限制會員資料存取 |
| 檔案 | Cloudflare R2 保存私人客戶稿件與店務上傳的參考圖。預先區分稿件和素材的物件路徑，素材由公開展示端點按上架狀態提供 |
| 訂單通知 | Next.js 後端在成功寫入訂單後透過 Resend 寄確認信，按訂單編號和事件類型去重。記錄寄送結果，失敗可重試，同一張訂單繼續可查 |
| 付款 | `PAYME_PAYMENT_URL` 只由伺服器讀取。既有 PayMe 端點驗證訂單擁有者及狀態後導向。前往連結及返回網站均維持待確認，店務對帳後更新 |
| Expo、Stripe、n8n | 保留現有程式與相容路徑。本輪新 Web 下單流程先驗收 PayMe 與 Resend |

Vercel 專案根目錄選 `apps/web`。現有 R2 上傳依賴 Worker 綁定，Vercel 版改由 Next.js 伺服器使用 R2 的 S3 相容 API。瀏覽器使用短時效的預簽 PUT 網址直傳，桶只允許所需來源的 CORS 請求。建單前由伺服器核查 R2 物件，下載前驗證授權再簽發短時效 GET 網址。沿用每檔 20 MB 與 PDF、PNG、JPG 限制。 [Vercel 專案根目錄](https://vercel.com/docs/monorepos) · [Cloudflare R2 預簽網址](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

確認信在建單後寄出，內容為訂單編號、摘要、應付金額及會員訂單連結。使用應用端寄送紀錄及 Resend idempotency key，讓重複提交與寄信重試可以獨立處理。 [Resend 去重文件](https://resend.com/changelog/idempotency-keys)

## 資料庫與工作範圍

- 沿用共用 Supabase 專案。禁止重跑 `20261128140000_init_rs_risograph.sql`，禁止改未加前綴的 `public.profiles`、`public.orders`、`on_auth_user_created`、`on_auth_user_created_c34`。`20261127140000_init_risograph.sql` 是原稿。
- 角色沿用 `rs_profiles.role`。首次登入補齊既有會員的角色資料時，以 `customer` 為預設並保留已存在的角色。既有 Stripe 相容路徑繼續以驗簽後的 webhook 和訂單金額確認入帳。
- 改素材欄位或通知紀錄前，先比對現有資料表與 RLS，再決定可沿用的位置。敏感設定只放在網站伺服器環境。改價目時同步更新 `pricing.ts` 與 `rs_enforce_order_insert()`。
- 這次先定網站結構、畫面與實作順序。雲端資源、正式部署、庫存扣帳、多台印刷機排程、電子發票、會計、拼版預覽、自訂網域和 DNS 另行處理。
