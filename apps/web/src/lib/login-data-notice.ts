export const MEMBER_DATA_NOTICE =
  "會員帳號會記錄你的電郵（來自 Google 登入）、稱呼、電話和地址，用來登入、聯絡和處理訂單。你下單時，我們也會為該訂單保存印刷規格、稿件、交收方式，以及面交時填寫的地址（只用於該訂單，不會寫回會員資料）。若經 Stripe 付款，我們只會記下付款狀態和交易編號，不會儲存信用卡號碼。";

export const MEMBER_DATA_NOTICE_CONFIRMATION = "我已閱讀並明白上述資料收集用途。";

export function canStartLogin(noticeAccepted: boolean): boolean {
  return noticeAccepted;
}
