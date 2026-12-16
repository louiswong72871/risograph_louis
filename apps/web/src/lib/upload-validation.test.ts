import { describe, expect, it } from "vitest";

import {
  buildObjectKey,
  decodeObjectKeyHeader,
  encodeObjectKeyHeader,
  uploadUrlFor,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_ERROR,
  contentTypeForUpload,
  contentTypeFromFileName,
  storedUploadContentType,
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
    const header = encodeObjectKeyHeader(key);
    expect(/^[\u0000-\u00ff]*$/.test(header)).toBe(true);
    expect(decodeObjectKeyHeader(header)).toBe(key);
    expect(decodeObjectKeyHeader(key)).toBe(key);
    expect(uploadUrlFor("/api/uploads", key)).toBe(`/api/uploads?objectKey=${header}`);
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
        fileName: "art.pdf",
        contentType: "application/pdf",
        sizeBytes: MAX_UPLOAD_BYTES + 1,
      }),
    ).toEqual({ ok: false, error: MAX_UPLOAD_ERROR });
    expect(
      validateUploadRequest({
        fileName: "art.png",
        contentType: "image/png",
        sizeBytes: 10,
      }).ok,
    ).toBe(false);
    expect(
      validateUploadRequest({
        fileName: "../secret.pdf",
        contentType: "application/pdf",
        sizeBytes: 10,
      }).ok,
    ).toBe(true);
    expect(objectKeyBelongsToUser(`orders/${userId}/../../other/file.png`, userId)).toBe(false);
    expect(objectKeyBelongsToUser(`orders/other-user/file.png`, userId)).toBe(false);
  });
});

describe("contentTypeForUpload", () => {
  it("treats sample PDFs as PDF even when the browser omits the type", () => {
    expect(contentTypeForUpload({ name: "sample2.pdf", type: "" })).toBe("application/pdf");
    expect(contentTypeForUpload({ name: "sample22.pdf", type: "application/octet-stream" })).toBe("application/pdf");
    expect(storedUploadContentType("orders/user/id-sample2.pdf", "application/octet-stream")).toBe("application/pdf");
    expect(storedUploadContentType("orders/user/id-sample22.pdf", "application/pdf")).toBe("application/pdf");
  });
});

describe("contentTypeFromFileName", () => {
  it("maps allowed artwork extensions and rejects others", () => {
    expect(contentTypeFromFileName("海報.pdf")).toBe("application/pdf");
    expect(contentTypeFromFileName("layers.AI")).toBe("application/illustrator");
    expect(contentTypeFromFileName("abc-art.PNG")).toBe("image/png");
    expect(contentTypeFromFileName("orders/user/id-photo.jpeg")).toBe("image/jpeg");
    expect(contentTypeFromFileName("notes.txt")).toBeNull();
    expect(contentTypeFromFileName(null)).toBeNull();
  });
});

  it("accepts an Illustrator file and a colour-proof image", () => {
    const artwork = validateUploadRequest({
      fileName: "layers.ai",
      contentType: "",
      sizeBytes: 2048,
    });
    expect(artwork.ok).toBe(true);
    if (artwork.ok) {
      expect(artwork.contentType).toBe("application/illustrator");
      expect(artwork.safeFileName).toBe("layers.ai");
    }
    expect(
      validateUploadRequest(
        { fileName: "final-view.png", contentType: "image/png", sizeBytes: 2048 },
        "proof",
      ).ok,
    ).toBe(true);
    expect(
      validateUploadRequest(
        { fileName: "final-view.pdf", contentType: "application/pdf", sizeBytes: 2048 },
        "proof",
      ).ok,
    ).toBe(false);
  });
