import { expect, it } from "vitest";
import { readDraft } from "../../../mobile/src/lib/order-draft";
import { createOrder, createPresign } from "./orders-service";

const draft = {
  paperSize: "custom", customWidth: "150", customHeight: "180",
  selectedColors: ["black", "pink"], copyQuantity: 50,
};

it("restores only the print choices for a two-colour order", () => {
  expect(readDraft(JSON.stringify({ ...draft, file: {}, address: "private", price: 1 }))).toEqual(draft);
  expect(readDraft(JSON.stringify({ ...draft, paperSize: "A4" }))).toEqual({
    ...draft, paperSize: "A4", customWidth: "", customHeight: "",
  });
});

it("ignores damaged or invalid drafts", () => {
  expect(readDraft("{")).toBeNull();
  for (const change of [{ selectedColors: ["black", "black"] }, { selectedColors: ["unknown"] },
    { copyQuantity: 99 }, { customWidth: "9" }, { paperSize: "B5" }]) {
    expect(readDraft(JSON.stringify({ ...draft, ...change }))).toBeNull();
  }
});

it("requires membership before artwork upload and order creation", async () => {
  expect(await createPresign(null, {"fileName":"test.pdf","contentType":"application/pdf","sizeBytes":1024})).toMatchObject({ status: 401 });
  expect(await createOrder(null, {})).toMatchObject({ status: 401 });
});
