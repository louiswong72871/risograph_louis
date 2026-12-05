import { Button } from "@/components/ui/button";
import { inkColorById } from "@/lib/ink-colors";
import { contentPathForPlate } from "@/lib/order-plates";
import type { OrderInkPlate } from "@/lib/types";

function plateLabel(plate: OrderInkPlate): string {
  try {
    return inkColorById(plate.colorId).name;
  } catch {
    return plate.colorId;
  }
}

function plateStyle(plate: OrderInkPlate): { backgroundColor: string; color: string } {
  try {
    const color = inkColorById(plate.colorId);
    return { backgroundColor: color.hex, color: color.label };
  } catch {
    return { backgroundColor: "#F8F1E3", color: "#0A2163" };
  }
}

function withAccess(path: string, accessToken?: string | null): string {
  if (!accessToken) return path;
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}access=${encodeURIComponent(accessToken)}`;
}

export function OrderInkPlates({
  orderId,
  plates,
  showDownloads = false,
  accessToken = null,
}: {
  orderId: string;
  plates: OrderInkPlate[] | undefined;
  showDownloads?: boolean;
  accessToken?: string | null;
}) {
  const list = plates ?? [];
  if (list.length === 0) {
    return <p className="text-sm text-muted-foreground">尚未分開記錄各色稿件。</p>;
  }
  return (
    <ul className="grid gap-2 text-sm leading-6">
      {list.map((plate) => {
        const name = plate.fileName?.trim();
        const hasFile = Boolean(name || plate.r2ObjectKey);
        const path = hasFile ? withAccess(contentPathForPlate(orderId, plate.colorId), accessToken) : null;
        const downloadHref = path ? `${path}${path.includes("?") ? "&" : "?"}download=1` : null;
        return (
          <li key={`${plate.colorId}-${plate.position}`} className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center border-2 border-foreground px-1.5 py-0.5 text-xs font-bold"
              style={plateStyle(plate)}
            >
              {plateLabel(plate)}
            </span>
            <span>{name ? name : "尚未附上此色稿件"}</span>
            {showDownloads && path && downloadHref ? (
              <span className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <a href={path} target="_blank" rel="noopener noreferrer">
                    查看
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={downloadHref}>下載</a>
                </Button>
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
