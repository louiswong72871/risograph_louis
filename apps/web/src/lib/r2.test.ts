import { afterEach, describe, expect, it } from "vitest";

import { integrationStatus } from "@/lib/env";
import {
  assertUploadedObject,
  getObject,
  isDocumentsBucketBound,
  putObject,
  r2S3ClientSettings,
  setDocumentsBucketForTests,
} from "@/lib/r2";
import type { DocumentsBucket } from "@/types/cloudflare-workers";

type Stored = { bytes: Uint8Array; contentType?: string };

function memoryBucket(initial: Record<string, Stored> = {}): DocumentsBucket {
  const store = new Map<string, Stored>(Object.entries(initial));
  return {
    async put(key, value, options) {
      const bytes =
        value instanceof Uint8Array
          ? value
          : value instanceof ArrayBuffer
            ? new Uint8Array(value)
            : new Uint8Array(await new Response(value as Blob).arrayBuffer());
      store.set(key, { bytes, contentType: options?.httpMetadata?.contentType });
    },
    async head(key) {
      const found = store.get(key);
      if (!found) return null;
      return { size: found.bytes.byteLength, httpMetadata: { contentType: found.contentType } };
    },
    async get(key) {
      const found = store.get(key);
      if (!found) return null;
      return {
        arrayBuffer: async () => Uint8Array.from(found.bytes).buffer,
        httpMetadata: { contentType: found.contentType },
      };
    },
  };
}

afterEach(() => {
  setDocumentsBucketForTests(undefined);
  delete process.env.R2_ACCOUNT_ID;
  delete process.env.R2_ACCESS_KEY_ID;
  delete process.env.R2_SECRET_ACCESS_KEY;
  delete process.env.R2_BUCKET;
});

describe("R2 storage", () => {
  it("does not send default S3 checksums that R2 rejects", () => {
    expect(r2S3ClientSettings()).toEqual({
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  });

  it("recognizes a complete S3-compatible R2 configuration", () => {
    process.env.R2_ACCOUNT_ID = "account";
    process.env.R2_ACCESS_KEY_ID = "id";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_BUCKET = "risograph-prints";
    expect(isDocumentsBucketBound()).toBe(true);
    expect(integrationStatus().r2).toBe(true);
  });

  it("puts, heads, and gets objects through the Worker binding", async () => {
    setDocumentsBucketForTests(memoryBucket());
    expect(integrationStatus().r2).toBe(true);
    const bytes = new Uint8Array([37, 80, 68, 70]);
    const saved = await putObject({
      objectKey: "orders/user-1/file.pdf",
      contentType: "application/pdf",
      bytes,
    });
    expect(saved).toEqual({ ok: true });

    const checked = await assertUploadedObject({
      objectKey: "orders/user-1/file.pdf",
      contentType: "application/pdf",
      sizeBytes: 4,
    });
    expect(checked).toEqual({ ok: true });

    const loaded = await getObject("orders/user-1/file.pdf");
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(Array.from(loaded.bytes)).toEqual([37, 80, 68, 70]);
    expect(loaded.contentType).toBe("application/pdf");
  });

  it("rejects a missing object when confirming an upload", async () => {
    setDocumentsBucketForTests(memoryBucket());
    const checked = await assertUploadedObject({
      objectKey: "orders/user-1/missing.pdf",
      contentType: "application/pdf",
      sizeBytes: 4,
    });
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.error).toContain("找不到這個檔案");
  });

  it("distinguishes an unavailable R2 connection from a missing object", async () => {
    setDocumentsBucketForTests({
      ...memoryBucket(),
      head: async () => { throw new Error("R2 temporarily unavailable"); },
    });
    expect(await assertUploadedObject({
      objectKey: "orders/user-1/file.pdf",
      contentType: "application/pdf",
      sizeBytes: 4,
    })).toMatchObject({ ok: false, unavailable: true });
  });
});
