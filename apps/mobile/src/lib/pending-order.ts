import type { FulfillmentMethod } from "./types";

export const pendingOrderKey = "riso.pendingOrder.v1";

export type UploadedPlate = {
  colorId: string;
  objectKey: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

export type OrderSubmission = {
  paperSize: string;
  inkColorCount: number;
  copyQuantity: number;
  inkColorIds: string[];
  plates: UploadedPlate[];
  fulfillmentMethod: FulfillmentMethod;
  fulfillAddress: string | null;
  fulfillAt: string | null;
  retryableSubmission: true;
};

export function readPendingOrder(raw: string | null, owner: string | null): OrderSubmission | null {
  if (!raw || !owner) return null;
  try {
    const record = JSON.parse(raw);
    if (record?.owner !== owner || record.body?.retryableSubmission !== true
      || !Array.isArray(record.body.plates) || !record.body.plates[0]?.objectKey) return null;
    return record.body;
  } catch {
    return null;
  }
}
