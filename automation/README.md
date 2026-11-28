# n8n

`order-status-notification.json` 是可以匯入的流程，**預設停用**（`active: false`）。

後端在訂單入帳（`order.paid`）或印製狀態真的改變（`order.status_changed`）時，才對 `N8N_WEBHOOK_URL` 送 `POST`。標頭是 `x-webhook-secret` 與 `x-event-id`。沒有設定網址或密鑰時，後端會跳過，不會假裝已經通知成功。

匯入後：

1. 在 n8n 建立 Header Auth 認證。建議標頭名稱 `x-webhook-secret`。
2. 把 webhook 節點上的 placeholder 認證換成你剛建立的那個。不要把密鑰寫回這個 JSON。
3. 用釘選的假資料看過去重與回應。確認沒有真實收件人。
4. 之後才手動啟用。後端重試最多 3 次，這裡不要再加無限重試。
