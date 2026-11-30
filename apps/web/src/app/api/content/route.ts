import { json } from "@/lib/http";
import { readPublishedSiteCopy } from "@/lib/site-content";

export async function GET(request: Request) {
  const content = await readPublishedSiteCopy();
  return json({ content }, 200, request);
}
