import { describe, expect, it } from "vitest";

import { createUploadGrant, uploadGrantMatches } from "@/lib/upload-grant";

describe("upload grant", () => {
  it("accepts the grant for the same object key and rejects another key", async () => {
    const secret = "test-secret";
    const objectKey = "orders/user-1/abc-sample2.pdf";
    const grant = await createUploadGrant(objectKey, secret);
    expect(await uploadGrantMatches(objectKey, grant, secret)).toBe(true);
    expect(await uploadGrantMatches("orders/user-1/abc-sample22.pdf", grant, secret)).toBe(false);
    expect(await uploadGrantMatches(objectKey, grant, "other-secret")).toBe(false);
  });
});
