import { describe, expect, it } from "vitest";

import {
  MEMBER_DATA_NOTICE,
  MEMBER_DATA_NOTICE_CONFIRMATION,
  canStartRegister,
} from "@/lib/login-data-notice";

describe("login data notice", () => {
  it("keeps the approved collection notice and confirmation wording", () => {
    expect(MEMBER_DATA_NOTICE).toBe(
      "會員帳號會記錄你的電郵、稱呼、電話和地址，用來登入、聯絡和處理訂單。你下單時，我們也會為該訂單保存印刷規格、稿件、交收方式，以及面交或郵寄時填寫的地址（只用於該訂單，不會寫回會員資料）。若經 Stripe 付款，我們只會記下付款狀態和交易編號，不會儲存信用卡號碼。",
    );
    expect(MEMBER_DATA_NOTICE_CONFIRMATION).toBe("我已閱讀並明白上述資料收集用途。");
  });

  it("allows registration only after the confirmation is checked", () => {
    expect(canStartRegister(false)).toBe(false);
    expect(canStartRegister(true)).toBe(true);
  });
});
