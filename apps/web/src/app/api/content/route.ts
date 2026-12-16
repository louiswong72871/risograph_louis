import { GET as readMaterials } from "../materials/route";
import { json } from "@/lib/http";
import { readPublishedSiteCopy } from "@/lib/site-content";

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("section") === "materials") return readMaterials(request);
  const content = await readPublishedSiteCopy();
  return json({ content }, 200, request);
}
