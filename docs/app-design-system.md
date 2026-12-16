# 孔版印務社 App 設計系統

2026-12-16｜適用於 Expo 的 iOS 與 Android 顧客介面。Web 和 App 共用品牌、會員與訂單規則。下列規格供開發及驗收使用，實測結果記在[顧客驗收表](customer-acceptance.md)。

## 每次改畫面前

1. 先讀[專案計畫](project-plan.md)、[實作順序](setup-prompt.md)和[當前階段](customer-change-plan.md)，確認這次要完成的顧客操作。
2. 對照[網站頁面結構](../product-design/EXPERIENCE_MAP.md)、[網站視覺系統](ui-spec/視覺系統.md)、[參考畫面](ui-reference.md)與下表的實際程式。網站舊色票與現況有差異時，採用下方已確認的品牌色。
3. 按[App 頁面地圖](app-sitemap.md)安排手機操作。先找可沿用的資料、圖片、API 和純 TypeScript 規則，再用 React Native 元件處理觸控、鍵盤、安全區及返回手勢。
4. 用 frontend-design 檢查版面層次及品牌一致性，參考 UI UX Pro Max 的觸控、可讀性及無障礙指引。記錄實際使用的工具及測試範圍。
5. 以相同規格或測試會員比較兩端結果，更新驗收紀錄。當前步驟經確認後再進下一步。

## Web 與 App 對照

| 顧客操作 | Web 參考 | App 落點 |
|---|---|---|
| 瀏覽工作室、認識印刷 | [首頁](../apps/web/src/app/page.tsx)、[孔版介紹](../apps/web/src/app/risograph/page.tsx) | [首頁](../apps/mobile/src/app/index.tsx)同頁捲動 |
| 選尺寸、墨色、試算 | [下單頁](../apps/web/src/app/orders/new/page.tsx)、[報價 API](../apps/web/src/app/api/pricing/quote/route.ts) | [下單頁](../apps/mobile/src/app/orders/new.tsx)、[素材預覽](../apps/mobile/src/components/material-preview.tsx) |
| 登入及接續草稿 | [登入頁](../apps/web/src/app/login/page.tsx)、[下單登入表單](../apps/web/src/components/member-auth-form.tsx) | [會員表單](../apps/mobile/src/components/member-form.tsx)、[試算草稿](../apps/mobile/src/lib/order-draft.ts) |
| 查看訂單 | [會員頁](../apps/web/src/app/member/page.tsx) | [我的](../apps/mobile/src/app/member.tsx) → [我的訂單](../apps/mobile/src/components/order-list.tsx) → 訂單明細 |

兩端沿用同一 Supabase 專案及 Web API。報價以伺服器回傳為準，App 不另設價目。現有尺寸和色辦仍分別定義，以[跨端比對測試](../apps/web/src/lib/mobile-materials.test.ts)檢查差異。Next.js 的 HTML、CSS 及伺服器模組留在 Web。App 只使用公開設定及顧客可見資料。

## 視覺與操作

| 元素 | 採用方式 |
|---|---|
| 色彩 | 依[現行網站配色](../apps/web/src/app/globals.css)，品牌粉紅 `#FF48B0`、品牌藍 `#0078BF`、紙色 `#F8F1E3`。App 亮紙面用 `#FFFAF2`，內文近黑。黃色可作墨色色辦，全站不放黃色橫幅。 |
| 字級 | 依[共用樣式](../apps/mobile/src/components/studio.tsx)，內文 16、行高 26，段落標題 23–29，主標題 36–43。粗體標題及流程編號可加約 2 點套印偏移。內文與金額保持清晰。 |
| 圖文 | 首頁單欄，圖片貼齊左右邊緣，文字左右各留約 22 點及安全區。按原圖比例排版，避免裁掉圖解。選項圖片缺失時保留名稱、尺寸或色辦和選取操作。 |
| 紙張選項 | Web 和 App 各尺寸獨佔一行。左方是尺寸名稱與毫米數，右方是參考圖。保留縮圖位置，接近畫面再載入。照片失效時使用尺寸示意圖。 |
| 底部導覽 | [底欄](../apps/mobile/src/app/_layout.tsx)與「註冊會員」按鈕共用深藍色 `#2346C4`，無上邊框。首頁、下單、我的三欄等寬。首頁和我的文字水平及垂直置中，選中時只由白色轉為粉紅色，不加底框。中央直徑 68 點，粉紅底白字，後方白圓向右 5 點、向下 4 點。選中時前後圓對調，白底深粉紅字。 |
| 互動 | 觸控範圍至少 44 × 44 點。選色加勾號及次序，導覽標示選取狀態。輸入框保留無障礙名稱。檢查文字放大、鍵盤遮擋、顏色對比及底部安全區。 |
| 文案 | 使用繁體中文，說明下一個操作、費用或如何修正錯誤。開發環境、未提供的功能和店務安排留在文件。試單只在付款相關位置提示不扣款。 |

## 顧客流程

- **首頁**　工作室介紹、開始下單、認識孔版、印件選集、如何下單。用四個編號對應下單步驟。網站的印刷知識整合到首頁和下單選項，App 維持三項導覽。
- **下單**　印刷規格 → 稿件 → 交收 → 確認及付款。寬高常駐，選標準尺寸時預填，修改即切換自訂。最多三色，同時比較 10、50、100 張。規格變更後等待最新報價，失敗可重試。
- **會員接續**　訪客可試算，下一步只儲存規格。登入後重新報價，確認會員身分才可交稿及建單。登出或換帳戶時清除私人表單資料。
- **我的**　未登入直接顯示電郵和密碼欄位。「忘記密碼」置中，「尚未成為會員？」下方以藍色按鈕突出註冊。重寄驗證信只在註冊後或電郵未確認時出現。Expo Go 以電郵測試，Google 回程使用開發版驗收。
- **我的訂單**　獨立列表，分為全部、待付款、已完成。依訂單狀態顯示付款或核對進度。已提交付款證明時避免引導重複付款。

## 驗收與後續範圍

| 項目 | 檢查方式 |
|---|---|
| 畫面 | 分別用 iOS、Android 檢查滿版圖片、頁內定位、底欄錯位雙圓、選取對比及最後一個按鈕是否可按。打包成功只代表程式可以載入。 |
| 報價 | 兩端指定 A4、黑及螢光粉、50 張，對照固定費、紙費、墨費及合計。測試切換尺寸、缺圖、斷線重試及登入返回。 |
| 自動檢查 | 從根目錄執行 `npm run mobile:typecheck` 和 `npm --prefix apps/web test -- mobile-materials mobile-order-draft mobile-login`。 |
| 待開發及驗收 | Phase 2.3 已驗證真實 R2 和兩端素材 API，待實機確認圖片顯示。2.4 核對動態報價，Phase 3 對齊逐色交稿，Phase 4 驗收付款及追蹤，Phase 5 做跨裝置回歸。無實印照片時使用尺寸圖或色階示意。 |
