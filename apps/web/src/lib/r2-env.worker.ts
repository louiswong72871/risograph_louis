import { env } from "cloudflare:workers";

import type { DocumentsBucket } from "@/types/cloudflare-workers";

/** Worker-only: vinext aliases `@/lib/r2-env` to this file. */
export function readDocumentsBucket(): DocumentsBucket | null {
  const bucket = env.R2_DOCUMENTS;
  if (
    bucket &&
    typeof bucket.put === "function" &&
    typeof bucket.head === "function" &&
    typeof bucket.get === "function"
  ) {
    return bucket;
  }
  return null;
}
