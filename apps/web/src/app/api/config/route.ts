import { json } from "@/lib/http";
import { readPublicConfig } from "@/lib/public-config";
import { readPublishedSiteCopy } from "@/lib/site-content";

export async function GET(request: Request) {
  const copy = await readPublishedSiteCopy();
  return json(readPublicConfig(copy.studio_name), 200, request);
}
