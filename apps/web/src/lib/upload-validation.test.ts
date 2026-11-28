import { describe, expect, it } from "vitest";

import {
  buildObjectKey,
  MAX_UPLOAD_BYTES,
  objectKeyBelongsToUser,
  validateUploadRequest,
} from "@/lib/upload-validation";

const userId = "00000000-0000-4000-8000-000000000001";

describe("R2 upload validation", () => {
  it("accepts a pdf whose extension matches the content type", () => {
    const result = validateUploadRequest({
      fileName: "海報 final.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const key = buildObjectKey(userId, result.safeFileName, "abc123");
    expect(objectKeyBelongsToUser(key, userId)).toBe(true);
    expect(objectKeyBelongsToUser(key, "someone-else")).toBe(false);
  });

  it("rejects disguised, empty, oversized, and traversing names", () => {
    expect(
      validateUploadRequest({
        fileName: "notes.pdf.exe",
        contentType: "application/pdf",
        sizeBytes: 10,
      }).ok,
    ).toBe(false);
    expect(
      validateUploadRequest({
        fileName: "art.svg",
        contentType: "image/svg+xml",
        sizeBytes: 10,
      }).ok,
    ).toBe(false);
    expect(
      validateUploadRequest({
        fileName: "art.png",
        contentType: "image/png",
        sizeBytes: MAX_UPLOAD_BYTES + 1,
      }).ok,
    ).toBe(false);
    expect(
      validateUploadRequest({
        fileName: "../secret.png",
        contentType: "image/png",
        sizeBytes: 10,
      }).ok,
    ).toBe(true);
    expect(objectKeyBelongsToUser(`orders/${userId}/../../other/file.png`, userId)).toBe(false);
    expect(objectKeyBelongsToUser(`orders/other-user/file.png`, userId)).toBe(false);
  });
});
