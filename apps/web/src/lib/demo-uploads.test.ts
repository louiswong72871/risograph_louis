import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { resolveDemoUploadPath, saveDemoUpload } from "@/lib/demo-uploads";

const userId = "11111111-1111-4111-8111-111111111111";

describe("demo artwork storage", () => {
  it("rejects keys that leave the upload root or belong to another user", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "riso-demo-path-"));
    try {
      expect(resolveDemoUploadPath("../secret.pdf", root)).toBeNull();
      expect(resolveDemoUploadPath("orders/../file.pdf", root)).toBeNull();
      const denied = await saveDemoUpload({
        objectKey: `orders/${userId}/abc-file.pdf`,
        userId: "99999999-9999-4999-8999-999999999999",
        contentType: "application/pdf",
        bytes: new Uint8Array([1, 2, 3]),
        root,
      });
      expect(denied.ok).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
